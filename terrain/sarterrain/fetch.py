"""Read the WorldCover window for one study area from the remote COG and aggregate it."""

import math

import numpy as np
import rasterio
from rasterio.windows import Window

from .core import aggregate, box_bounds, map_worldcover, tile_url

N_CELLS = 40


def read_box(url, bounds):
    """Read the pixels around ``bounds`` (south, west, north, east) from the COG at ``url``.

    Returns (raw, pixel_lats, pixel_lons): raw WorldCover values for a window with a one-pixel
    margin, plus pixel-centre coordinates computed from the tile transform. Raises ValueError if
    the box is not fully inside the tile.
    """
    south, west, north, east = bounds
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", AWS_NO_SIGN_REQUEST="YES"):
        with rasterio.open(url) as ds:
            left, bottom, right, top = ds.bounds
            if south < bottom or north > top or west < left or east > right:
                raise ValueError(
                    f"box {bounds} is not fully inside tile {url} with bounds "
                    f"{(bottom, left, top, right)}; a box crossing a tile edge is not supported"
                )
            t = ds.transform
            px, py = t.a, -t.e  # pixel width / height in degrees (py > 0)
            col0 = max(0, math.floor((west - t.c) / px) - 1)
            col1 = min(ds.width, math.ceil((east - t.c) / px) + 1)
            row0 = max(0, math.floor((t.f - north) / py) - 1)
            row1 = min(ds.height, math.ceil((t.f - south) / py) + 1)
            raw = ds.read(1, window=Window(col0, row0, col1 - col0, row1 - row0))
    lons = t.c + (np.arange(col0, col1) + 0.5) * px
    lats = t.f - (np.arange(row0, row1) + 0.5) * py
    return raw, lats, lons


def build_area(lat, lon, n=N_CELLS):
    """Fetch and aggregate one area. Returns a dict with grid, fractions and bookkeeping."""
    bounds = box_bounds(lat, lon)
    url = tile_url(lat, lon)
    raw, lats, lons = read_box(url, bounds)
    codes = map_worldcover(raw)
    grid, fractions = aggregate(codes, lats, lons, bounds, n=n)

    south, west, north, east = bounds
    inside = ((lats >= south) & (lats < north))[:, None] & ((lons >= west) & (lons < east))[None, :]
    return {
        "grid": grid,
        "fractions": fractions,
        "bounds": bounds,
        "url": url,
        "pixels_in_box": int(inside.sum()),
        "pixels_used": int((inside & (codes > 0)).sum()),
        "pixels_no_data": int((inside & (codes == 0)).sum()),
    }
