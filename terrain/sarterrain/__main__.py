import argparse
import sys
from pathlib import Path

from .areas import AREAS
from .fetch import build_area
from .output import write_outputs

DEFAULT_OUT = Path(__file__).resolve().parent.parent / "out"


def main(argv=None):
    p = argparse.ArgumentParser(prog="sarterrain")
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build", help="fetch WorldCover and write terrain outputs")
    b.add_argument("--area", nargs="+", choices=sorted(AREAS), help="area keys (default: all)")
    b.add_argument("--out", type=Path, default=DEFAULT_OUT, help="output root directory")
    args = p.parse_args(argv)

    for key in args.area or list(AREAS):
        area = AREAS[key]
        print(f"building {key} ...", flush=True)
        result = build_area(area["lat"], area["lon"])
        meta = write_outputs(key, area, result, args.out)
        print(f"  {key}: {meta['cell_counts']} (pixels used {meta['pixels_used']}, "
              f"no-data {meta['pixels_no_data']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
