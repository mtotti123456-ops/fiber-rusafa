# PRD - كابينات الرصافة (Fiber Passive Cabinets - Rusafa, Baghdad)

## Original problem statement
Full Arabic RTL mobile web app to manage fiber Passive Cabinets in Rusafa/Baghdad: React + Tailwind + Leaflet; backend (user chose Python FastAPI instead of Node/Express); MongoDB with index on cab_id; secrets (ADMIN_PIN, JWT_SECRET) only from env. Security: everything locked behind single admin PIN, verified on server, bcrypt hash, JWT 8h in httpOnly cookie, 401 for any API without valid token, 5 wrong attempts/IP -> 15 min lock, logout, change PIN in admin page, HTTPS only. Map: Leaflet+OSM with search (autocomplete, case/space-insensitive), selected cabinet big marker + only its poles/FAT/handholes with distinct colors/icons + lines, list under map with counts/numbers, popups, street/satellite, layer toggles, FAT Active/In-Active filter. Waze + Google Maps buttons in popup, cabinet details page, every list row. 4 layers linked by cab_id (cabinets, poles, fats, handholes). Admin: import CSV/GeoJSON/Excel in batches with progress, upsert by layer id, dedupe in file, reject coords outside lat 33.0-33.6 / lng 44.2-44.6, summary; CRUD; export CSV/GeoJSON; orphans report; backup/restore; logs. Cleaning: fats dedupe fat_id and cab_id+fat_no; handholes ("Foc") dedupe hole_id; automatic on each import. PWA. Colors: cabinets red, poles blue, FAT green/grey inactive, handholes orange. 5 sample cabinets.

## Architecture
- Backend: FastAPI single file /app/backend/server.py, MongoDB (collections cabinets, poles, fats, handholes with `key` (normalized id, unique), cab_id, cab_key indexes; settings, login_attempts, failed_logins (TTL), jobs, logs)
- Import/restore run as background jobs in batches of 1000 (bulk upsert), progress polled via /api/jobs/{id}; restore writes temp collections then renames
- Frontend: React + Tailwind + react-leaflet 5, pages Login / Map / Cabinet details / Admin (7 tabs). PWA manifest + service worker.
- Env: ADMIN_PIN (seeded once as bcrypt hash), JWT_SECRET, TRUSTED_PROXY_HOPS (for real client IP from X-Forwarded-For), CORS_ORIGINS

## Implemented (2026-12-03)
- PIN login, lockout per IP + global cap 30 fails/15min, JWT cookie 8h, PIN change invalidates other sessions, logout, HSTS + http->https redirect
- Map search/autocomplete, selected cabinet view, layer toggles, FAT filter, satellite, popups, list, details page, Waze/Google Maps buttons
- Admin import (CSV/GeoJSON/xlsx), CRUD, export, orphans, backup/restore, logs, stats
- Seeded 5 cabinets FBG1900-1904 with 15 poles, 20 FATs, 10 handholes
- Tested: iteration_1 (backend 38/38, frontend flows pass); fixed XFF spoofing, flaky logout after PIN change, controls overflow, popup padding, stats refresh, log formatting

## Implemented (2026-12-03, iteration 2)
- "موقعي" button: geolocation blue dot + accuracy circle, GET /api/cabinets/nearest (bbox on lat/lng index + haversine), card with 3 nearest cabinets, distance, select + Waze/Google Maps
- Offline: service worker caches map tiles (OSM/Esri, max 6000) as browsed, "حفظ المنطقة" pre-downloads tiles z13-18 around the selected cabinet (max 800), caches app shell and viewed cabinet data (/api/cabinets/{id}/full); app opens offline if previously logged in; offline banner; data cache cleared on logout or 401
- Tested iteration_2 (backend 100%), fixed card button clipping, offline reload to login, nearest search box

## Implemented (2026-12-03, iteration 3)
- Access model changed per user: public read-only (map, search, nearest, cabinet details, nav buttons) without login; admin mode via header "دخول المدير" -> PIN screen (/login), banner "انت الآن بوضع المدير" + exit button; all management APIs admin-only (401); admin PIN now 11223344 (env ADMIN_PIN, DB hash updated)
- Tested iteration_3: backend 68/68, frontend 100%

## Implemented (2026-12-03, iteration 4)
- Field-style map: no clustering, green triangle poles with permanent numbers, big cabinet label, green FAT squares (grey inactive), white/red handhole squares, green cable chain (poles sorted by numeric pole_no), blue dashed cabinet->pole lines, FAT->its pole lines; bottom selected card instead of popups; ☰ menu sheet (admin login, layers, filters, basemap, offline save, legend), green search toggle + black ruler top-left, black locate bottom-left, metric scale bottom-right
- Measure tool (client-only): points by click/tap or center crosshair, live Length/Azimuth/Lat/Lon, undo, close shape -> area m², cancel/zoom/locate buttons
- Tested iteration_4: frontend 100%
- Assumption: no real cable-route data, so the green route follows pole number order

## Implemented (2026-12-03, iteration 5)
- GPKG-only import (admin): upload .gpkg (stored temporarily in GridFS, cleaned after import / after 2h), list layers with guessed type, user maps layers -> poles/fats/handholes/cables/cabinets, background job reads with pyogrio, reprojects to EPSG:4326, extracts cabinet_id (cabinet/FDT/FBG/name field -> element-name prefix -> UNKNOWN), same cleaning rules, batch upserts with %, auto-creates missing cabinets at element centroid, cached per-cabinet counts, report (total cabinets, per-cabinet counts, dropped rows by reason, UNKNOWN)
- cabinet_id field + index on all collections; new cables collection (real cable route drawn green)
- Map: empty on open with cabinet list (public /api/cabinets/list), search by full id or number, summary bar with counts + "مسح البحث / عرض الكل"
- Tested iteration_5: backend 100% incl. 33k-row perf test (~4s), frontend 100%

## Implemented (2026-12-03, iteration 6)
- Upload accepts .gpkg or .zip (500MB limit); zip stored in GridFS then extracted by background job with % progress (only .gpkg entries, ignores BOQ/PDF/Excel/__MACOSX), multiple gpkg -> chooser, none -> message listing files, extracted size cap 1GB; CRS-less layers assume EPSG:32638 (UTM 38N)
- Tested iteration_6: backend + frontend 100% (100MB zip via ingress OK)

## Implemented (2026-12-03, iteration 7)
- One-click "استيراد مشروع" (admin): POST /api/project/import (.zip/.gpkg, 500MB) -> background job: unzip, all gpkg merged (per-file id tags + cross-file dedupe), layers auto-classified by name + geometry (lines -> cables), CRS-less -> EPSG:32638, cabinet from ZIP filename (CAB_RX) else field, empty field -> ZIP cabinet, BOQ Excel parsed heuristically (cable length m, poles qty, materials) into db.projects, re-import replaces that cabinet's elements, per-layer errors become warnings; then redirect to /?cab=<cabinet>; BoqCard on map list + cabinet page
- Tested iteration_7; fixed multi-gpkg collision, warnings visibility (toast + BoqCard), failed bar state
- Note: testing run wiped preview data once; sample data reseeded

## Implemented (2026-12-03, iteration 8)
- Black + neon green (#39ff14) theme: tailwind palette remap (slate inverted, sky/green -> neon, red/amber/indigo/purple/orange tints dark) + overrides in index.css (surfaces, primary buttons neon, secondary black/neon, inputs, leaflet controls/popups), dark toasts, admin banner black/neon. Map tiles kept light street map. Theme check iteration_8 ~92%, its 3 issues fixed after.

## Implemented (2026-12-03, iteration 9)
- Root cause of empty FBG2059: CAB_RX prefix treated element names (T12-FBG2059, H12-FBG2059) as cabinets -> 67 fake cabinets; gpkg had no pole layer. Fixed: CAB_RX = FBG/FDT+digits only; ZIP-name cabinet forced on every element; poles derived from FAT points when no pole layer (user choice); FDT_Closure -> handholes type Closure (C1..); cabinet slots/ring/install_status from BOQ key/value cells else 'غير محدد', province Rusafa; BOQ also .xls/.csv; cable length from geometry; auto fake cabinets "<X>-<target>" with zero elements removed on re-import
- Add cabinet (Data tab, cabinets) = one ZIP button dialog, no fields; import redirects to /cabinet/<id>
- Cabinet page: counts bar, mini map (poles/FAT/holes/cables), BOQ card with counts, poles table
- Tested iteration_9 100%. Customer's FBG2059 still holds old wrong data until they re-upload the ZIP

## Implemented (2026-12-03, splash)
- SplashScreen.jsx overlay: user logo (public asset URL) on black, zoom-in + red/gold glow, exactly 4s then 700ms fade, once per browser session (sessionStorage), stays on opened route (map is home for everyone; admins keep session)

## Implemented (2026-12-03, icon + FBG2059 repair)
- App icon from user logo: icon-192/512, apple-touch-icon 180, favicon-32/.ico in public; manifest + theme-color black; SW shell cache v3
- FBG2059 repaired in preview DB via /app/backend/scripts/repair_fbg2059.py (backup /app/memory/backup_fbg2059_before_repair.json): all elements linked to FBG2059, 48 poles from FATs, labels T1../H1.., 67 fake cabinets removed; 11 FDT_Closure points were lost in the original import (re-upload ZIP to get them)

## Implemented (2026-12-03, map cleanup)
- Removed permanently the blue dashed cabinet->pole lines and red dashed cabinet->handhole lines from MapView, and the "ربط الكابينة" legend row. Green cable lines unchanged. Do NOT re-add blue lines (user rule). Measure tool keeps its own temporary blue line.
- Also removed FAT->pole dashed links (green/gray); selection ring now green. Only green cable lines remain on the map. Measure tool line changed to neon gold (#ffd21f, glow) per user.
- Map markers: pole markers hidden (main + cabinet mini map); FAT = green triangle with T label (no gray inactive); handholes red/white squares with H label. Pole data still in DB/lists/tables.

## Implemented (2026-12-03, live location)
- "موقعي 📍" pill at top of map (LiveLocationButton in LocateButton.jsx): watchPosition live tracking, blue dot + accuracy circle, centers on user (zoom 16) on first fix, nearest cabinet card with distance (refetched when moved >50 m), tap again to stop. Replaced old bottom locate button on map page (measure overlay keeps its own). Self-tested with simulated GPS on mobile + desktop.
- Walk arrow: blue arrow orbiting the blue dot, rotated by bearing to nearest cabinet (TargetArrow in MapView). Auto-follow: while live, map pans to each new position keeping zoom (FollowMe). Both stop when tracking stops; arrow hides if nearest card closed.
- Real-time tracking v2 (iteration_10 100%): LiveMe.jsx imperative marker with 900ms eased animation, heading arrow from GPS heading (speed>0.5) or movement bearing, short-way rotation; follow pans each update; follow-toggle-btn (icon-only on mobile), drag auto-pauses follow; watchPosition maximumAge 0. Target arrow to cabinet removed (replaced by walking-direction arrow).
- While tracking: compact one-row LiveNearestPill (cabinet, live client-side distance, Waze/Maps icons, close) replaces the big nearest card. Arrival alert (useArrival in MapPage): <=20 m -> toast "وصلت للكابينة X" + navigator.vibrate([300,150,300]) once per cabinet, re-arms after >40 m. Self-tested with emulated GPS + stubbed vibrate.
- Auto location on open: LiveLocationButton autoStart (Permissions API check; denied -> LocationDeniedBanner "فعل الموقع حتى تشوف أقرب كابينة عليك" + "فعل الموقع" button via startSignal). Auto-follow on open unless URL has ?cab= (then tracking without follow). Self-tested granted/denied/enable flows.
- Auto location request waits for splash end (whenSplashDone in SplashScreen.jsx: splash-done event / immediate when splash not shown this session).

## Imported (2026-12-05)
- Imported from private GitHub repo mtotti123456-ops/fiber-rusafa into this preview; frontend/.env URL kept for this preview, CORS_ORIGINS updated; Python geo deps installed. Smoke test iteration_12: backend 23/23, frontend all flows pass. Preview DB has 5 sample cabinets (real FBG2059 data from old preview not carried over).

## Location permission fix (2026-12-05)
- Splash + "دخول / ابدأ" button now shows on every page open (was once per session, so reloads never asked for location). Tap -> getCurrentPosition; granted -> blue dot from that fix immediately + watchPosition live tracking + auto-follow; denied -> banner "فعل الموقع حتى تشوف أقرب كابينة" with retry button. No location request on page load. Self-tested with simulated GPS (granted / denied / retry / reload).

## Vercel frontend fix (2026-12-05)
- Vercel site https://fiber-rusafa.vercel.app got Network Error: backend CORS rejected the Vercel origin. Added it to CORS_ORIGINS, login cookie SameSite=None (cross-site), api.js strips trailing slash from REACT_APP_BACKEND_URL, frontend/vercel.json SPA rewrites. Repo frontend/.env now points to this preview backend (temporary). Emergent deploy blocked: 50 ECUs/month needed, balance 36. After deploy: set Vercel REACT_APP_BACKEND_URL to the deployed URL and redeploy Vercel. No Supabase in this app.

## CSV import (2026-12-05)
- Admin tab "استيراد مشروع" now has 2 buttons: "استيراد ZIP" (old ProjectImport + /api/project/import, unchanged) and "استيراد CSV" (CsvImport.jsx -> POST /api/project/import-csv, multiple .csv). Kind from filename: foc -> handholes, fat -> fats, hole/hh -> handholes. Reads lat/lng (aliases Latitude/Longitude/x/y), cab_id (aliases cabinet/cabinet_id/fdt/fbg; normalized FBG-7777 -> FBG7777; fallback cabinet from filename), id from fat_id/hole_id/id/name else generated from cab+coords; auto delimiter (, ; tab); same coord range/dedupe rules; upsert; missing cabinets auto-created; navigates to /?cab=X when single cabinet, else report with links. Tested iteration_13 (backend 12/12, frontend pass, ZIP regression pass).
- Note: a testing run wiped all preview data (cabinets/elements); sample data reseeded (removed settings.seeded + restart).

## Backlog
- P1: stream large project zips instead of in-memory (500MB zip / 1GB gpkg memory)
- Not built (mentioned by user, never specified): black/neon theme, QField integration
- P1: verify proxy hop count (TRUSTED_PROXY_HOPS) on production domain
- P1: upload size guard for very large files; .xls (old Excel) support
- P2: GPS "my location" + nearest cabinet; offline tile caching
