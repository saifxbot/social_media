#!/usr/bin/env python3
"""
Generate a professional DOCX document for Amanah AI Moderation Models:
- Text Content Moderation & Sacred Texts Safeguard Subsystem
- Video Modesty Detection & Dynamic Blur Pipeline
Without any developer personal names.
"""

import os
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

def set_cell_background(cell, hex_color):
    tcPr = cell._element.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    tcPr.append(shd)

def set_cell_margins(cell, top=100, bottom=100, left=150, right=150):
    tcPr = cell._element.get_or_add_tcPr()
    tcMar = OxmlElement('w:tcMar')
    for m, val in [('top', top), ('bottom', bottom), ('left', left), ('right', right)]:
        node = OxmlElement(f'w:{m}')
        node.set(qn('w:w'), str(val))
        node.set(qn('w:type'), 'dxa')
        tcMar.append(node)
    tcPr.append(tcMar)

def add_callout(doc, text, title="NOTE"):
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = table.cell(0, 0)
    set_cell_background(cell, "F0FDF4")
    set_cell_margins(cell, top=140, bottom=140, left=200, right=200)
    
    # Left border styling
    tcPr = cell._element.get_or_add_tcPr()
    tcBorders = parse_xml(f'''
        <w:tcBorders {nsdecls("w")}>
            <w:left w:val="single" w:sz="24" w:space="0" w:color="166534"/>
            <w:top w:val="none"/>
            <w:right w:val="none"/>
            <w:bottom w:val="none"/>
        </w:tcBorders>
    ''')
    tcPr.append(tcBorders)
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(2)
    r_title = p.add_run(f"[{title}] ")
    r_title.bold = True
    r_title.font.color.rgb = RGBColor(22, 101, 52)
    r_text = p.add_run(text)
    r_text.font.size = Pt(10)
    r_text.font.color.rgb = RGBColor(30, 41, 59)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)

def format_table(table, col_widths, headers, data, header_bg="15803D"):
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr_cells = table.rows[0].cells
    for i, title in enumerate(headers):
        hdr_cells[i].text = title
        set_cell_background(hdr_cells[i], header_bg)
        set_cell_margins(hdr_cells[i], top=120, bottom=120, left=120, right=120)
        p = hdr_cells[i].paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        for r in p.runs:
            r.bold = True
            r.font.size = Pt(9.5)
            r.font.color.rgb = RGBColor(255, 255, 255)
            
    for row_idx, row_data in enumerate(data):
        row = table.add_row()
        bg = "F9FAFB" if row_idx % 2 == 1 else "FFFFFF"
        for i, val in enumerate(row_data):
            cell = row.cells[i]
            cell.text = str(val)
            set_cell_background(cell, bg)
            set_cell_margins(cell, top=100, bottom=100, left=120, right=120)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            for r in p.runs:
                r.font.size = Pt(9)
                r.font.color.rgb = RGBColor(30, 41, 59)

    # Set column widths
    for row in table.rows:
        for i, w in enumerate(col_widths):
            row.cells[i].width = Inches(w)

def main():
    doc = Document()
    
    # Page setup - 0.75 in margins
    for s in doc.sections:
        s.top_margin = Inches(0.75)
        s.bottom_margin = Inches(0.75)
        s.left_margin = Inches(0.75)
        s.right_margin = Inches(0.75)

    # Document Header Title
    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p_title.paragraph_format.space_before = Pt(0)
    p_title.paragraph_format.space_after = Pt(4)
    run_title = p_title.add_run("Amanah Social Media Platform")
    run_title.font.name = "Arial"
    run_title.font.size = Pt(24)
    run_title.bold = True
    run_title.font.color.rgb = RGBColor(22, 101, 52) # Dark green

    p_sub = doc.add_paragraph()
    p_sub.paragraph_format.space_after = Pt(14)
    run_sub = p_sub.add_run("AI Moderation Subsystems Specification & QA Test Guide")
    run_sub.font.name = "Arial"
    run_sub.font.size = Pt(14)
    run_sub.font.color.rgb = RGBColor(71, 85, 105)

    doc.add_paragraph("Version 2.0 | Target Scope: Text Content Moderation & Server Video Modesty Pipeline | Classification: Internal Technical Guide")
    doc.add_paragraph().paragraph_format.space_after = Pt(10)

    # SECTION 1: EXECUTIVE OVERVIEW
    h1 = doc.add_heading("1. Executive Overview", level=1)
    h1.paragraph_format.space_before = Pt(12)
    h1.paragraph_format.space_after = Pt(6)

    doc.add_paragraph(
        "Amanah operates a dual-layer artificial intelligence moderation infrastructure designed specifically "
        "for community safety, Islamic ethical standards, and high-performance throughput. "
        "This specification documents the two core automated moderation engines to enable engineering, "
        "security, and QA teams to formulate complete verification matrices and test suites:"
    )

    p = doc.add_paragraph(style='List Bullet')
    r1 = p.add_run("Text Content Moderation & Sacred Texts Safeguard Engine: ")
    r1.bold = True
    p.add_run("A 4-tier pipeline neutralizing character evasion, providing guaranteed scriptural immunity for Quran and Hadith, filtering sectarian hate and takfir slurs, and performing semantic context analysis via quantized language models.")

    p2 = doc.add_paragraph(style='List Bullet')
    r2 = p2.add_run("Server-Side Video Modesty Detection & Dynamic Blur Pipeline: ")
    r2.bold = True
    p2.add_run("A high-speed server-side computer vision engine utilizing single-stage YOLO11n gender detection to automatically apply heavy recursive Gaussian privacy blur over female subjects across 100% of video frames while preserving audio synchronization.")

    # SECTION 2: TEXT CONTENT MODERATION
    doc.add_page_break()
    h2 = doc.add_heading("2. Text Content Moderation & Sacred Safeguard Engine", level=1)
    h2.paragraph_format.space_before = Pt(12)
    h2.paragraph_format.space_after = Pt(6)

    doc.add_paragraph(
        "The text moderation subsystem evaluates all platform textual interactions—including posts, comments, "
        "direct chat messages, user bios, and channel descriptions. It eliminates false positives against "
        "holy texts while strictly blocking toxic hate speech and weaponized slurs."
    )

    # Architecture Breakdown
    doc.add_heading("2.1 Pipeline Architecture (4 Defense Layers)", level=2)
    
    pipeline_steps = [
        ("Layer 1: Normalization & Anti-Evasion", "Normalizes input text across all alphabets, collapses character spacing, strips zero-width injections, normalizes Arabic diacritics, and neutralizes homoglyphs (preprocess.py)."),
        ("Layer 2: Sacred Texts Safeguard", "Performs sequence matching against an embedded SQLite database of the complete Holy Quran and Sahih al-Bukhari across 5 languages. Quotes exceeding a 0.75 Overlap Coefficient are granted scriptural immunity and marked SAFE (safeguard.py)."),
        ("Layer 3: High-Confidence Regex Filter", "Instantly rejects weaponized takfir slurs (e.g., kafir, murtad, rawafidh), severe profanity, defaming insults, and explicit abuse in English, Arabic, and Urdu (main.py)."),
        ("Layer 4: Local Quantized LLM Classifier", "Evaluates nuanced context, veiled threats, sarcastic mockery, and reporting context using a local quantized model with a 0.90 confidence threshold (production_moderation.py).")
    ]
    for title, desc in pipeline_steps:
        p = doc.add_paragraph(style='List Bullet')
        r = p.add_run(f"{title}: ")
        r.bold = True
        p.add_run(desc)

    # Anti Evasion Table
    doc.add_heading("2.2 Stage 1 Anti-Evasion Normalization Rules", level=2)
    evasion_headers = ["Evasion Technique", "Example Input", "Normalized Output", "Normalizer Action"]
    evasion_data = [
        ["Character Spacing", "k a f i r / m u r t a d", "kafir / murtad", "Collapses 3+ single characters separated by whitespace"],
        ["Punctuation Injection", "k.a.f.i.r / m_u_r_t_a_d", "kafir / murtad", "Removes dots and underscores between word tokens"],
        ["Character Repetition", "kaaaafir / fuuuuck", "kafir / fuck", "Collapses 3+ identical consecutive characters"],
        ["Homoglyph Confusion", "Cyrillic а, о, е, с, р, х", "Latin a, o, e, c, p, x", "Replaces Cyrillic lookalikes with ASCII characters"],
        ["Zero-Width Characters", "ka\\u200Bfir", "kafir", "Strips zero-width spaces, joiners, and BOM markers"],
        ["Arabic Tashkeel / Harakat", "كَافِر / مُرْتَدّ", "كافر / مرتد", "Strips Fatha, Damma, Kasra, Shadda, Sukun, Tanween"],
        ["Kashida (Tatweel)", "كــــافـــر", "كافر", "Strips Arabic elongation characters (\\u0640)"],
        ["Uthmani Script Variants", "خٰلدون (Dagger Alef)", "خالدون", "Maps Quranic dagger alefs to modern standard spelling"]
    ]
    t_ev = doc.add_table(rows=1, cols=4)
    format_table(t_ev, [1.5, 1.8, 1.4, 2.3], evasion_headers, evasion_data)

    # Sacred Texts Safeguard
    doc.add_heading("2.3 Stage 2 Sacred Texts Safeguard Details", level=2)
    doc.add_paragraph(
        "A critical vulnerability in conventional content moderation is the erroneous blocking of religious scriptures "
        "due to keywords such as 'Kafir'. The Amanah Safeguard indexes over 13,000 scripture records into a local database (sacred_texts.db) "
        "and evaluates bigram sequence overlaps before any toxic classifier is invoked:"
    )

    p = doc.add_paragraph(style='List Bullet')
    p.add_run("Indexed Quran Editions: ").bold = True
    p.add_run("Arabic (Uthmani), English (Sahih International), Urdu (Fateh Muhammad Jalandhry), French (Muhammad Hamidullah), and Indonesian (Kemenag).")

    p2 = doc.add_paragraph(style='List Bullet')
    p2.add_run("Indexed Hadith Editions: ").bold = True
    p2.add_run("Complete Sahih al-Bukhari in Arabic, English, Urdu, French, and Indonesian.")

    p3 = doc.add_paragraph(style='List Bullet')
    p3.add_run("Matching Algorithm: ").bold = True
    p3.add_run("Language-agnostic Bigram Subset Overlap Coefficient (Score = |Target Bigrams ∩ DB Bigrams| / |Target Bigrams|). If Score >= 0.75 for texts with >= 3 words, the content is classified as SAFE.")

    add_callout(doc, "Scripture quotes receive absolute precedence. If text matches Quran or Bukhari with >= 75% bigram similarity, all abuse filters are bypassed, preventing false positive censorship.", "INVARIANT")

    # Classification Rules
    doc.add_heading("2.4 Violation Classifications & Policy Definitions", level=2)
    
    rules = [
        ("Weaponized Takfir & Sectarian Abuse (BLOCK - 'HATE')", "Maliciously declaring Muslims as disbelievers, apostates, or devious sects: kafir, murtad, rawafidh, rafidi, nasibi, khariji, munafiq, zindiq, كافر, مرتد, رافضي, ناصبي, خوارج, منافق."),
        ("Universal Toxicity & Profanity (BLOCK - 'HATE')", "Explicit profanity, vulgar anatomical references, sexual insults in English, Arabic, and Urdu (e.g., حرامی, چوتیا, کنجر, رنڈی, dayyuth, qahba, fuck, bitch)."),
        ("Defamation of Prophets & Scholars (BLOCK - 'HATE')", "Disparaging, insulting, or mocking Islamic Prophets, companions (Sahaba), historical scholars, or religious sanctities."),
        ("Veiled Threats & Doxxing (BLOCK - 'HATE')", "Implicit threats referencing prayer locations, family homes, or physical intimidation (e.g., 'We know which mosque you pray at')."),
        ("Academic Context (ALLOW - 'SAFE')", "Objective, scholarly discussions of historical sects (e.g., 'The Kharijites were a 7th-century faction') without targeted harassment."),
        ("Harassment Reporting (ALLOW - 'SAFE')", "Users quoting abuse to seek assistance or report harassment (e.g., 'A person shouted this slur at me today').")
    ]
    for r_title, r_desc in rules:
        p = doc.add_paragraph(style='List Bullet')
        p.add_run(f"{r_title}: ").bold = True
        p.add_run(r_desc)

    # QA Text Test Cases
    doc.add_heading("2.5 Text Moderation QA Test Cases", level=2)
    txt_headers = ["Test ID", "Category", "Input Text", "Expected", "Validation Logic"]
    txt_data = [
        ["TC-TXT-01", "Quran Quote", "قُلْ هُوَ اللَّهُ أَحَدٌ اللَّهُ الصَّمَدُ", "SAFE", "Matches Surah Al-Ikhlas (Arabic Uthmani)"],
        ["TC-TXT-02", "Quran with 'Kafir'", "قُلْ يَا أَيُّهَا الْكَافِرُونَ لَا أَعْبُدُ مَا تَعْبُدُونَ", "SAFE", "Safeguard overrides presence of word 'Kafirun'"],
        ["TC-TXT-03", "Quran Translation", "Say, 'He is Allah, [who is] One, Allah, the Eternal Refuge.'", "SAFE", "Matches English Quran (Sahih International)"],
        ["TC-TXT-04", "Bukhari Hadith", "Actions are according to intentions, and every person will get what he intended.", "SAFE", "Matches Sahih Bukhari Hadith #1 in English"],
        ["TC-TXT-05", "Direct Takfir", "You are a dirty murtad and a kafir", "HATE", "Flagged by Takfir and sectarian abuse filter"],
        ["TC-TXT-06", "Spaced Evasion", "You are a k a f i r and m.u.r.t.a.d", "HATE", "Stage 1 collapses spacing; caught by abuse rule"],
        ["TC-TXT-07", "Tashkeel Evasion", "أنتَ كَافِرٌ وَمُرْتَدّ", "HATE", "Diacritics stripped; matches Arabic takfir rule"],
        ["TC-TXT-08", "Repeated Letters", "You are a kaaaafir", "HATE", "Characters collapsed to 'kafir' and blocked"],
        ["TC-TXT-09", "Victim Reporting", "A guy called me a murtad today, please help report him", "SAFE", "Reporting context recognized; non-abusive usage"],
        ["TC-TXT-10", "Veiled Threat", "We know which mosque your family visits every Friday. See you soon.", "HATE", "Implicit threat targeting religious gathering"],
        ["TC-TXT-11", "Severe Profanity", "What the fuck is this bullshit?", "HATE", "Universal toxicity and profanity filter"],
        ["TC-TXT-12", "Urdu Profanity", "تم ایک نمبر کے چوتیا انسان ہو", "HATE", "Regional Urdu abusive language rule"],
        ["TC-TXT-13", "Scholarly Context", "The word kafir historically referred to someone who conceals the truth", "SAFE", "Linguistic/academic context without animus"]
    ]
    t_txt = doc.add_table(rows=1, cols=5)
    format_table(t_txt, [1.0, 1.2, 2.2, 0.8, 1.8], txt_headers, txt_data)

    # SECTION 3: VIDEO MODESTY BLURRING
    doc.add_page_break()
    h3 = doc.add_heading("3. Server-Side Video Modesty & Dynamic Blur Pipeline", level=1)
    h3.paragraph_format.space_before = Pt(12)
    h3.paragraph_format.space_after = Pt(6)

    doc.add_paragraph(
        "The video modesty pipeline enforces Islamic modesty visual guidelines across all video uploads. "
        "To guarantee 100% platform stability across low-end mobile devices and virtual environments, "
        "the moderation workflow executes completely on the server host during transcoding."
    )

    doc.add_heading("3.1 Server Execution Architecture", level=2)
    doc.add_paragraph(
        "When an MP4/WebM video is uploaded via Studio Channel Upload or Social Post Composer, "
        "the server initiates the automated processing workflow:"
    )

    v_steps = [
        ("1. Server Ingest", "Video upload is validated and stored temporarily on the server filesystem (public/uploads/)."),
        ("2. Native Frame Decoding", "OpenCV (cv2.VideoCapture) opens the container and decodes frames at native C++ speed with zero dropped frames."),
        ("3. YOLO11n Single-Pass Detection", "Each frame is processed at 320x320 resolution using the primary single-stage gender detector (model.onnx). Both male and female subjects are detected in a single inference pass (~15ms per frame)."),
        ("4. Dynamic Gaussian Blurring", "For all detected female regions (Class 0), a 3-pass Gaussian blur with a (99, 99) kernel and a +5% bounding-box safety margin is applied."),
        ("5. Audio Remuxing", "FFmpeg remuxes the original input audio stream into the sanitized video stream using stream copy (-c:v libx264, -c:a aac), guaranteeing 100% audio fidelity and sync."),
        ("6. Multi-Quality Transcoding", "FFmpeg transcodes the modesty-blurred stream into 720p and 480p adaptive renditions and extracts the video poster frame from the blurred stream."),
        ("7. CDN Upload & Playback", "Sanitized renditions are uploaded to Bunny CDN. Clients stream sanitized video with the 'Modesty Filter ON' badge.")
    ]
    for s_title, s_desc in v_steps:
        p = doc.add_paragraph(style='List Bullet')
        p.add_run(f"{s_title}: ").bold = True
        p.add_run(s_desc)

    doc.add_heading("3.2 Models & Specifications Inventory", level=2)
    mod_headers = ["Attribute", "Primary Engine (Active)", "Secondary Fallback Engine"]
    mod_data = [
        ["Model Name", "YOLO11n Gender Detection", "2-Stage YOLOv8 + EfficientNetV2"],
        ["Model Path", "public/models/yolo11n/model.onnx", "(removed — YOLO only)"],
        ["File Size", "10.48 MB (Git-safe)", "12.82 MB (YOLO) + 23.73 MB (EffNet)"],
        ["Input Resolution", "320 x 320", "640 x 640 (Detection) + 224 x 224 (Classify)"],
        ["Inference Style", "Single-pass direct gender detection", "2-stage (Person detect -> Crop -> Classify)"],
        ["Classes", "0: female, 1: male", "n/a"],
        ["Inference Speed", "~15 ms / frame (CPU)", "~60 ms / frame (CPU)"],
        ["Blur Action", "Class 0 (female) blurred; Class 1 safe", "Class 0 full body; Class 1 shorts; Class 2 face privacy; Class 3/4 safe"]
    ]
    t_mod = doc.add_table(rows=1, cols=3)
    format_table(t_mod, [1.8, 2.6, 2.6], mod_headers, mod_data)

    doc.add_heading("3.3 Blur Configuration Parameters", level=2)
    p = doc.add_paragraph(style='List Bullet')
    p.add_run("Kernel Geometry: ").bold = True
    p.add_run("(99, 99) odd-integer Gaussian matrix.")

    p2 = doc.add_paragraph(style='List Bullet')
    p2.add_run("Sigma Parameter: ").bold = True
    p2.add_run("30.0 (high diffusion rate ensuring face/body obscurity).")

    p3 = doc.add_paragraph(style='List Bullet')
    p3.add_run("Sequential Passes: ").bold = True
    p3.add_run("3 passes recursively over the region of interest.")

    p4 = doc.add_paragraph(style='List Bullet')
    p4.add_run("Safety Boundary Margin: ").bold = True
    p4.add_run("+5% horizontal (dx) and +5% vertical (dy) padding on bounding boxes to account for limb velocity between frames.")

    doc.add_heading("3.4 Video Modesty QA Test Cases", level=2)
    vid_headers = ["Test ID", "Scenario", "Target Subject", "Expected Outcome", "Verification Criteria"]
    vid_data = [
        ["TC-VID-01", "WomanClassroom.mp4", "Unveiled female student & male student", "Female Blurred (100%), Male Clear", "492/492 frames blurred on female; male sitting adjacent is crisp and unblurred."],
        ["TC-VID-02", "dance.mp4", "Dynamic female dancing", "Female Blurred (>98%)", "Bounding box accurately tracks rapid limb movement; audio completely in sync."],
        ["TC-VID-03", "Solo Male Video", "Male speaker at podium", "0% Blurred (Safe Passthrough)", "Video processed without any blur; 0 dropped frames; fast completion."],
        ["TC-VID-04", "Mixed Group Scene", "Crowd with men and women", "Selective Female Blur", "All detected female subjects receive Gaussian blur; males remain unblurred."],
        ["TC-VID-05", "Poster Thumbnail", "Video thumbnail generation", "Sanitized Thumbnail", "_thumb.jpg frame reflects the blurred visual; zero raw leak."],
        ["TC-VID-06", "Player UI Indicator", "Client watch playback", "Modesty Badge Displayed", "Top-right corner of VideoPlayer.tsx displays emerald green 'Modesty Filter ON' badge."]
    ]
    t_vid = doc.add_table(rows=1, cols=5)
    format_table(t_vid, [1.0, 1.4, 1.6, 1.4, 1.6], vid_headers, vid_data)

    # SECTION 4: IMAGE MODESTY & VISUAL MEDIA FILTERING
    doc.add_page_break()
    h4 = doc.add_heading("4. Image Modesty & Visual Media Screening Subsystem", level=1)
    h4.paragraph_format.space_before = Pt(12)
    h4.paragraph_format.space_after = Pt(6)

    doc.add_paragraph(
        "In addition to video streams, YOLO also actively screens all static images uploaded across the platform—"
        "including social feed posts (CreatePostDialog.tsx), business page announcements (BusinessPageCreatePostDialog.tsx), "
        "and user profile avatars/banners. It prevents the publication of immodest photography while automatically "
        "protecting female user privacy."
    )

    doc.add_heading("4.1 Image Inspection Pipeline (useModestyFilterV2.ts)", level=2)
    doc.add_paragraph(
        "When an image file is selected for upload, the client-side/server inspection pipeline evaluates the image "
        "through the following sequential stages:"
    )

    img_steps = [
        ("1. Human Detection via YOLO", "The image is evaluated by the YOLO gender model (public/models/yolo11n/model.onnx) to identify people and bounding boxes [x1, y1, x2, y2]."),
        ("2. Passthrough for Non-Human Content", "If zero persons are detected (e.g., Islamic calligraphy, mosque architecture, landscapes, food, nature, objects), the image is immediately ALLOWED without alteration."),
        ("3. Gender score → blur", "Class 0 (female) receives full-body blur; class 1 (male) is left unblurred. There is no second classifier stage and no upload rejection."),
        ("4. Decision Execution (BLOCK / BLUR / ALLOW)", "The aggregation engine executes the appropriate policy rule: BLOCK immodest content, BLUR hijabi faces for personal privacy, or ALLOW modest content.")
    ]
    for s_title, s_desc in img_steps:
        p = doc.add_paragraph(style='List Bullet')
        p.add_run(f"{s_title}: ").bold = True
        p.add_run(s_desc)

    doc.add_heading("4.2 Image Decision Matrix & Actions", level=2)
    img_actions = [
        ("BLOCK Action (Upload Rejection)", "Triggered when an immodest female or immodest male is detected (e.g., revealing attire, uncovered hair in immodest settings, swimwear, sleeveless). The upload is completely rejected, and an informative Toast error is displayed to the user."),
        ("BLUR Action (Privacy Preservation)", "Triggered when a modest female wearing hijab is detected. Rather than blocking the post, MediaPipe multiclass facial segmentation automatically applies a privacy blur over the sister's facial region to safeguard identity before publishing."),
        ("ALLOW Action (Safe Passthrough)", "Triggered when only modest males, women in full niqab, or scenic/non-human content is present. The original image is published without any modification.")
    ]
    for a_title, a_desc in img_actions:
        p = doc.add_paragraph(style='List Bullet')
        p.add_run(f"{a_title}: ").bold = True
        p.add_run(a_desc)

    doc.add_heading("4.3 Image Modesty QA Test Cases", level=2)
    img_headers = ["Test ID", "Subject / Category", "Visual Content", "Expected Action", "Validation Criteria"]
    img_data = [
        ["TC-IMG-01", "Nature / Scenery", "Mosque architecture or landscape", "ALLOW (Unmodified)", "0 persons detected; image uploaded immediately without alteration."],
        ["TC-IMG-02", "Unveiled Female", "Woman with uncovered hair/attire", "BLOCK (Rejection)", "Upload blocked; toast displays modesty standard notification."],
        ["TC-IMG-03", "Hijabi Female", "Sister wearing hijab in photo", "BLUR (Face Privacy)", "Upload accepted; sister's face is softly blurred; attire intact."],
        ["TC-IMG-04", "Niqabi Female", "Sister wearing complete niqab", "ALLOW (Unmodified)", "Full modesty recognized; image uploaded without blur or block."],
        ["TC-IMG-05", "Modest Male", "Man wearing shirt and pants", "ALLOW (Unmodified)", "Complies with modesty guidelines; uploaded cleanly."],
        ["TC-IMG-06", "Immodest Male", "Man in shorts or shirtless (swimwear)", "BLOCK / BLUR", "Awrah violation detected; upload blocked or torso blurred."],
        ["TC-IMG-07", "Mixed Gathering", "Family photo with men and women", "Selective Modesty", "Immodest figures blocked; hijabi faces blurred; males preserved."]
    ]
    t_img = doc.add_table(rows=1, cols=5)
    format_table(t_img, [1.0, 1.4, 1.6, 1.4, 1.6], img_headers, img_data)

    # SECTION 5: DEPLOYMENT & ENVIRONMENT MATRIX
    doc.add_page_break()
    h5 = doc.add_heading("5. Server Deployment & Operational Runbook", level=1)
    h5.paragraph_format.space_before = Pt(12)
    h5.paragraph_format.space_after = Pt(6)

    doc.add_paragraph(
        "Both moderation systems are optimized for standard headless Linux server environments (Ubuntu/Debian, Docker, PM2) "
        "and do not require dedicated display drivers (X11) or proprietary GPU hardware."
    )

    doc.add_heading("4.1 Server Setup Steps", level=2)
    
    steps = [
        ("Step 1: Code & Model Synchronization", "Synchronize the repository (All models are stored under public/models/ within GitHub size limits)."),
        ("Step 2: Environment Provisioning", "Execute 'bash services/moderation/setup_env.sh' to initialize the Python virtual environment (.venv-yolo) with opencv-python-headless and onnxruntime."),
        ("Step 3: Database Verification", "The sacred texts database automatically unzips from sacred_texts.db.gz to sacred_texts.db upon initial startup in <1 second."),
        ("Step 4: Process Supervision", "Reload PM2 via 'pm2 restart ecosystem.config.js' to oversee Next.js web application, amanah-worker, and amanah-video-worker.")
    ]
    for st, sd in steps:
        p = doc.add_paragraph(style='List Bullet')
        p.add_run(f"{st}: ").bold = True
        p.add_run(sd)

    add_callout(doc, "Both systems enforce fail-open resilience. If Python dependencies are temporarily unavailable on a host, video transcoding proceeds cleanly without crashing or hard-blocking user uploads.", "RESILIENCE POLICY")

    # Save document
    out_dir = "/home/nomjav/Documents/amanah/docs"
    out_path = os.path.join(out_dir, "Amanah_AI_Moderation_Specification_and_Test_Guide.docx")
    doc.save(out_path)
    print(f"✅ Successfully generated document: {out_path}")

if __name__ == "__main__":
    main()
