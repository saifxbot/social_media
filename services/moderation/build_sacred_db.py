import sqlite3
import urllib.request
import json
import os
from preprocess import clean_mild, clean_aggressive

DB_PATH = "sacred_texts.db"

def build_quran_db(cursor):
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS quran (
            surah_number INTEGER,
            ayah_number INTEGER,
            raw_text TEXT,
            mild_cleaned_text TEXT,
            aggressive_cleaned_text TEXT
        )
    ''')
    cursor.execute("DELETE FROM quran")
    
    editions = ["quran-uthmani", "en.sahih", "ur.jalandhry", "fr.hamidullah", "id.indonesian"]
    total_count = 0
    bismillah_prefix = "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ "
    
    for edition in editions:
        print(f"Downloading Quran ({edition})...")
        url = f"https://api.alquran.cloud/v1/quran/{edition}"
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req) as response:
            data = json.loads(response.read().decode())
            
        count = 0
        for surah in data['data']['surahs']:
            for ayah in surah['ayahs']:
                raw_text = ayah['text']
                
                # The API prepends Bismillah to Ayah 1 of every Surah (except Al-Fatiha).
                if ayah['numberInSurah'] == 1 and surah['number'] != 1 and raw_text.startswith(bismillah_prefix):
                    raw_text = raw_text.replace(bismillah_prefix, "")
                    
                cursor.execute(
                    "INSERT INTO quran (surah_number, ayah_number, raw_text, mild_cleaned_text, aggressive_cleaned_text) VALUES (?, ?, ?, ?, ?)",
                    (surah['number'], ayah['numberInSurah'], raw_text, clean_mild(raw_text), clean_aggressive(raw_text))
                )
                count += 1
                total_count += 1
        print(f"✅ Inserted {count} verses for {edition}.")
        
    print(f"🌟 Total Quran verses indexed: {total_count}")

def build_hadith_db(cursor):
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS hadith (
            hadith_number INTEGER,
            raw_text TEXT,
            mild_cleaned_text TEXT,
            aggressive_cleaned_text TEXT
        )
    ''')
    cursor.execute("DELETE FROM hadith")
    
    editions = ["ara-bukhari", "eng-bukhari", "urd-bukhari", "fra-bukhari", "ind-bukhari"]
    total_count = 0
    
    for edition in editions:
        print(f"Downloading Hadith ({edition})...")
        url = f"https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/{edition}.json"
        
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req) as response:
                data = json.loads(response.read().decode())
                
            count = 0
            for hadith in data.get('hadiths', []):
                raw_text = hadith.get('text', '')
                if not raw_text:
                    continue
                    
                cursor.execute(
                    "INSERT INTO hadith (hadith_number, raw_text, mild_cleaned_text, aggressive_cleaned_text) VALUES (?, ?, ?, ?)",
                    (hadith.get('hadithnumber'), raw_text, clean_mild(raw_text), clean_aggressive(raw_text))
                )
                count += 1
                total_count += 1
            print(f"✅ Inserted {count} hadiths for {edition}.")
        except Exception as e:
            print(f"❌ Failed to download/process {edition}: {e}")
            
    print(f"🌟 Total Hadiths indexed: {total_count}")

def build_all():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    build_quran_db(cursor)
    build_hadith_db(cursor)
    
    conn.commit()
    conn.close()
    print(f"\nSuccessfully built {DB_PATH}.")

if __name__ == "__main__":
    build_all()