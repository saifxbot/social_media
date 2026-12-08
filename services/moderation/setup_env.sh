#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$DIR/../.." && pwd)"

echo "=== Amanah AI Video Modesty Environment Setup ==="

if [ ! -d "$ROOT_DIR/.venv-yolo" ]; then
  echo "Creating .venv-yolo virtual environment at $ROOT_DIR/.venv-yolo..."
  python3 -m venv "$ROOT_DIR/.venv-yolo"
fi

echo "Installing/verifying video modesty requirements..."
"$ROOT_DIR/.venv-yolo/bin/pip" install --upgrade pip
"$ROOT_DIR/.venv-yolo/bin/pip" install -r "$DIR/requirements.txt"

echo "Testing video modesty installation..."
"$ROOT_DIR/.venv-yolo/bin/python" -c "import cv2, onnxruntime, numpy; print('✅ All video modesty dependencies verified successfully!')"

echo "=== Setup Complete ==="
