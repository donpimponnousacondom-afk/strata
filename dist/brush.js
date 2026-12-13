/* Canvas painting primitives. All dimensions are canvas pixels, independent of view zoom. */
(() => {
  'use strict';
  const clamp = x => Math.max(0, Math.min(1, x));
  const tau = Math.PI * 2;

  // Flatten a midpoint quadratic spline, interpolating stylus pressure on the same curve.
  // Stop partway by arc length so the replay doesn't stall in dense clusters of pen events.
  function samples(points, radius, fraction) {
    const read = ({ x, y, p }) => ({ x, y, r: radius * (.15 + .85 * clamp(p ?? 1)) });
    let a = read(points[0]);
    const out = [a];
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const c = read(points[i]);
      const next = i + 1 < points.length ? read(points[i + 1]) : null;
      const b = next ? { x: (c.x + next.x) / 2, y: (c.y + next.y) / 2, r: (c.r + next.r) / 2 } : c;
      const bend = Math.hypot(a.x - 2 * c.x + b.x, a.y - 2 * c.y + b.y, a.r - 2 * c.r + b.r);
      const n = Math.min(48, Math.max(1, Math.ceil(Math.sqrt(bend))));
      for (let j = 1; j <= n; ++j) {
        const t = j / n, u = 1 - t, v = u * u, w = 2 * t * u, z = t * t;
        const x = v * a.x + w * c.x + z * b.x;
        const y = v * a.y + w * c.y + z * b.y;
        const r = v * a.r + w * c.r + z * b.r;
        const last = out[out.length - 1];
        const d = Math.hypot(x - last.x, y - last.y);
        if (d < .001) { last.r = Math.max(last.r, r); continue; }
        length += d;
        out.push({ x, y, r, d });
      }
      a = b;
    }
    if (fraction < 1) {
      let left = fraction * length;
      for (let i = 1; i < out.length; i++) {
        const pt = out[i];
        if (left < pt.d) {
          const prev = out[i - 1], f = left / pt.d;
          pt.x = prev.x + f * (pt.x - prev.x);
          pt.y = prev.y + f * (pt.y - prev.y);
          pt.r = prev.r + f * (pt.r - prev.r);
          out.length = i + 1;
          break;
        }
        left -= pt.d;
      }
    }
    return out;
  }

  function drawPath(ctx, pts, scale) {
    const first = pts[0];
    ctx.beginPath();
    if (pts.length > 1 && pts.every(pt => Math.abs(pt.r - first.r) < .001)) {
      ctx.lineWidth = first.r * 2 * scale;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
      return;
    }
    // A single nonzero fill across the tangent strips and round joints keeps opacity
    // consistent where a pressure-sensitive stroke crosses itself.
    let prev;
    for (const pt of pts) {
      const {x, y} = pt, r = pt.r * scale;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, tau);
      ctx.closePath();
      if (prev) {
        const dx = x - prev.x, dy = y - prev.y, d = Math.hypot(dx, dy), r0 = prev.r * scale;
        if (d > Math.abs(r0 - r)) {
          const ux = dx / d, uy = dy / d;
          const s = (r0 - r) / d, h = Math.sqrt(Math.max(0, 1 - s * s));
          const ax = ux * s + uy * h, ay = uy * s - ux * h;
          const bx = ux * s - uy * h, by = uy * s + ux * h;
          ctx.moveTo(prev.x + r0 * ax, prev.y + r0 * ay);
          ctx.lineTo(x + r * ax, y + r * ay);
          ctx.lineTo(x + r * bx, y + r * by);
          ctx.lineTo(prev.x + r0 * bx, prev.y + r0 * by);
          ctx.closePath();
        }
      }
      prev = pt;
    }
    ctx.fill();
  }

  let pencilMask, paper;
  function paperGrain() {
    if (paper) return paper;
    paper = document.createElement('canvas');
    const side = paper.width = paper.height = 256;
    const c = paper.getContext('2d'), pixels = c.createImageData(side, side);
    let seed = 0x9e3779b9;
    const random = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };
    for (let y = 0; y < side; y++) {
      let tooth = random();
      for (let x = 0; x < side; x++) {
        if (random() < .34) tooth = random();
        const grain = .75 * random() + .25 * tooth;
        pixels.data[4 * (y * side + x) + 3] = 255 * clamp(1.7 * grain - .22);
      }
    }
    c.putImageData(pixels, 0, 0);
    return paper;
  }

  function pencil(ctx, pts, color) {
    // Limit compositing to the stroke bounds. The grain is anchored to the page
    // rather than the bounds so each frame reveals the same graphite texture.
    const {width: W, height: H} = ctx.canvas;
    let x = W, y = H, right = 0, bottom = 0;
    for (const p of pts) {
      x = Math.min(x, p.x - p.r); y = Math.min(y, p.y - p.r);
      right = Math.max(right, p.x + p.r); bottom = Math.max(bottom, p.y + p.r);
    }
    x = Math.max(0, Math.floor(x) - 1); y = Math.max(0, Math.floor(y) - 1);
    const w = Math.min(W, Math.ceil(right) + 1) - x, h = Math.min(H, Math.ceil(bottom) + 1) - y;
    if (w <= 0 || h <= 0) return;
    if (!pencilMask) pencilMask = document.createElement('canvas');
    if (pencilMask.width !== W) pencilMask.width = W;
    if (pencilMask.height !== H) pencilMask.height = H;
    const m = pencilMask.getContext('2d');
    m.save();
    m.clearRect(x, y, w, h);
    m.fillStyle = m.strokeStyle = color;
    m.globalAlpha = .3; drawPath(m, pts, 1);
    m.globalAlpha = .55; drawPath(m, pts, .81);
    m.globalAlpha = .86; drawPath(m, pts, .55);
    m.globalAlpha = 1;
    m.globalCompositeOperation = 'destination-in';
    m.fillStyle = m.createPattern(paperGrain(), 'repeat');
    m.fillRect(x, y, w, h);
    m.restore();
    ctx.drawImage(pencilMask, x, y, w, h, x, y, w, h);
  }

  // Four-connected flood fill. Compare premultiplied components to avoid artificial
  // boundaries in nearly transparent pixels and blend partial opacity source-over.
  function fill(ctx, origin, color, opacity, fraction) {
    const {width: w, height: h} = ctx.canvas;
    const x = Math.floor(origin.x), y = Math.floor(origin.y);
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const rgb = parseInt(color.slice(1), 16);
    const r = rgb >> 16, g = (rgb >> 8) & 255, b = rgb & 255;
    const image = ctx.getImageData(0, 0, w, h), data = image.data;
    const words = new Uint32Array(data.buffer);
    const start = y * w + x, si = start * 4, target = words[start];
    const a0 = data[si + 3], r0 = data[si] * a0, g0 = data[si + 1] * a0, b0 = data[si + 2] * a0;
    const queue = new Uint32Array(w * h), seen = new Uint8Array(w * h);
    queue[0] = start;
    seen[start] = 1;
    let head = 0, tail = 1;
    const limit = fraction ** 2 * (Math.max(x, w - x) ** 2 + Math.max(y, h - y) ** 2);
    function enqueue(i) {
      if (seen[i]) return;
      seen[i] = 1;
      if (words[i] !== target) {
        const p = i * 4, a = data[p + 3];
        if (Math.abs(a - a0) > 18 || Math.abs(data[p] * a - r0) > 4590 ||
            Math.abs(data[p + 1] * a - g0) > 4590 || Math.abs(data[p + 2] * a - b0) > 4590) return;
      }
      if (fraction < 1 && (i % w - x) ** 2 + (Math.floor(i / w) - y) ** 2 > limit) return;
      queue[tail++] = i;
    }
    while (head < tail) {
      const i = queue[head++], p = i * 4, col = i % w;
      const keep = data[p + 3] / 255 * (1 - opacity), alpha = opacity + keep;
      data[p] = (r * opacity + data[p] * keep) / alpha;
      data[p + 1] = (g * opacity + data[p + 1] * keep) / alpha;
      data[p + 2] = (b * opacity + data[p + 2] * keep) / alpha;
      data[p + 3] = 255 * alpha;
      if (col > 0) enqueue(i - 1);
      if (col + 1 < w) enqueue(i + 1);
      if (i >= w) enqueue(i - w);
      if (i + w < w * h) enqueue(i + w);
    }
    ctx.putImageData(image, 0, 0);
  }

  window.paintStroke = function paintStroke(ctx, stroke, fraction = 1) {
    const {tool, points, size = 8, color = '#000000'} = stroke;
    const opacity = clamp(stroke.opacity ?? 1);
    if (!points?.length || fraction <= 0 || !opacity) return;
    if (tool === 'fill') return fill(ctx, points[0], color, opacity, fraction);
    const pts = samples(points, Math.max(.5, size / 2), fraction);
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.fillStyle = ctx.strokeStyle = color;
    if (tool === 'pencil') pencil(ctx, pts, color);
    else drawPath(ctx, pts, 1);
    ctx.restore();
  };
})();
