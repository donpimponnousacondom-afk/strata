# Strata — Painting Studio

Paint in layers, replay your strokes, explore the stack in 3D and export the result as a timelapse. The studio runs in the browser with the original **Sky Courier** demo. It needs no server account, API key or package installation.

The studio includes the original ten-layer demo and a [guide for artists and agents](dist/AGENTS.md).

## Run locally

For a fresh clone, run the first command once with Node.js 20 or newer. It reconstructs two demo images from the ordered binary parts in `assets/` and checks their SHA-256 digests. Start a local server with the second command.

```sh
node scripts/prepare.mjs
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [localhost:8000](http://localhost:8000). On Windows, you can use `py -3` in place of `python3`.

## Keep your work

Use **Project → Save project file** to download an editable `.strata` file. Autosave holds one current project per browser profile and origin. When moving to a new domain, save your project on the old site first, then choose **Project → Open project** on the new one. An exported PNG contains only the visible composite.

See [the studio guide](dist/AGENTS.md) for painting, layer order, project structure and video export.

## Deploy on Vercel

Connect the Git repository under **Settings → Git** in the existing Strata project. Use the repository root and `main` for production. The committed [Vercel configuration](vercel.json) uses the Other framework preset, skips installation, prepares and checks the static files with Node.js and serves only `dist/`. No environment variables are required.

After connecting, deploy the latest commit on `main` if a production deployment has not started. Verify the home page and `/AGENTS.md`. A new domain has its own browser storage.

## Maintain the studio

Edit the static files directly. Run `node scripts/check.mjs` with Node.js 20 or newer to check the script order, local assets, project round-trip and deployment configuration. See [AGENTS.md](AGENTS.md) for the browser checks and the source map.
