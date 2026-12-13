# Strata studio guide

## Keep the current work safe

Open the project menu by clicking the document name next to **Strata**. Choose **Save project file** (Ctrl/⌘ S) before replacing the current canvas. The browser keeps one autosave on this site. Use **Open project** to load a downloaded `.strata` file, including when you move to another domain or computer.

## Make a layered timelapse

1. Choose **New canvas** from the project menu. Set a name and size. For an aligned background and character, use the same canvas dimensions for both.
2. Select **Layer 1**. The bottom **Paper** layer is locked by default. Hide Paper for transparency. To start on a solid color, select the color, press **G** for Fill and click the blank Layer 1.
3. Add a layer with **+** for each stage. A useful order is background, rough sketch, color blocks, shadows, line work and highlights. Double-click a layer name to rename it. Drag the handle to reorder. Select the eye to hide a layer, or the lock to protect it.
4. Paint with **B** for Studio pen or **P** for Pencil. Use **E** to erase and **I** to sample color. The top bar changes brush size and opacity. The Layers panel changes opacity and blend mode for the whole layer. Press **F** to fit the painting.
5. Press **Space** to play or pause. Drag along the filmstrip to seek. Hidden layers are omitted from the drawing sequence. To keep the drafting visible in the replay, leave the sketch layer visible and cover it with later paint or erase it with recorded strokes.
6. Press **3** to inspect the layer stack. Drag to tilt and rotate, change **Spacing**, or enable **Orbit**. Press **2** to return to the canvas.

## Import artwork

Drop an image onto the studio or click **Import**. The studio accepts PNG, JPEG, WebP and AVIF.

- **Create a layered timelapse** estimates sketch, color and detail passes from a flat image. It starts a new project. These passes cannot recover the original artist’s stroke history.
- **Add to this canvas** centers and fits the image on a new layer above the selection. To preserve registration, prepare both images at the same dimensions, including transparent padding. Select the background layer before adding the character.
- **Use as a tracing guide** starts a new canvas with a locked reference at 33% opacity. Hide the reference before exporting unless it belongs in the finished piece.

New imports that start a canvas are scaled to at most 2,048 pixels on the longer edge and about 2.95 megapixels. To keep a larger image at its original size within the canvas limits, create a matching canvas first and choose **Add to this canvas**.

## Export and verify

- **Export → Editable project** preserves editable layers and strokes. Save this first.
- **Export → PNG image** flattens the visible layers. Hide Paper and other opaque background layers for an alpha cutout.
- **Export → Timelapse video** offers **With layers** for a visible layer panel or **Art only** for a clean painting. For a studio-style take, try 20 seconds, **With layers**, and **3D layer reveal at the end**. Turn off the reveal for a flat ending. The panel is a rendered view of the layers, not a screen recording of the full editor.
- Choose the available MP4 or WebM encoder and a width limit of 1,280 or 1,920 pixels. Keep the tab visible until recording finishes. Check the first and last frames, aspect ratio, duration and layer order before delivery.

## Writing a .strata file

The project is UTF-8 JSON. The following minimal project draws one editable stroke. Save only the JSON as a file ending in `.strata` and open it through the project menu.

```json
{
  "strata": 1, "width": 640, "height": 480,
  "title": "First stroke", "current": "ink",
  "color": "#10B5A7", "duration": 5, "outro": false,
  "layers": [
    {
      "id": "ink", "name": "Ink", "alpha": 1, "mode": "source-over",
      "base": null, "bed": false, "locked": false, "hidden": false,
      "strokes": [
        {
          "seq": 1, "tool": "brush", "color": "#10B5A7",
          "size": 28, "opacity": 1,
          "points": [
            {"x": 90, "y": 300, "p": 0.3},
            {"x": 315, "y": 110, "p": 1},
            {"x": 550, "y": 280, "p": 0.5}
          ]
        }
      ]
    }
  ]
}
```

- Use positive integer dimensions up to 4,096 pixels per side and 4,400,000 pixels total. Store 1–32 layers in bottom-to-top order. Give every layer a unique string ID and set `current` to the selected ID. The panel shows the reverse order.
- Use `base: null` for a stroke-only layer, or a full-canvas PNG data URL for a raster base. Set `bed: true` for a base that should be visible from the first frame. The studio reveals other visible raster bases before replaying recorded strokes. Avoid embedding final paint in the base when the goal is to watch it being drawn.
- Use `brush`, `pencil`, `eraser` or `fill`. Assign a globally increasing `seq` to every stroke across all layers. Store nonempty point arrays in canvas pixels measured from the top left. Use pressure `p`, layer `alpha` and stroke `opacity` between 0 and 1, a brush size above 0 and up to 200, and six-digit hex colors. If present, `palette` contains 15 colors.
- Supported durations are 5, 10, 15, 20, 30, 45 and 60 seconds. Set `outro` to enable or disable the final 3D reveal. Check the saved file by reopening it and scrubbing the timeline.
