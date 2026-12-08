// headless 专项测试：存档与读档（v0.7.0）
// ⚠️ 依赖构建产物 .tmp_logic.js（先 node dev/build.js）；PNG 编解码段为异步（CompressionStream），
//    通过 __done 回调与外层脚本握手。断言口径见任务书阶段 4（8 组）。
const vm = require("vm");
const fs = require("fs");
const path = require("path");

const logic = fs.readFileSync(path.join(__dirname, "..", ".tmp_logic.js"), "utf8");

const test = `
${logic}

// ===== 测试主体 =====
function assert(cond, msg) {
  if (cond) { console.log("PASS", msg); return true; }
  console.log("FAIL", msg);
  __failed = true;
  return false;
}

const STEP = 0.1;
simInit(42);
for (let i = 0; i < 5000; i++) simUpdate(STEP);   // 5000 步 ≈ 500 sim 秒
assert(agents.length >= 12 && creatures.length > 0 && tasks.list.length > 0,
  "前置：5000 步后世界有居民/生物/任务（agents=" + agents.length + " creatures=" + creatures.length + " tasks=" + tasks.list.length + "）");

// 构造可验证的引用图：驯化一只狗认主 + 骑乘互指 + 一名救援互指 + 任务加两名工人
const dog = creatures.find(c => c.type === "dog" && !c.dead) || creatures.find(c => !c.dead);
const tamer = agents[1];
if (dog && tamer) {
  if (tamer.mount) tamer.mount.riddenBy = null;
  if (dog.riddenBy) dog.riddenBy.mount = null;
  dog.tamed = true; dog.owner = tamer; tamer.mount = dog; dog.riddenBy = tamer;
}
const victim = creatures.find(c => !c.dead && c !== dog && !c.carriedBy && !c.rescuer);
if (victim && agents[3]) {
  if (agents[3].rescuing) { agents[3].rescuing.rescuer = null; agents[3].rescuing.carriedBy = null; }
  victim.rescuer = agents[3]; agents[3].rescuing = victim; victim.carriedBy = agents[3];
}
const task0 = tasks.list.find(t => !t.done) || tasks.list[0];
if (task0) { task0.workers.add(agents[1]); task0.workers.add(agents[3]); }

// 抽样 20 个已点亮格记录 tile（读档后地形比对基准）
const litSample = [];
{
  const arr = [...world.litCells];
  for (let i = 0; i < 20 && arr.length; i++) {
    const k = arr[(i * 977 + 13) % arr.length];
    const p = k.split(",");
    litSample.push({ x: +p[0], y: +p[1], t: tileAt(+p[0], +p[1]) });
  }
}

// rand 续演基准：快照前取 8 个（推进状态），快照后再取 8 个 = 读档后续演的逐位真值
const seqBefore = []; for (let i = 0; i < 8; i++) seqBefore.push(rand());
const snap = saveExport();   // 纯函数不消耗 rand
const seqTruth = []; for (let i = 0; i < 8; i++) seqTruth.push(rand());

// ---- 故意破坏世界 ----
agents[0].die("测试事故"); agents[2].die("测试事故"); agents[4].die("测试事故");
const cs = creatures.filter(c => !c.dead);
if (cs[0]) { cs[0].x += 37.5; cs[0].y -= 21.5; }
if (cs[1]) { cs[1].x -= 11.5; cs[1].y += 5.5; }
if (world.settlements[0]) ensureStock(world.settlements[0]).wood = 0;
world.time += 999;
for (let i = 0; i < 50; i++) rand();
assert(agents.length < snap.agents.length + 3 && world.time === snap.time + 999, "前置：世界已破坏（3 死/挪兽/清资源/+999s/+50 rand）");

// ---- 读档（经 JSON 往返模拟真实序列化）----
const ok = saveImport(JSON.parse(JSON.stringify(snap)));
assert(ok === true, "读档：saveImport 成功返回");

// ① agents 长度与逐字段等于快照前
{
  let bad = 0, why = "";
  if (agents.length !== snap.agents.length) { bad++; why = "长度 " + agents.length + "≠" + snap.agents.length; }
  for (let i = 0; i < snap.agents.length && !bad; i++) {
    const d = snap.agents[i], a = agents[i];
    if (!a || a.name !== d.name || Math.abs(a.x - d.x) > 1e-9 || Math.abs(a.y - d.y) > 1e-9 ||
        a.job !== d.job || a.mood !== d.mood || JSON.stringify(a.pack) !== JSON.stringify(d.pack)) {
      bad++; why = "agent#" + i;
    }
  }
  assert(bad === 0, "① agents 长度与逐字段（名字/位置/job/pack/mood）等于快照前" + (bad ? "（" + why + "）" : "，n=" + agents.length));
}

// ② 驯化生物 owner 回指正确（含全部 owid 归属 + mount/riddenBy/carriedBy/rescuer 双向引用图）
{
  const allOwidOk = snap.creatures.every((dc, idx) =>
    dc.owid === undefined || (creatures[idx] && creatures[idx].owner && creatures[idx].owner.id === dc.owid));
  const d = snap.creatures.find(c => c.owid !== undefined && c.rbid !== undefined);
  let pass = allOwidOk && !!d;
  if (pass && d) {
    const c = creatures[snap.creatures.indexOf(d)];
    pass = !!(c && c.owner && c.owner.id === d.owid && c.owner.mount === c && c.riddenBy === c.owner);
    const v = snap.creatures.find(cc => cc.cbid !== undefined);
    if (v) { const cv = creatures[snap.creatures.indexOf(v)]; pass = pass && !!(cv && cv.carriedBy && cv.carriedBy.id === v.cbid && cv.carriedBy.rescuing === cv); }
  }
  assert(pass, "② 驯化生物 owner 回指正确（mount/riddenBy/carriedBy/rescuing 双向互指）");
}

// ③ 任务的 workers 集合重建（成员为 agent 实体、与快照 id 集一致）
{
  const d = snap.tasks.find(t => t.workers && t.workers.length >= 2);
  let pass = false;
  if (d) {
    const t = tasks.list[snap.tasks.indexOf(d)];
    pass = t && t.workers.size === d.workers.length &&
      [...t.workers].every(a => d.workers.includes(a.id));
  }
  assert(pass, "③ 任务 workers 集合重建（成员实体回指、id 集与快照一致）");
}

// ④ tiles 抽样 20 格相等
{
  let bad = 0;
  for (const s of litSample) if (tileAt(s.x, s.y) !== s.t) bad++;
  assert(bad === 0 && litSample.length === 20, "④ tiles 抽样 20 格与快照前相等（bad=" + bad + "）");
}

// ⑤ rand 序列逐位续演
{
  const seqAfter = []; for (let i = 0; i < 8; i++) seqAfter.push(rand());
  let same = true;
  for (let i = 0; i < 8; i++) if (seqAfter[i] !== seqTruth[i]) same = false;
  assert(same, "⑤ rand 续演逐位相等（快照后真值 vs 读档后实测 8 值）");
  if (!same) console.log("  truth: " + seqTruth.map(v => v.toFixed(9)).join(" ") + "\\n  after: " + seqAfter.map(v => v.toFixed(9)).join(" "));
}

// ⑥ logSeq/logs 连续
assert(world.logSeq === snap.logSeq && JSON.stringify(world.logs) === JSON.stringify(snap.logs),
  "⑥ logSeq=" + world.logSeq + " 与 logs 内容与快照一致");

// ⑦ 继续模拟 2000 步：无 NaN/无异常、agent.id 不重复
{
  let nanHit = "";
  try {
    for (let i = 0; i < 2000; i++) {
      simUpdate(STEP);
      if ((i & 63) === 0) {
        for (const a of agents) {
          if (![a.x, a.y, a.hunger, a.energy, a.thirst, a.mood].every(Number.isFinite)) { nanHit = "agent#" + a.id + "@" + i; break; }
        }
        for (const c of creatures) {
          if (![c.x, c.y].every(Number.isFinite)) { nanHit = "creature#" + c.type + "@" + i; break; }
        }
        if (nanHit) break;
      }
    }
  } catch (e) { nanHit = "异常: " + e.message; }
  const ids = new Set(agents.map(a => a.id));
  assert(!nanHit && ids.size === agents.length,
    "⑦ 续演 2000 步无 NaN/无异常、agent.id 不重复（pop=" + agents.length + "）" + (nanHit ? "（" + nanHit + "）" : ""));
}

// ⑧ 旧档兼容：删字段读档 → 不崩且字段走默认（兜底机制对任意版本生效）
{
  const old = JSON.parse(JSON.stringify(snap));
  delete old.agents[0].joyProfile;
  delete old.agents[1].mcid;   // 骑乘引用占位：删后读档 mount 走默认 null（引用缺失不悬空）
  const cd = old.creatures.findIndex(c => "tameness" in c);
  if (cd >= 0) delete old.creatures[cd].tameness;
  delete old.agents[0].thirst;
  let pass = true, why = "";
  try {
    saveImport(old);
    const a0 = agents[0];
    if (!a0.joyProfile || typeof a0.joyProfile !== "object") { pass = false; why = "joyProfile 未重建"; }
    if (a0.thirst !== 100) { pass = false; why = "thirst 未走默认 100"; }
    if (agents[1] && agents[1].mount !== null) { pass = false; why = "mount 未走默认 null"; }
    const c = creatures[cd >= 0 ? cd : 0];
    if (c && c.tameness !== 0) { pass = false; why = "tameness 未走默认 0"; }
  } catch (e) { pass = false; why = "异常: " + e.message; }
  assert(pass, "⑧ 旧档兼容：删 joyProfile/mcid/tameness/thirst 读档不崩且走默认" + (why ? "（" + why + "）" : ""));
  // 兼容档再续演 300 步确认稳定
  let stable = true;
  try { for (let i = 0; i < 300; i++) simUpdate(STEP); } catch (e) { stable = false; }
  assert(stable, "⑧ 附：兼容档续演 300 步无异常");
}

// ⑨ 读档时间回退：logThrottled 节流表与全局定时器同步复位（v0.8.0）
{
  const probeMsg = "测试节流探针：时间回退验证";
  world.time = snap.time + 5000;
  logThrottled(probeMsg, 600);
  saveImport(JSON.parse(JSON.stringify(snap)));
  const seqBefore = world.logSeq;
  logThrottled(probeMsg, 600);
  assert(world.logSeq === seqBefore + 1 && world.logs[0].text === probeMsg,
    "⑨ 读档时间回退：logThrottled 节流缓存随 saveImport 清空，低时间戳存档日志不被静默吞没（v0.8.0）");
}

// ⑩ v0.9.0 奇观注册表、海贸计数、历史趋势曲线与挚友双向引用往返还原
{
  world.bonfires = [{ x: 3, y: -2 }];
  world.lighthouses = [{ x: 14, y: 5 }];
  world.windmills = [{ x: -4, y: 6 }];
  world.observatories = [{ x: 1, y: 9 }];
  world.tradeCount = 11;
  world.history = [
    { m: 0, pop: 12, food: 130, mood: 90, settles: 1 },
    { m: 1, pop: 15, food: 168, mood: 88.4, settles: 2 },
  ];
  if (agents.length >= 2) {
    agents[0].friend = agents[1]; agents[0].friendId = agents[1].id;
    agents[1].friend = agents[0]; agents[1].friendId = agents[0].id;
  }
  const snap9 = saveExport();
  world.bonfires = []; world.lighthouses = []; world.windmills = []; world.observatories = [];
  world.tradeCount = 0; world.history = [];
  if (agents.length >= 2) { agents[0].friend = null; agents[1].friend = null; }
  const ok9 = saveImport(JSON.parse(JSON.stringify(snap9)));
  const friendOk = agents.length < 2 || (agents[0].friend === agents[1] && agents[1].friend === agents[0]);
  assert(ok9 && world.bonfires.length === 1 && world.lighthouses.length === 1 &&
    world.windmills.length === 1 && world.observatories.length === 1 &&
    world.tradeCount === 11 && world.history.length === 2 && friendOk,
    "⑩ v0.9.0 存档扩展：四大奇观列表/海贸次数/月度历史曲线/居民挚友双向引用完整往返还原");
  // 还原原快照保持下方异步 PNG 段基准干净
  saveImport(JSON.parse(JSON.stringify(snap)));
}

// ---- PNG 载体：tEXt 注入/提取与整体往返（异步段）----
(async () => {
  const fakePng = buildFakePng();
  assert(pngExtractTExt(fakePng, "XJSJ_SAVE") === null, "PNG：无元数据时提取返回 null");
  snap.camera = { x: 3.25, y: -4.5, zoom: 1.6 };
  const png = await buildSavePng(fakePng, snap);
  assert(png && png.length > fakePng.length && png[0] === 137 && png[png.length - 4] === 174 && png[png.length - 3] === 66 && png[png.length - 2] === 96 && png[png.length - 1] === 130,
    "PNG：tEXt 注入在 IEND 前（长度增长、签名与 IEND CRC 完好）");
  const back = await readSavePng(png);
  assert(back && JSON.stringify(back) === JSON.stringify(snap), "PNG：readSavePng 往返与存档对象逐字节等值");
  assert((await readSavePng(fakePng)) === null, "PNG：非存档图片 readSavePng 返回 null");
  assert(pngInjectTExt(new Uint8Array([1, 2, 3]), "K", "v") === null, "PNG：非法字节流注入返回 null");

  // deflate 退化路径："P" 前缀未压缩分支可被同一读入口解析
  const pText = await deflateB64(JSON.stringify(snap));
  assert(pText[0] === "Z" || pText[0] === "P", "deflateB64：产出自描述前缀（" + pText[0] + "）");
  const inflated = await inflateB64(pText);
  assert(inflated === JSON.stringify(snap), "inflateB64：往返等值（CompressionStream " + (typeof CompressionStream === "function" ? "可用" : "缺失→退化") + "）");

  // v0.10.0：跨海大桥工程表、学堂、纪功碑、甘霖、庆典与百工技艺存档往返保真
  world.bridges = [{ key: "0,0|12,8", fromName: "主城", toName: "东岛", fromX: 1, fromY: 0, toX: 10, toY: 8,
    pts: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }], total: 15, built: 6, done: false, startedAt: 10, builtAt: 0 }];
  world.academies = [{ x: 3, y: 2 }];
  world.monuments = [{ x: 4, y: 2, city: "主城", title: "「主城」连岛通衢纪功碑", builtAt: 33 }];
  world.rain = { t0: 20, dur: 40 };
  world.festival = { t0: 25, dur: 25, kind: "autumn", city: "主城", x: 0, y: 0 };
  world.festivalCount = 2;
  if (agents[0]) agents[0].skill = 0.76;
  const snap10 = saveExport();
  world.bridges = []; world.academies = []; world.monuments = []; world.rain = null; world.festival = null; world.festivalCount = 0;
  if (agents[0]) agents[0].skill = 0;
  saveImport(snap10);
  assert(world.bridges.length === 1 && world.bridges[0].pts.length === 3 && world.bridges[0].built === 6 &&
    world.academies.length === 1 && world.monuments.length === 1 && world.monuments[0].title.includes("连岛通衢") &&
    !!world.rain && !!world.festival && world.festivalCount === 2 && Math.abs((agents[0].skill || 0) - 0.76) < 1e-6,
    "v0.10.0：跨海大桥工程表、学堂/纪功碑、甘霖庆典与居民技艺专精往返无损还原");

  // v0.13.0：深浅海自然冲淤与人为筑浅/疏浚统计计数及在办海洋工程往返无损还原
  world.seaSiltCount = 5;
  world.seaScourCount = 3;
  world.humanShoalCount = 4;
  world.humanDredgeCount = 6;
  const snap13 = saveExport();
  world.seaSiltCount = 0; world.seaScourCount = 0; world.humanShoalCount = 0; world.humanDredgeCount = 0;
  assert(saveImport(snap13) &&
    world.seaSiltCount === 5 && world.seaScourCount === 3 &&
    world.humanShoalCount === 4 && world.humanDredgeCount === 6,
    "v0.13.0：深浅海自然冲淤与人为筑浅/疏浚计数往返无损还原");

  // v0.14.0：山麓温泉地标、双彩虹/冬夜极光天象与居民世代宗族谱系（gen/fatherId/motherId/maxGen）往返还原
  world.hotsprings = [{ x: 6, y: -3 }];
  world.maxGen = 4;
  world.rainbow = { t0: 50, dur: 24 };
  world.aurora = { t0: 88, dur: 36 };
  if (agents[0]) { agents[0].gen = 4; agents[0].fatherId = 2; agents[0].motherId = 3; }
  const snap14 = saveExport();
  world.hotsprings = []; world.maxGen = 1; world.rainbow = null; world.aurora = null;
  if (agents[0]) { agents[0].gen = 1; agents[0].fatherId = null; agents[0].motherId = null; }
  assert(saveImport(snap14) &&
    world.hotsprings.length === 1 && world.hotsprings[0].x === 6 && world.hotsprings[0].y === -3 &&
    world.maxGen === 4 && !!world.rainbow && world.rainbow.dur === 24 && !!world.aurora && world.aurora.dur === 36 &&
    agents[0] && agents[0].gen === 4 && agents[0].fatherId === 2 && agents[0].motherId === 3,
    "v0.14.0：山麓温泉地标、双虹极光天象与居民世代宗族谱系往返无损还原");

  {
    registerRuin(40, -35, "深山幽谷秘境", true);
    world.museums.push({ x: world.store.x + 2, y: world.store.y + 1, city: "主城", builtAt: 120 });
    world.relics.push({ id: "astrolabe", name: "青铜璇玑星盘", icon: "🧭", eraTag: "星陨纪元", bonusKey: "reveal", lore: "古星盘", blessing: "视野+2", finder: agents[0].name, ruinName: "星陨观星祭坛", ruinX: 40, ruinY: -35, foundAt: 130, housed: true, museumCity: "主城" });
    world.surveyCount = 3;
    agents[0].mentor = "鲁班"; agents[0].relicsFound = 2;
    const snap16 = saveExport();
    world.ruins = []; world.museums = []; world.relics = []; world.surveyCount = 0;
    agents[0].mentor = null; agents[0].relicsFound = 0;
    const ok16 = saveImport(snap16);
    assert(ok16 && world.ruins.length >= 1 && world.museums.length >= 1 &&
      world.relics.some(r => r.id === "astrolabe" && r.housed) &&
      world.surveyCount === 3 && agents[0].mentor === "鲁班" && agents[0].relicsFound === 2,
      "v0.16.0：上古遗迹、文明藏品阁、十二传世文物与师徒传艺谱系往返无损还原");
  }
  {
    world.markets = [{ x: world.store.x + 3, y: world.store.y - 1, city: "主城", builtAt: 140 }];
    world.mirage = { t0: 150, dur: 32 };
    world.mirageNext = 420;
    recordEpic("test_epic_17", "🏯", "蜃楼初现", "海天浮现蓬莱仙阙", 12, -8);
    const snap17 = saveExport();
    world.markets = []; world.mirage = null; world.mirageNext = 0; world.epics = [];
    const ok17 = saveImport(snap17);
    assert(ok17 && world.markets.length === 1 && world.markets[0].city === "主城" &&
      !!world.mirage && world.mirage.dur === 32 && world.mirageNext === 420 &&
      Array.isArray(world.epics) && world.epics.some(e => e.key === "test_epic_17" && e.title === "蜃楼初现"),
      "v0.17.0：四海奇珍市集、海市蜃楼天象与千秋史诗长卷存档往返无损还原");
  }
  console.log("---- save.js 断言结束 ----");
  __done();

  // ---- 工具：构造最小合法 PNG 字节流（签名+IHDR+IDAT+IEND，CRC 正确）----
  function buildFakePng() {
    const u32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
    const tbl = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let x = n; for (let k = 0; k < 8; k++) x = (x & 1) ? (0xEDB88320 ^ (x >>> 1)) : (x >>> 1); t[n] = x >>> 0; } return t; })();
    const chunk = (type, data) => {
      const head = [...u32(data.length)];
      for (const ch of type) head.push(ch.charCodeAt(0));
      for (const b of data) head.push(b);
      let c = 0xFFFFFFFF;
      for (let i = 4; i < head.length; i++) c = tbl[(c ^ head[i]) & 255] ^ (c >>> 8);
      return [...head, ...u32((c ^ 0xFFFFFFFF) >>> 0)];
    };
    const out = [137, 80, 78, 71, 13, 10, 26, 10];
    out.push(...chunk("IHDR", new Array(13).fill(0)));
    out.push(...chunk("IDAT", new Array(64).fill(7)));
    out.push(...chunk("IEND", []));
    return new Uint8Array(out);
  }
})().catch(e => { console.log("FAIL PNG/异步段抛异常: " + (e && e.stack || e)); __failed = true; __done(); });
`;

const ctx = vm.createContext({
  console,
  Blob, Response, CompressionStream, DecompressionStream, TextEncoder, TextDecoder,
  setTimeout,
});
ctx.__failed = false;
let doneResolve;
const doneP = new Promise(r => { doneResolve = r; });
ctx.__done = doneResolve;
try {
  vm.runInContext(test, ctx, { filename: "save.js", timeout: 900000 });
} catch (e) {
  console.error("FAIL 测试抛异常:", e);
  process.exitCode = 1;
}
let timeoutId;
Promise.race([
  doneP,
  new Promise(r => { timeoutId = setTimeout(r, 120000); }),
]).then(() => {
  clearTimeout(timeoutId);
  if (ctx.__failed) process.exitCode = 1;
});
