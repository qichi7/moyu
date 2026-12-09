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
    const maxSpan = isl.r * (1 + (isl.a2 || 0.12) + (isl.a3 || 0.09) + (isl.a5 || 0.05)) + 9.5;
    if (d <= maxSpan) {
      const ratio = d / Math.max(1, maxSpan);
      if (ratio < bestScore) { bestScore = ratio; best = isl; }
    }
  }
  return best;
}

function _bridgeEndpointsIslands(br) {
  const id1 = br.islAId || (islandOfPoint(br.x1, br.y1) && islandOfPoint(br.x1, br.y1).id) || 0;
  const id2 = br.islBId || (islandOfPoint(br.x2, br.y2) && islandOfPoint(br.x2, br.y2).id) || 0;
  return (id1 && id2 && id1 !== id2) ? { id1, id2 } : null;
}

// BFS 搜索多跳跨海拱桥连通链（支持 A↔B↔C 多岛联桥贯通）
function _findBridgeChain(idA, idB) {
  if (idA === idB) return [];
  const adj = new Map();
  for (let i = 0; i < world.bridges.length; i++) {
    const br = world.bridges[i];
    if (!br.done) continue;
    const ep = _bridgeEndpointsIslands(br);
    if (!ep) continue;
    if (!adj.has(ep.id1)) adj.set(ep.id1, []);
    if (!adj.has(ep.id2)) adj.set(ep.id2, []);
    adj.get(ep.id1).push({ to: ep.id2, nearX: br.x1, nearY: br.y1, farX: br.x2, farY: br.y2 });
    adj.get(ep.id2).push({ to: ep.id1, nearX: br.x2, nearY: br.y2, farX: br.x1, farY: br.y1 });
  }
  if (!adj.has(idA) || !adj.has(idB)) return null;
  const prev = new Map([[idA, null]]);
  const q = [idA];
  for (let qi = 0; qi < q.length; qi++) {
    const cur = q[qi];
    const edges = adj.get(cur) || [];
    for (let i = 0; i < edges.length; i++) {
      const ed = edges[i];
      if (prev.has(ed.to)) continue;
      prev.set(ed.to, { from: cur, hop: ed });
      if (ed.to === idB) {
        const chain = [];
        let k = idB;
        while (k !== idA) {
          const p = prev.get(k);
          chain.push(p.hop);
          k = p.from;
        }
        chain.reverse();
        return chain;
      }
      q.push(ed.to);
    }
  }
  return null;
}

function areIslandsBridged(idA, idB) {
  if (idA === idB) return true;
  return _findBridgeChain(idA, idB) !== null;
}

function arePointsLandConnected(x0, y0, x1, y1) {
  const iA = islandOfPoint(x0, y0);
  const iB = islandOfPoint(x1, y1);
  if (!iA || !iB) return Math.hypot(x1 - x0, y1 - y0) < 16 && canWalkSegment(x0, y0, x1, y1);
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

  // 跨岛多跳连通剪枝：不同岛屿若未通桥直接返回 null，若已通单桥或多桥链则依次经各跨海拱桥门户接驳
  if (iStart && iGoal && iStart.id !== iGoal.id) {
    if (allowBridgePortal === false) return null;
    const chain = _findBridgeChain(iStart.id, iGoal.id);
    if (!chain || !chain.length) return null;
    const fullRoute = [];
    let cx = sx, cy = sy;
    for (let i = 0; i < chain.length; i++) {
      const hop = chain[i];
      const leg = planContinuousRoute(cx, cy, hop.nearX, hop.nearY, false);
      if (!leg) return null;
      for (let j = 0; j < leg.length; j++) fullRoute.push(leg[j]);
      const farWalk = snapToWalkable(hop.farX, hop.farY, hop.nearX, hop.nearY) || { x: hop.farX, y: hop.farY };
      fullRoute.push(farWalk);
      cx = farWalk.x; cy = farWalk.y;
    }
    const lastLeg = planContinuousRoute(cx, cy, goal.x, goal.y, false);
    if (!lastLeg) return null;
    for (let j = 0; j < lastLeg.length; j++) fullRoute.push(lastLeg[j]);
    return fullRoute;
  }

  // 1. 同岛无遮挡 360° 连续直线秒达
  if (canWalkSegment(sx, sy, goal.x, goal.y)) {
    return [goal];
  }

  // 2. 同岛海湾/池塘/中心雪峰 12 向连续切线绕障（充裕步数支持环岛半周绕越雪岭）
  return _localContinuousSearch(sx, sy, goal.x, goal.y, 180);
}
