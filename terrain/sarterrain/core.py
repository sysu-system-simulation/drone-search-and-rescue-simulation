"""Pure, offline core: WorldCover class mapping, tile naming, box geometry, aggregation."""

import math

import numpy as np

ATTRIBUTION = (
    "© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) "
    "processed by ESA WorldCover consortium"
)

TILE_URL = (
    "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
    "ESA_WorldCover_10m_2021_v200_{tile}_Map.tif"
)

# WorldCover class -> simulation terrain code (1 open, 2 forest, 3 urban, 4 water); 0 = no data.
WORLDCOVER_TO_CODE = {
    0: 0,
    10: 2, 20: 2, 95: 2,
    30: 1, 40: 1, 60: 1, 70: 1, 100: 1,
    50: 3,
    80: 4, 90: 4,
}

HALF_SIDE_M = 2000.0
M_PER_DEG_LAT = 111320.0


def map_worldcover(arr):
    """Map WorldCover class values to terrain codes (0 stays 0); unknown values raise."""
    arr = np.asarray(arr)
    unknown = np.setdiff1d(np.unique(arr), list(WORLDCOVER_TO_CODE))
    if unknown.size:
        raise ValueError(f"unknown WorldCover value(s): {unknown.tolist()}")
    lut = np.zeros(256, dtype=np.uint8)
    for src, dst in WORLDCOVER_TO_CODE.items():
        lut[src] = dst
    return lut[arr.astype(np.intp)]


def tile_name(lat, lon):
    """3 x 3 degree WorldCover tile name, e.g. N21E114 (northern/eastern hemisphere only)."""
    if lat < 0 or lon < 0:
        raise ValueError(f"only the northern/eastern hemisphere is supported, got ({lat}, {lon})")
    return f"N{math.floor(lat / 3) * 3:02d}E{math.floor(lon / 3) * 3:03d}"


def tile_url(lat, lon):
    return TILE_URL.format(tile=tile_name(lat, lon))


def box_bounds(lat_c, lon_c):
    """(south, west, north, east) of the 4 km x 4 km box centred on (lat_c, lon_c)."""
    dlat = HALF_SIDE_M / M_PER_DEG_LAT
    dlon = HALF_SIDE_M / (M_PER_DEG_LAT * math.cos(math.radians(lat_c)))
    return (lat_c - dlat, lon_c - dlon, lat_c + dlat, lon_c + dlon)


def aggregate(codes, pixel_lats, pixel_lons, bounds, n=40):
    """Aggregate mapped pixels into an n x n grid.

    codes: 2-D array of mapped codes (0 = no data); pixel_lats / pixel_lons are the pixel-centre
    latitude per row and longitude per column. A pixel belongs to the cell whose half-open
    interval [low, high) contains its centre; pixels outside the box are ignored.
    Returns (grid, fractions): grid is n x n uint8 (row 0 = north) chosen by majority, ties going
    to 4 > 3 > 2 > 1; fractions is n x n x 4 shares of codes 1..4 among valid pixels.
    """
    south, west, north, east = bounds
    codes = np.asarray(codes)
    lats = np.asarray(pixel_lats, dtype=float)
    lons = np.asarray(pixel_lons, dtype=float)

    if codes.ndim != 2 or lats.shape != (codes.shape[0],) or lons.shape != (codes.shape[1],):
        raise ValueError(
            f"pixel_lats/pixel_lons lengths {lats.shape}/{lons.shape} do not match "
            f"codes shape {codes.shape}"
        )
    bad = np.setdiff1d(np.unique(codes), np.arange(5))
    if bad.size:
        raise ValueError(f"codes outside 0..4: {bad.tolist()}")

    row_ok = (lats >= south) & (lats < north)
    col_ok = (lons >= west) & (lons < east)
    # half-open [low, high) bands: index from the south edge, then flip so row 0 = north
    south_idx = np.floor((lats - south) / (north - south) * n).astype(int)
    rows = n - 1 - np.clip(south_idx, 0, n - 1)
    cols = np.clip(np.floor((lons - west) / (east - west) * n).astype(int), 0, n - 1)

    counts = np.zeros((n, n, 4))
    for k in range(1, 5):
        hit = (codes == k) & row_ok[:, None] & col_ok[None, :]
        r, c = np.nonzero(hit)
        np.add.at(counts[:, :, k - 1], (rows[r], cols[c]), 1)

    totals = counts.sum(axis=2)
    if (totals == 0).any():
        empty = np.argwhere(totals == 0)
        raise ValueError(f"{len(empty)} cell(s) have no valid pixel, first at (row, col) = "
                         f"{tuple(int(x) for x in empty[0])}")
    fractions = counts / totals[:, :, None]

    # argmax over the reversed class axis picks the highest code among equal counts (4>3>2>1)
    grid = (4 - np.argmax(counts[:, :, ::-1], axis=2)).astype(np.uint8)
    return grid, fractions
