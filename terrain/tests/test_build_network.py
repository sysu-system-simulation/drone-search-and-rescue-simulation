import csv

import numpy as np
import pytest

from sarterrain.__main__ import main

pytestmark = pytest.mark.network


def test_build_baiyun(tmp_path):
    assert main(["build", "--area", "baiyun", "--out", str(tmp_path)]) == 0
    d = tmp_path / "baiyun"
    for name in ("terrain.csv", "fractions.csv", "meta.json", "preview.png"):
        assert (d / name).exists()
    grid = np.loadtxt(d / "terrain.csv", delimiter=",", dtype=int)
    assert grid.shape == (40, 40)
    assert grid.min() >= 1 and grid.max() <= 4
    with open(d / "fractions.csv") as f:
        assert sum(1 for _ in csv.reader(f)) == 1601
