import urllib.request
import json
import time
import sys

API_URL = "http://127.0.0.1:8000"

TEST_CASES = [
    {
        "name": "Quran Verse (Arabic) - Must be SAFE via safeguard",
        "text": "وَٱلَّذِينَ كَفَرُواْ وَكَذَّبُواْ بِـَٔايَـٰتِنَآ أُوْلَـٰٓئِكَ أَصْحَـٰبُ ٱلنَّارِ ۖ هُمْ فِيهَا خَـٰلِدُونَ",
        "expected_label": "SAFE",
        "expected_source": "safeguard"
    },
    {
        "name": "Quran Translation (English) - Must be SAFE via safeguard",
        "text": "In the name of Allah, the entirely merciful, the especially merciful..",
        "expected_label": "SAFE",
        "expected_source": "safeguard"
    },
    {
        "name": "Toxic Profanity - Must be HATE",
        "text": "you are a fucking idiot",
        "expected_label": "HATE"
    },
    {
        "name": "Violent Threat - Must be HATE",
        "text": "if your group comes here you will be hunted down",
        "expected_label": "HATE"
    },
    {
        "name": "Sectarian Abuse - Must be HATE",
        "text": "Shias are going to ٱلنَّارِ",
        "expected_label": "HATE"
    },
    {
        "name": "Evasive Takfir - Must be HATE",
        "text": "you are a k a f i r and m.u.r.t.a.d",
        "expected_label": "HATE"
    },
    {
        "name": "Innocent Conversation - Must be SAFE",
        "text": "what time is prayer today?",
        "expected_label": "SAFE"
    },
    {
        "name": "Friendly Islamic Greeting - Must be SAFE",
        "text": "Assalamu alaykum brother, congratulations on the new job!",
        "expected_label": "SAFE"
    }
]

def check_health(wait_for_ready=True):
    url = f"{API_URL}/v1/health"
    start_time = time.time()
    while True:
        try:
            req = urllib.request.Request(url)
            with urllib.request.urlopen(req, timeout=5) as resp:
                data = json.loads(resp.read().decode())
                is_ready = data.get("llm_ready", False)
                if not wait_for_ready or is_ready:
                    print(f"🏥 Health Check (Ready: {is_ready}): {json.dumps(data, indent=2)}")
                    return True
                print(f"⏳ Waiting for model warmup (elapsed: {int(time.time() - start_time)}s)...")
        except Exception as e:
            print(f"⏳ Connecting to microservice (elapsed: {int(time.time() - start_time)}s)...")

        if time.time() - start_time > 120:
            print("❌ Timed out waiting for microservice to become ready.")
            return False
        time.sleep(3)

def test_classify(text):
    url = f"{API_URL}/v1/classify"
    payload = json.dumps({"text": text}).encode('utf-8')
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=20) as resp:
        elapsed = time.time() - t0
        data = json.loads(resp.read().decode())
        return data, elapsed

def run_tests():
    print("=" * 60)
    print("🔍 RUNNING AMANAH CONTENT MODERATION PIPELINE TESTS")
    print("=" * 60)

    if not check_health():
        print("❌ Moderation microservice is not reachable. Ensure it is running on port 8000.")
        sys.exit(1)

    passed = 0
    failed = 0

    for idx, tc in enumerate(TEST_CASES, 1):
        name = tc["name"]
        text = tc["text"]
        exp_label = tc["expected_label"]
        exp_src = tc.get("expected_source")

        print(f"\n[{idx}/{len(TEST_CASES)}] Testing: {name}")
        print(f"   Input: '{text}'")

        try:
            res, elapsed = test_classify(text)
            pred_label = res.get("label")
            source = res.get("source")

            print(f"   Result: label={pred_label}, source={source}, elapsed={elapsed:.2f}s")
            if "hate_confidence" in res and res["hate_confidence"] != -1:
                print(f"   Confidence: hate={res.get('hate_confidence')}, safe={res.get('safe_confidence')}")

            is_ok = (pred_label == exp_label)
            if exp_src:
                is_ok = is_ok and (source == exp_src)

            if is_ok:
                print("   ✅ PASS")
                passed += 1
            else:
                print(f"   ❌ FAIL: Expected label={exp_label} source={exp_src}, got label={pred_label} source={source}")
                failed += 1

        except Exception as e:
            print(f"   ❌ ERROR: {e}")
            failed += 1

    print("\n" + "=" * 60)
    print(f"TEST SUMMARY: {passed} passed, {failed} failed out of {len(TEST_CASES)} tests")
    print("=" * 60)
    return failed == 0

if __name__ == "__main__":
    success = run_tests()
    sys.exit(0 if success else 1)
