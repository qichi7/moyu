"use strict";
// ============ 连续空间 360° 视线寻路与岛际连通判定导航引擎（v1.0.0 方案 C · 零全局网格） ============
// 1. 岛屿连通域 O(1) 剪枝：若起终点分属不同岛屿，未通桥时零搜索瞬时拒止，已通桥时直接经自由跨海拱桥门户接驳；
// 2. 同岛优先零搜索 360° 连续射线直达（canWalkSegment）；
// 3. 遇海湾、湖泊或山脊阻隔时，展开轻量 12 向连续极坐标绕障 + 连续视线拉直，输出贴合等高线的切线航点。

const _NAV_ANGS = 12;
const _NAV_COS = new Float64Array(_NAV_ANGS);
const _NAV_SIN = new Float64Array(_NAV_ANGS);
for (let i = 0; i < _NAV_ANGS; i++) {
  const a = (i / _NAV_ANGS) * Math.PI * 2;
  _NAV_COS[i] = Math.cos(a);
  _NAV_SIN[i] = Math.sin(a);
}

function islandOfPoint(x, y) {
  let best = null, bestScore = Infinity;
  for (let i = 0; i < world.islands.length; i++) {
    const isl = world.islands[i];
    const d = Math.hypot(x - isl.x, y - isl.y);
    if (d <= isl.r + 7.5) {
      const ratio = d / Math.max(1, isl.r);
      if (ratio < bestScore) { bestScore = ratio; best = isl; }
    }
  }
  return best;
}

function areIslandsBridged(idA, idB) {
  if (idA === idB) return true;
  for (let i = 0; i < world.bridges.length; i++) {
    const br = world.bridges[i];
    if (!br.done) continue;
    const i1 = islandOfPoint(br.x1, br.y1), i2 = islandOfPoint(br.x2, br.y2);
    if (!i1 || !i2) continue;
    if ((i1.id === idA && i2.id === idB) || (i1.id === idB && i2.id === idA)) return true;
  }
  return false;
}

function arePointsLandConnected(x0, y0, x1, y1) {
  const iA = islandOfPoint(x0, y0);
  const iB = islandOfPoint(x1, y1);
  if (!iA || !iB) return Math.hypot(x1 - x0, y1 - y0) < 18;
  return areIslandsBridged(iA.id, iB.id);
}

function canWalkSegment(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.25) return isWalkablePoint(x1, y1);
  const steps = Math.max(2, Math.ceil(dist / 0.52));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkablePoint(x0 + dx * t, y0 + dy * t)) return false;
  }
  return true;
}

function snapToWalkable(tx, ty, fromX, fromY) {
  if (isWalkablePoint(tx, ty)) return { x: tx, y: ty };
  const baseAng = (fromX !== undefined) ? Math.atan2(fromY - ty, fromX - tx) : 0;
  for (let r = 0.6; r <= 3.0; r += 0.6) {
    for (let k = 0; k < 12; k++) {
      const a = baseAng + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
      const px = tx + Math.cos(a) * r, py = ty + Math.sin(a) * r;
      if (isWalkablePoint(px, py)) return { x: px, y: py };
    }
  }
  return null;
}

function _localContinuousSearch(sx, sy, tx, ty, maxIter) {
  const step = 1.85;
  const qKey = (x, y) => Math.round((x - sx) / 0.92) + "," + Math.round((y - sy) / 0.92);
  const visited = new Map();
  const open = [{ x: sx, y: sy, g: 0, f: Math.hypot(tx - sx, ty - sy), parent: null }];
  visited.set(qKey(sx, sy), 0);

  const limit = maxIter || 160;
  let iter = 0;

  while (open.length > 0 && iter++ < limit) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();

    const dGoal = Math.hypot(tx - cur.x, ty - cur.y);
    if (dGoal <= step * 1.35 && canWalkSegment(cur.x, cur.y, tx, ty)) {
      const raw = [{ x: tx, y: ty }];
      let p = cur;
      while (p && p.parent) { raw.push({ x: p.x, y: p.y }); p = p.parent; }
      raw.reverse();
      return _pullContinuousWaypoints(sx, sy, raw);
    }

    for (let d = 0; d < _NAV_ANGS; d++) {
      const nx = cur.x + _NAV_COS[d] * step;
      const ny = cur.y + _NAV_SIN[d] * step;
      if (!isWalkablePoint(nx, ny)) continue;
      if (!isWalkablePoint((cur.x + nx) * 0.5, (cur.y + ny) * 0.5)) continue;
      const k = qKey(nx, ny);
      const ng = cur.g + step;
      const prevG = visited.get(k);
      if (prevG !== undefined && prevG <= ng) continue;
      visited.set(k, ng);
      open.push({ x: nx, y: ny, g: ng, f: ng + Math.hypot(tx - nx, ty - ny) * 1.15, parent: cur });
    }
  }
  return null;
}

function _pullContinuousWaypoints(sx, sy, pts) {
  if (pts.length <= 1) return pts;
  const out = [];
  let ax = sx, ay = sy;
  let i = 0;
  while (i < pts.length) {
    let farthest = i;
    for (let j = pts.length - 1; j > i; j--) {
      if (canWalkSegment(ax, ay, pts[j].x, pts[j].y)) { farthest = j; break; }
    }
    out.push(pts[farthest]);
    ax = pts[farthest].x;
    ay = pts[farthest].y;
    i = farthest + 1;
  }
  return out;
}

function planContinuousRoute(sx, sy, tx, ty, allowBridgePortal) {
  const goal = snapToWalkable(tx, ty, sx, sy);
  if (!goal) return null;
  if (Math.hypot(goal.x - sx, goal.y - sy) < 0.25) return [goal];

  const iStart = islandOfPoint(sx, sy);
  const iGoal = islandOfPoint(goal.x, goal.y);

  // 跨岛 O(1) 剪枝：不同岛屿若无竣工跨海桥直接返回 null，若已通桥则直接走桥门户
  if (iStart && iGoal && iStart.id !== iGoal.id) {
    if (allowBridgePortal === false) return null;
    for (let i = 0; i < world.bridges.length; i++) {
      const br = world.bridges[i];
      if (!br.done) continue;
      const b1 = islandOfPoint(br.x1, br.y1), b2 = islandOfPoint(br.x2, br.y2);
      if (!b1 || !b2) continue;
      let nearEnd = null, farEnd = null;
      if (b1.id === iStart.id && b2.id === iGoal.id) {
        nearEnd = { x: br.x1, y: br.y1 }; farEnd = { x: br.x2, y: br.y2 };
      } else if (b2.id === iStart.id && b1.id === iGoal.id) {
        nearEnd = { x: br.x2, y: br.y2 }; farEnd = { x: br.x1, y: br.y1 };
      }
      if (!nearEnd) continue;
      const leg1 = planContinuousRoute(sx, sy, nearEnd.x, nearEnd.y, false);
      if (!leg1) continue;
      const leg2 = planContinuousRoute(farEnd.x, farEnd.y, goal.x, goal.y, false);
      if (!leg2) continue;
      return leg1.concat([farEnd], leg2);
    }
    return null;
  }

  // 1. 同岛无遮挡 360° 连续直线秒达
  if (canWalkSegment(sx, sy, goal.x, goal.y)) {
    return [goal];
  }

  // 2. 同岛海湾/池塘/山脊 12 向连续切线绕障
  return _localContinuousSearch(sx, sy, goal.x, goal.y, 160);
}
