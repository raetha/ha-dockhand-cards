"""Compare two folders of screenshots pixel by pixel.

    python3 compare.py BEFORE AFTER [--show] [--files]

Lists each picture as the same, changed (how many pixels, the largest difference and where) or in
only one folder. For reading from a CI log (read-log.py), `--show` also prints each changed pair,
side by side as WebP, and `--files` each changed picture as it is in AFTER.
"""

import base64
import io
import os
import sys

from PIL import Image, ImageChops


def main() -> None:
    before, after = sys.argv[1:3]
    show, files = "--show" in sys.argv, "--files" in sys.argv
    names = sorted({n for d in (before, after) for n in os.listdir(d) if n.endswith(".png")})
    same = 0
    for name in names:
        paths = [os.path.join(d, name) for d in (before, after)]
        missing = [p for p in paths if not os.path.exists(p)]
        if missing:
            print(f"only one: {name} (not in {os.path.dirname(missing[0])})")
            continue
        a, b = (Image.open(p).convert("RGBA") for p in paths)
        if a.size != b.size:
            print(f"size: {name} {a.size} -> {b.size}")
        else:
            diff = ImageChops.difference(a, b)
            if not (box := diff.getbbox(alpha_only=False)):
                same += 1
                continue
            worst = max(high for _, high in diff.getextrema())
            grey = Image.new("L", diff.size)
            for band in diff.split():
                grey = ImageChops.lighter(grey, band)
            changed = sum(grey.histogram()[1:])
            print(f"changed: {name} {changed} of {a.width * a.height} pixels, up to {worst}/255, in {box}")
        if show:
            sheet = Image.new("RGB", (a.width + b.width + 20, max(a.height, b.height)), "#808080")
            sheet.paste(a, (0, 0), a)
            sheet.paste(b, (a.width + 20, 0), b)
            data = io.BytesIO()
            sheet.save(data, "WEBP", quality=70)
            print(f"PICTURE {name}.webp {base64.b64encode(data.getvalue()).decode()}")
        if files:
            with open(paths[1], "rb") as picture:
                print(f"PICTURE {name} {base64.b64encode(picture.read()).decode()}")
    print(f"{same} of {len(names)} identical")


if __name__ == "__main__":
    main()
