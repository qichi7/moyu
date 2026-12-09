"use strict";
// ============ 模拟调度：出生 / 规划器（需求聚合） / 主更新 ============

const agents = [];

function spawnAgent(x, y, native, opts) {
  const a = new Agent(x, y, native, opts);
  agents.push(a);
  return a;
}

// 发现岛上的原住民部落：友好相遇，帮他们盖第一座居所，并纳入世界体系
onEvent("discovery", isl => {
  carveRiver(isl);                                 // 显现的岛可能带河流
  populateIslandCreatures(Math.round(isl.x), Math.round(isl.y), Math.ceil(isl.r));   // 岛上兽群
  if (typeof trySpawnIslandRuin === "function") trySpawnIslandRuin(isl);   // 远洋未知岛屿伴生上古遗迹秘境（零 rand）
  if (rand() >= 0.6) return;                       // 60% 的发现岛有原住民
  let born = 0;
  for (let i = 0; i < 30 && born < 2 + randInt(0, 2); i++) {
    const spot = findSpot(Math.round(isl.x), Math.round(isl.y), 0, Math.max(3, isl.r), T.GRASS);
    if (spot) { spawnAgent(spot.x, spot.y, true); born++; }
  }
  if (!born) return;
  const s = findSpot(Math.round(isl.x), Math.round(isl.y), 2, Math.max(5, isl.r), T.GRASS);
  if (s) tasksAdd({ type: "BUILD", x: s.x, y: s.y, need: 10 });
  logMsg(`探险队与远方原住民部落友好相遇（${born} 人），并为他们筹划第一座居所。`);
});

// 全局：离 (x,y) 最近的进食点（主粮仓 + 新区粮仓 + 农田）
// exclude: 排除与该坐标重合的粮仓（测锚点自身缺粮程度时用）
function nearestFoodTo(x, y, exclude) {
  let bestX = world.store.x, bestY = world.store.y, useStore = true;
  let bestD = Math.abs(bestX - x) + Math.abs(bestY - y);
  const ex = !!exclude, exX = ex ? exclude.x : 0, exY = ex ? exclude.y : 0;
  const farms = world.farms;
  for (let i = 0; i < farms.length; i++) {
    const f = farms[i];
    if (f.crop === "coffee") continue;   // 咖啡田不产粮：不算进食点
    if (ex && f.x === exX && f.y === exY) continue;
    const d = Math.abs(f.x - x) + Math.abs(f.y - y);
    if (d < bestD) { bestD = d; bestX = f.x; bestY = f.y; useStore = false; }
  }
  const houses = world.houses;
  for (let i = 0; i < houses.length; i++) {
    const h = houses[i];
    if (!h.granary) continue;
    if (ex && h.x === exX && h.y === exY) continue;
    const d = Math.abs(h.x - x) + Math.abs(h.y - y);
    if (d < bestD) { bestD = d; bestX = h.x; bestY = h.y; useStore = false; }
  }
  return { spot: useStore ? world.store : { x: bestX, y: bestY }, dist: bestD };
}

// 一群点的重心
function centroidOf(list) {
  if (!list.length) return null;
  let sx = 0, sy = 0;
  for (const a of list) { sx += a.x; sy += a.y; }
  return { x: sx / list.length, y: sy / list.length };
}

// 给无房小人分配房屋（一房三户，与"房屋容量 = 房数×3"的口径一致）
// 评分 = 离人距离×0.3 + 离食物距离 + 地区人口密度倾向：
//   探索型居民（先锋者）偏好人口少的地区（向往边疆），恋家者偏好人口多的成熟社区
function assignHomes() {
  const count = {};
  let hasHomeless = false;
  for (let i = 0; i < agents.length; i++) {
    const hm = agents[i].home;
    if (hm) {
      const k = hm.x + "," + hm.y;
      count[k] = (count[k] || 0) + 1;
    } else {
      hasHomeless = true;
    }
  }
  if (!hasHomeless || !world.houses.length) return;
  // 预计算尚有空位的房屋到最近粮源距离（v0.18.0：O(A×H×F) 降至 O(H×F + A×H)，严格保持原遍历序与打分）
  const openHouses = [];
  for (let i = 0; i < world.houses.length; i++) {
    const h = world.houses[i];
    const k = h.x + "," + h.y;
    if ((count[k] || 0) >= 3) continue;
    openHouses.push({ h, k, food: nearestFoodTo(h.x, h.y).dist });
  }
  if (!openHouses.length) return;
  for (let ai = 0; ai < agents.length; ai++) {
    const a = agents[ai];
    if (a.home) continue;
    const pioneer = a.hobby === "explore" || a.adventure > 0.6;
    let best = null, bestScore = Infinity, bestKey = null;
    for (let hi = 0; hi < openHouses.length; hi++) {
      const oh = openHouses[hi];
      const crowd = count[oh.k] || 0;
      if (crowd >= 3) continue;
      const h = oh.h;
      const crowdTerm = pioneer ? -crowd * 1.2 : crowd * 0.5;
      const score = (Math.abs(h.x - a.x) + Math.abs(h.y - a.y)) * 0.3 + oh.food + crowdTerm;
      if (score < bestScore) { bestScore = score; best = h; bestKey = oh.k; }
    }
    if (best) {
      a.home = { x: best.x, y: best.y };
      count[bestKey] = (count[bestKey] || 0) + 1;
    }
  }
}

// 选址锚点：主粮仓 + 各新区粮仓。建筑围绕各自的生活区生长，不再全部挤在出生点
function pickAnchor() {
  const anchors = [world.store];
  for (const h of world.houses) {
    if (h.granary && !(h.x === world.store.x && h.y === world.store.y)) anchors.push(h);
  }
  return anchors[randInt(0, anchors.length - 1)];
}

// ---- 规划器：聚合小人状态 → 触发世界变化 ----
// 距 (x,y) 最近的同类设施（聚簇基准点）
function nearestOf(list, p) {
  let best = null, bd = 1e9;
  for (const o of list) {
    const d = Math.abs(o.x - p.x) + Math.abs(o.y - p.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// 同聚落内的设施列表（聚簇只在区内进行——用户需求：不同地区之间不需要聚集）
// 归属判定用无半径最近聚落（设施选址半径可大于 SETTLEMENT_RADIUS，nearestSettlement 会误判为无主）
function localFacilities(list, settle) {
  if (!settle) return list;
  return list.filter(o => ownerSettle(o.x, o.y) === settle);
}

// 新式设施（水井/酒坊/压榨坊/烘焙坊）立项时一律立在各城粮仓周边（expandSpot 半径 ≤8、
// findSpot 兜底可到 10 格），因此检索不必扫全图：遍历粮仓、扫其 ±12 邻域即可覆盖全域
//（v0.6.18 由 ±9 扩到 ±12：兜底选址落 9~10 格的凉亭也能被查重命中，否则同城会立出第二座）
function facilityNear(cx, cy, type) {
  for (let dy = -12; dy <= 12; dy++)
    for (let dx = -12; dx <= 12; dx++)
      if (tileAt(cx + dx, cy + dy) === type) return { x: cx + dx, y: cy + dy };
  return null;
}
// 全域第一座指定设施（逐粮仓扫描，找到即早退）
function findFacility(type) {
  for (const h of world.houses) {
    if (!h.granary) continue;
    const p = facilityNear(h.x, h.y, type);
    if (p) return p;
  }
  return null;
}
// 指定聚落辖区内的设施（按粮仓归属聚落过滤）
function settlementFacility(s, type) {
  for (const h of world.houses) {
    if (!h.granary || ownerSettle(h.x, h.y) !== s) continue;
    const p = facilityNear(h.x, h.y, type);
    if (p) return p;
  }
  return null;
}
// 饮品链库存全域汇总（water/juice/beer/coffee/beans：逐城 ensureStock 兜底后求和，世界不设全局池）
function totalStockOf(res) {
  return world.settlements.reduce((sum, s) => sum + (ensureStock(s)[res] || 0), 0);
}

// 确定性零 rand 地标选址（v0.9.0：海岸灯塔取临海草地/沙滩；星象台优先临山高地，回退开阔草地）
function coastalLandmarkSpot(cx, cy, maxR, busy) {
  for (let r = 3; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy;
      if (busy && busy.has(x + "," + y)) continue;
      const t = tileAt(x, y);
      if (t !== T.GRASS && t !== T.SAND) continue;
      if (nearAny(x, y, [T.LIGHTHOUSE, T.DOCK, T.HOUSE], 2)) continue;
      const hasSea = tileAt(x + 1, y) === T.WATER || tileAt(x - 1, y) === T.WATER ||
                     tileAt(x, y + 1) === T.WATER || tileAt(x, y - 1) === T.WATER ||
                     tileAt(x + 1, y) === T.DEEP || tileAt(x - 1, y) === T.DEEP ||
                     tileAt(x, y + 1) === T.DEEP || tileAt(x, y - 1) === T.DEEP;
      if (hasSea) return { x, y };
    }
  }
  return null;
}
function highlandLandmarkSpot(cx, cy, maxR, busy) {
  for (let r = 2; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy;
      if (busy && busy.has(x + "," + y)) continue;
      if (tileAt(x, y) !== T.GRASS) continue;
      if (nearAny(x, y, [T.MOUNTAIN, T.CLIFF], 1) && !nearAny(x, y, [T.HOUSE, T.SITE], 1)) return { x, y };
    }
  }
  return expandSpot({ x: cx, y: cy }, 3, maxR, T.GRASS, busy);
}
function coastalWaterNear(cx, cy, maxR) {
  for (const d of world.docks) {
    if (Math.abs(d.x - cx) + Math.abs(d.y - cy) <= maxR) {
      const w = neighborsOf(d.x, d.y).find(p => tileAt(p.x, p.y) === T.WATER || tileAt(p.x, p.y) === T.DEEP);
      if (w) return w;
    }
  }
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy;
      const t = tileAt(x, y);
      if (t !== T.WATER && t !== T.DEEP) continue;
      if (walkable(x + 1, y) || walkable(x - 1, y) || walkable(x, y + 1) || walkable(x, y - 1)) return { x, y };
    }
  }
  return null;
}

function plannerTick() {
  const pop = agents.length;
  const homelessList = [];
  for (let i = 0; i < pop; i++) if (!agents[i].home) homelessList.push(agents[i]);
  const homeless = homelessList.length;
  // 产粮田数：咖啡田（crop==="coffee"）不产粮，排除出粮食产能口径；边界与阈值系数保持原样
  let foodFarms = 0;
  for (let i = 0; i < world.farms.length; i++) if (!world.farms[i].crop) foodFarms++;

  // 1. 住房前瞻：容量余量不足（或已有人无家）→ 建房；选址失败说明本区
  //    已无立足之地 → 直接开辟新区。房屋富余（够住且多 3 间以上）则不新建
  //    闸门只统计"还在正常推进"的任务，冻结任务不算数，防止堵死建房通道；
  //    无家者超过 6 人时无视账面容量富余，强制补建（孤立地段的房不算有效容量）
  //    选址偏好：同聚落内房子聚簇（新屋挨着已有房屋 3 格内，房间距防贴脸），跨聚落不要求
  const capacity = world.houses.length * 3;
  if ((homeless > 6 || capacity - pop <= 2) && capacity <= pop + 8 && tasksPending("BUILD", true).length < 3) {
    // 锚点优先：有居住区划的聚落 → 居住区（区内也聚簇：新屋挨已有房屋）；再无家者重心；再粮仓锚点
    let s = null;
    for (const st of world.settlements) {
      if (!st.zones) continue;
      const z = st.zones.find(z => z.type === "housing");
      if (z) {
        const ref = nearestOf(localFacilities(world.houses, st), z);
        s = (ref && expandSpot(ref, 2, 6, T.GRASS)) ||
            findSpot(z.x, z.y, 0, z.r, T.GRASS);
        if (s) break;
      }
    }
    if (!s) {
      const c = centroidOf(homelessList);
      const anchor = c || pickAnchor();
      const ref = nearestOf(localFacilities(world.houses, nearestSettlement(anchor.x, anchor.y)), anchor);
      s = (ref && expandSpot(ref, 2, 6, T.GRASS)) ||
          (c && findSpot(Math.floor(c.x), Math.floor(c.y), 2, 14, T.GRASS)) ||
          findSpot(anchor.x, anchor.y, 3, 18, T.GRASS);
    }
    if (s) {
      tasksAdd({ type: "BUILD", x: s.x, y: s.y, need: 14 });
      logThrottled(`规划署：${homeless} 人无家可归，批准在 (${s.x},${s.y}) 兴建新居。`, 10);
    } else {
      logMsg(`规划署：本区已无建房空间，人口压力迫使向外开辟疆土。`);
      expand();
      return;
    }
  }

  // 2. 粮食压力 → 多渠道补粮：农田 / 浆果采集 / 狩猎 / 畜牧（城邦解锁）
  //    选址偏好：同聚落内农田连片（新田挨着已有农田 3 格内，田可紧贴成片），跨聚落不要求
  //    v0.6.18 接缝修复：立项门 ×6<pop+8 比出生线 ×5≥pop+4 松一档，f≥5 时存在 (5f-4, 6f-8] 死带
  //    （生育与补田同时关闭→人口/发展全局冻结，era2 永不可达，三 seed 探针实测卡 62 人 30000s）。
  //    门改 ×5<pop+6：补田领先出生线一步，兑现本分支「田先于人到位」的既有注释承诺
  if (foodFarms * 5 < pop + 6 && tasksPending("FARM", true).length < 2) {
    let s = null;
    for (const st of world.settlements) {
      if (!st.zones) continue;
      const z = st.zones.find(z => z.type === "farm");
      if (z) {
        const ref = nearestOf(localFacilities(world.farms, st), z);
        s = (ref && expandSpot(ref, 1, 6, T.GRASS)) ||
            findSpot(z.x, z.y, 0, z.r, T.GRASS, [T.HOUSE, T.SITE]);
        if (s) break;
      }
    }
    if (!s) {
      const starving = agents.filter(a => a.hunger < 40);
      const c = starving.length >= 3 ? centroidOf(starving) : null;
      const anchor = c || pickAnchor();
      const ref = nearestOf(localFacilities(world.farms, nearestSettlement(anchor.x, anchor.y)), anchor);
      s = (ref && expandSpot(ref, 1, 6, T.GRASS)) ||
          findSpot(anchor.x, anchor.y, c ? 3 : 4, c ? 16 : 26, T.GRASS, [T.HOUSE, T.SITE]);
    }
    if (s) {
      // 灌溉约束：农田 5 格内需有水（海/塘均可）；选址无水 → 先挖塘引水
      // 挖塘方向性：向最近水源的水缘挖（塘从天然水"长"向农田，连片不零散）；无水可依才贴田独立挖
      if (nearAny(s.x, s.y, [T.WATER, T.DEEP], 5)) {
        tasksAdd({ type: "FARM", x: s.x, y: s.y, need: 9 });
        logThrottled(`规划署：粮食储备吃紧（${Math.floor(totalFood())}），批准开垦 (${s.x},${s.y})。`, 10);
      } else if (tasksPending("EXCAV", true).length < 1) {
        // 找最近水源：以农田为心螺旋 30 格
        let water = null;
        outerW:
        for (let r = 6; r <= 30; r++) {
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const t2 = tileAt(s.x + dx, s.y + dy);
            if (t2 === T.WATER || t2 === T.DEEP) { water = { x: s.x + dx, y: s.y + dy }; break outerW; }
          }
        }
        // 水缘朝农田侧挖（贴着天然水连片）；无水才贴田独立挖
        const pond = (water && findPondSpot(water, 4)) ||
                     (water && findPondSpot(s, 6)) ||
                     expandSpot(s, 2, 6, T.GRASS, new Set()) ||
                     findSpot(s.x, s.y, 2, 5, T.GRASS, [T.FARM, T.HOUSE]);
        if (pond) {
          tasksAdd({ type: "EXCAV", x: pond.x, y: pond.y, need: 8 });
          logThrottled(`规划署：新农田远离水源，先在 (${pond.x},${pond.y}) 挖塘引水。`, 20);
        } else {
          tasksAdd({ type: "FARM", x: s.x, y: s.y, need: 9 });   // 无处挖塘：照旧建田（等世界变化）
        }
      }
      // 已有 EXCAV 在挖：暂缓建田（水到渠成）
    }
  }
  // 2b. 采集：附近有果量充足的浆果丛/果树 → 采集队
  if (totalFood() < 60 + pop * 3 && tasksPending("GATHER", true).length < 2) {
    for (const [k, v] of world.berryStock) {
      if (v < 2) continue;
      const [bx, by] = k.split(",").map(Number);
      const a = pickAnchor();
      if (Math.abs(bx - a.x) + Math.abs(by - a.y) < 26 && tileAt(bx, by) !== T.VOID) {
        tasksAdd({ type: "GATHER", x: bx, y: by, need: 4 });
        break;
      }
    }
  }
  // 2b2. 蘑菇采集（v0.5.0）：附近有蘑菇格 → 一次性采粮（采完 tile 变回草地）
  if (totalFood() < 60 + pop * 3 && tasksPending("GATHER", true).length < 3 &&
      world.mushrooms && world.mushrooms.size) {
    const a = pickAnchor();
    for (const k of world.mushrooms) {
      const [bx, by] = k.split(",").map(Number);
      if (Math.abs(bx - a.x) + Math.abs(by - a.y) < 26 && tileAt(bx, by) === T.MUSHROOM) {
        tasksAdd({ type: "GATHER", x: bx, y: by, need: 3 });
        break;
      }
    }
  }
  // 狩猎保护线（v0.6.17）：目标物种非圈养活体（驯服计入）≤ ECO_FLOOR → 该物种不立项
  //（在办任务照常完成——只在候选过滤层拦截新立项，不动 worker 侧）
  const ecoCount = {};
  for (const c of creatures) if (!c.dead && !c.pasture) ecoCount[c.type] = (ecoCount[c.type] || 0) + 1;
  const ecoOk = type => (ecoCount[type] || 0) > SIM.ECO_FLOOR;
  // 2c. 狩猎：附近有野生牛羊 → 猎队（立项前确认动物存活，且未被捕获任务占用；物种过保护线不立项）
  if (totalFood() < 60 + pop * 3 && tasksPending("HUNT", true).length < 1) {
    const a = pickAnchor();
    const wild = creatures.filter(c => c.isWild() && !c.dead && CREATURE_META[c.type].hunt && ecoOk(c.type) &&
      Math.abs(c.x - a.x) + Math.abs(c.y - a.y) < 30 && !tasks.list.some(k => k.creature === c && !k.done));
    if (wild.length) {
      const c = wild[0];
      tasksAdd({ type: "HUNT", x: Math.round(c.x - 0.5), y: Math.round(c.y - 0.5), creature: c });
    }
  }
  // 兜底清理：猎物已死的 HUNT/CAPTURE 任务立即移除（否则永久占位阻塞该物种新立项）
  for (let i = tasks.list.length - 1; i >= 0; i--) {
    const t = tasks.list[i];
    if ((t.type === "HUNT" || t.type === "CAPTURE") && t.creature && t.creature.dead) {
      for (const w of t.workers) { if (w.task === t) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
      tasks.list.splice(i, 1);
    }
  }
  // 2d. 畜牧（开局解锁：驯化早于定居文明）：无牧场 → 建牧场；有牧场有空位且附近有野生牲畜 → 捕获
  if (world.era >= 0) {
    if (world.pastures.length === 0 && tasksPending("PASTURE").length < 1) {
      const a = pickAnchor();
      const s = findSpot(a.x, a.y, 4, 14, T.GRASS);
      if (s) tasksAdd({ type: "PASTURE", x: s.x, y: s.y, need: 16 });
    } else if (world.pastures.length > 0 && tasksPending("CAPTURE", true).length < 1 && tasksPending("CAPTURE").length < 3) {
      const pas = world.pastures[0];
      // v0.5.3：陆上牧场只圈陆生牲畜——水生动物（鱼群/海龟/鲸）不入陆栏（脚下不是水会搁浅），
      // 它们的圈养走 2d2 渔场路径（水上渔场/池塘 dest）
      const cap = creatures.filter(c => c.isWild() && !c.dead && ecoOk(c.type) &&
        Math.hypot(c.x - pas.x, c.y - pas.y) < 40 && c.type !== "dog" &&
        CREATURE_META[c.type].habitat !== "water" && CREATURE_META[c.type].habitat !== "deep" &&
        !tasks.list.some(k => k.creature === c && !k.done) &&
        creatures.filter(k => k.pasture && k.type === c.type).length < SIM.PASTURE_CAP);
      if (cap.length) {
        const c = cap[0];
        tasksAdd({ type: "CAPTURE", x: Math.round(c.x - 0.5), y: Math.round(c.y - 0.5), creature: c, pasture: pas });
      }
    }
  }
  // 2d2. 渔场：圈养鱼群不足 → 三级策略
  //      ① 近岸有野生鱼群 → 原地圈养（水域即渔场，无需建筑）
  //      ② 无近岸鱼群但聚落近处有水域 → 从远处野生鱼群捕苗运来圈养（dest 指定水域）
  //      ③ 连可用的水域都没有 → 先挖塘（EXCAV，塘成后回到②）
  if (tasksPending("CAPTURE", true).length < 1 && tasksPending("CAPTURE").length < 3 &&
      creatures.filter(c => c.pasture && c.type === "fish" && !c.dead).length < SIM.PASTURE_CAP) {
    const a = pickAnchor();
    const wild = creatures.filter(c => c.isWild() && !c.dead && c.type === "fish" && ecoOk(c.type) &&
      !tasks.list.some(k => k.creature === c && !k.done));
    let placed = false;
    // ① 原地圈养
    for (const f of wild) {
      const fx = Math.round(f.x - 0.5), fy = Math.round(f.y - 0.5);
      if (Math.abs(fx - a.x) + Math.abs(fy - a.y) > 30) continue;
      const shore = neighborsOf(fx, fy).find(p => walkable(p.x, p.y));
      if (shore) {
        tasksAdd({ type: "CAPTURE", x: shore.x, y: shore.y, need: 5, creature: f, pasture: { x: fx, y: fy } });
        placed = true;
        break;
      }
    }
    // ② 运鱼到聚落近处水域
    if (!placed) {
      const dest = findSpot(a.x, a.y, 4, 18, T.WATER, [T.DOCK]);
      if (dest && wild.length && !creatures.some(c => c.pasture && c.type === "fish" &&
          Math.abs(c.pasture.x - dest.x) + Math.abs(c.pasture.y - dest.y) < 3)) {
        const seed = wild[0];
        const sx = Math.round(seed.x - 0.5), sy = Math.round(seed.y - 0.5);
        const shore = neighborsOf(sx, sy).find(p => walkable(p.x, p.y));
        if (shore) {
          tasksAdd({ type: "CAPTURE", x: shore.x, y: shore.y, need: 5, creature: seed,
            pasture: { x: sx, y: sy }, dest: { x: dest.x, y: dest.y } });
          logThrottled("渔人打算捕些鱼苗，送到近处的水域里放养。", 30);
          placed = true;
        }
      }
    }
    // ③ 挖塘：聚簇选址（连击优先贴上次的塘，其次贴天然水，最后独立）
    if (!placed && tasksPending("EXCAV", true).length < 1) {
      const pond = (_lastPond && expandSpot(_lastPond, 1, 6, T.GRASS, new Set())) ||
                   findPondSpot(a, 12) ||
                   findSpot(a.x, a.y, 3, 12, T.GRASS, [T.FARM, T.HOUSE]);
      if (pond) {
        tasksAdd({ type: "EXCAV", x: pond.x, y: pond.y, need: 8 });
        logThrottled("规划署：近处没有可养鱼的水域，先挖一口鱼塘。", 30);
      }
    }
  }
  // 2e. 资源采集：各聚落木材/石材/沙土低于阈值 → 立项伐木/采石/采沙/植树
  //     20s 节流（v0.5.0）：findSpot 半径 30 螺旋扫是规划器热点，资源点位变化慢，无需每 4s 全扫
  if (++_resScanTick % 5 === 0) for (const s of world.settlements) {
    const stock = ensureStock(s);
    const digPending = type => tasksPending("DIG", true).filter(t => t.res === type).length;
    if (stock.wood < 25 && digPending("wood") < 6) {   // 储备线 25：造船消耗大，伐木要跑在前面
      const t = findSpot(s.x, s.y, 2, 30, T.TREE) || findSpot(s.x, s.y, 2, 30, T.BAMBOO);   // 竹林是快木材（v0.5.0）
      if (t) tasksAdd({ type: "DIG", x: t.x, y: t.y, res: "wood" });
    }
    if (stock.stone < 8 && digPending("stone") < 1) {
      const t = findSpot(s.x, s.y, 2, 18, T.MOUNTAIN);
      if (t) tasksAdd({ type: "DIG", x: t.x, y: t.y, res: "stone" });
    }
    if (stock.sand < 6 && tasksPending("GATHER", true).filter(t => t.res === "sand").length < 3) {
      const t = findSpot(s.x, s.y, 2, 18, T.SAND);
      if (t) tasksAdd({ type: "GATHER", x: t.x, y: t.y, need: 4, res: "sand" });
    }
    if (stock.wood < 15 && tasksPending("PLANT", true).length < 2) {
      const t = findSpot(s.x, s.y, 3, 12, T.GRASS);
      if (t) tasksAdd({ type: "PLANT", x: t.x, y: t.y, need: 4 });
    }
  }
  // 2e2. 码头（定居时代解锁）：临水草地建码头，开启航海时代
  if (world.era >= 1 && world.docks.length === 0 && tasksPending("DOCK").length < 1) {
    for (const s of world.settlements) {
      const shore = findSpot(s.x, s.y, 3, 26, T.GRASS, [T.DOCK]);
      if (shore && neighborsOf(shore.x, shore.y).some(p => tileAt(p.x, p.y) === T.WATER)) {
        tasksAdd({ type: "DOCK", x: shore.x, y: shore.y, need: 20 });
        break;
      }
      // 找不到临水格 → 聚落 30 格内找浅水邻格的草地
      let placed = false;
      for (let tries = 0; tries < 100 && !placed; tries++) {
        const cx = s.x + randInt(-30, 30), cy = s.y + randInt(-30, 30);
        if (tileAt(cx, cy) !== T.GRASS) continue;
        if (neighborsOf(cx, cy).some(p => tileAt(p.x, p.y) === T.WATER)) {
          tasksAdd({ type: "DOCK", x: cx, y: cy, need: 20 });
          placed = true;
        }
      }
      if (placed) break;
    }
  }
  // 不可再生资源的替代渠道（城邦解锁）：洞穴旁建采石场、河滩建沙场
  if (world.era >= 2) {
    for (const s of world.settlements) {
      if (world.quarries.length < 2 && tasksPending("QUARRY").length < 1) {
        const cave = world.caves.find(cv => Math.abs(cv.x - s.x) + Math.abs(cv.y - s.y) < 60 &&
          !world.quarries.some(q => Math.abs(q.x - cv.x) + Math.abs(q.y - cv.y) < 8));
        if (cave) {
          const spot = neighborsOf(cave.x, cave.y).find(p => walkable(p.x, p.y));
          if (spot) tasksAdd({ type: "QUARRY", x: spot.x, y: spot.y, need: 18 });
        }
      }
      if (world.sandpits.length < 3 && tasksPending("SANDPIT").length < 1) {
        const shore = findSpot(s.x, s.y, 2, 30, T.SAND, [T.QUARRY, T.SANDPIT]);
        if (shore && neighborsOf(shore.x, shore.y).some(p => tileAt(p.x, p.y) === T.WATER)) {
          tasksAdd({ type: "SANDPIT", x: shore.x, y: shore.y, need: 12 });
        }
      }
    }
  }
  // 2f. 饮品链（时代解锁）：水井/打水 era≥1，酒坊/压榨坊 era≥2，烘焙坊/咖啡田 era≥3。
  //     新式建筑各城限 1 座（先建人口最多的城），立项前查全域 tile + pending 防重；
  //     触发阈值全部是库存/数量的确定性条件，不引入新的概率门（随机流保持原样）
  if (world.era >= 1 && pop >= 8) {
    // 人口最多的聚落（平局取先出现者，确定性）及其粮仓锚点：新式建筑一律立粮仓周边草地
    let metro = null, metroPop = -1;
    for (const s of world.settlements) {
      const n = agents.filter(a => !a.dead && ownerSettle(a.x, a.y) === s).length;
      if (n > metroPop) { metroPop = n; metro = s; }
    }
    if (metro) {
      const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === metro) || metro;
      // 水井：全域唯一，打水解渴的源头（pop≥8 才立项，小聚落就近吃塘水/雨水）
      if (!findFacility(T.WELL) && tasksPending("WELL").length < 1) {
        const spot = expandSpot(g, 1, 6, T.GRASS) || findSpot(g.x, g.y, 1, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "WELL", x: spot.x, y: spot.y });
          logThrottled(`规划署在「${metro.name}」的粮仓旁打了一口水井。`, 20);
        }
      }
      // 酒坊（城邦解锁）
      if (world.era >= 2 && !findFacility(T.BREWERY) && tasksPending("BREWERY").length < 1) {
        const spot = expandSpot(g, 1, 6, T.GRASS) || findSpot(g.x, g.y, 1, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "BREWERY", x: spot.x, y: spot.y });
          logThrottled(`规划署在「${metro.name}」的粮仓旁筹建酒坊。`, 20);
        }
      }
      // 压榨坊（城邦解锁）
      if (world.era >= 2 && !findFacility(T.PRESS) && tasksPending("PRESS").length < 1) {
        const spot = expandSpot(g, 1, 6, T.GRASS) || findSpot(g.x, g.y, 1, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "PRESS", x: spot.x, y: spot.y });
          logThrottled(`规划署在「${metro.name}」的粮仓旁筹建压榨坊。`, 20);
        }
      }
      // 烘焙坊（文明解锁）
      if (world.era >= 3 && !findFacility(T.ROASTERY) && tasksPending("ROASTERY").length < 1) {
        const spot = expandSpot(g, 1, 6, T.GRASS) || findSpot(g.x, g.y, 1, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "ROASTERY", x: spot.x, y: spot.y });
          logThrottled(`规划署在「${metro.name}」的粮仓旁筹建烘焙坊。`, 20);
        }
      }
    }
  }
  // 打水：全域存水低于人口底线（pop×0.4）→ 在存水最少的有井之城立项（无井则跳过，靠上面先建井）
  if (world.era >= 1 && totalStockOf("water") < pop * 0.4 && tasksPending("FETCH_WATER", true).length < 2 && tasksPending("FETCH_WATER").length < 3) {
    let city = null, well = null, least = 1e9;
    for (const s of world.settlements) {
      const w = settlementFacility(s, T.WELL);
      if (!w) continue;
      const sw = ensureStock(s).water || 0;
      if (sw < least) { least = sw; city = s; well = w; }
    }
    if (well) {
      const shore = neighborsOf(well.x, well.y).find(p => walkable(p.x, p.y));
      if (shore && !tasks.list.some(k => !k.done && k.type === "FETCH_WATER" && k.x === shore.x && k.y === shore.y)) {
        tasksAdd({ type: "FETCH_WATER", x: shore.x, y: shore.y });
        logThrottled(`「${city.name}」的水缸见底了，居民挑起水桶去井边打水。`, 20);
      }
    }
  }
  // 酿酒：粮食富余（与丰收宴席同一条富余线，先吃饱再酿酒）且有酒坊 → 酿一桶麦酒
  if (world.era >= 2 && totalFood() > 60 + pop * 5 && totalStockOf("beer") < pop / 12 &&
      tasksPending("BREW_BEER", true).length < 1) {
    const br = findFacility(T.BREWERY);
    const spot = br && neighborsOf(br.x, br.y).find(p => walkable(p.x, p.y));
    if (spot) {
      tasksAdd({ type: "BREW_BEER", x: spot.x, y: spot.y });
      logThrottled("酒坊飘出麦香，一桶新酒正在酝酿。", 20);
    }
  }
  // 榨汁：有压榨坊且果汁不足（原料成本检查在 tasksTake，规划只看结果库存）
  if (world.era >= 2 && totalStockOf("juice") < pop / 12 && tasksPending("PRESS_JUICE", true).length < 1) {
    const pr = findFacility(T.PRESS);
    const spot = pr && neighborsOf(pr.x, pr.y).find(p => walkable(p.x, p.y));
    if (spot) {
      tasksAdd({ type: "PRESS_JUICE", x: spot.x, y: spot.y });
      logThrottled("压榨坊开工，鲜果正在榨汁入桶。", 20);
    }
  }
  // 烘咖啡：烘焙坊在、咖啡豆够烘一炉（全域 ≥2）且咖啡存量不足
  if (world.era >= 3 && totalStockOf("beans") >= 2 && totalStockOf("coffee") < pop / 15 &&
      tasksPending("BREW_COFFEE", true).length < 1) {
    const ro = findFacility(T.ROASTERY);
    const spot = ro && neighborsOf(ro.x, ro.y).find(p => walkable(p.x, p.y));
    if (spot) {
      tasksAdd({ type: "BREW_COFFEE", x: spot.x, y: spot.y });
      logThrottled("烘焙坊里咖啡豆噼啪作响，浓香飘满了小世界。", 20);
    }
  }
  // 咖啡田扩种：文明时代咖啡田不足（人口/20）→ 近水草地新垦（选址同开荒：农业分区聚簇 → 锚点兜底）
  if (world.era >= 3) {
    const coffeeFarms = world.farms.filter(f => f.crop === "coffee").length;
    if (coffeeFarms < pop / 20 && !tasksPending("FARM", true).some(t => t.crop === "coffee")) {
      let s = null;
      for (const st of world.settlements) {
        if (!st.zones) continue;
        const z = st.zones.find(z => z.type === "farm");
        if (z) {
          const ref = nearestOf(localFacilities(world.farms, st), z);
          s = (ref && expandSpot(ref, 1, 6, T.GRASS)) ||
              findSpot(z.x, z.y, 0, z.r, T.GRASS, [T.HOUSE, T.SITE]);
          if (s) break;
        }
      }
      if (!s) {
        const a = pickAnchor();
        const ref = nearestOf(localFacilities(world.farms, nearestSettlement(a.x, a.y)), a);
        s = (ref && expandSpot(ref, 1, 6, T.GRASS)) ||
            findSpot(a.x, a.y, 4, 18, T.GRASS, [T.HOUSE, T.SITE]);
      }
      // 咖啡田同样要灌溉：选址 5 格内无水则本轮放弃（不为咖啡挖塘，水源优先保粮食田）
      if (s && nearAny(s.x, s.y, [T.WATER, T.DEEP], 5)) {
        tasksAdd({ type: "FARM", x: s.x, y: s.y, need: 9, crop: "coffee" });
        logThrottled("规划署批准开垦一片咖啡田，异域的香气将在这里生根。", 20);
      }
    }
  }
  // 2f2. 娱乐链（v0.5.0）：凉亭（era1·pop6，每城一座）→ 戏台/斗兽场（era2·pop10，每城各一座）
  //      → 游乐园（era3·pop16，全域唯一，选址陆地或海洋皆可）→ 园区逐个补建大型设施
  const sPop = new Map();
  for (const a of agents) if (!a.dead) { const os = ownerSettle(a.x, a.y); if (os) sPop.set(os, (sPop.get(os) || 0) + 1); }
  const hasPendingIn = (tp, st) => tasks.list.some(k => !k.done && k.type === tp && ownerSettle(k.x, k.y) === st);
  {
    // 单格设施：逐城查重（辖区粮仓 ±12 邻域 + 本城在办/冻结同型任务防重，无人空哨站暂不立娱乐建筑）；
    // 占位护栏：busy 集合（在办任务格）传入 expandSpot exclude——否则 THEATER/ARENA 同帧选址会撞格互相覆盖
    const busy = new Set(tasks.list.filter(k => !k.done).map(k => k.x + "," + k.y));
    for (const s of world.settlements) {
      if ((sPop.get(s) || 0) < 1) continue;
      if (world.era >= 1 && pop >= SIM.ENT_POP_MIN && !settlementFacility(s, T.PAVILION) &&
          !hasPendingIn("GAZEBO", s) && tasksPending("GAZEBO", true).length < 1) {
        const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === s) || s;
        const b = expandSpot(g, 1, 8, T.GRASS, busy) || findSpot(g.x, g.y, 1, 10, T.GRASS);
        if (b && !busy.has(b.x + "," + b.y)) { tasksAdd({ type: "GAZEBO", x: b.x, y: b.y }); busy.add(b.x + "," + b.y); }
      }
      if (world.era >= 2 && pop >= SIM.THEATER_POP_MIN && !settlementFacility(s, T.THEATER) &&
          !hasPendingIn("THEATER", s) && tasksPending("THEATER", true).length < 1) {
        const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === s) || s;
        const b = expandSpot(g, 1, 8, T.GRASS, busy) || findSpot(g.x, g.y, 1, 10, T.GRASS);
        if (b && !busy.has(b.x + "," + b.y)) { tasksAdd({ type: "THEATER", x: b.x, y: b.y }); busy.add(b.x + "," + b.y); }
      }
      if (world.era >= 2 && pop >= SIM.THEATER_POP_MIN && !settlementFacility(s, T.ARENA) &&
          !hasPendingIn("ARENA", s) && tasksPending("ARENA", true).length < 1) {
        const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === s) || s;
        const b = expandSpot(g, 2, 10, T.GRASS, busy) || findSpot(g.x, g.y, 2, 12, T.GRASS);
        if (b && !busy.has(b.x + "," + b.y)) { tasksAdd({ type: "ARENA", x: b.x, y: b.y }); busy.add(b.x + "," + b.y); }
      }
    }
    // 游乐园：全域唯一，选址「先陆后海」——城市旁 3×3 连片草地，找不到则临城 3×3 连片浅水（水上乐园）
    if (world.era >= 3 && pop >= SIM.PARK_POP_MIN && world.parks.length === 0 &&
        tasksPending("PARK").length < 1) {
      const S = SIM.PARK_SIZE;
      let site = null;
      outerPark:
      for (const s of world.settlements) {
        for (let r = 3; r <= 14 && !site; r++) {
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const x0 = s.x + dx, y0 = s.y + dy;
            let landOk = true, waterOk = true;
            const wc = [];
            for (let yy = 0; yy < S && (landOk || waterOk); yy++) for (let xx = 0; xx < S; xx++) {
              const tt = tileAt(x0 + xx, y0 + yy);
              if (tt !== T.GRASS) landOk = false;
              if (tt !== T.WATER) waterOk = false; else wc.push((x0 + xx) + "," + (y0 + yy));
            }
            if (landOk) { site = { x0, y0, x1: x0 + S - 1, y1: y0 + S - 1, gx: x0 + (S >> 1), gy: y0 + (S >> 1), water: false }; break outerPark; }
            if (waterOk) { site = { x0, y0, x1: x0 + S - 1, y1: y0 + S - 1, gx: x0 + (S >> 1), gy: y0 + (S >> 1), water: true, waterCells: wc }; break outerPark; }
          }
        }
      }
      if (site) {
        const t = tasksAdd({ type: "PARK", x: site.gx, y: site.gy, need: 30,
          x0: site.x0, y0: site.y0, x1: site.x1, y1: site.y1, gx: site.gx, gy: site.gy,
          water: site.water, waterCells: site.waterCells || [] });
        logMsg(site.water
          ? `规划署选定近海海面兴建水上乐园（${S}×${S} 浮台园区），工地已圈定。`
          : `规划署圈定了一块 ${S}×${S} 的草地，游乐园破土动工！`);
        void t;
      }
    }
    // 园区设施补建：摩天轮 → 旋转木马 → 过山车，每规划周期最多立一项（园区格：非门楼的草地/浮台空格）
    if (world.parks.length) {
      const p = world.parks[0];
      const rides = ["FERRIS", "CAROUSEL", "COASTER"];
      const rideTiles = [T.FERRIS, T.CAROUSEL, T.COASTER];
      const inPark = (x, y) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1;
      for (let i = 0; i < 3; i++) {
        const pending = tasks.list.some(k => !k.done && k.type === rides[i] && inPark(k.x, k.y));
        let built = false;
        for (let y = p.y0; y <= p.y1 && !built; y++) for (let x = p.x0; x <= p.x1; x++) {
          if (tileAt(x, y) === rideTiles[i]) { built = true; break; }
        }
        if (pending || built) continue;   // 该设施在建或已成：看下一个
        // 立项：园区内第一个非门楼的可建格（草地或浮台）
        let placed = false;
        for (let y = p.y0; y <= p.y1 && !placed; y++) for (let x = p.x0; x <= p.x1 && !placed; x++) {
          if (x === p.x && y === p.y) continue;
          const tt = tileAt(x, y);
          if ((tt === T.GRASS || tt === T.PIER) && !tasks.list.some(k => !k.done && k.x === x && k.y === y)) {
            tasksAdd({ type: rides[i], x, y });
            placed = true;
          }
        }
        break;   // 每周期最多立一项
      }
    }
  }
  // 2f2b. 地标与奇观（v0.9.0：篝火广场/风车磨坊/海岸灯塔/星象台——全确定性选址，零 rand 消耗）
  {
    const busyL = new Set(tasks.list.filter(k => !k.done).map(k => k.x + "," + k.y));
    for (const s of world.settlements) {
      if ((sPop.get(s) || 0) < 1) continue;
      const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === s) || s;
      // ① 篝火广场（era≥1·pop≥20，每城一座）：夜间暖意回心情+省精力
      if (world.era >= 1 && pop >= (SIM.BONFIRE_POP_MIN || 20) && !settlementFacility(s, T.BONFIRE) &&
          !hasPendingIn("BONFIRE", s) && tasksPending("BONFIRE", true).length < 1) {
        const b = expandSpot(g, 2, 8, T.GRASS, busyL);
        if (b) { tasksAdd({ type: "BONFIRE", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ② 风车磨坊（era≥2·pop≥16，每城有 ≥3 块农田时立一座）：周边农田成熟×1.2 且粮田收成 +1
      if (world.era >= 2 && pop >= (SIM.WINDMILL_POP_MIN || 16) && !settlementFacility(s, T.WINDMILL) &&
          !world.windmills.some(w => ownerSettle(w.x, w.y) === s) &&
          !hasPendingIn("WINDMILL", s) && tasksPending("WINDMILL", true).length < 1) {
        const lf = localFacilities(world.farms, s);
        if (lf.length >= 3) {
          const b = expandSpot(lf[0], 1, 6, T.GRASS, busyL) || expandSpot(g, 2, 9, T.GRASS, busyL);
          if (b) { tasksAdd({ type: "WINDMILL", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
        }
      }
      // ③ 海岸灯塔（era≥2·pop≥18，沿海聚落各一座）：近海 32 格船队提速 ×1.18 且远航省粮 15%
      if (world.era >= 2 && pop >= (SIM.LIGHTHOUSE_POP_MIN || 18) &&
          !world.lighthouses.some(l => Math.abs(l.x - s.x) + Math.abs(l.y - s.y) <= 24) &&
          !hasPendingIn("LIGHTHOUSE", s) &&
          !tasks.list.some(k => !k.done && k.type === "LIGHTHOUSE" && Math.abs(k.x - s.x) + Math.abs(k.y - s.y) <= 24) &&
          tasksPending("LIGHTHOUSE", true).length < 1) {
        const b = coastalLandmarkSpot(s.x, s.y, 18, busyL);
        if (b) { tasksAdd({ type: "LIGHTHOUSE", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ④ 学堂（v0.10.0：era≥2·村级以上·pop≥14，每城一座）：辖区劳作技艺成长翻倍 + 孩童闲暇耳濡目染
      if (world.era >= 2 && (s.level || 0) >= 1 && pop >= (SIM.ACADEMY_POP_MIN || 14) &&
          !settlementFacility(s, T.ACADEMY) &&
          !(world.academies || []).some(ac => ownerSettle(ac.x, ac.y) === s) &&
          !hasPendingIn("ACADEMY", s) && tasksPending("ACADEMY", true).length < 1) {
        const b = expandSpot(g, 2, 9, T.GRASS, busyL);
        if (b) { tasksAdd({ type: "ACADEMY", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ⑤ 纪功碑（v0.10.0：era≥2·镇级以上·pop≥24，每城一座）：镌刻城史铭文 + 周边居民心情衰减放缓
      if (world.era >= 2 && (s.level || 0) >= 2 && pop >= (SIM.MONUMENT_POP_MIN || 24) &&
          !settlementFacility(s, T.MONUMENT) &&
          !(world.monuments || []).some(mn => ownerSettle(mn.x, mn.y) === s) &&
          !hasPendingIn("MONUMENT", s) && tasksPending("MONUMENT", true).length < 1) {
        const b = expandSpot(g, 1, 8, T.GRASS, busyL);
        if (b) { tasksAdd({ type: "MONUMENT", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ⑤c 四海奇珍市集（v0.17.0：era≥2·镇级以上·pop≥16，每城一座）：海贸货量 +25%、定期市集红利与逛集市游乐
      if (world.era >= 2 && (s.level || 0) >= 2 && pop >= (SIM.MARKET_POP_MIN || 16) &&
          !settlementFacility(s, T.MARKET) &&
          !(world.markets || []).some(mk => ownerSettle(mk.x, mk.y) === s) &&
          !hasPendingIn("MARKET", s) && tasksPending("MARKET", true).length < 1) {
        const b = expandSpot(g, 1, 8, T.GRASS, busyL);
        if (b) { tasksAdd({ type: "MARKET", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ⑤b 山麓温泉（v0.14.0：era≥2·村镇以上·pop≥16，每城依山临崖辟一座）：泡汤解乏、回甘并消解抑郁苗头
      if (world.era >= 2 && (s.level || 0) >= 1 && pop >= (SIM.HOTSPRING_POP_MIN || 16) &&
          !settlementFacility(s, T.HOTSPRING) &&
          !(world.hotsprings || []).some(hs => ownerSettle(hs.x, hs.y) === s) &&
          !hasPendingIn("HOTSPRING", s) && tasksPending("HOTSPRING", true).length < 1) {
        const b = highlandLandmarkSpot(s.x, s.y, 16, busyL);
        if (b) { tasksAdd({ type: "HOTSPRING", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
    }
    // ⑦ 文明藏品阁（v0.16.0：era≥2·pop≥18 或已出土文物且 era≥1，首座立于第一大城，文明时代藏品≥5 可立分阁）
    const musList = world.museums || [];
    const wantMus = ((world.era >= 2 && pop >= (SIM.MUSEUM_POP_MIN || 18)) ||
                     (world.era >= 1 && (world.relics || []).length > 0 && pop >= 12))
      ? (world.era >= 3 && (world.relics || []).length >= 5 && world.settlements.length >= 2 ? 2 : 1) : 0;
    if (musList.length < wantMus && tasksPending("MUSEUM").length < 1 && world.settlements.length > 0) {
      const candCities = world.settlements.slice().sort((a, b) => ((b.level || 0) * 100 + (sPop.get(b) || 0)) - ((a.level || 0) * 100 + (sPop.get(a) || 0)));
      for (const tc of candCities) {
        if (musList.some(m => ownerSettle(m.x, m.y) === tc) || settlementFacility(tc, T.MUSEUM)) continue;
        const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === tc) || tc;
        const b = expandSpot(g, 2, 10, T.GRASS, busyL);
        if (b) {
          tasksAdd({ type: "MUSEUM", x: b.x, y: b.y });
          busyL.add(b.x + "," + b.y);
          logMsg(`规划署在「${tc.name}」选址兴建「文明藏品阁」，以奉藏远古遗珍、教化四方居民！`);
          break;
        }
      }
    }
    // ⑧ 上古遗迹考古勘探立项（v0.16.0：对已显现且邻接可走格的未发掘/可深层复勘遗迹自动派发 SURVEY 任务）
    if (world.ruins && world.ruins.length > 0 && tasksPending("SURVEY", true).length < 3) {
      for (let ri = 0; ri < world.ruins.length; ri++) {
        const ru = world.ruins[ri];
        if (tileAt(ru.x, ru.y) !== T.RUIN) continue;
        const canDeep = ru.surveyed && (ru.strata || 0) < (ru.maxStrata || 3) &&
                        (world.time - (ru.lastSurveyAt || -999) >= (SIM.RUIN_RESURVEY_CD || 160));
        if (ru.surveyed && !canDeep) continue;
        if (tasks.list.some(tk => !tk.done && tk.type === "SURVEY" && tk.x === ru.x && tk.y === ru.y)) continue;
        if (!(walkable(ru.x + 1, ru.y) || walkable(ru.x - 1, ru.y) || walkable(ru.x, ru.y + 1) || walkable(ru.x, ru.y - 1))) continue;
        tasksAdd({ type: "SURVEY", x: ru.x, y: ru.y });
        if (tasksPending("SURVEY", true).length >= 3) break;
      }
    }
    // ⑥ 星象台奇观（era≥3·pop≥28，全域唯一）：流星观星喜悦翻倍 + 探险点亮视野 +3 + 城市繁荣度 +8
    if (world.era >= 3 && pop >= (SIM.OBSERVATORY_POP_MIN || 28) && world.observatories.length === 0 &&
        tasksPending("OBSERVATORY").length < 1 && world.settlements.length > 0) {
      const topCity = world.settlements.slice().sort((a, b) => (b.level || 0) - (a.level || 0))[0];
      const b = highlandLandmarkSpot(topCity.x, topCity.y, 14, busyL);
      if (b) {
        tasksAdd({ type: "OBSERVATORY", x: b.x, y: b.y });
        logMsg(`规划署在「${topCity.name}」选址筹建文明奇观——星象台！`);
      }
    }
  }
  // 2f2c. 城际海上商船队（v0.9.0：多城格局下富余港自动向紧缺港派发商船，零 rand 确定性调度）
  if (world.era >= 1 && world.settlements.length >= 2 && world.time - _tradeCd >= (SIM.TRADE_CD || 45)) {
    _tradeCd = world.time;
    const activeTrades = world.ships.filter(s => s.trade && s.state === "trading").length;
    if (activeTrades < (SIM.TRADE_SHIP_CAP || 3)) {
      const items = ["food", "wood", "stone", "beer", "juice", "coffee"];
      let dispatched = false;
      for (let ii = 0; ii < items.length && !dispatched; ii++) {
        const item = items[ii];
        const surp = (SIM.TRADE_SURPLUS && SIM.TRADE_SURPLUS[item]) || 50;
        const defc = (SIM.TRADE_DEFICIT && SIM.TRADE_DEFICIT[item]) !== undefined ? SIM.TRADE_DEFICIT[item] : 10;
        const baseBatch = (SIM.TRADE_BATCH && SIM.TRADE_BATCH[item]) || 10;
        let src = null, srcAmt = -1, dst = null, dstAmt = 1e9;
        for (const s of world.settlements) {
          const v = ensureStock(s)[item] || 0;
          if (v >= surp && v > srcAmt) { srcAmt = v; src = s; }
        }
        if (!src) continue;
        for (const s of world.settlements) {
          if (s === src || Math.hypot(s.x - src.x, s.y - src.y) < 12) continue;
          const v = ensureStock(s)[item] || 0;
          const enRoute = world.ships.some(sh => sh.trade && sh.state === "trading" && sh.toName === s.name && sh.cargoItem === item);
          if (v <= defc && !enRoute && v < dstAmt) { dstAmt = v; dst = s; }
        }
        if (!dst) continue;
        const wFrom = coastalWaterNear(src.x, src.y, 22);
        const wTo = coastalWaterNear(dst.x, dst.y, 22);
        if (wFrom && wTo) {
          const hasMkt = (world.markets || []).some(mk => Math.hypot(mk.x - src.x, mk.y - src.y) <= 16 || Math.hypot(mk.x - dst.x, mk.y - dst.y) <= 16);
          const batch = hasMkt ? Math.ceil(baseBatch * 1.25) : baseBatch;
          const amt = Math.min(batch, Math.floor((ensureStock(src)[item] || 0) - defc));
          if (amt > 0) {
            ensureStock(src)[item] -= amt;
            jointStockDirty();
            world.ships.push({
              x: wFrom.x + 0.5, y: wFrom.y + 0.5,
              ang: Math.atan2(wTo.y - wFrom.y, wTo.x - wFrom.x),
              sailor: null, trade: true, state: "trading",
              fromName: src.name, toName: dst.name,
              fromX: wFrom.x, fromY: wFrom.y, toX: wTo.x, toY: wTo.y,
              cargoItem: item, cargoAmt: amt, born: world.time, dist: 0,
            });
            logMsg(`商船队满载 ${amt} 份${TRADE_ITEM_CN[item] || item}自「${src.name}」启航，驶向「${dst.name}」。`);
            dispatched = true;
          }
        }
      }
    }
  }
  // 2f3. 岛际跨海大桥（v0.10.0 四连通选线重构）：在建大桥巡检自愈 + 面向最近可达海岸锚点架设 4-连通正交跨海栈桥
  if (world.era >= 2 && world.time - _interBridgeCd > 30) {
    _interBridgeCd = world.time;
    healCrossSeaBridges();
    if (tasksPending("BRIDGE", true).length < 30) {
      const maxD = SIM.INTER_BRIDGE_MAX_D || 68;
      const named = world.islands.filter(o => o.name && o.r >= 3);
      const pairs = [];
      for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) {
        const a = named[i], b = named[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > maxD || d < 6) continue;
        const kAB = a.x + "," + a.y + "|" + b.x + "," + b.y;
        const kBA = b.x + "," + b.y + "|" + a.x + "," + a.y;
        if (world.interBridges && (world.interBridges.has(kAB) || world.interBridges.has(kBA))) continue;
        pairs.push({ a, b, kAB, d });
      }
      pairs.sort((p, q) => p.d - q.d);
      for (const { a, b, kAB } of pairs) {
        if (planCrossSeaBridge(a, b, kAB) === "planned") break;   // 每周期至多新立项一条跨海大桥
      }
    }
  }
  // 2g. 浆果可持续：丛数低于人口需求（且有丛可采种）→ 培育新丛
  const berryTotal = world.berryStock.size;
  const berryHealthy = [...world.berryStock.values()].filter(v => v >= 1).length;
  if ((berryTotal < 6 + Math.floor(pop / 4) || berryHealthy < 3) && tasksPending("PLANT_BERRY", true).length < 2) {
    const seedFrom = [...world.berryStock.entries()].find(([k, v]) => v >= 1);
    if (seedFrom) {
      for (const s of world.settlements) {
        const spot = findSpot(s.x, s.y, 4, 18, T.GRASS, [T.BERRY, T.FRUIT]);
        if (spot && !nearAny(spot.x, spot.y, [T.BERRY, T.FRUIT], 3)) {
          tasksAdd({ type: "PLANT_BERRY", x: spot.x, y: spot.y, need: 5 });
          const [sx, sy] = seedFrom[0].split(",").map(Number);
          gatherBerry(sx, sy);   // 从现有丛取一份做种（有损耗，种植是投资）
          break;
        }
      }
    }
  }
  // 2h. 捕鱼：食物压力且有近海鱼群（海岸可站立）
  if (totalFood() < 60 + pop * 3 && tasksPending("FISH", true).length < 2) {
    const a = pickAnchor();
    for (const [k, v] of world.fishStock) {
      if (v < 2) continue;
      const [fx, fy] = k.split(",").map(Number);
      if (Math.abs(fx - a.x) + Math.abs(fy - a.y) > 26) continue;
      const shore = neighborsOf(fx, fy).find(p => walkable(p.x, p.y));
      if (shore && !tasks.list.some(t => !t.done && t.type === "FISH" && t.fishX === fx && t.fishY === fy)) {
        tasksAdd({ type: "FISH", x: shore.x, y: shore.y, need: 5, fishX: fx, fishY: fy });
        break;
      }
    }
  }

  // 2h2. 渔船：有码头且海上有鱼群 → 渔民驾小渔船近海捕捞（渔获回港入粮池；渔民休整后才再出港）
  if (world.era >= 1 && world.docks.length &&
      world.ships.filter(s => s.boat).length < SIM.FISHING_BOAT_CAP &&
      world.fishStock.size > 0) {
    const fisher = agents.find(x => !x.dead && !x.task && !x.voyaging && !x.rescuing &&
      (x.hobby === "fishing" || x.job === "fisher") &&
      (!x.boatRestT || world.time > x.boatRestT));
    if (fisher) {
      const dock = world.docks.reduce((b, d) =>
        !b || Math.abs(d.x - fisher.x) + Math.abs(d.y - fisher.y) < Math.abs(b.x - fisher.x) + Math.abs(b.y - fisher.y) ? d : b, null);
      if (dock && fisher.goTo(dock.x, dock.y)) {
        fisher.state = "walk";
        fisher.onArrive = () => fisher.startFishingTrip(dock);
      }
    }
  }

  // 2h3. 探索者边疆拓殖：探索者的家随前沿迁移（每 30s 检查一次），前沿旁无房则立项建房——城市向星空生长
  if (world.time - (_frontierCd || -999) > 30) {
    _frontierCd = world.time;
    for (const e of agents.filter(a => !a.dead && a.job === "explorer" && a.home && !a.voyaging)) {
      const front = findFrontier(Math.floor(e.home.x), Math.floor(e.home.y), 60);
      if (!front) continue;
      const dHome = Math.abs(front.x - e.home.x) + Math.abs(front.y - e.home.y);
      if (dHome <= 50) continue;   // 家离前沿足够近
      // 前沿附近找已有房子迁居
      const nearHouse = world.houses.find(h => Math.abs(h.x - front.x) + Math.abs(h.y - front.y) < 15 &&
        agents.filter(a2 => !a2.dead && a2 !== e && a2.home && a2.home.x === h.x && a2.home.y === h.y).length < 3);
      if (nearHouse) {
        e.home = { x: nearHouse.x, y: nearHouse.y };
        logMsg(`探索者 ${e.name} 把家搬到了边疆，离世界边界更近了。`);
      } else if (!tasks.list.some(k => !k.done && k.type === "BUILD" &&
          Math.abs(k.x - front.x) + Math.abs(k.y - front.y) < 12)) {
        // 前沿旁无房：立项边疆新居（不与其他建房任务挤在一起）
        const spot = expandSpot(front, 2, 8, T.GRASS, new Set()) || findSpot(front.x, front.y, 2, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "BUILD", x: spot.x, y: spot.y, need: 14 });
          logMsg(`边疆营帐：探索者的新居将立在前沿 (${spot.x},${spot.y}) 旁。`);
        }
      }
    }
  }

  // 3. 饥荒告警（一天最多提醒一次，避免刷屏）
  const days = totalFood() / Math.max(1, pop * 0.9);
  if (days < 1 && pop > 0) { logThrottled(`饥荒告警：存粮仅够 ${days.toFixed(1)} 天！`, SIM.DAY_LEN); emit("famine"); }

  // 4. 人口自然增长：由农田承载余量驱动（田先于人到位），饥荒期停止生育
  //    出生安全垫随人口放大（food > 100 + 人口×4），防止出生率超过承载力引发饿死潮
  //    BIRTH_CHECK 是每秒概率，规划器每 PLANNER_INTERVAL 秒才判一次，需换算成窗口概率
  const hasRoom = world.houses.length * 3 > pop;
  // 出生线（死锁 #4/#10 的含等号边界）：产粮田×5 >= 人口+4；coffee 田不产粮不计入，只做排除、边界语义不变
  if (pop > 0 && totalFood() > 40 && foodFarms * 5 >= pop + 4 && hasRoom && rand() < SIM.BIRTH_CHECK * SIM.PLANNER_INTERVAL) {
    // 亲子：出生序号确定性选亲（hash2 不消耗 rand 流，保证固定种子回归与旧版逐位一致）
    const seq = (world.birthSeq = (world.birthSeq || 0) + 1);
    const mothers = agents.filter(a => !a.dead && a.sex === "f" && a.age >= 20 && a.age <= 60);   // 育龄母池（v0.6.4：不分性别统一 20~60；0 岁新生儿天然不在内）
    const mother = mothers.length ? mothers[(hash2(seq, 7717) * mothers.length) | 0] : null;
    let father = null;
    const adultM = agents.filter(a => !a.dead && a.sex === "m" && a.age >= 20 && a.age <= 60);   // 父亲候选池：与母池同育龄 20~60（v0.6.4）
    if (mother && adultM.length) {
      // 父亲选取：同屋优先 → 同聚落次之 → 全体成年男兜底（home 按坐标比较：各人 home 是独立对象，引用永不相同）
      const sameHouse = mother.home ? adultM.filter(a => a.home &&
          a.home.x === mother.home.x && a.home.y === mother.home.y) : [];
      const nearHome = sameHouse.length ? sameHouse
        : mother.home ? adultM.filter(a => a.home &&
            Math.abs(a.home.x - mother.home.x) + Math.abs(a.home.y - mother.home.y) <= SIM.SETTLEMENT_RADIUS) : [];
      const pool = nearHome.length ? nearHome : adultM;
      father = pool[(hash2(seq, 8819) * pool.length) | 0];
    }
    // 姓：50/50 随父姓或母姓（直接继承姓氏字段，支持复姓）；单亲随在世一方；双缺 null → 构造函数回退随机姓
    const sn = father && mother ? (hash2(seq, 9283) < 0.5 ? father.surname : mother.surname)
      : mother ? mother.surname : father ? father.surname : null;
    // 出生点：生在母亲家旁（母亲无房或选址失败 → 走原兜底），选址计算在选亲之后
    let near = null;
    if (mother && mother.home) near = findSpot(mother.home.x, mother.home.y, 1, 4, T.GRASS);   // 生在母亲家旁
    if (!near) near = findBirthSpot();
    const birthCity = near && ownerSettle(near.x, near.y);
    if (near && birthCity && ensureStock(birthCity).food < 12) { /* 出生城市存粮不足：暂缓生育 */ }
    else if (near) {
      const babyGen = Math.max((mother && mother.gen) || 1, (father && father.gen) || 1) + ((mother || father) ? 1 : 0);
      if (babyGen > (world.maxGen || 1)) { world.maxGen = babyGen; if (babyGen >= 3 && typeof recordEpic === "function") recordEpic("gen_" + babyGen, "🏮", `文明延续至第 ${babyGen} 代`, `${sn || "先民"}氏新丁降生，群岛血脉绵延至第 ${babyGen} 代。`, near.x, near.y); }
      const baby = spawnAgent(near.x, near.y, false, {
        surname: sn,
        father: father && father.name,
        mother: mother && mother.name,
        fatherId: father && father.id,
        motherId: mother && mother.id,
        gen: babyGen,
      });
      baby.age = 0;   // 新生儿从 0 岁长大（1 游戏年 = 1 岁）
      logThrottled(`新生命降临${mother ? `（${mother.name}${father ? " 与 " + father.name + " 之家" : "家"} · 第 ${babyGen} 代）` : ""}，人口达到 ${pop + 1}。`, 8);
      emit("birth", { x: baby.x, y: baby.y });
    }
  }

  // 5. 疆土随人口生长：每增长 30 人，规划署主动开辟一片新疆土（无人口上限）
  if (pop >= (world.expansions + 1) * SIM.EXPAND_EVERY) {   // 每 30 人生长一次疆土（v0.6.18：20→EXPAND_EVERY，与聚落升级线 [12,36,90] 配套）
    expand();
  }

  // 6. 冻结任务自愈：冻结超 60 秒的**开凿**工程，自动把周围 2 格同类障碍补成立项（山地走廊保留宽度机制）。
  //    FILL/BRIDGE 不参与扩散：跨水通路由 goTo 的连续水段桥线一次成型（1 格宽细桥，不再菱形铺沙）。
  //    建造/填海类任务累计冻结 180 秒仍无法施工 → 放弃（填海恢复为水），释放名额
  for (let i = tasks.list.length - 1; i >= 0; i--) {
    const t = tasks.list[i];
    if ((t.blockedCount || 0) < 3) continue;
    t.freezeAge = (t.freezeAge || 0) + SIM.PLANNER_INTERVAL;
    t.freezeTotal = (t.freezeTotal || 0) + SIM.PLANNER_INTERVAL;   // 永不重置的冻结累计（60s 自愈会清 freezeAge——放弃判定要用它）

    // 新式饮品建筑与地标同款：累计冻结（freezeTotal，60s 自愈会清 freezeAge）达 180s 仍无法施工 → 放弃还原工地，释放名额
    if (t.freezeTotal >= 180 && (t.type === "BUILD" || t.type === "FARM" || t.type === "PASTURE" || t.type === "FILL" ||
        t.type === "WELL" || t.type === "BREWERY" || t.type === "PRESS" || t.type === "ROASTERY" ||
        t.type === "GAZEBO" || t.type === "THEATER" || t.type === "ARENA" ||
        t.type === "BONFIRE" || t.type === "LIGHTHOUSE" || t.type === "WINDMILL" || t.type === "OBSERVATORY" ||
        t.type === "ACADEMY" || t.type === "MONUMENT" || t.type === "HOTSPRING" || t.type === "MUSEUM" || t.type === "MARKET")) {
      for (const w of t.workers) { if (w.task === t) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
      if (t.type === "FILL") {
        if (tileAt(t.x, t.y) === T.SITE) setTile(t.x, t.y, T.WATER);
      } else if (tileAt(t.x, t.y) === T.SITE) {
        setTile(t.x, t.y, t._origTile !== undefined ? t._origTile : T.GRASS);
      }
      tasks.list.splice(i, 1);
      bumpTaskVer();
      logThrottled("规划署放弃了一处无法施工的地块。", 60);
      continue;
    }
    // 游乐园圈地放弃（v0.5.0）：累计冻结 300s 无法施工 → 水面格还原浅水、工地格还原草地，选址门保留
    if (t.freezeTotal >= 300 && t.type === "PARK") {
      for (const w of t.workers) { if (w.task === t) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
      for (const k of (t.waterCells || [])) {
        const [px, py] = k.split(",").map(Number);
        if (tileAt(px, py) === T.SITE) setTile(px, py, T.WATER);
      }
      for (let yy = t.y0; yy <= t.y1; yy++) for (let xx = t.x0; xx <= t.x1; xx++) {
        if (tileAt(xx, yy) === T.SITE) setTile(xx, yy, T.GRASS);
      }
      tasks.list.splice(i, 1);
      bumpTaskVer();
      logThrottled("规划署放弃了游乐园选址，等待更合适的场地。", 60);
      continue;
    }
    // 追踪/采集/基础设施类冻结放弃（v0.5.0+v0.9.1）：跨海不可达目标按累计冻结时长撤销；
    // BRIDGE 是国家工程不放弃（对岸终将接通），圈地类建筑沿用上方 revert 规则
    const giveUpAt = { HUNT: 180, CAPTURE: 180, GATHER: 180, FISH: 180, FETCH_WATER: 180, PLANT: 180, PLANT_BERRY: 180,
      EXCAV: 180, DOCK: 180, QUARRY: 180, SANDPIT: 180, FERRIS: 180, CAROUSEL: 180, COASTER: 180, SURVEY: 180, DIG: 300 }[t.type];
    if (giveUpAt && t.freezeTotal >= giveUpAt) {
      for (const w of t.workers) { if (w.task === t) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
      tasks.list.splice(i, 1);
      bumpTaskVer();
      continue;
    }
    if (t.freezeAge < 60) continue;
    t.freezeAge = 0;
    t.blockedCount = 0;
    bumpTaskVer();
    if (t.type !== "DIG") continue;   // 只有开凿需要横向扩宽（凹形山壁卡死），水路已改用桥线
    if (tasksPending("DIG").length >= 40) continue;   // 自愈扩宽总量护栏：冻结 DIG 的 5×5 撒种不再无界繁衍
    for (let dy2 = -2; dy2 <= 2; dy2++) {
      for (let dx2 = -2; dx2 <= 2; dx2++) {
        const nx2 = t.x + dx2, ny2 = t.y + dy2;
        const meta2 = TILE_META[tileAt(nx2, ny2)];
        if (meta2.diggable && !tasks.list.some(k => !k.done && k.x === nx2 && k.y === ny2)) {
          tasksAdd({ type: "DIG", x: nx2, y: ny2 });
        }
      }
    }
  }

  // 7. 丰收宴席：存粮远超需求时全城共食（每 3 天最多一次），富余粮食有了出口
  if (pop > 0 && totalFood() > 60 + pop * 5 && world.time - _lastFeast > SIM.DAY_LEN * 3) {
    // 宴席消耗由存粮最多的城市承担
    const rich = world.settlements.slice().sort((a, b) => (b.stock ? b.stock.food || 0 : 0) - (a.stock ? a.stock.food || 0 : 0))[0];
    if (rich) ensureStock(rich).food = Math.max(0, ensureStock(rich).food - (40 + pop));
    _lastFeast = world.time;
    for (const a of agents) { a.hunger = 100; a.energy = Math.min(100, a.energy + 30); a.mood = Math.min(100, (a.mood || 0) + (SIM.MOOD_FEAST || 25)); }
    logMsg("丰收宴席：全城共食，欢声笑语。");
    emit("feast");
  }

  // 8. 聚落发展：繁荣度 = 辖区内房×3 + 田×2；达到分数线升级为 村庄/城镇/城市
  for (const s of world.settlements) {
    let score = 0;
    for (const h of world.houses) {
      if (Math.abs(h.x - s.x) + Math.abs(h.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 3;
    }
    for (const f of world.farms) {
      if (Math.abs(f.x - s.x) + Math.abs(f.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 2;
    }
    for (const b of (world.bonfires || [])) if (Math.abs(b.x - s.x) + Math.abs(b.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 3;
    for (const w of (world.windmills || [])) if (Math.abs(w.x - s.x) + Math.abs(w.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 4;
    for (const l of (world.lighthouses || [])) if (Math.abs(l.x - s.x) + Math.abs(l.y - s.y) <= SIM.SETTLEMENT_RADIUS + 6) score += 4;
    for (const ac of (world.academies || [])) if (Math.abs(ac.x - s.x) + Math.abs(ac.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 4;
    for (const mn of (world.monuments || [])) if (Math.abs(mn.x - s.x) + Math.abs(mn.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 5;
    for (const hs of (world.hotsprings || [])) if (Math.abs(hs.x - s.x) + Math.abs(hs.y - s.y) <= SIM.SETTLEMENT_RADIUS + 3) score += 4;
    for (const o of (world.observatories || [])) if (Math.abs(o.x - s.x) + Math.abs(o.y - s.y) <= SIM.SETTLEMENT_RADIUS + 4) score += 8;
    const musBonus = typeof hasHousedRelic === "function" && hasHousedRelic("prosper") ? 16 : 6;
    for (const mu of (world.museums || [])) if (Math.abs(mu.x - s.x) + Math.abs(mu.y - s.y) <= SIM.SETTLEMENT_RADIUS + 3) score += musBonus;
    for (const mk of (world.markets || [])) if (Math.abs(mk.x - s.x) + Math.abs(mk.y - s.y) <= SIM.SETTLEMENT_RADIUS + 2) score += 5;
    const lv = score >= SIM.SETTLEMENT_SCORE[2] ? 3
             : score >= SIM.SETTLEMENT_SCORE[1] ? 2
             : score >= SIM.SETTLEMENT_SCORE[0] ? 1 : 0;
    if (lv > s.level) {
      s.level = lv;
      const title = ["定居点", "村庄", "城镇", "城市"][lv];
      logMsg(`「${s.name}」繁荣兴盛，升级为${title}。`);
      emit("settlement-up", { x: s.x, y: s.y, level: lv });
      if (lv >= 2) {
        // 城邦时代：划定功能区（农业区/居住区/市中心），后续选址向对应分区倾斜
        const a = rand() * Math.PI * 2;
        s.zones = [
          { type: "farm", x: Math.round(s.x + Math.cos(a) * 9), y: Math.round(s.y + Math.sin(a) * 9), r: 6 },
          { type: "housing", x: Math.round(s.x + Math.cos(a + Math.PI) * 8), y: Math.round(s.y + Math.sin(a + Math.PI) * 8), r: 6 },
          { type: "market", x: s.x, y: s.y, r: 4 },
        ];
        world.zonesVersion = (world.zonesVersion || 0) + 1;
        logMsg(`「${s.name}」划定功能区：农业区、居住区与市中心。`);
        buildTownRoads(s);
      }
      if (lv >= 3) {
        // 文明时代：在居住区兴建高层住宅社区
        const z = s.zones && s.zones.find(z => z.type === "housing");
        const base = z ? findSpot(z.x, z.y, 0, z.r, T.GRASS) : null;
        if (base) {
          let built = 0;
          for (let dx = 0; dx < 3; dx++) {
            if (tileAt(base.x + dx, base.y) === T.GRASS) {
              tasksAdd({ type: "BUILD", x: base.x + dx, y: base.y, need: 12, floors: 3 });
              built++;
            }
          }
          if (built) logMsg(`「${s.name}」兴建高层住宅社区（${built} 栋高楼）。`);
        }
      }
    }
  }

  // 8b. 海洋工程：抛石筑浅（DEEP→WATER）与外港航道疏浚（WATER→DEEP + 采海沙）
  planSeaEngineering(pop);

  // 9. 时代演进：文明整体迈入新纪元
  eraCheck(pop);

  // 10. 劳动力市场：职业随需求流转（没活干会转行）
  jobMarketTick(pop);

  assignHomes();
}

function freeNeighbor(x, y) {
  const c = neighborsOf(x, y).filter(p => walkable(p.x, p.y));
  return c.length ? c[randInt(0, c.length - 1)] : null;
}

// 时代演进：按最高聚落等级与人口里程碑判定（见 config.ERAS）
function eraCheck(pop) {
  let target = 0;
  const maxLevel = world.settlements.reduce((m, s) => Math.max(m, s.level), 0);
  if (maxLevel >= 1) target = 1;
  if (maxLevel >= 2) target = 2;
  if (maxLevel >= 3) target = 3;
  if (pop >= 150 && world.settlements.filter(s => s.level >= 3).length >= 2) target = 4;
  if (target > world.era) {
    world.era = target;
    logMsg(`文明迈入新的纪元——${ERAS[target].name}！`);
    if (typeof recordEpic === "function") recordEpic("era_" + target, "👑", `迈入${ERAS[target].name}`, `群岛聚落欣欣向荣，正式跨入${ERAS[target].name}。`, world.store.x, world.store.y);
    emit("era-up", { x: world.store.x, y: world.store.y, era: target });
  }
}
// 城内筑路：聚落辖区内的房/田沿直线铺路到粮仓（每格消耗 1 石材，石材不足则停工）
function buildTownRoads(s) {
  const R = SIM.SETTLEMENT_RADIUS;
  const buildings = [...world.houses, ...world.farms];
  let laid = 0;
  const stock = ensureStock(s);
  for (const b of buildings) {
    const d = Math.abs(b.x - s.x) + Math.abs(b.y - s.y);
    if (d <= 1 || d > R) continue;
    const n = Math.max(Math.abs(b.x - s.x), Math.abs(b.y - s.y));
    for (let i = 1; i < n; i++) {
      const x = Math.round(s.x + (b.x - s.x) * (i / n));
      const y = Math.round(s.y + (b.y - s.y) * (i / n));
      if (tileAt(x, y) === T.GRASS) {
        if (stock.stone < 1) continue;
        stock.stone -= 1;
        setTile(x, y, T.PATH);
        laid++;
      }
    }
  }
  if (laid > 0) logMsg(`「${s.name}」修筑道路 ${laid} 段，城内通衢成型。`);
}

// 出生点：任选一栋房屋找邻格空地；6 成概率偏向已成型的聚落（人往城里走）
function findBirthSpot() {
  const towns = world.settlements.filter(s => s.level >= 1);
  if (towns.length && rand() < 0.6) {
    const s = towns[randInt(0, towns.length - 1)];
    const p = freeNeighbor(s.x, s.y);
    if (p) return p;
  }
  for (let i = 0; i < 8; i++) {
    const h = world.houses[randInt(0, world.houses.length - 1)];
    const p = freeNeighbor(h.x, h.y);
    if (p) return p;
  }
  return null;
}

// ---- 农田生长（需水灌溉：5 格以内有水才能成熟，缺水停滞；结果缓存 2 秒节流） ----
function farmTick(dt) {
  for (const f of world.farms) {
    f.waterCd = (f.waterCd || 0) - dt;
    if (f.waterCd <= 0) {
      f.waterCd = 2;
      const was = f.irrigated;
      f.irrigated = nearAny(f.x, f.y, [T.WATER, T.DEEP], 5);
      if (was && !f.irrigated) logThrottled("一片农田失去了灌溉水源，收成停滞了。", 60);
    }
    const raining = !!world.rain;
    const dragonBless = typeof azureDragonNear === "function" && azureDragonNear(f.x + 0.5, f.y + 0.5);
    if (!f.irrigated && !raining && !dragonBless) continue;   // 缺水且无甘霖/青龙灵雨：停止生长
    // 气候因子（v0.6.15）× 四季节令因子（v0.9.0）× 风车磨坊惠农因子（v0.9.0）× 甘霖润泽（v0.10.0）× 青龙行云布雨（v0.15.0）
    const cl = climateAt(f.x, f.y);
    const sMul = (SIM.SEASON_FARM && SIM.SEASON_FARM[seasonOf()]) || 1;
    const wm = windmillNear(f.x, f.y);
    const wMul = wm ? (SIM.WINDMILL_FARM_FAST || 1.2) : 1;
    const festSpringMul = (world.festival && world.festival.kind === "spring") ? 1.15 : 1;
    const rMul = festSpringMul * (raining ? (SIM.RAIN_FARM_FAST || 1.12) : 1) * (dragonBless ? (SIM.DRAGON_FARM_FAST || 1.25) : 1) * (typeof hasHousedRelic === "function" && hasHousedRelic("farm") ? 1.08 : 1);
    f.grow += dt * (cl === "snow" ? SIM.CLIMATE.SNOW_FARM : cl === "drought" ? SIM.CLIMATE.DROUGHT_FARM : 1) * sMul * wMul * rMul;
    // 咖啡田走独立成熟周期与产出：产咖啡豆（不产粮，不进粮食产能口径）
    if (f.grow >= (f.crop === "coffee" ? SIM.COFFEE_MATURITY : SIM.FARM_MATURITY)) {
      f.grow = 0;
      const st = ownerSettle(f.x, f.y);
      if (st) {
        if (f.crop === "coffee") ensureStock(st).beans += SIM.COFFEE_YIELD;   // 咖啡豆进所属城市库存
        else ensureStock(st).food += SIM.FARM_YIELD + (wm ? (SIM.WINDMILL_YIELD_BONUS || 1) : 0);   // 磨坊旁粮田收成 +1
      }
      f.flash = 0.6; // 成熟闪光（渲染用）
    }
    if (f.flash > 0) f.flash -= dt;
  }
}

// ---- 天象、节令与文明曲线采样（v0.6.14/15 + v0.9.0 四季轮转/月度统计）----
// 契约：world.meteor = null | { t0, dur }；world.storm = null | { x, y, dx, dy, born, life, r }
let _skySec = -1;
let _lastSeason = "spring";
let _lastHistMonth = -1;
const _SEASON_LOGS = {
  spring: "春风拂过群岛，百花初绽，万物迎来了春耕时节。",
  summer: "盛夏来临，阳光炽烈，近海鱼汛渐盛。",
  autumn: "金秋时节，层林尽染，田野飘来丰收的谷香。",
  winter: "凛冬降临，寒风掠过海岸，篝火广场愈发温暖。",
};
function weatherTick(dt) {
  // 台风：逐帧漂移（0.5 格/秒），生命到点即消散（出界/靠岸不硬检）
  if (world.storm) {
    const st = world.storm;
    if (world.time > st.born + st.life) { world.storm = null; logMsg("台风在海面上消散了。"); }
    else { st.x += st.dx * 0.5 * dt; st.y += st.dy * 0.5 * dt; }
  }
  const sec = Math.floor(world.time);
  if (sec === _skySec) return;   // 掷骰窗口：每 sim 秒一次
  _skySec = sec;
  // 四季更迭播报（零 rand 消耗）
  const curSeason = seasonOf();
  if (curSeason !== _lastSeason) {
    _lastSeason = curSeason;
    if (world.time >= SIM.DAY_LEN && _SEASON_LOGS[curSeason]) {
      logMsg(_SEASON_LOGS[curSeason]);
      emit("season-change", curSeason);
    }
  }
  // 月度文明统计采样（供世界图鉴历史趋势折线图绘制，保留最近 180 个月 = 15 游戏年）
  const curMonth = Math.floor(world.time / SIM.DAY_LEN);
  if (curMonth !== _lastHistMonth) {
    _lastHistMonth = curMonth;
    let moodSum = 0, aliveN = 0;
    for (let i = 0; i < agents.length; i++) {
      if (!agents[i].dead) { moodSum += agents[i].mood || 0; aliveN++; }
    }
    if (!world.history) world.history = [];
    if (!world.history.length || world.history[world.history.length - 1].m !== curMonth) {
      world.history.push({
        m: curMonth,
        pop: aliveN,
        food: Math.floor(totalFood()),
        mood: aliveN ? Math.round((moodSum / aliveN) * 10) / 10 : 0,
        settles: world.settlements.length,
      });
      if (world.history.length > 180) world.history.shift();
    }
  }
  // 流星：夜间偶现（上颗过期 → 清空并进入 2~4 游戏夜冷却；先到点先掷骰）
  if (world.meteor && world.time > world.meteor.t0 + world.meteor.dur) {
    world.meteor = null;
    world.meteorNext = world.time + randRange(SIM.METEOR_GAP_MIN, SIM.METEOR_GAP_MAX);
  }
  if (!world.meteor && !isDaytime() && world.time >= (world.meteorNext || 0) && rand() < 0.02) {
    world.meteor = { t0: world.time, dur: SIM.METEOR_DUR };
    // 纪事播报：三文案 hash 轮换（不耗 rand 流；约每 2~4 游戏夜一颗，一年 3~6 条不刷屏）
    const _meteorMsgs = ["一颗流星划过夜空。", "流星拖着长尾坠向海平线。", "有人对着流星许了愿。"];
    logMsg(_meteorMsgs[(hash2(world.meteor.t0, 911) * 3) | 0]);
    emit("meteor-start");
  }
  // 台风：偶起于主仓 40~90 格外的深海格（方向随机单位向量，寿命 60~120 秒）
  if (!world.storm && rand() < SIM.TYPHOON_CHANCE) {
    for (let i = 0; i < 30; i++) {
      const a = rand() * Math.PI * 2, d = randRange(40, 90);
      const x = Math.round(world.store.x + Math.cos(a) * d), y = Math.round(world.store.y + Math.sin(a) * d);
      if (tileAt(x, y) !== T.DEEP) continue;
      const ang = rand() * Math.PI * 2;
      world.storm = { x: x + 0.5, y: y + 0.5, dx: Math.cos(ang), dy: Math.sin(ang),
        born: world.time, life: randRange(SIM.TYPHOON_LIFE_MIN, SIM.TYPHOON_LIFE_MAX), r: SIM.TYPHOON_R };
      logMsg("远处海面起了台风，浪头翻滚。");
      break;
    }
  }
  // 甘霖春雨（v0.10.0：非冬季且无台风时 hash2 确定性触发，零 rand 消耗；润泽旱田并加速作物生长）
  if (world.rain && world.time > world.rain.t0 + world.rain.dur) {
    world.rain = null;
    world.rainNext = world.time + (SIM.RAIN_GAP_MIN || 150) +
      hash2(sec, 1789) * ((SIM.RAIN_GAP_MAX || 260) - (SIM.RAIN_GAP_MIN || 150));
    if (!world.storm && world.timeOfDay >= SIM.NIGHT_END && world.timeOfDay <= SIM.NIGHT_START) {
      world.rainbow = { t0: world.time, dur: SIM.RAINBOW_DUR || 24 };
      logMsg("雨霁云开，一道绚丽的双彩虹横跨群岛长空！");
      emit("rainbow-start");
    } else {
      logMsg("雨过天晴，群岛草木焕发新绿。");
    }
  } else if (!world.rain && !world.storm && curSeason !== "winter" &&
             world.time >= (world.rainNext || 0) &&
             hash2(sec, (world.seed || 1) + 1777) < (SIM.RAIN_CHANCE || 0.0045)) {
    const dur = Math.round((SIM.RAIN_DUR_MIN || 35) +
      hash2(sec, 1783) * ((SIM.RAIN_DUR_MAX || 55) - (SIM.RAIN_DUR_MIN || 35)));
    world.rain = { t0: world.time, dur };
    logMsg(curSeason === "spring"
      ? "春雨淅沥落下，甘霖滋润着群岛的每一寸田畴。"
      : "温润的阵雨掠过群岛，干渴的土地得以舒缓。");
    emit("rain-start");
  }
  // 雨后双彩虹与冬夜极光（v0.14.0：纯 hash2 确定性天象，零 rand 消耗；鼓舞清醒居民心情）
  if (world.rainbow && (world.time > world.rainbow.t0 + world.rainbow.dur || world.storm || world.rain)) {
    world.rainbow = null;
  }
  const isNightNow = world.timeOfDay > SIM.NIGHT_START || world.timeOfDay < SIM.NIGHT_END;
  if (world.aurora && (world.time > world.aurora.t0 + world.aurora.dur || !isNightNow || world.storm)) {
    world.aurora = null;
  } else if (!world.aurora && curSeason === "winter" && isNightNow && !world.storm && !world.rain &&
             world.time >= (world.auroraNext || 0) &&
             hash2(sec, (world.seed || 1) + 2903) < (SIM.AURORA_CHANCE || 0.008)) {
    const adur = Math.round((SIM.AURORA_DUR_MIN || 28) +
      hash2(sec, 2909) * ((SIM.AURORA_DUR_MAX || 42) - (SIM.AURORA_DUR_MIN || 28)));
    world.aurora = { t0: world.time, dur: adur };
    world.auroraNext = world.time + 110 + hash2(sec, 2917) * 90;
    logMsg("冬夜澄澈无云，翡翠与紫罗兰色的极光在群岛夜空静静流淌。");
    emit("aurora-start");
  }
  // 海市蜃楼（v0.17.0：晴朗白昼海天折射仙阙奇景，零 rand 确定性触发）
  if (world.mirage && (world.time > world.mirage.t0 + world.mirage.dur || isNightNow || world.storm || world.rain)) {
    world.mirage = null;
  } else if (!world.mirage && !isNightNow && curSeason !== "winter" && !world.storm && !world.rain &&
             world.timeOfDay >= 0.25 && world.timeOfDay <= 0.74 &&
             world.time >= (world.mirageNext || 0) &&
             hash2(sec, (world.seed || 1) + 4219) < (SIM.MIRAGE_CHANCE || 0.0065)) {
    const mdur = Math.round((SIM.MIRAGE_DUR_MIN || 24) +
      hash2(sec, 4223) * ((SIM.MIRAGE_DUR_MAX || 38) - (SIM.MIRAGE_DUR_MIN || 24)));
    world.mirage = { t0: world.time, dur: mdur };
    world.mirageNext = world.time + 145 + hash2(sec, 4229) * 90;
    logMsg("海天奇观！晴昼暖风在远洋海面折射出缥缈的「海市蜃楼」，琼楼仙屿隐现云波之间！");
    if (typeof recordEpic === "function") recordEpic("first_mirage", "🏯", "沧海初现海市蜃楼", "晴空海面折射出蓬莱仙阙般的缥缈蜃景，水手与居民叹为观止。", world.store.x, world.store.y);
    emit("mirage-start");
  }
  // 四时传统节俗盛景（v0.10.0 祈福灯会 → v0.17.0 升级全四季节俗：春耕花朝祭 / 夏至流光河灯节 / 金秋丰年庙会 / 冬至围炉岁宴）
  if (world.festival && world.time > world.festival.t0 + world.festival.dur) {
    world.festival = null;
  }
  {
    const yr = Math.floor(curMonth / SIM.YEAR_DAYS) + 1;
    const mo = (curMonth % SIM.YEAR_DAYS) + 1;
    const fTag = yr + "-" + mo;
    const isFestMonth = (mo === 1 && yr >= 2) || (mo === 5 && yr >= 1) || (mo === 9 && yr >= 1) || (mo === 12 && yr >= 2);
    if (!world.festival && isFestMonth &&
        world.festivalTag !== fTag && world.era >= 1 &&
        agents.length >= (SIM.FESTIVAL_POP_MIN || 14) &&
        totalFood() > 50 + agents.length * 2 && world.settlements.length > 0) {
      let host = world.settlements[0];
      for (let i = 1; i < world.settlements.length; i++) {
        if ((world.settlements[i].level || 0) > (host.level || 0)) host = world.settlements[i];
      }
      world.festivalTag = fTag;
      world.festivalCount = (world.festivalCount || 0) + 1;
      const kind = mo === 1 ? "spring" : mo === 5 ? "summer" : mo === 9 ? "autumn" : "winter";
      world.festival = { t0: world.time, dur: SIM.FESTIVAL_DUR || 25, kind, city: host.name, x: host.x, y: host.y };
      const festMsg = kind === "spring"
        ? `春耕花朝！「${host.name}」张灯结彩、祈愿春种生机勃发（第 ${yr} 年迎春盛典）。`
        : kind === "summer"
        ? `夏至河灯！「${host.name}」在河湾与港畔放流千盏莲花河灯，流光映波、祈愿舟楫平安。`
        : kind === "autumn"
        ? `金秋庙会！「${host.name}」举行丰年祈福灯会，天灯升空、市集欢腾。`
        : `冬至围炉！「${host.name}」燃起岁末暖炉、温酒共叙，全城驱寒迎新。`;
      logMsg(festMsg);
      emit("festival", world.festival);
    }
  }
}

// ---- 模拟主步进 ----
let _plannerCd = SIM.PLANNER_INTERVAL;
let _lastFeast = -999;
let _resScanTick = 0;   // 资源采集选址扫描节流计数（每 5 个规划周期扫一次，见 plannerTick 2e）
let _interBridgeCd = -999;   // 岛际大桥立项节流（30s 一查）
let _frontierCd = -999;
let _tradeCd = -999;         // 城际海贸商船调度节流（v0.9.0）
let _seaMorphCd = 6;         // 自然深浅海潮汐冲淤节流（v0.13.0）
let _seaEngCd = -999;        // 人为抛石筑浅与疏浚航道立项节流（v0.13.0）

function simResetTimers(tNow) {
  const base = (tNow || 0) - 999;
  _plannerCd = SIM.PLANNER_INTERVAL;
  _lastFeast = base;
  _resScanTick = 0;
  _interBridgeCd = base;
  _frontierCd = base;
  _tradeCd = base;
  _seaMorphCd = SIM.SEA_MORPH_INTERVAL || 6;
  _seaEngCd = base;
  _skySec = Math.floor(tNow || 0) - 1;
  _lastSeason = typeof seasonOf === "function" ? seasonOf(tNow || 0) : "spring";
  _lastHistMonth = -1;
}

function simUpdate(dt) {
  world.time += dt;
  world.timeOfDay = (world.time % SIM.DAY_LEN) / SIM.DAY_LEN;
  weatherTick(dt);

  for (const a of agents) a.update(dt);
  for (const c of creatures) c.update(dt);
  shipTick(dt);
  // 死者退场（名册/住房/任务引用同步释放）
  for (let i = agents.length - 1; i >= 0; i--) {
    if (agents[i].dead) agents.splice(i, 1);
  }
  // 生物死者退场（v0.5.0）：死尸留守会被所有全表扫描白白遍历——物种扩容后泄漏放大成性能杀手
  // （任务/驯化/救援等外部引用持有对象本身，出列不影响引用有效性）
  for (let i = creatures.length - 1; i >= 0; i--) {
    if (creatures[i].dead) creatures.splice(i, 1);
  }
  farmTick(dt);
  berryTick();
  wildBreedTick();
  spawnWhaleOccasionally();
  if (typeof mythicEcologyTick === "function") mythicEcologyTick();
  quarryTick();
  if (world.markets && world.markets.length > 0 && world.settlements.length >= 2 && (world.time % 60 <= dt)) {
    for (const mk of world.markets) {
      const ms = ownerSettle(mk.x, mk.y) || nearestSettlement(mk.x, mk.y);
      if (ms) {
        const st = ensureStock(ms);
        st.food += 3;
        const bev = (seasonOf() === "autumn" || seasonOf() === "winter") ? "beer" : "juice";
        st[bev] = (st[bev] || 0) + 1;
      }
    }
  }

  _seaMorphCd -= dt;
  if (_seaMorphCd <= 0) {
    _seaMorphCd = SIM.SEA_MORPH_INTERVAL || 6;
    seaMorphTick();
  }

  _plannerCd -= dt;
  if (_plannerCd <= 0) { _plannerCd = SIM.PLANNER_INTERVAL; plannerTick(); }
}

const _BUILDER_TASK_TYPES = new Set([
  "BUILD", "BRIDGE", "FILL", "SHOAL", "DREDGE", "EXCAV", "PASTURE", "DOCK", "QUARRY", "SANDPIT",
  "PLANT", "PLANT_BERRY", "WELL", "BREWERY", "PRESS", "ROASTERY",
  "GAZEBO", "THEATER", "ARENA", "PARK", "FERRIS", "CAROUSEL", "COASTER",
  "BONFIRE", "LIGHTHOUSE", "WINDMILL", "OBSERVATORY", "ACADEMY", "MONUMENT", "HOTSPRING", "MUSEUM", "MARKET",
]);

// 劳动力市场：职业随需求平滑流转——零待办的职业逐渐转出，最缺工的职业逐渐补入
// v0.13.0 优化：将原 29 次 tasksPending 全表重复遍历合并为单次 O(N) 扫描
function jobMarketTick(pop) {
  // 探索者名额：按人口每 20 人 1 名（世界边界推进的主力），至少 1 人
  // 缺额时从人数最多的非探索者职业中挑 adventure 最高者转职（不抽独苗职业，避免抽走唯一的渔夫/猎人）
  const explorerN = agents.filter(a => !a.dead && a.job === "explorer").length;
  const explorerWant = Math.max(1, Math.floor(agents.length / 20));
  if (explorerN < explorerWant) {
    const byJob = {};
    for (const a of agents) if (!a.dead && a.job !== "explorer") (byJob[a.job] = byJob[a.job] || []).push(a);
    let pool = null;
    for (const j of Object.keys(byJob)) {
      if (byJob[j].length < 2) continue;
      if (!pool || byJob[j].length > pool.length) pool = byJob[j];
    }
    if (pool) {
      const best = pool.sort((a, b) => b.adventure - a.adventure)[0];
      best.job = "explorer";
      logMsg(`${best.name} 放下手中活计，专职成为探索者——去把世界的边界找出来。（${explorerN + 1}/${explorerWant}）`);
    }
  }
  const demand = { farmer: 0, lumberjack: 0, miner: 0, hunter: 0, fisher: 0, builder: 0, explorer: 1 };
  const tList = tasks.list;
  for (let i = 0; i < tList.length; i++) {
    const tk = tList[i];
    if (tk.done || (tk.blockedCount || 0) >= 3) continue;
    const tp = tk.type;
    if (tp === "FARM") demand.farmer++;
    else if (tp === "DIG") { if (tk.res === "stone") demand.miner++; else demand.lumberjack++; }
    else if (tp === "HUNT" || tp === "CAPTURE") demand.hunter++;
    else if (tp === "FISH") demand.fisher++;
    else if (_BUILDER_TASK_TYPES.has(tp)) demand.builder++;
  }
  const workers = {};
  for (const a of agents) if (!a.dead) workers[a.job] = (workers[a.job] || 0) + 1;
  world.jobIdle = world.jobIdle || {};

  // 供过于求的职业：零待办持续 60 秒，或从业人数超过需求 4 倍
  const oversupply = [];
  for (const j of Object.keys(JOBS)) {
    if (j === "explorer") continue;
    const d = demand[j], w = workers[j] || 0;
    if (d === 0) {
      world.jobIdle[j] = (world.jobIdle[j] || 0) + SIM.PLANNER_INTERVAL;
      if (world.jobIdle[j] > 60) oversupply.push(j);
    } else {
      if (w > d * 4) oversupply.push(j);
      world.jobIdle[j] = 0;
    }
  }
  // 转入目标：人均需求最大且仍有待办的职业
  const target = Object.keys(JOBS).filter(j => demand[j] > 0)
    .sort((a, b) => demand[b] / Math.max(1, workers[b] || 0) - demand[a] / Math.max(1, workers[a] || 0))[0];
  if (!target || !oversupply.length || target === oversupply[0]) return;
  // 每周期最多转 2 人（平滑流动防振荡）
  let moved = 0;
  for (const j of oversupply) {
    const ws = agents.filter(a => a.job === j && !a.dead);
    if (!ws.length) continue;
    ws[0].job = target;
    moved++;
    if (moved >= 2) break;
  }
  if (moved) logThrottled(`${JOBS[oversupply[0]].name}转职为${JOBS[target].name}——劳动力随需求流动。`, 40);
}

// ---- 初始化模拟 ----
function simInit(seed) {
  genWorld(seed);
  // 初始 12 个小人：在任意房屋附近找落点（某些 seed 下粮仓邻格可能被堵死）
  let n = 0, guard = 0;
  while (n < 12 && guard++ < 400) {
    const p = findBirthSpot();
    if (p) { spawnAgent(p.x, p.y); n++; }
  }
  assignHomes();
  // 主岛：兽群、伙伴狗、河流刻蚀
  populateIslandCreatures(world.store.x, world.store.y, 14);
  carveRiver(world.islands[0]);
  for (let i = 0; i < 2; i++) {
    const p = freeNeighbor(world.store.x, world.store.y);
    if (p) spawnCreature(p.x, p.y, "dog");
  }
}

// ---- 跨海大桥四连通选线与自愈引擎（v0.10.0：零 rand 确定性海岸锚点 + 正交栈道）----
function _coastalAnchorsOf(isl, other) {
  const ix = Math.round(isl.x), iy = Math.round(isl.y);
  const ox = Math.round(other.x), oy = Math.round(other.y);
  const cTile = tileAt(ix, iy);
  if ((cTile === T.WATER || cTile === T.DEEP) && !(world.rivers && world.rivers.has(ix + "," + iy))) {
    return [{ x: ix, y: iy }];
  }
  if ((ix === ox || iy === oy) && walkable(ix, iy) && cTile !== T.BRIDGE) {
    const st = tileAt(ix + Math.sign(ox - ix), iy + Math.sign(oy - iy));
    if (st === T.WATER || st === T.DEEP) return [{ x: ix, y: iy }];
  }
  const rLim = (isl.r || 8) + 2.5, rLim2 = rLim * rLim;
  const rad = Math.ceil(rLim);
  const ownCell = (x, y) => {
    const d1 = (x - ix) * (x - ix) + (y - iy) * (y - iy);
    return d1 <= rLim2 && d1 < (x - ox) * (x - ox) + (y - oy) * (y - oy);
  };
  let hub = null, hubD2 = Infinity;
  for (const s of world.settlements) {
    if (ownCell(s.x, s.y)) {
      const cand = (walkable(s.x, s.y) && tileAt(s.x, s.y) !== T.BRIDGE) ? { x: s.x, y: s.y }
        : neighborsOf(s.x, s.y).find(p => ownCell(p.x, p.y) && walkable(p.x, p.y) && tileAt(p.x, p.y) !== T.BRIDGE);
      if (cand) { hub = cand; break; }
    }
  }
  if (!hub) {
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 >= hubD2 || !ownCell(ix + dx, iy + dy)) continue;
      const x = ix + dx, y = iy + dy;
      if (walkable(x, y) && tileAt(x, y) !== T.BRIDGE) { hubD2 = d2; hub = { x, y }; }
    }
  }
  if (!hub) return [{ x: ix, y: iy }];
  const seen = new Set([hub.x + "," + hub.y]);
  const q = [hub], out = [];
  for (let qi = 0; qi < q.length; qi++) {
    const cur = q[qi];
    let sea = false;
    for (let k = 0; k < 4; k++) {
      const nx = cur.x + _PF_DX[k], ny = cur.y + _PF_DY[k], nt = tileAt(nx, ny);
      if (nt === T.WATER || nt === T.DEEP || nt === T.VOID) { sea = true; continue; }
      if (!ownCell(nx, ny)) continue;
      const nk = nx + "," + ny;
      if (!seen.has(nk) && walkable(nx, ny) && nt !== T.BRIDGE) { seen.add(nk); q.push({ x: nx, y: ny }); }
    }
    if (sea) out.push(cur);
  }
  out.sort((p, r) => ((p.x - ox) ** 2 + (p.y - oy) ** 2) - ((r.x - ox) ** 2 + (r.y - oy) ** 2));
  return out.length ? out.slice(0, 10) : [hub];
}

function _evalCrossSeaPolyline(pts) {
  if (!pts || pts.length < 2) return null;
  const t1 = tileAt(pts[1].x, pts[1].y);
  if ((t1 !== T.WATER && t1 !== T.DEEP) || tasks.list.some(tk => !tk.done && tk.x === pts[1].x && tk.y === pts[1].y)) return null;
  let sea = 0, dig = 0, land = 0, overlap = 0;
  for (let i = 1; i < pts.length; i++) {
    const x = pts[i].x, y = pts[i].y, tt = tileAt(x, y);
    if (tt === T.WATER || tt === T.DEEP || tt === T.VOID) sea++;
    else if (walkable(x, y)) { land++; if (tt === T.BRIDGE) overlap++; }
    else if (TILE_META[tt] && TILE_META[tt].diggable) { if (++dig > 4) return null; }
    else return null;
  }
  return (sea >= 2 && sea <= 54) ? { pts, sea, score: sea * 10 + dig * 25 + overlap * 40 + land * 4 } : null;
}

function _bfsCrossSeaDetour(pA, pB) {
  const x0 = Math.min(pA.x, pB.x) - 4, x1 = Math.max(pA.x, pB.x) + 4;
  const y0 = Math.min(pA.y, pB.y) - 4, y1 = Math.max(pA.y, pB.y) + 4;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (w * h > 4900) return null;
  const dist = new Int32Array(w * h).fill(1e9), prev = new Int32Array(w * h).fill(-1);
  const sIdx = (pA.y - y0) * w + (pA.x - x0), tIdx = (pB.y - y0) * w + (pB.x - x0);
  dist[sIdx] = 0;
  const q = [sIdx];
  while (q.length) {
    let bi = 0;
    for (let i = 1; i < q.length; i++) if (dist[q[i]] < dist[q[bi]]) bi = i;
    const u = q.splice(bi, 1)[0];
    if (u === tIdx) break;
    const ux = x0 + (u % w), uy = y0 + ((u / w) | 0);
    for (let k = 0; k < 4; k++) {
      const nx = ux + _PF_DX[k], ny = uy + _PF_DY[k];
      if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
      const tt = tileAt(nx, ny);
      let sc = 0;
      if (u === sIdx) {
        if ((tt !== T.WATER && tt !== T.DEEP) || tasks.list.some(tk => !tk.done && tk.x === nx && tk.y === ny)) continue;
        sc = 2;
      } else if (tt === T.WATER || tt === T.DEEP || tt === T.VOID) sc = 2;
      else if (walkable(nx, ny)) sc = tt === T.BRIDGE ? 5 : 2;
      else if (TILE_META[tt] && TILE_META[tt].diggable) sc = 6;
      else continue;
      const v = (ny - y0) * w + (nx - x0);
      if (dist[u] + sc < dist[v]) { dist[v] = dist[u] + sc; prev[v] = u; if (!q.includes(v)) q.push(v); }
    }
  }
  if (dist[tIdx] >= 1e9) return null;
  const pts = [];
  for (let cur = tIdx; cur !== -1; cur = prev[cur]) pts.push({ x: x0 + (cur % w), y: y0 + ((cur / w) | 0) });
  pts.reverse();
  return _evalCrossSeaPolyline(pts);
}

function _routeCrossSeaPts(pA, pB) {
  const cands = [
    buildOrthoCorridorPts(pA.x, pA.y, pB.x, pB.y, 120, false),
    buildOrthoCorridorPts(pA.x, pA.y, pB.x, pB.y, 120, true),
  ];
  if (pA.x !== pB.x && pA.y !== pB.y) {
    const zPts = [{ x: pA.x, y: pA.y }];
    let cx = pA.x, cy = pA.y;
    const to = (tx, ty) => {
      while (cx !== tx) { cx += Math.sign(tx - cx); zPts.push({ x: cx, y: cy }); }
      while (cy !== ty) { cy += Math.sign(ty - cy); zPts.push({ x: cx, y: cy }); }
    };
    if (Math.abs(pB.x - pA.x) >= Math.abs(pB.y - pA.y)) {
      const mx = Math.round((pA.x + pB.x) / 2);
      to(mx, pA.y); to(mx, pB.y); to(pB.x, pB.y);
    } else {
      const my = Math.round((pA.y + pB.y) / 2);
      to(pA.x, my); to(pB.x, my); to(pB.x, pB.y);
    }
    cands.push(zPts);
  }
  let best = null;
  for (let i = 0; i < cands.length; i++) {
    const ev = _evalCrossSeaPolyline(cands[i]);
    if (ev && (!best || ev.score < best.score)) best = ev;
  }
  return best || _bfsCrossSeaDetour(pA, pB);
}

function planCrossSeaBridge(a, b, kAB) {
  const anchorsA = _coastalAnchorsOf(a, b).filter(p => walkable(p.x, p.y));
  if (!anchorsA.length) return false;
  const anchorsB = _coastalAnchorsOf(b, a);
  const candPairs = [];
  for (let i = 0; i < anchorsA.length; i++) {
    for (let j = 0; j < anchorsB.length; j++) {
      const pA = anchorsA[i], pB = anchorsB[j];
      const md = Math.abs(pA.x - pB.x) + Math.abs(pA.y - pB.y);
      if (md >= 2 && md <= 58) candPairs.push({ pA, pB, md });
    }
  }
  candPairs.sort((p, q) => p.md - q.md);
  const lim = Math.min(8, candPairs.length);
  for (let i = 0; i < lim; i++) {
    const { pA, pB, md } = candPairs[i];
    if (walkable(pB.x, pB.y)) {
      const ex = findPath(pA.x, pA.y, pB.x, pB.y);
      if (ex && ex.path && ex.path.length <= md * 2 + 14) {
        world.interBridges.add(kAB);
        return "connected";
      }
    }
    const route = _routeCrossSeaPts(pA, pB);
    if (!route) continue;
    world.interBridges.add(kAB);
    if (!world.bridges) world.bridges = [];
    world.bridges.push({
      key: kAB,
      fromName: a.name, toName: b.name,
      fromX: pA.x, fromY: pA.y, toX: pB.x, toY: pB.y,
      pts: route.pts, total: route.sea, built: 0,
      done: false, startedAt: world.time, builtAt: 0,
    });
    advanceBridgeCorridor({ pts: route.pts, idx: 1, bridgeKey: kAB, remain: route.pts.length - 1 }, pA.x, pA.y, null);
    logMsg(`工匠们着手在「${a.name}」与「${b.name}」之间修筑跨海大桥（全长 ${route.sea} 跨）。`);
    return "planned";
  }
  return false;
}

function healCrossSeaBridges() {
  const list = world.bridges;
  if (!list || !list.length) return;
  for (let i = 0; i < list.length; i++) {
    const br = list[i];
    if (!br || !br.pts || br.pts.length < 2) continue;
    syncBridgeProgress(br.key, false);
    if (br.done) continue;
    let active = null;
    for (let j = 0; j < tasks.list.length; j++) {
      const tk = tasks.list[j];
      if (!tk.done && ((tk.corridor && tk.corridor.bridgeKey === br.key) || br.pts.some(p => p.x === tk.x && p.y === tk.y))) {
        active = tk;
        break;
      }
    }
    if (active) {
      if ((active.blockedCount || 0) >= 3 &&
          (walkable(active.x + 1, active.y) || walkable(active.x - 1, active.y) ||
           walkable(active.x, active.y + 1) || walkable(active.x, active.y - 1))) {
        active.blockedCount = 0;
        bumpTaskVer();
      }
    } else {
      advanceBridgeCorridor({ pts: br.pts, idx: 1, bridgeKey: br.key, remain: br.pts.length - 1 }, br.fromX, br.fromY, null);
    }
  }
}

// ============================================================
// 深浅海双向动态演化（v0.13.0：自然潮汐淤浅/洋流台风冲深 + 人为抛石筑浅 SHOAL / 疏浚深港 DREDGE）
// ============================================================
function _seaTileProtected(x, y, allowOuterDock) {
  const lk = x + "," + y;
  if (world.ponds.has(lk) || (world.rivers && world.rivers.has(lk))) return true;
  for (let i = 0; i < world.docks.length; i++) {
    const md = Math.abs(world.docks[i].x - x) + Math.abs(world.docks[i].y - y);
    if (md <= (allowOuterDock ? 1 : 3)) return true;
  }
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nt = tileAt(x + dx, y + dy);
      if (nt === T.PIER || nt === T.PARK_GATE) return true;
    }
  }
  for (let i = 0; i < tasks.list.length; i++) {
    const tk = tasks.list[i];
    if (!tk.done && tk.x === x && tk.y === y) return true;
  }
  for (let i = 0; i < creatures.length; i++) {
    const c = creatures[i];
    if (!c.dead && c.pasture && Math.hypot(c.x - x - 0.5, c.y - y - 0.5) < 1.6) return true;
  }
  return false;
}

function _relocateWildFish(x, y) {
  const fk = x + "," + y;
  if (!world.fishStock.has(fk)) return;
  world.fishStock.delete(fk);
  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i];
    if (!c.dead && c.type === "fish" && !c.pasture && Math.hypot(c.x - x - 0.5, c.y - y - 0.5) < 1.5) {
      const refuge = findSpot(x, y, 1, 6, T.WATER);
      if (refuge) { c.x = refuge.x + 0.5; c.y = refuge.y + 0.5; }
      else creatures.splice(i, 1);
    }
  }
}

// 自然作用（零 rand 确定性 hash2）：沿岸泥沙淤积（DEEP→WATER）与外海洋流/台风冲刷加深（WATER→DEEP）
function seaMorphTick() {
  const keys = [...world.chunks.keys()];
  if (!keys.length) return;
  const slot = Math.max(1, Math.floor(world.time / (SIM.SEA_MORPH_INTERVAL || 6)));
  let morphed = 0;
  const tryCell = (x, y, salt, stormBias) => {
    if (morphed >= 6) return;
    const t = tileAt(x, y);
    if (t !== T.WATER && t !== T.DEEP) return;
    if (_seaTileProtected(x, y, false)) return;
    let landN = 0, waterN = 0, deepN = 0, voidN = 0;
    const nbs = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (let k = 0; k < 4; k++) {
      const nt = tileAt(nbs[k][0], nbs[k][1]);
      if (nt === T.VOID) voidN++;
      else if (nt === T.WATER) waterN++;
      else if (nt === T.DEEP) deepN++;
      else if (nt !== T.BRIDGE) landN++;
    }
    if (voidN > 0) return;
    const roll = hash2(x * 73 + slot * 17 + salt, y * 139 + (world.seed || 1));
    if (t === T.DEEP) {
      if ((landN >= 1 || waterN >= 3) && !stormBias && roll < (SIM.SEA_SILT_CHANCE || 0.16)) {
        setTile(x, y, T.WATER);
        world.seaSiltCount = (world.seaSiltCount || 0) + 1;
        if (hash2(x + 31, y + 67 + slot) < 0.2) world.fishStock.set(x + "," + y, 3);
        if (typeof recordSeaFlash === "function") recordSeaFlash(x, y, "shoal");
        logThrottled("潮汐挟带沿岸泥沙沉积，一处深海渊薮渐化为碧波浅滩。", 45);
        morphed++;
      }
    } else if (t === T.WATER) {
      const inStorm = stormBias || (world.storm && Math.hypot(world.storm.x - x, world.storm.y - y) < world.storm.r);
      if (inStorm && deepN >= 1 && landN <= 1 && roll < (SIM.SEA_STORM_SCOUR_CHANCE || 0.36)) {
        _relocateWildFish(x, y);
        setTile(x, y, T.DEEP);
        world.seaScourCount = (world.seaScourCount || 0) + 1;
        if (typeof recordSeaFlash === "function") recordSeaFlash(x, y, "dredge");
        logThrottled("台风巨浪掏蚀海床，一片外缘浅滩被冲刷为深海。", 45);
        morphed++;
      } else if (!inStorm && landN === 0 && (deepN >= 3 || (deepN >= 2 && waterN <= 1)) &&
                 roll < (deepN === 4 ? Math.max(0.32, SIM.SEA_SCOUR_CHANCE || 0.14) : (SIM.SEA_SCOUR_CHANCE || 0.14))) {
        _relocateWildFish(x, y);
        setTile(x, y, T.DEEP);
        world.seaScourCount = (world.seaScourCount || 0) + 1;
        if (typeof recordSeaFlash === "function") recordSeaFlash(x, y, "dredge");
        logThrottled("外海强洋流冲刷海床，一处孤悬浅滩下切为深海航槽。", 45);
        morphed++;
      }
    }
  };
  if (world.storm) {
    const sx = Math.round(world.storm.x), sy = Math.round(world.storm.y), sr = Math.max(4, Math.round(world.storm.r || 10));
    for (let k = 0; k < 12 && morphed < 3; k++) {
      const ox = Math.round((hash2(slot + k * 13, 503) * 2 - 1) * sr);
      const oy = Math.round((hash2(slot + k * 19, 607) * 2 - 1) * sr);
      if (ox * ox + oy * oy <= sr * sr) tryCell(sx + ox, sy + oy, k + 90, true);
    }
  }
  const maxM = 6;
  const nKeys = keys.length;
  const sampleChunks = Math.min(nKeys, 16);
  for (let ci = 0; ci < sampleChunks && morphed < maxM; ci++) {
    const ck = keys[(slot * 5 + ci) % nKeys];
    const ch = world.chunks.get(ck);
    if (!ch || !ch.gen) continue;
    const p = ck.indexOf(",");
    const bx = (+ck.slice(0, p)) * CHUNK, by = (+ck.slice(p + 1)) * CHUNK;
    let chunkMorphed = 0;
    for (let r = 0; r < 2 && morphed < maxM && chunkMorphed < 2; r++) {
      const ly = (slot * 2 + ((slot / nKeys) | 0) * 3 + r) & (CHUNK - 1);
      for (let c0 = 0; c0 < CHUNK && morphed < maxM && chunkMorphed < 2; c0++) {
        const lx = (c0 * 7 + slot) & (CHUNK - 1);
        const beforeM = morphed;
        tryCell(bx + lx, by + ly, ci * 64 + r * 32 + c0, false);
        if (morphed > beforeM) chunkMorphed++;
      }
    }
  }
}

// 人为海洋工程立项（零 rand 确定性扫描）：工匠疏浚码头深水航道/淘取海沙（WATER→DEEP）与抛石填渊筑浅（DEEP→WATER）
function planSeaEngineering() {
  if (world.era < 1 || world.time - _seaEngCd < 20) return;
  _seaEngCd = world.time;
  let nShoal = 0, nDredge = 0;
  for (let i = 0; i < tasks.list.length; i++) {
    const tk = tasks.list[i];
    if (tk.done || (tk.blockedCount || 0) >= 3) continue;
    if (tk.type === "SHOAL") nShoal++;
    else if (tk.type === "DREDGE") nDredge++;
  }
  const hasWalkNeighbor = (x, y) =>
    walkable(x + 1, y) || walkable(x - 1, y) || walkable(x, y + 1) || walkable(x, y - 1);

  // 1. 疏浚外港深水航道或缺沙时疏浚近岸浅海（WATER → DEEP，产沙 +3 并赋予港口出港加速）
  if (nDredge < 2) {
    for (let i = 0; i < world.docks.length && nDredge < 2; i++) {
      const dk = world.docks[i];
      if (typeof dockHasDeepChannel === "function" && dockHasDeepChannel(dk)) continue;
      let picked = null;
      for (let dy = -2; dy <= 2 && !picked; dy++) {
        for (let dx = -2; dx <= 2 && !picked; dx++) {
          if (Math.abs(dx) + Math.abs(dy) !== 2) continue;
          const wx = dk.x + dx, wy = dk.y + dy;
          if (tileAt(wx, wy) === T.WATER && !_seaTileProtected(wx, wy, true) && hasWalkNeighbor(wx, wy)) {
            picked = { x: wx, y: wy };
          }
        }
      }
      if (picked) {
        tasksAdd({ type: "DREDGE", x: picked.x, y: picked.y });
        nDredge++;
      }
    }
    if (nDredge < 1 && jointStock("sand") < 12) {
      for (let si = 0; si < world.settlements.length && nDredge < 1; si++) {
        const st = world.settlements[si];
        for (let r = 3; r <= SIM.SETTLEMENT_RADIUS + 3 && nDredge < 1; r++) {
          for (let k = 0; k < 12; k++) {
            const ang = (k / 12) * Math.PI * 2;
            const wx = Math.round(st.x + Math.cos(ang) * r), wy = Math.round(st.y + Math.sin(ang) * r);
            if (tileAt(wx, wy) !== T.WATER || _seaTileProtected(wx, wy, false) || !hasWalkNeighbor(wx, wy)) continue;
            if (tileAt(wx + 1, wy) === T.DEEP || tileAt(wx - 1, wy) === T.DEEP ||
                tileAt(wx, wy + 1) === T.DEEP || tileAt(wx, wy - 1) === T.DEEP ||
                tileAt(wx + 1, wy) === T.WATER || tileAt(wx - 1, wy) === T.WATER) {
              tasksAdd({ type: "DREDGE", x: wx, y: wy });
              nDredge++;
              break;
            }
          }
        }
      }
    }
  }

  // 2. 石材充裕时在近岸或跨海桥侧抛石筑浅（DEEP → WATER，拓展浅水渔场与造陆基底）
  if (nShoal < 2 && jointStock("stone") >= 8) {
    for (let si = 0; si < world.settlements.length && nShoal < 2; si++) {
      const st = world.settlements[si];
      let picked = null;
      for (let r = 2; r <= SIM.SETTLEMENT_RADIUS + 4 && !picked; r++) {
        for (let k = 0; k < 16; k++) {
          const ang = (k / 16) * Math.PI * 2;
          const dx = Math.round(st.x + Math.cos(ang) * r), dy = Math.round(st.y + Math.sin(ang) * r);
          if (tileAt(dx, dy) === T.DEEP && !_seaTileProtected(dx, dy, false) && hasWalkNeighbor(dx, dy)) {
            picked = { x: dx, y: dy };
            break;
          }
        }
      }
      if (picked) {
        tasksAdd({ type: "SHOAL", x: picked.x, y: picked.y });
        nShoal++;
      }
    }
  }
}
