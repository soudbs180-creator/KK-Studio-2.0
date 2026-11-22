"""KK Design instance layers for a user's local ComfyUI server."""
from pathlib import Path

import torch
import folder_paths
from torchvision.models.detection import MaskRCNN
from torchvision.models.detection.backbone_utils import resnet_fpn_backbone
from torchvision.ops.misc import FrozenBatchNorm2d


folder_paths.add_model_folder_path("kk_design", str(Path(folder_paths.models_dir) / "kk-design"))


class KKObjectLayers:
    CATEGORY = "KK Design"
    FUNCTION = "split"
    RETURN_TYPES = ("IMAGE", "IMAGE")
    RETURN_NAMES = ("objects", "background")

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "image": ("IMAGE",),
            "confidence": ("FLOAT", {"default": 0.75, "min": 0.05, "max": 0.99}),
            "max_objects": ("INT", {"default": 8, "min": 1, "max": 15}),
        }}

    def split(self, image, confidence, max_objects):
        if len(image) != 1:
            raise ValueError("Select one source image")
        weights = folder_paths.get_full_path("kk_design", "maskrcnn_resnet50_fpn_coco-bf2d0c1e.pth")
        if not weights:
            raise FileNotFoundError("Install the TorchVision Mask R-CNN COCO weights in models/kk-design")
        # The published COCO checkpoint uses frozen batch normalization in its backbone.
        backbone = resnet_fpn_backbone(backbone_name="resnet50", weights=None, norm_layer=FrozenBatchNorm2d)
        model = MaskRCNN(backbone, num_classes=91)
        state = torch.load(weights, map_location="cpu", weights_only=True)
        model.load_state_dict(state)
        for module in model.modules():
            if isinstance(module, FrozenBatchNorm2d):
                module.eps = 0.0
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        rgb = image[0, :, :, :3].detach().cpu()
        with torch.inference_mode():
            result = model.eval().to(device)([rgb.permute(2, 0, 1).to(device)])[0]
        occupied = torch.zeros(rgb.shape[:2], dtype=torch.bool)
        layers = []
        for score, mask in zip(result["scores"], result["masks"]):
            if score.item() < confidence or len(layers) >= max_objects:
                break
            visible = (mask[0].cpu() >= 0.5) & ~occupied
            if visible.any():
                layers.append(torch.cat((rgb, visible.unsqueeze(-1)), dim=-1))
                occupied |= visible
        if not layers:
            raise ValueError("No supported COCO objects reached the selected confidence")
        background = torch.cat((rgb, (~occupied).unsqueeze(-1)), dim=-1)
        return torch.stack(layers), background.unsqueeze(0)


NODE_CLASS_MAPPINGS = {"KKObjectLayers": KKObjectLayers}
NODE_DISPLAY_NAME_MAPPINGS = {"KKObjectLayers": "KK Design · Separate objects"}
