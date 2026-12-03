import io
import zipfile

import geopandas as gpd
import pandas as pd
from shapely.geometry import LineString, Point

D = "/app/tests/samples"
pts = [(33.3800 + i * 0.0004, 44.4100 + (i % 3) * 0.0003) for i in range(12)]
utm = gpd.GeoSeries([Point(lng, lat) for lat, lng in pts], crs=4326).to_crs(32638)
poles = gpd.GeoDataFrame({"No": [str(n) for n in [1, 2, 4, 7, 8, 9, 16, 18, 20, 22, 23, 24]], "Height": ["9m"] * 12}, geometry=utm.values, crs=None)
line = gpd.GeoSeries([LineString([(lng, lat) for lat, lng in pts])], crs=4326).to_crs(32638)
foc = gpd.GeoDataFrame({"Cores": [48]}, geometry=line.values, crs=None)
fat = gpd.GeoDataFrame({"Name": ["FAT-01", "FAT-02"], "Status": ["Active", "In-Active"]},
                       geometry=gpd.GeoSeries([Point(44.4102, 33.3803), Point(44.4104, 33.3820)], crs=4326).to_crs(32638).values, crs=None)
gp = f"{D}/TEST_FBG7059.gpkg"
poles.to_file(gp, layer="Pole", driver="GPKG")
foc.to_file(gp, layer="FOC", driver="GPKG")
fat.to_file(gp, layer="FAT", driver="GPKG")

boq = pd.DataFrame([
    ["No", "Description", "Unit", "Qty", "Price"],
    [1, "Supply & pulling FOC cable 48F", "m", 1250, 2.5],
    [2, "Installation of new pole 9m", "pcs", 12, 80],
    [3, "FAT box 16 port", "pcs", 2, 40],
    [4, "Handhole concrete", "pcs", 3, 60],
])
buf = io.BytesIO()
boq.to_excel(buf, index=False, header=False)
with zipfile.ZipFile(f"{D}/TEST 20240813 FBG7059 Pulling FOC with BOQ v17.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write(gp, "FBG7059/QGIS/Layers.gpkg")
    z.writestr("FBG7059/BOQ FBG7059.xlsx", buf.getvalue())
    z.writestr("FBG7059/Drawing.pdf", b"%PDF fake")
print("ok")
