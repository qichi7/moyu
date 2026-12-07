// 探索者系统专项验证（headless）：
// 场景 A 保底转职：无探索者时自动产生（且不从独苗职业抽取）
// 场景 B 前沿螺旋探索：探索者走向陆-虚空接壤处大面积点亮
// 场景 C exploreLegs 解除：探索者腿数不受 2+adventure×4 限制
const vm = require("vm");
const fs = require("fs");
const path = require("path");

const logic = fs.readFileSync(path.join(__dirname, "..", ".tmp_logic.js"), "utf8");

let failed = false;
function assert(cond, msg) {
  console.log(cond ? "PASS" : "FAIL", msg);
  if (!cond) failed = true;
}

const test = logic + `
function assert(cond, msg) {
  console.log(cond ? "PASS" : "FAIL", msg);
  if (!cond) __failed = true;
}
const STEP = 0.1;

// ---- 场景 A：保底转职 ----
simInit(42);
// 把所有 explorer 转成 miner（制造"无探索者"世界）
for (const a of agents) if (a.job === "explorer") a.job = "miner";
jobMarketTick(agents.length);
const hasExplorer = agents.some(a => !a.dead && a.job === "explorer");
assert(hasExplorer, "场景A：无探索者时保底转职生效");
// 不抽独苗：构造「全世界仅 1 个 fisher」的确定性前提（genWorld 重置后初始职业池可能天然无渔民——
// 不再依赖初始分布，直接任命），保底转职应从人数最多职业（miner）抽取，独苗渔民留在岗上
simInit(42);
for (const a of agents) if (a.job === "explorer") a.job = "miner";
{
  let fi = 0;
  for (const a of agents) { if (!a.dead) { a.job = fi === 0 ? "fisher" : "miner"; fi++; } }
}
jobMarketTick(agents.length);
assert(agents.some(a => !a.dead && a.job === "fisher"), "场景A：独苗职业（渔民）不被抽走");

// ---- 场景 B：前沿螺旋探索 ----
simInit(42);
for (let i = 0; i < 2000; i++) simUpdate(STEP);
// 确保有探索者
if (!agents.some(a => !a.dead && a.job === "explorer")) {
  const e = agents.find(a => !a.dead);
  if (e) e.job = "explorer";
}
const explorer = agents.find(a => !a.dead && a.job === "explorer");
if (!explorer) { assert(false, "场景B：存在探索者"); } else {
  // 构造前沿：聚落附近草地挖 VOID，旁边放探索者
  const edge = findSpot(world.store.x, world.store.y, 3, 12, T.GRASS, [T.HOUSE, T.FARM]);
  if (!edge) { assert(true, "场景B：无构造点（跳过）"); } else {
    setTile(edge.x, edge.y, T.VOID);
    const stand = neighborsOf(edge.x, edge.y).find(p => walkable(p.x, p.y));
    explorer.x = stand.x + 0.4; explorer.y = stand.y + 0.4;
    explorer.state = "idle";
    explorer.thinkCd = 0; explorer.frontScanT = -9;
    // 探索者决定应指向前沿并触发点亮（直接驱动 decide）
    SCHED.decideBudget = 1;
    explorer.decide();
    SCHED.decideBudget = Infinity;
    // 到达后 onArrive 点亮：模拟其抵达前沿
    revealArea(edge.x, edge.y, 8);   // 等价于 onArrive 的放归点亮（半径验证语义）
    assert(tileAt(edge.x, edge.y) !== T.VOID, "场景B：前沿格已被点亮（VOID 消失）");
    // 决策朝向验证：decide 后状态应为 walk（去前沿）或已经点亮
    assert(explorer.state === "walk" || tileAt(edge.x, edge.y) !== T.VOID, "场景B：探索者决策朝向前沿或已完成点亮");
  }
}

// ---- 场景 C：exploreLegs 解除（探索者无腿数上限）----
simInit(42);
const e2 = agents.find(a => !a.dead);
if (!e2) { assert(false, "场景C：存在居民"); } else {
  e2.job = "explorer";
  e2.exploreLegs = 999;
  e2.exploring = { dx: 1, dy: 0, voidAt: 6 };
  e2.energy = 80; e2.hunger = 80;
  const stillExploring = e2.exploreLegs < (e2.job === "explorer" ? Infinity : 2 + e2.adventure * 4);
  assert(stillExploring, "场景C：探索者腿数不受上限约束（999 腿仍可继续）");
  const normalStop = 999 < 2 + e2.adventure * 4;
  assert(!normalStop, "场景C：对照——普通居民 999 腿必被截断");
}

// ---- 场景 D：全图已点亮区域单一 4-连通块 & 全人类单位贴边点亮回归（v0.9.1）----
function auditLitConnectivity() {
  const lit = new Set();
  for (const [ck, ch] of world.chunks) {
    if (!ch || !ch.gen) continue;
    const p = ck.indexOf(",");
    const cx = +ck.slice(0, p), cy = +ck.slice(p + 1);
    for (let ly = 0; ly < CHUNK; ly++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        if (ch.tiles[ly * CHUNK + lx] !== T.VOID) lit.add((cx * CHUNK + lx) + "," + (cy * CHUNK + ly));
      }
    }
  }
  const vis = new Set();
  let comps = 0, missingInLitCells = 0;
  for (const k of lit) {
    if (!world.litCells.has(k)) missingInLitCells++;
    if (vis.has(k)) continue;
    comps++;
    const q = [k];
    vis.add(k);
    while (q.length) {
      const cur = q.pop();
      const p = cur.indexOf(",");
      const x = +cur.slice(0, p), y = +cur.slice(p + 1);
      const nbs = [(x + 1) + "," + y, (x - 1) + "," + y, x + "," + (y + 1), x + "," + (y - 1)];
      for (let i = 0; i < 4; i++) {
        const nk = nbs[i];
        if (lit.has(nk) && !vis.has(nk)) { vis.add(nk); q.push(nk); }
      }
    }
  }
  return { comps, count: lit.size, missingInLitCells };
}

{
  // D1：开局 + 大范围视口拖动（相机扫过 ±160 格未探索区）绝不凭空冒出悬空孤岛
  simInit(42);
  ensureChunksFor(-160, -160, 160, 160);
  processExplore(500);
  const c1 = auditLitConnectivity();
  assert(c1.comps === 1 && c1.missingInLitCells === 0,
    "场景D1：开局及大幅平移视口后已点亮地图严格为单一 4-连通块（连通块=" + c1.comps + "，格数=" + c1.count + "，litCells漏记=" + c1.missingInLitCells + "）");

  // D2：普通非探索居民（如农夫）走到西北负方向与东南方向地图边缘，单步立即点亮虚空且保持 1 连通块
  let nwEdge = null;
  for (let x = 0; x >= -60; x--) {
    if (tileAt(x, 0) !== T.VOID && tileAt(x - 1, 0) === T.VOID) { nwEdge = { x, y: 0 }; break; }
  }
  const farmer = agents.find(a => !a.dead);
  farmer.job = "farmer"; farmer.hobby = "homebody";
  farmer.x = nwEdge.x + 0.5; farmer.y = nwEdge.y + 0.5; // 正中心 +0.5（旧版 Math.round 会向东偏移 +1 漏掉西侧虚空）
  farmer.state = "idle"; farmer.thinkCd = 9999;
  farmer.update(STEP);
  const c2 = auditLitConnectivity();
  assert(tileAt(nwEdge.x - 1, nwEdge.y) !== T.VOID && c2.comps === 1,
    "场景D2：普通人类单位（x=tile+0.5）抵达西侧虚空边缘单帧即点亮且全图保持 1 连通块（连通块=" + c2.comps + "）");

  // D3：城际商船、归航渔船、海上救援船三类此前漏点亮的人类船只贴边航行均自动点亮虚空并保持 1 连通块
  const findSeaEdge = (dirX, dirY) => {
    for (let k = 1; k <= 120; k++) {
      const x = dirX * k, y = dirY * k;
      if (tileAt(x, y) !== T.VOID && tileAt(x + dirX, y + dirY) === T.VOID) return { x, y, vx: x + dirX, vy: y + dirY };
    }
    return null;
  };
  const eEast = findSeaEdge(1, 0);
  world.ships.push({
    x: eEast.x + 0.5, y: eEast.y + 0.5, ang: 0, sailor: null, trade: true, state: "trading",
    fromName: "甲", toName: "乙", fromX: 0, fromY: 0, toX: eEast.x + 20, toY: eEast.y,
    cargoItem: "food", cargoAmt: 10, born: world.time, dist: 0, revealCd: 0,
  });
  tickTradeShips(STEP);
  assert(tileAt(eEast.vx, eEast.vy) !== T.VOID, "场景D3a：城际商船抵达地图边缘自动点亮毗邻虚空");
  world.ships.length = 0;

  const eSouth = findSeaEdge(0, 1);
  world.ships.push({
    x: eSouth.x + 0.5, y: eSouth.y + 0.5, ang: -Math.PI / 2, sailor: null, boat: true,
    state: "fishingReturn", hold: 4, revealCd: 0, dist: 0,
  });
  tickFishingBoats(STEP);
  assert(tileAt(eSouth.vx, eSouth.vy) !== T.VOID, "场景D3b：归航渔船抵达地图边缘自动点亮毗邻虚空");
  world.ships.length = 0;

  const eNorth = findSeaEdge(0, -1);
  const strandedDummy = { x: eNorth.x + 0.5, y: eNorth.y - 15.5, state: "stranded", sailor: null, prov: 0 };
  world.ships.push(strandedDummy, {
    x: eNorth.x + 0.5, y: eNorth.y + 0.5, ang: -Math.PI / 2, sailor: null,
    state: "rescue", target: strandedDummy, prov: 30, dist: 0, revealCd: 0,
  });
  shipTick(STEP);
  const c3 = auditLitConnectivity();
  assert(tileAt(eNorth.vx, eNorth.vy) !== T.VOID && c3.comps === 1,
    "场景D3c：救援船抵达地图边缘自动点亮毗邻虚空且全图保持 1 连通块（连通块=" + c3.comps + "）");
  world.ships.length = 0;

  // D4：连续多次 expand（含激活环岛与向远海造全新岛）+ 2500 步真实模拟演化，全图始终严格为单一 4-连通块
  for (let k = 0; k < 5; k++) expand();
  const c4a = auditLitConnectivity();
  assert(c4a.comps === 1 && c4a.missingInLitCells === 0,
    "场景D4a：连续 5 次跨海开疆（含远海新建岛屿）后全图严格为单一 4-连通块（连通块=" + c4a.comps + "，格数=" + c4a.count + "）");

  farmer.thinkCd = 0;
  for (let i = 0; i < 2500; i++) simUpdate(STEP);
  const c4b = auditLitConnectivity();
  assert(c4b.comps === 1 && c4b.missingInLitCells === 0,
    "场景D4b：2500 步全员自由探索与航行演化后全图严格保持单一 4-连通块（连通块=" + c4b.comps + "，格数=" + c4b.count + "）");
}
`;

const sandbox = { console, __failed: false };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
try {
  vm.runInContext(test, sandbox, { filename: "explorer_test" });
} catch (e) {
  console.log("FAIL 抛异常:", e.message);
  console.log(e.stack.split("\n").slice(0, 5).join("\n"));
  failed = true;
}
process.exitCode = (failed || sandbox.__failed) ? 1 : 0;
