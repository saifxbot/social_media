# Modesty models

```
public/models/
└── yolo11n/
    └── model.onnx   # Single YOLO gender detector (female / male @ 320×320)
```

## Setup

Place the ONNX gender model at:

```bash
public/models/yolo11n/model.onnx
```

Expected I/O:

- Input: `[1, 3, 320, 320]` float32 RGB 0–1 (letterboxed on grey `rgb(114,114,114)`)
- Output: `[1, 6, 2100]` — cx, cy, w, h, female score, male score
- Classes: `0 = female` (blur), `1 = male` (leave)

Browser and server video blur both load this one file. There is no second classifier stage.
