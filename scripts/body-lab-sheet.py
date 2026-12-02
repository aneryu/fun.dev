"""Contact sheet for body-lab trajectories: side view (z-y) on top, front view (x-y) below."""
import json, sys, os
from PIL import Image, ImageDraw

out, names = sys.argv[1], sys.argv[2:]
BONES = [("pelvis", "chest"), ("chest", "head"), ("shoulderL", "elbowL"), ("elbowL", "handL"), ("shoulderR", "elbowR"),
         ("elbowR", "handR"), ("hipL", "kneeL"), ("kneeL", "footL"), ("hipR", "kneeR"), ("kneeR", "footR"),
         ("chest", "shoulderL"), ("chest", "shoulderR"), ("pelvis", "hipL"), ("pelvis", "hipR")]
COL = {"stand": (40, 40, 40), "stagger": (230, 140, 20), "fall": (200, 40, 40), "down": (120, 60, 160), "getUp": (40, 120, 200)}
S, CW, CH = 90, 110, 200
for name in names:
    data = json.load(open(os.path.join(out, f"{name}.json")))
    frames = data["frames"][::2][:50]  # 7.5 fps
    cols = 25
    rows = (len(frames) + cols - 1) // cols
    img = Image.new("RGB", (cols * CW, rows * CH * 2), "white")
    d = ImageDraw.Draw(img)
    for i, f in enumerate(frames):
        cx, cy = (i % cols) * CW, (i // cols) * CH * 2
        ref = f["j"]["pelvis"]
        for view, oy in (("side", 0), ("front", CH)):
            ax = 2 if view == "side" else 0
            def P(p):
                return (cx + CW / 2 + (p[ax] - (0 if view == "front" else 0)) * S * 0.6 - 0 * ref[ax], cy + oy + CH - 12 - p[1] * S * 0.95)
            d.line([(cx, cy + oy + CH - 12), (cx + CW, cy + oy + CH - 12)], fill=(200, 200, 200))
            c = COL.get(f["state"], (0, 0, 0))
            for a, b in BONES:
                d.line([P(f["j"][a]), P(f["j"][b])], fill=c, width=3)
            hx, hy = P(f["j"]["head"])
            d.ellipse([hx - 7, hy - 7, hx + 7, hy + 7], outline=c, width=2)
            d.text((cx + 3, cy + oy + 3), f"{f['t']:.2f} {view[0]}", fill=(120, 120, 120))
    img.save(os.path.join(out, f"{name}.png"))
print("sheets:", ", ".join(f"{n}.png" for n in names))
