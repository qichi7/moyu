"use strict";
// ============ 无格连续世界快照序列化与 PNG tEXt 元数据存档系统（v1.0.0 方案 C） ============
// 支持将完整连续地形状态（高斯造海核、样条河流、有机透镜、多边形农田牧场、渴望路径弯路网、跨海拱桥、小人与生灵）
// 嵌入游戏实景截图 PNG 的 tEXt 块（关键字 XJSJ_V1_SAVE），一张截图即是完整世界存档。

const SAVE_MAGIC = "XJSJ_V1_SAVE";
const SAVE_SCHEMA = 1;

const _CRC32_TAB = (() => {
  const tab = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    tab[n] = c >>> 0;
  }
  return tab;
})();

function _crc32(bytes, start, end) {
  let c = 0xFFFFFFFF;
  for (let i = start; i < end; i++) c = _CRC32_TAB[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function saveSerialize() {
  const payload = {
    magic: SAVE_MAGIC,
    schema: SAVE_SCHEMA,
    build: BUILD_ID,
    savedAt: Date.now(),
    seed: world.seed,
    rng: rngSnapshot(),
    time: world.time,
    timeOfDay: world.timeOfDay,
    era: world.era,
    nextId: world.nextId,
    maxGen: world.maxGen,
    tradeCount: world.tradeCount,
    earthworkCount: world.earthworkCount,
    fishCatchCount: world.fishCatchCount || 0,
    rescueCount: world.rescueCount || 0,
    marriageCount: world.marriageCount || 0,
    replantCount: world.replantCount || 0,
    lastBirthT: world._lastBirthT,
    logSeq: world.logSeq,
    foundCells: Array.from(world.foundCells),
    usedNames: Array.from(world.usedNames),
    islands: world.islands,
    earthworks: world.earthworks,
    rivers: world.rivers,
    ponds: world.ponds,
    lenses: world.lenses,
    settlements: world.settlements,
    buildings: world.buildings,
    props: world.props.map(p => ({
      id: p.id, kind: p.kind, x: p.x, y: p.y, r: p.r, scale: p.scale,
      variant: p.variant, stock: p.stock, maxStock: p.maxStock,
      regenT: p.regenT, hp: p.hp, depleted: !!p.depleted,
    })),
    farms: world.farms,
    pastures: world.pastures,
    roadNodes: world.roadNodes.map(n => ({ id: n.id, x: n.x, y: n.y, hub: !!n.hub, pinned: !!n.pinned })),
    roadEdges: world.roadEdges.map(e => ({ id: e.id, a: e.a, b: e.b, traffic: e.traffic, lamp: !!e.lamp, ford: e.ford || null })),
    bridges: world.bridges,
    tasks: world.tasks.filter(t => !t.done).map(t => {
      const m = t.meta || {};
      return {
        id: t.id, type: t.type, x: t.x, y: t.y,
        progress: t.progress, need: t.need, job: t.job, maxWorkers: t.maxWorkers,
        done: !!t.done, createdAt: t.createdAt,
        workerIds: (t.workers || []).map(w => w.id),
        meta: {
          bType: m.bType, seaAngle: m.seaAngle, crop: m.crop, drink: m.drink,
          mode: m.mode, tx: m.tx, ty: m.ty, settleId: m.settleId || null, treeKind: m.treeKind || null,
          propId: m.prop ? m.prop.id : null,
          bridgeId: m.bridge ? m.bridge.id : null,
          ruinId: m.ruin ? m.ruin.id : null,
          islBId: m.islB ? m.islB.id : null,
        },
      };
    }),
    ships: world.ships.map(sh => ({
      id: sh.id, kind: sh.kind, trade: !!sh.trade, boat: !!sh.boat, rescue: !!sh.rescue,
      x: sh.x, y: sh.y, ang: sh.ang,
      state: sh.state, homeX: sh.homeX, homeY: sh.homeY, prov: sh.prov, dist: sh.dist,
      revealCd: sh.revealCd, toX: sh.toX, toY: sh.toY,
      settleId: sh.settleId, fromSettleId: sh.fromSettleId, toSettleId: sh.toSettleId,
      cargoItem: sh.cargoItem, cargoAmt: sh.cargoAmt,
      returnItem: sh.returnItem, returnAmt: sh.returnAmt,
      hold: sh.hold || 0, fishT: sh.fishT || 0, strandedT: sh.strandedT || 0,
      targetShipId: sh.targetShipId || null,
      sailorId: sh.sailor ? sh.sailor.id : null,
    })),
    relics: world.relics,
    epics: world.epics,
    history: world.history,
    logs: world.logs,
    sky: {
      storm: world.storm, meteor: world.meteor, rain: world.rain,
      rainbow: world.rainbow, aurora: world.aurora, mirage: world.mirage, festival: world.festival,
    },
    agents: agents.map(a => ({
      id: a.id, sex: a.sex, surname: a.surname, name: a.name,
      x: a.x, y: a.y, face: a.face, faceHoldT: a.faceHoldT, phase: a.phase,
      age: a.age, gen: a.gen, fatherId: a.fatherId, motherId: a.motherId,
      partnerId: a.partnerId || null,
      mentor: a.mentor, friendId: a.friendId, native: a.native,
      adventure: a.adventure, diligence: a.diligence, skill: a.skill,
      job: a.job, hobby: a.hobby,
      hunger: a.hunger, thirst: a.thirst, energy: a.energy, mood: a.mood, speed: a.speed,
      state: a.state === "walk" && !a.waypoints ? "idle" : a.state,
      waypoints: a.waypoints, wpIdx: a.wpIdx, actionT: a.actionT, thinkCd: a.thinkCd,
      homeId: a.homeId, settlementId: a.settlementId,
      carry: a.carry, pack: a.pack, tools: a.tools || [],
      drunkT: a.drunkT, coffeeT: a.coffeeT, cheerT: a.cheerT, loveVfxT: a.loveVfxT || 0,
      depressed: a.depressed, sick: a.sick, dead: a.dead, deathReason: a.deathReason,
      mountId: a.mount ? a.mount.id : null,
      taskId: a.task ? a.task.id : null,
      lastRoadNodeId: a._lastRoadNode ? a._lastRoadNode.id : null,
      footX: a._footX, footY: a._footY,
    })),
    creatures: creatures.map(c => ({
      id: c.id, type: c.type, x: c.x, y: c.y, vx: c.vx, vy: c.vy,
      face: c.face, faceHoldT: c.faceHoldT, phase: c.phase, age: c.age,
      tamed: c.tamed, tameness: c.tameness, ownerId: c.ownerId,
      riddenById: c.riddenBy ? c.riddenBy.id : null,
      pastureId: c.pastureId, target: c.target, moveCd: c.moveCd,
      dead: c.dead, deathReason: c.deathReason,
    })),
  };
  return JSON.stringify(payload);
}

function saveDeserialize(jsonStr) {
  const d = typeof jsonStr === "string" ? JSON.parse(jsonStr) : jsonStr;
  if (!d || d.magic !== SAVE_MAGIC) {
    throw new Error("存档格式不匹配（非小世界 v1 连续世界存档）");
  }

  world.seed = d.seed | 0;
  world.noise = makeNoise(world.seed);
  world.moistNoise = makeNoise(world.seed ^ 0x5a3c91);
  rngRestore(d.rng | 0);
  world.time = d.time || 0;
  world.timeOfDay = d.timeOfDay || 0.32;
  world.era = d.era || 0;
  world.nextId = d.nextId || 1000;
  world.maxGen = d.maxGen || 1;
  world.tradeCount = d.tradeCount || 0;
  world.earthworkCount = d.earthworkCount || 0;
  world.fishCatchCount = d.fishCatchCount || 0;
  world.rescueCount = d.rescueCount || 0;
  world.marriageCount = d.marriageCount || 0;
  world.replantCount = d.replantCount || 0;
  world._lastBirthT = d.lastBirthT !== undefined ? Math.min(world.time, d.lastBirthT) : -99;
  world._prevSeason = seasonOf(world.time);
  if (typeof _logThrottle !== "undefined") _logThrottle.clear();
  world.logSeq = d.logSeq || 0;
  world.terrainVersion = (world.terrainVersion || 1) + 1;
  world.terrainEpoch = (world.terrainEpoch || 0) + 1;
  world.dirtyRects = [];

  world.foundCells = new Set(d.foundCells || []);
  world.usedNames = new Set(d.usedNames || []);
  world.islands = d.islands || [];
  world.earthworks = d.earthworks || [];
  world.rivers = d.rivers || [];
  if (typeof rebuildRiverBuckets === 'function') rebuildRiverBuckets();
  world.ponds = d.ponds || [];
  world.lenses = d.lenses || [];
  world.lensBuckets.clear();
  for (let i = 0; i < world.lenses.length; i++) _indexLens(world.lenses[i]);

  world.settlements = d.settlements || [];
  world.buildings = d.buildings || [];
  world.bldgHash.clear();
  for (let i = 0; i < world.buildings.length; i++) world.bldgHash.insert(world.buildings[i]);

  world.props = d.props || [];
  world.propHash.clear();
  for (let i = 0; i < world.props.length; i++) {
    if (!world.props[i].depleted) world.propHash.insert(world.props[i]);
  }

  world.farms = d.farms || [];
  world.pastures = d.pastures || [];
  world.bridges = d.bridges || [];
  world.relics = d.relics || [];
  world.epics = d.epics || [];
  world.history = d.history || [];
  world.logs = d.logs || [];

  const sky = d.sky || {};
  world.storm = sky.storm || null;
  world.meteor = sky.meteor || null;
  world.rain = sky.rain || null;
  world.rainbow = sky.rainbow || null;
  world.aurora = sky.aurora || null;
  world.mirage = sky.mirage || null;
  world.festival = sky.festival || null;

  // 重建渴望路径图与双向邻接引用
  const nodeById = new Map();
  world.roadNodes = (d.roadNodes || []).map(n => {
    const nd = { id: n.id, x: n.x, y: n.y, hub: !!n.hub, pinned: !!n.pinned, neighbors: [] };
    nodeById.set(nd.id, nd);
    return nd;
  });
  world.roadEdges = [];
  for (const e of (d.roadEdges || [])) {
    const nA = nodeById.get(e.a), nB = nodeById.get(e.b);
    if (!nA || !nB) continue;
    nA.neighbors.push(nB);
    nB.neighbors.push(nA);
    world.roadEdges.push({ id: e.id, a: e.a, b: e.b, nA, nB, traffic: e.traffic, lamp: !!e.lamp, ford: e.ford || null });
  }
  resetRoadIndex();

  // 重建生灵与小人实例及交叉引用
  creatures.length = 0;
  const creatureById = new Map();
  for (const cd of (d.creatures || [])) {
    const c = Object.create(Creature.prototype);
    Object.assign(c, cd);
    c.riddenBy = null;
    creatures.push(c);
    creatureById.set(c.id, c);
  }

  agents.length = 0;
  const agentById = new Map();
  for (const ad of (d.agents || [])) {
    const a = Object.create(Agent.prototype);
    Object.assign(a, ad);
    a.partnerId = ad.partnerId || null;
    a.tools = Array.isArray(ad.tools) ? ad.tools : [];
    a.pack = Array.isArray(ad.pack) ? ad.pack : [];
    a.loveVfxT = ad.loveVfxT || 0;
    a.onArrive = null;
    a.mount = ad.mountId ? (creatureById.get(ad.mountId) || null) : null;
    if (a.mount) a.mount.riddenBy = a;
    a._lastRoadNode = ad.lastRoadNodeId ? (nodeById.get(ad.lastRoadNodeId) || null) : null;
    a._footX = ad.footX;
    a._footY = ad.footY;
    a._revealCd = 0.5;
    a.task = null;
    agents.push(a);
    agentById.set(a.id, a);
  }

  // 重建任务与工匠引用
  const propById = new Map(world.props.map(p => [p.id, p]));
  const bridgeById = new Map(world.bridges.map(b => [b.id, b]));
  const bldgById = new Map(world.buildings.map(b => [b.id, b]));
  const islById = new Map(world.islands.map(isl => [isl.id, isl]));

  world.tasks = (d.tasks || []).map(td => {
    const m = td.meta || {};
    const tk = {
      id: td.id, type: td.type, x: td.x, y: td.y,
      progress: td.progress, need: td.need, job: td.job, maxWorkers: td.maxWorkers || 2,
      done: !!td.done, createdAt: td.createdAt || 0,
      workers: [],
      meta: {
        bType: m.bType, seaAngle: m.seaAngle, crop: m.crop, drink: m.drink,
        mode: m.mode, tx: m.tx, ty: m.ty, settleId: m.settleId || null, treeKind: m.treeKind || null,
        prop: m.propId ? propById.get(m.propId) : null,
        bridge: m.bridgeId ? bridgeById.get(m.bridgeId) : null,
        ruin: m.ruinId ? bldgById.get(m.ruinId) : null,
        islB: m.islBId ? islById.get(m.islBId) : null,
      },
    };
    for (const wid of (td.workerIds || [])) {
      const ag = agentById.get(wid);
      if (ag && !ag.dead) {
        tk.workers.push(ag);
        ag.task = tk;
      }
    }
    return tk;
  });

  // 重建船队引用并校验远航状态一致性（杜绝无船悬空 voyage 孤立状态与 nextId 回退冲突）
  const activeSailors = new Set();
  world.ships = (d.ships || []).map(sd => {
    const sh = Object.assign({}, sd);
    sh.sailor = sd.sailorId ? (agentById.get(sd.sailorId) || null) : null;
    if (sh.sailor) activeSailors.add(sh.sailor);
    return sh;
  });
  let maxId = world.nextId;
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (a.id >= maxId) maxId = a.id + 1;
    if (a.state === "voyage" && !activeSailors.has(a)) a.state = "idle";
  }
  for (let i = 0; i < creatures.length; i++) if (creatures[i].id >= maxId) maxId = creatures[i].id + 1;
  for (let i = 0; i < world.buildings.length; i++) if (world.buildings[i].id >= maxId) maxId = world.buildings[i].id + 1;
  world.nextId = maxId;

  return true;
}

// ---- PNG tEXt 元数据嵌入与解析（Latin-1 编码 UTF-8 字节流） ----
function _strToUtf8Bytes(str) {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
  const b = Buffer.from(str, "utf8");
  return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
}

function _utf8BytesToStr(bytes) {
  if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(bytes);
  return Buffer.from(bytes).toString("utf8");
}

function embedSaveIntoPngBytes(pngBytes, jsonStr) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (pngBytes[i] !== sig[i]) throw new Error("无效的 PNG 图像字节流");
  }
  const keyBytes = _strToUtf8Bytes(SAVE_MAGIC);
  // Base64 包装 JSON 保证纯 ASCII 兼容标准 PNG tEXt Latin-1 规范
  const b64Str = typeof btoa === "function"
    ? btoa(unescape(encodeURIComponent(jsonStr)))
    : Buffer.from(jsonStr, "utf8").toString("base64");
  const valBytes = _strToUtf8Bytes(b64Str);
  const dataLen = keyBytes.length + 1 + valBytes.length;

  const chunk = new Uint8Array(12 + dataLen);
  chunk[0] = (dataLen >>> 24) & 0xFF;
  chunk[1] = (dataLen >>> 16) & 0xFF;
  chunk[2] = (dataLen >>> 8) & 0xFF;
  chunk[3] = dataLen & 0xFF;
  // "tEXt"
  chunk[4] = 116; chunk[5] = 69; chunk[6] = 88; chunk[7] = 116;
  chunk.set(keyBytes, 8);
  chunk[8 + keyBytes.length] = 0;
  chunk.set(valBytes, 9 + keyBytes.length);

  const crc = _crc32(chunk, 4, 8 + dataLen);
  const cOff = 8 + dataLen;
  chunk[cOff] = (crc >>> 24) & 0xFF;
  chunk[cOff + 1] = (crc >>> 16) & 0xFF;
  chunk[cOff + 2] = (crc >>> 8) & 0xFF;
  chunk[cOff + 3] = crc & 0xFF;

  // 清理已有同名存档 tEXt 块并插入在 IEND 块之前（支持对已有存档 PNG 二次覆写不留旧块）
  const kept = [pngBytes.subarray(0, 8)];
  let totalKept = 8;
  let pos = 8;
  while (pos + 8 <= pngBytes.length) {
    const len = ((pngBytes[pos] << 24) | (pngBytes[pos + 1] << 16) | (pngBytes[pos + 2] << 8) | pngBytes[pos + 3]) >>> 0;
    const tp = String.fromCharCode(pngBytes[pos + 4], pngBytes[pos + 5], pngBytes[pos + 6], pngBytes[pos + 7]);
    const nextPos = Math.min(pngBytes.length, pos + 12 + len);
    if (tp === "IEND") {
      kept.push(chunk);
      totalKept += chunk.length;
      const tail = pngBytes.subarray(pos);
      kept.push(tail);
      totalKept += tail.length;
      break;
    }
    let isOldSave = false;
    if (tp === "tEXt") {
      const start = pos + 8;
      let nul = start;
      while (nul < start + len && pngBytes[nul] !== 0) nul++;
      if (_utf8BytesToStr(pngBytes.subarray(start, nul)) === SAVE_MAGIC) isOldSave = true;
    }
    if (!isOldSave) {
      const seg = pngBytes.subarray(pos, nextPos);
      kept.push(seg);
      totalKept += seg.length;
    }
    pos = nextPos;
  }

  const out = new Uint8Array(totalKept);
  let off = 0;
  for (let i = 0; i < kept.length; i++) {
    out.set(kept[i], off);
    off += kept[i].length;
  }
  return out;
}

function extractSaveFromPngBytes(pngBytes) {
  let pos = 8;
  while (pos + 8 <= pngBytes.length) {
    const len = ((pngBytes[pos] << 24) | (pngBytes[pos + 1] << 16) | (pngBytes[pos + 2] << 8) | pngBytes[pos + 3]) >>> 0;
    const tp = String.fromCharCode(pngBytes[pos + 4], pngBytes[pos + 5], pngBytes[pos + 6], pngBytes[pos + 7]);
    if (tp === "tEXt") {
      const start = pos + 8;
      let nul = start;
      while (nul < start + len && pngBytes[nul] !== 0) nul++;
      const key = _utf8BytesToStr(pngBytes.subarray(start, nul));
      if (key === SAVE_MAGIC) {
        const b64 = _utf8BytesToStr(pngBytes.subarray(nul + 1, start + len));
        const jsonStr = typeof atob === "function"
          ? decodeURIComponent(escape(atob(b64)))
          : Buffer.from(b64, "base64").toString("utf8");
        return jsonStr;
      }
    }
    if (tp === "IEND") break;
    pos += 12 + len;
  }
  throw new Error("该 PNG 图片中未找到小世界 v1 存档元数据块");
}
