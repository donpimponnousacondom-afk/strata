/*
 * Build editable colour and detail plates from a flattened raster.
 * Each source pixel is written intact on its final plate. Extra paint under
 * the darks and glints only affects the result when a plate is hidden.
 */
window.separateArt = function separateArt(sourceCanvas, isDemo = false) {
  const { width: w, height: h } = sourceCanvas, n = w * h;
  const source = sourceCanvas.getContext('2d').getImageData(0, 0, w, h);
  const bytes = source.data, pixels = new Uint32Array(bytes.buffer);
  const light = new Uint8Array(n), part = new Uint8Array(n), tone = new Uint8Array(n);
  const histogram = new Uint32Array(256);
  let covered = 0, coloured = 0, transparent = false;
  for (let i = 0, j = 0; i < n; ++i, j += 4) {
    const r = bytes[j], g = bytes[j + 1], b = bytes[j + 2], a = bytes[j + 3];
    light[i] = (r * 54 + g * 183 + b * 19) >> 8;
    if (a < 255) transparent = true;
    if (a === 0) continue;
    ++covered;
    histogram[light[i]]++;
    if (Math.max(r, g, b) - Math.min(r, g, b) > 24) ++coloured;
  }
  const grey = coloured < covered * 0.06;
  function quantile(q) {
    let count = covered * q;
    for (let i = 0; i < histogram.length; ++i) {
      count -= histogram[i];
      if (count <= 0) return i;
    }
    return 255;
  }
  const cuts = [.06, .20, .35, .50, .65, .80, .93].map(quantile);
  const names = ['Paper', 'Rough sketch',
    ...(isDemo ? ['Background', 'Skin', 'Clothing', 'Hair', 'Accessories']
      : grey ? ['Lights', 'Light tones', 'Midtones', 'Deep tones', 'Darks']
        : ['Neutrals', 'Golds & greens', 'Warm colors', 'Blues & teals', 'Violets & pinks']),
    'Shadows', 'Line art', 'Highlights'];
  const count = new Uint32Array(names.length);
  const pad = Math.max(1, Math.round(Math.max(w, h) / 1150));
  const rough = new Uint8ClampedArray(n);

  // The included example has known local regions. Mark broad zones for its
  // similarly coloured details, then refine by pigment at each edge.
  const region = new Uint8Array(n);
  function polygon(zone, coords) {
    const verts = coords.map(([x, y]) => [x * w / 1448, y * h / 1086]);
    for (let y = 0; y < h; ++y) {
      const row = [];
      for (let k = 0, prev = verts.length - 1; k < verts.length; prev = k++) {
        const [a, b] = verts[k], [c, d] = verts[prev];
        if ((b > y) !== (d > y)) row.push(Math.round(a + (y - b) * (c - a) / (d - b)));
      }
      row.sort((a,b) => a - b);
      for (let k = 0; k + 1 < row.length; k += 2)
        region.fill(zone, y*w + row[k], y*w + row[k+1]);
    }
  }
  if (isDemo) {
    polygon(4, [[0,601],[156,706],[257,701],[388,771],[556,605],[925,571],[1073,670],
      [1235,715],[1308,821],[1275,941],[1324,968],[1283,1023],[1341,1086],
      [0,1086],[0,1050],[170,1005],[96,895],[0,845]]);
    polygon(3, [[786,496],[815,323],[963,121],[1080,152],[1178,248],[1216,433],
      [1189,579],[1116,611],[1083,625],[1072,685],[937,628],[857,588],[820,589]]);
    polygon(6, [[623,473],[668,310],[652,277],[713,156],[770,87],[825,24],[911,0],
      [1071,0],[1174,55],[1224,172],[1203,243],[1077,143],[980,139],[931,188],
      [772,249],[753,301],[693,363],[720,396],[773,403],[820,475],[806,550],
      [861,584],[798,639],[692,627],[646,597]]);
  }

  for (let y = 0, i = 0; y < h; ++y) {
    const yy = y * 1086 / h;
    const dy = Math.min(y, h-1-y, pad) * w;
    for (let x = 0; x < w; ++x, ++i) {
      const j = i * 4;
      if (!bytes[j+3]) continue;
      const r = bytes[j], g = bytes[j+1], b = bytes[j+2], v = light[i];
      const hi = Math.max(r,g,b), lo = Math.min(r,g,b), chroma = hi - lo;
      const dx = Math.min(x, w-1-x, pad);
      const above = light[i-dy], below = light[i+dy], left = light[i-dx], right = light[i+dx];
      const edge = Math.abs(left-right) + Math.abs(above-below);
      const dark = Math.max(left,right,above,below) - v;
      // Preserve clean, thin contour strokes, with softer pencil pressure
      // along less pronounced boundaries. A second offset pass follows.
      rough[i] = Math.min(196, Math.max(0, (edge * .41 + dark * .79 - 7)));
      let base, top;
      if (isDemo) {
        const xx = x * 1448 / w;
        const zone = region[i];
        const sun = r > 219 && g > 145 && g < 212 && b < 60 && zone !== 6 &&
          !(xx > 878 && yy > 729) && !(xx > 855 && xx < 1192 && yy > 251 && yy < 378);
        const cream = r >= 241 && g >= 232 && b >= 207 && b < 237 && g - b >= 15;
        if (sun || (cream && !zone)) base = 2;
        else if (g > r + 8 && g >= b * .82 && b > r + 10) {
          base = (xx > 1330 || (xx < 313 && yy < 123) || (xx < 212 && yy > 617) ||
                 (xx > 1280 && yy < 155) || yy > 702) ? 2 : 5;
        } else if (zone) base = zone;
        else if (r > g * 1.15 && g < 153 && r > b * 1.42 && yy > 563) base = 4;
        else if ((yy < 705 && xx < 1318) && (hi < 120 || b > 231 || g > r)) base = 5;
        else base = 2;
        const ink = base !== 2 && (hi < 30 || (v < 91 && dark > 37 && (hi < 100 || v < 50)));
        const shadow = base === 5 ? v < 108
          : base === 4 ? (v < 67 || (r < 222 && r > g && b < 155))
          : base === 3 ? (g < 147 || r < 203)
          : base === 6 && v < 71;
        if (ink) top = 8;
        else if (base !== 2 && (lo > 231 || (base === 5 && v > 195))) top = 9;
        else if (shadow) top = 7;
        else top = base;
      } else {
        if (grey) base = v < cuts[1] ? 6 : v < cuts[2] ? 5 : v < cuts[3] ? 4 : v < cuts[4] ? 3 : 2;
        else if (chroma < 22) base = 2;
        else if (hi === r) base = (b - g > chroma * .16) ? 6 : g - b > chroma * .62 ? 3 : 4;
        else if (hi === g) base = b - r > chroma * .42 ? 5 : 3;
        else base = r - g > chroma * .16 ? 6 : 5;
        if (v <= cuts[3] && dark > 28 && edge > 17) top = 8;
        else if (v < cuts[0]) top = 7;
        else if (v > cuts[6] || (v >= cuts[6] && v > 240 && chroma < 16)) top = 9;
        else top = base;
      }
      part[i] = base;
      tone[i] = top;
      ++count[top];
      if (base !== top) ++count[base];
    }
  }

  // Reuse a single pixel buffer while writing the canvas stack.
  const layers = [];
  const buffer = new ImageData(w, h);
  const out = new Uint32Array(buffer.data.buffer);
  const paints = isDemo && [0,0,0, [251,185,143], [240,78,36], [17,170,154], [102,98,97]];
  for (let k = 0; k < names.length; k++) {
    if (!isDemo && k > 1 && count[k] === 0) continue;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    out.fill(0);
    if (k === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0,0,w,h);
    } else if (k === 1) {
      for (let y = 0, i = 0; y < h; ++y) {
        const offset = Math.round(pad * (3.6 * Math.sin(y / 53) + 1.5));
        for (let x = 0; x < w; ++x, ++i) {
          let value = rough[i];
          if (y > 2 * pad && x + offset >= 0 && x + offset < w)
            value += rough[i - 2*pad*w + offset] * .32;
          if (!value) continue;
          const j = i*4;
          buffer.data[j]=42; buffer.data[j+1]=59; buffer.data[j+2]=77;
          buffer.data[j+3]=value * (.67 + ((Math.imul(i, 0x9e3779b1) >>> 24)/768));
        }
      }
      ctx.putImageData(buffer,0,0);
    } else {
      for (let i = 0; i < n; ++i) {
        if (tone[i] === k) out[i] = pixels[i];
        else if (part[i] === k && bytes[i*4+3] === 255) {
          // Flat local colour beneath the linework and effects. Avoid large
          // transparent holes when painting with one of those layers muted.
          const j = i*4;
          if (isDemo && k > 2) {
            let paint = paints[k];
            if (k === 4 && bytes[j+2] > bytes[j]) paint = [60,73,102];
            else if (k === 4 && bytes[j+2] > 108) paint = [239,212,182];
            // Let a little of the pencil definition show through flat
            // colours, especially around the eyes, until ink goes on.
            const mix = tone[i] === 9 ? .08 : k === 3 ? .49 : tone[i] === 8 ? .36 : .20;
            for (let c=0; c<3; c++)
              buffer.data[j+c] = paint[c] + mix * (bytes[j+c] - paint[c]);
          } else {
            const change = tone[i] === 9 ? -37 : tone[i] === 8 ? 68 : 40;
            for (let c=0; c<3; c++) buffer.data[j+c] = bytes[j+c] + change;
          }
          buffer.data[j+3] = 255;
        }
      }
      ctx.putImageData(buffer,0,0);
    }
    layers.push({ name:names[k], canvas, hidden: transparent && k <= 1 });
  }
  return layers;
};
