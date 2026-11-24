import numpy as np
import pytest

from sarterrain.areas import AREAS
from sarterrain.core import aggregate, box_bounds, map_worldcover, tile_name, tile_url

MAPPING = {10: 2, 20: 2, 95: 2, 30: 1, 40: 1, 60: 1, 70: 1, 100: 1, 50: 3, 80: 4, 90: 4, 0: 0}


@pytest.mark.parametrize("src,dst", sorted(MAPPING.items()))
def test_mapping_rows(src, dst):
    out = map_worldcover(np.array([[src]], dtype=np.uint8))
    assert out.dtype == np.uint8
    assert out[0, 0] == dst


def test_unknown_value_raises_naming_value():
    with pytest.raises(ValueError, match="55"):
        map_worldcover(np.array([[10, 55]], dtype=np.uint8))


@pytest.mark.parametrize(
    "key,tile", [("dapeng", "N21E114"), ("pat_sin_leng", "N21E114"), ("baiyun", "N21E111")]
)
def test_tile_name_areas(key, tile):
    a = AREAS[key]
    assert tile_name(a["lat"], a["lon"]) == tile


def test_tile_name_exact_multiple_of_three():
    assert tile_name(24.0, 114.0) == "N24E114"


def test_tile_name_rejects_south_west():
    with pytest.raises(ValueError):
        tile_name(-1.0, 114.0)
    with pytest.raises(ValueError):
        tile_name(22.0, -1.0)


def test_tile_url():
    assert tile_url(22.48, 114.55) == (
        "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
        "ESA_WorldCover_10m_2021_v200_N21E114_Map.tif"
    )


def test_areas_table():
    assert set(AREAS) == {"dapeng", "pat_sin_leng", "baiyun"}
    assert (AREAS["baiyun"]["lat"], AREAS["baiyun"]["lon"]) == (23.18, 113.30)
    assert AREAS["pat_sin_leng"]["name"].startswith("Pat Sin Leng")


def test_box_size():
    s, w, n, e = box_bounds(22.48, 114.55)
    assert n - s == pytest.approx(0.035932, abs=1e-5)
    expected_lon = 4000 / (111320 * np.cos(np.radians(22.48)))
    assert e - w == pytest.approx(expected_lon, abs=1e-9)
    assert e - w == pytest.approx(0.038887, abs=1e-5)
    assert (s + n) / 2 == pytest.approx(22.48)
    assert (w + e) / 2 == pytest.approx(114.55)


def _setup(n=2, per=2):
    """Box of n x n cells, each made of per x per pixels: bounds, lats, lons."""
    bounds = (0.0, 0.0, float(n), float(n))
    centres = (np.arange(n * per) + 0.5) / per
    return bounds, n - centres, centres  # lats run north -> south, like array rows


def test_majority_vote():
    bounds, lats, lons = _setup(1, 3)
    codes = np.array([[2, 2, 1], [2, 1, 1], [1, 1, 3]], dtype=np.uint8)  # 1 x5, 2 x3, 3 x1
    grid, frac = aggregate(codes, lats, lons, bounds, n=1)
    assert grid.dtype == np.uint8
    assert grid[0, 0] == 1
    assert frac[0, 0] == pytest.approx([5 / 9, 3 / 9, 1 / 9, 0])


@pytest.mark.parametrize(
    "pair,winner", [((4, 3), 4), ((4, 2), 4), ((4, 1), 4), ((3, 2), 3), ((3, 1), 3), ((2, 1), 2)]
)
def test_tie_priority(pair, winner):
    bounds, lats, lons = _setup(1, 2)
    a, b = pair
    for codes in (np.array([[a, b], [a, b]]), np.array([[b, a], [b, a]])):
        grid, _ = aggregate(codes.astype(np.uint8), lats, lons, bounds, n=1)
        assert grid[0, 0] == winner


def test_nodata_ignored():
    bounds, lats, lons = _setup(1, 2)
    codes = np.array([[0, 0], [0, 3]], dtype=np.uint8)
    grid, frac = aggregate(codes, lats, lons, bounds, n=1)
    assert grid[0, 0] == 3
    assert frac[0, 0] == pytest.approx([0, 0, 1, 0])


def test_all_nodata_cell_raises():
    bounds, lats, lons = _setup(2, 2)
    codes = np.ones((4, 4), dtype=np.uint8)
    codes[2:, :2] = 0  # south-west cell empty
    with pytest.raises(ValueError):
        aggregate(codes, lats, lons, bounds, n=2)


def test_fractions_sum_to_one():
    rng = np.random.default_rng(0)
    bounds, lats, lons = _setup(4, 5)
    codes = rng.integers(1, 5, size=(20, 20)).astype(np.uint8)
    codes[rng.random((20, 20)) < 0.2] = 0
    codes[::5, ::5] = 1  # guarantee every cell has a valid pixel
    _, frac = aggregate(codes, lats, lons, bounds, n=4)
    assert frac.shape == (4, 4, 4)
    assert np.allclose(frac.sum(axis=2), 1.0)


def test_row0_is_north():
    bounds, lats, lons = _setup(2, 2)
    codes = np.ones((4, 4), dtype=np.uint8)
    codes[:2, :] = 3  # first array rows are the northern pixels
    grid, _ = aggregate(codes, lats, lons, bounds, n=2)
    assert (grid[0] == 3).all()
    assert (grid[1] == 1).all()


def test_columns_west_to_east_and_outside_ignored():
    bounds, lats, lons = _setup(2, 2)
    codes = np.ones((4, 4), dtype=np.uint8)
    codes[:, 2:] = 2  # east half
    lats2 = np.concatenate([[lats[0] + 1.0], lats])  # extra row north of the box
    lons2 = np.concatenate([lons, [lons[-1] + 1.0]])  # extra column east of the box
    big = np.full((5, 5), 4, dtype=np.uint8)  # water outside the box must not count
    big[1:, :4] = codes
    grid, _ = aggregate(big, lats2, lons2, bounds, n=2)
    assert (grid[:, 0] == 1).all() and (grid[:, 1] == 2).all()
