"use strict";
// ============ 无网格有机多边形田畴、自由围栏牧场与黄金螺线蓝噪声选址（v1.0.0 方案 C） ============
// 彻底摒弃 1×1 方块农田与矩形牧场：农田与牧场均以黄金角采样点 + 地形等高线自适应伸缩生成不规则多边形。

const GOLDEN_ANGLE = 2.399963229728653;

function overlapsAnyPolygon(x, y, pad) {
  const p = pad || 0.4;
  for (let i = 0; i < world.farms.length; i++) {
    const f = world.farms[i];
    const d = Math.hypot(x - f.cx, y - f.cy);
    if (d < f.maxR + p) {
      if (d < f.minR + p * 0.6 || pointInPolygon(x, y, f.poly)) return true;
      for (let j = 0; j < f.poly.length; j++) {
        const a = f.poly[j], b = f.poly[(j + 1) % f.poly.length];
        if (distToSegment(x, y, a.x, a.y, b.x, b.y) < p) return true;
      }
    }
  }
  for (let i = 0; i < world.pastures.length; i++) {
    const ps = world.pastures[i];
    const d = Math.hypot(x - ps.cx, y - ps.cy);
    if (d < ps.maxR + p) {
      if (d < ps.minR + p * 0.6 || pointInPolygon(x, y, ps.poly)) return true;
      for (let j = 0; j < ps.poly.length; j++) {
        const a = ps.poly[j], b = ps.poly[(j + 1) % ps.poly.length];
        if (distToSegment(x, y, a.x, a.y, b.x, b.y) < p) return true;
      }
    }
  }
  return false;
}

// 黄金角费马螺线（Vogel Spiral）无网格选址：候选点呈向日葵籽般的均匀蓝噪声有机分布，绝不落入正交网格
function _overlapsPendingSiteTask(px, py, clearance) {
  for (let i = 0; i < world.tasks.length; i++) {
    const tk = world.tasks[i];
    if (tk.done) continue;
    if (tk.type === "BUILD_BLDG" || tk.type === "POLY_FARM" || tk.type === "POLY_PASTURE" || tk.type === "DIG_POND") {
      const tr = tk.type === "POLY_PASTURE" ? 2.4 : tk.type === "POLY_FARM" || tk.type === "DIG_POND" ? 2.0 : 1.0;
      if (Math.hypot(tk.x - px, tk.y - py) < clearance + tr + 0.45) return true;
    }
  }
  return false;
}

function findOrganicSite(ax, ay, rMin, rMax, clearance, checkFn, samples) {
  const N = samples || 80;
  const rot0 = hash2(((ax * 37) | 0) + world.buildings.length * 13 + world.tasks.length * 5,
                     ((ay * 59) | 0) + world.farms.length * 11 + world.pastures.length * 17) * Math.PI * 2;
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N;
    const rad = rMin + (rMax - rMin) * Math.sqrt(u);
    const ang = rot0 + i * GOLDEN_ANGLE;
    const px = ax + Math.cos(ang) * rad;
    const py = ay + Math.sin(ang) * rad;
    if (!isRevealed(px, py)) continue;
    if (world.bldgHash.hasOverlap(px, py, clearance, 0.55)) continue;
    if (overlapsAnyPolygon(px, py, clearance + 0.35)) continue;
    if (_overlapsPendingSiteTask(px, py, clearance)) continue;
    // 双向避让：新建房屋与田牧中心自动避开既有村道中线（坐落于街巷两侧而不压路）
    const roadClear = clearance >= 1.3 ? 1.12 : Math.min(0.82, clearance * 0.65 + 0.18);
    if (typeof distToNearestRoad === "function" && distToNearestRoad(px, py, roadClear + 0.4) < roadClear) continue;
    if (checkFn && !checkFn(px, py)) continue;
    return { x: px, y: py };
  }
  return null;
}

// 专为多边形田畴/牧场定制的有机空间选址：确保中心及四周八向均有充裕可耕草甸，避免单侧贴河或贴房被裁窄
function findPolygonMeadowSite(ax, ay, rMin, rMax, minClearR) {
  const reqR = minClearR || 1.45;
  return findOrganicSite(ax, ay, rMin, rMax, reqR, (px, py) => {
    if (terrainKindAt(px, py) !== "meadow") return false;
    for (let k = 0; k < 8; k++) {
      const a = k * (Math.PI * 0.25);
      const vx = px + Math.cos(a) * reqR;
      const vy = py + Math.sin(a) * reqR;
      const tk = terrainKindAt(vx, vy);
      if (tk !== "meadow" && tk !== "sand") return false;
      if (world.bldgHash.hasOverlap(vx, vy, 0.45, 0.25)) return false;
      if (overlapsAnyPolygon(vx, vy, 0.35)) return false;
    }
    return true;
  }, 76);
}

// 寻找紧贴海岸等高线（elev ≈ 0.39）的有机泊位与法向出海角（供栈桥码头与海岸灯塔选址）
function findShorelineSite(ax, ay, rMax, clearance) {
  const N = 84;
  const rot0 = hash2((ax * 19) | 0, (ay * 43) | 0) * Math.PI * 2;
  for (let i = 0; i < N; i++) {
    const rad = 3.0 + (rMax - 3.0) * Math.sqrt((i + 0.5) / N);
    const ang = rot0 + i * GOLDEN_ANGLE;
    const px = ax + Math.cos(ang) * rad;
    const py = ay + Math.sin(ang) * rad;
    if (!isRevealed(px, py)) continue;
    const e = rawElevationAt(px, py);
    if (e < ELEV.WATER_MAX + 0.005 || e > ELEV.SAND_MAX + 0.045) continue;
    if (pondAt(px, py) || riverInfoAt(px, py)) continue;
    if (world.bldgHash.hasOverlap(px, py, clearance || 1.1, 0.9)) continue;
    if (overlapsAnyPolygon(px, py, (clearance || 1.1) + 0.3)) continue;
    const sl = slopeAt(px, py);
    const seaAng = Math.atan2(-sl.gy, -sl.gx);
    const probeX = px + Math.cos(seaAng) * 2.4, probeY = py + Math.sin(seaAng) * 2.4;
    if (rawElevationAt(probeX, probeY) < ELEV.WATER_MAX - 0.015) {
      return { x: px, y: py, seaAngle: seaAng };
    }
  }
  return null;
}

// 生成贴合海岸、河道、坡地与邻近建筑的有机不规则多边形轮廓（nVerts = 7..9）
function buildAdaptivePolygon(cx, cy, targetR, nVerts, salt) {
  const nv = nVerts || 8;
  const baseRot = hash2(salt * 29 + 3, 401) * Math.PI * 2;
  const stretchA = 0.85 + hash2(salt * 31 + 5, 402) * 0.36;
  const stretchAng = hash2(salt * 37 + 7, 403) * Math.PI;
  const rawR = new Array(nv);

  for (let i = 0; i < nv; i++) {
    const ang = baseRot + (i / nv) * Math.PI * 2 + (hash2(salt + i * 11, 404) - 0.5) * (0.35 / nv) * Math.PI * 2;
    const ell = 1 + (stretchA - 1) * Math.cos(2 * (ang - stretchAng));
    const maxWanted = targetR * ell * (0.88 + 0.24 * hash2(salt + i * 17, 405));
    let safeR = 0.85;
    for (let r = 0.88; r <= maxWanted; r += 0.18) {
      const vx = cx + Math.cos(ang) * r;
      const vy = cy + Math.sin(ang) * r;
      const tk = terrainKindAt(vx, vy);
      if (tk !== "meadow" && tk !== "sand") break;
      if (r > 0.96 && typeof riverFieldAt === "function") { const rf = riverFieldAt(vx, vy); if (rf && rf.dist <= rf.width + 0.15) break; }
      if (rawElevationAt(vx, vy) > ELEV.MEADOW_MAX) break;
      if (world.bldgHash.hasOverlap(vx, vy, 0.45, 0.25)) break;
      if (overlapsAnyPolygon(vx, vy, 0.34)) break;
      // 多边形田埂外扩时顺应既有村道弧线自然收边（保底半径 1.08 后贴路留出 0.38m 路肩走廊）
      if (r > 1.08 && typeof distToNearestRoad === "function" && distToNearestRoad(vx, vy, 0.7) < 0.38) break;
      safeR = r;
    }
    rawR[i] = { ang, r: safeR };
  }

  // 拉普拉斯圆滑相邻顶点半径，令田埂线条温润自然无尖刺
  const poly = [];
  let minR = Infinity, maxR = 0;
  for (let i = 0; i < nv; i++) {
    const prev = rawR[(i + nv - 1) % nv].r;
    const curr = rawR[i].r;
    const next = rawR[(i + 1) % nv].r;
    const sr = prev * 0.22 + curr * 0.56 + next * 0.22;
    if (sr < minR) minR = sr;
    if (sr > maxR) maxR = sr;
    poly.push({
      x: cx + Math.cos(rawR[i].ang) * sr,
      y: cy + Math.sin(rawR[i].ang) * sr,
    });
  }
  return { poly, minR, maxR, stretchAng };
}

function _polyRadiiFromCenter(poly, cx, cy) {
  let minR = Infinity, maxR = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dv = Math.hypot(a.x - cx, a.y - cy);
    const de = distToSegment(cx, cy, a.x, a.y, b.x, b.y);
    if (de < minR) minR = de;
    if (dv > maxR) maxR = dv;
  }
  return { minR, maxR };
}

function createPolygonFarm(cx, cy, crop, settlementId) {
  const id = world.nextId++;
  const targetR = 1.95 + hash2(id * 19, 611) * 0.75;
  const built = buildAdaptivePolygon(cx, cy, targetR, 7 + (id % 3), id);
  if (built.minR < 0.92 || polygonArea(built.poly) < 2.8) return null;
  const cen = polygonCentroid(built.poly);
  const rad = _polyRadiiFromCenter(built.poly, cen.x, cen.y);
  const sl = slopeAt(cen.x, cen.y);
  const furrowAngle = sl.mag > 0.015 ? Math.atan2(sl.gx, -sl.gy) : built.stretchAng;

  const clearProps = world.propHash.queryRadius(cen.x, cen.y, rad.maxR + 0.3);
  for (let i = 0; i < clearProps.length; i++) {
    const p = clearProps[i];
    if (p.kind !== "fish_spot" && p.kind !== "cave" && pointInPolygon(p.x, p.y, built.poly)) {
      p.depleted = true;
      world.propHash.remove(p);
    }
  }

  const farm = {
    id,
    cx: cen.x,
    cy: cen.y,
    poly: built.poly,
    minR: rad.minR,
    maxR: rad.maxR,
    area: polygonArea(built.poly),
    crop: crop || "grain",
    furrowAngle,
    maturity: 0.12,
    irrigated: hasFreshWaterNear(cen.x, cen.y, 8.5),
    flash: 0,
    settlementId: settlementId || (world.settlements[0] && world.settlements[0].id) || 1,
  };
  world.farms.push(farm);
  return farm;
}

function createPolygonPasture(cx, cy, settlementId) {
  const id = world.nextId++;
  const built = buildAdaptivePolygon(cx, cy, 2.45, 9, id + 500);
  if (built.minR < 1.15 || polygonArea(built.poly) < 4.2) return null;
  const cen = polygonCentroid(built.poly);
  const rad = _polyRadiiFromCenter(built.poly, cen.x, cen.y);
  const st = world.settlements.find(s => s.id === settlementId) || nearestSettlement(cen.x, cen.y);

  let gateIdx = 0, bestD = Infinity;
  for (let i = 0; i < built.poly.length; i++) {
    const a = built.poly[i], b = built.poly[(i + 1) % built.poly.length];
    const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
    const d = st ? Math.hypot(mx - st.x, my - st.y) : Math.hypot(mx, my);
    if (d < bestD) { bestD = d; gateIdx = i; }
  }
  const ga = built.poly[gateIdx], gb = built.poly[(gateIdx + 1) % built.poly.length];
  const gatePos = { x: (ga.x + gb.x) * 0.5, y: (ga.y + gb.y) * 0.5 };

  const clearProps = world.propHash.queryRadius(cen.x, cen.y, rad.maxR + 0.3);
  for (let i = 0; i < clearProps.length; i++) {
    const p = clearProps[i];
    if (p.kind !== "fish_spot" && p.kind !== "cave" && pointInPolygon(p.x, p.y, built.poly)) {
      p.depleted = true;
      world.propHash.remove(p);
    }
  }

  const pasture = {
    id,
    cx: cen.x,
    cy: cen.y,
    poly: built.poly,
    minR: rad.minR,
    maxR: rad.maxR,
    gateIdx,
    gatePos,
    settlementId: st ? st.id : 1,
    prodT: 0,
    breedT: 0,
  };
  world.pastures.push(pasture);
  return pasture;
}

function farmAtPoint(x, y) {
  for (let i = 0; i < world.farms.length; i++) {
    const f = world.farms[i];
    if (Math.hypot(x - f.cx, y - f.cy) <= f.maxR && pointInPolygon(x, y, f.poly)) return f;
  }
  return null;
}

function pastureAtPoint(x, y) {
  for (let i = 0; i < world.pastures.length; i++) {
    const p = world.pastures[i];
    if (Math.hypot(x - p.cx, y - p.cy) <= p.maxR && pointInPolygon(x, y, p.poly)) return p;
  }
  return null;
}
