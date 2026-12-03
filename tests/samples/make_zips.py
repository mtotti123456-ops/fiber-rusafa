import shutil
import subprocess
import zipfile

import geopandas as gpd
from shapely.geometry import Point

D = "/app/tests/samples"
subprocess.run(["python3", f"{D}/make_gpkg.py"], check=True)

nocrs = gpd.GeoDataFrame({"Name": ["TEST_FBG7005-P1", "TEST_FBG7005-P2"]},
                         geometry=gpd.GeoSeries([Point(44.40, 33.345), Point(44.401, 33.346)], crs=4326).to_crs(32638).values, crs=None)
nocrs.to_file(f"{D}/TEST_NoCRS.gpkg", layer="Poles", driver="GPKG")
shutil.copy(f"{D}/TEST_Layers.gpkg", f"{D}/TEST_copy.gpkg")

with zipfile.ZipFile(f"{D}/TEST 20240813 FBG7001 Pulling FOC with BOQ v17.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write(f"{D}/TEST_Layers.gpkg", "FBG7001/Layers.gpkg")
    z.writestr("FBG7001/BOQ.xlsx", b"fake excel")
    z.writestr("FBG7001/Drawing.pdf", b"%PDF-1.4 fake")
with zipfile.ZipFile(f"{D}/TEST_two.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write(f"{D}/TEST_Layers.gpkg", "a/Layers.gpkg")
    z.write(f"{D}/TEST_NoCRS.gpkg", "b/NoCRS.gpkg")
with zipfile.ZipFile(f"{D}/TEST_none.zip", "w") as z:
    z.writestr("BOQ.xlsx", b"x")
    z.writestr("Report.pdf", b"y")
print("ok")
