import json
import os
import sys
import time
import traceback
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from typing import Dict, Any

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
if CURRENT_DIR not in sys.path:
    sys.path.insert(0, CURRENT_DIR)
os.chdir(CURRENT_DIR)

from safeguard import check_sacred_text_safeguard
import production_moderation

class ModerationHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, data: Dict[str, Any]):
        response_bytes = json.dumps(data).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(response_bytes)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.end_headers()
        self.wfile.write(response_bytes)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.end_headers()

    def do_GET(self):
        if self.path in ['/v1/health', '/health', '/']:
            db_path = os.path.join(CURRENT_DIR, "sacred_texts.db")
            model_path = production_moderation.MODEL_PATH
            self._send_json(200, {
                "status": "ok",
                "service": "moderation-najaf",
                "db_exists": os.path.exists(db_path),
                "model_downloaded": os.path.exists(model_path),
                "model_file": production_moderation.HF_FILENAME,
                "llm_loaded": production_moderation.is_model_loaded(),
                "llm_ready": production_moderation.is_model_ready()
            })
        else:
            self._send_json(404, {"error": "Not Found"})

    def do_POST(self):
        received_at = time.monotonic()
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')
        try:
            payload = json.loads(body) if body else {}
        except Exception:
            self._send_json(400, {"error": "Invalid JSON payload"})
            return

        text = payload.get("text", "")

        try:
            if self.path == '/v1/safeguard':
                threshold = float(payload.get("threshold", 0.75))
                is_sacred, score = check_sacred_text_safeguard(text, threshold=threshold)
                self._send_json(200, {
                    "is_sacred": is_sacred,
                    "score": score
                })
            elif self.path in ['/v1/classify', '/v1/moderate']:
                if not production_moderation.is_model_ready():
                    self._send_json(503, {
                        "error": "service_warming_up",
                        "message": "Content moderation engine is warming up, please retry in a moment"
                    })
                    return
                # timeout_ms: how long the caller will wait. Requests that can't be
                # answered in time are skipped so they don't hold up the queue.
                timeout_ms = payload.get("timeout_ms")
                deadline = received_at + float(timeout_ms) / 1000 if timeout_ms else None
                try:
                    result = production_moderation.classify_text(text, deadline=deadline)
                except production_moderation.DeadlineExceeded:
                    self._send_json(503, {
                        "error": "deadline_exceeded",
                        "message": "Request skipped: it could not be answered before the caller's timeout"
                    })
                    return
                if result.get("label") == "ERROR" or result.get("source") == "error":
                    self._send_json(500, {
                        "error": "classification_failed",
                        "details": result
                    })
                else:
                    self._send_json(200, result)
            else:
                self._send_json(404, {"error": "Endpoint not found"})
        except Exception as e:
            trace = traceback.format_exc()
            print(f"❌ Error in {self.path}: {e}\n{trace}")
            self._send_json(500, {
                "error": str(e),
                "type": type(e).__name__,
                "traceback": trace
            })

def run_server(port: int = 8000, host: str = '0.0.0.0'):
    server_address = (host, port)
    httpd = ThreadingHTTPServer(server_address, ModerationHandler)
    print(f"🚀 Moderation Najaf microservice running at http://{host}:{port}")

    # Eagerly boot up LLM into RAM and warmup prompt cache at server start!
    import threading
    def eager_boot():
        try:
            if not os.path.exists(production_moderation.MODEL_PATH):
                print(f"📥 Model not found at {production_moderation.MODEL_PATH}. Starting background download...")
                from download_model import download
                download()

            if os.path.exists(production_moderation.MODEL_PATH):
                print("🔄 Model file located. Warming up LLM engine...")
                production_moderation.warmup()
                print("✅ Moderation LLM engine warm and ready!")
            else:
                print("⚠️ Model file still not found on disk after download attempt.")
        except Exception as err:
            print(f"⚠️ Eager load error: {err}")
            traceback.print_exc()

    threading.Thread(target=eager_boot, daemon=True).start()


    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping moderation server...")
        httpd.server_close()

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8000))
    host = os.environ.get('HOST', '0.0.0.0')
    run_server(port=port, host=host)
