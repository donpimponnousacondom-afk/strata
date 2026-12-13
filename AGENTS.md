# Working on Strata

Read [the studio guide](dist/AGENTS.md) before operating the app or creating a project file. The same guide is served at `/AGENTS.md`. It includes a workflow for building a layered painting, recording a timelapse and moving an editable project between domains.

## Source and development

The app is plain HTML, CSS and JavaScript. Files under `dist/` are the original, editable sources. There is no bundler. Run `node scripts/prepare.mjs` once after cloning to assemble the demo images in `dist/`. Each large asset is split into binary parts in `assets/` with a SHA-256 digest in the manifest. Serve the prepared files with `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist`. Open http://localhost:8000 in a browser.

| File under dist | Purpose |
| --- | --- |
| index.html, style.css, icons.js | Studio layout, first paint and controls |
| brush.js | Pressure-sensitive painting, pencil, eraser and fill |
| separate.js, reveal.js | Estimated layers and progressive rendering for imported images |
| studio.js | Canvas, history, layer stack and pointer interactions |
| replay.js | Playback order, timeline, 3D layer view and animation |
| export.js | Video rendering, composition and MediaRecorder |
| projects.js | Project format, local autosave, demo, import and download |
| skyline.png, first.webp, film.webp, logo.svg | Original demonstration and interface assets |

Classic scripts share a page scope. Keep their load order in sync with the checks. Preserve version 1 project compatibility. Add a migration and a fixture before changing how strokes or layers are stored.

## Verify a change

1. Run `node scripts/prepare.mjs` followed by `node scripts/check.mjs` in the repository root. No npm dependencies are required.
2. In a fresh profile, check that **Sky Courier** opens with ten layers. Play from the start, scrub backward, switch to **3D View**, try **Orbit** and return to **Canvas**.
3. On a disposable canvas, draw two strokes on separate layers. Undo and redo, hide a layer, then show it. Save the project, reload and reopen the saved file. Compare the stroke order, appearance and names.
4. Test **Export → PNG image** and a five-second **With layers** video. Play the downloaded video and inspect the closing frame. Available codecs depend on the browser.
5. Check the guide at `/AGENTS.md` on the deployed host.

## Publication

Push reviewed changes through Git. Vercel uses `vercel.json` and publishes only `dist/`. Keep working artwork, credentials, personal project files and generated exports out of the repository. Treat every file in `dist/` as public. Avoid sending application files as inline chat or connector payloads.
