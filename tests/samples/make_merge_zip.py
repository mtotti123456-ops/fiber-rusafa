import io
import zipfile

import geopandas as gpd
from shapely.geometry import Point

D = "/app/tests/samples"


def gp(path, n0, count, with_no):
    pts = gpd.GeoSeries([Point(44.42 + i * 0.0003, 33.39) for i in range(n0, n0 + count)], crs=4326).to_crs(32638)
    cols = {"No": [str(i) for i in range(n0, n0 + count)]} if with_no else {"H": ["x"] * count}
    gpd.GeoDataFrame(cols, geometry=pts.values, crs=32638).to_file(path, layer="Pole", driver="GPKG")


gp(f"{D}/TEST_A.gpkg", 1, 3, False)
gp(f"{D}/TEST_B.gpkg", 10, 4, False)
with zipfile.ZipFile(f"{D}/TEST FBG7077 merge.zip", "w") as z:
    z.write(f"{D}/TEST_A.gpkg", "A/Layers.gpkg")
    z.write(f"{D}/TEST_B.gpkg", "B/Layers.gpkg")
print("ok")
