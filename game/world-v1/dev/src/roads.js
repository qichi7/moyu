"use strict";
// ============ 层次化村落主干道 + 门前支径路网与跨海拱桥（v1.0.1 去杂乱蛛网 · 地形/田畴/建筑双向避让） ============
// 设计准则：
// 1. 树状主干层次（Steiner/MST 就近接驳）：新建筑与田牧不再全部拉放射线回粮仓，而是从「门前踏石 / 田头路口 / 牧门」
//    就近接入最近既有道路节点，自然汇聚为 1~2 条清晰主街 + 短促整洁门前支径；
// 2. 严格地形与实体边界互尊：道路绝不横穿多边形农田内部、牧场内部、池塘、沙滩或建筑核心；跨越山涧细溪时自动生成木栈小桥；
// 3. 抑制低频散步杂乱蛛网：增大节点归并半径（2.45m）、同向 44° 锐角分叉合并、Gabriel 三角斜弦剪枝，荒野偶发踏痕自动退回芳草。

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
  if (traffic >= 38) return 3; // 青石曲街（配街灯）
  if (traffic >= 13) return 2; // 蜿蜒砂土村径
  if (traffic >= 5.2) return 1;// 草间浅踏痕
  return 0;
}

function _isPointBlockedForRoad(x, y, allowEndpointBldg) {
  const e = rawElevationAt(x, y);
  if (e < ELEV.WATER_MAX + 0.014 || e > ELEV.MEADOW_MAX + 0.012) return true;
  if (pondAt(x, y)) return true;
  const ri = riverInfoAt(x, y);
  if (ri && ri.width > 0.54) return true;
  if (typeof farmAtPoint === "function" && farmAtPoint(x, y)) return true;
  if (typeof pastureAtPoint === "function" && pastureAtPoint(x, y)) return true;
  if (!allowEndpointBldg && world.bldgHash.hasOverlap(x, y, 0.34, 0.08)) return true;
  return false;
}

function _inspectRoadCorridor(ax, ay, bx, by) {
  let ford = null;
  for (let s = 1; s <= 3; s++) {
    const t = s * 0.25;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    const e = rawElevationAt(px, py);
    if (e < ELEV.WATER_MAX + 0.012 || e > ELEV.MEADOW_MAX + 0.015) return { ok: false };
    if (pondAt(px, py)) return { ok: false };
    if (typeof farmAtPoint === "function" && farmAtPoint(px, py)) return { ok: false };
    if (typeof pastureAtPoint === "function" && pastureAtPoint(px, py)) return { ok: false };
    // 中段严禁穿过建筑本体中心
    if (world.bldgHash.hasOverlap(px, py, 0.28, -0.05)) return { ok: false };
    const ri = riverInfoAt(px, py);
    if (ri) {
      if (ri.width > 0.54) return { ok: false };
      if (!ford || ri.width > ford.w) {
        ford = { x: px, y: py, ang: Math.atan2(by - ay, bx - ax), w: ri.width };
      }
    }
  }
  return { ok: true, ford };
}

function getOrCreateRoadNode(x, y, snapRadius) {
  const snapR = snapRadius || 2.40;
  const near = _roadNodeHash.nearest(x, y, snapR);
  if (near) return near;
  if (_isPointBlockedForRoad(x, y, true)) return null;
  const nd = { id: world.nextId++, x, y, neighbors: [] };
  world.roadNodes.push(nd);
  _roadNodeHash.insert(nd);
  return nd;
}

// 查询某坐标到最近可见道路线段的欧氏距离（供新建房屋、多边形农田与牧场自动退让路侧留白）
function distToNearestRoad(x, y, searchR) {
  if (!world.roadEdges.length) return Infinity;
  const r = (searchR || 1.5) + 3.2;
  const nodes = _roadNodeHash.queryRadius(x, y, r);
  if (!nodes.length) return Infinity;
  let best2 = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const nA = nodes[i];
    const nbs = nA.neighbors;
    if (!nbs) continue;
    for (let j = 0; j < nbs.length; j++) {
      const nB = nbs[j];
      if (nB.id < nA.id) continue;
      const d2 = distToSegmentSq(x, y, nA.x, nA.y, nB.x, nB.y);
      if (d2 >= best2) continue;
      const ed = _roadEdgeMap.get(nA.id + "," + nB.id);
      if (ed && ed.traffic >= 4.5) best2 = d2;
    }
  }
  return best2 === Infinity ? Infinity : Math.sqrt(best2);
}

function _findAcuteNeighborEdge(anchor, target, cosThresh) {
  const nbs = anchor.neighbors;
  if (!nbs || !nbs.length) return null;
  const vx = target.x - anchor.x, vy = target.y - anchor.y;
  const vn = Math.hypot(vx, vy) || 1;
  for (let i = 0; i < nbs.length; i++) {
    const nb = nbs[i];
    if (nb.id === target.id) continue;
    const ux = nb.x - anchor.x, uy = nb.y - anchor.y;
    const un = Math.hypot(ux, uy) || 1;
    const cos = (vx * ux + vy * uy) / (vn * un);
    if (cos >= cosThresh && un <= vn * 1.45) {
      const k = anchor.id < nb.id ? (anchor.id + "," + nb.id) : (nb.id + "," + anchor.id);
      const ed = _roadEdgeMap.get(k);
      if (ed) return ed;
    }
  }
  return null;
}

function reinforceRoadSegment(nA, nB, weight, isPlannedBranch) {
  if (!nA || !nB || nA.id === nB.id) return null;
  const dist = Math.hypot(nB.x - nA.x, nB.y - nA.y);
  if (dist > 4.4 || dist < 0.75) return null;

  const k = nA.id < nB.id ? (nA.id + "," + nB.id) : (nB.id + "," + nA.id);
  let edge = _roadEdgeMap.get(k);
  const prevTier = edge ? roadTierOf(edge.traffic) : 0;

  if (!edge) {
    if (world.roadEdges.length >= 115) return null;
    // 限制单节点分叉度数（普通路口最多 3 岔，核心广场最多 4 岔），彻底杜绝海星状乱岔口
    const maxDegA = nA.hub ? 4 : 3;
    const maxDegB = nB.hub ? 4 : 3;
    if ((nA.neighbors && nA.neighbors.length >= maxDegA) ||
        (nB.neighbors && nB.neighbors.length >= maxDegB)) {
      const alt = _findAcuteNeighborEdge(nA, nB, 0.55) || _findAcuteNeighborEdge(nB, nA, 0.55);
      if (alt) { alt.traffic = Math.min(120, alt.traffic + (weight || 1) * 0.6); return alt; }
      if (!isPlannedBranch) return null;
    }

    // 1) 锐角近平行双轨合并（夹角 < 44° 时直接汇入既有道路，不拉平行副线）
    const cosLim = isPlannedBranch ? 0.92 : 0.72;
    const acute = _findAcuteNeighborEdge(nA, nB, cosLim) || _findAcuteNeighborEdge(nB, nA, cosLim);
    if (acute) {
      acute.traffic = Math.min(120, acute.traffic + (weight || 1) * 0.75);
      return acute;
    }

    // 2) Gabriel 图三角斜弦剪枝：若已通过公共邻居 nC 连通则强化两段主街，禁止拉对角捷径弦
    if (nA.neighbors && nB.neighbors) {
      for (let i = 0; i < nA.neighbors.length; i++) {
        const nC = nA.neighbors[i];
        if (nB.neighbors.includes(nC)) {
          const dAC = Math.hypot(nC.x - nA.x, nC.y - nA.y);
          const dBC = Math.hypot(nC.x - nB.x, nC.y - nB.y);
          if (dAC + dBC <= dist * 1.65) {
            const k1 = nA.id < nC.id ? (nA.id + "," + nC.id) : (nC.id + "," + nA.id);
            const k2 = nB.id < nC.id ? (nB.id + "," + nC.id) : (nC.id + "," + nB.id);
            const e1 = _roadEdgeMap.get(k1), e2 = _roadEdgeMap.get(k2);
            if (e1) e1.traffic = Math.min(120, e1.traffic + (weight || 1) * 0.5);
            if (e2) e2.traffic = Math.min(120, e2.traffic + (weight || 1) * 0.5);
            return e1 || e2;
          }
        }
      }
    }

    // 3) 检查走廊地形、农田、牧场、建筑与溪流交互
    const check = _inspectRoadCorridor(nA.x, nA.y, nB.x, nB.y);
    if (!check.ok) return null;

    edge = {
      id: world.nextId++,
      a: nA.id,
      b: nB.id,
      nA, nB,
      traffic: weight || 1,
      lamp: ((nA.id + nB.id) % 3) === 0,
      ford: check.ford || null,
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
    logThrottled("往来行人络绎不绝，村落主干土径被铺筑升级为青石路灯长街。", 55, "city");
  }

  // 有机曲线轻柔顺滑（确保顺滑后节点及相邻两段路廊均绝不侵入农田、牧场或建筑内部）
  if (nA.neighbors && nA.neighbors.length === 2 && !nA.pinned && edge.traffic < 48) {
    const p1 = nA.neighbors[0], p2 = nA.neighbors[1];
    const tx = (p1.x + p2.x) * 0.5, ty = (p1.y + p2.y) * 0.5;
    const nx = nA.x + (tx - nA.x) * 0.04, ny = nA.y + (ty - nA.y) * 0.04;
    if (!_isPointBlockedForRoad(nx, ny, false) &&
        _inspectRoadCorridor(p1.x, p1.y, nx, ny).ok &&
        _inspectRoadCorridor(nx, ny, p2.x, p2.y).ok) {
      _roadNodeHash.move(nA, nx, ny);
    }
  }
  return edge;
}

// 居民负重搬运或执行任务通勤时，优先强化脚下既有村道；严禁在农田内、沙滩、林间闲逛踩出乱路
function recordAgentFootstep(agent) {
  if (!agent.carry && !agent.task) return;
  if (agent._footX !== undefined && Math.hypot(agent.x - agent._footX, agent.y - agent._footY) < 2.35) {
    return;
  }
  agent._footX = agent.x;
  agent._footY = agent.y;
  if (bridgeDeckAt(agent.x, agent.y)) return;
  const e = rawElevationAt(agent.x, agent.y);
  if (e < ELEV.SAND_MAX + 0.006 || e > ELEV.MEADOW_MAX) return;
  if (_isPointBlockedForRoad(agent.x, agent.y, false)) return;

  // 若附近已有成型道路节点，优先吸附强化既有村落干道；仅在聚落核心生活圈内允许自然萌发新支径
  let curNode = _roadNodeHash.nearest(agent.x, agent.y, 2.65);
  if (!curNode) {
    const st = nearestSettlement(agent.x, agent.y);
    if (!st || Math.hypot(agent.x - st.x, agent.y - st.y) > 14.5) {
      agent._lastRoadNode = null;
      return;
    }
    curNode = getOrCreateRoadNode(agent.x, agent.y, 2.45);
  }
  if (!curNode) return;
  if (agent._lastRoadNode && agent._lastRoadNode._shKey !== undefined && agent._lastRoadNode !== curNode) {
    reinforceRoadSegment(agent._lastRoadNode, curNode, agent.carry ? 1.15 : 0.65, false);
  }
  agent._lastRoadNode = curNode;
}

function roadSpeedMulAt(x, y) {
  if (bridgeDeckAt(x, y)) return 1.18;
  const near = _roadNodeHash.nearest(x, y, 2.5);
  if (!near || !near.neighbors || !near.neighbors.length) return 1.0;
  let bestTier = 0;
  for (let i = 0; i < near.neighbors.length; i++) {
    const nb = near.neighbors[i];
    const k = near.id < nb.id ? (near.id + "," + nb.id) : (nb.id + "," + near.id);
    const ed = _roadEdgeMap.get(k);
    if (!ed) continue;
    const tier = roadTierOf(ed.traffic);
    if (tier > bestTier && distToSegmentSq(x, y, near.x, near.y, nb.x, nb.y) <= 0.9025) {
      bestTier = tier;
    }
  }
  return bestTier === 3 ? 1.22 : bestTier === 2 ? 1.13 : bestTier === 1 ? 1.06 : 1.0;
}

function _unlinkNeighbor(nd, other) {
  if (!nd || !nd.neighbors) return;
  const idx = nd.neighbors.indexOf(other);
  if (idx >= 0) nd.neighbors.splice(idx, 1);
}

function roadDecayTick(dt) {
  let removedEdge = false;
  for (let i = world.roadEdges.length - 1; i >= 0; i--) {
    const ed = world.roadEdges[i];
    // 已成型的主干砂土村道与青石街稳定保留；低频偶发草间踏痕更快退回碧绿草甸，保持画面清爽干净
    if (ed.traffic < 13.5) {
      ed.traffic -= dt * 0.032;
      if (ed.traffic <= 0.35) {
        const k = ed.a < ed.b ? (ed.a + "," + ed.b) : (ed.b + "," + ed.a);
        _roadEdgeMap.delete(k);
        _unlinkNeighbor(ed.nA, ed.nB);
        _unlinkNeighbor(ed.nB, ed.nA);
        world.roadEdges.splice(i, 1);
        removedEdge = true;
      }
    }
  }
  if (removedEdge) {
    for (let i = world.roadNodes.length - 1; i >= 0; i--) {
      const nd = world.roadNodes[i];
      if (!nd.hub && (!nd.neighbors || nd.neighbors.length === 0)) {
        _roadNodeHash.remove(nd);
        world.roadNodes.splice(i, 1);
      }
    }
  }
}

// 计算建筑的门前道路接驳点（落在正门石阶前缘或码头陆侧入口，绝不戳进屋顶中心）
function buildingDoorAnchor(b) {
  if (b.type === "dock" || b.type === "lighthouse") {
    const ax = b.x - Math.cos(b.angle || 0) * 0.65;
    const ay = b.y - Math.sin(b.angle || 0) * 0.65;
    return { x: ax, y: ay };
  }
  return { x: b.x, y: b.y + (b.r || 0.78) * 0.72 };
}

// 计算多边形农田的田头接驳口（选取朝向聚落/最近主路的一侧田埂边中点外侧，绝不穿入麦田中央）
function farmBorderAnchor(fm, st) {
  const refX = st ? st.x : 0, refY = st ? st.y : 0;
  let bestX = fm.cx, bestY = fm.cy, bestScore = Infinity;
  const poly = fm.poly || [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
    // 沿田埂外法线微退 0.28m，确保路端优雅停在石砌田埂外缘
    const od = Math.hypot(mx - fm.cx, my - fm.cy) || 1;
    const ox = mx + ((mx - fm.cx) / od) * 0.28;
    const oy = my + ((my - fm.cy) / od) * 0.28;
    const nearRd = _roadNodeHash.nearest(ox, oy, 10);
    const d = nearRd ? Math.hypot(ox - nearRd.x, oy - nearRd.y) : Math.hypot(ox - refX, oy - refY);
    if (d < bestScore && !_isPointBlockedForRoad(ox, oy, true)) {
      bestScore = d; bestX = ox; bestY = oy;
    }
  }
  fm.entryPos = { x: bestX, y: bestY };
  return fm.entryPos;
}

// 树状就近接驳（Nearest-Node Branching）：将目标门前点连向最近的既有道路节点（无路时连向聚落广场），形成主街+短支径
function connectSiteToRoadNetwork(tx, ty, st, initTraffic) {
  const hubX = st ? st.x : 0, hubY = st ? st.y + 0.65 : 0.65;
  let startNode = null;
  // 在同岛连通域 15m 内寻找距离 (tx,ty) 最近的活跃道路节点作为分支起点（过滤孤立死点与隔海节点）
  const candidates = _roadNodeHash.queryRadius(tx, ty, 15.5);
  let bestD = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const nd = candidates[i];
    if (!nd.hub && (!nd.neighbors || nd.neighbors.length === 0)) continue;
    const d = Math.hypot(nd.x - tx, nd.y - ty);
    if (d < 0.7 || d >= bestD) continue;
    if (typeof arePointsLandConnected === "function" && !arePointsLandConnected(nd.x, nd.y, tx, ty)) continue;
    bestD = d;
    startNode = nd;
  }
  if (!startNode) {
    startNode = getOrCreateRoadNode(hubX, hubY, 1.8);
    if (startNode) { startNode.hub = true; startNode.pinned = true; }
  }
  if (!startNode) return;

  const dist = Math.hypot(tx - startNode.x, ty - startNode.y);
  if (dist < 0.85 || dist > 20) return;

  const steps = Math.max(1, Math.round(dist / 2.45));
  let prev = startNode;
  const perpX = -(ty - startNode.y) / dist, perpY = (tx - startNode.x) / dist;
  const bow = (hash2((tx * 19) | 0, (ty * 37) | 0) - 0.5) * Math.min(0.95, dist * 0.10);

  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const isEnd = s === steps;
    const arc = Math.sin(t * Math.PI) * bow;
    let px = startNode.x + (tx - startNode.x) * t + perpX * arc;
    let py = startNode.y + (ty - startNode.y) * t + perpY * arc;

    // 若中间点碰触田畴或建筑边缘，沿切向轻微绕让
    if (!isEnd && _isPointBlockedForRoad(px, py, false)) {
      const alt1X = px + perpX * 1.1, alt1Y = py + perpY * 1.1;
      const alt2X = px - perpX * 1.1, alt2Y = py - perpY * 1.1;
      if (!_isPointBlockedForRoad(alt1X, alt1Y, false)) { px = alt1X; py = alt1Y; }
      else if (!_isPointBlockedForRoad(alt2X, alt2Y, false)) { px = alt2X; py = alt2Y; }
      else break;
    }

    const cur = getOrCreateRoadNode(px, py, isEnd ? 1.45 : 2.25);
    if (!cur) break;
    if (isEnd) cur.pinned = true;
    // 主干连接头几段赋予更高基础流量，形成「主街宽、入户小径窄」的自然层级
    const segW = Math.max(14.8, (initTraffic || 17) * (s < steps ? 1.18 : 0.94));
    reinforceRoadSegment(prev, cur, segW, true);
    prev = cur;
  }
}

// 兼容旧调用签名：自动路由至树状就近接驳
function seedInitialTrail(x1, y1, x2, y2, initTraffic) {
  const st = nearestSettlement(x1, y1) || world.settlements[0];
  connectSiteToRoadNetwork(x2, y2, st, Math.max(13.8, initTraffic || 14));
}

function connectBuildingToRoad(b, st) {
  if (!b || b.type === "ruin") return;
  const door = buildingDoorAnchor(b);
  b.doorX = door.x; b.doorY = door.y;
  const traffic = (b.type === "granary" || b.type === "market" || b.type === "museum" || b.type === "park_gate") ? 28 : 17.5;
  connectSiteToRoadNetwork(door.x, door.y, st, traffic);
}

function connectFarmToRoad(fm, st) {
  if (!fm) return;
  const anchor = farmBorderAnchor(fm, st);
  connectSiteToRoadNetwork(anchor.x, anchor.y, st, 16.2);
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
        (br.islAId === a.id && br.islBId === b.id) ||
        (br.islAId === b.id && br.islBId === a.id) ||
        (Math.hypot(br.x1 - a.x, br.y1 - a.y) < a.r + 9 && Math.hypot(br.x2 - b.x, br.y2 - b.y) < b.r + 9) ||
        (Math.hypot(br.x2 - a.x, br.y2 - a.y) < a.r + 9 && Math.hypot(br.x1 - b.x, br.y1 - b.y) < b.r + 9)
      );
      if (already) continue;

      const baseAng = Math.atan2(b.y - a.y, b.x - a.x);
      let best = null, bestSpan = Infinity;
      for (let da = -2; da <= 2; da++) {
        const ang = baseAng + da * 0.11;
        const ux = Math.cos(ang), uy = Math.sin(ang);
        let shoreA = null, shoreB = null;
        const limA = a.r * 1.38 + 10, limB = b.r * 1.38 + 10;
        for (let d = 2; d <= limA; d += 0.6) {
          const px = a.x + ux * d, py = a.y + uy * d;
          if (rawElevationAt(px, py) >= ELEV.WATER_MAX + 0.008) shoreA = { x: px, y: py };
        }
        for (let d = 2; d <= limB; d += 0.6) {
          const px = b.x - ux * d, py = b.y - uy * d;
          if (rawElevationAt(px, py) >= ELEV.WATER_MAX + 0.008) shoreB = { x: px, y: py };
        }
        if (!shoreA || !shoreB) continue;
        const span = Math.hypot(shoreB.x - shoreA.x, shoreB.y - shoreA.y);
        let allSea = true;
        for (let st = 1; st <= 7; st++) {
          const u = st / 8;
          const mx = shoreA.x + (shoreB.x - shoreA.x) * u;
          const my = shoreA.y + (shoreB.y - shoreA.y) * u;
          if (rawElevationAt(mx, my) >= ELEV.WATER_MAX - 0.004) { allSea = false; break; }
        }
        if (allSea && span >= 3.5 && span <= 26 && span < bestSpan) {
          bestSpan = span;
          best = { x1: shoreA.x, y1: shoreA.y, x2: shoreB.x, y2: shoreB.y, span, islA: a, islB: b };
        }
      }
      if (best) return best;
    }
  }
  return null;
}
