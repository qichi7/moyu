"use strict";
// ============ 寻路引擎：窗口 BFS + 严格超覆盖视线拉直任意角度平滑（v0.19.0 方案 A） ============
// 窗口：以起点为中心 160×160；先由零分配 4 向 BFS 求连通最短拓扑路径，再经无切角超覆盖视线检测
// （Supercover LOS）拉直为任意角度连续折线，并按 ~1 格步距重采样浮点路点（保留木桥/牧门锚点与整数终点）。

const PF_W = 160, PF_H = 160;
const _pfPrev = new Int32Array(PF_W * PF_H);
const _pfStamp = new Int32Array(PF_W * PF_H);
const _pfQueue = new Int32Array(PF_W * PF_H);
const _PF_DX = [1, -1, 0, 0];
const _PF_DY = [0, 0, 1, -1];
const _pfChunks = new Array(49);   // 160×160 窗口至多跨 6×6 个 32×32 chunk，预留 7×7 局部网格直接寻址
let _pfGen = 0;

function _pfTileFast(wx, wy, cxBase, cyBase) {
  const tiles = _pfChunks[((wy >> 5) - cyBase) * 7 + ((wx >> 5) - cxBase)];
  return tiles ? tiles[(wy & 31) * 32 + (wx & 31)] : 0;
}

// 严格无切角超覆盖视线检测：确保线段 (x0+0.5,y0+0.5)→(x1+0.5,y1+0.5) 经过及擦过的全部格皆可通行，
// 且不把木桥/牧门窄通道拉偏到水角或围栏角上，亦不越出已点亮边界旁虚空。
function _pfHasLOS(x0, y0, x1, y1, cxBase, cyBase) {
  const dx = x1 - x0, dy = y1 - y0;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  if (adx + ady <= 1) return true;
  const n = Math.max(adx, ady) * 4;
  let prevGx = x0, prevGy = y0;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const fx = x0 + 0.5 + dx * t;
    const fy = y0 + 0.5 + dy * t;
    const gx = Math.floor(fx), gy = Math.floor(fy);
    const tl = _pfTileFast(gx, gy, cxBase, cyBase);
    if (_WALK_LUT[tl] === 0) return false;
    // 禁止把单格宽木桥或牧门斜拉切角
    if ((tl === T.BRIDGE || tl === T.GATE) && adx > 0 && ady > 0) return false;
    if (gx !== prevGx && gy !== prevGy) {
      // 对角跨格时两侧正交肩格均须可通行（彻底杜绝贴水岸/山崖/围栏斜切穿模）
      if (_WALK_LUT[_pfTileFast(prevGx, gy, cxBase, cyBase)] === 0) return false;
      if (_WALK_LUT[_pfTileFast(gx, prevGy, cxBase, cyBase)] === 0) return false;
    }
    // 距格边过近时同步核验邻格，保证圆滑行走视觉留有安全路肩
    const rx = fx - gx, ry = fy - gy;
    if (rx < 0.18 && _WALK_LUT[_pfTileFast(gx - 1, gy, cxBase, cyBase)] === 0) return false;
    if (rx > 0.82 && _WALK_LUT[_pfTileFast(gx + 1, gy, cxBase, cyBase)] === 0) return false;
    if (ry < 0.18 && _WALK_LUT[_pfTileFast(gx, gy - 1, cxBase, cyBase)] === 0) return false;
    if (ry > 0.82 && _WALK_LUT[_pfTileFast(gx, gy + 1, cxBase, cyBase)] === 0) return false;
    prevGx = gx; prevGy = gy;
  }
  return true;
}

function _smoothAnyAnglePath(sx, sy, raw, cxBase, cyBase) {
  const n = raw.length;
  if (n < 2) return raw;
  // 1. 贪心视线拉直（String-Pulling）：提取无遮挡可见折点序列
  const knotsX = [sx], knotsY = [sy];
  let anchorX = sx, anchorY = sy;
  let idx = 0;
  while (idx < n - 1) {
    const curTl = _pfTileFast(raw[idx].x, raw[idx].y, cxBase, cyBase);
    if (curTl === T.BRIDGE || curTl === T.GATE) {
      knotsX.push(raw[idx].x); knotsY.push(raw[idx].y);
      anchorX = raw[idx].x; anchorY = raw[idx].y;
      idx++;
      continue;
    }
    // 先尝试较远跳距再二分收敛，控制长路径拉直为 O(N)
    let farthest = idx;
    const maxLook = Math.min(n - 1, idx + 36);
    for (let probe = idx + 1; probe <= maxLook; probe++) {
      const p = raw[probe];
      const pTl = _pfTileFast(p.x, p.y, cxBase, cyBase);
      if (!_pfHasLOS(anchorX, anchorY, p.x, p.y, cxBase, cyBase)) break;
      farthest = probe;
      if (pTl === T.BRIDGE || pTl === T.GATE) break;
    }
    const chosen = raw[farthest];
    knotsX.push(chosen.x); knotsY.push(chosen.y);
    anchorX = chosen.x; anchorY = chosen.y;
    idx = farthest === idx ? idx + 1 : farthest;
  }
  if (knotsX[knotsX.length - 1] !== raw[n - 1].x || knotsY[knotsY.length - 1] !== raw[n - 1].y) {
    knotsX.push(raw[n - 1].x); knotsY.push(raw[n - 1].y);
  }

  // 2. 按 ~1.0 单位欧氏步长重采样浮点路点：既让小人沿 360° 任意斜角顺滑行进，
  //    又保持 path.length 与真实路程一致（兼容骑马距离门控与地面圆润足迹点列），终点保持精确整数格
  const out = [];
  for (let k = 0; k < knotsX.length - 1; k++) {
    const ax = knotsX[k], ay = knotsY[k];
    const bx = knotsX[k + 1], by = knotsY[k + 1];
    const dx = bx - ax, dy = by - ay;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.round(dist));
    for (let s = 1; s < steps; s++) {
      const r = s / steps;
      out.push({ x: ax + dx * r, y: ay + dy * r });
    }
    out.push({ x: bx, y: by });
  }
  return out;
}

// 返回 { path, blocked, compBig }
// blocked = 搜到过离起点最近的不可通行格（山/水/树），用于触发改造
// compBig = BFS 已证实起点连通可走块 ≥41 格（调用方无需再跑受困 flood-fill）
function findPath(sx, sy, tx, ty, maxNodes) {
  maxNodes = maxNodes || 20000;
  sx = Math.floor(sx); sy = Math.floor(sy); tx = Math.floor(tx); ty = Math.floor(ty);
  const wx0 = sx - (PF_W >> 1), wy0 = sy - (PF_H >> 1);

  // 目标不可走 → 找它相邻的可走格作为实际目标（内联 4 邻，零对象数组分配，顺序与 neighborsOf 一致）
  if (!walkable(tx, ty)) {
    let foundAlt = false;
    for (let k = 0; k < 4; k++) {
      const ax = tx + _PF_DX[k], ay = ty + _PF_DY[k];
      if (walkable(ax, ay)) { tx = ax; ty = ay; foundAlt = true; break; }
    }
    if (!foundAlt) return { path: null, blocked: null, compBig: false };
  }
  if (sx === tx && sy === ty) return { path: [], blocked: null, compBig: true };

  // 目标/起点出窗 → 不可达
  if (tx < wx0 || tx >= wx0 + PF_W || ty < wy0 || ty >= wy0 + PF_H ||
      sx < wx0 || sx >= wx0 + PF_W || sy < wy0 || sy >= wy0 + PF_H) {
    return { path: null, blocked: null, compBig: false };
  }

  // 预取窗口覆盖的 7×7 chunk 指针表：热循环内直接数组下标取 tile，零函数调用
  const cxBase = wx0 >> 5, cyBase = wy0 >> 5;
  const cxMax = (wx0 + PF_W - 1) >> 5, cyMax = (wy0 + PF_H - 1) >> 5;
  for (let cy = cyBase; cy <= cyMax; cy++) {
    const rowOff = (cy - cyBase) * 7;
    for (let cx = cxBase; cx <= cxMax; cx++) {
      const ch = chunkAtFast(cx, cy);
      _pfChunks[rowOff + (cx - cxBase)] = (ch && ch.gen) ? ch.tiles : null;
    }
  }

  _pfGen++;
  if (_pfGen >= 0x7fffffff) { _pfStamp.fill(0); _pfGen = 1; }
  let qh = 0, qt = 0, nodes = 0;
  const si = (sy - wy0) * PF_W + (sx - wx0);
  _pfQueue[qt++] = si;
  _pfStamp[si] = _pfGen;
  _pfPrev[si] = -1;

  let blocked = null, blockedD = 1e9;
  let found = false;
  const tc = tx - wx0, tr = ty - wy0;

  while (qh < qt && nodes < maxNodes) {
    const cur = _pfQueue[qh++];
    const cr = (cur / PF_W) | 0, cc = cur - cr * PF_W;
    nodes++;

    for (let k = 0; k < 4; k++) {
      const nc = cc + _PF_DX[k], nr = cr + _PF_DY[k];
      if (nc < 0 || nc >= PF_W || nr < 0 || nr >= PF_H) continue;
      const ni = nr * PF_W + nc;
      if (_pfStamp[ni] === _pfGen) continue;
      _pfStamp[ni] = _pfGen;

      const nx = wx0 + nc, ny = wy0 + nr;
      const tiles = _pfChunks[((ny >> 5) - cyBase) * 7 + ((nx >> 5) - cxBase)];
      const tl = tiles ? tiles[(ny & 31) * 32 + (nx & 31)] : 0;
      if (_WALK_LUT[tl] === 0) {
        const d = Math.abs(nx - sx) + Math.abs(ny - sy);
        if (d < blockedD) {
          const meta = TILE_META[tl];
          if (meta.diggable || meta.fillable || meta.bridgeable) { blockedD = d; blocked = { x: nx, y: ny }; }
        }
        continue;
      }
      _pfPrev[ni] = cur;
      if (nc === tc && nr === tr) { found = true; qh = qt; break; }
      _pfQueue[qt++] = ni;
    }
  }
  if (!found) return { path: null, blocked, compBig: qt > 41 };

  const rawPath = [];
  let cur = tr * PF_W + tc;
  while (cur !== -1) {
    const cr = (cur / PF_W) | 0;
    rawPath.push({ x: wx0 + (cur - cr * PF_W), y: wy0 + cr });
    cur = _pfPrev[cur];
  }
  rawPath.pop(); // 起点不要
  rawPath.reverse();
  const path = _smoothAnyAnglePath(sx, sy, rawPath, cxBase, cyBase);
  return { path, blocked, compBig: true };
}

function neighborsOf(x, y) {
  return [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];
}
