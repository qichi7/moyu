"use strict";
// ============ 无网格连续空间自治文明模拟调度器（v1.2.0：多邦共荣 / 四海船队 / 台风洋流 / 百业调配 / 世家良缘） ============

let _plannerAcc = 0;
let _histAcc = 0;
let _breedAcc = 0;
let _jobAcc = 0;

function settlementScoreOf(s) {
  let sc = 0;
  const R = SIM.SETTLEMENT_RADIUS;
  for (let i = 0; i < world.buildings.length; i++) {
    const b = world.buildings[i];
    if (Math.hypot(b.x - s.x, b.y - s.y) <= R + 3) {
      const def = BUILDING_DEFS[b.type];
      sc += def ? (def.score || 3) : 3;
      if (b.type === "house" && (b.floors || 1) > 1) sc += (b.floors - 1) * 2;
      if (b.type === "museum" && hasHousedRelic("prosper")) sc += 10;
    }
  }
  for (let i = 0; i < world.farms.length; i++) {
    const f = world.farms[i];
    if (Math.hypot(f.cx - s.x, f.cy - s.y) <= R + 2) sc += 3;
  }
  for (let i = 0; i < world.pastures.length; i++) {
    const p = world.pastures[i];
    if (Math.hypot(p.cx - s.x, p.cy - s.y) <= R + 3) sc += 4;
  }
  return sc;
}

function addTask(type, x, y, need, job, meta) {
  if (world.tasks.some(k => !k.done && k.type === type && Math.hypot(k.x - x, k.y - y) < 2.2)) return null;
  const tk = {
    id: world.nextId++,
    type, x, y,
    progress: 0,
    need: need || 10,
    job: job || null,
    maxWorkers: type === "BRIDGE" ? 3 : 2,
    workers: [],
    done: false,
    meta: meta || {},
    createdAt: world.time,
  };
  world.tasks.push(tk);
  return tk;
}

function assignHomesContinuous() {
  const occ = new Map();
  let hasHomeless = false;
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (a.dead) continue;
    if (a.homeId) occ.set(a.homeId, (occ.get(a.homeId) || 0) + 1);
    else hasHomeless = true;
  }
  if (!hasHomeless) return;
  const houses = world.buildings.filter(b => b.type === "house" || b.type === "granary");
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (a.dead || a.homeId) continue;
    // 若已婚且伴侣已有居所，优先与伴侣共筑同居一室
    if (a.partnerId) {
      const sp = agents.find(x => x.id === a.partnerId && !x.dead && x.homeId);
      if (sp) {
        const spHouse = houses.find(h => h.id === sp.homeId);
        if (spHouse) {
          a.homeId = spHouse.id;
          a.settlementId = spHouse.settlementId;
          occ.set(spHouse.id, (occ.get(spHouse.id) || 0) + 1);
          continue;
        }
      }
    }
    let best = null, bd = Infinity;
    for (let j = 0; j < houses.length; j++) {
      const h = houses[j];
      const cap = h.granary ? 2 : (2 + (h.floors || 1));
      if ((occ.get(h.id) || 0) >= cap) continue;
      const d = Math.hypot(h.x - a.x, h.y - a.y);
      if (d < bd) { bd = d; best = h; }
    }
    if (best) {
      a.homeId = best.id;
      a.settlementId = best.settlementId;
      occ.set(best.id, (occ.get(best.id) || 0) + 1);
    }
  }
}

function completeWorldTask(tk, worker) {
  if (tk.done) return;
  tk.done = true;
  const st = (tk.meta && tk.meta.settleId && world.settlements.find(s => s.id === tk.meta.settleId)) ||
             (worker && worker.mySettlement()) || nearestSettlement(tk.x, tk.y) || world.settlements[0];
  const sk = st ? ensureStock(st) : null;

  if (tk.type === "BUILD_BLDG") {
    const bType = tk.meta.bType || "house";
    const b = addBuilding(bType, tk.x, tk.y, {
      settlementId: st ? st.id : 1,
      angle: tk.meta.seaAngle || 0,
      stone: st && st.level >= 2,
      floors: (bType === "house" && st && st.level >= 3) ? 2 : 1,
      prodT: 0,
      totalYield: 0,
    });
    if (st) connectBuildingToRoad(b, st);
    if (bType === "house") assignHomesContinuous();
    const def = BUILDING_DEFS[bType];
    if (bType !== "house") {
      logMsg(`「${st ? st.name : "聚落"}」落成自由建筑「${def ? def.name : bType}」！`, "city");
      if (bType === "market") recordEpic("first_market", "🏮", "首开四海市集", `「${st.name}」开市迎客，百货云集`, b.x, b.y);
      else if (bType === "museum") {
        recordEpic("first_museum", "🏛", "首筑文明藏品阁", `「${st.name}」筑起鎏金重檐藏品阁`, b.x, b.y);
        for (let i = 0; i < world.relics.length; i++) world.relics[i].housed = true;
      } else if (bType === "observatory") {
        recordEpic("first_obs", "🔭", "仰观星象奇观", `「${st.name}」建成浑天星象台`, b.x, b.y);
      } else if (bType === "hotspring") {
        recordEpic("first_spring", "♨️", "开辟山麓暖汤", `「${st.name}」引山泉成氤氲暖汤`, b.x, b.y);
      } else if (bType === "arena") {
        recordEpic("first_arena", "🏟", "首筑拱券斗兽场", `「${st.name}」建成恢弘石拱角斗竞技场`, b.x, b.y);
      } else if (bType === "quarry") {
        recordEpic("first_quarry", "⛏", "开辟山麓采石场", `「${st.name}」依山开石源源供给青石`, b.x, b.y);
      }
    }
    emit("build", { x: b.x, y: b.y, bType });
  } else if (tk.type === "POLY_FARM") {
    const fm = createPolygonFarm(tk.x, tk.y, tk.meta.crop || "grain", st ? st.id : 1);
    if (fm && st) {
      connectFarmToRoad(fm, st);
      logThrottled(`农夫顺应地势等高线，在 (${Math.round(fm.cx)},${Math.round(fm.cy)}) 开辟出一片不规则有机${fm.crop === "coffee" ? "咖啡园" : "田畴"}。`, 22, "city");
    }
    emit("farm", { x: tk.x, y: tk.y });
  } else if (tk.type === "POLY_PASTURE") {
    const ps = createPolygonPasture(tk.x, tk.y, st ? st.id : 1);
    if (ps) {
      if (st) connectSiteToRoadNetwork(ps.gatePos.x, ps.gatePos.y, st, 15.0);
      let added = 0;
      for (let i = 0; i < creatures.length && added < 3; i++) {
        const c = creatures[i];
        if (!c.dead && !c.pastureId && !c.tamed && !c.riddenBy &&
            (c.type === "cow" || c.type === "goat" || c.type === "alpaca") &&
            arePointsLandConnected(c.x, c.y, ps.cx, ps.cy)) {
          c.pastureId = ps.id;
          c.x = ps.cx + (added - 1) * 0.55;
          c.y = ps.cy;
          added++;
        }
      }
      while (added < 2) {
        const c0 = spawnCreature(ps.cx + (added - 0.5) * 0.55, ps.cy, added === 0 ? "cow" : "goat");
        c0.pastureId = ps.id;
        added++;
      }
      logMsg(`「${st ? st.name : "聚落"}」顺坡围起多边形木栏牧场，牛羊可经牧门自由散养。`, "city");
      emit("farm", { x: ps.cx, y: ps.cy });
    }
  } else if (tk.type === "DIG_POND") {
    const rx = 1.55 + hash2(tk.id, 11) * 0.45;
    const ry = 1.25 + hash2(tk.id, 13) * 0.40;
    world.ponds.push({
      id: world.nextId++,
      x: tk.x, y: tk.y,
      rx, ry,
      rot: hash2(tk.id, 17) * Math.PI,
    });
    const pad = Math.max(rx, ry) + 0.6;
    markTerrainDirtyRect(tk.x - pad, tk.y - pad, tk.x + pad, tk.y + pad);
    for (let i = 0; i < world.farms.length; i++) {
      const f = world.farms[i];
      if (!f.irrigated) f.irrigated = hasFreshWaterNear(f.cx, f.cy, 8.5);
    }
    logThrottled("营造匠引泉凿池，一汪碧绿有机水塘润泽四方田畴。", 35, "city");
    emit("pond-done", { x: tk.x, y: tk.y });
  } else if (tk.type === "PLANT") {
    const treeKind = tk.meta.treeKind || (hash2(tk.id, 311) < 0.18 ? "fruit" : hash2(tk.id, 313) < 0.36 ? "bamboo" : "tree");
    if (!world.bldgHash.hasOverlap(tk.x, tk.y, 0.55, 0.35) && terrainKindAt(tk.x, tk.y) === "meadow") {
      addProp(treeKind, tk.x, tk.y, 0.52, 3);
      world.replantCount = (world.replantCount || 0) + 1;
      logThrottled("林人培土植下翠绿新苗，群岛林海郁郁葱葱生生不息。", 38, "eco");
    }
    emit("farm", { x: tk.x, y: tk.y });
  } else if (tk.type === "CHOP" || tk.type === "MINE" || tk.type === "FORAGE" || tk.type === "FISH") {
    const pr = tk.meta.prop;
    const bonus = (worker && worker.hasJobTool && worker.hasJobTool()) ? 1 : 0;
    if (pr && !pr.depleted) {
      if (tk.type === "CHOP") {
        pr.depleted = true;
        world.propHash.remove(pr);
        if (worker) worker._setCarry("wood", (pr.kind === "bamboo" ? 4 : 6) + bonus);
      } else if (tk.type === "MINE") {
        if (pr.kind === "rock") { pr.depleted = true; world.propHash.remove(pr); }
        if (worker) worker._setCarry("stone", (pr.kind === "cave" ? 9 : 6) + bonus);
      } else if (tk.type === "FORAGE") {
        pr.stock = Math.max(0, (pr.stock || 1) - 1);
        if (worker) worker._setCarry("food", 4 + bonus);
      } else if (tk.type === "FISH") {
        if (worker) worker._setCarry("food", 5 + bonus);
      }
    } else if (worker) {
      worker._setCarry(tk.type === "CHOP" ? "wood" : tk.type === "MINE" ? "stone" : "food", 4 + bonus);
    }
  } else if (tk.type === "CRAFT_DRINK") {
    if (sk) {
      const kind = tk.meta.drink || "beer";
      if (kind === "beer" && sk.food >= 2) { sk.food -= 2; sk.beer = (sk.beer || 0) + 2; }
      else if (kind === "juice" && sk.food >= 1) { sk.food -= 1; sk.juice = (sk.juice || 0) + 2; }
      else if (kind === "coffee" && (sk.beans || 0) >= 1) { sk.beans -= 1; sk.coffee = (sk.coffee || 0) + 2; }
      else sk.water = (sk.water || 0) + 4;
    }
  } else if (tk.type === "BRIDGE") {
    const br = tk.meta.bridge;
    if (br) {
      br.progress = br.need;
      br.done = true;
      connectSiteToRoadNetwork(br.x1, br.y1, st, 24);
      logMsg(`跨海飞虹！连接「${br.fromName}」与「${br.toName}」的自由角度跨海木石拱桥合龙贯通！`, "city");
      recordEpic("first_bridge", "🌉", "跨海飞虹合龙", `首座任意角度跨海拱桥连通「${br.fromName}」与「${br.toName}」`, (br.x1 + br.x2) * 0.5, (br.y1 + br.y2) * 0.5);
      if (tk.meta.islB && !tk.meta.islB.settled) {
        const newSt = foundSettlementOnIsland(tk.meta.islB, worker ? worker.name : "先驱工匠");
        if (newSt) connectSiteToRoadNetwork(br.x2, br.y2, newSt, 22);
      }
      emit("bridge-done", { x: (br.x1 + br.x2) * 0.5, y: (br.y1 + br.y2) * 0.5 });
    }
  } else if (tk.type === "EARTHWORK") {
    const isShoal = tk.meta.mode === "shoal";
    const ex = tk.meta.tx !== undefined ? tk.meta.tx : tk.x;
    const ey = tk.meta.ty !== undefined ? tk.meta.ty : tk.y;
    if (isShoal && sk && (sk.sand || 0) >= 3) sk.sand -= 3;
    addEarthwork(ex, ey, 2.7, isShoal ? 0.11 : -0.09);
    if (!isShoal && worker) worker._setCarry("sand", 3);
    if (isShoal) {
      recordEpic("first_shoal", "🏝", "沧海填滩造陆", `工匠运沙填礁，连续海床隆起化作新月暖滩`, ex, ey);
    }
    logThrottled(isShoal
      ? "工匠运沙向近岸浅礁抛石筑滩，连续海床平滑隆起化作新月沃土。"
      : "工匠疏浚港湾外海航槽，深水良港令出港船队航速倍增。", 38, "city");
    emit("build", { x: ex, y: ey, bType: "earthwork" });
  } else if (tk.type === "SURVEY") {
    const ruin = tk.meta.ruin;
    if (ruin) {
      ruin.surveyed = (ruin.surveyed || 0) + 1;
      const unhousedCat = RELIC_CATALOG.find(rc => !world.relics.some(r => r.catId === rc.id));
      if (unhousedCat) {
        const hasMus = world.buildings.some(b => b.type === "museum");
        const rel = {
          id: world.nextId++,
          catId: unhousedCat.id,
          icon: unhousedCat.icon,
          name: unhousedCat.name,
          blessing: unhousedCat.blessing,
          bonusKey: unhousedCat.bonusKey,
          city: st ? st.name : "主城",
          housed: hasMus,
          foundAt: world.time,
        };
        world.relics.push(rel);
        logMsg(`考古奇遇！${worker ? worker.name : "探险家"}在古迹秘境出土传世至宝「${rel.icon}${rel.name}」！`, "explore");
        recordEpic("relic_" + rel.catId, rel.icon, `出土${rel.name}`, rel.blessing, ruin.x, ruin.y);
        emit("relic", { x: ruin.x, y: ruin.y });
      } else if (worker) {
        worker.skill = Math.min(1, worker.skill + 0.18);
        worker.mood = 100;
        logMsg(`${worker.name} 在古迹石壁破译上古百工图谱，技艺顿悟精进！`, "explore");
      }
    }
  }
}

function foundSettlementOnIsland(isl, founderName) {
  if (isl.settled) return null;
  isl.settled = true;
  isl.named = true;
  isl.discovered = true;
  if (!isl.name) isl.name = uniqueCityName();
  revealLens(isl.x, isl.y, isl.r + 9);
  carveContinuousRiver(isl);
  populateIslandEcology(isl);

  let cx = isl.x, cy = isl.y;
  const spot = findOrganicSite(isl.x, isl.y, 0.5, isl.r * 0.55, 1.1, (px, py) => terrainKindAt(px, py) === "meadow");
  if (spot) { cx = spot.x; cy = spot.y; }

  const st = {
    id: world.nextId++,
    name: isl.name,
    x: cx, y: cy,
    level: 0,
    islandId: isl.id,
    stock: { food: 30, wood: 16, stone: 10, sand: 5, water: 12, juice: 0, beer: 0, coffee: 0, beans: 0 },
    builtAt: world.time,
  };
  world.settlements.push(st);
  const g = addBuilding("granary", cx, cy, { settlementId: st.id, granary: true });
  connectBuildingToRoad(g, st);

  // 新岛伴生原住民或先驱定居者（遵循群岛生态承载上限，防止百倍速长程演化人口无限膨胀）
  const liveCnt = agents.filter(a => !a.dead).length;
  const spawnCnt = liveCnt < 78 ? 2 : liveCnt < 84 ? 1 : 0;
  for (let i = 0; i < spawnCnt; i++) {
    const pt = snapToWalkable(cx + (i === 0 ? -1.1 : 1.1), cy + 0.8, cx, cy) || { x: cx, y: cy };
    spawnAgent(pt.x, pt.y, { settlementId: st.id, native: true, sex: i === 0 ? "f" : "m" });
  }
  assignHomesContinuous();
  logMsg(`${founderName || "远航先驱"}登岸开辟新邦，将其命名为「${st.name}」！`, "explore");
  recordEpic("settle_" + st.id, "🏝", `开辟新邦「${st.name}」`, `${founderName || "远航先驱"}跨海拓土建立新聚落`, cx, cy);
  emit("expand", { x: cx, y: cy });
  return st;
}

function _findDockWaterAnchor(dock) {
  const ang = dock.angle || 0;
  for (const dist of [2.1, 2.8, 3.6, 4.5, 5.5]) {
    const sx = dock.x + Math.cos(ang) * dist;
    const sy = dock.y + Math.sin(ang) * dist;
    if (rawElevationAt(sx, sy) < ELEV.WATER_MAX - 0.004) return { x: sx, y: sy, ang };
  }
  for (const rad of [2.8, 4.4]) {
    for (let k = 0; k < 12; k++) {
      const a = ang + (k / 12) * Math.PI * 2;
      const sx = dock.x + Math.cos(a) * rad, sy = dock.y + Math.sin(a) * rad;
      if (rawElevationAt(sx, sy) < ELEV.WATER_MAX - 0.004) return { x: sx, y: sy, ang: a };
    }
  }
  return null;
}

function launchExplorerShip(dock, sailor) {
  const anchor = _findDockWaterAnchor(dock);
  if (!anchor) return null;
  sailor.dismount();
  sailor._leaveTask();
  sailor.state = "voyage";
  const sh = {
    id: world.nextId++,
    kind: "ship",
    x: anchor.x, y: anchor.y,
    ang: anchor.ang,
    state: "sailing",
    sailor,
    homeX: anchor.x, homeY: anchor.y,
    settleId: dock.settlementId || sailor.settlementId,
    prov: 42,
    dist: 0,
    revealCd: 0,
  };
  sailor.x = anchor.x; sailor.y = anchor.y;
  world.ships.push(sh);
  logMsg(`航海家 ${sailor.name} 自码头扬帆入海，驶向无垠星渊！`, "explore");
  emit("ship-launch", { x: anchor.x, y: anchor.y });
  return sh;
}

function launchFishingBoat(dock, sailor) {
  const anchor = _findDockWaterAnchor(dock);
  if (!anchor) return null;
  const sx = anchor.x, sy = anchor.y;
  // 优先寻觅 8~26 米内的近海丰饶鱼群点，否则驶向深水渔场
  let toX = sx + Math.cos(anchor.ang) * 13, toY = sy + Math.sin(anchor.ang) * 13;
  let foundSpot = null;
  const spots = world.propHash.queryRadius(sx, sy, 26, p => !p.depleted && p.kind === "fish_spot");
  for (let i = 0; i < spots.length; i++) {
    const sp = spots[i];
    const d = Math.hypot(sp.x - sx, sp.y - sy);
    if (d >= 5.5 && rawElevationAt(sp.x, sp.y) < ELEV.WATER_MAX - 0.006) {
      foundSpot = sp;
      toX = sp.x; toY = sp.y;
      break;
    }
  }
  if (!foundSpot) {
    let validWater = false;
    for (const dist of [15, 11, 8, 5.5]) {
      for (const off of [0, 0.4, -0.4, 0.85, -0.85]) {
        const px = sx + Math.cos(anchor.ang + off) * dist;
        const py = sy + Math.sin(anchor.ang + off) * dist;
        if (rawElevationAt(px, py) < ELEV.WATER_MAX - 0.008) {
          toX = px; toY = py; validWater = true; break;
        }
      }
      if (validWater) break;
    }
    if (!validWater) return null;
  }

  sailor.dismount();
  sailor._leaveTask();
  sailor.state = "voyage";
  sailor.x = sx; sailor.y = sy;
  const sh = {
    id: world.nextId++,
    kind: "boat",
    boat: true,
    x: sx, y: sy,
    ang: Math.atan2(toY - sy, toX - sx),
    state: "outbound",
    sailor,
    homeX: sx, homeY: sy,
    toX, toY,
    settleId: dock.settlementId || sailor.settlementId,
    hold: 0,
    fishT: 0,
    dist: 0,
    revealCd: 0,
  };
  world.ships.push(sh);
  logThrottled(`渔民 ${sailor.name} 解缆驾轻舟出海，顺潮驶向碧波渔场撒网。`, 36, "eco");
  emit("ship-launch", { x: sx, y: sy });
  return sh;
}

function dispatchRescueShip(strandedShip) {
  if (!strandedShip || strandedShip.dead) return null;
  if (world.ships.some(s => s.kind === "rescue" && s.targetShipId === strandedShip.id)) return null;

  let bestSt = null, bestHarbor = null, bd = Infinity;
  for (let i = 0; i < world.settlements.length; i++) {
    const st = world.settlements[i];
    const hw = _findSettlementHarborWater(st, strandedShip.x, strandedShip.y);
    if (!hw) continue;
    const d = Math.hypot(hw.x - strandedShip.x, hw.y - strandedShip.y);
    if (d < bd) { bd = d; bestSt = st; bestHarbor = hw; }
  }
  if (!bestHarbor) return null;

  const rShip = {
    id: world.nextId++,
    kind: "rescue",
    rescue: true,
    state: "outbound",
    x: bestHarbor.x, y: bestHarbor.y,
    homeX: bestHarbor.x, homeY: bestHarbor.y,
    toX: strandedShip.x, toY: strandedShip.y,
    targetShipId: strandedShip.id,
    settleId: bestSt ? bestSt.id : 1,
    ang: Math.atan2(strandedShip.y - bestHarbor.y, strandedShip.x - bestHarbor.x),
    prov: SIM.RESCUE_PROV_GIFT || 28,
    dist: 0,
    revealCd: 0,
  };
  world.ships.push(rShip);
  logMsg(`沧海驰援！「${bestSt ? bestSt.name : "母港"}」升起赤红救援帆，火速驰援远洋受困的 ${strandedShip.sailor ? strandedShip.sailor.name : "探索船"}！`, "explore");
  emit("ship-launch", { x: bestHarbor.x, y: bestHarbor.y });
  return rShip;
}

function _stepShipAlongWater(sh, wantAng, step, dt, useCurrent) {
  const cur = (useCurrent && typeof oceanCurrentAt === "function") ? oceanCurrentAt(sh.x, sh.y) : null;
  const cx = cur ? cur.vx * 0.36 * dt : 0;
  const cy = cur ? cur.vy * 0.36 * dt : 0;
  const offsets = [0, 0.45, -0.45, 0.92, -0.92, 1.45, -1.45, 2.1, -2.1];
  for (let i = 0; i < offsets.length; i++) {
    const ta = wantAng + offsets[i];
    const tx = sh.x + Math.cos(ta) * step + (i === 0 ? cx : 0);
    const ty = sh.y + Math.sin(ta) * step + (i === 0 ? cy : 0);
    if (rawElevationAt(tx, ty) < ELEV.WATER_MAX - 0.002) {
      sh.x = tx;
      sh.y = ty;
      sh.ang = ta;
      sh.dist = (sh.dist || 0) + step;
      if (sh.sailor) { sh.sailor.x = tx; sh.sailor.y = ty; }
      return true;
    }
  }
  return false;
}

function _disembarkSailor(sh, nearX, nearY) {
  if (!sh.sailor || sh.sailor.dead) return;
  const st = (sh.settleId && world.settlements.find(s => s.id === sh.settleId)) ||
             nearestSettlement(nearX, nearY) || world.settlements[0];
  const landPt = snapToWalkable(nearX, nearY, st ? st.x : nearX, st ? st.y : nearY) ||
                 (st ? { x: st.x, y: st.y } : { x: 0, y: 0 });
  sh.sailor.x = landPt.x;
  sh.sailor.y = landPt.y;
  sh.sailor.state = "idle";
}

function tickShipsAndFleet(dt) {
  const relicFast = hasHousedRelic("shipSpeed") ? 1.10 : 1.0;
  for (let i = world.ships.length - 1; i >= 0; i--) {
    const sh = world.ships[i];
    // 灯塔、北冥鲲鹏与跃波海豚伴航提速加成
    let navMul = relicFast;
    for (let j = 0; j < world.buildings.length; j++) {
      const b = world.buildings[j];
      if (b.type === "lighthouse" && Math.hypot(b.x - sh.x, b.y - sh.y) <= 32) { navMul *= 1.18; break; }
    }
    let hasKunpeng = false, hasDolphin = false;
    for (let j = 0; j < creatures.length; j++) {
      const c = creatures[j];
      if (c.dead) continue;
      if (!hasKunpeng && c.type === "kunpeng" && Math.hypot(c.x - sh.x, c.y - sh.y) <= 24) { navMul *= 1.22; hasKunpeng = true; }
      else if (!hasDolphin && c.type === "dolphin" && Math.hypot(c.x - sh.x, c.y - sh.y) <= 5.5) { navMul *= 1.08; hasDolphin = true; }
      if (hasKunpeng && hasDolphin) break;
    }
    const inStorm = world.storm && Math.hypot(world.storm.x - sh.x, world.storm.y - sh.y) <= world.storm.r;
    if (inStorm && sh.kind !== "rescue") navMul *= 0.62;

    // ---- A. 城际多品类双向海贸商船 ----
    if (sh.trade || sh.kind === "merchant") {
      const dx = sh.toX - sh.x, dy = sh.toY - sh.y;
      const d = Math.hypot(dx, dy);
      const wantAng = Math.atan2(dy, dx);
      const step = SIM.SHIP_SPEED * 0.92 * navMul * dt;
      if (d <= step + 2.2 || (sh.dist || 0) > 320) {
        const dstS = world.settlements.find(s => s.id === sh.toSettleId);
        const srcS = sh.fromSettleId ? world.settlements.find(s => s.id === sh.fromSettleId) : null;
        if (dstS) {
          const sk = ensureStock(dstS);
          const item = sh.cargoItem || "food";
          sk[item] = (sk[item] || 0) + (sh.cargoAmt || 12);
          if (srcS && sh.returnItem && sh.returnAmt) {
            const srcSk = ensureStock(srcS);
            srcSk[sh.returnItem] = (srcSk[sh.returnItem] || 0) + sh.returnAmt;
          }
          world.tradeCount++;
          const cNm = (typeof ITEM_NAMES !== "undefined" && ITEM_NAMES[item]) || item;
          logThrottled(`红白海贸商船抵达「${dstS.name}」港湾，卸下 ${sh.cargoAmt} 份${cNm}，互通有无百业俱兴。`, 34, "explore");
          emit("trade-arrive", { x: sh.x, y: sh.y });
        }
        sh.dead = true;
        world.ships.splice(i, 1);
      } else {
        const moved = _stepShipAlongWater(sh, wantAng, step, dt, true);
        if (!moved) {
          const dstS = world.settlements.find(s => s.id === sh.toSettleId);
          if (dstS && Math.hypot(dstS.x - sh.x, dstS.y - sh.y) <= 24) {
            const sk = ensureStock(dstS);
            const item = sh.cargoItem || "food";
            sk[item] = (sk[item] || 0) + (sh.cargoAmt || 12);
            world.tradeCount++;
            emit("trade-arrive", { x: sh.x, y: sh.y });
          }
          sh.dead = true;
          world.ships.splice(i, 1);
          continue;
        }
        sh.revealCd = (sh.revealCd || 0) - dt;
        if (sh.revealCd <= 0) { sh.revealCd = 1.8; revealLens(sh.x, sh.y, 12); }
      }
      continue;
    }

    // ---- B. 近海撒网捕鱼轻舟（kind: "boat"） ----
    if (sh.kind === "boat" || sh.boat) {
      if (world.storm && sh.state !== "return" &&
          Math.hypot(world.storm.x - sh.x, world.storm.y - sh.y) <= world.storm.r + 7) {
        sh.state = "return";
      }
      const step = (SIM.BOAT_SPEED || 3.1) * navMul * dt;
      if (sh.state === "outbound") {
        const dx = sh.toX - sh.x, dy = sh.toY - sh.y;
        const d = Math.hypot(dx, dy);
        if (d <= step + 1.4 || sh.dist >= (SIM.BOAT_MAX_DIST || 30)) {
          sh.state = "fishing";
          sh.fishT = 4.2;
          revealLens(sh.x, sh.y, 10);
        } else if (!_stepShipAlongWater(sh, Math.atan2(dy, dx), step, dt, true)) {
          sh.state = "fishing";
          sh.fishT = 3.2;
        }
      } else if (sh.state === "fishing") {
        sh.fishT -= dt;
        if (sh.sailor) { sh.sailor.x = sh.x; sh.sailor.y = sh.y; }
        if (sh.fishT <= 0) {
          const toolAdd = (sh.sailor && sh.sailor.hasJobTool && sh.sailor.hasJobTool()) ? 3 : 0;
          sh.hold = (SIM.BOAT_CATCH || 11) + randInt(0, 3) + toolAdd;
          if (rand() < 0.14 && sh.sailor) {
            sh.sailor.mood = 100;
            sh.hold += 3;
            logThrottled(`渔民 ${sh.sailor.name} 在碧波海湾一网捞起珍稀冰蓝月光鱼与肥美银鳞群，满载欢歌归港！`, 48, "eco");
          }
          sh.state = "return";
        }
      } else {
        const dx = sh.homeX - sh.x, dy = sh.homeY - sh.y;
        const d = Math.hypot(dx, dy);
        const moved = d > step + 1.8 ? _stepShipAlongWater(sh, Math.atan2(dy, dx), step, dt, false) : false;
        if (d <= step + 1.8 || !moved || sh.dist > 85) {
          const st = (sh.settleId && world.settlements.find(s => s.id === sh.settleId)) ||
                     nearestSettlement(sh.homeX, sh.homeY) || world.settlements[0];
          if (st && sh.hold > 0) {
            ensureStock(st).food += sh.hold;
            world.fishCatchCount = (world.fishCatchCount || 0) + 1;
          }
          _disembarkSailor(sh, sh.homeX, sh.homeY);
          sh.dead = true;
          world.ships.splice(i, 1);
        }
      }
      continue;
    }

    // ---- C. 赤帆沧海救援船（kind: "rescue"） ----
    if (sh.kind === "rescue" || sh.rescue) {
      const step = SIM.SHIP_SPEED * (SIM.RESCUE_SPEED_MUL || 1.32) * navMul * dt;
      const target = sh.targetShipId ? world.ships.find(s => s.id === sh.targetShipId && !s.dead && s.state === "stranded") : null;
      if (sh.state === "outbound") {
        if (!target) {
          sh.state = "return";
        } else {
          sh.toX = target.x; sh.toY = target.y;
          const dx = target.x - sh.x, dy = target.y - sh.y;
          const d = Math.hypot(dx, dy);
          if (d <= step + 2.8) {
            target.prov = SIM.RESCUE_PROV_GIFT || 28;
            target.state = "return";
            target.strandedT = 0;
            if (target.sailor && !target.sailor.dead) {
              target.sailor.hunger = 100;
              target.sailor.thirst = 100;
              target.sailor.mood = 100;
            }
            world.rescueCount = (world.rescueCount || 0) + 1;
            logMsg(`救援成功！赤帆救援船在远洋 (${Math.round(target.x)},${Math.round(target.y)}) 接应受困帆船，补足淡水干粮护送返航！`, "explore");
            recordEpic("first_rescue", "🛟", "沧海孤帆驰援", `赤帆救援船远赴重洋成功接应受困航海家`, target.x, target.y);
            emit("trade-arrive", { x: target.x, y: target.y });
            sh.state = "return";
          } else if (!_stepShipAlongWater(sh, Math.atan2(dy, dx), step, dt, false) || sh.dist > 360) {
            // 极端礁盘阻隔保底：隔海投送补给桶完成救援
            if (d <= 16 || sh.dist > 360) {
              target.prov = SIM.RESCUE_PROV_GIFT || 28;
              target.state = "return";
              world.rescueCount = (world.rescueCount || 0) + 1;
            }
            sh.state = "return";
          }
        }
      } else {
        const dx = sh.homeX - sh.x, dy = sh.homeY - sh.y;
        const d = Math.hypot(dx, dy);
        if (d <= step + 2.2 || !_stepShipAlongWater(sh, Math.atan2(dy, dx), step, dt, false) || sh.dist > 480) {
          sh.dead = true;
          world.ships.splice(i, 1);
        }
      }
      continue;
    }

    // ---- D. 远洋探索卡拉维尔帆船（含断粮受困求救状态） ----
    if (sh.state === "stranded") {
      sh.strandedT = (sh.strandedT || 0) + dt;
      if (sh.sailor) { sh.sailor.x = sh.x; sh.sailor.y = sh.y; }
      if (((world.time | 0) & 7) === 0) dispatchRescueShip(sh);
      if (sh.strandedT > 85) {
        // 超时顺风自救保底，确保任何海况下水手绝不永久滞留海上
        sh.prov = 16;
        sh.state = "return";
      }
      continue;
    }

    sh.ang += (hash2((sh.id * 17 + (world.time * 2 | 0)), 733) - 0.5) * 0.55 * dt;
    if (sh.state === "return") {
      sh.ang = Math.atan2(sh.homeY - sh.y, sh.homeX - sh.x);
    }
    const step = SIM.SHIP_SPEED * navMul * dt;
    const cur = typeof oceanCurrentAt === "function" ? oceanCurrentAt(sh.x, sh.y) : null;
    const cx = (cur && sh.state === "sailing") ? cur.vx * 0.34 * dt : 0;
    const cy = (cur && sh.state === "sailing") ? cur.vy * 0.34 * dt : 0;
    const nx = sh.x + Math.cos(sh.ang) * step + cx;
    const ny = sh.y + Math.sin(sh.ang) * step + cy;
    sh.prov -= 0.14 * dt;

    sh.revealCd = (sh.revealCd || 0) - dt;
    if (sh.revealCd <= 0) {
      sh.revealCd = 1.2;
      const compassAdd = (sh.sailor && sh.sailor.tools && sh.sailor.tools.includes("compass")) ? 2.5 : 0;
      revealLens(sh.x, sh.y, 16 + (hasHousedRelic("reveal") ? 3 : 0) + compassAdd);
    }

    if (sh.prov <= 0 && rawElevationAt(sh.x, sh.y) < ELEV.WATER_MAX - 0.008 &&
        Math.hypot(sh.x - sh.homeX, sh.y - sh.homeY) > 9) {
      sh.prov = 0;
      sh.state = "stranded";
      sh.strandedT = 0;
      logMsg(`远洋警讯！${sh.sailor ? sh.sailor.name : "航海家"}的探索帆船在 (${Math.round(sh.x)},${Math.round(sh.y)}) 淡水耗尽抛锚待援！`, "explore");
      dispatchRescueShip(sh);
      continue;
    }

    const e = rawElevationAt(nx, ny);
    if (e >= ELEV.WATER_MAX) {
      const hitIsl = islandOfPoint(nx, ny) || world.islands.find(isl => Math.hypot(isl.x - nx, isl.y - ny) <= isl.r * 1.38 + 8);
      if (hitIsl && !hitIsl.settled && sh.dist > 12 && world.settlements.length < 10) {
        const st = foundSettlementOnIsland(hitIsl, sh.sailor ? sh.sailor.name : "航海家");
        if (sh.sailor && !sh.sailor.dead) {
          const landPt = snapToWalkable(nx, ny, sh.x, sh.y) || { x: st ? st.x : hitIsl.x, y: st ? st.y : hitIsl.y };
          sh.sailor.x = landPt.x; sh.sailor.y = landPt.y;
          sh.sailor.state = "idle";
          if (st) sh.sailor.settlementId = st.id;
        }
        sh.dead = true;
        world.ships.splice(i, 1);
        continue;
      } else if (hitIsl && !hitIsl.settled && sh.dist > 12) {
        // 群岛十邦格局既定后，远航帆船勘绘外岛海图并顺风返航
        revealLens(hitIsl.x, hitIsl.y, hitIsl.r + 8);
        sh.state = "return";
        sh.ang += Math.PI * 0.85;
        continue;
      }
      if (sh.state === "return" || sh.dist > 26 || sh.prov <= 0) {
        _disembarkSailor(sh, nx, ny);
        sh.dead = true;
        world.ships.splice(i, 1);
        continue;
      }
      sh.ang += Math.PI * 0.65;
    } else {
      sh.x = nx;
      sh.y = ny;
      sh.dist += step;
      if (sh.sailor) { sh.sailor.x = nx; sh.sailor.y = ny; }
    }
    if (sh.state === "sailing" && (sh.prov < 14 || sh.dist > SIM.SHIP_MAX_DIST)) {
      sh.state = "return";
    }
  }
}

function tickFarmsPasturesAndProps(dt) {
  const curSeason = seasonOf(world.time);
  const seasonMul = curSeason === "spring" ? 1.14 : curSeason === "autumn" ? 1.18 : curSeason === "winter" ? 0.86 : 1.05;
  const festMul = (world.festival && world.festival.kind === "spring") ? 1.15 : 1.0;
  const relicMul = hasHousedRelic("farm") ? 1.12 : 1.0;

  for (let i = 0; i < world.farms.length; i++) {
    const f = world.farms[i];
    if (f.flash > 0) f.flash = Math.max(0, f.flash - dt);
    const dragonNear = creatures.some(c => !c.dead && c.type === "azure_dragon" && Math.hypot(c.x - f.cx, c.y - f.cy) <= 14);
    const stormWet = world.storm && Math.hypot(world.storm.x - f.cx, world.storm.y - f.cy) <= world.storm.r + 4;
    if (stormWet && !f.irrigated) f.irrigated = true;
    if (!f.irrigated && !world.rain && !dragonNear && !stormWet) {
      if (((world.time | 0) & 7) === 0) f.irrigated = hasFreshWaterNear(f.cx, f.cy, 8.5);
      if (!f.irrigated) continue;
    }
    const wmNear = world.buildings.some(b => b.type === "windmill" && Math.hypot(b.x - f.cx, b.y - f.cy) <= 9.5);
    const matTime = f.crop === "coffee" ? SIM.COFFEE_MATURITY : SIM.FARM_MATURITY;
    const rate = seasonMul * festMul * relicMul * (wmNear ? 1.22 : 1.0) * (dragonNear ? 1.25 : 1.0);
    f.maturity += (dt / matTime) * rate;
    if (f.maturity >= 1.0) {
      f.maturity -= 1.0;
      f.flash = 0.65;
      const st = world.settlements.find(s => s.id === f.settlementId) || nearestSettlement(f.cx, f.cy) || world.settlements[0];
      if (st) {
        const sk = ensureStock(st);
        if (f.crop === "coffee") sk.beans = (sk.beans || 0) + SIM.COFFEE_YIELD;
        else sk.food = (sk.food || 0) + SIM.FARM_YIELD + (wmNear ? 1 : 0);
      }
    }
  }

  for (let i = 0; i < world.pastures.length; i++) {
    const p = world.pastures[i];
    p.prodT = (p.prodT || 0) + dt;
    if (p.prodT >= 55) {
      p.prodT = 0;
      const herd = creatures.filter(c => !c.dead && c.pastureId === p.id).length;
      if (herd > 0) {
        const st = world.settlements.find(s => s.id === p.settlementId) || world.settlements[0];
        if (st) ensureStock(st).food += Math.min(6, herd * 2);
      }
    }
  }

  // 山麓采石场与河湾筛沙场持续产出青石与细沙（采石工在旁督工时提速 ×1.45）
  const qInterval = SIM.QUARRY_INTERVAL || 46;
  for (let i = 0; i < world.buildings.length; i++) {
    const b = world.buildings[i];
    if (b.type !== "quarry" && b.type !== "sandpit") continue;
    const minerNear = agents.some(a => !a.dead && a.job === "miner" && Math.hypot(a.x - b.x, a.y - b.y) <= 6.5);
    b.prodT = (b.prodT || 0) + dt * (minerNear ? 1.45 : 1.0);
    if (b.prodT >= qInterval) {
      b.prodT -= qInterval;
      const st = world.settlements.find(s => s.id === b.settlementId) || nearestSettlement(b.x, b.y) || world.settlements[0];
      if (st) {
        const sk = ensureStock(st);
        if (b.type === "quarry") sk.stone = (sk.stone || 0) + 3;
        else sk.sand = (sk.sand || 0) + 3;
        b.totalYield = (b.totalYield || 0) + 3;
      }
    }
  }

  // 浆果果树与鱼群自然再生
  for (let i = 0; i < world.props.length; i++) {
    const pr = world.props[i];
    if (pr.depleted || pr.stock >= pr.maxStock) continue;
    pr.regenT += dt;
    if (pr.regenT >= 45) { pr.regenT = 0; pr.stock++; }
  }
}

function tickSkyAndFestivals(dt) {
  const t = world.time;
  const tod = world.timeOfDay;
  const isNight = tod > SIM.NIGHT_START || tod < SIM.NIGHT_END;
  const curSeason = seasonOf(t);

  // 远洋螺旋热带台风（夏秋偶发生成于外海，沿连续轨迹掠过群岛后自然消散）
  if (world.storm) {
    world.storm.x += (world.storm.vx || 0) * dt;
    world.storm.y += (world.storm.vy || 0) * dt;
    if (t - world.storm.t0 > world.storm.dur) {
      world.storm = null;
      logThrottled("沧溟台风渐次消散，云开雾霁，近海渔舟重返碧波。", 60, "eco");
    }
  } else if ((curSeason === "summer" || curSeason === "autumn") && world.era >= 1 &&
             hash2((t * 0.25) | 0, 7523) < 0.0022 * dt * 4) {
    const ang = hash2((t | 0), 7529) * Math.PI * 2;
    const dist = 28 + hash2((t | 0), 7537) * 14;
    const sx = Math.cos(ang) * dist, sy = Math.sin(ang) * dist;
    if (rawElevationAt(sx, sy) < ELEV.WATER_MAX - 0.03) {
      const driftAng = ang + Math.PI * (0.78 + (hash2((t | 0), 7541) - 0.5) * 0.42);
      const spd = SIM.TYPHOON_SPEED || 1.35;
      world.storm = {
        x: sx, y: sy,
        vx: Math.cos(driftAng) * spd,
        vy: Math.sin(driftAng) * spd,
        r: SIM.TYPHOON_RADIUS || 13.5,
        t0: t,
        dur: 32,
      };
      logThrottled("沧溟风云骤变！一团螺旋热带台风在远洋海面生成，近海渔舟纷纷收网避风。", 110, "eco");
      recordEpic("first_storm", "🌀", "沧溟台风过境", "群岛船队与城邦首次经历远洋热带气旋洗礼", sx, sy);
      emit("rain-start");
    }
  }

  // 流星
  if (world.meteor && t - world.meteor.t0 > world.meteor.dur) world.meteor = null;
  if (!world.meteor && isNight && hash2((t * 0.5) | 0, 7101) < 0.012 * dt * 2) {
    world.meteor = { t0: t, dur: 3.4 };
    logThrottled("一颗璀璨流星划破无垠夜空，仰望星河的居民心生喜悦。", 90, "eco");
    emit("sky-wonder", { kind: "meteor" });
  }

  // 甘霖春雨 -> 雨霁双彩虹
  if (world.rain) {
    if (t - world.rain.t0 > world.rain.dur) {
      world.rain = null;
      if (!isNight) {
        world.rainbow = { t0: t, dur: 24 };
        logThrottled("雨霁初晴！一道主虹与副霓相映的双彩虹横跨翡翠海湾。", 90, "eco");
        emit("sky-wonder", { kind: "rainbow" });
      }
    }
  } else if (curSeason !== "winter" && hash2((t * 0.25) | 0, 7207) < 0.004 * dt * 4) {
    world.rain = { t0: t, dur: 36 };
    logThrottled("天降甘霖细雨，润泽岛屿万顷有机田畴。", 100, "eco");
    emit("rain-start");
  }
  if (world.rainbow && t - world.rainbow.t0 > world.rainbow.dur) world.rainbow = null;

  // 冬夜极光
  if (world.aurora && t - world.aurora.t0 > world.aurora.dur) world.aurora = null;
  if (!world.aurora && curSeason === "winter" && isNight && hash2((t * 0.25) | 0, 7309) < 0.01 * dt * 4) {
    world.aurora = { t0: t, dur: 32 };
    logThrottled("凛冬晴夜，翡翠与紫罗兰交织的极光帷幕在群岛天际静静流淌。", 110, "eco");
    recordEpic("first_aurora", "🌌", "初见冬夜极光", "极光天幕首次照亮凛冬群岛", 0, 0);
    emit("sky-wonder", { kind: "aurora" });
  }

  // 海市蜃楼
  if (world.mirage && t - world.mirage.t0 > world.mirage.dur) world.mirage = null;
  if (!world.mirage && !world.rain && !world.storm && !isNight && curSeason !== "winter" && hash2((t * 0.25) | 0, 7411) < 0.006 * dt * 4) {
    world.mirage = { t0: t, dur: 28 };
    logThrottled("晴空海面热浪折光，远洋水天之际浮现缥缈的蓬莱海市蜃楼！", 120, "eco");
    recordEpic("first_mirage", "🏯", "海天蜃楼初现", "远洋水天交界首现蓬莱仙阙虚像", 0, 0);
    emit("sky-wonder", { kind: "mirage" });
  }

  // 四时节俗盛景（正月春花朝 / 五月夏河灯 / 九月秋庙会 / 腊月冬围炉）
  if (world.festival && t - world.festival.t0 > world.festival.dur) world.festival = null;
  const monthIdx = Math.floor(t / SIM.DAY_LEN) % SIM.YEAR_DAYS;
  const dayFrac = (t % SIM.DAY_LEN) / SIM.DAY_LEN;
  let livePop = 0;
  for (let i = 0; i < agents.length; i++) if (!agents[i].dead) livePop++;
  if (!world.festival && world.era >= 1 && livePop >= 10 && totalFood() >= 35 && dayFrac > 0.72 && dayFrac < 0.78) {
    const hostS = world.settlements[monthIdx % world.settlements.length] || world.settlements[0];
    if (hostS && (monthIdx === 0 || monthIdx === 4 || monthIdx === 8 || monthIdx === 11)) {
      const fMap = {
        0: { kind: "spring", name: "春耕花朝祭" },
        4: { kind: "summer", name: "夏至流光河灯节" },
        8: { kind: "autumn", name: "金秋丰年庙会" },
        11:{ kind: "winter", name: "冬至围炉岁宴" },
      };
      const fm = fMap[monthIdx];
      world.festival = { t0: t, dur: 24, kind: fm.kind, name: fm.name, city: hostS.name, x: hostS.x, y: hostS.y };
      logThrottled(`岁时良辰！「${hostS.name}」隆重举行「${fm.name}」，万家欢腾！`, 75, "life");
      emit("feast", { x: hostS.x, y: hostS.y });
    }
  }
}

function _findSettlementHarborWater(st, towardX, towardY) {
  const dock = world.buildings.find(b => b.type === "dock" && (b.settlementId === st.id || Math.hypot(b.x - st.x, b.y - st.y) <= 22));
  if (dock) {
    const anchor = _findDockWaterAnchor(dock);
    if (anchor) return { x: anchor.x, y: anchor.y };
  }
  const baseAng = Math.atan2(towardY - st.y, towardX - st.x);
  for (let r = 4; r <= 28; r += 1.5) {
    for (const off of [0, 0.35, -0.35, 0.75, -0.75, 1.25, -1.25, Math.PI]) {
      const px = st.x + Math.cos(baseAng + off) * r;
      const py = st.y + Math.sin(baseAng + off) * r;
      if (rawElevationAt(px, py) < ELEV.WATER_MAX - 0.01) return { x: px, y: py };
    }
  }
  return null;
}

// 百业劳力市场自治调配：根据粮木石紧缺度与营造队列，引导闲余劳力转职补齐紧缺行当
function jobMarketTick() {
  const adults = agents.filter(a => !a.dead && a.age >= 16 && a.state !== "voyage");
  if (adults.length < 6 || !world.settlements.length) return;

  const counts = { farmer: 0, woodcutter: 0, miner: 0, builder: 0, fisher: 0, hunter: 0, explorer: 0 };
  for (let i = 0; i < adults.length; i++) {
    const j = adults[i].job;
    if (counts[j] !== undefined) counts[j]++;
  }

  let totWood = 0, totStone = 0;
  for (let i = 0; i < world.settlements.length; i++) {
    const sk = ensureStock(world.settlements[i]);
    totWood += sk.wood || 0;
    totStone += sk.stone || 0;
  }
  const totFd = totalFood();
  const buildTasks = world.tasks.filter(k => !k.done && (k.type === "BUILD_BLDG" || k.type === "BRIDGE" || k.type === "EARTHWORK")).length;
  const hasDock = world.buildings.some(b => b.type === "dock");

  let needJob = null;
  if (totFd < adults.length * 1.6 && counts.farmer < Math.ceil(adults.length * 0.28)) needJob = "farmer";
  else if (hasDock && totFd < adults.length * 2.2 && counts.fisher < 2) needJob = "fisher";
  else if (buildTasks >= 2 && counts.builder < Math.max(2, Math.ceil(adults.length * 0.22))) needJob = "builder";
  else if (totWood < 16 && counts.woodcutter < 2) needJob = "woodcutter";
  else if (totStone < 12 && counts.miner < 2) needJob = "miner";
  else if (hasDock && counts.explorer < 1) needJob = "explorer";

  if (!needJob) return;

  // 从人数最充裕且非紧缺的职业挑选一位闲暇居民平滑转职并换配新器具
  let donorJob = null, maxCnt = 1;
  for (const j in counts) {
    if (j === needJob) continue;
    if (counts[j] > maxCnt) { maxCnt = counts[j]; donorJob = j; }
  }
  if (!donorJob || maxCnt < 2) return;

  const cand = adults.find(a => a.job === donorJob && !a.task);
  if (!cand) return;
  cand.job = needJob;
  cand.tools = [];
  cand.equipJobToolIfPossible(cand.mySettlement());
  const jNm = (typeof JOB_NAMES !== "undefined" && JOB_NAMES[needJob]) || needJob;
  logThrottled(`百业顺时调配：${cand.name} 响应城邦所需转任「${jNm}」，执新器各展所长。`, 45, "city");
}

// 挑选任意两座城邦间最互补的盈亏贸易物资（粮 / 木 / 石 / 麦酒 / 果汁 / 咖啡双向互通）
function _pickBestMaritimeTradePair() {
  if (world.settlements.length < 2) return null;
  const rules = [
    { item: "food",   surplus: 38, deficit: 26, amt: 12 },
    { item: "wood",   surplus: 26, deficit: 14, amt: 8 },
    { item: "stone",  surplus: 22, deficit: 11, amt: 7 },
    { item: "coffee", surplus: 4,  deficit: 1,  amt: 2 },
    { item: "beer",   surplus: 4,  deficit: 1,  amt: 2 },
    { item: "juice",  surplus: 4,  deficit: 1,  amt: 2 },
  ];
  let best = null, bestGap = 0;
  for (let i = 0; i < world.settlements.length; i++) {
    const sA = world.settlements[i];
    const skA = ensureStock(sA);
    for (let j = 0; j < world.settlements.length; j++) {
      if (i === j) continue;
      const sB = world.settlements[j];
      const skB = ensureStock(sB);
      for (let r = 0; r < rules.length; r++) {
        const rl = rules[r];
        const vA = skA[rl.item] || 0, vB = skB[rl.item] || 0;
        if (vA >= rl.surplus && (vB <= rl.deficit || vA - vB >= rl.amt * 1.8)) {
          const gap = (vA - vB) / rl.amt;
          if (gap > bestGap) {
            bestGap = gap;
            const retItem = (skB.stone || 0) > 12 ? "stone" : (skB.wood || 0) > 14 ? "wood" : "food";
            best = { sA, sB, item: rl.item, amt: rl.amt, retItem };
          }
        }
      }
    }
  }
  return best;
}

function plannerTick() {
  const liveAgents = agents.filter(a => !a.dead && a.state !== "voyage");
  const pop = agents.filter(a => !a.dead).length;
  if (!pop || !world.settlements.length) return;

  // 清理已完成旧任务与超时无人可达的悬空任务
  for (let i = world.tasks.length - 1; i >= 0; i--) {
    const k = world.tasks[i];
    if (k.done) {
      if (world.tasks.length > 40) world.tasks.splice(i, 1);
      continue;
    }
    if (k.workers && k.workers.length) {
      k.workers = k.workers.filter(w => w && !w.dead && w.task === k);
    }
    if ((!k.workers || k.workers.length === 0) && (k.progress || 0) <= 0.01 && (world.time - (k.createdAt || 0)) > 90) {
      if (k.type === "BRIDGE" && k.meta && k.meta.bridge && !k.meta.bridge.done) {
        const bi = world.bridges.indexOf(k.meta.bridge);
        if (bi >= 0) world.bridges.splice(bi, 1);
      }
      world.tasks.splice(i, 1);
    }
  }
  const hasWorkerFor = (px, py) => liveAgents.some(a => arePointsLandConnected(a.x, a.y, px, py));
  const activeSettles = world.settlements.filter(s => hasWorkerFor(s.x, s.y));
  const pendingOf = tp => world.tasks.filter(k => !k.done && k.type === tp).length;
  const pendingBldg = (bt, sid) => world.tasks.filter(k => !k.done && k.type === "BUILD_BLDG" && k.meta.bType === bt && (!sid || k.meta.settleId === sid)).length;
  const settleHasBldg = (st, bt) => world.buildings.some(b => b.type === bt && (b.settlementId === st.id || Math.hypot(b.x - st.x, b.y - st.y) <= SIM.SETTLEMENT_RADIUS + 4)) || pendingBldg(bt, st.id) > 0;

  assignHomesContinuous();
  const mainS = activeSettles[0] || world.settlements[0];

  // 1. 自由居舍扩张（按各城邦本地居住缺口黄金螺线落位，令新开辟分城也能自然长出街巷村落）
  const houses = world.buildings.filter(b => b.type === "house" || b.type === "granary");
  let cap = 0;
  for (let i = 0; i < houses.length; i++) cap += houses[i].granary ? 2 : (2 + (houses[i].floors || 1));
  if (cap <= pop + 2 && pendingBldg("house") < 2) {
    let targetS = activeSettles[activeSettles.length - 1] || mainS;
    for (let i = 0; i < activeSettles.length; i++) {
      const s = activeSettles[i];
      const sPop = agents.filter(a => !a.dead && a.settlementId === s.id).length;
      const sCap = houses.filter(h => h.settlementId === s.id).reduce((acc, h) => acc + (h.granary ? 2 : 2 + (h.floors || 1)), 0);
      if (sCap <= sPop) { targetS = s; break; }
    }
    const site = findOrganicSite(targetS.x, targetS.y, 2.2, 13.5, BUILDING_DEFS.house.r,
      (px, py) => terrainKindAt(px, py) === "meadow");
    if (site) {
      addTask("BUILD_BLDG", site.x, site.y, BUILDING_DEFS.house.need, "builder", { bType: "house", settleId: targetS.id });
    }
  }

  // 2. 不规则有机多边形农田与引水碧池
  const grainFarms = world.farms.filter(f => f.crop !== "coffee").length;
  if (grainFarms * 4.5 < pop + 4 && pendingOf("POLY_FARM") < 1) {
    const poolS = activeSettles.length ? activeSettles : world.settlements;
    const targetS = poolS[randInt(0, poolS.length - 1)] || mainS;
    const fSite = findPolygonMeadowSite(targetS.x, targetS.y, 3.2, 15.5, 1.45);
    if (fSite) {
      if (!hasFreshWaterNear(fSite.x, fSite.y, 8.5) && pendingOf("DIG_POND") < 1) {
        const pSite = findOrganicSite(fSite.x, fSite.y, 2.6, 6.2, 2.25, (px, py) => terrainKindAt(px, py) === "meadow");
        if (pSite) addTask("DIG_POND", pSite.x, pSite.y, 10, "builder", { settleId: targetS.id });
      }
      addTask("POLY_FARM", fSite.x, fSite.y, 10, "farmer", { crop: "grain", settleId: targetS.id });
    }
  }
  if (world.era >= 2 && world.farms.filter(f => f.crop === "coffee").length < Math.max(1, Math.floor(pop / 18)) && pendingOf("POLY_FARM") < 1) {
    const cSite = findPolygonMeadowSite(mainS.x, mainS.y, 3.5, 15.5, 1.4);
    if (cSite) addTask("POLY_FARM", cSite.x, cSite.y, 11, "farmer", { crop: "coffee", settleId: mainS.id });
  }

  // 3. 多边形木围栏牧场
  if (world.pastures.length < Math.max(1, Math.floor(pop / 16)) && pendingOf("POLY_PASTURE") < 1) {
    const targetS = activeSettles[randInt(0, activeSettles.length - 1)] || mainS;
    const pSite = findPolygonMeadowSite(targetS.x, targetS.y, 4.2, 16.0, 1.75);
    if (pSite) addTask("POLY_PASTURE", pSite.x, pSite.y, 13, "hunter", { settleId: targetS.id });
  }

  // 4. 各活跃聚落就地采集木材、石矿、野果渔获 + 植树造林（PLANT）可持续再生
  for (let si = 0; si < activeSettles.length; si++) {
    const st = activeSettles[si];
    const sk = ensureStock(st);
    const localPop = Math.max(2, agents.filter(a => !a.dead && a.settlementId === st.id).length);
    if (sk.wood < 24 && pendingOf("CHOP") < 3) {
      const tr = world.propHash.nearest(st.x, st.y, 26, p => !p.depleted && (p.kind === "tree" || p.kind === "bamboo") && arePointsLandConnected(st.x, st.y, p.x, p.y));
      if (tr) addTask("CHOP", tr.x, tr.y, 4.5, "woodcutter", { prop: tr, settleId: st.id });
    }
    if (sk.stone < 18 && pendingOf("MINE") < 2) {
      const rk = world.propHash.nearest(st.x, st.y, 30, p => !p.depleted && (p.kind === "rock" || p.kind === "cave") && arePointsLandConnected(st.x, st.y, p.x, p.y));
      if (rk) addTask("MINE", rk.x, rk.y, 6.5, "miner", { prop: rk, settleId: st.id });
    }
    if (sk.food < localPop * 2.5 && pendingOf("FORAGE") < 2) {
      const br = world.propHash.nearest(st.x, st.y, 26, p => !p.depleted && (p.kind === "berry" || p.kind === "fruit" || p.kind === "mushroom") && p.stock > 0 && arePointsLandConnected(st.x, st.y, p.x, p.y));
      if (br) addTask("FORAGE", br.x, br.y, 3.8, "farmer", { prop: br, settleId: st.id });
      const fs = world.propHash.nearest(st.x, st.y, 26, p => !p.depleted && p.kind === "fish_spot");
      if (fs && pendingOf("FISH") < 2) addTask("FISH", fs.x, fs.y, 4.5, "fisher", { prop: fs, settleId: st.id });
    }
    // 当聚落周边林木稀疏时自动培土植林，维持生态林海永续
    if (pendingOf("PLANT") < 1 && rand() < 0.35) {
      const treesNear = world.propHash.queryRadius(st.x, st.y, 19, p => !p.depleted && (p.kind === "tree" || p.kind === "bamboo" || p.kind === "fruit")).length;
      if (treesNear < 9) {
        const plSite = findOrganicSite(st.x, st.y, 5.5, 17.5, 0.75, (px, py) => terrainKindAt(px, py) === "meadow" && moistureAt(px, py) > 0.44);
        if (plSite) addTask("PLANT", plSite.x, plSite.y, 4.2, "woodcutter", { settleId: st.id });
      }
    }
  }

  // 5. 多邦自治基础设施（每座分城皆可自主兴建水井、码头、凉亭、山麓采石场、河湾筛沙场、风车与市集）
  if (world.era >= 1) {
    for (let si = 0; si < activeSettles.length && pendingOf("BUILD_BLDG") < 3; si++) {
      const st = activeSettles[si];
      if (!settleHasBldg(st, "well")) {
        const s = findOrganicSite(st.x, st.y, 2.0, 8.5, 0.85, (px, py) => terrainKindAt(px, py) === "meadow");
        if (s) { addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS.well.need, "builder", { bType: "well", settleId: st.id }); break; }
      }
      if (!settleHasBldg(st, "dock")) {
        const ds = findShorelineSite(st.x, st.y, 20, 1.1);
        if (ds) { addTask("BUILD_BLDG", ds.x, ds.y, BUILDING_DEFS.dock.need, "builder", { bType: "dock", seaAngle: ds.seaAngle, settleId: st.id }); break; }
      }
      if ((st.level >= 1 || si === 0) && !settleHasBldg(st, "pavilion") && pop >= 9) {
        const s = findOrganicSite(st.x, st.y, 2.8, 10.5, 0.9, (px, py) => terrainKindAt(px, py) === "meadow");
        if (s) { addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS.pavilion.need, "builder", { bType: "pavilion", settleId: st.id }); break; }
      }
      if (si === 0 && !settleHasBldg(st, "bonfire") && pop >= 11) {
        const s = findOrganicSite(st.x, st.y, 2.0, 7.5, 0.9, (px, py) => terrainKindAt(px, py) === "meadow");
        if (s) { addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS.bonfire.need, "builder", { bType: "bonfire", settleId: st.id }); break; }
      }
      // 山麓采石场（依山麓高程带而建，源源产出青石）
      if ((st.level >= 1 || ensureStock(st).stone < 14) && !settleHasBldg(st, "quarry")) {
        const qs = findOrganicSite(st.x, st.y, 3.8, 17.5, BUILDING_DEFS.quarry.r, (px, py) => {
          const e = rawElevationAt(px, py);
          return e >= 0.54 && e <= ELEV.FOOTHILL_MAX && isWalkablePoint(px, py);
        }, 92);
        if (qs) { addTask("BUILD_BLDG", qs.x, qs.y, BUILDING_DEFS.quarry.need, "builder", { bType: "quarry", settleId: st.id }); break; }
      }
      // 河湾筛沙场（傍金沙海岸或曲流河畔而建，持续筛取细沙供填海造陆）
      if (st.level >= 1 && !settleHasBldg(st, "sandpit")) {
        const ss = findOrganicSite(st.x, st.y, 3.2, 16.5, BUILDING_DEFS.sandpit.r, (px, py) => {
          const tk = terrainKindAt(px, py);
          if (tk === "sand") return true;
          if (tk !== "meadow") return false;
          const rf = typeof riverFieldAt === "function" ? riverFieldAt(px, py) : null;
          return (rf && rf.dist <= rf.width + 2.2) || rawElevationAt(px, py) <= ELEV.SAND_MAX + 0.035;
        }, 92);
        if (ss) { addTask("BUILD_BLDG", ss.x, ss.y, BUILDING_DEFS.sandpit.need, "builder", { bType: "sandpit", settleId: st.id }); break; }
      }
      if (st.level >= 2 && world.era >= 2 && !settleHasBldg(st, "windmill")) {
        const ws = findOrganicSite(st.x, st.y, 3.0, 13.5, BUILDING_DEFS.windmill.r, (px, py) => terrainKindAt(px, py) === "meadow");
        if (ws) { addTask("BUILD_BLDG", ws.x, ws.y, BUILDING_DEFS.windmill.need, "builder", { bType: "windmill", settleId: st.id }); break; }
      }
      if (st.level >= 2 && world.era >= 2 && !settleHasBldg(st, "market")) {
        const ms = findOrganicSite(st.x, st.y, 2.8, 12.5, BUILDING_DEFS.market.r, (px, py) => terrainKindAt(px, py) === "meadow");
        if (ms) { addTask("BUILD_BLDG", ms.x, ms.y, BUILDING_DEFS.market.need, "builder", { bType: "market", settleId: st.id }); break; }
      }
    }
  }

  // 文明级奇观、学堂、工坊、拱券斗兽场与游乐园按时代生长
  const hasBldgGlobal = tp => world.buildings.some(b => b.type === tp) || pendingBldg(tp) > 0;
  if (world.era >= 2) {
    const era2List = ["windmill", "academy", "brewery", "press", "market", "theater", "arena", "museum", "monument"];
    for (let i = 0; i < era2List.length; i++) {
      const bt = era2List[i];
      if (!hasBldgGlobal(bt)) {
        const s = findOrganicSite(mainS.x, mainS.y, 2.6, 14.5, BUILDING_DEFS[bt].r, (px, py) => terrainKindAt(px, py) === "meadow");
        if (s) { addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS[bt].need, "builder", { bType: bt, settleId: mainS.id }); break; }
      }
    }
    if (!hasBldgGlobal("lighthouse")) {
      const ls = findShorelineSite(mainS.x, mainS.y, 20, 1.0);
      if (ls) addTask("BUILD_BLDG", ls.x, ls.y, BUILDING_DEFS.lighthouse.need, "builder", { bType: "lighthouse", seaAngle: ls.seaAngle, settleId: mainS.id });
    }
    if (!hasBldgGlobal("hotspring")) {
      const hs = findOrganicSite(mainS.x, mainS.y, 4.0, 17.5, 1.0, (px, py) => {
        const e = rawElevationAt(px, py);
        return e >= 0.58 && e <= ELEV.FOOTHILL_MAX;
      }, 96);
      if (hs) addTask("BUILD_BLDG", hs.x, hs.y, BUILDING_DEFS.hotspring.need, "builder", { bType: "hotspring", settleId: mainS.id });
    }
  }
  if (world.era >= 3) {
    for (const bt of ["roastery", "observatory", "park_gate", "ferris", "carousel", "coaster"]) {
      if (!hasBldgGlobal(bt)) {
        const anchor = world.buildings.find(b => b.type === "park_gate") || mainS;
        const rMax = bt === "ferris" || bt === "carousel" || bt === "coaster" ? 5.5 : 14.5;
        const s = findOrganicSite(anchor.x, anchor.y, 1.9, rMax, BUILDING_DEFS[bt].r, (px, py) => terrainKindAt(px, py) === "meadow");
        if (s) { addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS[bt].need, "builder", { bType: bt, settleId: mainS.id }); break; }
      }
    }
  }

  // 饮品酿造与烘焙任务
  const sk0 = ensureStock(mainS);
  if (pendingOf("CRAFT_DRINK") < 1) {
    if (world.buildings.some(b => b.type === "brewery") && sk0.food > 30 && (sk0.beer || 0) < 4) {
      const b = world.buildings.find(x => x.type === "brewery");
      addTask("CRAFT_DRINK", b.x, b.y, 6, "farmer", { drink: "beer", settleId: b.settlementId });
    } else if (world.buildings.some(b => b.type === "roastery") && (sk0.beans || 0) >= 1 && (sk0.coffee || 0) < 4) {
      const b = world.buildings.find(x => x.type === "roastery");
      addTask("CRAFT_DRINK", b.x, b.y, 6, "farmer", { drink: "coffee", settleId: b.settlementId });
    } else if (world.buildings.some(b => b.type === "press") && sk0.food > 24 && (sk0.juice || 0) < 4) {
      const b = world.buildings.find(x => x.type === "press");
      addTask("CRAFT_DRINK", b.x, b.y, 5, "farmer", { drink: "juice", settleId: b.settlementId });
    }
  }

  // 6. 任意角度跨海木石拱桥立项 + 港口深水疏浚（dredge）与运沙填海筑滩（shoal）双土方工程
  if (world.era >= 1 && world.bridges.length < 6 && pendingOf("BRIDGE") < 1) {
    const cand = findBestCrossSeaBridgeCandidate();
    if (cand) {
      revealLens((cand.x1 + cand.x2) * 0.5, (cand.y1 + cand.y2) * 0.5, cand.span * 0.7 + 7);
      const br = {
        id: world.nextId++,
        islAId: cand.islA.id,
        islBId: cand.islB.id,
        x1: cand.x1, y1: cand.y1,
        x2: cand.x2, y2: cand.y2,
        width: 1.35,
        length: cand.span,
        progress: 0,
        need: Math.max(14, Math.round(cand.span * 1.4)),
        done: false,
        fromName: cand.islA.name || "本岛",
        toName: cand.islB.name || "彼岸新岛",
      };
      world.bridges.push(br);
      addTask("BRIDGE", cand.x1, cand.y1, br.need, "builder", { bridge: br, islB: cand.islB });
      logMsg(`规划署勘定海峡水文，动工架设通往「${br.toName}」的自由角度跨海拱桥！`, "city");
    }
  }
  if (world.era >= 2 && world.earthworks.length < 12 && pendingOf("EARTHWORK") < 1 && rand() < 0.24) {
    const st = activeSettles[randInt(0, activeSettles.length - 1)] || mainS;
    const sk = ensureStock(st);
    let scheduledEw = false;
    // 细沙充裕时顺海岸浅礁抛沙填海筑滩，拓展群岛新月沃土（避开码头航道口）
    if ((sk.sand || 0) >= 6 && rand() < 0.55) {
      const shSite = findShorelineSite(st.x, st.y, 18.5, 1.3);
      if (shSite) {
        const tx = shSite.x + Math.cos(shSite.seaAngle) * 2.1;
        const ty = shSite.y + Math.sin(shSite.seaAngle) * 2.1;
        const e = rawElevationAt(tx, ty);
        const nearDock = world.buildings.some(b => b.type === "dock" && Math.hypot(b.x - tx, b.y - ty) < 5.5);
        if (!nearDock && e > 0.29 && e < ELEV.WATER_MAX) {
          addTask("EARTHWORK", shSite.x, shSite.y, 12, "builder", { mode: "shoal", tx, ty, settleId: st.id });
          scheduledEw = true;
        }
      }
    }
    if (!scheduledEw) {
      const dk = world.buildings.find(b => b.type === "dock" && hasWorkerFor(b.x, b.y));
      if (dk) {
        const ex = dk.x + Math.cos(dk.angle) * 3.6, ey = dk.y + Math.sin(dk.angle) * 3.6;
        if (terrainKindAt(ex, ey) === "water" && rawElevationAt(ex, ey) > 0.25) {
          addTask("EARTHWORK", dk.x, dk.y, 11, "builder", { mode: "dredge", tx: ex, ty: ey, settleId: dk.settlementId });
        }
      }
    }
  }

  // 7. 远岛上古遗迹考古发掘
  if (pendingOf("SURVEY") < 1) {
    const ru = world.buildings.find(b => b.type === "ruin" && (b.surveyed || 0) < 2 && isRevealed(b.x, b.y) && hasWorkerFor(b.x, b.y));
    if (ru) addTask("SURVEY", ru.x, ru.y, 12, "explorer", { ruin: ru });
  }

  // 8. 城际多品类双向海上商船调配（粮/木/石/麦酒/果汁/咖啡互通有无，市集加持互惠回礼）
  if (world.settlements.length >= 2 && world.buildings.some(b => b.type === "dock") &&
      world.ships.filter(s => s.trade).length < 2 && rand() < 0.42) {
    const deal = _pickBestMaritimeTradePair();
    if (deal) {
      const wA = _findSettlementHarborWater(deal.sA, deal.sB.x, deal.sB.y);
      const wB = _findSettlementHarborWater(deal.sB, deal.sA.x, deal.sA.y);
      if (wA && wB) {
        const hasMkt = world.buildings.some(b => b.type === "market" && (b.settlementId === deal.sA.id || b.settlementId === deal.sB.id));
        const batch = hasMkt ? Math.ceil(deal.amt * 1.25) : deal.amt;
        const skA = ensureStock(deal.sA);
        skA[deal.item] = Math.max(0, (skA[deal.item] || 0) - batch);
        world.ships.push({
          id: world.nextId++,
          kind: "merchant",
          trade: true,
          state: "trading",
          x: wA.x, y: wA.y,
          toX: wB.x, toY: wB.y,
          fromSettleId: deal.sA.id,
          toSettleId: deal.sB.id,
          ang: Math.atan2(wB.y - wA.y, wB.x - wA.x),
          cargoItem: deal.item,
          cargoAmt: batch,
          returnItem: deal.retItem,
          returnAmt: hasMkt ? 4 : 2,
          dist: 0,
          revealCd: 0,
        });
      }
    }
  }

  // 9. 新生代繁衍与世代宗族传承（优先由已结连理的夫妻共同孕育新生命，生态承载上限 76 人）
  if (pop < 76 && totalFood() > 26 + pop * 1.1 && cap > pop &&
      (world.time - (world._lastBirthT === undefined ? -99 : world._lastBirthT)) >= 14 && rand() < 0.22) {
    world._lastBirthT = world.time;
    const allLive = agents.filter(a => !a.dead);
    const adults = allLive.filter(a => a.age >= 20 && a.age <= 60);
    if (adults.length >= 2) {
      const married = adults.filter(a => a.partnerId && adults.some(o => o.id === a.partnerId));
      let m, f;
      if (married.length >= 2 && rand() < 0.85) {
        m = married[randInt(0, married.length - 1)];
        f = adults.find(o => o.id === m.partnerId) || adults[0];
      } else {
        m = adults[randInt(0, adults.length - 1)];
        const opp = adults.filter(a => a !== m && a.sex !== m.sex);
        const pool = opp.length ? opp : adults.filter(a => a !== m);
        f = pool[randInt(0, pool.length - 1)] || m;
      }
      const birthS = m.mySettlement() || mainS;
      const hm = m.myHome() || birthS;
      const gen = Math.max(m.gen || 1, f.gen || 1) + 1;
      if (gen > world.maxGen) {
        world.maxGen = gen;
        if (gen >= 3) recordEpic("gen_" + gen, "👨‍👩‍👧", `氏族绵延第 ${gen} 代`, `${m.surname}氏家族迎来第 ${gen} 代新生命`, hm.x, hm.y);
      }
      const pt = snapToWalkable(hm.x + (rand() - 0.5) * 1.2, hm.y + 0.6, hm.x, hm.y) || { x: birthS.x, y: birthS.y };
      const child = spawnAgent(pt.x, pt.y, {
        surname: rand() < 0.5 ? m.surname : f.surname,
        age: 0.2,
        gen,
        motherId: m.sex === "f" ? m.id : f.id,
        fatherId: m.sex === "m" ? m.id : f.id,
        settlementId: birthS.id,
      });
      const bSk = ensureStock(birthS);
      if (bSk.food >= 4) bSk.food -= 4;
      else ensureStock(mainS).food = Math.max(0, ensureStock(mainS).food - 4);
      assignHomesContinuous();
      const coupleTag = m.partnerId === f.id ? "伉俪 " : "";
      logMsg(`新生命降临！${coupleTag}${m.name} 与 ${f.name} 喜迎第 ${gen} 代孩童 ${child.name}（总人口 ${pop + 1}）。`, "life");
      emit("birth", { x: pt.x, y: pt.y });
    }
  }

  // 10. 聚落繁荣度升级、时代跃迁与山海神兽感召降临
  let maxLv = 0;
  for (let i = 0; i < world.settlements.length; i++) {
    const s = world.settlements[i];
    const sc = settlementScoreOf(s);
    const lv = sc >= SIM.SETTLEMENT_SCORE[2] ? 3 : sc >= SIM.SETTLEMENT_SCORE[1] ? 2 : sc >= SIM.SETTLEMENT_SCORE[0] ? 1 : 0;
    if (lv > s.level) {
      s.level = lv;
      const title = ["定居点", "村庄", "城镇", "城市"][lv];
      logMsg(`「${s.name}」自由街巷繁华兴盛（繁荣 ${sc}），晋升为${title}！`, "city");
      if (lv >= 2) {
        for (const b of world.buildings) {
          if (b.type === "house" && b.settlementId === s.id) {
            b.stone = true;
            if (lv >= 3 && (b.floors || 1) < 3 && hash2(b.id, 77) < 0.6) b.floors = (b.floors || 1) + 1;
          }
        }
      }
      emit("settlement-up", { x: s.x, y: s.y, level: lv });
    }
    if (s.level > maxLv) maxLv = s.level;
  }

  let targetEra = maxLv;
  if (maxLv >= 3 && pop >= 66 && world.relics.filter(r => r.housed).length >= 2) targetEra = 4;
  if (targetEra > world.era) {
    world.era = targetEra;
    const eName = ERAS[world.era].name;
    logMsg(`文明迈入新纪元——${eName}！`, "city");
    recordEpic("era_" + world.era, "👑", `迈入${eName}`, `群岛文明演进至${eName}（人口 ${pop}）`, mainS.x, mainS.y);
    emit("era-up", { x: mainS.x, y: mainS.y, era: world.era });
  }

  // 感召五大山海神兽与仙禽奇珍依次降临
  if (world.era >= 1 && !creatures.some(c => !c.dead && c.type === "qilin")) {
    const qp = snapToWalkable(mainS.x + 3.8, mainS.y - 2.4, mainS.x, mainS.y) || { x: mainS.x, y: mainS.y };
    spawnCreature(qp.x, qp.y, "qilin");
    logMsg("瑞气东来！仁兽「麒麟」踏芳草降临群岛，护佑四方居民安康！", "eco");
    emit("mythic", { x: qp.x, y: qp.y, type: "qilin" });
  }
  if (world.era >= 2 && !creatures.some(c => !c.dead && c.type === "azure_dragon")) {
    spawnCreature(mainS.x - 4.5, mainS.y - 3.5, "azure_dragon");
    const fp = snapToWalkable(mainS.x + 2.8, mainS.y + 3.2, mainS.x, mainS.y) || { x: mainS.x, y: mainS.y };
    spawnCreature(fp.x, fp.y, "nine_tailed_fox");
    const kw = _findSettlementHarborWater(mainS, mainS.x + 24, mainS.y - 16) || { x: mainS.x + 22, y: mainS.y - 14 };
    spawnCreature(kw.x, kw.y, "kunpeng");
    logMsg("山海灵境共鸣！「东海青龙」「青丘九尾灵狐」与「北冥鲲鹏」现身沧海云天！", "eco");
    recordEpic("mythic_descent", "🐉", "山海神兽降瑞", "青龙行云、鲲鹏护航、灵狐启智", mainS.x, mainS.y);
    emit("mythic", { x: mainS.x, y: mainS.y, type: "azure_dragon" });
  }
  if (world.era >= 3 && !creatures.some(c => !c.dead && c.type === "xuanwu")) {
    const xw = _findSettlementHarborWater(mainS, mainS.x - 20, mainS.y + 18) || { x: mainS.x - 20, y: mainS.y + 18 };
    spawnCreature(xw.x, xw.y, "xuanwu");
    spawnCreature(mainS.x + 1.5, mainS.y - 4.2, "phoenix");
    const up = snapToWalkable(mainS.x - 3.2, mainS.y + 2.6, mainS.x, mainS.y) || { x: mainS.x, y: mainS.y };
    spawnCreature(up.x, up.y, "unicorn");
    logMsg("四海升平！「北海玄武」镇海丰渔，更有「三翎火凤」与「瑶光独角兽」翩然来仪！", "eco");
    emit("mythic", { x: xw.x, y: xw.y, type: "xuanwu" });
  }
}

function simInit(seed) {
  const s = (seed === undefined ? Math.floor(Math.random() * 1e9) : seed) | 0 || 42;
  world.seed = s;
  rngSeed(s);
  world.noise = makeNoise(s);
  world.moistNoise = makeNoise(s ^ 0x5a3c91);
  world.time = 0;
  world.timeOfDay = 0.32;
  world.era = 0;
  world.terrainVersion = 1;
  world.terrainEpoch = (world.terrainEpoch || 0) + 1;
  world.dirtyRects = [];
  world.nextId = 1;

  world.islands = [];
  world.earthworks = [];
  world.rivers = [];
  world.ponds = [];
  world.lenses = [];
  world.foundCells.clear();
  world.settlements = [];
  world.buildings = [];
  world.props = [];
  world.farms = [];
  world.pastures = [];
  world.roadNodes = [];
  world.roadEdges = [];
  world.bridges = [];
  world.tasks = [];
  world.ships = [];
  world.relics = [];
  world.epics = [];
  world.propHash.clear();
  world.bldgHash.clear();
  world.lensBuckets.clear();
  if (world.riverBuckets) world.riverBuckets.clear();
  world.storm = null; world.meteor = null; world.rain = null;
  world.rainbow = null; world.aurora = null; world.mirage = null; world.festival = null;
  world.history = [];
  world.logs = [];
  world.logSeq = 0;
  world.maxGen = 1;
  world.tradeCount = 0;
  world.earthworkCount = 0;
  world.fishCatchCount = 0;
  world.rescueCount = 0;
  world.marriageCount = 0;
  world.replantCount = 0;
  world._lastBirthT = -99;
  world._prevSeason = "spring";
  world.usedNames.clear();
  _logThrottle.clear();
  resetRoadIndex();
  agents.length = 0;
  creatures.length = 0;
  _plannerAcc = 0; _histAcc = 0; _breedAcc = 0; _jobAcc = 0;

  // 1. 生成主岛（r ≈ 16.5m 连续有机海岸）与 4 座环绕群岛（其中 1 座近邻海峡岛可架设任意角度跨海拱桥）
  const mainIsl = createIslandRecord(0, 0, 16.5, 1, true);
  const ringCount = 4;
  const baseA = rand() * Math.PI * 2;
  for (let i = 0; i < ringCount; i++) {
    const ang = baseA + (i / ringCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const ir = 10.0 + rand() * 4.5;
    const dist = i === 0 ? (mainIsl.r + ir + 5.8) : (mainIsl.r + ir + 13 + rand() * 10);
    createIslandRecord(Math.cos(ang) * dist, Math.sin(ang) * dist, ir, i * 37 + 9, false);
  }

  // 2. 刻蚀连续 Catmull-Rom 蛇曲河流、点亮初始星盘透镜、散布蓝噪声林海生态
  carveContinuousRiver(mainIsl);
  revealLens(0, 0, 27.5);
  populateIslandEcology(mainIsl);

  // 3. 在主岛芳草缓坡设立开邦主聚落（彻底无网格黄金螺线排布）
  let sx = 0, sy = 0.8;
  for (let tr = 0; tr < 40; tr++) {
    const a = tr * GOLDEN_ANGLE, r = tr * 0.25;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (terrainKindAt(px, py) === "meadow") { sx = px; sy = py; break; }
  }
  const st0 = {
    id: world.nextId++,
    name: mainIsl.name,
    x: sx, y: sy,
    level: 0,
    islandId: mainIsl.id,
    stock: { food: 48, wood: 24, stone: 14, sand: 8, water: 16, juice: 2, beer: 2, coffee: 0, beans: 0 },
    builtAt: 0,
  };
  world.settlements.push(st0);
  const g0 = addBuilding("granary", sx, sy, { settlementId: st0.id, granary: true });
  connectBuildingToRoad(g0, st0);

  // 初始 4 座自由散落茅舍与 2 片不规则多边形田畴 + 树状就近门前小径
  for (let i = 0; i < 4; i++) {
    const hs = findOrganicSite(sx, sy, 2.5, 7.5, BUILDING_DEFS.house.r, (px, py) => terrainKindAt(px, py) === "meadow");
    if (hs) {
      const b = addBuilding("house", hs.x, hs.y, { settlementId: st0.id });
      connectBuildingToRoad(b, st0);
    }
  }
  for (let i = 0; i < 2; i++) {
    const fs = findPolygonMeadowSite(sx, sy, 3.6, 12.8, 1.45);
    if (fs) {
      const fm = createPolygonFarm(fs.x, fs.y, "grain", st0.id);
      if (fm) connectFarmToRoad(fm, st0);
    }
  }

  // 初始 12 位先民（各佩本职百工器具）与 2 只伙伴柴犬、2 匹野马
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const px = sx + Math.cos(ang) * (1.5 + (i % 3) * 0.6);
    const py = sy + Math.sin(ang) * (1.5 + (i % 3) * 0.6);
    const pt = snapToWalkable(px, py, sx, sy) || { x: sx, y: sy };
    const ag = spawnAgent(pt.x, pt.y, { settlementId: st0.id, sex: (i & 1) ? "f" : "m" });
    ag.equipJobToolIfPossible(st0);
  }
  assignHomesContinuous();
  spawnCreature(sx + 1.4, sy + 1.1, "dog");
  spawnCreature(sx - 1.6, sy + 0.9, "dog");
  const hSpot = findOrganicSite(sx, sy, 3.0, 9.0, 0.6, (px, py) => terrainKindAt(px, py) === "meadow");
  if (hSpot) spawnCreature(hSpot.x, hSpot.y, "horse");

  logMsg(`先民登临无格碧岛，创立「${st0.name}」，顺应山水等高线自由筑舍垦田！`, "city");
  recordEpic("founding", "🏛", `开邦立基「${st0.name}」`, "先民在纯连续无格群岛建立首座家园", sx, sy);
  world.history.push({ t: 0, pop: agents.length, food: totalFood(), mood: 88, settles: 1 });
}

function simUpdate(dt) {
  if (dt <= 0) return;
  world.time += dt;
  const prevTod = world.timeOfDay;
  world.timeOfDay = (world.timeOfDay + dt / SIM.DAY_LEN) % 1;
  if (dt < SIM.DAY_LEN * 0.4) {
    if (prevTod < SIM.NIGHT_END && world.timeOfDay >= SIM.NIGHT_END) emit("dawn");
    else if (prevTod <= SIM.NIGHT_START && world.timeOfDay > SIM.NIGHT_START) emit("dusk");
  }
  const curSn = seasonOf(world.time);
  if (world._prevSeason && world._prevSeason !== curSn) {
    world._prevSeason = curSn;
    emit("season-change");
  } else if (!world._prevSeason) {
    world._prevSeason = curSn;
  }

  tickSkyAndFestivals(dt);
  tickFarmsPasturesAndProps(dt);
  tickShipsAndFleet(dt);
  roadDecayTick(dt);

  for (let i = 0; i < agents.length; i++) {
    if (!agents[i].dead) agents[i].update(dt);
  }
  for (let i = 0; i < creatures.length; i++) {
    if (!creatures[i].dead) creatures[i].update(dt);
  }

  _plannerAcc += dt;
  if (_plannerAcc >= SIM.PLANNER_INTERVAL) {
    _plannerAcc = 0;
    plannerTick();
  }

  _jobAcc += dt;
  if (_jobAcc >= (SIM.JOB_REBALANCE_EVERY || 38)) {
    _jobAcc = 0;
    jobMarketTick();
  }

  _breedAcc += dt;
  if (_breedAcc >= 45) {
    _breedAcc = 0;
    if (creatures.filter(c => !c.dead).length < 130 && world.islands.length > 0) {
      const isl = world.islands[randInt(0, world.islands.length - 1)];
      if (isl.discovered) {
        const a = rand() * Math.PI * 2, d = rand() * isl.r * 0.6;
        const px = isl.x + Math.cos(a) * d, py = isl.y + Math.sin(a) * d;
        if (terrainKindAt(px, py) === "meadow") spawnCreature(px, py, ["deer", "rabbit", "goat", "fox"][randInt(0, 3)]);
      }
    }
  }

  _histAcc += dt;
  if (_histAcc >= 22) {
    _histAcc = 0;
    const live = agents.filter(a => !a.dead);
    const avgMood = live.length ? live.reduce((s, a) => s + a.mood, 0) / live.length : 80;
    world.history.push({
      t: world.time,
      pop: live.length,
      food: totalFood(),
      mood: Math.round(avgMood),
      settles: world.settlements.length,
    });
    if (world.history.length > 180) world.history.shift();
  }
}
