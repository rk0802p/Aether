# Assets

Record the source and license of every third-party asset used in this project.

| Asset | Source | License | Notes |
|---|---|---|---|
| Hero product | Procedural (code) | N/A | Custom procedural 3D object |
| MediaPipe HandLandmarker model (`public/models/hand_landmarker.task`) | Google MediaPipe (`storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`) | Apache-2.0 | Self-hosted for offline/reliability |
| MediaPipe Vision WASM (`public/wasm/*`) | `@mediapipe/tasks-vision` npm package | Apache-2.0 | Copied from `node_modules/@mediapipe/tasks-vision/wasm` |
