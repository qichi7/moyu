"use strict";
// ============ BFS 寻路（窗口制，支持无限地图/负坐标） ============
// 窗口：以起点为中心 160×160；目标出窗视为不可达（走廊工程会逐步推进，无需跨窗寻路）

const PF_W = 160, PF_H = 160;
const _pfPrev = new Int32Array(PF_W * PF_H);
const _pfStamp = new Int32Array(PF_W * PF_H);
const _pfQueue = new Int32Array(PF_W * PF_H);
const _PF_DX = [1, -1, 0, 0];
const _PF_DY = [0, 0, 1, -1];
const _pfChunks = new Array(49);   // 160×160 窗口至多跨 6×6 个 32×32 chunk，预留 7×7 局部网格直接寻址
let _pfGen = 0;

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
    const cx = wx0 + cc, cy = wy0 + cr;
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

  const path = [];
  let cur = tr * PF_W + tc;
  while (cur !== -1) {
    const cr = (cur / PF_W) | 0;
    path.push({ x: wx0 + (cur - cr * PF_W), y: wy0 + cr });
    cur = _pfPrev[cur];
  }
  path.pop(); // 起点不要
  path.reverse();
  return { path, blocked, compBig: true };
}

function neighborsOf(x, y) {
  return [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];
}
