import geopandas as gpd
from shapely.geometry import LineString, Point

OUT = "/app/tests/samples/TEST_Layers.gpkg"
CRS_UTM = 32638


def utm(lat, lng):
    return gpd.GeoSeries([Point(lng, lat)], crs=4326).to_crs(CRS_UTM).iloc[0]


poles = gpd.GeoDataFrame(
    {"Name": ["TEST_FBG7001-P1", "TEST_FBG7001-P2", "TEST_FBG7001-P4", "TEST_FBG7002-P1", "P99", "TEST_FBG7001-P2", "TEST_FBG7003-P1"]},
    geometry=[utm(33.3400, 44.4000), utm(33.3405, 44.4006), utm(33.3410, 44.4012), utm(33.3500, 44.4100), utm(33.3600, 44.4200), utm(33.3405, 44.4006), utm(34.5, 45.0)],
    crs=CRS_UTM,
)
fats = gpd.GeoDataFrame(
    {"FAT_Name": ["F1", "F2", "F1"], "FDT": ["TEST_FBG7001", "TEST_FBG7001", "TEST_FBG7001"], "Pole": ["TEST_FBG7001-P2", "TEST_FBG7001-P4", "TEST_FBG7001-P1"], "Status": ["Active", "In-Active", "Active"]},
    geometry=[utm(33.3404, 44.4008), utm(33.3412, 44.4015), utm(33.3401, 44.4001)],
    crs=CRS_UTM,
)
holes = gpd.GeoDataFrame({"Name": ["TEST_FBG7001-HH1", "HH2"]}, geometry=[utm(33.3402, 44.3998), utm(33.3403, 44.3990)], crs=CRS_UTM)
cables = gpd.GeoDataFrame(
    {"Name": ["TEST_FBG7001-C1"], "Cores": [48]},
    geometry=[gpd.GeoSeries([LineString([(44.4000, 33.3400), (44.4006, 33.3405), (44.4012, 33.3410)])], crs=4326).to_crs(CRS_UTM).iloc[0]],
    crs=CRS_UTM,
)
poles.to_file(OUT, layer="Poles", driver="GPKG")
fats.to_file(OUT, layer="FAT_Boxes", driver="GPKG")
holes.to_file(OUT, layer="Foc", driver="GPKG")
cables.to_file(OUT, layer="Fiber_Cables", driver="GPKG")
print("ok")
