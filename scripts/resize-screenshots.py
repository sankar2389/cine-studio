"""
Resize + optimize the README screenshots to a consistent width.

Usage:
  python scripts/resize-screenshots.py            # 1400px width (default)
  python scripts/resize-screenshots.py 1200       # custom width

Reads every PNG in docs/screenshots/, downscales to MAX_W (preserves aspect),
LANCZOS resample, then re-encodes with PNG optimization. Skips files already
at or below the target width.
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "docs" / "screenshots"
MAX_W = int(sys.argv[1]) if len(sys.argv) > 1 else 1400


def process(path: Path) -> None:
    im = Image.open(path)
    w0, h0 = im.size
    before = path.stat().st_size

    if w0 > MAX_W:
        ratio = MAX_W / w0
        new_size = (MAX_W, round(h0 * ratio))
        im = im.resize(new_size, Image.Resampling.LANCZOS)
    elif w0 == MAX_W:
        # no resize, but still re-encode with optimize=True
        pass
    else:
        # upscaling avoided — would just blur the image
        im = im.copy()

    # UI screenshots have ~50-200 distinct colors. Quantizing to a 256-color
    # palette is visually lossless for them and shrinks file size 60-80%.
    rgb = im.convert("RGB") if im.mode == "RGBA" else im
    palette = rgb.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    palette.save(path, "PNG", optimize=True)

    after = path.stat().st_size
    pct = (1 - after / before) * 100
    print(f"  {path.name:25s}  {w0}x{h0} -> {im.size[0]}x{im.size[1]}   "
          f"{before:>7,} -> {after:>7,} bytes  ({pct:+.1f}%)")


def main() -> int:
    if not SRC.exists():
        print(f"no screenshots dir at {SRC}")
        return 1
    pngs = sorted(SRC.glob("*.png"))
    if not pngs:
        print(f"no PNGs in {SRC}")
        return 0
    print(f"Resizing {len(pngs)} PNG(s) in {SRC} -> max width {MAX_W}px")
    for p in pngs:
        process(p)
    return 0


if __name__ == "__main__":
    sys.exit(main())
