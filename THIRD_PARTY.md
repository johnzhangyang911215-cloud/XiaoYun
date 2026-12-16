# 小云摄像头组件

Pixel 3 的表情互动使用下列本地组件。运行时不下载模型，不调用云端人脸服务。Apache 2.0 许可证和运行库声明随 APK 存放在 assets/licenses 目录。构建脚本 tools/prepare-vision.py 会校验每个下载内容的 SHA-256。

- [MediaPipe Face Landmarker](https://huggingface.co/litert-community/MediaPipe-FaceLandmarker) 提供 BlazeFace、FaceMesh V2 和 Blendshapes V2 三个模型，使用 Apache 2.0 许可证。程序单独读取模型包中的三个原始 TFLite 文件。
- [MediaPipe 的表情输入顺序](https://github.com/google-ai-edge/mediapipe/blob/v0.10.21/mediapipe/tasks/cc/vision/face_landmarker/face_blendshapes_graph.cc) 由构建脚本转换成 Java 数组。Copyright 2023 The MediaPipe Authors. [Apache 2.0 许可证](https://github.com/google-ai-edge/mediapipe/blob/v0.10.21/LICENSE)。
- [TensorFlow Lite 2.16.1](https://github.com/tensorflow/tensorflow/tree/v2.16.1/tensorflow/lite) 的 Android API 和 arm64 CPU 运行库采用 Apache 2.0 许可证，保留随运行库提供的第三方声明。
- 端侧测试使用 [MediaPipe 官方测试样本](https://github.com/google-ai-edge/mediapipe/blob/master/mediapipe/tasks/python/test/vision/face_landmarker_test.py)。测试照片不会打包进正式 APK。
