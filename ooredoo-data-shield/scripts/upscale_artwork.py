"""Optional tooling: derive 4x "hd" versions of the supplied concept artwork crops.

The kit's crops in public/assets/ooredoo/ are concept-resolution (e.g. the skyline
is 580x166). This script super-resolves each crop with the open Real-ESRGAN x4plus
model (BSD-3-Clause, https://github.com/xinntao/Real-ESRGAN) so the SAME artwork can
be shown on a 1440-1920px layout without visible blur. Originals are left untouched;
outputs go to public/assets/ooredoo/hd/. No new artwork is generated.

Requires: torch (CPU is fine), pillow, numpy and the model weights:
  pip install torch --index-url https://download.pytorch.org/whl/cpu
  curl -L -o RealESRGAN_x4plus.pth \
    https://github.com/xinntao/Real-ESRGAN/releases/download/v0.1.0/RealESRGAN_x4plus.pth
  python3 scripts/upscale_artwork.py RealESRGAN_x4plus.pth
"""
import sys
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image


class ResidualDenseBlock(nn.Module):
    def __init__(self, nf=64, gc=32):
        super().__init__()
        self.conv1 = nn.Conv2d(nf, gc, 3, 1, 1)
        self.conv2 = nn.Conv2d(nf + gc, gc, 3, 1, 1)
        self.conv3 = nn.Conv2d(nf + 2 * gc, gc, 3, 1, 1)
        self.conv4 = nn.Conv2d(nf + 3 * gc, gc, 3, 1, 1)
        self.conv5 = nn.Conv2d(nf + 4 * gc, nf, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, inplace=True)

    def forward(self, x):
        x1 = self.lrelu(self.conv1(x))
        x2 = self.lrelu(self.conv2(torch.cat((x, x1), 1)))
        x3 = self.lrelu(self.conv3(torch.cat((x, x1, x2), 1)))
        x4 = self.lrelu(self.conv4(torch.cat((x, x1, x2, x3), 1)))
        x5 = self.conv5(torch.cat((x, x1, x2, x3, x4), 1))
        return x5 * 0.2 + x


class RRDB(nn.Module):
    def __init__(self, nf, gc=32):
        super().__init__()
        self.rdb1 = ResidualDenseBlock(nf, gc)
        self.rdb2 = ResidualDenseBlock(nf, gc)
        self.rdb3 = ResidualDenseBlock(nf, gc)

    def forward(self, x):
        return self.rdb3(self.rdb2(self.rdb1(x))) * 0.2 + x


class RRDBNet(nn.Module):
    def __init__(self, nf=64, nb=23, gc=32):
        super().__init__()
        self.conv_first = nn.Conv2d(3, nf, 3, 1, 1)
        self.body = nn.Sequential(*[RRDB(nf, gc) for _ in range(nb)])
        self.conv_body = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up1 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_up2 = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_hr = nn.Conv2d(nf, nf, 3, 1, 1)
        self.conv_last = nn.Conv2d(nf, 3, 3, 1, 1)
        self.lrelu = nn.LeakyReLU(0.2, inplace=True)

    def forward(self, x):
        feat = self.conv_first(x)
        feat = feat + self.conv_body(self.body(feat))
        feat = self.lrelu(self.conv_up1(F.interpolate(feat, scale_factor=2, mode="nearest")))
        feat = self.lrelu(self.conv_up2(F.interpolate(feat, scale_factor=2, mode="nearest")))
        return self.conv_last(self.lrelu(self.conv_hr(feat)))


def main() -> None:
    weights = Path(sys.argv[1])
    root = Path(__file__).resolve().parent.parent / "public" / "assets" / "ooredoo"
    out = root / "hd"
    out.mkdir(exist_ok=True)
    model = RRDBNet()
    state = torch.load(weights, map_location="cpu", weights_only=True)
    model.load_state_dict(state.get("params_ema", state.get("params", state)), strict=True)
    model.eval()
    torch.set_num_threads(4)
    for src in sorted(root.glob("*.*")):
        if src.suffix.lower() not in (".jpg", ".png"):
            continue
        img = Image.open(src).convert("RGB")
        arr = np.asarray(img).astype(np.float32) / 255.0
        ten = torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0)
        ten = F.pad(ten, (8, 8, 8, 8), mode="reflect")
        with torch.no_grad():
            res = model(ten)
        res = res[:, :, 32:-32, 32:-32].clamp(0, 1).squeeze(0).permute(1, 2, 0).numpy()
        result = Image.fromarray((res * 255.0 + 0.5).astype(np.uint8))
        if src.suffix.lower() == ".png":
            result.save(out / src.name, optimize=True)
        else:
            result.save(out / src.name, quality=90, subsampling=0, optimize=True)
        print(f"{src.name}: {img.size} -> {result.size}", flush=True)


if __name__ == "__main__":
    main()
