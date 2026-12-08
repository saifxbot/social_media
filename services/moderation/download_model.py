import os
import sys
from huggingface_hub import hf_hub_download

REPO_ID = "bartowski/gemma-2-9b-it-GGUF"
FILENAME = "gemma-2-9b-it-Q4_K_M.gguf"
MODELS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
MIN_EXPECTED_SIZE_BYTES = 5_000_000_000  # Expected size ~5.4 GB

def download():
    os.makedirs(MODELS_DIR, exist_ok=True)
    target_path = os.path.join(MODELS_DIR, FILENAME)
    
    if os.path.exists(target_path):
        size_bytes = os.path.getsize(target_path)
        if size_bytes >= MIN_EXPECTED_SIZE_BYTES:
            size_mb = size_bytes / (1024 * 1024)
            print(f"✅ Verified moderation model exists at: {target_path} ({size_mb:.2f} MB)")
            return target_path
        else:
            print(f"⚠️ Model at {target_path} is partial ({size_bytes} bytes). Re-downloading...")
            try:
                os.remove(target_path)
            except OSError:
                pass

    print(f"📥 Downloading {FILENAME} from {REPO_ID} to {MODELS_DIR} (approx. 5.4 GB)...")
    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGING_FACE_HUB_TOKEN") or None
    
    file_path = hf_hub_download(
        repo_id=REPO_ID,
        filename=FILENAME,
        local_dir=MODELS_DIR,
        token=token
    )
    size_mb = os.path.getsize(file_path) / (1024 * 1024)
    print(f"✅ Download complete! Model saved to {file_path} ({size_mb:.2f} MB)")
    return file_path

if __name__ == "__main__":
    download()