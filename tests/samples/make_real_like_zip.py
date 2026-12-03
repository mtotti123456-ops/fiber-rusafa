import io
import zipfile

import geopandas as gpd
import pandas as pd
from shapely.geometry import LineString, Point

D = "/app/tests/samples"
C = "FBG9059"
U = lambda geoms: gpd.GeoSeries(geoms, crs=4326).to_crs(32638).values
fat_pts = [(33.5420 + (i // 8) * 0.0005, 44.3960 + (i % 8) * 0.0007) for i in range(48)]
fat = gpd.GeoDataFrame({"Name": [f"T{i + 1}-{C}" for i in range(48)], "FAT_ID": [f"FAT{i + 1}-{C}" for i in range(48)],
                        "Cabinet": [f"T{i + 1}-{C}" for i in range(48)]},
                       geometry=U([Point(lng, lat) for lat, lng in fat_pts]), crs=None)
cab = gpd.GeoDataFrame({"Name": [C]}, geometry=U([Point(44.4026, 33.5417)]), crs=None)
holes = gpd.GeoDataFrame({"Name": [f"H{i + 1}-{C}" for i in range(19)], "Type": ["Handhole"] * 19},
                         geometry=U([Point(44.3958 + i * 0.0003, 33.5423) for i in range(19)]), crs=None)
closure = gpd.GeoDataFrame({"Name": [C] * 11}, geometry=U([Point(44.3970 + i * 0.0004, 33.5430) for i in range(11)]), crs=None)
exc = gpd.GeoDataFrame({"Type": ["MT"] * 5}, geometry=U([LineString([(44.396 + i * 0.001, 33.541), (44.397 + i * 0.001, 33.5415)]) for i in range(5)]), crs=None)
foc = gpd.GeoDataFrame({"Name": [f"48F{i + 1}-{C}" for i in range(4)], "Type": ["48"] * 4},
                       geometry=U([LineString([(44.396 + i * 0.001, 33.542), (44.3965 + i * 0.001, 33.5425)]) for i in range(4)]), crs=None)
gp = f"{D}/TEST_{C}.gpkg"
for name, df in [("FAT", fat), ("Passive_Cabinet", cab), ("FDT_Holes", holes), ("FDT_Closure", closure), ("FDT_Excavation", exc), ("Pulling_FOC", foc)]:
    df.to_file(gp, layer=name, driver="GPKG")
boq = pd.DataFrame([["Cabinet Slots", 32], ["Ring", "R7"], ["Installation Status", "Installed"], ["No", "Description", "Unit", "Qty"],
                    [1, "Pulling FOC cable 48F", "m", 2300], [2, "FAT box 16 port", "pcs", 48]])
buf = io.BytesIO()
boq.to_excel(buf, index=False, header=False)
with zipfile.ZipFile(f"{D}/TEST 20240813 {C} Pulling FOC with BOQ v17.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.write(gp, f"{C}/Layers.gpkg")
    z.writestr(f"{C}/BOQ {C}.xlsx", buf.getvalue())
print("ok")
