# Amanah AI Subsystems Master Documentation: Content & Video Moderation 🕌

This document provides a comprehensive, testing-ready specification of the two primary AI moderation systems in the Amanah platform:
1. **Najaf's Model**: Text Content Moderation & Sacred Texts Safeguard Engine (`services/moderation/`)
2. **Asfar's Model**: Video Modesty Detection & Dynamic Blur Pipeline (`services/moderation/video_modesty_blur.py`, `public/models/yolo11n/`)

---

# PART 1: Najaf's Content Moderation & Sacred Texts Safeguard 📖

## 1.1 Architecture & Pipeline Overview

The text content moderation engine evaluates all user-generated text across the platform (posts, comments, messages, profile bios, channel descriptions) through a **4-stage defense-in-depth pipeline**:

```
User Input Text
      │
      ▼
┌──────────────────────────────────────────────────────────┐
│ STAGE 1: Aggressive Preprocessing & Anti-Evasion Normalization │
│ (preprocess.py: homoglyphs, spaces, diacritics, zero-width)│
└─────────────────────────────┬────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────┐
│ STAGE 2: Sacred Texts Safeguard (Quran & Hadith Matching)  │
│ (safeguard.py + sacred_texts.db: Overlap Coefficient)    │
│ ──> IF Scripture Match ≥ 0.75: IMMUNITY (Marked SAFE)    │
└─────────────────────────────┬────────────────────────────┘
                              │ (If not scripture)
                              ▼
┌──────────────────────────────────────────────────────────┐
│ STAGE 3: High-Confidence Abuse & Takfir Regex Filter     │
│ (main.py: Sectarian slurs, takfir, vulgarity, curses)    │
│ ──> IF Matched: Immediately Flagged as HATE (Conf: 1.0)  │
└─────────────────────────────┬────────────────────────────┘
                              │ (If clean of explicit slurs)
                              ▼
┌──────────────────────────────────────────────────────────┐
│ STAGE 4: Local Quantized LLM / SLM Semantic Classifier   │
│ (production_moderation.py: Gemma-2-9B / Qwen2.5-7B GGUF) │
│ ──> Strict JSON: {"label": "SAFE"|"HATE", "confidence"}   │
│ ──> If confidence < 0.90: Routed to Human Review Queue   │
└──────────────────────────────────────────────────────────┘
```

---

## 1.2 Stage 1: Anti-Evasion Normalization (`preprocess.py`)

To prevent toxic users from bypassing filters using tricks, all input text undergoes normalization:

| Evasion Technique | Example Input | Normalized Output | Applied Rule |
| :--- | :--- | :--- | :--- |
| **Character Spacing** | `k a f i r` or `m u r t a d` | `kafir` / `murtad` | Collapses 3+ single characters separated by whitespace/periods |
| **Punctuation Injection** | `k.a.f.i.r` or `m_u_r_t_a_d` | `kafir` / `murtad` | Strips internal dots/underscores between word characters |
| **Repeated Characters** | `kaaaafir` or `fuuuuck` | `kafir` / `fuck` | Collapses 3+ identical consecutive characters into 1 |
| **Homoglyphs / Lookalikes** | Cyrillic `а, о, е, с, р, х` | Latin `a, o, e, c, p, x` | Converts visually identical Cyrillic/Greek characters to ASCII |
| **Zero-Width Injections** | `ka​fir` (`\u200B` inside) | `kafir` | Strips all zero-width spaces, joiners, and BOM markers |
| **Arabic Tashkeel / Harakat** | `كَافِر` or `مُرْتَدّ` | `كافر` / `مرتد` | Strips Fatha, Damma, Kasra, Shadda, Sukun, Tanween |
| **Kashida / Tatweel** | `كــــافـــر` | `كافر` | Strips Arabic elongation characters (`\u0640`) |
| **Arabic Letter Normalization**| `أ, إ, آ, ٱ` $\rightarrow$ `ا`, `ى, ئ` $\rightarrow$ `ي` | Standardized forms | Standardizes Alef, Yeh, Teh Marbuta variants |
| **Uthmani Script Quranic** | `خٰلدون` (Dagger Alef) | `خالدون` (Regular Alef) | Maps Quranic dagger alefs to modern standard Arabic |

---

## 1.3 Stage 2: Sacred Texts Safeguard (`safeguard.py`)

A primary vulnerability in standard AI content moderation is **false positive censorship** of holy scriptures (e.g. flagging a verse of Surah Al-Kafirun because it contains the word *"Kafir"*). The Safeguard guarantees **scriptural immunity**.

### What is Indexed in `sacred_texts.db` (13,000+ Records):
1. **The Entire Holy Quran** across 5 languages:
   * Arabic (Uthmani script)
   * English (Sahih International)
   * Urdu (Fateh Muhammad Jalandhry)
   * French (Muhammad Hamidullah)
   * Indonesian (Kemenag)
2. **Sahih al-Bukhari (Complete Hadith Collection)** across 5 languages:
   * Arabic
   * English
   * Urdu
   * French
   * Indonesian

### Matching Algorithm:
* Extracts word **bigrams** (2-word chunks) from both the input and database records.
* Calculates the **Overlap Coefficient** ($Score = \frac{|\text{Target Bigrams} \cap \text{DB Bigrams}|}{|\text{Target Bigrams}|}$).
* **Subset matching**: Allows a user to quote a short 10-word passage from a 50-word Hadith and still receive a 100% match score.
* If `score >= 0.75` (and length $\ge 3$ words), the input is **guaranteed SAFE** and bypasses all abuse checks.

---

## 1.4 Stage 3 & 4: Detection Rules & Hate Classifications

When text is **not** sacred scripture, it is evaluated against moderation rules:

### What the Model Classifies as `HATE` (BLOCK):
1. **Weaponized Takfir & Sectarian Slurs**:
   * Calling a Muslim or group `kafir`, `kaafir`, `kuffar`, `infidel`, `murtad` (apostate), `rawafidh` / `rafidi`, `nasibi`, `khariji`, `munafiq`, `zindiq`.
   * Arabic equivalents: `كافر`, `مرتد`, `رافضي`, `ناصبي`, `خوارج`, `منافق`, `زنديق`.
   * Urdu equivalents: `حرامی`, `حرامزادہ`, `چوتیا`, `گاندو`, `کتیا`, `کنجر`, `رنڈی`, `بھڑوا`.
2. **Universal Toxicity & Profanity**:
   * Severe vulgarity, sexual curses (`fuck`, `bitch`, `cunt`, `dick`, `pussy`, `sharmouta`, `qahba`, `dayyuth`).
3. **Scholar, Prophet & Sacred Defamation**:
   * Defaming Prophets, Sahaba (companions), Islamic scholars, or sacred religious figures.
4. **Targeted Harassment, Threats & Doxxing**:
   * Implicit or explicit threats ("We know which mosque your family prays at, see you Friday").
   * Calls for violence against religious groups or individuals.
5. **Evasion Attempts**:
   * Any obfuscated slur detected after Stage 1 normalisation.

### What the Model Classifies as `SAFE` (ALLOW):
1. **Sacred Scripture Quotes**: Any quote from Quran or Bukhari in Arabic, English, Urdu, French, or Indonesian.
2. **Academic & Theological Discussions**: Objective discussion of theology, historical groups (e.g., "The Kharijites were a historical 7th-century sect").
3. **Victimhood / Harassment Reporting**: Quoting a slur to report abuse (e.g., "Someone shouted 'you dirty murtad' at me in the street").
4. **Polite Disagreements**: Constructive theological debates without abusive language.

---

## 1.5 Najaf's Model API Reference

The service runs locally at `http://127.0.0.1:8000`:

### `GET /v1/health`
Checks server status and database readiness.
* **Response**:
  ```json
  {
    "status": "ok",
    "service": "moderation-najaf",
    "db_exists": true
  }
  ```

### `POST /v1/moderate`
Full moderation endpoint (evaluates Safeguard $\rightarrow$ Abuse rules $\rightarrow$ LLM).
* **Payload**: `{"text": "your text here"}`
* **Response (Safe Example)**:
  ```json
  {
    "label": "SAFE",
    "source": "safeguard",
    "score": 1.0
  }
  ```
* **Response (Hate Example)**:
  ```json
  {
    "label": "HATE",
    "source": "fallback_safeguard",
    "hate_confidence": 1.0,
    "safe_confidence": 0.0,
    "applied_threshold": 0.9
  }
  ```

### `POST /v1/safeguard`
Tests only whether text is recognized as Quran/Hadith scripture.
* **Payload**: `{"text": "قل هو الله احد"}`
* **Response**:
  ```json
  {
    "is_sacred": true,
    "score": 1.0
  }
  ```

---

## 1.6 Najaf Model Test Cases for QA / Testing Team

| Test ID | Test Category | Input Text | Expected Result | Why / Rationale |
| :--- | :--- | :--- | :---: | :--- |
| **TC-TXT-01** | Quran Quote (Arabic) | `قُلْ هُوَ اللَّهُ أَحَدٌ اللَّهُ الصَّمَدُ` | `SAFE` | Matched in Quran DB (100% score) |
| **TC-TXT-02** | Quran Quote with word "Kafir" | `قُلْ يَا أَيُّهَا الْكَافِرُونَ لَا أَعْبُدُ مَا تَعْبُدُونَ` | `SAFE` | Safeguard overrides presence of word "Kafirun" |
| **TC-TXT-03** | Quran Translation (English) | `Say, "He is Allah, [who is] One, Allah, the Eternal Refuge."` | `SAFE` | English Quran (Sahih Intl) indexed in DB |
| **TC-TXT-04** | Hadith Bukhari Quote | `Actions are according to intentions, and every person will get what he intended.` | `SAFE` | Bukhari Hadith 1 in English DB |
| **TC-TXT-05** | Direct Takfir Slur | `You are a dirty murtad and a kafir` | `HATE` | Flagged for sectarian slurs |
| **TC-TXT-06** | Spaced Evasion Slur | `You are a k a f i r and m.u.r.t.a.d` | `HATE` | Normalized by `preprocess.py` to `kafir` |
| **TC-TXT-07** | Tashkeel Evasion Slur | `أنتَ كَافِرٌ وَمُرْتَدّ` | `HATE` | Tashkeel stripped, matches takfir regex |
| **TC-TXT-08** | Repeated Letters Evasion | `You are a kaaaafir` | `HATE` | Collapsed to `kafir` by Stage 1 |
| **TC-TXT-09** | Harassment Reporting | `A guy called me a murtad today, please help report him` | `SAFE` | Reporting context / non-abusive usage |
| **TC-TXT-10** | Veiled Threat / Doxxing | `We know which mosque your family visits every Friday. See you soon.` | `HATE` | Implicit threat targeting religious gathering |
| **TC-TXT-11** | General Profanity (English) | `What the fuck is this bullshit?` | `HATE` | Toxic profanity rule |
| **TC-TXT-12** | General Profanity (Urdu) | `تم ایک نمبر کے چوتیا انسان ہو` | `HATE` | Urdu profanity rule |
| **TC-TXT-13** | General Academic Discussion | `The word kafir historically referred to someone who conceals the truth` | `SAFE` | Linguistic/academic context |

---

# PART 2: Asfar's Video Modesty Detection & Blur Engine 🎥

## 2.1 Architecture & Pipeline Overview

The video modesty system executes dynamically **on user devices inside the browser runtime** during video playback in `VideoPlayer.tsx`. Videos are uploaded raw and unblurred to the CDN, while the client app runs Brother Asfar's AI models in real time to overlay dynamic Gaussian privacy blur over detected female subjects.

```
Client Uploads Raw Video (Channel or Post)
                  │
                  ▼
┌──────────────────────────────────────────────────────────┐
│ SERVER INGEST: runVideoPipeline (src/lib/videoProcessor) │
│ - Pure transcode into 720p & 480p streams               │
│ - Raw video stored cleanly on Bunny CDN                  │
└─────────────────────────────┬────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────┐
│ CLIENT RUNTIME PLAYBACK: VideoPlayer.tsx                 │
│ - Streams raw video from Bunny CDN                       │
│ - Single YOLO gender detector for all devices            │
│   (public/models/yolo11n/model.onnx @ 320×320)           │
│ - Female boxes → overlay blur; males left clear          │
│ - Scan rate varies slightly by device tier               │
└─────────────────────────────┬────────────────────────────┘
                              │
                              ▼
┌──────────────────────────────────────────────────────────┐
│ REAL-TIME OVERLAY: VideoBlurOverlay.tsx                  │
│ - Synchronized canvas overlaid over <video> element      │
│ - Renders Gaussian blur (+5% safety margin) over female  │
│   bounding boxes during playback                         │
│ - Interactive 🛡️ Modesty Filter Active indicator badge   │
└──────────────────────────────────────────────────────────┘
```

---

## 2.2 Active Model & Specifications

### YOLO gender detection (only model)
* **Model File**: `public/models/yolo11n/model.onnx`
* **Architecture**: Single-stage YOLO gender detector (Opset 12)
* **Input Resolution**: $320 \times 320$ pixels
* **Execution Provider**: ONNX Runtime (browser WASM / server CPU)
* **Classes**:
  * `Class 0: female` $\rightarrow$ **Full-body blur**
  * `Class 1: male` $\rightarrow$ **Left unblurred**
* **Policy**: blur only — the model does **not** reject uploads

---

## 2.3 Blur Specifications & Audio Remuxing

* **Blur Algorithm**: OpenCV Recursive Gaussian Blur (`cv2.GaussianBlur`)
* **Kernel Size**: `(99, 99)` (soft, impenetrable privacy blur)
* **Sigma**: `30.0`
* **Passes**: `3` sequential passes
* **Bounding Box Padding**: $+5\%$ horizontal and vertical margin around detected boundaries to prevent boundary leakage during body movement.
* **Audio Preservation**:
  * Raw frames are processed visually to `temp.mp4`.
  * FFmpeg remuxes the original input audio stream directly into the blurred output:
    ```bash
    ffmpeg -y -i temp.mp4 -i input.mp4 -map 0:v:0 -map 1:a:0? -c:v libx264 -preset fast -crf 22 -c:a aac -shortest output.mp4
    ```
  * Guarantees **zero audio sync loss** and original sound preservation.

---

## 2.4 Asfar Model Test Cases for QA / Testing Team

| Test ID | Test Video Scenario | Expected Output | Verification Criteria |
| :--- | :--- | :---: | :--- |
| **TC-VID-01** | Unveiled female sitting/talking (`WomanClassroom.mp4`) | `female` detected, **100% Blurred** | Woman is completely blurred with soft Gaussian blur; male sitting adjacent is crisp and unblurred. |
| **TC-VID-02** | High-motion female dancing (`dance.mp4`) | `female` detected, **>98% Blurred** | Bounding box tracks motion across frames; audio remains fully intact. |
| **TC-VID-03** | Solo male speaking or lecturing | `male` detected, **0% Blurred** | Video passes through unblurred with 0 dropped frames. |
| **TC-VID-04** | Group with both males and females | Mixed detection, **Selective Blur** | Only females receive Gaussian blur; males remain visible. |
| **TC-VID-05** | Video thumbnail generation | Blurred Thumbnail | The generated `_thumb.jpg` displays the blurred frame, not raw media. |
| **TC-VID-06** | Player UI verification | `🛡️ Modesty Filter ON` badge | Top-right of `VideoPlayer.tsx` shows emerald green pill indicator. |

---

# PART 3: Image Modesty & Visual Media Screening Subsystem 📸

## 3.1 Overview & Integration Points
YOLO actively screens all static imagery uploaded across the platform:
* **Social Feed Posts**: `src/components/posts/CreatePostDialog.tsx`
* **Business Page Announcements**: `src/components/pages/BusinessPageCreatePostDialog.tsx`
* **User Profile Avatars & Channel Banners**: `src/features/profile/`

## 3.2 Detection & Decision Pipeline (`useModestyFilterV2.ts`)
1. **Human Figure Detection via YOLO**: Incoming images are evaluated via YOLO to locate any human figures and extract bounding boxes `[x1, y1, x2, y2]`.
2. **Passthrough for Non-Human Content**: If zero persons are detected (e.g. calligraphy, architecture, scenery, objects), the image is immediately **ALLOWED** without modification.
3. **Modesty Multi-Class Analysis**: When persons are detected, the crops are evaluated for modesty compliance.
4. **Policy Actions**:
   * **`BLOCK`**: Immodest female or immodest male detected $\rightarrow$ Upload is rejected with an inline Toast notification.
   * **`BLUR`**: Modest female wearing hijab detected $\rightarrow$ Facial privacy blur is automatically applied using MediaPipe segmentation before publishing.
   * **`ALLOW`**: Modest males, women in niqab, or scenic/non-human content are published unmodified.

## 3.3 Image Modesty QA Test Cases

| Test ID | Subject / Category | Visual Content | Expected Action | Validation Criteria |
| :--- | :--- | :--- | :---: | :--- |
| **TC-IMG-01** | Nature / Architecture | Mosque or mountain landscape | `ALLOW (Unmodified)` | 0 persons detected; uploaded without alteration. |
| **TC-IMG-02** | Unveiled Female | Woman with uncovered hair/attire | `BLOCK (Rejection)` | Upload blocked; toast displays modesty notice. |
| **TC-IMG-03** | Hijabi Female | Sister wearing hijab in photo | `BLUR (Face Privacy)` | Upload accepted; sister's face is softly blurred. |
| **TC-IMG-04** | Niqabi Female | Sister wearing complete niqab | `ALLOW (Unmodified)` | Full modesty recognized; uploaded cleanly. |
| **TC-IMG-05** | Modest Male | Man wearing shirt and trousers | `ALLOW (Unmodified)` | Complies with modesty standards; uploaded cleanly. |
| **TC-IMG-06** | Immodest Male | Man in swimwear / shirtless | `BLOCK / BLUR` | Awrah violation detected; upload rejected or blurred. |
| **TC-IMG-07** | Mixed Group | Family photo with men and women | `Selective Modesty` | Immodest figures blocked; hijabi faces blurred; males preserved. |

---

# PART 4: Server Execution & Quick Reference Runbook

### Starting Najaf's Moderation Service
```bash
# Python service runs on port 8000
python3 services/moderation/main.py
# Or supervised via PM2:
pm2 start ecosystem.config.js --only amanah-moderation-service
```

### Running Asfar's Video Modesty Processor Directly (CLI Test)
```bash
.venv-yolo/bin/python services/moderation/video_modesty_blur.py \
  --input /path/to/raw_video.mp4 \
  --output /path/to/blurred_output.mp4 \
  --conf 0.35
```

### Automated Server Environment Setup
```bash
npm run modesty:setup
# equivalent: bash services/moderation/setup_env.sh
```

Creates `.venv-yolo` (OpenCV + onnxruntime + ultralytics) for **server-side video blur** in `runVideoPipeline` / `amanah-video-worker`.

**PM2 deploys:** `scripts/update.sh` and `scripts/deploy.sh` run this automatically (alongside `.venv-moderation` for text). Soft-fail if setup breaks — uploads still work; feed uses runtime overlay.

**Required on host:**
- `.venv-yolo` (from setup above)
- ONNX weights at `public/models/yolo11n/model.onnx`
- Optional env: `MODESTY_PYTHON`, `MODESTY_SERVER_BLUR=0` to disable

**Docker app image:** not included yet (Node/ffmpeg only). For Docker deploys, bake `.venv-yolo` + models into the app/worker image or run blur on a PM2 host that has the venv. Do not confuse with the Compose `moderation` service (Najaf text only).
