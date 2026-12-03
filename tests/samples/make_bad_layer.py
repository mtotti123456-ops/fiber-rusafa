import shutil
import sqlite3
import sys

import pyogrio

sys.path.insert(0, "/app/backend")
import gpkg  # noqa: E402

D = "/app/tests/samples"
mode = sys.argv[1] if len(sys.argv) > 1 else "garbage"
src = f"{D}/TEST_FBG7059.gpkg"
dst = f"/tmp/TEST_bad_{mode}.gpkg"
shutil.copy(src, dst)
# add a copy of FAT layer named Bad_FAT, then corrupt it
gdf = pyogrio.read_dataframe(src, layer="FAT")
pyogrio.write_dataframe(gdf, dst, layer="Bad_FAT", driver="GPKG", append=False)
con = sqlite3.connect(dst)
if mode == "garbage":
    con.execute("UPDATE Bad_FAT SET geom = X'47500003DEADBEEF00112233'")
elif mode == "drop":
    con.execute("DROP TABLE Bad_FAT")
elif mode == "col":
    con.execute("ALTER TABLE Bad_FAT RENAME COLUMN geom TO geomx")
con.commit()
con.close()
data = open(dst, "rb").read()
try:
    layers = gpkg.list_layers(data)
    print("layers", [(l["name"], l["geometry_type"], l["count"]) for l in layers])
    print("kinds", gpkg.auto_kinds(layers))
    for l in layers:
        try:
            rows = gpkg.read_layer(data, l["name"], gpkg.auto_kinds(layers)[l["name"]] if gpkg.auto_kinds(layers)[l["name"]] != "skip" else "poles", "FBG7059")
            print(l["name"], "ok", len(rows), rows[:1])
        except Exception as e:
            print(l["name"], "ERR", e)
except Exception as e:
    print("list ERR", e)
