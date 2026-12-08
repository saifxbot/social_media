#!/usr/bin/env python3
"""
Amanah video modesty blur: single YOLO gender model (female → full-body blur).
"""

import sys
import os
import json
import argparse
import subprocess
import cv2
import numpy as np


def parse_args():
    parser = argparse.ArgumentParser(description="Amanah Video Modesty Blurring Pipeline")
    parser.add_argument("--input", "-i", required=True, help="Path to input video")
    parser.add_argument("--output", "-o", required=True, help="Path to output video")
    parser.add_argument("--model", "-m", default="", help="Path to YOLO gender model (.onnx or .pt)")
    parser.add_argument("--conf", type=float, default=0.35, help="Detection confidence threshold")
    parser.add_argument("--blur-passes", type=int, default=3, help="Number of Gaussian blur passes")
    parser.add_argument("--blur-kernel", type=int, default=99, help="Gaussian blur kernel size (odd int)")
    parser.add_argument("--blur-sigma", type=float, default=30.0, help="Gaussian blur sigma")
    parser.add_argument("--frame-skip", type=int, default=1, help="Process every Nth frame (1 = all frames)")
    return parser.parse_args()


def resolve_model(custom_model=""):
    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    candidates = [
        custom_model,
        os.path.join(base_dir, "public/models/yolo11n/model.onnx"),
        os.path.join(base_dir, "services/moderation/models/model.onnx"),
    ]
    return next((p for p in candidates if p and os.path.exists(p)), "")


class GenderYoloRunner:
    """Single-pass YOLO gender detection (320x320)."""

    def __init__(self, model_path, conf=0.35, imgsz=320):
        self.conf = conf
        self.imgsz = imgsz
        self.model_path = model_path
        self.use_ultralytics = True
        try:
            from ultralytics import YOLO
            self.model = YOLO(model_path, task="detect")
        except Exception:
            self.use_ultralytics = False
            import onnxruntime as ort
            self.session = ort.InferenceSession(model_path)

    def detect(self, frame, width, height):
        detections = []
        if self.use_ultralytics:
            results = self.model(frame, imgsz=self.imgsz, conf=self.conf, verbose=False)
            for box in results[0].boxes:
                cls_id = int(box.cls[0])
                conf = float(box.conf[0])
                x1, y1, x2, y2 = map(int, box.xyxy[0])
                x1 = max(0, min(width, x1))
                y1 = max(0, min(height, y1))
                x2 = max(0, min(width, x2))
                y2 = max(0, min(height, y2))
                if x2 > x1 and y2 > y1:
                    cls_name = "female" if cls_id == 0 else "male"
                    detections.append((cls_name, conf, (x1, y1, x2, y2)))
        else:
            scale = min(self.imgsz / width, self.imgsz / height)
            nw, nh = int(width * scale), int(height * scale)
            resized = cv2.resize(frame, (nw, nh))
            canvas = np.full((self.imgsz, self.imgsz, 3), 114, dtype=np.uint8)
            dx = (self.imgsz - nw) // 2
            dy = (self.imgsz - nh) // 2
            canvas[dy:dy + nh, dx:dx + nw] = resized

            blob = canvas[:, :, ::-1].transpose(2, 0, 1).astype(np.float32) / 255.0
            blob = np.expand_dims(blob, 0)
            preds = self.session.run(None, {"images": blob})[0][0]

            boxes, confs, class_ids = [], [], []
            for i in range(preds.shape[1]):
                col = preds[:, i]
                cx, cy, bw, bh = col[0:4]
                c0, c1 = col[4], col[5]
                best_cls = 0 if c0 > c1 else 1
                best_conf = max(c0, c1)
                if best_conf > self.conf:
                    x1 = (cx - bw / 2 - dx) / scale
                    y1 = (cy - bh / 2 - dy) / scale
                    x2 = (cx + bw / 2 - dx) / scale
                    y2 = (cy + bh / 2 - dy) / scale
                    x1 = max(0, min(width, int(x1)))
                    y1 = max(0, min(height, int(y1)))
                    x2 = max(0, min(width, int(x2)))
                    y2 = max(0, min(height, int(y2)))
                    if x2 > x1 and y2 > y1:
                        boxes.append([x1, y1, x2 - x1, y2 - y1])
                        confs.append(float(best_conf))
                        class_ids.append(best_cls)

            if boxes:
                indices = cv2.dnn.NMSBoxes(boxes, confs, self.conf, 0.45)
                for idx in indices:
                    i = int(idx)
                    x, y, bw, bh = boxes[i]
                    cls_name = "female" if class_ids[i] == 0 else "male"
                    detections.append((cls_name, confs[i], (x, y, x + bw, y + bh)))

        return detections


def apply_heavy_blur(region, kernel_size=99, sigma=30.0, passes=3):
    if region.size == 0 or region.shape[0] < 4 or region.shape[1] < 4:
        return region
    k = kernel_size if kernel_size % 2 == 1 else kernel_size + 1
    k_w = min(k, region.shape[1] - (1 if region.shape[1] % 2 == 0 else 0))
    k_h = min(k, region.shape[0] - (1 if region.shape[0] % 2 == 0 else 0))
    k_w = max(3, k_w if k_w % 2 == 1 else k_w - 1)
    k_h = max(3, k_h if k_h % 2 == 1 else k_h - 1)

    blurred = region
    for _ in range(passes):
        blurred = cv2.GaussianBlur(blurred, (k_w, k_h), sigma)
    return blurred


def main():
    args = parse_args()
    input_path = os.path.abspath(args.input)
    output_path = os.path.abspath(args.output)

    if not os.path.exists(input_path):
        print(json.dumps({"success": False, "error": f"Input video not found: {input_path}"}))
        sys.exit(1)

    model_path = resolve_model(args.model)
    if not model_path:
        print(json.dumps({
            "success": False,
            "error": "YOLO gender model not found at public/models/yolo11n/model.onnx",
        }))
        sys.exit(1)

    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        print(json.dumps({"success": False, "error": f"Could not open video file: {input_path}"}))
        sys.exit(1)

    fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1

    temp_video = output_path + ".temp.mp4"
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    out = cv2.VideoWriter(temp_video, fourcc, fps, (width, height))
    if not out.isOpened():
        cap.release()
        print(json.dumps({"success": False, "error": "Could not create temporary output video writer"}))
        sys.exit(1)

    runner = GenderYoloRunner(model_path, conf=args.conf, imgsz=320)

    frame_count = 0
    blurred_frames = 0
    detected_class_counts = {}
    cached_boxes = []

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        frame_count += 1
        frame_was_blurred = False
        run_inference = (frame_count % max(1, args.frame_skip) == 0) or (not cached_boxes and frame_count == 1)

        if run_inference:
            cached_boxes = runner.detect(frame, width, height)

        for (cls_name, conf, (x1, y1, x2, y2)) in cached_boxes:
            detected_class_counts[cls_name] = detected_class_counts.get(cls_name, 0) + 1
            if cls_name != "female":
                continue

            pad_x = int((x2 - x1) * 0.05)
            pad_y = int((y2 - y1) * 0.05)
            bx1 = max(0, x1 - pad_x)
            by1 = max(0, y1 - pad_y)
            bx2 = min(width, x2 + pad_x)
            by2 = min(height, y2 + pad_y)

            frame[by1:by2, bx1:bx2] = apply_heavy_blur(
                frame[by1:by2, bx1:bx2],
                kernel_size=args.blur_kernel,
                sigma=args.blur_sigma,
                passes=args.blur_passes,
            )
            frame_was_blurred = True

        if frame_was_blurred:
            blurred_frames += 1

        out.write(frame)

        if frame_count % 30 == 0:
            progress = int((frame_count / total_frames) * 100)
            sys.stderr.write(f"PROGRESS:{progress}\n")
            sys.stderr.flush()

    cap.release()
    out.release()

    try:
        remux_cmd = [
            "ffmpeg", "-y",
            "-i", temp_video,
            "-i", input_path,
            "-map", "0:v:0",
            "-map", "1:a:0?",
            "-c:v", "libx264",
            "-preset", "fast",
            "-crf", "22",
            "-c:a", "aac",
            "-shortest",
            output_path,
        ]
        subprocess.run(remux_cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
        if os.path.exists(temp_video):
            os.remove(temp_video)
    except Exception:
        if os.path.exists(temp_video):
            if os.path.exists(output_path):
                os.remove(output_path)
            os.rename(temp_video, output_path)

    print(json.dumps({
        "success": True,
        "is_blurred": blurred_frames > 0,
        "blurred_frames": blurred_frames,
        "total_frames": frame_count,
        "detected_classes": detected_class_counts,
        "model_type": "yolo_gender_single_stage",
        "output_path": output_path,
    }))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(json.dumps({"success": False, "error": str(exc)}))
        sys.exit(1)
