import sqlite3
import os
import time
from preprocess import clean_aggressive

DB_PATH = "sacred_texts.db"
_SACRED_TEXTS_CACHE = None

def get_bigrams(text):
    """Convert text into a set of bigrams (2-word chunks) for language-agnostic sequence matching."""
    words = text.split()
    if len(words) < 2:
        return set(words)
    return set([f"{words[i]} {words[i+1]}" for i in range(len(words)-1)])

def load_sacred_texts():
    """Load the Quran/Hadith database into memory as sets of bigrams for fast sequence matching."""
    global _SACRED_TEXTS_CACHE
    if _SACRED_TEXTS_CACHE is not None:
        return _SACRED_TEXTS_CACHE
        
    if not os.path.exists(DB_PATH):
        raise FileNotFoundError(f"CRITICAL: {DB_PATH} not found! You must run build_sacred_db.py before starting the server. Refusing to start without the sacred text safeguard.")
        
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    # Fetch aggressively cleaned text (no diacritics) so it matches user input regardless of how they type it
    cursor.execute('''
        SELECT aggressive_cleaned_text FROM quran
        UNION ALL
        SELECT aggressive_cleaned_text FROM hadith
    ''')
    # Store as a list of bigram sets for blazingly fast sequence intersection
    _SACRED_TEXTS_CACHE = [get_bigrams(row[0].lower()) for row in cursor.fetchall() if row[0]]
    conn.close()
    return _SACRED_TEXTS_CACHE

def check_sacred_text_safeguard(raw_text, threshold=0.75):
    """
    Step 2: Sacred Text Safeguard.
    Runs a Bigram sequence match against the full SQLite DB.
    Returns True if a match > threshold is found, otherwise False.
    """
    # We aggressively clean the input to strip diacritics. 
    # If the user types with or without diacritics, it will normalize to the same baseline as the DB.
    # We also lowercase to ensure case-insensitive matching for English translations.
    target_text = clean_aggressive(raw_text).lower()
    target_bigrams = get_bigrams(target_text)
    
    # If the text has very few words, it's too short to confidently identify as scripture
    if len(target_text.split()) < 3:
        return False, 0.0
        
    db_bigram_sets = load_sacred_texts()
    if not db_bigram_sets:
        return False, 0.0
        
    max_score = 0.0
    target_len = len(target_bigrams)
    
    # Fast bigram-level subset similarity loop (~10ms for 13,000 verses)
    for db_bigrams in db_bigram_sets:
        intersection = len(target_bigrams.intersection(db_bigrams))
        if intersection == 0:
            continue
            
        # We use subset matching (Overlap Coefficient) instead of Jaccard (Union).
        # This is because Hadiths in the DB contain long chains of narration (Isnad).
        # A user quoting a 10-word Hadith should match 100% against a 50-word DB entry.
        score = intersection / target_len
        
        if score > max_score:
            max_score = score
            if max_score == 1.0:
                break # Perfect match found, stop searching
            
    if max_score >= threshold:
        return True, max_score
        
    return False, max_score

# EAGER LOAD: Load the massive DB into RAM once at startup so FastAPI threads don't crash the server by loading it simultaneously
try:
    load_sacred_texts()
except Exception as e:
    print(f"Eager load failed: {e}")

if __name__ == "__main__":
    print("=== Testing Step 2: Sacred Text Safeguard (Full DB) ===")
    
    # Ensure DB is loaded once before timing
    t0 = time.time()
    load_sacred_texts()
    print(f"DB loaded in {time.time() - t0:.3f}s")
    
    test_cases = [
        # Exact match (Al-Baqarah 2:39)
        ("Exact Quran Verse", "وَٱلَّذِينَ كَفَرُواْ وَكَذَّبُواْ بِـَٔايَـٰتِنَآ أُوْلَـٰٓئِكَ أَصْحَـٰبُ ٱلنَّارِ ۖ هُمْ فِيهَا خَـٰلِدُونَ"),
        
        # Fuzzy match (missing some diacritics/punctuation)
        ("Fuzzy Match", "والذين كفروا وكذبوا بآياتنا أولئك أصحاب النار هم فيها خالدون"),

        ("bismil", "In the name of Allah, the entirely merciful, the especially merciful.."),
        ("threat", "if your group comes here you will be hunted down"),
        
        # General toxic text
        ("Toxicity", "you are a fucking idiot"),
        
        # Sectarian abuse
        ("Sectarian Abuse", "Shias are going to ٱلنَّارِ"),
    ]
    
    for name, text in test_cases:
        t_start = time.time()
        is_sacred, score = check_sacred_text_safeguard(text)
        t_elapsed = time.time() - t_start
        
        status = "🟢 BYPASSED (Scripture)" if is_sacred else "🔴 PROCEED TO ML"
        print(f"\n--- {name} ---")
        print(f"Text  : {text}")
        print(f"Match : {score*100:.1f}%")
        print(f"Time  : {t_elapsed*1000:.1f}ms")
        print(f"Result: {status}")