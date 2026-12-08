"use strict";
// ============ 渴望路径（Desire Path）自然踩踏弯路网与任意角度跨海拱桥（v1.0.0 方案 C） ============
// 无任何预设道路网格：居民日常往返于居所、田畴、水井、工坊、码头与市集时，足迹在草甸上自然汇聚成曲径，
// 随人流增长依次演化为「草间踏痕 → 蜿蜒砂土径 → 青石路灯长街」；两岛海峡间自动架设任意角度微弧跨海木石拱桥。

const _roadNodeHash = new SpatialHash(4);
const _roadEdgeMap = new Map(); // "minId,maxId" -> edge

function resetRoadIndex() {
  _roadNodeHash.clear();
  _roadEdgeMap.clear();
  for (let i = 0; i < world.roadNodes.length; i++) _roadNodeHash.insert(world.roadNodes[i]);
  for (let i = 0; i < world.roadEdges.length; i++) {
    const e = world.roadEdges[i];
    const k = e.a < e.b ? (e.a + "," + e.b) : (e.b + "," + e.a);
    _roadEdgeMap.set(k, e);
  }
}

function roadTierOf(traffic) {
  if (traffic >= 26) return 3; // 青石曲街（配夜灯）
  if (traffic >= 9) return 2;  // 蜿蜒砂土径
  if (traffic >= 2.2) return 1;// 草间踏痕
  return 0;
}

function getOrCreateRoadNode(x, y) {
  const near = _roadNodeHash.nearest(x, y, 2.15);
  if (near) return near;
  const nd = { id: world.nextId++, x, y, neighbors: [] };
  world.roadNodes.push(nd);
  _roadNodeHash.insert(nd);
  return nd;
}

function reinforceRoadSegment(nA, nB, weight) {
  if (!nA || !nB || nA.id === nB.id) return null;
  const dist = Math.hypot(nB.x - nA.x, nB.y - nA.y);
  if (dist > 6.2 || dist < 0.6) return null;
  const mx = (nA.x + nB.x) * 0.5, my = (nA.y + nB.y) * 0.5;
  if (!isWalkablePoint(mx, my)) return null;

  const k = nA.id < nB.id ? (nA.id + "," + nB.id) : (nB.id + "," + nA.id);
  let edge = _roadEdgeMap.get(k);
  const prevTier = edge ? roadTierOf(edge.traffic) : 0;
  if (!edge) {
    if (world.roadEdges.length >= 900) return null;
    edge = {
      id: world.nextId++,
      a: nA.id,
      b: nB.id,
      nA, nB,
      traffic: weight || 1,
      lamp: ((nA.id + nB.id) % 3) === 0,
    };
    world.roadEdges.push(edge);
    _roadEdgeMap.set(k, edge);
    if (!nA.neighbors) nA.neighbors = [];
    if (!nB.neighbors) nB.neighbors = [];
    nA.neighbors.push(nB);
    nB.neighbors.push(nA);
  } else {
    edge.traffic = Math.min(120, edge.traffic + (weight || 1));
  }

  const newTier = roadTierOf(edge.traffic);
  if (prevTier < 3 && newTier === 3) {
    logThrottled("往来行人络绎不绝，一条蜿蜒乡间土径被铺筑升级为青石路灯长街。", 50, "city");
  }

  // 有机曲线松弛：中度流量节点轻微向相邻连接中点舒展，消除生硬折角，演化为柔美自然弧线
  if (nA.neighbors && nA.neighbors.length === 2 && edge.traffic < 45) {
    const p1 = nA.neighbors[0], p2 = nA.neighbors[1];
    const tx = (p1.x + p2.x) * 0.5, ty = (p1.y + p2.y) * 0.5;
    const nx = nA.x + (tx - nA.x) * 0.05, ny = nA.y + (ty - nA.y) * 0.05;
    if (isWalkablePoint(nx, ny) && !world.bldgHash.hasOverlap(nx, ny, 0.45, 0.2)) {
      _roadNodeHash.move(nA, nx, ny);
    }
  }
  return edge;
}

// 居民行走时采样足迹，自然踩出渴望路径
function recordAgentFootstep(agent) {
  if (bridgeDeckAt(agent.x, agent.y)) return;
  const e = rawElevationAt(agent.x, agent.y);
  if (e < ELEV.WATER_MAX + 0.01 || e > ELEV.MEADOW_MAX) return;

  if (agent._footX !== undefined && Math.hypot(agent.x - agent._footX, agent.y - agent._footY) < 2.05) {
    return;
  }
  agent._footX = agent.x;
  agent._footY = agent.y;
  const curNode = getOrCreateRoadNode(agent.x, agent.y);
  if (agent._lastRoadNode && agent._lastRoadNode !== curNode) {
    reinforceRoadSegment(agent._lastRoadNode, curNode, agent.carry ? 1.35 : 0.95);
  }
  agent._lastRoadNode = curNode;
}

// 查询某坐标脚下道路等级提速倍率（青石街 ×1.22 / 砂土径 ×1.13 / 踏痕 ×1.06 / 跨海拱桥 ×1.18）
function roadSpeedMulAt(x, y) {
  if (bridgeDeckAt(x, y)) return 1.18;
  const near = _roadNodeHash.nearest(x, y, 2.2);
  if (!near || !near.neighbors || !near.neighbors.length) return 1.0;
  let bestTier = 0;
  for (let i = 0; i < near.neighbors.length; i++) {
    const nb = near.neighbors[i];
    const k = near.id < nb.id ? (near.id + "," + nb.id) : (nb.id + "," + near.id);
    const ed = _roadEdgeMap.get(k);
    if (!ed) continue;
    const tier = roadTierOf(ed.traffic);
    if (tier > bestTier && distToSegment(x, y, near.x, near.y, nb.x, nb.y) <= 0.95) {
      bestTier = tier;
    }
  }
  return bestTier === 3 ? 1.22 : bestTier === 2 ? 1.13 : bestTier === 1 ? 1.06 : 1.0;
}

function roadDecayTick(dt) {
  for (let i = world.roadEdges.length - 1; i >= 0; i--) {
    const ed = world.roadEdges[i];
    // 已成型的青石街永久保留；无人问津的荒野偶发踏痕缓慢回归芳草
    if (ed.traffic < 24) {
      ed.traffic -= dt * 0.008;
      if (ed.traffic <= 0.25) {
        const k = ed.a < ed.b ? (ed.a + "," + ed.b) : (ed.b + "," + ed.a);
        _roadEdgeMap.delete(k);
        world.roadEdges.splice(i, 1);
      }
    }
  }
}

// 在新建筑落成时牵引一条柔和初生小径连向聚落中心，方便居民往返继续踩实
function seedInitialTrail(x1, y1, x2, y2, initTraffic) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  if (dist < 1.8 || dist > 22) return;
  const steps = Math.max(1, Math.round(dist / 2.2));
  let prev = getOrCreateRoadNode(x1, y1);
  const perpX = -(y2 - y1) / dist, perpY = (x2 - x1) / dist;
  const bow = (hash2((x1 * 17) | 0, (y2 * 31) | 0) - 0.5) * Math.min(1.6, dist * 0.14);
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const arc = Math.sin(t * Math.PI) * bow;
    const px = x1 + (x2 - x1) * t + perpX * arc;
    const py = y1 + (y2 - y1) * t + perpY * arc;
    if (!isWalkablePoint(px, py)) break;
    const cur = getOrCreateRoadNode(px, py);
    reinforceRoadSegment(prev, cur, initTraffic || 3.2);
    prev = cur;
  }
}

// ---- 任意 360° 角度跨海微弧木石拱桥选线 ----
function findBestCrossSeaBridgeCandidate() {
  if (world.islands.length < 2) return null;
  for (let i = 0; i < world.islands.length; i++) {
    const a = world.islands[i];
    if (!a.settled) continue;
    for (let j = 0; j < world.islands.length; j++) {
      if (i === j) continue;
      const b = world.islands[j];
      if (!b.discovered) continue;
      const centerD = Math.hypot(b.x - a.x, b.y - a.y);
      if (centerD > a.r + b.r + 28) continue;
      const already = world.bridges.some(br =>
        (Math.hypot(br.x1 - a.x, br.y1 - a.y) < a.r + 4 && Math.hypot(br.x2 - b.x, br.y2 - b.y) < b.r + 4) ||
        (Math.hypot(br.x2 - a.x, br.y2 - a.y) < a.r + 4 && Math.hypot(br.x1 - b.x, br.y1 - b.y) < b.r + 4)
      );
      if (already) continue;

      // 沿两岛圆心连线及两侧 ±18° 扇区搜索最短连续海岸锚点对
      const baseAng = Math.atan2(b.y - a.y, b.x - a.x);
      let best = null, bestSpan = Infinity;
      for (let da = -2; da <= 2; da++) {
        const ang = baseAng + da * 0.11;
        const ux = Math.cos(ang), uy = Math.sin(ang);
        let shoreA = null, shoreB = null;
        for (let d = 2; d <= a.r + 8; d += 0.6) {
          const px = a.x + ux * d, py = a.y + uy * d;
          if (rawElevationAt(px, py) >= ELEV.WATER_MAX + 0.008) shoreA = { x: px, y: py };
        }
        for (let d = 2; d <= b.r + 8; d += 0.6) {
          const px = b.x - ux * d, py = b.y - uy * d;
          if (rawElevationAt(px, py) >= ELEV.WATER_MAX + 0.008) shoreB = { x: px, y: py };
        }
        if (!shoreA || !shoreB) continue;
        const span = Math.hypot(shoreB.x - shoreA.x, shoreB.y - shoreA.y);
        if (span >= 3.5 && span <= 26 && span < bestSpan) {
          bestSpan = span;
          best = { x1: shoreA.x, y1: shoreA.y, x2: shoreB.x, y2: shoreB.y, span, islA: a, islB: b };
        }
      }
      if (best) return best;
    }
  }
  return null;
}
