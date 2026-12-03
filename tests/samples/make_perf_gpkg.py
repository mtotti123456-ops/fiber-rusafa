import random

import geopandas as gpd
import numpy as np
from shapely.geometry import Point

OUT = "/tmp/TEST_perf.gpkg"
names, lats, lngs = [], [], []
random.seed(1)
for c in range(300):
    base_lat, base_lng = 33.30 + (c // 20) * 0.006, 44.38 + (c % 20) * 0.006
    for p in range(1, 101):
        names.append(f"TEST_FBG9{c:03d}-P{p}")
        lats.append(base_lat + random.random() * 0.004)
        lngs.append(base_lng + random.random() * 0.004)
g = gpd.GeoDataFrame({"Name": names, "Status": ["Active"] * len(names)}, geometry=gpd.points_from_xy(lngs, lats), crs=4326).to_crs(32638)
g.to_file(OUT, layer="Poles", driver="GPKG")
f = gpd.GeoDataFrame({"FAT_Name": [f"F{i%10+1}" for i in range(3000)], "FDT": [f"FBG9{i//10:03d}" for i in range(3000)]},
                     geometry=gpd.points_from_xy(np.array(lngs[::10]) + 0.0001, np.array(lats[::10])), crs=4326).to_crs(32638)
f.to_file(OUT, layer="FAT", driver="GPKG")
print(len(g), len(f))
