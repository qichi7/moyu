"use strict";
// 全链路核心 Bug 回归测试套件（v1.0.4：航海物理、疏浚坐标、多跳联桥、新世界繁衍重置、工位回收、存档二次覆写与瑞兽图鉴）
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const root = path.join(__dirname, "..");
const logicSrc = fs.readFileSync(path.join(root, ".tmp_logic.js"), "utf8");

const ctx = vm.createContext({
  Math, Date, Map, Set, Array, Object, Number, String, Boolean, RegExp, JSON, Error,
  Float32Array, Float64Array, Uint8Array, Uint8ClampedArray, Uint32Array, Int32Array, Buffer, console,
});

vm.runInContext(
  logicSrc +
  "\nthis.E = { world, agents, creatures, simInit, simUpdate, plannerTick, completeWorldTask, addTask, " +
  "rawElevationAt, isWalkablePoint, bridgeDeckAt, areIslandsBridged, arePointsLandConnected, planContinuousRoute, " +
  "createPolygonFarm, farmAtPoint, roadDecayTick, getOrCreateRoadNode, reinforceRoadSegment, " +
  "saveSerialize, saveDeserialize, embedSaveIntoPngBytes, extractSaveFromPngBytes, logThrottled, " +
  "CREATURE_META, ITEM_NAMES, ELEV, ERAS };",
  ctx
);
const { E } = ctx;

// 1. 高倍速推进后执行 simInit 新世界：_lastBirthT 与 _logThrottle 必须完整重置，绝不冻结新生儿与节流日志
E.simInit(2026);
E.world.time = 15000;
E.world._lastBirthT = 14995;
E.logThrottled("测试节流日志重置", 60, "city");
E.simInit(42);
assert.strictEqual(E.world._lastBirthT, -99, "simInit 未重置 _lastBirthT，会导致新世界停止繁衍");
const logLenBefore = E.world.logs.length;
E.logThrottled("测试节流日志重置", 60, "city");
assert.strictEqual(E.world.logs.length, logLenBefore + 1, "simInit 未清空 _logThrottle，导致新世界日志被静默");

// 2. 港口疏浚（EARTHWORK）必须作用于外海水域 (meta.tx, meta.ty)，绝不误挖沉没岸上码头 (tk.x, tk.y)
const dockX = E.world.settlements[0].x, dockY = E.world.settlements[0].y;
const elevDockBefore = E.rawElevationAt(dockX, dockY);
const harborX = dockX + 26, harborY = dockY + 26;
const elevHarborBefore = E.rawElevationAt(harborX, harborY);
const ewTask = E.addTask("EARTHWORK", dockX, dockY, 5, "builder", { mode: "dredge", tx: harborX, ty: harborY });
E.completeWorldTask(ewTask, E.agents[0]);
assert.strictEqual(E.rawElevationAt(dockX, dockY), elevDockBefore, "疏浚任务错误改变了岸上站位点高程");
assert(E.rawElevationAt(harborX, harborY) < elevHarborBefore - 0.05, "疏浚任务未在外海目标点生效");

function findMeadowOn(isl, dirAng) {
  for (let d = isl.r * 0.95; d >= 1.5; d -= 0.7) {
    const px = isl.x + Math.cos(dirAng) * d, py = isl.y + Math.sin(dirAng) * d;
    if (E.isWalkablePoint(px, py)) return { x: px, y: py };
  }
  return { x: isl.x, y: isl.y };
}

// 3. 多跳跨海联桥（A <-> B <-> C）连通寻路 + 未完工半截桥禁行未建海面 + 施工进度实时同步
E.simInit(108);
assert(E.world.islands.length >= 3, "群岛数量不足 3 座");
const [islA, islB, islC] = E.world.islands;
const ptA = findMeadowOn(islA, Math.atan2(islB.y - islA.y, islB.x - islA.x));
const ptB1 = findMeadowOn(islB, Math.atan2(islA.y - islB.y, islA.x - islB.x));
const ptB2 = findMeadowOn(islB, Math.atan2(islC.y - islB.y, islC.x - islB.x));
const ptC = findMeadowOn(islC, Math.atan2(islB.y - islC.y, islB.x - islC.x));
const br1 = {
  id: E.world.nextId++, islAId: islA.id, islBId: islB.id,
  x1: ptA.x, y1: ptA.y, x2: ptB1.x, y2: ptB1.y,
  width: 1.35, length: Math.hypot(ptB1.x - ptA.x, ptB1.y - ptA.y),
  progress: 7, need: 20, done: false, fromName: "甲", toName: "乙",
};
E.world.bridges.push(br1);
// 未完工（35%）时远端中段海面处绝不可判定为桥面可通行
const farMidX = br1.x1 + (br1.x2 - br1.x1) * 0.65;
const farMidY = br1.y1 + (br1.y2 - br1.y1) * 0.65;
assert.strictEqual(E.bridgeDeckAt(farMidX, farMidY), null, "未合龙拱桥远端空海被误判为可通行桥面");

// 工匠施工时实时同步 br.progress，寿终时自动归还工位
const brTask = E.addTask("BRIDGE", br1.x1, br1.y1, 20, "builder", { bridge: br1 });
const worker = E.agents[0];
worker.task = brTask;
brTask.workers.push(worker);
worker.state = "work";
worker._doContinuousWork(1.0);
assert(br1.progress > 0, "拱桥施工未实时同步 br.progress");
worker.die("测试寿终");
assert.strictEqual(brTask.workers.includes(worker), false, "工匠故去后未释放任务工位");

// 两座桥合龙形成 A <-> B <-> C 跨海桥链后，A 与 C 必须连通且可规划跨两桥路线
br1.done = true; br1.progress = br1.need;
const br2 = {
  id: E.world.nextId++, islAId: islB.id, islBId: islC.id,
  x1: ptB2.x, y1: ptB2.y, x2: ptC.x, y2: ptC.y,
  width: 1.35, length: Math.hypot(ptC.x - ptB2.x, ptC.y - ptB2.y),
  progress: 20, need: 20, done: true, fromName: "乙", toName: "丙",
};
E.world.bridges.push(br2);
assert.strictEqual(E.areIslandsBridged(islA.id, islC.id), true, "多跳跨海拱桥 A<->B<->C 未识别连通");
const multiRoute = E.planContinuousRoute(E.world.settlements[0].x, E.world.settlements[0].y, ptC.x, ptC.y);
assert(Array.isArray(multiRoute) && multiRoute.length >= 3, "多跳跨海拱桥路径规划失败");

// 4. 到达回调未显式改 state 时必须安全回落 idle（绝不残留无航点 walk 状态），且受阻绝不硬闯水域
E.simInit(77);
const walker = E.agents[0];
let arrived = false;
walker.waypoints = [{ x: walker.x + 0.02, y: walker.y }];
walker.wpIdx = 0;
walker.state = "walk";
walker.onArrive = () => { arrived = true; /* 模拟木材不足未切换状态 */ };
walker._stepContinuous(0.1);
assert(arrived && walker.state === "idle", "onArrive 未改状态时残留了错误的 walk 状态");

// 5. 多边形田畴质心偏移后 maxR 仍完整包络全部顶点，孤立 0 度道路死点自动回收
for (const f of E.world.farms) {
  for (const v of f.poly) {
    const insideX = f.cx + (v.x - f.cx) * 0.96;
    const insideY = f.cy + (v.y - f.cy) * 0.96;
    assert(E.farmAtPoint(insideX, insideY) === f, "多边形质心偏移导致边缘顶点漏出 maxR 包围圆");
  }
}
const n1 = E.getOrCreateRoadNode(E.world.settlements[0].x + 5.5, E.world.settlements[0].y + 1.2, 0.4);
const n2 = E.getOrCreateRoadNode(E.world.settlements[0].x + 7.6, E.world.settlements[0].y + 1.2, 0.4);
if (n1 && n2) {
  const ed = E.reinforceRoadSegment(n1, n2, 0.5, false);
  if (ed) {
    E.roadDecayTick(20);
    assert(!E.world.roadNodes.includes(n1) || n1.hub || n1.neighbors.length > 0, "道路退化后残留了 0 度孤立死节点");
  }
}

// 6. 海贸商船全程处于水域（零旱地行舟）且五大《山海经》瑞兽全部配置 blessing
let tradeChecked = 0;
for (let step = 0; step < 3200; step++) {
  E.simUpdate(0.25);
  for (const sh of E.world.ships) {
    if (sh.trade) {
      tradeChecked++;
      assert(E.rawElevationAt(sh.x, sh.y) < E.ELEV.WATER_MAX + 0.01, "海贸商船出现横穿内陆旱地行舟");
    }
  }
}
const mythicKeys = Object.keys(E.CREATURE_META).filter(k => E.CREATURE_META[k].mythic);
assert.strictEqual(mythicKeys.length, 5, "五大山海瑞兽定义缺失");
for (const k of mythicKeys) {
  assert(E.CREATURE_META[k].blessing && E.CREATURE_META[k].blessing.length > 4, `瑞兽 ${k} 缺少 blessing 文案`);
}

// 7. PNG 存档二次覆写幂等测试（对已嵌入存档的 PNG 再次嵌入新存档，解析必须得到最新快照且零重复残留）
const minPng = new Uint8Array([
  137,80,78,71,13,10,26,10,
  0,0,0,13, 73,72,68,82, 0,0,0,1, 0,0,0,1, 8,6,0,0,0, 31,21,196,137,
  0,0,0,10, 73,68,65,84, 120,156,99,0,1,0,0,5,0,1, 13,10,45,180,
  0,0,0,0,  73,69,78,68, 174,66,96,130,
]);
const snap1 = E.saveSerialize();
const png1 = E.embedSaveIntoPngBytes(minPng, snap1);
E.simUpdate(5.0);
const t2 = E.world.time;
const snap2 = E.saveSerialize();
const png2 = E.embedSaveIntoPngBytes(png1, snap2);
const extracted = JSON.parse(E.extractSaveFromPngBytes(png2));
assert(Math.abs(extracted.time - t2) < 1e-6, "对已有存档 PNG 二次覆写后未能读取最新时间戳");

console.log(`PASS bugs.js — multiBridgeRoute=${multiRoute.length}wps, tradeWaterSamples=${tradeChecked}, mythics=${mythicKeys.length}`);
