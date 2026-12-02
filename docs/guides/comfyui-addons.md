# 多物体分层

在本机 ComfyUI 环境安装此节点后，KK Design 画布可以把一张图片拆成多个透明对象图层和一张背景。模型使用 TorchVision 的 Mask R-CNN COCO 权重，约 178 MB。ComfyUI 的 Python 环境需要配套的 PyTorch 和 TorchVision。

1. 运行 `./install-object-layers.ps1 -ComfyDirectory 'D:/ComfyUI'`。启动服务时使用独立模型目录的用户可通过 `-ModelsDirectory` 指定该目录，并在 ComfyUI 的额外模型路径配置里将其中的 `kk-design` 子目录登记为 `kk_design`。
2. 重启 ComfyUI，在 KK Design 画布中添加「ComfyUI 工作流」，从安装包的 `comfyui-addons` 目录导入 `object-layers.json`。
3. 在工作流的 LoadImage 参数选择自己的图像并生成。每个识别出的对象及剩余背景分别归档。置信度和对象数上限由节点参数控制，模型支持 COCO 中的常见对象类别。

图层保持原图大小和像素位置。每个可见像素归属一个图层，重叠检测按置信度排序。被遮挡的背景在对应位置透明。

## 本机人物说话视频

在画布添加 ComfyUI 工作流节点，导入安装目录 `comfyui-addons/talking-portrait-h3.json`。将已有的人像和语音放在所选 ComfyUI 服务的输入目录，分别在「人物图像」和「驱动语音」中填入对应文件名。默认文件名为 `portrait.png` 和 `speech.wav`。

模板使用 H3 视频模型、文本编码器、视频 VAE 和音频 VAE。模型应已安装在所选运行服务上。示例按 24 fps 生成 73 帧，默认 320 × 320，输出保留输入语音。可按素材时长调整帧数，在同一节点查看并归档 MP4。
