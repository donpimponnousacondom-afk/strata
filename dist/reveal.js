/*
 * Procedural paint pass for a flattened image. Plan a path over an alpha
 * thumbnail, then expose the actual pixels through a progressively painted
 * mask. The source canvas is immutable. Draw each result into the compositor
 * before asking the same pass for another frame.
 */
(() => {
  const tau = Math.PI * 2;
  const makeCanvas = (w, h) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  };

  function plan(canvas, name) {
    const detail = /sketch|line|detail|pencil|ink\b|outline|contour/i.test(name);
    const accent = /highlight|shadow|accessor|spark/i.test(name);
    const wide = /paper|background/i.test(name);
    const maxSize = Math.max(canvas.width, canvas.height);
    const scale = Math.min(1, (detail ? 194 : accent ? 160 : 124) / maxSize);
    const w = Math.max(1, Math.round(canvas.width * scale));
    const h = Math.max(1, Math.round(canvas.height * scale));
    const thumb = makeCanvas(w, h);
    const ctx = thumb.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, 0, 0, w, h);
    const rgba = ctx.getImageData(0, 0, w, h).data;

    // A fixed seed keeps reverse scrubbing, previews and exports in sync.
    let seed = 0x7f4a7c15;
    for (const ch of name) seed = Math.imul(seed ^ ch.charCodeAt(0), 0x01000193);
    const random = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };

    // Vary the starting point for each material. Pencil and ink favor
    // stronger marks in the portrait area, with nearby details following.
    const fx = (detail ? .61 + random() * .1 : .24 + random() * .55) * w;
    const fy = (detail ? .28 + random() * .08 : .15 + random() * .66) * h;
    const alpha = new Float32Array(w * h);
    const priority = new Float32Array(w * h);
    const candidates = [];
    const radius = detail ? 2.23 : accent ? 2.85 : wide ? 7.5 : 4.65;
    for (let i = 0; i < alpha.length; ++i) {
      const a = rgba[4 * i + 3];
      if (!a) continue;
      const x = i % w, y = Math.floor(i / w);
      alpha[i] = Math.sqrt(a / 255);
      priority[i] = Math.hypot(x - fx, y - fy)
        + 5 * Math.sin(x / 8 + y / 12) + 4 * Math.cos(y / 6 - x / 15)
        + 2 * random() - (detail ? 30 : 10) * alpha[i];
      candidates.push(i);
    }
    candidates.sort((a, b) => priority[a] - priority[b]);

    // Grow a stroke along neighboring marks. Transparent space terminates
    // a stroke. Similar colors and the existing tangent favor long runs.
    const dabs = [];
    let elapsed = 0;
    const reach = Math.ceil(1.76 * radius);
    const offsets = [];
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const d = Math.hypot(dx, dy);
        if (d <= reach) offsets.push({dx, dy, dist:d, ux: d && dx / d, uy: d && dy / d});
      }
    }
    for (const start of candidates) {
      if (!alpha[start]) continue;
      let pos = start;
      const angle = random() * tau;
      let tx = Math.cos(angle), ty = Math.sin(angle);
      const pressure = radius * (.86 + random() * .28);
      const steps = (detail ? 18 : 6) + Math.floor(random() * (detail ? 34 : 10));
      for (let s = 0; s < steps; s++) {
        const x = pos % w, y = Math.floor(pos / w);
        const r = pressure * (.94 + random() * .13) *
          (s === 0 || s === steps - 1 ? .84 : 1);
        let mass = 0, next = -1, best = -Infinity, vx = 0, vy = 0;
        for (let k = 0; k < offsets.length; k++) {
          const {dx, dy, dist, ux, uy} = offsets[k];
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
          const i = pos + dy * w + dx;
          const weight = alpha[i];
          if (!weight) continue;
          if (dist <= Math.max(.25, r - .82)) {
            mass += weight;
            alpha[i] = 0;
            continue;
          }
          if (dist > r * 1.46) continue;
          const dot = ux * tx + uy * ty;
          if (s && dot < -.25) continue;
          const delta = Math.abs(rgba[4*i] - rgba[4*pos]) +
            Math.abs(rgba[4*i+1] - rgba[4*pos+1]) + Math.abs(rgba[4*i+2] - rgba[4*pos+2]);
          const score = weight * 1.7 + dot * (detail ? 1 : 1.35)
            - Math.abs(dist / r - 1) * 1.5 - delta / 290 + random() * .17;
          if (score > best) {
            best = score;
            next = i;
            vx = ux;
            vy = uy;
          }
        }
        // Spend less time on sparse flecks and the thin edges of large fills.
        elapsed += Math.pow(mass, .68);
        dabs.push({x: x + .5, y: y + .5, r, end: elapsed, start: s === 0});
        if (next === -1) break;
        pos = next;
        tx = .26 * tx + .74 * vx;
        ty = .26 * ty + .74 * vy;
      }
    }
    return { dabs, elapsed, w, h };
  }

  window.makeReveal = function makeReveal(canvas, name = '') {
    const { width, height } = canvas;
    let path, mask, result, painter, composite;
    let drawn = 0;
    return fraction => {
      if (fraction >= 1) return canvas;
      if (!result) {
        result = makeCanvas(width, height);
        composite = result.getContext('2d');
      }
      if (!(fraction > 0)) {
        composite.clearRect(0, 0, width, height);
        return result;
      }
      if (!path) {
        path = plan(canvas, String(name));
        const scale = Math.min(1, 960 / Math.max(width, height));
        mask = makeCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
        painter = mask.getContext('2d');
        painter.scale(mask.width / path.w, mask.height / path.h);
      }
      const { dabs, elapsed } = path;
      const target = fraction * elapsed;
      if (drawn && dabs[drawn - 1].end > target) {
        painter.clearRect(0, 0, path.w, path.h);
        drawn = 0;
      }
      // During forward playback only rasterize newly completed dabs. The
      // fractional leading edge is drawn on the output rather than cached.
      const stamp = (ctx, x, y, r) => {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, tau);
      };
      painter.beginPath();
      while (drawn < dabs.length && dabs[drawn].end <= target) {
        const d = dabs[drawn++];
        stamp(painter, d.x, d.y, d.r);
      }
      painter.fill();
      composite.globalCompositeOperation = 'copy';
      composite.drawImage(mask, 0, 0, width, height);
      composite.globalCompositeOperation = 'source-over';
      if (drawn < dabs.length) {
        const d = dabs[drawn], prev = dabs[drawn - 1];
        const from = prev ? prev.end : 0;
        const t = (target - from) / (d.end - from);
        composite.save();
        composite.scale(width / path.w, height / path.h);
        composite.beginPath();
        if (d.start) {
          stamp(composite, d.x, d.y, d.r * Math.sqrt(t));
        } else {
          stamp(composite, prev.x + (d.x - prev.x) * t, prev.y + (d.y - prev.y) * t,
            prev.r + (d.r - prev.r) * t);
        }
        composite.fill();
        composite.restore();
      }
      composite.globalCompositeOperation = 'source-in';
      composite.drawImage(canvas, 0, 0);
      composite.globalCompositeOperation = 'source-over';
      return result;
    };
  };
})();
