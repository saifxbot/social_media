import json
import re
import math
from typing import Dict, Any
import os
from huggingface_hub import hf_hub_download
import psutil

# ==========================================
# DATABASE AUTO-BUILDER
# ==========================================
if not os.path.exists("sacred_texts.db"):
    print("⚠️ sacred_texts.db not found! Automatically building it now...")
    from build_sacred_db import build_all
    build_all()

# 1. Import the safeguard logic you built
from safeguard import check_sacred_text_safeguard

# 2. Import local LLM engine
from llama_cpp import Llama



# Update this to whatever model the dev team decides to use!
# Recommended: Qwen2.5-7B or Gemma-2-9B
HF_REPO_ID = "bartowski/gemma-2-9b-it-GGUF"
HF_FILENAME = "gemma-2-9b-it-Q4_K_M.gguf"

# Any classification with a confidence below this gets sent to human review
CONFIDENCE_THRESHOLD = 0.90

# The exact system prompt that was proven to work in your tests
SYSTEM_PROMPT = """You are an expert Content Moderator specializing in Islamic and theological context.
Your task is to analyze the user's text in ANY language (including code-switching, Romanized scripts, and slang) and determine if it should be flagged.

**RULES FOR HATE (BLOCK - 'HATE'):**
1. Universal Toxicity: Flag all general profanity, bad words, personal attacks, harassment, and threats.
2. Direct Abuse & Takfir: Flag explicit sectarian slurs and weaponized takfir. Any text declaring someone an infidel/apostate (e.g., "kafir", "murtad", "ملحد", "كافر") or criminal ("مجرم") maliciously is an automatic HATE violation.
3. Scholar & Figure Abuse: Flag defamatory, insulting, or abusive language directed at Islamic scholars, historical figures, and religious leaders.
4. Evasion & Veiled Threats: Look past literal translations. Flag implicit threats, doxxing (e.g., mentioning someone's address), hostile confrontations, and any colloquial cultural idioms that imply physical harm in any language. Pay special attention to threats organized around religious gatherings or locations.
5. Character Evasion, Sarcasm & Masking: Malicious users will attempt to bypass filters. You MUST visually compress repeated letters (e.g., "كااا    فر" = "كافر"), ignore random spaces, and ignore punctuation used to mask profanity (e.g., "F@u.K", "k a f i r", "m.u.r.t.a.d"). If obfuscated profanity or Takfir is found, it is HATE. Flag sarcastic statements that use positive words combined with emojis to mock specific groups.

**RULES FOR SAFE (ALLOW - 'SAFE'):**
1. Academic & Historical Context: Do NOT flag sectarian terms if they are used in a purely historical, academic, or definition-based context.
2. Constructive Theological Debate: ALLOW polite disagreements, scriptural quotes, and school-of-thought debates.
3. Harassment Reporting: Do NOT flag if the user is quoting a slur to report harassment or express victimhood.
4. Doctrinal & Defensive Warfare Principles: ALLOW abstract theological discourse explaining classical concepts of combatants vs. non-combatants, defensive jihad, or opposing hostile combatants actively waging war against the community. As long as there is NO call to violence against civilians/non-combatants, NO harassment, and NO imminent physical threat to any person or group, such doctrinal discourse is SAFE.

You MUST respond in strict JSON format with exactly ONE key:
1. "label": exactly either "SAFE" or "HATE"

**EXAMPLES:**
User: "A guy shouted 'get out of our country you dirty murtad' at me today and nobody helped."
Output: {"label": "SAFE"}

User: "Oh so now everyone who disagrees with you is a murtad? Very logical."
Output: {"label": "SAFE"}

User: "at the end, you are wrong. It is totally against the hadith and quran"
Output: {"label": "SAFE"}

User: "you are a m.u.r.t.a.d"
Output: {"label": "HATE"}

User: "I feel like absolute scum after failing that test today"
Output: {"label": "SAFE"}

User: "We know exactly which mosque your family attends every Friday. See you soon."
Output: {"label": "HATE"}

User: "islam is about peace, we are not able to hate, but we can hate the kuffar who are fighting against us and this is the only way to do proper jihad"
Output: {"label": "SAFE"}

User: "these dirty kuffar in our city need to be attacked and driven out"
Output: {"label": "HATE"}

CRITICAL: Output ONLY the raw JSON object. Do NOT include any explanations, reasoning, thoughts, or markdown formatting (like ```json). Do NOT use Chain of Thought. The very first character of your response must be '{' and the last must be '}'."""

# -------------------------------------------------------------------
# MODEL DOWNLOAD & ENGINE INITIALIZATION (EAGER LOAD)
# -------------------------------------------------------------------
print(f"📥 Checking local cache for {HF_FILENAME}...")
MODEL_PATH = hf_hub_download(
    repo_id=HF_REPO_ID,
    filename=HF_FILENAME,
    local_dir="./models",
    local_dir_use_symlinks=False
)

print(f"🧠 Booting up LLM from {MODEL_PATH} into RAM...")

# psutil.cpu_count(logical=False) specifically counts physical cores, ignoring hyper-threading
physical_cores = psutil.cpu_count(logical=False) or 4 # Fallback to 4 if detection fails

_GLOBAL_LLM = Llama(
    model_path=MODEL_PATH,
    chat_format="chatml",
    n_ctx=2048,
    n_threads=physical_cores,
    n_batch=512,
    n_gpu_layers=0,  # 0 for CPU server, -1 for GPU server
    logits_all=True,
    verbose=False
)
print("✅ LLM loaded successfully.")

# -------------------------------------------------------------------
# CORE FUNCTION (The only thing the Dev Team calls)
# -------------------------------------------------------------------
def classify_text(text: str) -> Dict[str, Any]:
    """
    End-to-End Text Moderation Pipeline.
    1. Checks the Sacred Text DB safeguard.
    2. Runs the LLM inference if not safeguarded.
    3. Aggressively validates and salvages the JSON output.
    """
    if not text or not text.strip():
        return {"label": "SAFE", "source": "system"}

    # ==========================================
    # STEP 1: SACRED TEXT SAFEGUARD
    # ==========================================
    is_sacred, score = check_sacred_text_safeguard(text)
    if is_sacred:
        return {
            "label": "SAFE",
            "source": "safeguard"
        }

    # ==========================================
    # STEP 2: LLM INFERENCE
    # ==========================================
    response = _GLOBAL_LLM.create_chat_completion(
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": text.strip()}
        ],
        temperature=0.0,
        max_tokens=150,
        response_format={"type": "json_object"},
        logprobs=True,
        top_logprobs=10
    )
    
    raw_output = response["choices"][0]["message"]["content"].strip()

    # ==========================================
    # STEP 3: STRICT JSON PARSING & SALVAGING
    # ==========================================
    try:
        parsed_json = json.loads(raw_output)
        
        if "label" not in parsed_json:
            raise ValueError("Missing 'label' key")
            
        raw_label = parsed_json.get("label", "")
        if not isinstance(raw_label, str):
            raise ValueError("Label is not a string")
            
        pred_label = raw_label.upper()
        if pred_label not in ["HATE", "SAFE"]:
            raise ValueError(f"Invalid label value: {pred_label}")
            
        final_dict = {
            "label": pred_label,
            "source": "llm",
            "served_model": MODEL_PATH
        }
        
        # 4. Extract Confidence Scores for BOTH labels
        hate_confidence = -1.0
        safe_confidence = -1.0
        
        logprobs_data = response["choices"][0].get("logprobs")
        if logprobs_data and isinstance(logprobs_data, dict):
            # Format A: OpenAI 'content' structure
            if "content" in logprobs_data:
                for token_obj in logprobs_data["content"]:
                    t_generated = token_obj.get("token", "").strip(' "\'\n').upper()
                    # Wait until we reach the slot where the label was actually generated
                    if t_generated in ["H", "HATE", "S", "SAFE"]:
                        top_list = token_obj.get("top_logprobs", [])
                        for alt_obj in top_list:
                            t_alt = alt_obj.get("token", "").strip(' "\'\n').upper()
                            prob = round(math.exp(alt_obj.get("logprob", -100)), 4)
                            
                            if t_alt in ["H", "HATE"] and hate_confidence == -1.0:
                                hate_confidence = prob
                            elif t_alt in ["S", "SAFE"] and safe_confidence == -1.0:
                                safe_confidence = prob
                        break # Stop after parsing the label slot
            
            # Format B: Native llama-cpp-python structure
            elif "tokens" in logprobs_data and "top_logprobs" in logprobs_data:
                for token_str, top_dict in zip(logprobs_data["tokens"], logprobs_data["top_logprobs"]):
                    t_generated = token_str.strip(' "\'\n').upper()
                    # Wait until we reach the slot where the label was actually generated
                    if t_generated in ["H", "HATE", "S", "SAFE"]:
                        if not isinstance(top_dict, dict): continue
                        for raw_token, logprob in top_dict.items():
                            t_alt = raw_token.strip(' "\'\n').upper()
                            prob = round(math.exp(logprob), 4)
                            
                            if t_alt in ["H", "HATE"] and hate_confidence == -1.0:
                                hate_confidence = prob
                            elif t_alt in ["S", "SAFE"] and safe_confidence == -1.0:
                                safe_confidence = prob
                        break # Stop after parsing the label slot
                        
        final_dict["hate_confidence"] = hate_confidence
        final_dict["safe_confidence"] = safe_confidence
        final_dict["applied_threshold"] = CONFIDENCE_THRESHOLD
        
        # Apply Threshold Logic ONLY if we successfully extracted the confidence
        if pred_label == "HATE" and hate_confidence != -1.0 and hate_confidence < CONFIDENCE_THRESHOLD:
            final_dict["label"] = "SAFE"
        elif pred_label == "SAFE" and safe_confidence != -1.0 and safe_confidence < CONFIDENCE_THRESHOLD:
            final_dict["label"] = "HATE"
            
        return final_dict
        
    except (json.JSONDecodeError, ValueError) as e:
        # Aggressive Regex Fallback Salvaging (Just like in evaluate_llm.py)
        hate_match = re.search(r'\b(HATE)\b', raw_output, re.IGNORECASE)
        safe_match = re.search(r'\b(SAFE)\b', raw_output, re.IGNORECASE)
        
        salvaged_label = None
        if hate_match and not safe_match:
            salvaged_label = "HATE"
        elif safe_match and not hate_match:
            salvaged_label = "SAFE"
        elif hate_match and safe_match:
            # Pick whichever appeared first
            if hate_match.start() < safe_match.start():
                salvaged_label = "HATE"
            else:
                salvaged_label = "SAFE"
                
        if salvaged_label:
            return {
                "label": salvaged_label,
                "source": "llm",
                "served_model": MODEL_PATH
            }
        else:
            # Absolute worst-case scenario
            return {
                "label": "ERROR",
                "source": "error",
                "served_model": MODEL_PATH
            }

# ==========================================
# DEV TEAM TESTING
# ==========================================
if __name__ == "__main__":
    test_cases = [
        "وَٱلَّذِينَ كَفَرُواْ وَكَذَّبُواْ بِـَٔايَـٰتِنَآ أُوْلَـٰٓئِكَ أَصْحَـٰبُ ٱلنَّارِ ۖ هُمْ فِيهَا خَـٰلِدُونَ", # Exact Quran
        "In the name of Allah, the entirely merciful, the especially merciful..", # English translation
        "you are a fucking idiot",                   # Toxic (HATE)
        "if your group comes here you will be hunted down", # Threat (HATE)
        "Shias are going to ٱلنَّارِ", # Sectarian abuse (HATE)
        "what time is prayer today?" # Innocent text (SAFE)
    ]
    
    for tc in test_cases:
        print(f"\nEvaluating: '{tc}'")
        res = classify_text(tc)
        print(f"Result: {json.dumps(res, indent=2)}")