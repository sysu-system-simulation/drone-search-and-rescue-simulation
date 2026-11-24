# terrain: real-terrain grids from ESA WorldCover

Turns ESA WorldCover 10 m land cover into 40 x 40 terrain grids (100 m cells, 4 km x 4 km) for the
UAV search-and-rescue simulation. A later MATLAB v2 reads `out/<key>/terrain.csv` as its terrain
map. The course study (v1, `matlab/`) is unaffected.

## Run

```
uv run --project terrain python -m sarterrain build              # all three areas
uv run --project terrain python -m sarterrain build --area baiyun dapeng
uv --directory terrain run pytest                                # offline tests
uv --directory terrain run pytest -m network                     # network test only
```

The build reads only a small window of the public WorldCover Cloud-Optimised GeoTIFF over HTTPS
(no download of the full tile, no account). Python 3.12; dependencies are `numpy`, `rasterio`,
`matplotlib`.

## Study areas

Centres are **provisional**, to be refined in GIS later; the box is 2000 m either side of the
centre (latitude span 2000/111320 deg, longitude span divided by cos(latitude)). A box crossing a
3 x 3 degree tile edge is rejected.

| key | name | lat | lon |
|---|---|---|---|
| `dapeng` | Dapeng Peninsula, Xichong coast, Shenzhen | 22.48 | 114.55 |
| `pat_sin_leng` | Pat Sin Leng and Plover Cove Country Park, Hong Kong | 22.49 | 114.22 |
| `baiyun` | Baiyun Mountain, Guangzhou | 23.18 | 113.30 |

## Mapping and tie rule

Each 10 m pixel is mapped before aggregation: tree cover (10), shrubland (20), mangroves (95) to
2 forest; grassland (30), cropland (40), bare/sparse (60), snow/ice (70), moss/lichen (100) to 1
open; built-up (50) to 3 urban; permanent water (80), herbaceous wetland (90) to 4 water. Value 0
is no data and is excluded from the vote; any other value is an error.

A cell's code is the majority of the mapped pixels whose centres fall in the cell (half-open
`[low, high)` bands). Ties go to the class with the lower sweep-width multiplier, priority
4 water > 3 urban > 2 forest > 1 open (the conservative choice for detection). A cell with no valid
pixel is an error.

## Outputs, per area in `out/<key>/`

- `terrain.csv`: 40 lines of 40 comma-separated integer codes, no header, line 1 = north,
  column 1 = west. Codes 1 open, 2 forest, 3 urban, 4 water.
- `fractions.csv`: header `row,col,open,forest,urban,water`, 1600 rows, `row`/`col` 1-based,
  pixel shares per class to 4 decimals.
- `meta.json`: key, name, centre, bounds, tile URL, WorldCover version (v200), map year (2021),
  cell size, grid size, cell count per code, pixel counts, attribution, generation date.
- `preview.png`: the grid with fixed colours, legend and attribution.

## Licence and attribution

ESA WorldCover 10 m 2021 v200 is licensed CC BY 4.0. Any figure or table derived from these grids
must carry:

`© ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium`

The string is embedded in `meta.json` and `preview.png`.
