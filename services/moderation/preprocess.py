import re
import unicodedata

def clean_mild(text):
    """
    Mild normalization intended for Sacred Text Safeguard (matches exact diacritics).
    - Strips HTML
    - Unicode NFKC normalization
    - Removes zero-width characters
    """
    if not text:
        return ""
        
    # 1. Strip HTML tags
    text = re.sub(r'<[^>]+>', '', text)
    
    # 2. Unicode NFKC normalization
    text = unicodedata.normalize('NFKC', text)
    
    # 3. Strip zero-width and control characters
    # \u200B-\u200F are zero width spaces/joiners/markers
    # \uFEFF is zero width no-break space
    zero_width_pattern = re.compile(r'[\u200B-\u200F\uFEFF]')
    text = zero_width_pattern.sub('', text)
    
    return text.strip()

def clean_aggressive(text):
    """
    Aggressive normalization intended for ML Models (Train & Serve).
    - Takes mild cleaned text as input
    - Normalizes Arabic letters (Alef, Yeh, Teh Marbuta)
    - Removes Kashida (Tatweel)
    - Removes Harakat/Tashkeel (Diacritics)
    - Collapses suspicious spacing (e.g., k.a.f.i.r or k a f i r)
    """
    # Start with mild cleaning
    text = clean_mild(text)
    
    # 4. Arabic letter normalization
    # Skip for Urdu to preserve native orthography (ئ, ؤ, etc.)
    urdu_chars = {'ں', 'ہ', 'ے', 'ٹ', 'ڈ', 'ڑ'}
    if not any(c in text for c in urdu_chars):
        # Alef variants -> Alef
        text = re.sub(r'[أإآٱ]', 'ا', text)
        # Alif Maqsura and Yeh with Hamza -> Yeh
        text = re.sub(r'[ىئ]', 'ي', text)
        # Waw with Hamza -> Waw
        text = re.sub(r'ؤ', 'و', text)
        # Teh Marbuta -> Heh
        text = re.sub(r'ة', 'ه', text)
    
    # 4b. Homoglyph Canonicalization (Cyrillic/Greek lookalikes to Latin)
    homoglyphs = {
        'а': 'a', 'о': 'o', 'е': 'e', 'с': 'c', 'р': 'p', 'х': 'x', 'у': 'y',
        'А': 'A', 'О': 'O', 'Е': 'E', 'С': 'C', 'Р': 'P', 'Х': 'X', 'У': 'Y'
    }
    for lookalike, standard in homoglyphs.items():
        text = text.replace(lookalike, standard)
        
    # We use explicit [URL] and [USER] tokens which both FastText and Transformers understand.
    # The punctuation stripper in step 8 has been updated to ignore [ and ] so these survive.
    text = re.sub(r'https?://\S+|www\.\S+', '[URL]', text)
    text = re.sub(r'@\w+', '[USER]', text)
    # We NO LONGER mask hashtags so the model can read the text inside them!
    
    # 5. Remove Kashida / Tatweel
    text = text.replace('ـ', '')
    
    # 5b. Uthmani Script Normalization
    # The Quran uses the Dagger Alef (\u0670) heavily (e.g. خٰلدون). 
    # Modern text uses regular Alef (خالدون). We map Dagger Alef to regular Alef 
    # so Uthmani script matches modern Imla'i spelling.
    text = text.replace('\u0670', 'ا')
    
    # 6. Remove Harakat/Tashkeel and all Quranic diacritics/symbols
    # This covers basic harakat (\u064B-\u065F), 
    # stop signs (\u06D6-\u06DC), and small high symbols (\u06DF-\u06E8, \u06EA-\u06ED)
    text = re.sub(r'[\u0610-\u061A\u064B-\u065F\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06ED]', '', text)
    
    # 6b. Collapse Repeated Characters (e.g., kaaaafir -> kafir)
    text = re.sub(r'(.)\1{2,}', r'\1', text)
    
    # 7. Collapse suspicious spacing BEFORE stripping punctuation
    # Looks for sequences of 3+ single characters separated by space or punctuation (including _)
    def collapse_spaced_words(match):
        raw = match.group(0)
        valid_1_letter_words = {
            'a', 'i', 'u', 'r', 'y', 'c', 'o', 'I', 'U', 'R', 'Y', 'C', 'O',
            'و', 'ف', 'ب', 'ك', 'ل', 'س', 'أ'
        }
        chars = re.findall(r'[a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF]', raw)
        if len(chars) > 2 and chars[0] in valid_1_letter_words and raw.startswith(chars[0] + ' '):
            return chars[0] + ' ' + ''.join(chars[1:])
        return ''.join(chars)
        
    text = re.sub(r'(?<![a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF])(?:[a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF][\s\.\-\_]+){2,}[a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF](?![a-zA-Z\u0600-\u06FF\u0900-\u097F\u0980-\u09FF])', collapse_spaced_words, text)
    
    # 7b. Preserve Hashtag token boundaries
    # Underscores in hashtags (e.g. #يا_كافر) get stripped, merging words.
    # Convert underscores and hashes to spaces so token boundaries are kept.
    text = text.replace('_', ' ').replace('#', ' ')
    
    # 8. Strip all general punctuation (commas, periods, etc.) but PRESERVE EMOJIS and BRACKETS
    # We remove standard ASCII punctuation explicitly instead of using a blanket [^\w\s] which destroys emojis.
    # We preserve [ and ] so that [URL] and [USER] tokens remain fully intact.
    # We also explicitly strip Arabic punctuation: comma (،), semicolon (؛), and question mark (؟).
    text = re.sub(r'[!"$%&\'()*+,\-./:;<=>?@\\^`{|}~،؛؟]', '', text)
    
    # Convert multiple spaces to a single space
    text = re.sub(r'\s+', ' ', text)
    
    return text.strip()


def clean_for_transformer(text):
    """
    Preprocessing optimized for transformer models (mmBERT-base).

    Philosophy: Only neutralize what the tokenizer CANNOT handle.
                Preserve everything the model CAN learn from.

    vs clean_aggressive (designed for FastText):
      ✅ KEPT   — zero-width chars, homoglyphs, spacing attacks, HTML, URLs
      ❌ REMOVED — diacritic stripping (mmBERT reads Arabic vowels natively)
      ❌ REMOVED — punctuation stripping (! vs ? carries sentiment signal)
      ❌ REMOVED — repeated char collapse (kaaaafir = emphasis/rage = useful signal)
    """
    if not text:
        return ""

    text = str(text)

    # 1. Strip HTML tags (pure noise, tokenizer can't parse DOM)
    text = re.sub(r'<[^>]+>', '', text)

    # 2. Unicode NFKC normalization (canonical form)
    text = unicodedata.normalize('NFKC', text)

    # 3. Strip zero-width / invisible characters (evasion attack)
    text = re.sub(r'[\u200B-\u200F\uFEFF\u00AD\u200D\u2060\u2061-\u2064]', '', text)

    # 4. Homoglyph canonicalization (Cyrillic/Greek lookalikes → Latin)
    _HOMOGLYPHS = {
        'а': 'a', 'о': 'o', 'е': 'e', 'с': 'c', 'р': 'p', 'х': 'x', 'у': 'y',
        'А': 'A', 'О': 'O', 'Е': 'E', 'С': 'C', 'Р': 'P', 'Х': 'X', 'У': 'Y',
        'і': 'i', 'ɡ': 'g', 'ƅ': 'b', 'ɗ': 'd',  # Extended homoglyphs
    }
    for fake, real in _HOMOGLYPHS.items():
        text = text.replace(fake, real)

    # 5. Arabic LETTER normalization (reduces vocabulary fragmentation)
    text = re.sub(r'[أإآٱ]', 'ا', text)
    text = re.sub(r'[ىئ]', 'ي', text)
    text = re.sub(r'ؤ', 'و', text)
    text = re.sub(r'ة', 'ه', text)
    text = text.replace('\u0670', 'ا')   # Dagger Alef
    text = text.replace('ـ', '')          # Kashida / Tatweel

    # 6. URL masking (noise reduction, privacy)
    text = re.sub(r'https?://\S+|www\.\S+', '[URL]', text)

    # 7. Mention masking (privacy — keep hashtag text, it's meaningful)
    text = re.sub(r'@\w+', '[USER]', text)

    # 8. Collapse spacing attacks (k a f i r → kafir, m.u.r.t.a.d → murtad)
    def _collapse_spaced(match):
        raw = match.group(0)
        _VALID_1CHAR = {
            'a', 'i', 'u', 'r', 'y', 'c', 'o', 'I', 'U', 'R', 'Y', 'C', 'O',
            'و', 'ف', 'ب', 'ك', 'ل', 'س', 'أ'
        }
        chars = re.findall(r'[a-zA-Z\u0600-\u06FF]', raw)
        if len(chars) > 2 and chars[0] in _VALID_1CHAR and raw.startswith(chars[0] + ' '):
            return chars[0] + ' ' + ''.join(chars[1:])
        return ''.join(chars)

    text = re.sub(
        r'(?<![a-zA-Z\u0600-\u06FF])'
        r'(?:[a-zA-Z\u0600-\u06FF][\s\.\-\_]+){2,}'
        r'[a-zA-Z\u0600-\u06FF]'
        r'(?![a-zA-Z\u0600-\u06FF])',
        _collapse_spaced, text
    )

    # 9. Normalize whitespace (collapse multiple spaces, strip edges)
    text = re.sub(r'\s+', ' ', text)

    return text.strip()

if __name__ == "__main__":
    print("=== Testing Text Preprocessor ===")
    
    test_cases = [
        # 1. HTML & Zero-width
        ("HTML Test", "This is <b>toxic</b> content \u200bwith hidden chars"),
        
        # 2. Arabic normalization & Diacritics
        ("Arabic Diacritics", "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ"), # Bismillah with tashkeel & Alef Wasla
        
        # 3. Arabic letter normalization
        ("Arabic Letters", "أحمد و إبراهيم و حياة و هُدَى"), # Alefs, Teh Marbuta, Alif Maqsura
        
        # 4. Kashida/Tatweel
        ("Kashida", "مـــرحـــبـــا"),
        
        # 5. Spacing evasion
        ("Spacing Evasion 1", "you are a k a f i r"),
        ("Spacing Evasion 2", "you are a m.u.r.t.a.d"),
        ("Spacing Evasion 3", "t-o-x-i-c user"),
        
        # 6. New Edge Cases: Hashtags & Repeated Characters
        ("Hashtag Masking", "Hate @user123 and #killthem"),
        ("Repeated Characters", "you are a kaaaafir and muuuuurtad")
    ]
    
    for name, raw_text in test_cases:
        print(f"\n--- {name} ---")
        print(f"RAW  : {raw_text}")
        print(f"MILD : {clean_mild(raw_text)}")
        print(f"AGGR : {clean_aggressive(raw_text)}")