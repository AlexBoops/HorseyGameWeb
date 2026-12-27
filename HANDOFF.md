# Horsey Game web port: handoff

## What this is
A static recomp ("rexcomp") of the Windows `horsey.exe` (Steam build, 4.37 MB exe) to wasm. It is build output only, with no source or toolchain in this folder:
- `horseygame.js` / `horseygame.wasm`: the game, run with JSPI (needs Chrome/Edge 137+; Firefox/Safari refuse).
- `gfx_worker.js` / `horseygame_gfx.*`: D3D11 → WebGL replay on an OffscreenCanvas worker.
- `image.bin`: the exe image. `manifest.json`: every game file with its **exact byte size** (the loader reads ranges up to that size).
- `data.tar.gz` (1.2 MB) holds all of `data\`, and `sound1.tar.gz` + `sound2.tar.gz` (19.4 MB each, balanced by compressed size) hold `sound\`. They are downloaded once at startup (with a progress readout), unpacked in the browser and kept in memory (`RXC.loadPacks` in horseygame.js puts every file in the overlay). Rebuild them with `node tools/pack.js --from <folder with data/ and sound/>` (or with no `--from` while the chunk files still exist), which also writes `packs` into manifest.json. `?nopacks` turns this off, but then the files 404 because their chunks were deleted.
- `game/<path>.N`: the remaining game files (save, steam_settings) in 1 MiB chunks. Saves go to IndexedDB `rexcomp` (`c:\game\save\save1.dat`).
- The original repo came from someone else (author "crackers"). The local `Downloads\HorseyGame` is an **older** game build (3.4 MB exe), so don't copy data from it.

Run: `python -m http.server 8960` in this folder (or the `horsey` entry in `.claude/launch.json`), then open http://localhost:8960/.
URL options: `?fps` shows the FPS readout, `?args=...`, `?gfxworker=0`, `?nopreload`, `?noprelink`, `REXCOMP_*`/`SDL_*` env vars.

## Fixed (2026-12-27)
1. **Game exited at start with "sound.xml not found".** Git's global `core.autocrlf=true` checked text files out as CRLF, so their sizes no longer matched `manifest.json`. Worse, the repo's old `.gitattributes` (`* text=auto`) had already turned 10 CRLF files into LF **at commit time**, so the committed blobs are wrong too (genes.xml, names.txt, pop.xml, horsey.tmx, save/log.txt, save/settings.xml, steam_settings/*). Fix:
   - repo-local `core.autocrlf=false`, `core.eol=lf`
   - `.gitattributes` is now `* -text` (no line-ending conversion ever)
   - those 10 files were rebuilt as CRLF from the blobs; all 463 files now match the manifest sizes byte-for-byte.
   - Committed as a520f03 and pushed to github.com/AlexBoops/HorseyGameWeb (remote `alexboops`). `origin` still points at the original author's repo.
2. The page stretched the 1280×720 game to the whole window. It now letterboxes at 16:9, and mouse mapping is still correct.
3. The FPS readout was always on. It is now hidden; `?fps` shows it.
4. Alt+Enter toggles browser fullscreen.
5. `preload.json`, `programs.json` and `patches.json` returned 404 on every load. They now exist as empty lists.

6. All of `data\` and `sound\` are now in three archives (data, sound1, sound2), loaded into memory at startup (2026-12-27, at the user's request).

## Checked and working
Boots to the intro in about 2 s locally, runs at a steady 60+ fps, sound plays (AudioWorklet), mouse input works, the save persists across reloads, and there are no console errors.

## Next steps / ideas
- Redeploy the site from AlexBoops/HorseyGameWeb (GitHub Pages or similar) if one is wanted.
- Test the in-game Options fullscreen toggle and window-size settings. They go through SetWindowPos/DXGI and may fight the page.
- Touch input for phones/tablets (no touch handlers yet). JSPI still limits it to Chromium.
- The wasm is 15.6 MB uncompressed. Make sure the host serves it gzip/brotli.
- Restore `README.md` (it was deleted from the working tree before this session; not by Claude).
