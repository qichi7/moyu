"use strict";
// ============ 无网格连续空间自治文明模拟调度器（规划署 / 任务结算 / 航船 / 天象节俗 / 时代史诗） ============

let _plannerAcc = 0;
let _histAcc = 0;
let _breedAcc = 0;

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
  const st = (worker && worker.mySettlement()) || nearestSettlement(tk.x, tk.y) || world.settlements[0];
  const sk = st ? ensureStock(st) : null;

  if (tk.type === "BUILD_BLDG") {
    const bType = tk.meta.bType || "house";
    const b = addBuilding(bType, tk.x, tk.y, {
      settlementId: st ? st.id : 1,
      angle: tk.meta.seaAngle || 0,
      stone: st && st.level >= 2,
      floors: (bType === "house" && st && st.level >= 3) ? 2 : 1,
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
      // 仅招引同岛连通域内无主野生牛羊/羊驼入栏，绝不跨海瞬移已驯灵宠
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
  } else if (tk.type === "CHOP" || tk.type === "MINE" || tk.type === "FORAGE" || tk.type === "FISH") {
    const pr = tk.meta.prop;
    if (pr && !pr.depleted) {
      if (tk.type === "CHOP") {
        pr.depleted = true;
        world.propHash.remove(pr);
        if (worker) worker._setCarry("wood", pr.kind === "bamboo" ? 4 : 6);
      } else if (tk.type === "MINE") {
        if (pr.kind === "rock") { pr.depleted = true; world.propHash.remove(pr); }
        if (worker) worker._setCarry("stone", pr.kind === "cave" ? 9 : 6);
      } else if (tk.type === "FORAGE") {
        pr.stock = Math.max(0, (pr.stock || 1) - 1);
        if (worker) worker._setCarry("food", 4);
      } else if (tk.type === "FISH") {
        if (worker) worker._setCarry("food", 5);
      }
    } else if (worker) {
      worker._setCarry(tk.type === "CHOP" ? "wood" : tk.type === "MINE" ? "stone" : "food", 4);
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
      // 若对岸尚未设聚落，立即登岸开拓分城并将桥头接入新邦主街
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
    addEarthwork(ex, ey, 2.7, isShoal ? 0.11 : -0.09);
    if (!isShoal && worker) worker._setCarry("sand", 3);
    logThrottled(isShoal
      ? "工匠向近岸渊薮抛石筑滩，连续海床平滑隆起化作新月浅滩。"
      : "工匠疏浚港湾外海航槽，深水良港令出港船队航速倍增。", 40, "city");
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

  // 在新岛平坦芳草地选定自由聚落中心
  let cx = isl.x, cy = isl.y;
  const spot = findOrganicSite(isl.x, isl.y, 0.5, isl.r * 0.55, 1.1, (px, py) => terrainKindAt(px, py) === "meadow");
  if (spot) { cx = spot.x; cy = spot.y; }

  const st = {
    id: world.nextId++,
    name: isl.name,
    x: cx, y: cy,
    level: 0,
    islandId: isl.id,
    stock: { food: 28, wood: 14, stone: 8, sand: 4, water: 10, juice: 0, beer: 0, coffee: 0, beans: 0 },
    builtAt: world.time,
  };
  world.settlements.push(st);
  addBuilding("granary", cx, cy, { settlementId: st.id, granary: true });

  // 新岛伴生 2 名原住民或先驱定居者
  for (let i = 0; i < 2; i++) {
    const a = spawnAgent(cx + (i === 0 ? -1.1 : 1.1), cy + 0.8, { settlementId: st.id, native: true });
    void a;
  }
  logMsg(`${founderName || "远航先驱"}登岸开辟新邦，将其命名为「${st.name}」！`, "explore");
  recordEpic("settle_" + st.id, "🏝", `开辟新邦「${st.name}」`, `${founderName || "远航先驱"}跨海拓土建立新聚落`, cx, cy);
  emit("expand", { x: cx, y: cy });
  return st;
}

function launchExplorerShip(dock, sailor) {
  const ang = dock.angle || 0;
  sailor.dismount();
  sailor.state = "voyage";
  const sx = dock.x + Math.cos(ang) * 2.1;
  const sy = dock.y + Math.sin(ang) * 2.1;
  const sh = {
    id: world.nextId++,
    kind: "ship",
    x: sx, y: sy,
    ang,
    state: "sailing",
    sailor,
    homeX: sx, homeY: sy,
    prov: 42,
    dist: 0,
    revealCd: 0,
  };
  world.ships.push(sh);
  logMsg(`航海家 ${sailor.name} 自码头扬帆入海，驶向无垠星渊！`, "explore");
  emit("ship-launch", { x: sx, y: sy });
}

function tickShipsAndFleet(dt) {
  const relicFast = hasHousedRelic("shipSpeed") ? 1.10 : 1.0;
  for (let i = world.ships.length - 1; i >= 0; i--) {
    const sh = world.ships[i];
    // 灯塔与北冥鲲鹏顺风护航加成
    let navMul = relicFast;
    for (let j = 0; j < world.buildings.length; j++) {
      const b = world.buildings[j];
      if (b.type === "lighthouse" && Math.hypot(b.x - sh.x, b.y - sh.y) <= 32) { navMul *= 1.18; break; }
    }
    for (let j = 0; j < creatures.length; j++) {
      const c = creatures[j];
      if (!c.dead && c.type === "kunpeng" && Math.hypot(c.x - sh.x, c.y - sh.y) <= 24) { navMul *= 1.22; break; }
    }
    if (world.storm && Math.hypot(world.storm.x - sh.x, world.storm.y - sh.y) <= world.storm.r) navMul *= 0.62;

    if (sh.trade) {
      const dx = sh.toX - sh.x, dy = sh.toY - sh.y;
      const d = Math.hypot(dx, dy);
      const wantAng = Math.atan2(dy, dx);
      const step = SIM.SHIP_SPEED * 0.92 * navMul * dt;
      sh.dist = (sh.dist || 0) + step;
      if (d <= step + 2.2 || sh.dist > 320) {
        const dstS = world.settlements.find(s => s.id === sh.toSettleId);
        if (dstS) {
          const sk = ensureStock(dstS);
          sk[sh.cargoItem] = (sk[sh.cargoItem] || 0) + sh.cargoAmt;
          world.tradeCount++;
          logThrottled(`红白海贸商船抵达「${dstS.name}」港湾，卸下 ${sh.cargoAmt} 份物资。`, 35, "explore");
          emit("trade-arrive", { x: sh.x, y: sh.y });
        }
        sh.dead = true;
        world.ships.splice(i, 1);
      } else {
        // 严格沿水域绕行半岛礁岸，绝不旱地行舟横穿内陆
        let moved = false;
        for (const off of [0, 0.45, -0.45, 0.92, -0.92, 1.45, -1.45, 2.1, -2.1]) {
          const ta = wantAng + off;
          const tx = sh.x + Math.cos(ta) * step;
          const ty = sh.y + Math.sin(ta) * step;
          if (rawElevationAt(tx, ty) < ELEV.WATER_MAX - 0.002) {
            sh.x = tx; sh.y = ty; sh.ang = ta; moved = true;
            break;
          }
        }
        if (!moved) {
          // 若已贴抵目的岛近岸浅滩则直接卸货入仓
          const dstS = world.settlements.find(s => s.id === sh.toSettleId);
          if (dstS && Math.hypot(dstS.x - sh.x, dstS.y - sh.y) <= 24) {
            const sk = ensureStock(dstS);
            sk[sh.cargoItem] = (sk[sh.cargoItem] || 0) + sh.cargoAmt;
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

    // 远航探索帆船
    sh.ang += (hash2((sh.id * 17 + (world.time * 2 | 0)), 733) - 0.5) * 0.55 * dt;
    if (sh.state === "return") {
      sh.ang = Math.atan2(sh.homeY - sh.y, sh.homeX - sh.x);
    }
    const step = SIM.SHIP_SPEED * navMul * dt;
    const nx = sh.x + Math.cos(sh.ang) * step;
    const ny = sh.y + Math.sin(sh.ang) * step;
    sh.prov -= 0.14 * dt;

    sh.revealCd = (sh.revealCd || 0) - dt;
    if (sh.revealCd <= 0) {
      sh.revealCd = 1.2;
      revealLens(sh.x, sh.y, 16 + (hasHousedRelic("reveal") ? 3 : 0));
    }

    const e = rawElevationAt(nx, ny);
    if (e >= ELEV.WATER_MAX) {
      // 触岸登陆：若为未定居新岛则当场命名立邦！
      const hitIsl = islandOfPoint(nx, ny) || world.islands.find(isl => Math.hypot(isl.x - nx, isl.y - ny) <= isl.r * 1.38 + 8);
      if (hitIsl && !hitIsl.settled && sh.dist > 12) {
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
      }
      if (sh.state === "return" || sh.dist > 26 || sh.prov <= 0) {
        if (sh.sailor && !sh.sailor.dead) {
          const fb = nearestSettlement(nx, ny) || world.settlements[0];
          const landPt = snapToWalkable(nx, ny, sh.x, sh.y) || { x: fb.x, y: fb.y };
          sh.sailor.x = landPt.x; sh.sailor.y = landPt.y;
          sh.sailor.state = "idle";
        }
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
    if (!f.irrigated && !world.rain && !dragonNear) {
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

  // 浆果果树再生与采石场/筛沙场自动产出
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
  if (!world.mirage && !world.rain && !isNight && curSeason !== "winter" && hash2((t * 0.25) | 0, 7411) < 0.006 * dt * 4) {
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
    const mainS = world.settlements[0];
    if (mainS && (monthIdx === 0 || monthIdx === 4 || monthIdx === 8 || monthIdx === 11)) {
      const fMap = {
        0: { kind: "spring", name: "春耕花朝祭" },
        4: { kind: "summer", name: "夏至流光河灯节" },
        8: { kind: "autumn", name: "金秋丰年庙会" },
        11:{ kind: "winter", name: "冬至围炉岁宴" },
      };
      const fm = fMap[monthIdx];
      world.festival = { t0: t, dur: 24, kind: fm.kind, name: fm.name, city: mainS.name, x: mainS.x, y: mainS.y };
      logThrottled(`岁时良辰！「${mainS.name}」隆重举行「${fm.name}」，万家欢腾！`, 75, "life");
      emit("feast", { x: mainS.x, y: mainS.y });
    }
  }
}

function _findSettlementHarborWater(st, towardX, towardY) {
  // 优先取该聚落所属码头外海泊位，次选沿目标方向最近的浅海水域锚点（杜绝商船旱地行舟）
  const dock = world.buildings.find(b => b.type === "dock" && (b.settlementId === st.id || Math.hypot(b.x - st.x, b.y - st.y) <= 22));
  if (dock) {
    const wx = dock.x + Math.cos(dock.angle || 0) * 2.3;
    const wy = dock.y + Math.sin(dock.angle || 0) * 2.3;
    if (rawElevationAt(wx, wy) < ELEV.WATER_MAX - 0.004) return { x: wx, y: wy };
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

function plannerTick() {
  const liveAgents = agents.filter(a => !a.dead && a.state !== "voyage");
  const pop = agents.filter(a => !a.dead).length;
  if (!pop || !world.settlements.length) return;

  // 清理已完成旧任务与超时无人可达的悬空任务（防止未通桥外岛任务卡死队列）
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
  const pendingBldg = bt => world.tasks.filter(k => !k.done && k.type === "BUILD_BLDG" && k.meta.bType === bt).length;

  assignHomesContinuous();
  const mainS = activeSettles[0] || world.settlements[0];

  // 1. 自由居舍扩张（黄金螺线蓝噪声落位，彻底无网格）
  const houses = world.buildings.filter(b => b.type === "house" || b.type === "granary");
  let cap = 0;
  for (let i = 0; i < houses.length; i++) cap += houses[i].granary ? 2 : (2 + (houses[i].floors || 1));
  if (cap <= pop + 2 && pendingBldg("house") < 2) {
    const targetS = activeSettles[activeSettles.length - 1] || mainS;
    const site = findOrganicSite(targetS.x, targetS.y, 2.2, 13.5, BUILDING_DEFS.house.r,
      (px, py) => terrainKindAt(px, py) === "meadow");
    if (site) {
      addTask("BUILD_BLDG", site.x, site.y, BUILDING_DEFS.house.need, "builder", { bType: "house" });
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
        if (pSite) addTask("DIG_POND", pSite.x, pSite.y, 10, "builder");
      }
      addTask("POLY_FARM", fSite.x, fSite.y, 10, "farmer", { crop: "grain" });
    }
  }
  if (world.era >= 2 && world.farms.filter(f => f.crop === "coffee").length < Math.max(1, Math.floor(pop / 18)) && pendingOf("POLY_FARM") < 1) {
    const cSite = findPolygonMeadowSite(mainS.x, mainS.y, 3.5, 15.5, 1.4);
    if (cSite) addTask("POLY_FARM", cSite.x, cSite.y, 11, "farmer", { crop: "coffee" });
  }

  // 3. 多边形木围栏牧场
  if (world.pastures.length < Math.max(1, Math.floor(pop / 16)) && pendingOf("POLY_PASTURE") < 1) {
    const pSite = findPolygonMeadowSite(mainS.x, mainS.y, 4.2, 16.0, 1.75);
    if (pSite) addTask("POLY_PASTURE", pSite.x, pSite.y, 13, "hunter");
  }

  // 4. 木材、石矿、野果与近岸渔获补给
  const sk0 = ensureStock(mainS);
  if (sk0.wood < 24 && pendingOf("CHOP") < 3) {
    const tr = world.propHash.nearest(mainS.x, mainS.y, 28, p => !p.depleted && (p.kind === "tree" || p.kind === "bamboo"));
    if (tr) addTask("CHOP", tr.x, tr.y, 4.5, "woodcutter", { prop: tr });
  }
  if (sk0.stone < 18 && pendingOf("MINE") < 2) {
    const rk = world.propHash.nearest(mainS.x, mainS.y, 32, p => !p.depleted && (p.kind === "rock" || p.kind === "cave"));
    if (rk) addTask("MINE", rk.x, rk.y, 6.5, "miner", { prop: rk });
  }
  if (sk0.food < pop * 2.4 && pendingOf("FORAGE") < 2) {
    const br = world.propHash.nearest(mainS.x, mainS.y, 28, p => !p.depleted && (p.kind === "berry" || p.kind === "fruit" || p.kind === "mushroom") && p.stock > 0);
    if (br) addTask("FORAGE", br.x, br.y, 3.8, "farmer", { prop: br });
    const fs = world.propHash.nearest(mainS.x, mainS.y, 28, p => !p.depleted && p.kind === "fish_spot");
    if (fs && pendingOf("FISH") < 2) addTask("FISH", fs.x, fs.y, 4.5, "fisher", { prop: fs });
  }

  // 5. 自由地标、码头、奇观、工坊与游乐园按时代生长
  const hasBldg = tp => world.buildings.some(b => b.type === tp) || pendingBldg(tp) > 0;
  if (world.era >= 1) {
    if (!hasBldg("well")) {
      const s = findOrganicSite(mainS.x, mainS.y, 2.0, 8.5, 0.85, (px, py) => terrainKindAt(px, py) === "meadow");
      if (s) addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS.well.need, "builder", { bType: "well" });
    }
    if (!hasBldg("dock")) {
      const ds = findShorelineSite(mainS.x, mainS.y, 19, 1.1);
      if (ds) addTask("BUILD_BLDG", ds.x, ds.y, BUILDING_DEFS.dock.need, "builder", { bType: "dock", seaAngle: ds.seaAngle });
    }
    if (!hasBldg("bonfire") && pop >= 12) {
      const s = findOrganicSite(mainS.x, mainS.y, 2.0, 7.5, 0.9, (px, py) => terrainKindAt(px, py) === "meadow");
      if (s) addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS.bonfire.need, "builder", { bType: "bonfire" });
    }
    if (!hasBldg("pavilion") && pop >= 10) {
      const s = findOrganicSite(mainS.x, mainS.y, 2.8, 10.5, 0.9, (px, py) => terrainKindAt(px, py) === "meadow");
      if (s) addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS.pavilion.need, "builder", { bType: "pavilion" });
    }
  }
  if (world.era >= 2) {
    const era2List = ["windmill", "academy", "brewery", "press", "market", "theater", "museum", "monument"];
    for (let i = 0; i < era2List.length; i++) {
      const bt = era2List[i];
      if (!hasBldg(bt)) {
        const s = findOrganicSite(mainS.x, mainS.y, 2.6, 13.5, BUILDING_DEFS[bt].r, (px, py) => terrainKindAt(px, py) === "meadow");
        if (s) { addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS[bt].need, "builder", { bType: bt }); break; }
      }
    }
    if (!hasBldg("lighthouse")) {
      const ls = findShorelineSite(mainS.x, mainS.y, 20, 1.0);
      if (ls) addTask("BUILD_BLDG", ls.x, ls.y, BUILDING_DEFS.lighthouse.need, "builder", { bType: "lighthouse", seaAngle: ls.seaAngle });
    }
    if (!hasBldg("hotspring")) {
      const hs = findOrganicSite(mainS.x, mainS.y, 4.0, 17.5, 1.0, (px, py) => {
        const e = rawElevationAt(px, py);
        return e >= 0.58 && e <= ELEV.FOOTHILL_MAX;
      }, 96);
      if (hs) addTask("BUILD_BLDG", hs.x, hs.y, BUILDING_DEFS.hotspring.need, "builder", { bType: "hotspring" });
    }
  }
  if (world.era >= 3) {
    for (const bt of ["roastery", "observatory", "park_gate", "ferris", "carousel", "coaster"]) {
      if (!hasBldg(bt)) {
        const anchor = world.buildings.find(b => b.type === "park_gate") || mainS;
        const rMax = bt === "ferris" || bt === "carousel" || bt === "coaster" ? 5.5 : 14.5;
        const s = findOrganicSite(anchor.x, anchor.y, 1.9, rMax, BUILDING_DEFS[bt].r, (px, py) => terrainKindAt(px, py) === "meadow");
        if (s) { addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS[bt].need, "builder", { bType: bt }); break; }
      }
    }
  }

  // 饮品酿造与烘焙任务
  if (pendingOf("CRAFT_DRINK") < 1) {
    if (world.buildings.some(b => b.type === "brewery") && sk0.food > 30 && (sk0.beer || 0) < 4) {
      const b = world.buildings.find(x => x.type === "brewery");
      addTask("CRAFT_DRINK", b.x, b.y, 6, "farmer", { drink: "beer" });
    } else if (world.buildings.some(b => b.type === "roastery") && (sk0.beans || 0) >= 1 && (sk0.coffee || 0) < 4) {
      const b = world.buildings.find(x => x.type === "roastery");
      addTask("CRAFT_DRINK", b.x, b.y, 6, "farmer", { drink: "coffee" });
    } else if (world.buildings.some(b => b.type === "press") && sk0.food > 24 && (sk0.juice || 0) < 4) {
      const b = world.buildings.find(x => x.type === "press");
      addTask("CRAFT_DRINK", b.x, b.y, 5, "farmer", { drink: "juice" });
    }
  }

  // 6. 任意角度跨海木石拱桥立项与高斯土方造海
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
  if (world.era >= 2 && world.earthworks.length < 8 && pendingOf("EARTHWORK") < 1 && rand() < 0.18) {
    const dk = world.buildings.find(b => b.type === "dock" && hasWorkerFor(b.x, b.y));
    if (dk) {
      const ex = dk.x + Math.cos(dk.angle) * 3.6, ey = dk.y + Math.sin(dk.angle) * 3.6;
      if (terrainKindAt(ex, ey) === "water" && rawElevationAt(ex, ey) > 0.25) {
        addTask("EARTHWORK", dk.x, dk.y, 11, "builder", { mode: "dredge", tx: ex, ty: ey });
      }
    }
  }

  // 7. 远岛上古遗迹考古发掘（仅针对已有居民或跨海拱桥可达的遗迹立项，防止未登陆孤岛任务永久卡队）
  if (pendingOf("SURVEY") < 1) {
    const ru = world.buildings.find(b => b.type === "ruin" && (b.surveyed || 0) < 2 && isRevealed(b.x, b.y) && hasWorkerFor(b.x, b.y));
    if (ru) addTask("SURVEY", ru.x, ru.y, 12, "explorer", { ruin: ru });
  }

  // 8. 城际海上商船调配（严格自港口水域起航驶向彼岸港湾水域）
  if (world.settlements.length >= 2 && world.buildings.some(b => b.type === "dock") &&
      world.ships.filter(s => s.trade).length < 2 && rand() < 0.35) {
    const sA = world.settlements[0];
    const sB = world.settlements[1 + randInt(0, world.settlements.length - 2)];
    if (sB && sB.id !== sA.id && ensureStock(sA).food > 36) {
      const wA = _findSettlementHarborWater(sA, sB.x, sB.y);
      const wB = _findSettlementHarborWater(sB, sA.x, sA.y);
      if (wA && wB) {
        const batch = world.buildings.some(b => b.type === "market") ? 15 : 12;
        ensureStock(sA).food -= batch;
        world.ships.push({
          id: world.nextId++, kind: "merchant", trade: true, state: "trading",
          x: wA.x, y: wA.y, toX: wB.x, toY: wB.y, toSettleId: sB.id,
          ang: Math.atan2(wB.y - wA.y, wB.x - wA.x), cargoItem: "food", cargoAmt: batch, dist: 0, revealCd: 0,
        });
      }
    }
  }

  // 9. 新生代繁衍与世代宗族传承（生态承载上限 76 人 + 自然繁衍节律）
  if (pop < 76 && totalFood() > 26 + pop * 1.1 && cap > pop &&
      (world.time - (world._lastBirthT === undefined ? -99 : world._lastBirthT)) >= 14 && rand() < 0.22) {
    world._lastBirthT = world.time;
    const allLive = agents.filter(a => !a.dead);
    const adults = allLive.filter(a => a.age >= 20 && a.age <= 60);
    if (adults.length >= 2) {
      const m = adults[randInt(0, adults.length - 1)];
      const opp = adults.filter(a => a !== m && a.sex !== m.sex);
      const pool = opp.length ? opp : adults.filter(a => a !== m);
      const f = pool[randInt(0, pool.length - 1)] || m;
      const hm = m.myHome() || mainS;
      const gen = Math.max(m.gen || 1, f.gen || 1) + 1;
      if (gen > world.maxGen) {
        world.maxGen = gen;
        if (gen >= 3) recordEpic("gen_" + gen, "👨‍👩‍👧", `氏族绵延第 ${gen} 代`, `${m.surname}氏家族迎来第 ${gen} 代新生命`, hm.x, hm.y);
      }
      const pt = snapToWalkable(hm.x + (rand() - 0.5) * 1.2, hm.y + 0.6, hm.x, hm.y) || { x: mainS.x, y: mainS.y };
      const child = spawnAgent(pt.x, pt.y, {
        surname: rand() < 0.5 ? m.surname : f.surname,
        age: 0.2,
        gen,
        motherId: m.sex === "f" ? m.id : f.id,
        fatherId: m.sex === "m" ? m.id : f.id,
        settlementId: m.settlementId,
      });
      ensureStock(mainS).food = Math.max(0, ensureStock(mainS).food - 4);
      assignHomesContinuous();
      logMsg(`新生命降临！${m.name} 与 ${f.name} 喜迎第 ${gen} 代孩童 ${child.name}（总人口 ${pop + 1}）。`, "life");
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
  world._lastBirthT = -99;
  world._prevSeason = "spring";
  world.usedNames.clear();
  _logThrottle.clear();
  resetRoadIndex();
  agents.length = 0;
  creatures.length = 0;
  _plannerAcc = 0; _histAcc = 0; _breedAcc = 0;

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

  // 初始 12 位先民与 2 只伙伴柴犬、2 匹野马
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const px = sx + Math.cos(ang) * (1.5 + (i % 3) * 0.6);
    const py = sy + Math.sin(ang) * (1.5 + (i % 3) * 0.6);
    const pt = snapToWalkable(px, py, sx, sy) || { x: sx, y: sy };
    spawnAgent(pt.x, pt.y, { settlementId: st0.id });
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
