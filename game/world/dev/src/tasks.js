"use strict";
// ============ 任务系统：建造 / 开荒 / 移山 / 填海 ============

let _taskId = 1;
let _taskVer = 0;   // 任务池结构/解冻版本号（供同帧任务候选预筛缓存失效）
function bumpTaskVer() { _taskVer++; }

// 存档系统入口（v0.7.0）：任务 id 序列快照/写回——读档后新任务不再与存量任务撞号（save.js 调用）
function taskIdSeqGet() { return _taskId; }
function taskIdSeqSet(v) { _taskId = v | 0; _taskVer++; }
let _lastPond = null;   // 最近挖的塘（池塘聚簇：下一个塘贴着它挖）
const tasks = {
  list: [],
};

const TASK_DEFAULT_NEED = { BUILD: 10, FARM: 9, GATHER: 4, HUNT: 6, PASTURE: 16, CAPTURE: 5, FISH: 5, PLANT: 4, QUARRY: 18, SANDPIT: 12, PLANT_BERRY: 5, BRIDGE: 3, FILL: 10, EXCAV: 8,
  SHOAL: 7, DREDGE: 8,
  WELL: 12, BREWERY: 18, PRESS: 14, ROASTERY: 16, FETCH_WATER: 4, PRESS_JUICE: 6, BREW_BEER: 8, BREW_COFFEE: 7,
  GAZEBO: 8, THEATER: 14, ARENA: 16, PARK: 30, FERRIS: 24, CAROUSEL: 16, COASTER: 20,
  BONFIRE: 10, LIGHTHOUSE: 22, WINDMILL: 18, OBSERVATORY: 28, ACADEMY: 20, MONUMENT: 24, HOTSPRING: 18, SURVEY: 14, MUSEUM: 24, MARKET: 18 };
// 工程资源消耗：架桥耗木材、造陆耗沙土、筑浅耗石材（联合库存结算，doWork 挂起 + tasksTake 跳过双处生效）；
// 制作型任务耗水/粮/豆（非联合库存：完工时从所属城市库存扣除，tasksTake 领取时同步过滤——不足跳过省工）
const TASK_RESOURCE_COST = { BRIDGE: { wood: 1 }, FILL: { sand: 1 }, SHOAL: { stone: 1 },
  PRESS_JUICE: { water: 1, food: 2 }, BREW_BEER: { water: 1, food: 3 }, BREW_COFFEE: { water: 1, beans: 2 } };

function tasksAdd(t) {
  t.id = _taskId++;
  t.progress = 0;
  t.need = t.need !== undefined ? t.need : (TASK_DEFAULT_NEED[t.type] || 0); // 兜底：漏设 need 的任务永不完工、占死名额
  t.born = world.time;   // 立项时间：任务老化防饥饿（越久越优先被领取）
  t.workers = new Set();
  if (t.type === "BUILD" || t.type === "FARM" || t.type === "PASTURE" ||
      t.type === "WELL" || t.type === "BREWERY" || t.type === "PRESS" || t.type === "ROASTERY" ||
      t.type === "BONFIRE" || t.type === "LIGHTHOUSE" || t.type === "WINDMILL" || t.type === "OBSERVATORY" ||
      t.type === "ACADEMY" || t.type === "MONUMENT" || t.type === "HOTSPRING" || t.type === "MUSEUM" || t.type === "MARKET") {
    t._origTile = tileAt(t.x, t.y);
    setTile(t.x, t.y, T.SITE); // 立项即圈地（记录原地面供冻结放弃还原，如沙滩灯塔工地）
  }
  // PARK 圈地（v0.5.0）：整个 bounding 铺 SITE 为工地；水面格登记进 waterCells（完工转浮台）
  if (t.type === "PARK") {
    t.waterCells = [];
    for (let y = t.y0; y <= t.y1; y++) for (let x = t.x0; x <= t.x1; x++) {
      const tt = tileAt(x, y);
      if (tt === T.WATER || tt === T.DEEP) t.waterCells.push(x + "," + y);
      setTile(x, y, T.SITE);
    }
  }
  tasks.list.push(t);
  _taskVer++;
  return t;
}

function tasksPending(type, excludeFrozen) {
  const out = [], list = tasks.list;
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t.done) continue;
    if (type && t.type !== type) continue;
    if (excludeFrozen && (t.blockedCount || 0) >= 3) continue;
    out.push(t);
  }
  return out;
}

// 任务 → 职业偏好映射（DIG 按 res 区分伐木/采石；CAPTURE 鱼群归渔民、牲畜归猎人）
function taskJobPref(t) {
  switch (t.type) {
    case "FARM": return "FARM";
    case "BUILD": case "BRIDGE": case "FILL": case "SHOAL": case "DREDGE": case "PASTURE": case "PLANT": case "PLANT_BERRY": case "QUARRY": case "SANDPIT": case "EXCAV":
    case "WELL": case "BREWERY": case "PRESS": case "ROASTERY":
    case "GAZEBO": case "THEATER": case "ARENA": case "PARK": case "FERRIS": case "CAROUSEL": case "COASTER":
    case "BONFIRE": case "LIGHTHOUSE": case "WINDMILL": case "OBSERVATORY":
    case "ACADEMY": case "MONUMENT": case "HOTSPRING": case "MUSEUM": case "MARKET": case "MUSEUM": return "BUILD";
    case "SURVEY": return "EXPLORE";
    case "CAPTURE": return t.creature && t.creature.type === "fish" ? "FISH" : "HUNT";
    case "HUNT": return "HUNT";
    case "FISH": return "FISH";
    case "DIG": return t.res === "stone" ? "DIG_STONE" : "DIG_WOOD";
    default: return null;
  }
}

// 小人领取任务：职业匹配者优先（不锁死，防止没人干导致停摆）；
// 工程任务资源不足时跳过（小人转去做资源采集，不空转）；
// 先做"够得着"的（blockedCount 低者优先），再按距离取最近
// 同时间步活跃候选池：后期大量冻结任务（blockedCount≥3）与缺料工程驻留 tasks.list，
// 按 (time, _taskVer, length, wood, sand, stone) 预筛一次活跃子集，同帧多居民共享遍历，行为逐位等价
let _eligT = -1, _eligVer = -1, _eligLen = -1, _eligWood = -1, _eligSand = -1, _eligStone = -1;
const _eligTasks = [];

function tasksTake(agent) {
  const list = tasks.list;
  const nList = list.length;
  if (!nList) return null;
  const woodStock = jointStock("wood");
  const sandStock = jointStock("sand");
  const stoneStock = jointStock("stone");
  const now = world.time;
  if (now !== _eligT || _taskVer !== _eligVer || nList !== _eligLen || woodStock !== _eligWood || sandStock !== _eligSand || stoneStock !== _eligStone) {
    _eligT = now; _eligVer = _taskVer; _eligLen = nList; _eligWood = woodStock; _eligSand = sandStock; _eligStone = stoneStock;
    _eligTasks.length = 0;
    for (let i = 0; i < nList; i++) {
      const t = list[i];
      if (t.done || (t.blockedCount || 0) >= 3) continue;
      const tp = t.type;
      if (tp === "BRIDGE" && woodStock < 1) continue;
      if (tp === "FILL" && sandStock < 1) continue;
      if (tp === "SHOAL" && stoneStock < 1) continue;
      _eligTasks.push(t);
    }
  }
  const nElig = _eligTasks.length;
  if (!nElig) return null;
  const ax = Math.floor(agent.x), ay = Math.floor(agent.y);   // floor：负坐标段 |0 向零截断会错一行
  const myJob = JOBS[agent.job] ? JOBS[agent.job].task : null;
  const crisisWood = Math.max(0, 8 - woodStock) * 200;
  const thirsty = agent.thirst < 35;
  let best = null, bestScore = Infinity;
  for (let i = 0; i < nElig; i++) {
    const t = _eligTasks[i];
    if (t.done) continue;
    const bc = t.blockedCount || 0;
    if (bc >= 3) continue;
    const tp = t.type;
    const cap = (tp === "BUILD" || tp === "FARM") ? 2 : 4;
    if (t.workers.size >= cap) continue;
    if (tp === "PRESS_JUICE" || tp === "BREW_BEER" || tp === "BREW_COFFEE") {
      // 制作型任务：原料在所属城市库存（非联合库存），不足则跳过领取（领了也得挂起，提前跳过省工）
      const s = ownerSettle(t.x, t.y) || nearestSettlement(t.x, t.y);
      if (!s) continue;
      const st = ensureStock(s);
      if ((st.water || 0) < 1) continue;
      if (tp === "PRESS_JUICE" && (st.food || 0) < 2) continue;
      if (tp === "BREW_BEER" && (st.food || 0) < 3) continue;
      if (tp === "BREW_COFFEE" && (st.beans || 0) < 2) continue;
    }
    const d = Math.abs(t.x - ax) + Math.abs(t.y - ay);
    const pref = t._pref !== undefined ? t._pref : (t._pref = taskJobPref(t));
    const jobMatch = tp === "SURVEY" ? ((agent.job === "explorer" || agent.hobby === "explore") ? 1 : 0) : (myJob && pref === myJob ? 1 : 0);
    const age = now - (t.born !== undefined ? t.born : now);   // 任务老化：立项越久越优先，远任务不饿死
    const crisis = (tp === "DIG" && t.res === "wood") ? crisisWood : 0;
    const natl = tp === "BRIDGE" && t.corridor ? (t.corridor.bridgeKey ? 2800 : 1500) : 0;
    const thirstFetch = thirsty && tp === "FETCH_WATER" && d <= 30 ? -800 : 0;
    const score = bc * 100000 + d * 10 - jobMatch * 5000 - age * 3 - crisis - natl + thirstFetch;
    if (score < bestScore) { bestScore = score; best = t; }
  }
  if (best) grantTaskTool(best, agent);   // 成功领取 → 首次执行对应工作自动领取工具（v0.4.0）
  return best;
}

// ---- 背包工具（v0.4.0 冻结契约）----// 任务 → 对应工具：FISH→钓竿、DIG 伐木→斧头、DIG 其他（采石等）→镐、FARM→锄头、
// BUILD 及建造类（含 BRIDGE/FILL/DOCK 等工程）→锤子。DIG 的伐木判定与 taskJobPref 同口径
// （res==="stone" 为采石，其余含缺省视为伐木——走廊/扩区随手立项的 DIG 不带 res，多为清树）
function taskToolOf(t) {
  switch (t.type) {
    case "FISH": return "rod";
    case "FARM": return "hoe";
    case "DIG": return t.res === "stone" ? "pick" : "axe";
    case "DREDGE": case "SURVEY": return "pick";
    case "BUILD": case "PASTURE": case "PLANT": case "PLANT_BERRY": case "QUARRY": case "SANDPIT":
    case "EXCAV": case "WELL": case "BREWERY": case "PRESS": case "ROASTERY":
    case "GAZEBO": case "THEATER": case "ARENA": case "PARK": case "FERRIS": case "CAROUSEL": case "COASTER":
    case "BONFIRE": case "LIGHTHOUSE": case "WINDMILL": case "OBSERVATORY":
    case "ACADEMY": case "MONUMENT": case "HOTSPRING":
    case "BRIDGE": case "FILL": case "SHOAL": case "DOCK": return "hammer";
    default: return null;   // HUNT/GATHER/CAPTURE/FETCH_WATER 等徒手活不发工具
  }
}

const _TOOL_NAMES = { rod: "钓竿", axe: "斧头", pick: "镐头", hoe: "锄头", hammer: "锤子" };

// 搬运产出入包（冻结契约 v0.4.1）：资源（木/石/沙/粮/水）先进背包 haul 槽，回仓 deposit 再入库；
// 包满装不下的差额就地入库兜底（产出不蒸发）。返回实装入包数
function grantCarry(agent, res, amount) {
  const got = agent && agent.pack ? packAdd(agent.pack, res, amount, true) : 0;
  if (got < amount) {
    const s = ownerSettle(agent.x, agent.y) || nearestSettlement(agent.x, agent.y);
    if (s) ensureStock(s)[res] += (amount - got);
  }
  return got;
}

// 发放工具：永久持有无限耐久，重复领取不加（对应工作进度 ×1.2 的加成判定在 agent.doWork）。
// 钓竿是木作：扣联合木 1，库存不足也照发（工具是劳动资料，不该被库存卡死生产），只记不同日志
function grantTaskTool(t, agent) {
  const tool = taskToolOf(t);
  if (!tool) return;
  const p = agent.pack || (agent.pack = new Array(10).fill(null));
  if (packCount(p, tool) > 0) return;   // 已持有：永久工具不重复领取
  packAdd(p, tool, 1);                  // 入槽（非 haul；工具堆叠上限 ×1）
  if (tool === "rod") {
    const ok = jointStock("wood") >= 1;
    if (ok) jointConsume("wood", 1);
    logThrottled(`${agent.name} 从仓库取了一根钓竿${ok ? "" : "（联合木料不足，仍先行发放）"}。`, 30);
  } else {
    logThrottled(`${agent.name} 从仓库取了一把${_TOOL_NAMES[tool]}。`, 30);
  }
}

function tasksRelease(t, agent) {
  if (t) t.workers.delete(agent);
}

// 生成严格 4-连通的正交栈道点列（首点为 (x0,y0)，每步曼哈顿距离恒为 1，杜绝 45° 斜角断路）
function buildOrthoCorridorPts(x0, y0, x1, y1, maxSteps, vertFirst) {
  const pts = [{ x: x0, y: y0 }];
  const cap = maxSteps || 64;
  let cx = x0, cy = y0;
  const stepAxis = horiz => {
    if (horiz) {
      const sx = Math.sign(x1 - cx);
      while (cx !== x1 && pts.length <= cap) { cx += sx; pts.push({ x: cx, y: cy }); }
    } else {
      const sy = Math.sign(y1 - cy);
      while (cy !== y1 && pts.length <= cap) { cy += sy; pts.push({ x: cx, y: cy }); }
    }
  };
  if (vertFirst) { stepAxis(false); stepAxis(true); }
  else { stepAxis(true); stepAxis(false); }
  return pts;
}

// 同步跨海大桥工程进度与合龙纪事（v0.10.0）
function syncBridgeProgress(bridgeKey, reachedEnd) {
  if (!bridgeKey || !world.bridges || !world.bridges.length) return;
  const br = world.bridges.find(b => b.key === bridgeKey);
  if (!br || !br.pts) return;
  let built = 0, seaTotal = 0;
  for (let i = 0; i < br.pts.length; i++) {
    const p = br.pts[i], tt = tileAt(p.x, p.y);
    if (tt === T.BRIDGE) { built++; seaTotal++; }
    else if (tt === T.WATER || tt === T.DEEP || tt === T.VOID) seaTotal++;
  }
  br.built = built;
  if (seaTotal > (br.total || 0)) br.total = seaTotal;
  if (!br.done && (reachedEnd || ((br.total || 0) > 0 && built >= br.total))) {
    br.done = true;
    br.built = Math.max(br.built, br.total || built);
    br.builtAt = br.builtAt || world.time;
    logMsg(`长虹卧波！「${br.fromName || "此岸"}」与「${br.toName || "彼岸"}」跨海大桥全线合龙贯通，两岛自此陆路相连！`);
    if (typeof recordEpic === "function") recordEpic("first_bridge", "🌉", "首座跨海大桥合龙", `「${br.fromName || "此岸"}」与「${br.toName || "彼岸"}」飞桥贯通沧海。`, br.fromX, br.fromY);
    emit("bridge-done", { x: br.fromX, y: br.fromY });
  }
}

// 桥工接力：刚铺完上一节桥板的工匠若精力/饱食/木材充裕，直接接手紧邻的下一节桥板，省去长途折返
function _tryRelayBridgeWorker(nt, agent) {
  if (!nt || nt.type !== "BRIDGE" || !agent || agent.dead || agent.depressed || agent.sick) return;
  if (agent.thinkCd >= 1000 || agent.task || nt.workers.size > 0) return;
  if (agent.energy <= 24 || agent.hunger <= 30 || agent.thirst <= 30 || jointStock("wood") < 1) return;
  if (walkable(nt.x + 1, nt.y) || walkable(nt.x - 1, nt.y) || walkable(nt.x, nt.y + 1) || walkable(nt.x, nt.y - 1)) {
    agent.task = nt;
    nt.workers.add(agent);
    grantTaskTool(nt, agent);
  }
}

// 跨海走廊链式推进（v0.10.0）：支持 4-连通 pts 点列与旧版 {dx,dy,remain}，自动跨越海中沙洲/既有桥、
// 零 rand 确定性点亮未揭示海峡虚空、自动开凿对岸挡路林石并在贯通时宣告合龙
function advanceBridgeCorridor(corridor, fromX, fromY, agent) {
  if (!corridor) return null;
  let pts = corridor.pts, idx = corridor.idx || 0;
  const bridgeKey = corridor.bridgeKey || "";
  if (!pts) {
    const rem = corridor.remain || 0;
    if (rem <= 0) return null;
    const dx = corridor.dx || 0, dy = corridor.dy || 0;
    if (!dx && !dy) return null;
    const tx = fromX + dx * rem, ty = fromY + dy * rem;
    pts = buildOrthoCorridorPts(fromX, fromY, tx, ty, dx && dy ? rem * 2 : rem, Math.abs(dy) > Math.abs(dx));
    idx = 1;
  }
  while (idx < pts.length) {
    const p = pts[idx], nx = p.x, ny = p.y;
    if (tileAt(nx, ny) === T.VOID) {
      generateRegion(nx - 6, ny - 6, nx + 6, ny + 6, true, true, (x, y) => Math.hypot(x - nx, y - ny) <= 5.5);
    }
    const exist = tasks.list.find(k => !k.done && k.x === nx && k.y === ny);
    if (exist) {
      if (!exist.corridor) {
        exist.corridor = { pts, idx: idx + 1, bridgeKey, remain: Math.max(0, pts.length - idx - 1) };
      }
      if ((exist.blockedCount || 0) >= 3 &&
          (walkable(nx + 1, ny) || walkable(nx - 1, ny) || walkable(nx, ny + 1) || walkable(nx, ny - 1))) {
        exist.blockedCount = 0;
        bumpTaskVer();
      }
      return exist;
    }
    const tt = tileAt(nx, ny);
    if (walkable(nx, ny)) {
      idx++;
      continue;
    }
    const nextC = { pts, idx: idx + 1, bridgeKey, remain: Math.max(0, pts.length - idx - 1) };
    if (tt === T.WATER || tt === T.DEEP) {
      const nt = tasksAdd({ type: "BRIDGE", x: nx, y: ny, corridor: nextC });
      syncBridgeProgress(bridgeKey, false);
      _tryRelayBridgeWorker(nt, agent);
      return nt;
    }
    if (TILE_META[tt] && TILE_META[tt].diggable) {
      const nt = tasksAdd({ type: "DIG", x: nx, y: ny, res: tt === T.MOUNTAIN ? "stone" : "wood", corridor: nextC });
      syncBridgeProgress(bridgeKey, false);
      return nt;
    }
    if (idx >= pts.length - 2 && idx > 0) {
      const prev = pts[idx - 1];
      if (tileAt(prev.x, prev.y) === T.BRIDGE &&
          neighborsOf(prev.x, prev.y).some(q => walkable(q.x, q.y) && tileAt(q.x, q.y) !== T.BRIDGE)) {
        syncBridgeProgress(bridgeKey, true);
        return null;
      }
    }
    break;
  }
  if (idx >= pts.length) syncBridgeProgress(bridgeKey, true);
  return null;
}

function tasksFinish(t, agent, was) {
  t.done = true;
  _taskVer++;
  // 同任务的其他工人：引用清空 + 状态复位（否则他们对已完成任务继续施工——卡死/重复结算）
  for (const w of t.workers) {
    if (w.task === t) { w.task = null; w.onArrive = null; }
    if (w.state === "work") w.state = "idle";
  }
  t.workers.clear();
  const i = tasks.list.indexOf(t);
  if (i >= 0) tasks.list.splice(i, 1);

  // 改造完成会改变通行性，解锁附近被冻结的任务
  for (let j = 0; j < tasks.list.length; j++) {
    const k = tasks.list[j];
    if (Math.abs(k.x - t.x) + Math.abs(k.y - t.y) < 30) k.blockedCount = 0;
  }

  switch (t.type) {
    case "BUILD": {
      setTile(t.x, t.y, T.HOUSE);
      // 楼层：文明时代的高楼社区任务指定 3 层；城镇辖区 2 层小楼；其余平房
      const s = world.settlements.find(k => Math.abs(k.x - t.x) + Math.abs(k.y - t.y) <= SIM.SETTLEMENT_RADIUS);
      const floors = t.floors || (s ? (s.level >= 3 ? 3 : s.level >= 2 ? 2 : 1) : 1);
      world.houses.push({ x: t.x, y: t.y, floors });
      logMsg(`新居落成（${world.houses.length} 座房屋）。`);
      emit("build-done", { x: t.x, y: t.y });
      break;
    }
    case "FARM": {
      setTile(t.x, t.y, T.FARM);
      // crop 透传（"coffee"|undefined，undefined=普通粮田——消费方须容错缺省）
      world.farms.push({ x: t.x, y: t.y, grow: randRange(0, SIM.FARM_MATURITY * 0.5), crop: t.crop });
      logMsg(`开垦新农田（共 ${world.farms.length} 块）。`);
      emit("farm-done", { x: t.x, y: t.y });
      break;
    }
    case "DIG": {
      setTile(t.x, t.y, T.GRASS);
      if (t.corridor) advanceBridgeCorridor(t.corridor, t.x, t.y, null);
      // 产出由工人背包搬运回仓：伐木得木材、采石得石材（was 由 workTile 传入——完工后 tile 已改写，不能重读）
      if (was === T.TREE) { grantCarry(agent, "wood", 6); return null; }
      if (was === T.BAMBOO) { grantCarry(agent, "wood", 4); return null; }   // 竹林：快木材（工时短产出略薄）
      if (was === T.MOUNTAIN) { grantCarry(agent, "stone", 7); return null; }
      break;
    }
    case "FILL": {
      const s = nearestSettlement(t.x, t.y);
      if (s) ensureStock(s).sand += 2;   // 挖海泥回填，就地结算
      setTile(t.x, t.y, T.SAND);
      // 该格原有鱼群被填：移除鱼群实体与库存
      const fk = t.x + "," + t.y;
      if (world.fishStock.has(fk)) {
        world.fishStock.delete(fk);
        for (let i = creatures.length - 1; i >= 0; i--) {
          const c = creatures[i];
          if (c.type === "fish" && Math.hypot(c.x - t.x - 0.5, c.y - t.y - 0.5) < 1.5) {
            const refuge = findSpot(Math.round(c.x), Math.round(c.y), 2, 8, T.WATER);
            if (refuge) { c.x = refuge.x + 0.5; c.y = refuge.y + 0.5; }
            else creatures.splice(i, 1);
          }
        }
      }
      break;
    }
    case "BRIDGE": {
      setTile(t.x, t.y, T.BRIDGE);
      logThrottled("工匠们在海峡上架起了木桥。", 30);
      if (t.corridor) {
        advanceBridgeCorridor(t.corridor, t.x, t.y, agent);
      } else if (typeof bridgeInfoAt === "function") {
        const bi = bridgeInfoAt(t.x, t.y);
        if (bi) syncBridgeProgress(bi.key, false);
      }
      break;
    }
    case "PLANT": {
      setTile(t.x, t.y, T.TREE);   // 种树：木材可持续再生
      logThrottled("居民种下了新的树苗，森林会慢慢长回来。", 30);
      break;
    }
    case "PLANT_BERRY": {
      // 种浆果：从现有丛采种培育新丛（果量 1 份起步，随时间再生到 3）
      setTile(t.x, t.y, T.BERRY);
      world.berryStock.set(t.x + "," + t.y, 1);
      logThrottled("居民培育了新的浆果丛，来年就有源源不断的果子。", 30);
      break;
    }
    case "FISH": {
      // 珍稀渔获（v0.5.0）：鱼点旁有 rare+fishJoy 物种 → 消耗一条，丰厚渔获 + 巨大喜悦 + 纪事
      let rare = null;
      for (const c of creatures) {
        const rm = CREATURE_META[c.type];
        if (!c.dead && rm.rare && rm.fishJoy &&
            Math.hypot(c.x - (t.fishX + 0.5), c.y - (t.fishY + 0.5)) < 1.5) { rare = c; break; }
      }
      if (rare && agent) {
        rare.dead = true;
        rare.deathReason = "被钓起";
        grantCarry(agent, "food", 8);
        agent.mood = Math.min(100, (agent.mood || 0) + CREATURE_META[rare.type].fishJoy);
        logMsg(`${agent.name} 钓到了珍稀的${CREATURE_META[rare.type].name}！这足以炫耀好些天。`);
        return null;
      }
      if (catchFish(t.fishX, t.fishY)) { grantCarry(agent, "food", 4); return null; }
      break;
    }
    case "GATHER": {
      // 采集：浆果/果树 → 粮；沙滩 → 沙土；蘑菇 → 一次性采粮（tile 变回草地，v0.5.0）
      if (t.res === "sand") { grantCarry(agent, "sand", 3); return null; }
      if (tileAt(t.x, t.y) === T.MUSHROOM) {
        setTile(t.x, t.y, T.GRASS);
        if (world.mushrooms) world.mushrooms.delete(t.x + "," + t.y);
        grantCarry(agent, "food", 2);
        return null;
      }
      if (gatherBerry(t.x, t.y)) { grantCarry(agent, "food", SIM.GATHER_YIELD); return null; }
      break;
    }
    case "HUNT": {
      // 狩猎：猎物从世界移除，肉由猎手背包搬运回仓；同时撤销绑同一猎物的捕获任务
      const c = t.creature;
      if (c && !c.dead) {
        c.dead = true;
        c.deathReason = "被狩猎";
        for (let i = tasks.list.length - 1; i >= 0; i--) {
          const k = tasks.list[i];
          if (k !== t && k.creature === c && !k.done) {
            for (const w of k.workers) { if (w.task === k) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
            tasks.list.splice(i, 1);
          }
        }
        grantCarry(agent, "food", huntReward(c));
        return null;
      }
      break;
    }
    case "PASTURE": {
      setTile(t.x, t.y, T.PASTURE);
      // 自动圈地：牧场四周立起围栏，圈养的牲畜从此只能在栏内活动
      // v0.5.3：环上必留一道门（T.GATE 可走）——牲畜可以自己出门在附近溜达，不必全程圈死；
      // 门优先取南侧正中，该格不可圈（水/建筑等）则取第一个可圈格，保证有环就有门
      const ring = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const tt = tileAt(t.x + dx, t.y + dy);
        if (tt === T.GRASS || tt === T.SAND) ring.push([dx, dy]);
      }
      const gate = ring.find(([dx, dy]) => dx === 0 && dy === 1) ||
                   ring.find(([dx, dy]) => dx === 0 || dy === 0) ||   // 门放在正交向（对角开门太怪）
                   ring[0] || null;
      for (const [dx, dy] of ring) {
        const isGate = gate && dx === gate[0] && dy === gate[1];
        setTile(t.x + dx, t.y + dy, isGate ? T.GATE : T.FENCE);
      }
      world.pastures.push({ x: t.x, y: t.y });
      logMsg(`新的牧场建成了，围栏圈地留了道门——牲畜偶尔会自己出门溜达。`);
      emit("farm-done", { x: t.x, y: t.y });
      break;
    }
    case "QUARRY": {
      setTile(t.x, t.y, T.QUARRY);
      world.quarries.push({ x: t.x, y: t.y });
      logMsg(`采石场在洞穴旁建成，石材将源源不断。`);
      emit("build-done", { x: t.x, y: t.y });
      break;
    }
    case "SANDPIT": {
      setTile(t.x, t.y, T.SANDPIT);
      world.sandpits.push({ x: t.x, y: t.y });
      logMsg(`河滩沙场开工，沙土供给稳定了。`);
      emit("build-done", { x: t.x, y: t.y });
      break;
    }
    case "DOCK": {
      setTile(t.x, t.y, T.DOCK);
      world.docks.push({ x: t.x, y: t.y });
      logMsg(`码头建成，航海家们开始筹划远航。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "WELL": {
      // 水井落成（tile 常量由 config 契约提供，falsy 容错防集成期半成品崩溃）
      if (T.WELL !== undefined) setTile(t.x, t.y, T.WELL);
      logMsg(`水井落成，清冽的井水近在眼前。`);
      emit("build-done", { x: t.x, y: t.y });
      break;
    }
    case "BREWERY": {
      if (T.BREWERY !== undefined) setTile(t.x, t.y, T.BREWERY);
      logMsg(`酒坊落成，粮谷将在这里酿成醉人的麦酒。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "PRESS": {
      if (T.PRESS !== undefined) setTile(t.x, t.y, T.PRESS);
      logMsg(`压榨坊落成，鲜果将在这里榨成清甜的果汁。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "ROASTERY": {
      if (T.ROASTERY !== undefined) setTile(t.x, t.y, T.ROASTERY);
      logMsg(`烘焙坊落成，咖啡豆的焦香将唤醒小镇的清晨。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "GAZEBO": {
      setTile(t.x, t.y, T.PAVILION);
      logMsg(`凉亭落成，路过的居民可以在此歇脚乘凉。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "THEATER": {
      setTile(t.x, t.y, T.THEATER);
      logMsg(`戏台搭好了，锣鼓一响全城都热闹。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "ARENA": {
      setTile(t.x, t.y, T.ARENA);
      logMsg(`斗兽场建成，勇者们有了展示胆识的舞台。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "PARK": {
      // 游乐园开园（v0.5.0）：水面格转浮台 PIER，其余工地格还原草地，门楼落成，注册进 world.parks
      for (const k of (t.waterCells || [])) {
        const [px, py] = k.split(",").map(Number);
        setTile(px, py, T.PIER);
      }
      for (let y = t.y0; y <= t.y1; y++) for (let x = t.x0; x <= t.x1; x++) {
        if (tileAt(x, y) === T.SITE) setTile(x, y, T.GRASS);
      }
      setTile(t.gx, t.gy, T.PARK_GATE);
      world.parks.push({ x: t.gx, y: t.gy, x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, water: !!t.water });
      logMsg(`游乐园开园了！摩天轮与旋转木马即将立起，全城都盼着开玩。`);
      emit("build-done", { x: t.gx, y: t.gy, wonder: true });
      break;
    }
    case "FERRIS": {
      setTile(t.x, t.y, T.FERRIS);
      logMsg(`摩天轮立起来了，坐在最高格能看到整片群岛。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "CAROUSEL": {
      setTile(t.x, t.y, T.CAROUSEL);
      logThrottled(`旋转木马转起来了，音乐盒的旋律飘出很远。`, 30);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "COASTER": {
      setTile(t.x, t.y, T.COASTER);
      logThrottled(`过山车铺完了最后一截轨道，尖叫声即将响彻园区。`, 30);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "BONFIRE": {
      setTile(t.x, t.y, T.BONFIRE);
      if (!world.bonfires.some(b => b.x === t.x && b.y === t.y)) world.bonfires.push({ x: t.x, y: t.y });
      logMsg(`篝火广场燃起温暖的火光，夜晚归来的居民有了围炉夜话的去处。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "LIGHTHOUSE": {
      setTile(t.x, t.y, T.LIGHTHOUSE);
      if (!world.lighthouses.some(b => b.x === t.x && b.y === t.y)) world.lighthouses.push({ x: t.x, y: t.y });
      logMsg(`海岸灯塔高耸入云，旋转的光束为近海船队照亮航道！`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "WINDMILL": {
      setTile(t.x, t.y, T.WINDMILL);
      if (!world.windmills.some(b => b.x === t.x && b.y === t.y)) world.windmills.push({ x: t.x, y: t.y });
      logMsg(`风车磨坊迎风转动，周边的农田灌溉与碾谷效率大幅提升。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "OBSERVATORY": {
      setTile(t.x, t.y, T.OBSERVATORY);
      if (!world.observatories.some(b => b.x === t.x && b.y === t.y)) world.observatories.push({ x: t.x, y: t.y });
      logMsg(`奇观「星象台」落成！居民仰望群星，探险视野与观星喜悦迈入新境界。`);
      if (typeof recordEpic === "function") recordEpic("first_obs", "🔭", "奇观星象台落成", "群岛仰望星空，探险视野与天象感悟迈入新境。", t.x, t.y);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "ACADEMY": {
      setTile(t.x, t.y, T.ACADEMY);
      if (!world.academies.some(b => b.x === t.x && b.y === t.y)) world.academies.push({ x: t.x, y: t.y });
      const sc = ownerSettle(t.x, t.y);
      logMsg(`书声琅琅！「${sc ? sc.name : "城邦"}」建成学堂，百工技艺与少年启蒙皆获传承。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "MONUMENT": {
      setTile(t.x, t.y, T.MONUMENT);
      const sc = ownerSettle(t.x, t.y);
      const cname = sc ? sc.name : "群岛";
      const title = world.era >= 4 ? `「${cname}」黄金盛世丰碑`
        : (world.tradeCount || 0) >= 3 ? `「${cname}」四海通商纪功碑`
        : (world.interBridges && world.interBridges.size > 0) ? `「${cname}」连岛通衢纪功碑`
        : world.docks.length > 0 ? `「${cname}」扬帆拓海纪功碑`
        : `「${cname}」开埠兴邦纪念碑`;
      if (!world.monuments.some(b => b.x === t.x && b.y === t.y)) {
        world.monuments.push({ x: t.x, y: t.y, city: cname, title, builtAt: world.time });
      }
      logMsg(`${title}巍然耸立，铭刻先民筚路蓝缕之功！`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "MARKET": {
      setTile(t.x, t.y, T.MARKET);
      if (!world.markets) world.markets = [];
      const sc = ownerSettle(t.x, t.y);
      const cname = sc ? sc.name : "城镇";
      if (!world.markets.some(m => m.x === t.x && m.y === t.y)) {
        world.markets.push({ x: t.x, y: t.y, city: cname, builtAt: world.time });
      }
      logMsg(`市列珠玑！「${cname}」建成四海奇珍市集，商贾云集、百货互通有无！`);
      if (typeof recordEpic === "function") recordEpic("first_market", "🏮", "四海奇珍市集开市", `「${cname}」建立首座奇珍市集，城际商贸愈发繁盛。`, t.x, t.y);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "MUSEUM": {
      setTile(t.x, t.y, T.MUSEUM);
      if (!world.museums) world.museums = [];
      const sc = ownerSettle(t.x, t.y);
      const cname = sc ? sc.name : "主城";
      if (!world.museums.some(m => m.x === t.x && m.y === t.y)) {
        world.museums.push({ x: t.x, y: t.y, city: cname, builtAt: world.time });
      }
      let newlyHoused = 0;
      for (const r of (world.relics || [])) {
        if (!r.housed) { r.housed = true; r.museumCity = cname; newlyHoused++; }
      }
      logMsg(newlyHoused > 0
        ? `鎏金飞檐！「${cname}」建成文明藏品阁，先期出土的 ${newlyHoused} 件上古奇珍正式入阁奉藏，福祉泽被全境！`
        : `鎏金飞檐！「${cname}」落成文明藏品阁，静候探险家自远洋与深山迎回上古遗珍。`);
      if (typeof recordEpic === "function") recordEpic("first_museum", "🏛", "文明藏品阁落成", `「${cname}」立起鎏金重檐藏品阁，奉藏千古遗珍。`, t.x, t.y);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "SURVEY": {
      if (!world.ruins) world.ruins = [];
      if (!world.relics) world.relics = [];
      let ruin = (typeof ruinAt === "function" && ruinAt(t.x, t.y)) || null;
      if (!ruin && typeof registerRuin === "function") ruin = registerRuin(t.x, t.y, "秘境古迹", false);
      if (!ruin) break;
      world.surveyCount = (world.surveyCount || 0) + 1;
      ruin.strata = (ruin.strata || 0) + 1;
      ruin.lastSurveyAt = world.time;
      const aname = agent ? agent.name : "探险家";
      if (!ruin.discoverer) ruin.discoverer = aname;
      const unfound = (typeof RELIC_CATALOG !== "undefined" ? RELIC_CATALOG : []).filter(rc => !world.relics.some(er => er.id === rc.id));
      if (!ruin.surveyed && unfound.length > 0) {
        ruin.surveyed = true;
        ruin.foundAt = world.time;
        const pickIdx = (hash2(t.x * 173 + world.relics.length * 37, t.y * 293 + 11) * unfound.length) | 0;
        const meta = unfound[Math.max(0, Math.min(unfound.length - 1, pickIdx))];
        let nearMus = null, bestMd = Infinity;
        for (const m of (world.museums || [])) {
          const md = Math.abs(m.x - t.x) + Math.abs(m.y - t.y);
          if (md < bestMd) { bestMd = md; nearMus = m; }
        }
        const housed = !!nearMus;
        const museumCity = nearMus ? nearMus.city : null;
        const rec = {
          id: meta.id, name: meta.name, icon: meta.icon, eraTag: meta.eraTag,
          bonusKey: meta.bonusKey, lore: meta.lore, blessing: meta.blessing,
          finder: aname, ruinName: ruin.name, ruinX: ruin.x, ruinY: ruin.y,
          foundAt: world.time, housed, museumCity,
        };
        world.relics.push(rec);
        ruin.relicId = meta.id;
        if (agent) {
          agent.relicsFound = (agent.relicsFound || 0) + 1;
          agent.mood = 100;
          agent.skill = Math.min(1, (agent.skill || 0) + 0.18);
        }
        logMsg(`考古奇遇！${aname} 在${ruin.origin}「${ruin.name}」发掘出${meta.eraTag}至宝【${meta.icon}${meta.name}】${housed ? `，已迎入「${museumCity}」文明藏品阁奉藏` : "，待文明藏品阁建成后即可入阁陈列"}！`);
        if (typeof recordEpic === "function") recordEpic("relic_" + meta.id, meta.icon, "出土至宝「" + meta.name + "」", `${aname} 在「${ruin.name}」发掘出${meta.eraTag}奇珍。`, ruin.x, ruin.y);
        emit("relic-found", rec);
      } else {
        ruin.surveyed = true;
        if (!ruin.foundAt) ruin.foundAt = world.time;
        const roll = (hash2(t.x * 97 + ruin.strata * 53, t.y * 191 + 7) * 4) | 0;
        const sc = ownerSettle(t.x, t.y) || nearestSettlement(t.x, t.y);
        if (roll === 0) {
          if (agent) {
            agent.skill = Math.min(1, (agent.skill || 0) + 0.26);
            agent.mood = 100;
          }
          logMsg(`考古奇遇！${aname} 在「${ruin.name}」深层破译上古百工碑铭，豁然顿悟、技艺大进！`);
        } else if (roll === 1) {
          if (agent) {
            agent.hunger = 100; agent.thirst = 100; agent.energy = 100; agent.mood = 100;
            agent.cheerT = Math.max(agent.cheerT || 0, 220);
            grantCarry(agent, "food", 6);
          }
          logMsg(`考古奇遇！${aname} 在「${ruin.name}」秘窟饮下千年灵泉甘露，疲乏尽消并采得古灵果归仓！`);
          return null;
        } else if (roll === 2 && sc) {
          const stk = ensureStock(sc);
          stk.stone += 10; stk.wood += 10; stk.food += 12;
          jointStockDirty();
          logMsg(`考古奇遇！${aname} 开启「${ruin.name}」尘封古仓，大批良材与精石运抵「${sc.name}」！`);
        } else {
          const mythPool = ["qilin", "nine_tailed_fox", "phoenix"];
          const mk = mythPool[(hash2(t.x + 31, t.y + ruin.strata * 17) * mythPool.length) | 0];
          const liveM = creatures.filter(c => !c.dead && c.type === mk).length;
          const capM = (SIM.SPECIES_CAP && SIM.SPECIES_CAP[mk]) || 3;
          const sp = neighborsOf(t.x, t.y).find(q => walkable(q.x, q.y));
          if (sp && liveM < capM) {
            spawnCreature(sp.x, sp.y, mk);
            logMsg(`考古奇遇！「${ruin.name}」古祭坛霞光共鸣，引来瑞兽${CREATURE_META[mk] ? CREATURE_META[mk].name : mk}降临秘境！`);
            emit("mythic", { x: sp.x, y: sp.y, type: mk });
          } else {
            if (agent) { agent.mood = 100; agent.skill = Math.min(1, (agent.skill || 0) + 0.16); }
            logMsg(`考古奇遇！${aname} 拓印「${ruin.name}」残卷星图，满怀喜悦而归。`);
          }
        }
      }
      break;
    }
    case "HOTSPRING": {
      setTile(t.x, t.y, T.HOTSPRING);
      if (!world.hotsprings) world.hotsprings = [];
      if (!world.hotsprings.some(b => b.x === t.x && b.y === t.y)) world.hotsprings.push({ x: t.x, y: t.y });
      const sc = ownerSettle(t.x, t.y);
      logMsg(`汤泉氤氲！「${sc ? sc.name : "山麓"}」开辟出山麓露天温泉，居民疲乏与冬寒自此有处消解。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "FETCH_WATER": {
      // 打水：完成者背包驮水回仓（haul 槽，deposit 入所属城市 water 字段）；
      // 一趟 5 桶跨两格驮（3+2，低衰减口径下一次直饮约抵 5 桶，库存才攒得起来，酿造链才有原料）
      grantCarry(agent, "water", 5);
      return null;
    }
    case "PRESS_JUICE": case "BREW_BEER": case "BREW_COFFEE": {
      // 制作：原料从所属城市库存扣除（与 tasksTake 领取过滤双处生效；不足时钳到 0 防负库存），
      // 产出直接入库不走搬运（ownerSettle 无主则最近聚落兜底，参照 FILL 就地结算写法）
      const s = ownerSettle(t.x, t.y) || nearestSettlement(t.x, t.y);
      const cost = TASK_RESOURCE_COST[t.type];
      if (s && cost) {
        const st = ensureStock(s);
        for (const k of Object.keys(cost)) st[k] = Math.max(0, (st[k] || 0) - cost[k]);
        const out = t.type === "PRESS_JUICE" ? "juice" : t.type === "BREW_BEER" ? "beer" : "coffee";
        st[out] = (st[out] || 0) + 1;
        logThrottled(t.type === "PRESS_JUICE" ? "压榨坊榨出了新鲜的果汁。"
          : t.type === "BREW_BEER" ? "酒坊酿出了一桶麦酒。" : "烘焙坊烘出了新一批咖啡。", 30);
      }
      break;
    }
    case "EXCAV": {
      // 挖塘：陆格挖成水（灌溉/养鱼的人工水域，显示为池塘）
      setTile(t.x, t.y, T.WATER);
      world.ponds.add(t.x + "," + t.y);
      _lastPond = { x: t.x, y: t.y };   // 连击记忆：下一个塘默认贴着这个挖
      logThrottled("居民挖出了新的水塘，水波在塘里荡开。", 30);
      emit("pond-done", { x: t.x, y: t.y });
      break;
    }
    case "SHOAL": {
      // 抛石筑浅（v0.13.0 人为深海→浅海）：近岸深海投石垫高为琉璃浅滩，可引鱼群聚集或供后续造陆
      if (tileAt(t.x, t.y) === T.DEEP) {
        setTile(t.x, t.y, T.WATER);
        world.humanShoalCount = (world.humanShoalCount || 0) + 1;
        if (hash2(t.x + 19, t.y + 83) < 0.35) world.fishStock.set(t.x + "," + t.y, 3);
        if (typeof recordSeaFlash === "function") recordSeaFlash(t.x, t.y, "shoal");
        logThrottled("工匠们抛石填渊，将一处近岸深海垫筑为碧波浅滩。", 25);
      }
      break;
    }
    case "DREDGE": {
      // 疏浚航道（v0.13.0 人为浅海→深海）：外港浅滩挖深为深海良港航槽，并产出海沙回仓
      if (tileAt(t.x, t.y) === T.WATER && !world.ponds.has(t.x + "," + t.y)) {
        const fk = t.x + "," + t.y;
        if (world.fishStock.has(fk)) {
          world.fishStock.delete(fk);
          for (let fi = creatures.length - 1; fi >= 0; fi--) {
            const c = creatures[fi];
            if (c.type === "fish" && !c.pasture && Math.hypot(c.x - t.x - 0.5, c.y - t.y - 0.5) < 1.5) {
              const refuge = findSpot(Math.round(c.x), Math.round(c.y), 1, 8, T.WATER);
              if (refuge) { c.x = refuge.x + 0.5; c.y = refuge.y + 0.5; }
              else creatures.splice(fi, 1);
            }
          }
        }
        setTile(t.x, t.y, T.DEEP);
        world.humanDredgeCount = (world.humanDredgeCount || 0) + 1;
        if (typeof recordSeaFlash === "function") recordSeaFlash(t.x, t.y, "dredge");
        logThrottled("工匠们疏浚近岸浅滩，辟出深水航槽并淘得丰厚海沙。", 25);
        grantCarry(agent, "sand", 3);
        return null;
      }
      break;
    }
    case "CAPTURE": {
      // 捕获：把野生牲畜安置进牧场；鱼群圈进水域渔场（t.dest 指定时运往该处圈养，否则原地）
      const c = t.creature;
      if (c && !c.dead && c.isWild()) {
        const dest = t.dest || t.pasture;
        c.pasture = { x: dest.x, y: dest.y };
        c.x = dest.x + 0.5; c.y = dest.y + 0.5;
        if (c.type === "fish") {
          world.fishStock.delete(dest.x + "," + dest.y);   // 圈养后走渔场产出，不再作野生钓点
          world.fishStock.delete(t.pasture.x + "," + t.pasture.y);
          logThrottled(t.dest ? "渔人把鱼苗挑到了新挖的水塘里放养。" : "渔人把鱼群圈进了水上渔场，渔场将定期供给鲜鱼。", 25);
        } else {
          logThrottled("牧民把新的牲畜赶进了牧场。", 25);
        }
      }
      break;
    }
  }
}
