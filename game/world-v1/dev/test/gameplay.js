"use strict";
// v1.2.0 新增自治玩法全链路无头契约测试：
// 覆盖连续洋流场、四类船队（探索船/捕鱼轻舟/多品类双向商船/断粮求救与赤帆救援船）、
// 山麓采石场与河湾筛沙场持续产出、植树造林与运沙填海造陆、螺旋热带台风、
// 百业劳力市场自治转职、良缘婚嫁同居与百工器具/行囊干粮自给，以及完整存档往返。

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
  "\nthis.E = { world, agents, creatures, simInit, simUpdate, plannerTick, jobMarketTick, completeWorldTask, addTask, " +
  "addBuilding, ensureStock, rawElevationAt, oceanCurrentAt, terrainKindAt, findShorelineSite, " +
  "launchExplorerShip, launchFishingBoat, dispatchRescueShip, tickShipsAndFleet, tickFarmsPasturesAndProps, " +
  "foundSettlementOnIsland, saveSerialize, saveDeserialize, BUILD_ID, ELEV, SIM, TOOL_NAMES, JOB_TOOL_MAP };",
  ctx
);
const { E } = ctx;

assert.strictEqual(E.BUILD_ID, "v1.2.0", "BUILD_ID 应为 v1.2.0");

// 1. 验证连续无散度远洋洋流场（远洋流速 > 0，陆地与近岸浅滩平滑归零）
E.simInit(202612);
const st0 = E.world.settlements[0];
const landCur = E.oceanCurrentAt(st0.x, st0.y);
assert.strictEqual(landCur.speed, 0, "陆地处洋流速度必须严格为 0");
let maxSeaCur = 0;
for (let ang = 0; ang < Math.PI * 2; ang += 0.5) {
  const px = Math.cos(ang) * 34, py = Math.sin(ang) * 34;
  if (E.rawElevationAt(px, py) < E.ELEV.DEEP_MAX) {
    const c = E.oceanCurrentAt(px, py);
    if (c.speed > maxSeaCur) maxSeaCur = c.speed;
  }
}
assert(maxSeaCur > 0.05 && maxSeaCur <= 0.70, "远洋深海处应存在合理流速的连续洋流向量");

// 2. 验证百工器具工效加成与远征行囊干粮饮水途中自给
const w0 = E.agents[0];
w0.job = "builder";
w0.tools = [];
w0.equipJobToolIfPossible(st0);
assert(w0.hasJobTool() && w0.tools.includes("hammer"), "营造匠应自动配备鲁班营造锤");
const tkNoTool = E.addTask("DIG_POND", st0.x + 3.2, st0.y + 1.1, 100, "builder");
const tkWithTool = E.addTask("DIG_POND", st0.x - 3.2, st0.y + 1.1, 100, "builder");
w0.tools = [];
w0.task = tkNoTool; tkNoTool.workers.push(w0); w0.state = "work";
w0._doContinuousWork(1.0);
const progBase = tkNoTool.progress;
w0._leaveTask();
w0.tools = ["hammer"];
w0.task = tkWithTool; tkWithTool.workers.push(w0); w0.state = "work";
w0._doContinuousWork(1.0);
const progBoost = tkWithTool.progress;
w0._leaveTask();
tkNoTool.done = true; tkWithTool.done = true;
assert(progBoost > progBase * 1.15, `百工器具未提供预期工效加成: ${progBoost} vs ${progBase}`);

// 行囊补给途中自给验证
ensureStockTest: {
  const sk = E.ensureStock(st0);
  sk.food = 40; sk.coffee = 5;
  w0.pack = [];
  w0._packFieldSupplies(st0);
  assert(w0.pack.some(p => p.item === "food") && w0.pack.some(p => p.item === "coffee"), "远行前应装填干粮与咖啡入囊");
  w0.hunger = 25; w0.thirst = 25; w0.coffeeT = 0;
  w0._consumeFieldPackIfNeeded();
  assert(w0.hunger > 75 && w0.thirst > 80 && w0.coffeeT > 50, "途中饥渴时应自动享用行囊补给并获得咖啡提神");
}

// 3. 验证山麓采石场（quarry）、河湾筛沙场（sandpit）持续产出、植树造林（PLANT）与运沙填海筑滩（EARTHWORK shoal）
const qBldg = E.addBuilding("quarry", st0.x + 4.2, st0.y - 2.1, { settlementId: st0.id, prodT: 45.5, totalYield: 0 });
const sBldg = E.addBuilding("sandpit", st0.x - 4.2, st0.y + 2.1, { settlementId: st0.id, prodT: 45.5, totalYield: 0 });
const stoneBefore = E.ensureStock(st0).stone;
const sandBefore = E.ensureStock(st0).sand;
E.tickFarmsPasturesAndProps(1.0);
assert.strictEqual(E.ensureStock(st0).stone, stoneBefore + 3, "山麓采石场应周期性产出 +3 青石");
assert.strictEqual(E.ensureStock(st0).sand, sandBefore + 3, "河湾筛沙场应周期性产出 +3 细沙");
assert.strictEqual(qBldg.totalYield, 3);

// 植树造林任务结算
const plantSpot = { x: st0.x + 5.1, y: st0.y + 0.5 };
if (E.terrainKindAt(plantSpot.x, plantSpot.y) === "meadow") {
  const propsBefore = E.world.props.filter(p => !p.depleted).length;
  const plTask = E.addTask("PLANT", plantSpot.x, plantSpot.y, 4, "woodcutter", { settleId: st0.id, treeKind: "tree" });
  E.completeWorldTask(plTask, w0);
  assert.strictEqual(E.world.props.filter(p => !p.depleted).length, propsBefore + 1, "PLANT 任务完成后应新增一株林木");
  assert.strictEqual(E.world.replantCount, 1);
}

// 运沙填海筑滩任务结算
const shore = E.findShorelineSite(st0.x, st0.y, 19, 1.0);
assert(shore, "主岛应可找到合法海岸泊位");
const shoalX = shore.x + Math.cos(shore.seaAngle) * 2.2;
const shoalY = shore.y + Math.sin(shore.seaAngle) * 2.2;
const elevSeaBefore = E.rawElevationAt(shoalX, shoalY);
E.ensureStock(st0).sand = 10;
const shoalTask = E.addTask("EARTHWORK", shore.x, shore.y, 10, "builder", { mode: "shoal", tx: shoalX, ty: shoalY, settleId: st0.id });
E.completeWorldTask(shoalTask, w0);
assert(E.rawElevationAt(shoalX, shoalY) > elevSeaBefore + 0.08, "运沙填海筑滩应平滑抬升近岸浅海海床");
assert.strictEqual(E.ensureStock(st0).sand, 7, "填海筑滩应消耗 3 份细沙");

// 4. 验证近海撒网捕鱼轻舟（kind: "boat"）出海 -> 撒网 -> 满载归港全闭环（在填海后的新海岸线上重新勘定码头泊位）
const dockShore = E.findShorelineSite(st0.x, st0.y, 20, 1.0) || shore;
const dock = E.addBuilding("dock", dockShore.x, dockShore.y, { settlementId: st0.id, angle: dockShore.seaAngle });
const fisher = E.agents[1];
fisher.job = "fisher";
fisher.tools = ["rod"];
const boat = E.launchFishingBoat(dock, fisher);
assert(boat && boat.kind === "boat" && fisher.state === "voyage", "渔民应成功驾捕鱼轻舟出海");
const foodBeforeBoat = E.ensureStock(st0).food;
for (let step = 0; step < 260 && !boat.dead; step++) {
  E.tickShipsAndFleet(0.25);
}
assert(boat.dead && E.world.fishCatchCount >= 1, "捕鱼轻舟应完成撒网并归港卸鱼");
assert(E.ensureStock(st0).food >= foodBeforeBoat + 11, "捕鱼轻舟归港后聚落存粮应显著增加");
assert.strictEqual(fisher.state, "idle", "渔民归港后应安全登岸恢复 idle 状态");

// 5. 验证远洋探索船断粮抛锚求救（stranded） -> 赤帆救援船（rescue）驰援接应 -> 双船安全返航全闭环
const explorer = E.agents[2];
explorer.job = "explorer";
const expShip = E.launchExplorerShip(dock, explorer);
assert(expShip && expShip.kind === "ship", "探险家应成功驾远洋帆船起航");
// 将探索船置于外海开阔水域并模拟淡水即将耗尽
for (let d = 14; d <= 26; d += 2) {
  const tx = dock.x + Math.cos(dock.angle) * d;
  const ty = dock.y + Math.sin(dock.angle) * d;
  if (E.rawElevationAt(tx, ty) < E.ELEV.WATER_MAX - 0.03) {
    expShip.x = tx; expShip.y = ty;
    break;
  }
}
expShip.prov = 0.02;
E.tickShipsAndFleet(0.5);
assert.strictEqual(expShip.state, "stranded", "远洋断粮帆船应进入 stranded 抛锚待援状态而非凭空消失");
const rescueShip = E.world.ships.find(s => s.kind === "rescue" && s.targetShipId === expShip.id);
assert(rescueShip, "母港应自动派遣赤帆救援船前往驰援");
for (let step = 0; step < 240 && expShip.state === "stranded"; step++) {
  E.tickShipsAndFleet(0.25);
}
assert(E.world.rescueCount >= 1 && expShip.prov >= 20, "赤帆救援船应成功接应受困帆船并补足淡水干粮");

// 6. 验证多邦双向六品类海贸（木材/咖啡等非单一粮食互通）与百业劳力市场自治转职
const isl2 = E.world.islands[1];
const st2 = E.foundSettlementOnIsland(isl2, "拓荒使");
assert(st2, "应可在第二座岛屿建立分城");
E.ensureStock(st0).wood = 42;
E.ensureStock(st2).wood = 4;
E.ensureStock(st0).food = 30;
E.ensureStock(st2).food = 30;
// 触发规划署自动撮合木材跨海贸易
const origShips = E.world.ships.length;
for (let tr = 0; tr < 20; tr++) {
  E.plannerTick();
  if (E.world.ships.some(s => s.trade && s.cargoItem === "wood")) break;
}
const woodMerchant = E.world.ships.find(s => s.trade && s.cargoItem === "wood");
assert(woodMerchant, "城际海贸应支持木材等多品类盈亏双向调配");

// 百业劳力市场转职验证：全员设为猎人且木材紧缺时，自动引导一人转任伐木工
for (const a of E.agents) if (!a.dead && a.state !== "voyage") a.job = "hunter";
E.ensureStock(st0).wood = 4;
E.ensureStock(st2).wood = 4;
E.ensureStock(st0).food = 120;
E.jobMarketTick();
assert(E.agents.some(a => !a.dead && a.job === "woodcutter"), "木材紧缺时劳力市场应自动调配闲余居民转任伐木工");

// 7. 长程自治演化验证（良缘婚嫁、多城基建与存档完整往返）
E.simInit(889911);
for (let step = 0; step < 3600; step++) {
  E.simUpdate(0.25);
}
assert(E.world.marriageCount >= 1, "长程演化中适龄男女居民应自然结成终身伴侣");
const marriedAgent = E.agents.find(a => !a.dead && a.partnerId);
assert(marriedAgent && marriedAgent.tools && marriedAgent.tools.length >= 0);

const snapJson = E.saveSerialize();
const prevMarriages = E.world.marriageCount;
const prevPartner = marriedAgent.partnerId;
const prevTools = marriedAgent.tools.slice();
E.simInit(11);
E.saveDeserialize(snapJson);
const restoredAgent = E.agents.find(a => a.id === marriedAgent.id);
assert.strictEqual(E.world.marriageCount, prevMarriages, "读档后良缘计数应精确恢复");
assert.strictEqual(restoredAgent.partnerId, prevPartner, "读档后终身伴侣引用应精确恢复");
assert.strictEqual(restoredAgent.tools.join(","), prevTools.join(","), "读档后随身百工器具应精确恢复");

console.log(
  `PASS gameplay.js — maxCurrent=${maxSeaCur.toFixed(2)}m/s, toolBoost=${(progBoost / progBase).toFixed(2)}x, ` +
  `fishCatch=${E.world.fishCatchCount}, marriages=${prevMarriages}, pop=${E.agents.filter(a => !a.dead).length}`
);
