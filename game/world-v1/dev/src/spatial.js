"use strict";
// ============ 连续二维空间哈希与几何原语（SpatialHash + 多边形/样条纯函数） ============
// 支撑完全无网格连续空间中的 O(1) 邻域检索、圆碰撞间距判定、多边形点包含与 Catmull-Rom 平滑曲线采样。

class SpatialHash {
  constructor(cellSize) {
    this.cs = cellSize || 6;
    this.inv = 1 / this.cs;
    this.buckets = new Map();
  }

  clear() {
    this.buckets.clear();
  }

  _key(cx, cy) {
    // 打包两个有符号 16 位桶坐标为 32 位整数键，零字符串拼接分配
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  insert(obj) {
    const cx = Math.floor(obj.x * this.inv);
    const cy = Math.floor(obj.y * this.inv);
    const k = this._key(cx, cy);
    obj._shKey = k;
    let b = this.buckets.get(k);
    if (!b) { b = []; this.buckets.set(k, b); }
    b.push(obj);
  }

  remove(obj) {
    const k = obj._shKey;
    if (k === undefined) return;
    const b = this.buckets.get(k);
    if (b) {
      const idx = b.indexOf(obj);
      if (idx >= 0) {
        b[idx] = b[b.length - 1];
        b.pop();
      }
    }
    obj._shKey = undefined;
  }

  move(obj, nx, ny) {
    obj.x = nx; obj.y = ny;
    const ncx = Math.floor(nx * this.inv);
    const ncy = Math.floor(ny * this.inv);
    const nk = this._key(ncx, ncy);
    if (nk === obj._shKey) return;
    this.remove(obj);
    obj._shKey = nk;
    let b = this.buckets.get(nk);
    if (!b) { b = []; this.buckets.set(nk, b); }
    b.push(obj);
  }

  queryRadius(x, y, r, filterFn, out) {
    const res = out || [];
    const r2 = r * r;
    const cx0 = Math.floor((x - r) * this.inv), cx1 = Math.floor((x + r) * this.inv);
    const cy0 = Math.floor((y - r) * this.inv), cy1 = Math.floor((y + r) * this.inv);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const b = this.buckets.get(this._key(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.length; i++) {
          const o = b[i];
          const dx = o.x - x, dy = o.y - y;
          if (dx * dx + dy * dy <= r2 && (!filterFn || filterFn(o))) res.push(o);
        }
      }
    }
    return res;
  }

  nearest(x, y, maxR, filterFn) {
    let best = null, bestD2 = maxR * maxR;
    const cx0 = Math.floor((x - maxR) * this.inv), cx1 = Math.floor((x + maxR) * this.inv);
    const cy0 = Math.floor((y - maxR) * this.inv), cy1 = Math.floor((y + maxR) * this.inv);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const b = this.buckets.get(this._key(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.length; i++) {
          const o = b[i];
          if (filterFn && !filterFn(o)) continue;
          const dx = o.x - x, dy = o.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) { bestD2 = d2; best = o; }
        }
      }
    }
    return best;
  }

  hasOverlap(x, y, r, pad, ignoreObj) {
    const scanR = r + (pad || 0) + 2.4;
    const cx0 = Math.floor((x - scanR) * this.inv), cx1 = Math.floor((x + scanR) * this.inv);
    const cy0 = Math.floor((y - scanR) * this.inv), cy1 = Math.floor((y + scanR) * this.inv);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const b = this.buckets.get(this._key(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.length; i++) {
          const o = b[i];
          if (o === ignoreObj || o.dead || o.depleted) continue;
          const minD = r + (o.r || 0.5) + (pad || 0);
          const dx = o.x - x, dy = o.y - y;
          if (dx * dx + dy * dy < minD * minD) return true;
        }
      }
    }
    return false;
  }
}

function distToSegmentSq(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy;
  if (l2 < 1e-8) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  let t = ((px - ax) * vx + (py - ay) * vy) / l2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const dx = px - (ax + vx * t), dy = py - (ay + vy * t);
  return dx * dx + dy * dy;
}

function distToSegment(px, py, ax, ay, bx, by) {
  return Math.sqrt(distToSegmentSq(px, py, ax, ay, bx, by));
}

function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const hit = ((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function polygonCentroid(poly) {
  let sx = 0, sy = 0;
  for (let i = 0; i < poly.length; i++) { sx += poly[i].x; sy += poly[i].y; }
  const n = Math.max(1, poly.length);
  return { x: sx / n, y: sy / n };
}

function polygonArea(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    a += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y);
  }
  return Math.abs(a * 0.5);
}

// Catmull-Rom 平滑样条插值点列（将折线顶点加密为圆润自然曲线，用于连续河道与渴望路径道路绘制）
function catmullRomSpline(pts, subdiv) {
  if (!pts || pts.length < 2) return pts || [];
  if (pts.length === 2) return pts.slice();
  const sub = subdiv || 4;
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < sub; s++) {
      const t = s / sub, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      const w = (p1.w !== undefined && p2.w !== undefined) ? (p1.w + (p2.w - p1.w) * t) : (p1.w || 1);
      out.push({ x, y, w });
    }
  }
  const last = pts[pts.length - 1];
  out.push({ x: last.x, y: last.y, w: last.w || 1 });
  return out;
}
