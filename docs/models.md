# 3D model pipeline

Every vehicle model on Decar is produced by one pipeline, so each update is
reproducible, reviewed the same way, and never edited by hand.

## Layout

```
assets/
  models/<id>/
    source.glb        original file, untouched (Git LFS)
    model.json        manifest: credit, which vehicles it matches, studio setup
  environments/<id>/
    source.hdr        studio lighting (Git LFS)
    env.json
  models.lock.json    hashes of source, build config and output per asset

apps/web/public/models/<id>.glb          build output, never edit
apps/web/public/environments/<id>.hdr    build output, never edit
apps/web/src/generated/model-registry.json  build output, read via lib/model-registry.ts
```

## Commands

| Command | What it does |
|---|---|
| `pnpm models:build` | Rebuilds every model whose source or build config changed (always from `source.glb`), writes the lock and the registry. `--force` rebuilds all. |
| `pnpm models:check` | Runs in CI. Fails on an invalid manifest, a disallowed license, output that doesn't match the lock (hand edits, forgotten rebuild), a stale registry, stray files, size/triangle budgets, or studio keys that match no material. |
| `pnpm models:snapshot` | Renders each studio model from five camera presets (four outside, the driver's seat) into `artifacts/model-snapshots/index.html`, loading each model once and reading the canvas directly (`window.__studioShowView` / `__studioCapture` in snapshot mode). Needs the web app running (`SNAPSHOT_BASE_URL`, default `http://localhost:3000`). |
| `pnpm car:new <spec.json>` | Builds a new Decar original from a short spec, end to end (see [Generating a car](#generating-a-car)). `--dry-run` prints the derived design only; `--no-snapshot` skips the renders. |
| `pnpm models:test` | Unit tests of the generator's design derivation and the car pipeline (`node:test`). |

The **3D models** workflow runs `models:check` and `models:snapshot` on every
pull request that touches models or the studio viewer, and attaches the
screenshots as the `model-snapshots` artifact for review.

## Generating a car

`pnpm car:new scripts/models/specs/decar-x2.json` turns a spec into a finished, registered car:

```json
{
  "id": "decar-x2", "title": "Decar X2", "style": "suv",
  "dimensions": { "lengthMm": 5180, "widthMm": 1990, "heightMm": 1800, "wheelbaseMm": 3150 },
  "wheels": { "rimIn": 21, "tyreWidthMm": 275, "tyreRatio": 0.45 },
  "paint": [{ "name": "Obsidian", "hex": "#1f2226" }],
  "look": { "front": "led-bar", "roof": "black", "roofRails": false, "exhaust": true, "cladding": "body", "wheel": { "spokes": 5, "twin": true } },
  "page": { "tagline": "optional Originals page copy", "description": "...", "highlights": ["..."] }
}
```

1. **Validate** against the base design of the style (`sedan` S1, `suv` X1, `coupe` C1, `wagon` W1,
   `hatchback` H1, `van` V1, `pickup` P1): length and wheelbase within 12%, width 8%, height 10%,
   overhangs 0.6–1.3 m, tyre diameter within 8%. `wheels`, `look` and `page` are optional.
   `look` gives the car its own face on the shared body; each key left out keeps the base's choice:
   `front` `standard` (headlights, grille) or `led-bar` (full-width light bar), `roof` `body` or
   `black` (gloss-black roof panel), `roofRails`, `exhaust`, `cladding` `body` (painted arch lips,
   grille-finish splitter) or `rugged` (black arch cladding, silver skid plates), and
   `wheel: { spokes: 5-12, twin }`.
2. **Derive** the full design (`scripts/models/generator/derive.mjs`): heights and widths scale,
   the extra length is shared by the overhangs, and every detail `car.py` places in absolute metres
   (doors, mirrors, hood line, lamp lifts, tailgate) moves with the axle or tail it belongs to.
   Written to `assets/models/<id>/design.json` next to a copy of the spec.
3. **Generate** the body in headless Blender (`BLENDER_PATH`, or the default install path).
4. **Register**: `model.json` from the base car's studio setup with the spec's name, length and paint,
   page copy in `apps/web/src/data/generated-originals.json`, then `models:build` and `models:check`.
5. **QA**: the `body` node must match the spec (length ±1.5%, width −2/+3.5%, roof height ±3%),
   exhausts/mirrors/rails may stick out only a little, and the triangle and file budgets hold.
6. **Snapshots** and a contact sheet (`artifacts/model-snapshots/<id>/sheet.jpg`) when
   `SNAPSHOT_BASE_URL` points at the running web app.

The run report is `artifacts/new-car/<id>.json`; the command exits non-zero when QA fails. Deriving
with the base's own dimensions reproduces the base model exactly (same node signatures), so the
derivation adds no drift. Compare two builds with `node scripts/models/glb-signature.mjs a.glb b.glb`.

## Data from Obsidian

The Obsidian vault is a second way in for data (`scripts/obsidian/`). The vault is `OBSIDIAN_VAULT`,
or else the vault Obsidian has open. Data lives in each note's Properties (flat keys, so they can be
edited in Obsidian's Properties panel); notes whose name starts with `_` are templates and skipped.

| Folder | Command | What it does |
|---|---|---|
| `Decar/Xe Decar/` | `pnpm car:sync [--dry-run] [--no-snapshot]` | One note per Decar original: the car spec with flat keys (`lengthMm`…, `rimIn`…, `front`, `roof`, `roofRails`, `exhaust`, `cladding`, `spokes`, `twinSpokes`, `paint: ["Name #rrggbb"]`, `tagline`, `highlights`; the note body is the page description). Runs `car:new` only for notes that are new or differ from `assets/models/<id>/spec.json`. |
| `Decar/Thông số xe/` | `pnpm obsidian:import [--dry-run] [--production]` | One note per real vehicle: `slug`, or `make` + `model` + `year` (all trims and markets), `bodyType`, the four dimensions in mm, `colors: ["Name #rrggbb"]` (first is primary), a required `source`, and optionally all seven engine fields. Replaces the vehicles' exterior colours and upserts exterior/engine. Writes to `apps/api/.env` `DATABASE_URL` and refuses a database off this machine without `--production`. |

`pnpm obsidian:todo [--limit N] [--make NAME] [--dry-run]` writes draft notes (`draft: true`) into
`Decar/Thông số xe/` for catalogue cars with no exterior data yet (or a body type only, dimensions 0): passenger bodies only, newest
years first, 25 per run, pre-filled with make, model, year and the body type `classifyBodyStyle()`
guesses. It reads the public catalogue API (`CATALOG_API_URL`), never overwrites a note and skips
cars the vault already has; `obsidian:import` skips drafts until `draft` is set to false. It imports
the web app's TypeScript classifier directly, so it needs Node 22.18 or newer.

The vault has a template note in each folder explaining every property.

## Adding or updating a model

1. Check the license. Allowed: `CC0-1.0`, `CC-BY-4.0` (credit is shown on `/credits`), `Proprietary` (ours), `Purchased`. Never non-commercial (NC) or "Editorial" models, and never a file whose origin can't be shown: record the author and source URL (or the script that generates it) in `credit`. `models:check` rejects any other license value.
2. Put the original file at `assets/models/<id>/source.glb`. `<id>` is kebab-case, ideally make-model-generation (`bmw-m4-g82`). Replacing `source.glb` is how a model is updated.
3. Write `assets/models/<id>/model.json`:

```json
{
  "id": "bmw-m4-g82",
  "title": "BMW M4 Competition (G82)",
  "credit": { "author": "…", "license": "CC-BY-4.0", "source": "https://…" },
  "match": ["bmw m4 competition", "bmw m4"],
  "years": { "from": 2021 },
  "parts": { "wheels": ["m8rim"], "brakes": ["caliper"], "glass": ["windows"] },
  "studio": {
    "lengthM": 4.79,
    "forward": "+z",
    "materials": { "body": { "roughness": 0.32, "clearcoat": 1, "clearcoatRoughness": 0.03 } },
    "paint": { "materials": ["body"], "presets": [{ "name": "Alpine White", "hex": "#f1f1ef" }] },
    "lights": { "head": ["led"], "tail": ["redlight"] }
  }
}
```

   - `match`: lowercase "make model" aliases; matched as whole words (`bmw m4` does not match `BMW M440i`); the longest alias wins.
   - `years`: model years of this generation (`from`, optional `to`). Required with `studio`; other years show photos.
   - `studio`: add it **only when the model meets the realism bar** (PBR materials, correct proportions, visible interior). Without it the vehicle shows photos, not a 3D stand-in.
   - `lengthM`: real body length in metres; the model is scaled to it.
   - `forward`: axis the nose points along in the file. Check it with the snapshot: the `front34` image must show the front.
   - Keys under `materials`, `paint.materials` and `lights` are case-insensitive substrings of glTF material names; `models:check` rejects keys that match nothing. In `parts`, a key starting with `=` must equal the whole name (`"=rubber"` takes the tyres' `Rubber`, not the mirror seals' `Rubber_Rough`).
   - `parts`: `{ "wheels": ["m8rim"], "brakes": ["caliper"], "glass": ["windows"] }`, material substrings of the wheel/tyre, brake and window geometry. Required with `studio`; see **Parts contract**. Optional `"remove": ["shadow"]` drops geometry the build should not ship, such as a baked shadow plane, before anything else (it would otherwise stretch the bounds the corners are measured from).
   - `textureFixes`: `[{ "material": "interior7", "rect": [0, 0, 1, 0.0625], "color": "#262628", "reason": "…" }]` paints a rectangle (`[left, top, right, bottom]`, 0..1) of a material's base colour texture before compression, for atlas regions the author left as a placeholder. Prefer fixing the source; use this when the source is a third-party download.
   - `budgetException`: `{ "maxTriangles": n, "reason": "…" }` when a model legitimately exceeds 250k triangles.
4. Run `pnpm models:build`, then `pnpm models:check`. The build converts `KHR_materials_pbrSpecularGlossiness` sources to metal/rough (three.js no longer reads spec/gloss) and drops all-black `COLOR_0` vertex colours, which some exporters write and which would turn any repaint black.
5. Start the web app and run `pnpm models:snapshot`; open `artifacts/model-snapshots/index.html` and go through the **Realism checklist** on all five views (four outside, one from the driver's seat).
6. Commit `assets/`, `apps/web/public/models/`, `apps/web/public/environments/` and `apps/web/src/generated/` together.

## Parts contract

Every studio model's output has these nodes, so the studio and the drive scene can move
parts without knowing anything about the source file:

| Node | Contents | Moves |
|---|---|---|
| `wheel_FL`, `wheel_FR`, `wheel_RL`, `wheel_RR` | rim, tyre, hub | spin about the car's lateral axis; front pair also steers about the vertical axis |
| `brake_FL` … `brake_RR` (when `parts.brakes` is set) | caliper, and disc if it shares the material | steers with its wheel, never spins |
| `glass` | cabin windows (`parts.glass`, required) | none; lets a viewer tint or hide the glass |
| `light_head_L`, `light_head_R` | the `studio.lights.head` materials, front half only | none; lets a viewer switch lights per side |
| `light_tail_L`, `light_tail_R` | the `studio.lights.tail` materials, rear half only | none |

- F/R and L/R are from the driver's seat: facing `studio.forward` with y up, left is up × forward.
- Each node is a direct child of the scene, with a translation and no rotation or scale; vertices are relative to it. Wheels sit at the wheel centre, and a brake uses its wheel's centre so both steer about the same pivot. Glass and lights sit at the centre of their own geometry.
- Materials keep their names, so `studio.materials`, `paint` and `lights` keep matching them. A light material used at both ends of a car (the M4's LEDs) only gives its front half to `light_head_*` and its rear half to `light_tail_*`; the rest stays where it was. When one material holds every lamp (the RX-7, the Skyline), list it under both `head` and `tail`: the two ends split it between them.
- The build makes these nodes: it takes the primitives whose material matches `parts.wheels` / `parts.brakes`, sorts their triangles into the four corners around the model's centre, and moves them to new nodes. So a source with all four wheels in one mesh works as is; the material substrings must not match body panels.
- `models:check` fails if a node is missing, not at its corner or side (usually a wrong `studio.forward`, or head and tail swapped in `studio.lights`), has rotation or scale, or if the wheel diameter is outside 0.15–0.4 × the wheelbase.
- Changes to `scripts/models/parts.mjs` must bump `PARTS_VERSION` in `lib.mjs`; only models with `parts` rebuild.
- The builder's wheel library fits one model's `wheel_*` nodes into another's, scaled by tyre height. So every corner must hold the whole wheel (rim and tyre, disc too if it should spin) centred on its axle; a model with `studio.builder.rims` also gets the rim finish on its wheels when they are fitted to another car.

## Realism checklist

A model gets `studio` only when it passes all of this; otherwise the vehicle shows photos.

Checked by `models:check`:
- [ ] License verified with author and source (`models:check` accepts only CC0, CC-BY-4.0, Proprietary, Purchased)
- [ ] At least 50k triangles and 8 materials: below that it reads as a toy
- [ ] See-through glass (a BLEND material or a studio override with `opacity` < 1)
- [ ] At least one factory paint preset, head and tail light materials
- [ ] Parts contract met, wheel size plausible for the wheelbase

Checked by eye in the four snapshots:
- [ ] `front34` shows the front (otherwise `forward` is wrong)
- [ ] Proportions match photos of the real car: wheelbase, overhangs, roof height, wheel size
- [ ] Panel gaps, badges and lights are modelled, not painted flat
- [ ] An interior is visible through the glass, in plausible colours (use `textureFixes` for placeholder regions)
- [ ] Tyres have sidewalls and the rims have depth; brakes visible behind the spokes
- [ ] Paint reads as clear-coated: sharp reflections, no blotchy or faceted highlights
- [ ] No holes, flipped faces, floating parts, or z-fighting

## AR copy

Every studio model also gets `apps/web/public/models/<id>.ar.glb`: the same optimized
geometry and textures, forked before Draco compression, scaled to `studio.lengthM` in
metres, turned so the nose faces +z, and standing on the ground at the origin, which is
what phone AR viewers expect. The studio's "View in AR" button (phones and tablets only)
opens it with `<model-viewer>`: WebXR or Scene Viewer on Android, Quick Look on iOS, where
model-viewer converts it to USDZ. `models:check` verifies it against the lock and the 3 MB
budget. Changes to `scripts/models/ar.mjs` must bump `AR_VERSION` in `lib.mjs`.

The interior camera sits at a left-hand-drive driver's eye (a fraction of the body size,
`EYE` in `components/viewer/studio/views.ts`); check it in the `interior` snapshot.
A model whose cabin is too plain to show up close (untextured clay) sets `studio.noInterior: true`:
the viewer then offers no Interior view and `models:snapshot` skips it. Use it only when the
exterior passes the realism checklist on its own.

## Delivery and caching

The registry links every model, AR copy and environment as `/<dir>/<file>?v=<first 12 hex of the output hash>`.
`apps/web/next.config.mjs` sends `Cache-Control: public, max-age=31536000, immutable` for `/models` and
`/environments` URLs that carry `?v=`, so a returning visitor loads them from the browser cache with no request.
A rebuilt file gets a new hash, a new URL, and is fetched once. A URL without `?v=` keeps the default
`max-age=0`, so never link an asset by its bare path.

Vercel already serves `apps/web/public` from its global CDN, so no separate host is needed today. To move the
files to another CDN later, upload `apps/web/public/models` and `apps/web/public/environments` there with the
same paths, allow CORS from the web app's origin, and set `NEXT_PUBLIC_ASSET_BASE_URL` (for example
`https://assets.example.com`). Empty means the web app's own paths.

## Which vehicles show a model

A vehicle shows a studio model when its make and model match an alias in `match` and its
year is within `years`. An admin can override that per vehicle on **Admin → Vehicles**
(the `VehicleModel` table): pick a studio model for any year (a trim the aliases miss, a
facelift year outside the range), or "Photos only". "Automatic" removes the override.
**Admin → 3D models** shows coverage by make and model, with the model years that have a
studio model in green; use it to decide which generation to add next.

## Studio environments

`env.json` takes an optional `softenAbove` luminance. Light sources brighter than it are averaged over themselves during the build, so a softbox's honeycomb grid doesn't show up as stripes on glossy paint; dimmer areas are untouched. Pick a value above the brightest wall (about 1.7 in `studio-small-09`) and below the lamps. Changing the algorithm in `scripts/models/hdr.mjs` must bump `ENV_PIPELINE_VERSION` in `lib.mjs`.

## Changing the pipeline

Changes to the optimization steps in `scripts/models/build.mjs` must bump
`PIPELINE_VERSION` in `scripts/models/lib.mjs`; that changes every config hash,
so the next build regenerates all models and the diff shows exactly what moved.
Builds are deterministic: running `pnpm models:build --force` twice produces
byte-identical output.

## License audit (2026-11-30)

Nine models had no recorded origin: no author or source in their files, commits or
manifests. They were removed rather than published under an unknown license, with the
Blender file and scripts behind the "McLaren P1" (actually a 650S GT3 shape). Git history
keeps them; bring one back only with its author and source URL.

| Removed | Clue | Note |
|---|---|---|
| `mclaren-720s`, `mercedes-amg-g63`, `toyota-camry` | node names `SportsCar2_…`, `SUV_…`, `NormalCar1_…` | likely Quaternius "LowPoly Cars" (CC0), unproven; low-poly anyway |
| `tesla-model-3`, `lamborghini-urus`, `honda-civic` | none | low-poly |
| `ferrari-488`, `toyota-land-cruiser` | FBX2glTF export | detailed; worth re-adding if the source is found |
| `mclaren-p1` | Blender export | wrong car (650S GT3) |

`porsche-911-gt3` is ours: generated by `apps/web/scripts/build-porsche911.py`.

`decar-s1` (Decar S1) is ours too: an original sedan generated by `scripts/models/generator/car.py` (design `s1`) in
headless Blender, from dimensions only, with no external meshes or textures:

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --python scripts/models/generator/car.py -- s1 assets/models/decar-s1/source.glb
```

The cabin is the same detailed one: `original_cabin.py` lines the shell, shifts `cabin_detail.py`'s cabin under the
windshield and fits the seats to the design's roof, rear window or cab wall.

The hand-tuned designs live in `scripts/models/generator/designs/<name>.json`; `car.py` also accepts a
path to any design `.json` (what `pnpm car:new` passes).

Its `match` is empty, so it never stands in for a catalogue vehicle; it is a builder body. Re-run the
script, then `pnpm models:build`, after changing the design.

### Grafting a Decar cabin into a CC-BY body

A downloaded body with an empty cabin can take the generator's own seats, dash and steering wheel instead of
hiding its interior view. Keep the untouched download as `upstream.glb` (Git LFS) and describe the graft in
`graft.json` beside it:

| Key | Meaning |
|---|---|
| `upstream` | the downloaded file, never edited |
| `design`, `cabin` | always `detail`: `cabin_detail.py`'s upholstered seats, layered dash, drawn cluster and screen, three-spoke wheel and door cards. `design` is only the generator's starting design (`x1`) |
| `rightHandDrive` | true mirrors the cabin; also set `studio.eye.left` to a negative value so the view sits on the right |
| `layout` | all optional: `classic` (`cabin_classic.py`: round dials, a radio, a metal-spoked wheel and a gear lever, for cars older than centre screens), `seatHeight` (scales the front seats' height under a low roof), `rearHeadrests`, `floorUp` (m, raises the carpet over a low sill), `cargo` (where the load floor ends, or false), `seatDown` (m, for low cars), `bucket` (sports front seats), `rear` (`bench`, `buckets` or `none`), `rearForward` (m), `cluster` (false: no driver display, a wider centre screen) |
| `headliner` | `z`, `from`, `to`, `halfWidth` of a roof lining in the cabin's frame, kept below the roof and behind the windshield |
| `forward` | the body's nose direction, as in `studio.forward` |
| `remove` | objects to delete from the body (a plain cabin, stray parts): name prefixes, or `=name` for an exact name |
| `offset` | `forward` and `up` shift in metres from the body's centre on the ground; `lateralScale` narrows the cabin. The cabin is built in metres and scaled to the body's units through `studio.lengthM` |
| `cut` | optional boxes (`objects`, `x`, `y`, `z` ranges) whose faces are deleted: leftovers merged into an object that must stay |
| `lining` | optional trim over the painted shell as seen from the driver's seat (`body_lining.py`), so pillars, roof and door tops do not show the body colour: `materials` (paint names in the download), `x` range (end it before the hood), `halfWidth`, `floor`, `belt` (light trim above, dark below), `dark` (dark trim everywhere, for a black headliner), `skip` (boxes to leave painted, `y` as distance from the centre line: mirror housings, creases the trim would poke through) |
| `firewall` | optional dark bulkhead behind the dash (`x`, and `halfWidth` and `z` as [bottom, top]), where gaps around the dash show the painted fenders |

`cut`, `lining` and `firewall` use the cabin's frame: metres, x forward, y left, z up, from the body's centre on the ground.
The lining is fitted to `studio.eye`, so rerun the graft after changing that.

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --python scripts/models/generator/graft_cabin.py -- assets/models/honda-cr-v-rs
```

It writes `source.glb`; then run `pnpm models:build` and check the `side` snapshot (nothing may poke through
the hood or glass) and the `interior` one, the latter also with a contrasting paint preset: a white body hides
leaks. Keep `source.glb` under the model's triangle budget; above it the build simplifies and crumples the panels. Tune `studio.eye` if the camera sits too close to the wheel.
CC-BY asks for changes to be indicated, so set `credit.changes` (shown on /credits). Done this way: `honda-cr-v-rs`, `tesla-model-3`
(no cluster, no headliner under its glass roof), `toyota-gr-corolla`, `chevrolet-camaro-zl1` (bucket seats, 2+2), `honda-civic-fe`, `bmw-m3-e30` (`classic`),
`mazda-rx7-fd` and `nissan-skyline-c110` (`classic`, right-hand drive like the Japanese bodies).
Measure the windshield and roof line first so the dash and headrests stay inside the glass.

Classic builder bodies added on 2026-11-30 (CC-BY-4.0, license read from the Sketchfab page and from
`asset.extras` inside each file):

| Model | Author | Evidence of authorship |
|---|---|---|
| `bmw-m3-e30` | Martin Trafas (TinoD2, formerly Bexxie) | publishes the .blend and textures alongside |
| `nissan-skyline-c110` | Martin Trafas (TinoD2) | Blender-native object names, own rims and tyres |
| `mazda-rx7-fd` | wallon (realwallon) | "modeled in Blender, textured in Substance Painter" |

Added on 2026-12-03: `honda-civic-fe`, Honda Civic (11th gen) by Ricy (ngon_3d), CC-BY-4.0: "an old model, created right after the video reveal"; 3ds Max scene with KeyShot material names. It covers the catalogue's 2023–2025 Civics.

Rejected on 2026-12-03: a "Ford F-150 Raptor" by Vehsource / VHS Mods (GTA V vehicle conventions inside: `[wheel_lf]`, `bodyshell`, `bonnet`, `PAINT_2`, `vehicle_generic_tyrewallblack`), and a "Ford F-150 Lightning" by GabyMGarcia whose licence is fine but whose cab is an empty shell (no interior, so it fails the realism checklist).

Rejected on 2026-11-30: the "2020 Ferrari Roma" by ddiaz-design (its description says "Based on a CSR2
3d model", i.e. extracted from the CSR Racing 2 game; its part names `…RewardRecycled…_lodA` match),
and earlier a Toyota Hilux (GTA mod) and a Corvette C8 (mentions Forza / Project Cars). A free model
whose description or file names point at a game is never accepted, whatever license it is tagged with.

## Budgets

- 250k triangles drawn per model (a mesh reused by several nodes counts each time).
- 3 MB per optimized file; textures are WebP, at most 2048 px.