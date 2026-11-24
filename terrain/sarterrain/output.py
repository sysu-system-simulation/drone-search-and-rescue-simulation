"""Write the per-area output files: terrain.csv, fractions.csv, meta.json, preview.png."""

import datetime
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.colors import ListedColormap  # noqa: E402
from matplotlib.patches import Patch  # noqa: E402

from .core import ATTRIBUTION  # noqa: E402

COLOURS = {1: "#E8D9A0", 2: "#2E7D32", 3: "#9E9E9E", 4: "#1E88E5"}
LABELS = {1: "open", 2: "forest", 3: "urban", 4: "water"}


def write_outputs(key, area, result, out_root):
    out = Path(out_root) / key
    out.mkdir(parents=True, exist_ok=True)
    grid, frac = result["grid"], result["fractions"]
    n = grid.shape[0]

    np.savetxt(out / "terrain.csv", grid, fmt="%d", delimiter=",")

    with open(out / "fractions.csv", "w", newline="") as f:
        f.write("row,col,open,forest,urban,water\n")
        for r in range(n):
            for c in range(n):
                f.write(f"{r + 1},{c + 1}," + ",".join(f"{v:.4f}" for v in frac[r, c]) + "\n")

    south, west, north, east = result["bounds"]
    meta = {
        "key": key,
        "name": area["name"],
        "centre": {"lat": area["lat"], "lon": area["lon"]},
        "bounds": {"south": south, "west": west, "north": north, "east": east},
        "tile_url": result["url"],
        "worldcover_version": "v200",
        "map_year": 2021,
        "cell_size_m": 100,
        "grid": n,
        "cell_counts": {LABELS[k]: int((grid == k).sum()) for k in range(1, 5)},
        "pixels_used": result["pixels_used"],
        "pixels_no_data": result["pixels_no_data"],
        "attribution": ATTRIBUTION,
        "generated": datetime.date.today().isoformat(),
    }
    with open(out / "meta.json", "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
        f.write("\n")

    cmap = ListedColormap([COLOURS[k] for k in range(1, 5)])
    fig, ax = plt.subplots(figsize=(6, 6.6))
    ax.imshow(grid, cmap=cmap, vmin=0.5, vmax=4.5, interpolation="nearest")
    ax.set_title(area["name"], fontsize=10)
    ticks = [0, 9, 19, 29, 39]
    ax.set_xticks(ticks)
    ax.set_xticklabels([t + 1 for t in ticks])
    ax.set_yticks(ticks)
    ax.set_yticklabels([t + 1 for t in ticks])
    ax.set_xlabel("column (west to east)")
    ax.set_ylabel("row (north to south)")
    ax.legend(
        handles=[Patch(facecolor=COLOURS[k], edgecolor="k", label=LABELS[k]) for k in range(1, 5)],
        loc="upper center", bbox_to_anchor=(0.5, -0.1), ncol=4, frameon=False,
    )
    fig.text(0.5, 0.01, ATTRIBUTION, ha="center", fontsize=5.5)
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    fig.savefig(out / "preview.png", dpi=150)
    plt.close(fig)
    return meta
