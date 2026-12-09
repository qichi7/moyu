"use strict";
// ============ 连续标量场群岛世界引擎（零网格 · C¹连续高程场 + 样条河流 + 紧支集造海 + 星形迷雾透镜） ============

const world = {
  seed: 42,
  noise: null,
  moistNoise: null,
  time: 0,
  timeOfDay: 0.32,
  era: 0,
  terrainVersion: 1,
  terrainEpoch: 1,
  dirtyRects: [],
  nextId: 1,

  // 连续地理层
  islands: [],       // [{id, name, x, y, r, ph2, ph3, ph5, a2, a3, a5, settled, named, discovered}]
  earthworks: [],    // [{x, y, r, dh}] 紧支集光滑土方改造核（填海筑滩 dh>0 / 疏浚深港 dh<0）
  rivers: [],        // [{id, islandId, pts:[{x,y,w}], spline:[{x,y,w}], minX, maxX, minY, maxY}]
  ponds: [],         // [{id, x, y, rx, ry, rot}] 人工引水椭球碧池
  lenses: [],        // [{x, y, r, phA, phB}] 已点亮有机极坐标视野透镜
  foundCells: new Set(),

  // 自由空间实体层
  settlements: [],   // [{id, name, x, y, level, stock, zones, builtAt}]
  buildings: [],     // [{id, type, x, y, r, angle, floors, stone, granary, settlementId, ...}]
  props: [],         // [{id, kind, x, y, r, scale, stock, maxStock, regenT}] 树木/果树/竹/浆果/菌/月光莲/岩矿/鱼群
  farms: [],         // [{id, cx, cy, poly:[{x,y}], crop, furrowAngle, maturity, flash, settlementId}]
  pastures: [],      // [{id, cx, cy, poly:[{x,y}], gateIdx, gatePos:{x,y}, settlementId, prodT, breedT}]
  roadNodes: [],     // [{id, x, y, deg}]
  roadEdges: [],     // [{id, a, b, traffic, lamp}] 渴望路径自然踩踏成路
  bridges: [],       // [{id, x1, y1, x2, y2, cx, cy, width, progress, need, done, fromName, toName}]
  tasks: [],         // [{id, type, x, y, progress, need, workers:[], done, meta, blocked, createdAt}]
  ships: [],         // [{id, kind, x, y, ang, state, sailor, prov, hold, cargoItem, cargoAmt, toX, toY, ...}]
  relics: [],        // [{id, catId, icon, name, blessing, bonusKey, city, housed, foundAt}]
  epics: [],         // [{key, t, icon, title, desc, x, y}]

  // 空间哈希索引（建筑 + 资源景物统一快速邻域/碰撞查询）
  propHash: new SpatialHash(6),
  bldgHash: new SpatialHash(6),
  lensBuckets: new Map(),
  riverBuckets: new Map(),

  // 天象、节俗与统计历史
  storm: null,
  meteor: null,
  rain: null,
  rainbow: null,
  aurora: null,
  mirage: null,
  festival: null,
  history: [],       // [{t, pop, food, mood, settles}]
  logs: [],
  logSeq: 0,
  maxGen: 1,
  tradeCount: 0,
  earthworkCount: 0,
  fishCatchCount: 0,
  rescueCount: 0,
  marriageCount: 0,
  replantCount: 0,
  usedNames: new Set(),
};

// 标记局部地形缓存脏矩形（精准刷新局部变更块，严禁全图清空导致黑边横切闪断）
function markTerrainDirtyRect(minX, minY, maxX, maxY) {
  world.terrainVersion++;
  if (!world.dirtyRects) world.dirtyRects = [];
  if (world.dirtyRects.length < 256) {
    world.dirtyRects.push({ minX, minY, maxX, maxY });
  } else {
    const d0 = world.dirtyRects[0];
    d0.minX = Math.min(d0.minX, minX);
    d0.minY = Math.min(d0.minY, minY);
    d0.maxX = Math.max(d0.maxX, maxX);
    d0.maxY = Math.max(d0.maxY, maxY);
  }
}

const _logThrottle = new Map();
function logMsg(text, cat) {
  world.logSeq++;
  let c = cat || "life";
  if (!cat) {
    if (/兴建|落成|升级|时代|桥|市集|藏品阁|学堂|纪功碑|温泉|水井|坊|码头|路/.test(text)) c = "city";
    else if (/探索|点亮|发现|命名|出海|远航|遗迹|出土|商船/.test(text)) c = "explore";
    else if (/鱼|鲸|兽|鹿|狼|青龙|麒麟|鲲鹏|灵狐|玄武|雨|虹|极光|蜃楼|台风|潮汐/.test(text)) c = "eco";
  }
  world.logs.push({ id: world.logSeq, t: world.time, text, cat: c });
  if (world.logs.length > 140) world.logs.shift();
}

function logThrottled(text, cdSec, cat) {
  const prev = _logThrottle.get(text);
  if (prev !== undefined && world.time - prev < (cdSec || 30)) return;
  _logThrottle.set(text, world.time);
  logMsg(text, cat);
}

function recordEpic(key, icon, title, desc, x, y) {
  if (world.epics.some(e => e.key === key)) return;
  world.epics.push({ key, t: world.time, icon, title, desc, x: x || 0, y: y || 0 });
}

function uniqueCityName() {
  for (let tr = 0; tr < 120; tr++) {
    const nm = CITY_PRE[randInt(0, CITY_PRE.length - 1)] + CITY_SUF[randInt(0, CITY_SUF.length - 1)];
    if (!world.usedNames.has(nm)) { world.usedNames.add(nm); return nm; }
  }
  const fb = CITY_PRE[world.settlements.length % CITY_PRE.length] + "州" + (world.settlements.length + 1);
  world.usedNames.add(fb);
  return fb;
}

function uniquePersonName(surname, sex) {
  const s = surname || SURNAMES[randInt(0, SURNAMES.length - 1)];
  const pool = sex === "f" ? GIVEN_F : GIVEN_M;
  for (let tr = 0; tr < 60; tr++) {
    const g1 = pool[randInt(0, pool.length - 1)];
    const g2 = tr > 16 || rand() < 0.42 ? pool[randInt(0, pool.length - 1)] : "";
    const full = s + g1 + (g2 !== g1 ? g2 : "");
    if (!world.usedNames.has(full)) { world.usedNames.add(full); return { surname: s, name: full }; }
  }
  const full = s + pool[randInt(0, pool.length - 1)] + (world.nextId++);
  world.usedNames.add(full);
  return { surname: s, name: full };
}

// ---- 1. 连续迷雾透镜（C¹ 光滑极坐标星形域并集，边界处严格平滑归零无跳变） ----
function _lensBucketKey(bx, by) { return ((bx + 16384) << 15) | ((by + 16384) & 0x7fff); }

function _indexLens(ln) {
  const pad = ln.r * 1.22;
  const x0 = Math.floor((ln.x - pad) / 32), x1 = Math.floor((ln.x + pad) / 32);
  const y0 = Math.floor((ln.y - pad) / 32), y1 = Math.floor((ln.y + pad) / 32);
  for (let by = y0; by <= y1; by++) {
    for (let bx = x0; bx <= x1; bx++) {
      const k = _lensBucketKey(bx, by);
      let arr = world.lensBuckets.get(k);
      if (!arr) { arr = []; world.lensBuckets.set(k, arr); }
      arr.push(ln);
    }
  }
}

function revealStrengthAt(x, y) {
  const k = _lensBucketKey(Math.floor(x / 32), Math.floor(y / 32));
  const arr = world.lensBuckets.get(k);
  if (!arr) return 0;
  let best = 0;
  for (let i = 0; i < arr.length; i++) {
    const ln = arr[i];
    const dx = x - ln.x, dy = y - ln.y;
    const maxR = ln.r * 1.18;
    if (dx * dx + dy * dy > maxR * maxR) continue;
    const d = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const effR = ln.r * (1 + 0.08 * Math.cos(3 * ang + ln.phA) + 0.05 * Math.sin(5 * ang + ln.phB));
    if (d < effR) {
      const t = Math.min(1, (effR - d) / Math.max(2.4, effR * 0.18));
      const s = t * t * (3 - 2 * t);
      if (s > best) best = s;
      if (best >= 0.999) return 1;
    }
  }
  return best;
}

function isRevealed(x, y) {
  return revealStrengthAt(x, y) > 0.05;
}

// ---- 2. C¹ 连续地形标量场：高程、湿度、河流与水池解析查询（全域零断层零切线） ----
function rawElevationAt(x, y) {
  if (!world.noise) return 0.18;
  const nLow = world.noise.fbm(x * 0.032 + 11.3, y * 0.032 - 7.9, 4);
  const nDet = world.noise.n2(x * 0.14 + 53.1, y * 0.14 + 29.7);
  let bump = 0;
  const isls = world.islands;
  for (let i = 0; i < isls.length; i++) {
    const isl = isls[i];
    const dx = x - isl.x, dy = y - isl.y;
    // 严格覆盖最大极坐标谐波外扩半径 + 10m 浅海大陆架（确保在边界处 b 已平滑衰减至 0）
    const maxSpan = isl.r * (1 + isl.a2 + isl.a3 + isl.a5) + 10.5;
    if (dx * dx + dy * dy > maxSpan * maxSpan) continue;
    const d = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const effR = isl.r * (1 + isl.a2 * Math.cos(2 * ang + isl.ph2) +
                              isl.a3 * Math.cos(3 * ang + isl.ph3) +
                              isl.a5 * Math.sin(5 * ang + isl.ph5));
    let b = 0;
    if (d < effR) {
      const u = 1 - d / effR;
      b = 0.44 * Math.pow(u, 0.78) + 0.12;
      // 山峰隆起使用各向同性半径 isl.r * 0.54，消除岛心 (dx=0,dy=0) 极角奇点造成的折痕断崖
      const peakR = isl.r * 0.54;
      const ridgeD = Math.hypot(dx - isl.rxOff, dy - isl.ryOff);
      if (ridgeD < peakR) {
        const ru = 1 - ridgeD / peakR;
        b += isl.peakBoost * ru * ru * (3 - 2 * ru);
      }
    } else if (d < effR + 10) {
      const u = 1 - (d - effR) / 10;
      b = 0.12 * u * u;
    }
    if (b > bump) bump = b;
  }

  // 远洋天然星罗珊瑚浅滩：随岛架隆起 bump 在 [0, 0.08] 内做 C¹ Hermite 平滑消隐（根治 bump===0 阶跃切岛 bug）
  let elev = nLow * 0.46 + nDet * 0.07 + bump;
  if (nLow > 0.67 && bump < 0.08) {
    const sw = 1 - bump / 0.08;
    elev += (nLow - 0.67) * 0.42 * sw * sw * (3 - 2 * sw);
  }

  // 叠加人为紧支集 C² 多项式土方工程核（在 d = 2r 处函数值与一阶二阶导数均精确为 0，零截断痕迹）
  const ews = world.earthworks;
  for (let i = 0; i < ews.length; i++) {
    const ew = ews[i];
    const dx = x - ew.x, dy = y - ew.y;
    const d2 = dx * dx + dy * dy;
    const cut2 = ew.r * ew.r * 4.0;
    if (d2 >= cut2) continue;
    const t = 1 - d2 / cut2;
    elev += ew.dh * t * t * t;
  }
  return elev;
}

function _rbKey(bx, by) { return ((bx + 16384) << 15) | ((by + 16384) & 0x7fff); }
function _indexRiverSegs(rv) {
  const sp = rv.spline || [];
  for (let j = 0; j < sp.length - 1; j++) {
    const a = sp[j], b = sp[j + 1];
    const vx = b.x - a.x, vy = b.y - a.y;
    const len2 = vx * vx + vy * vy;
    const maxW = Math.max(a.w, b.w);
    const pad = maxW + 0.42;
    const x0 = Math.floor((Math.min(a.x, b.x) - pad) / 3), x1 = Math.floor((Math.max(a.x, b.x) + pad) / 3);
    const y0 = Math.floor((Math.min(a.y, b.y) - pad) / 3), y1 = Math.floor((Math.max(a.y, b.y) + pad) / 3);
    const seg = { rv, ax: a.x, ay: a.y, vx, vy, len2, aw: a.w, bw: b.w, maxR2: (maxW + 0.36) * (maxW + 0.36) };
    for (let by = y0; by <= y1; by++) {
      for (let bx = x0; bx <= x1; bx++) {
        const k = _rbKey(bx, by);
        let arr = world.riverBuckets.get(k);
        if (!arr) { arr = []; world.riverBuckets.set(k, arr); }
        arr.push(seg);
      }
    }
  }
}
function rebuildRiverBuckets() {
  world.riverBuckets.clear();
  for (let i = 0; i < world.rivers.length; i++) _indexRiverSegs(world.rivers[i]);
}
// 连续平滑河流距离场查询（全局取最小归一化距离 u = dist / w(t)）
function riverFieldAt(x, y) {
  const arr = world.riverBuckets.get(_rbKey(Math.floor(x / 3), Math.floor(y / 3)));
  if (!arr) return null;
  let bestU = Infinity, bestDist = 0, bestW = 0, bestRv = null;
  for (let i = 0; i < arr.length; i++) {
    const s = arr[i];
    let t = s.len2 > 1e-8 ? (((x - s.ax) * s.vx + (y - s.ay) * s.vy) / s.len2) : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const dx = x - (s.ax + s.vx * t), dy = y - (s.ay + s.vy * t);
    const d2 = dx * dx + dy * dy;
    if (d2 > s.maxR2) continue;
    const d = Math.sqrt(d2);
    const w = s.aw + (s.bw - s.aw) * t;
    if (d > w + 0.34) continue;
    const u = d / Math.max(0.12, w);
    if (u < bestU) {
      bestU = u; bestDist = d; bestW = w; bestRv = s.rv;
    }
  }
  return bestRv ? { river: bestRv, dist: bestDist, width: bestW, u: bestU } : null;
}
function riverInfoAt(x, y) {
  const rf = riverFieldAt(x, y);
  return (rf && rf.u <= 1.0) ? { river: rf.river, dist: rf.dist, width: rf.width } : null;
}

function pondAt(x, y) {
  const pds = world.ponds;
  for (let i = 0; i < pds.length; i++) {
    const p = pds[i];
    const dx = x - p.x, dy = y - p.y;
    if (dx * dx + dy * dy > Math.max(p.rx, p.ry) * Math.max(p.rx, p.ry) * 1.3) continue;
    const ca = Math.cos(-p.rot), sa = Math.sin(-p.rot);
    const lx = (dx * ca - dy * sa) / p.rx;
    const ly = (dx * sa + dy * ca) / p.ry;
    if (lx * lx + ly * ly <= 1.0) return p;
  }
  return null;
}

function elevationAt(x, y) {
  let e = rawElevationAt(x, y);
  if (e >= ELEV.WATER_MAX - 0.02) {
    if (pondAt(x, y)) return 0.34;
    const ri = riverInfoAt(x, y);
    if (ri) return 0.345;
  }
  return e;
}

function slopeAt(x, y) {
  const eps = 0.45;
  const gx = (rawElevationAt(x + eps, y) - rawElevationAt(x - eps, y)) / (2 * eps);
  const gy = (rawElevationAt(x, y + eps) - rawElevationAt(x, y - eps)) / (2 * eps);
  return { gx, gy, mag: Math.hypot(gx, gy) };
}

function moistureAt(x, y) {
  if (!world.moistNoise) return 0.5;
  return world.moistNoise.fbm(x * 0.045 + 91.7, y * 0.045 - 41.2, 3);
}

// 连续无散度远洋环流场（流函数旋度 ∇×ψ + 近岸大陆架平滑阻尼归零，绝不将船推向浅滩搁浅）
function oceanCurrentAt(x, y) {
  if (!world.noise) return { vx: 0, vy: 0, speed: 0, deg: 0 };
  const e = rawElevationAt(x, y);
  if (e >= ELEV.WATER_MAX - 0.012) return { vx: 0, vy: 0, speed: 0, deg: 0 };
  const eps = 2.0;
  const k = 0.018;
  const psiX1 = world.noise.fbm((x + eps) * k + 37.2, y * k - 19.4, 2);
  const psiX0 = world.noise.fbm((x - eps) * k + 37.2, y * k - 19.4, 2);
  const psiY1 = world.noise.fbm(x * k + 37.2, (y + eps) * k - 19.4, 2);
  const psiY0 = world.noise.fbm(x * k + 37.2, (y - eps) * k - 19.4, 2);
  const dPsiDx = (psiX1 - psiX0) / (2 * eps);
  const dPsiDy = (psiY1 - psiY0) / (2 * eps);
  const sn = seasonOf(world.time);
  const driftX = sn === "summer" ? 0.14 : sn === "winter" ? -0.14 : 0.06;
  const driftY = sn === "spring" ? -0.08 : sn === "autumn" ? 0.08 : 0.0;
  const shelfFade = Math.max(0, Math.min(1, (ELEV.WATER_MAX - 0.012 - e) / 0.10));
  const smooth = shelfFade * shelfFade * (3 - 2 * shelfFade);
  const rawVx = (dPsiDy * 34 + driftX) * smooth;
  const rawVy = (-dPsiDx * 34 + driftY) * smooth;
  const mag = Math.hypot(rawVx, rawVy);
  const cap = 0.68;
  const scale = mag > cap ? (cap / mag) : 1.0;
  const vx = rawVx * scale, vy = rawVy * scale;
  const speed = Math.hypot(vx, vy);
  return { vx, vy, speed, deg: Math.round((Math.atan2(vy, vx) * 180) / Math.PI) };
}

// 地形语义分类（供 UI 检视、行走判定、生态栖息地与小地图着色共用）
function terrainKindAt(x, y) {
  if (pondAt(x, y)) return "pond";
  if (riverInfoAt(x, y)) return "river";
  const e = rawElevationAt(x, y);
  if (e < ELEV.DEEP_MAX) return "deep";
  if (e < ELEV.WATER_MAX) return "water";
  if (e < ELEV.SAND_MAX) return "sand";
  if (e < ELEV.MEADOW_MAX) return "meadow";
  if (e < ELEV.FOOTHILL_MAX) return "foothill";
  return "mountain";
}

function bridgeDeckAt(x, y) {
  for (let i = 0; i < world.bridges.length; i++) {
    const br = world.bridges[i];
    if (!br.done && (br.progress || 0) < (br.need || 10) * 0.25) continue;
    const ratio = br.done ? 1.0 : Math.min(1.0, Math.max(0.15, (br.progress || 0) / Math.max(1, br.need || 10)));
    const ex = br.x1 + (br.x2 - br.x1) * ratio;
    const ey = br.y1 + (br.y2 - br.y1) * ratio;
    const d2 = distToSegmentSq(x, y, br.x1, br.y1, ex, ey);
    if (d2 <= (br.width * 0.65) * (br.width * 0.65)) return br;
  }
  return null;
}

function isWalkablePoint(x, y) {
  if (bridgeDeckAt(x, y)) return true;
  if (pondAt(x, y)) return false;
  // 细浅溪流允许涉水跨过，宽阔河口需绕行或走桥
  const ri = riverInfoAt(x, y);
  if (ri && ri.width > 0.72) return false;
  const e = rawElevationAt(x, y);
  return e >= ELEV.WATER_MAX && e <= ELEV.FOOTHILL_MAX;
}

function hasFreshWaterNear(x, y, radius) {
  const r = radius || 7.5;
  for (let i = 0; i < world.ponds.length; i++) {
    const p = world.ponds[i];
    if (Math.hypot(p.x - x, p.y - y) <= r + p.rx) return true;
  }
  for (let i = 0; i < world.rivers.length; i++) {
    const rv = world.rivers[i];
    if (x < rv.minX - r || x > rv.maxX + r || y < rv.minY - r || y > rv.maxY + r) continue;
    for (let j = 0; j < rv.pts.length; j++) {
      if (Math.hypot(rv.pts[j].x - x, rv.pts[j].y - y) <= r) return true;
    }
  }
  for (let i = 0; i < world.buildings.length; i++) {
    const b = world.buildings[i];
    if (b.type === "well" && Math.hypot(b.x - x, b.y - y) <= r) return true;
  }
  if (world.rain) return true;
  for (let a = 0; a < 8; a++) {
    const ang = a * (Math.PI * 0.25);
    const e = rawElevationAt(x + Math.cos(ang) * (r * 0.75), y + Math.sin(ang) * (r * 0.75));
    if (e < ELEV.WATER_MAX) return true;
  }
  return false;
}

// ---- 3. 连续样条河流刻蚀：幂等防重，从山麓泉眼沿负梯度 -∇elev 蜿蜒直通大海 ----
function carveContinuousRiver(isl) {
  if (!isl || isl.riverCarved || isl.r < 9.5) return;
  isl.riverCarved = true;
  if (world.rivers.some(rv => rv.islandId === isl.id)) return;

  let bestX = isl.x + isl.rxOff, bestY = isl.y + isl.ryOff, bestE = -1;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rad = isl.r * (0.18 + 0.26 * hash2(isl.id * 31 + i, 701));
    const px = isl.x + Math.cos(a) * rad, py = isl.y + Math.sin(a) * rad;
    const e = rawElevationAt(px, py);
    if (e > bestE && e < 0.76) { bestE = e; bestX = px; bestY = py; }
  }
  if (bestE < 0.50) return;

  const pts = [{ x: bestX, y: bestY, w: 0.21 }];
  let cx = bestX, cy = bestY;
  let dirX = Math.cos(isl.ph2), dirY = Math.sin(isl.ph2);
  let reachedSea = false;
  for (let step = 0; step < 56; step++) {
    const sl = slopeAt(cx, cy);
    const outDx = cx - isl.x, outDy = cy - isl.y;
    const outN = Math.hypot(outDx, outDy) || 1;
    const ox = outDx / outN, oy = outDy / outN;
    let gx = -sl.gx, gy = -sl.gy;
    const gn = Math.hypot(gx, gy);
    if (gn > 0.004) {
      gx = (gx / gn) * 0.82 + ox * 0.18;
      gy = (gy / gn) * 0.82 + oy * 0.18;
      const nn = Math.hypot(gx, gy) || 1;
      gx /= nn; gy /= nn;
    } else {
      gx = ox; gy = oy;
    }
    const perpX = -gy, perpY = gx;
    const meander = Math.sin(step * 0.62 + isl.ph3) * 0.34;
    dirX = dirX * 0.40 + (gx + perpX * meander) * 0.60;
    dirY = dirY * 0.40 + (gy + perpY * meander) * 0.60;
    const dn = Math.hypot(dirX, dirY) || 1;
    dirX /= dn; dirY /= dn;

    cx += dirX * 1.25;
    cy += dirY * 1.25;
    const e = rawElevationAt(cx, cy);
    const frac = Math.min(1, (step + 1) / 26);
    const estuaryBoost = e < ELEV.SAND_MAX ? Math.max(0, (ELEV.SAND_MAX - e) / 0.05) * 0.16 : 0;
    const w = 0.21 + 0.58 * Math.pow(frac, 1.22) + estuaryBoost;
    pts.push({ x: cx, y: cy, w });
    if (e < ELEV.WATER_MAX - 0.024) { reachedSea = true; break; }
  }
  if (pts.length < 5) return;
  // 若内陆盆地极罕见未能入海，末端自然收束为溪潭（防内陆断头截断）
  if (!reachedSea) {
    const n = pts.length;
    pts[n - 2].w *= 0.62;
    pts[n - 1].w = 0.18;
  }
  const spline = catmullRomSpline(pts, 6);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < spline.length; i++) {
    const p = spline[i];
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  const rvObj = {
    id: world.nextId++, islandId: isl.id, pts, spline,
    minX: minX - 1.6, maxX: maxX + 1.6, minY: minY - 1.6, maxY: maxY + 1.6,
  };
  world.rivers.push(rvObj);
  _indexRiverSegs(rvObj);
  markTerrainDirtyRect(rvObj.minX, rvObj.minY, rvObj.maxX, rvObj.maxY);
}

// ---- 4. 岛屿生态散布（蓝噪声 Poisson 采样：乔木林、果树、翠竹、浆果、奇花、山岩与近海鱼群） ----
function addProp(kind, x, y, r, stock) {
  const p = {
    id: world.nextId++, kind, x, y, r: r || 0.52,
    scale: 0.88 + hash2(Math.floor(x * 100), Math.floor(y * 100)) * 0.28,
    variant: (hash2(Math.floor(x * 73), Math.floor(y * 131)) * 4) | 0,
    stock: stock === undefined ? 3 : stock,
    maxStock: stock === undefined ? 3 : stock,
    regenT: 0,
    hp: kind === "rock" ? 14 : kind === "tree" ? 5 : 4,
    depleted: false,
  };
  world.props.push(p);
  world.propHash.insert(p);
  return p;
}

function populateIslandEcology(isl) {
  if (isl.populated) return;
  isl.populated = true;
  const areaSamples = Math.round(isl.r * isl.r * 1.15);
  for (let i = 0; i < areaSamples; i++) {
    const h1 = hash2(isl.id * 977 + i, 101), h2 = hash2(isl.id * 977 + i, 203), h3 = hash2(isl.id * 977 + i, 307);
    const rad = Math.sqrt(h1) * (isl.r + 3.5);
    const ang = h2 * Math.PI * 2;
    const px = isl.x + Math.cos(ang) * rad;
    const py = isl.y + Math.sin(ang) * rad;
    const tk = terrainKindAt(px, py);

    if (tk === "water") {
      if (h3 < 0.08 && !world.propHash.hasOverlap(px, py, 1.2, 1.6)) {
        addProp("fish_spot", px, py, 0.8, 5);
        if (typeof spawnCreature === "function") spawnCreature(px, py, h3 < 0.015 ? "koi" : "fish");
      }
      continue;
    }
    if (tk === "foothill" || tk === "mountain") {
      if (h3 < 0.24 && !world.propHash.hasOverlap(px, py, 0.65, 0.45)) {
        addProp(h3 < 0.04 ? "cave" : "rock", px, py, 0.68, 8);
      }
      continue;
    }
    if (tk !== "meadow") continue;
    if (isl.id === 1 && Math.hypot(px - isl.x, py - isl.y) < 4.6) continue;
    const m = moistureAt(px, py);
    if (world.propHash.hasOverlap(px, py, 0.55, 0.35)) continue;
    if (m > 0.53 && h3 < 0.48) {
      const kind = h3 < 0.05 ? "fruit" : h3 < 0.12 ? "bamboo" : h3 < 0.16 ? "mushroom" : "tree";
      addProp(kind, px, py, kind === "mushroom" ? 0.38 : 0.55, 3);
    } else if (h3 < 0.075) {
      addProp(h3 < 0.022 ? "moonbloom" : "berry", px, py, 0.44, 3);
    }
  }

  if (isl.id > 1 && hash2(isl.id * 53, 881) < 0.72) {
    for (let tr = 0; tr < 24; tr++) {
      const a = hash2(isl.id * 17 + tr, 882) * Math.PI * 2;
      const d = isl.r * (0.2 + 0.45 * hash2(isl.id * 17 + tr, 883));
      const rx = isl.x + Math.cos(a) * d, ry = isl.y + Math.sin(a) * d;
      if (terrainKindAt(rx, ry) === "meadow" && !world.bldgHash.hasOverlap(rx, ry, 1.0, 0.8)) {
        addBuilding("ruin", rx, ry, { islandId: isl.id, surveyed: 0 });
        break;
      }
    }
  }

  if (typeof spawnIslandWildlife === "function") spawnIslandWildlife(isl);
}

function createIslandRecord(x, y, r, seedSalt, settled) {
  const id = world.islands.length + 1;
  // 谐波参数仅由纯空间盐值决定（或回退 id*131），不依赖远洋航线到达先后顺序
  const salt = seedSalt !== undefined ? (seedSalt * 131 + (world.seed & 4095)) : (id * 131);
  const h = k => hash2(salt, k);
  const a2 = 0.07 + h(11) * 0.08;
  const a3 = 0.05 + h(13) * 0.07;
  const a5 = 0.03 + h(15) * 0.04;
  const isl = {
    id,
    name: settled ? uniqueCityName() : "",
    x, y, r,
    a2, ph2: h(12) * Math.PI * 2,
    a3, ph3: h(14) * Math.PI * 2,
    a5, ph5: h(16) * Math.PI * 2,
    rxOff: (h(17) - 0.5) * r * 0.42,
    ryOff: (h(18) - 0.55) * r * 0.42,
    peakBoost: r >= 12 ? (0.14 + h(19) * 0.09) : (0.07 + h(19) * 0.07),
    settled: !!settled,
    named: !!settled,
    discovered: !!settled,
    populated: false,
    riverCarved: false,
  };
  world.islands.push(isl);
  const span = r * (1 + a2 + a3 + a5) + 11;
  markTerrainDirtyRect(x - span, y - span, x + span, y + span);
  return isl;
}

// 远洋扇区确定性预生成：在视野迷雾揭开前（提前 r + 42m 缓冲区）先将周边扇区岛屿与河道定型，
// 彻底杜绝「先渲染成空海、船走近后突兀冒出半截岛屿并产生分块拼接切痕」的不连贯问题
function ensureFarSectorsNear(x, y, reach) {
  const G = 36;
  const span = (reach || 16) + 42;
  const gx0 = Math.floor((x - span) / G), gx1 = Math.floor((x + span) / G);
  const gy0 = Math.floor((y - span) / G), gy1 = Math.floor((y + span) / G);
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      if (Math.abs(gx) <= 1 && Math.abs(gy) <= 1) continue;
      const gk = gx + "," + gy;
      if (world.foundCells.has(gk)) continue;
      world.foundCells.add(gk);
      const roll = hash2(gx * 193 + (world.seed & 1023), gy * 389 + 17);
      // 偶发保底扇区令任意远航方向皆有群岛可循，且完全由 (gx,gy,seed) 纯函数决定
      const guaranteed = (((gx * 7 + gy * 13) & 3) === 0);
      if (roll < 0.68 || guaranteed) {
        const ix = (gx + 0.22 + hash2(gx, gy * 3 + 1) * 0.56) * G;
        const iy = (gy + 0.22 + hash2(gx * 5 + 2, gy) * 0.56) * G;
        const ir = 8.5 + hash2(gx * 11, gy * 13) * 6.5;
        if (!world.islands.some(o => Math.hypot(o.x - ix, o.y - iy) < o.r + ir + 7)) {
          const nisl = createIslandRecord(ix, iy, ir, gx * 977 + gy * 613, false);
          carveContinuousRiver(nisl);
        }
      }
    }
  }
}

function _pushRawLens(x, y, r) {
  const idx = world.lenses.length + 1;
  const ln = {
    x, y, r,
    phA: hash2(idx * 41 + Math.floor(x), 501) * Math.PI * 2,
    phB: hash2(idx * 67 + Math.floor(y), 502) * Math.PI * 2,
  };
  world.lenses.push(ln);
  _indexLens(ln);
  const pad = r * 1.20;
  markTerrainDirtyRect(x - pad, y - pad, x + pad, y + pad);
  return ln;
}

// 点亮连续有机视野透镜，并在触及新岛时自然舒展点亮整座岛屿轮廓（防止新岛被迷雾生硬劈成半截）
function revealLens(x, y, radius) {
  const r = Math.max(4, radius || 14);
  ensureFarSectorsNear(x, y, r);

  let skipPush = false;
  const bArr = world.lensBuckets.get(_lensBucketKey(Math.floor(x / 32), Math.floor(y / 32)));
  if (bArr) {
    for (let i = 0; i < bArr.length; i++) {
      const ln = bArr[i];
      if (Math.hypot(ln.x - x, ln.y - y) < Math.max(3.8, r * 0.42) && ln.r >= r * 0.90) {
        skipPush = true;
        break;
      }
    }
  }
  if (!skipPush) _pushRawLens(x, y, r);

  let foundNew = false;
  for (let i = 0; i < world.islands.length; i++) {
    const isl = world.islands[i];
    if (!isl.discovered && Math.hypot(isl.x - x, isl.y - y) <= r + isl.r * 0.82) {
      isl.discovered = true;
      foundNew = true;
      carveContinuousRiver(isl);
      populateIslandEcology(isl);
      // 同步柔和拨开整座新岛的海岸云雾，避免岛体一半显露一半被黑雾齐腰切断
      _pushRawLens(isl.x, isl.y, isl.r * 1.32 + 3.2);
      logMsg(`探索视野拨开海雾，一座完整蜿蜒的翠绿新岛在 (${Math.round(isl.x)},${Math.round(isl.y)}) 显露真容！`, "explore");
      emit("discover", { x: isl.x, y: isl.y });
    }
  }
  return !skipPush || foundNew;
}

// 施加紧支集连续土方核（dh > 0 填海造滩；dh < 0 疏浚深水良港）
function addEarthwork(x, y, r, dh) {
  const rad = r || 2.8;
  world.earthworks.push({ x, y, r: rad, dh });
  world.earthworkCount = (world.earthworkCount || 0) + 1;
  const pad = rad * 2.1;
  markTerrainDirtyRect(x - pad, y - pad, x + pad, y + pad);
}

function addBuilding(type, x, y, extra) {
  const def = BUILDING_DEFS[type] || BUILDING_DEFS.house;
  const b = Object.assign({
    id: world.nextId++,
    type,
    x, y,
    r: def.r,
    angle: 0,
    floors: 1,
    stone: false,
    granary: type === "granary",
    variant: (hash2(Math.floor(x * 100), Math.floor(y * 100)) * 4) | 0,
    settlementId: world.settlements[0] ? world.settlements[0].id : 1,
    builtAt: world.time,
  }, extra || {});
  world.buildings.push(b);
  world.bldgHash.insert(b);
  const hitProps = world.propHash.queryRadius(x, y, b.r + 0.55);
  for (let i = 0; i < hitProps.length; i++) {
    const p = hitProps[i];
    if (p.kind !== "fish_spot" && p.kind !== "cave") {
      p.depleted = true;
      world.propHash.remove(p);
    }
  }
  return b;
}

function ensureStock(s) {
  if (!s.stock) {
    s.stock = { food: 36, wood: 18, stone: 10, sand: 6, water: 12, juice: 0, beer: 0, coffee: 0, beans: 0 };
  }
  return s.stock;
}

function totalFood() {
  let sum = 0;
  for (let i = 0; i < world.settlements.length; i++) sum += (ensureStock(world.settlements[i]).food || 0);
  return Math.round(sum);
}

function nearestSettlement(x, y) {
  let best = null, bd = Infinity;
  for (let i = 0; i < world.settlements.length; i++) {
    const s = world.settlements[i];
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function seasonOf(t) {
  const month = Math.floor(((t === undefined ? world.time : t) / SIM.DAY_LEN)) % SIM.YEAR_DAYS;
  return month < 3 ? "spring" : month < 6 ? "summer" : month < 9 ? "autumn" : "winter";
}

function hasHousedRelic(bonusKey) {
  if (!world.buildings.some(b => b.type === "museum")) return false;
  return world.relics.some(r => r.housed && r.bonusKey === bonusKey);
}
