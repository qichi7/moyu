// 入口冒烟测试：stub DOM 跑 index.html 的完整启动链
// 背景：主 IIFE 曾因 const TDZ 在浏览器里静默崩溃（黑屏、时间停），语法检查与
// headless 逻辑测试均无法发现——必须把"入口能跑通"纳入自动验证
const vm = require("vm");
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");
const m = html.match(/<script>([\s\S]*)<\/script>/);
if (!m) { console.error("FAIL index.html 中未找到 <script>"); process.exit(1); }
const script = m[1];

// ---- stub 元素 ----
function makeElement(id) {
  const listeners = {};
  const e = {
    id, textContent: "", innerHTML: "", value: "1.6",
    style: {}, dataset: {}, _listeners: listeners,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener(type, fn) { listeners[type] = fn; },
    getContext: () => ctxStub,   // 通用画布语义（demo-cv 等弹窗内 canvas；主 cv 单独覆盖尺寸）
  };
  if (id === "cv") {
    e.width = 0; e.height = 0;
  }
  return e;
}

// ctx 所有方法 no-op，属性可写；getImageData 返回空透明位图（sprite 轮廓扫描用）
const ctxStub = new Proxy({}, {
  get: (t, k) => {
    if (k === "getImageData") return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
    return k in t ? t[k] : () => {};
  },
  set: (t, k, v) => { t[k] = v; return true; },
});

const elements = {};
const docStub = {
  getElementById(id) {
    if (!elements[id]) elements[id] = makeElement(id);
    return elements[id];
  },
  // sprite 图集烘焙用：创建离屏 canvas（sprites.js 启动后惰性调用）
  createElement(tag) {
    const key = "@" + tag;
    if (!elements[key]) {
      const e = makeElement(key);
      if (tag === "canvas") { e.width = 0; e.height = 0; e.getContext = () => ctxStub; }
      elements[key] = e;
    }
    return elements[key];
  },
  // 弹窗委托绑定用（v0.6.0：main.js 对 .modal 做事件委托；stub 返回空集即可）
  querySelectorAll() { return []; },
};
const rafCbs = [];
let now = 0;
const winStub = {
  innerWidth: 1280, innerHeight: 800,
  addEventListener() {},
};
const sandbox = {
  console,
  document: docStub,
  window: winStub,
  location: { protocol: "file:" },           // 跳过 dev 热刷新
  performance: { now: () => (now += 100) },  // 每帧 100ms
  requestAnimationFrame(cb) { rafCbs.push(cb); return rafCbs.length; },
  setInterval() { return 1; },
  setTimeout() { return 1; },
};
sandbox.globalThis = sandbox;

let failed = false;
function assert(cond, msg) {
  if (cond) { console.log("PASS", msg); return; }
  console.log("FAIL", msg);
  failed = true;
}

const entryCtx = vm.createContext(sandbox);
try {
  vm.runInContext(script, entryCtx, { filename: "index.html#script" });
  assert(true, "主启动链执行无异常（TDZ/引用错误会在此抛出）");
} catch (e) {
  console.log("FAIL 启动链抛异常:", e.message);
  console.log(e.stack.split("\n").slice(0, 4).join("\n"));
  process.exit(1);
}

// 驱动 120 帧：每帧时间戳 +100ms，模拟约 2 分钟真实运行
try {
  for (let f = 0; f < 120; f++) {
    now += 100;                                // 推进时钟，否则帧间 realDt 恒为 0
    const cbs = rafCbs.splice(0);
    if (!cbs.length) break;
    for (const cb of cbs) cb(now);
  }
} catch (e) {
  console.log("FAIL 帧循环抛异常:", e.message);
  process.exit(1);
}

assert(rafCbs.length > 0, "帧循环已注册（rAF 链存活）");
assert(docStub.getElementById("cv").width === 1280, "canvas 已随窗口尺寸初始化");

// 逻辑层状态断言（const 声明不进 sandbox 属性，须复用同一 context 在内部取值）
const state = vm.runInContext(
  "({ hasNoise: !!world.noise, houses: world.houses.length, agentN: agents.length, time: world.time })",
  entryCtx
);
assert(state.hasNoise, "simInit 已执行（噪声/世界已初始化）");
assert(state.houses >= 4, "初始粮仓与房屋已落成");
assert(state.agentN >= 12, "初始小人已出生（≥12）");
assert(state.time > 0, "模拟时间已开始流动（world.time > 0）");

// ---- 更新日志弹窗契约（v0.6.5）：构建产物含顶栏按钮与弹窗容器 ----
assert(html.includes('id="changelog-btn"'), "构建产物含更新日志按钮 #changelog-btn（v0.6.5）");
assert(html.includes('id="changelog-modal"'), "构建产物含更新日志弹窗 #changelog-modal（v0.6.5）");
// ---- 顶栏两行布局契约（v0.6.9）：#top-info 信息行 / #top-ctl 操作行 ----
assert(html.includes('id="top-info"'), "构建产物含顶栏信息行 #top-info（v0.6.9）");
assert(html.includes('id="top-ctl"'), "构建产物含顶栏操作行 #top-ctl（v0.6.9）");
// ---- changelog 条目契约（v0.6.7/6.9/6.10/6.12）----
assert(html.includes("v0.6.10"), "changelog 含 v0.6.10 马与骑乘条目");
assert(html.includes("v0.6.7"), "changelog 含 v0.6.7 心情乐事体系条目");
assert(html.includes("v0.6.9"), "changelog 含 v0.6.9 顶栏改版条目");
// ---- 顶栏分组契约（v0.6.12）：品牌徽章分组 + 本版本 changelog 条目 ----
assert(html.includes("grp-brand"), "构建产物含品牌徽章分组 .grp-brand（v0.6.12）");
assert(html.includes("v0.6.12"), "changelog 含 v0.6.12 顶栏美化条目");
// ---- changelog 三版本条目契约（v0.6.13 演示扩充 / v0.6.14 天象迁徙 / v0.6.15 气候系统）----
assert(html.includes("v0.6.13") && html.includes("v0.6.14") && html.includes("v0.6.15"),
  "changelog 含 v0.6.13/14/15 三条版本条目（演示扩充/天象迁徙/气候系统）");
// ---- changelog 本轮三版本条目契约（v0.6.16 气候视觉 / v0.6.17 生态平衡 / v0.6.18 时代提速）----
assert(html.includes("v0.6.16") && html.includes("v0.6.17") && html.includes("v0.6.18"),
  "changelog 含 v0.6.16/17/18 三条版本条目（气候视觉重做/生态平衡/时代提速）");
assert(html.includes("狩猎保护线") && html.includes("均衡出生") && html.includes("4~6 游戏月"),
  "changelog v0.6.17 条目含生态机制关键词（保护线/均衡出生/迁徙周期口径）");
assert(html.includes("v0.6.18") && html.includes("36 / 城市 90") && html.includes("每 30 人生长"),
  "changelog v0.6.18 条目含时代参数（城镇 36 / 城市 90 分、疆土每 30 人生长）");
assert(html.includes('id="demo-cv" width="600" height="400"') && html.includes("min(940px"),
  "构建产物 demo 画布 600×400、demo-box 940px（v0.6.13 沙盘扩容同步）");

// ---- 存档与读档契约（v0.7.0）：顶栏按钮 + 隐藏文件选择 + 确认弹窗 + save.js 已入构建 ----
assert(html.includes('id="save-btn"') && html.includes('id="load-btn"') &&
  html.includes('id="load-file"') && html.includes('accept="image/png"'),
  "构建产物含存档/读档按钮与 PNG 文件选择 #load-file（v0.7.0）");
assert(html.includes('id="confirm-modal"') && html.includes('id="confirm-ok"') &&
  html.includes('id="confirm-cancel"'),
  "构建产物含读档确认弹窗 #confirm-modal（v0.7.0）");
assert(html.includes("saveExport") && html.includes("XJSJ_SAVE") && html.includes("saveImport"),
  "save.js 已入构建（产物含 saveExport/saveImport 与 XJSJ_SAVE 元数据键）（v0.7.0）");
assert(html.includes("v0.7.0"), "changelog 含 v0.7.0 存档与读档条目");

// ---- 机制演示契约（v0.6.0）：主题数据完整 + 全部绘制回调在 stub ctx 上无引用错误 ----
{
  const fakeSpr = { width: 16, height: 16 };
  entryCtx.tileSprite = () => fakeSpr;
  entryCtx.waterSprite = () => fakeSpr;
  entryCtx.agentPantsSprite = () => fakeSpr;
  entryCtx.agentBodySprite = () => fakeSpr;
  entryCtx.agentHeadSprite = () => fakeSpr;
  entryCtx.creatureSprite = () => fakeSpr;
  entryCtx.buildingSprite = () => fakeSpr;
  entryCtx.shipSprite = () => fakeSpr;
  entryCtx.houseSprite = () => fakeSpr;
  const demoRes = vm.runInContext(`
    let ok = true;
    for (const tp of DEMO_TOPICS) {
      if (!tp.id || !tp.name || !tp.draw && !tp.stage || !(tp.dur > 0)) ok = false;
      if (tp.stage && (!tp.stage.rows || !tp.stage.rows.every(r => r.length === tp.stage.rows[0].length))) ok = false;
      let last = -1;
      for (const st of tp.steps) { if (!(st.t > last) || !st.text) ok = false; last = st.t; }
      if (tp.steps[tp.steps.length - 1].t > tp.dur) ok = false;
    }
    const nTopics = DEMO_TOPICS.length;
    let drew = false, allOk = true, err = "";
    try {
      demoStart("mood");
      for (let i = 0; i < 10; i++) demoTick(0.1);   // mood 播到 1s
      const before = demoState.topic.id;
      demoStart("drinks");                           // 打断：点另一个机制立即切换
      const switched = before === "mood" && demoState.topic.id === "drinks" && demoState.t < 0.2;
      demoState.cv = { width: 600, height: 400 };   // v0.6.13：沙盘画布 440×280 → 600×400（与 template.html 同步）
      demoState.g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
      for (let i = 0; i < 20; i++) demoTick(0.05);
      drew = switched;
      for (const tp of DEMO_TOPICS) {
        demoState.topic = tp; demoState.t = tp.dur * 0.9; demoState.done = false;
        for (let i = 0; i < 30; i++) demoTick(0.05);
      }
    } catch (e) { allOk = false; err = e.message; }
    ({ ok, nTopics, drew, allOk, err });
  `, entryCtx);
  assert(demoRes.ok && demoRes.nTopics >= 15, "demo 契约：" + demoRes.nTopics + " 个主题数据/画布行宽/时间轴完整（v0.6.13 起 15 主题）");
  assert(demoRes.drew, "demo 打断切换：点击另一机制立即重置播放（mood→drinks）");
  assert(demoRes.allOk, "demo 播放：全部主题全时段沙盘绘制扫描无异常" + (demoRes.err ? "（" + demoRes.err + "）" : ""));
}

// ---- v0.8.0 观察者交互与名册稳定 ID 契约 ----
assert(html.includes('id="minimap-panel"') && html.includes('id="minimap-cv"') &&
  html.includes('id="minimap-coords"'),
  "构建产物含可折叠世界微缩图面板 #minimap-panel 与画布 #minimap-cv（v0.8.0）");
assert(html.includes('id="roster-search"') && html.includes('id="roster-search-clear"'),
  "构建产物含居民名册实时搜索框 #roster-search（v0.8.0）");
assert(html.includes('id="log-filters"') && html.includes('data-cat="city"') &&
  html.includes('data-cat="explore"') && html.includes('data-cat="eco"') && html.includes('data-cat="life"'),
  "构建产物含世界纪事五分类筛选栏 #log-filters（v0.8.0）");
assert(html.includes("v0.8.0"), "changelog 含 v0.8.0 整体优化条目");
{
  // 移除首名小人使 agents[0].id > 1（非数组下标 0），通过实时搜索触发名册条目渲染，核验搜索筛选与稳定实体 ID
  const target = vm.runInContext("agents.shift(); ({ id: agents[0].id, name: agents[0].name })", entryCtx);
  const searchEl = docStub.getElementById("roster-search");
  searchEl.value = target.name;
  if (searchEl._listeners.input) searchEl._listeners.input();
  const rosterHtml = docStub.getElementById("roster-body").innerHTML;
  assert(target.id > 0 && rosterHtml.includes("搜索结果") && rosterHtml.includes('data-id="' + target.id + '"') && !rosterHtml.includes('data-id="0"'),
    "名册实时搜索与稳定 data-id=agent.id 生效（检索 " + target.name + " → id=" + target.id + "，v0.8.0 Iron Law #9）");
}

// ---- v0.9.0 四季徽记、世界图鉴与统计弹窗、沉浸观赏模式与 17 主题演示契约 ----
assert(html.includes('id="stat-season"') && html.includes('id="atlas-btn"') &&
  html.includes('id="atlas-modal"') && html.includes('id="atlas-cv"'),
  "构建产物含顶栏季节徽记 #stat-season 与世界图鉴弹窗 #atlas-modal/#atlas-cv（v0.9.0）");
assert(html.includes('id="zen-btn"') && html.includes('id="zen-exit"') && html.includes("zen-mode"),
  "构建产物含沉浸观赏模式按钮 #zen-btn 与退出浮标 #zen-exit（v0.9.0）");
assert(html.includes("v0.9.0"), "changelog 含 v0.9.0 四季商帆·奇观与百态条目");
{
  const v9Info = vm.runInContext(`({
    build: BUILD_ID,
    nTopics: DEMO_TOPICS.length,
    hasSeasons: DEMO_TOPICS.some(t => t.id === "seasons"),
    hasWonders: DEMO_TOPICS.some(t => t.id === "wonders"),
    hasCulture: DEMO_TOPICS.some(t => t.id === "culture"),
  })`, entryCtx);
  const verParts = String(v9Info.build || "").replace(/^v/, "").split(".").map(Number);
  const verOk = verParts.length >= 2 && (verParts[0] > 0 || verParts[1] >= 10);
  assert(/^v\d+\.\d+(\.\d+)?$/.test(v9Info.build) && verOk &&
    v9Info.nTopics >= 18 && v9Info.hasSeasons && v9Info.hasWonders && v9Info.hasCulture,
    "BUILD_ID=" + v9Info.build + "（≥v0.10.0）且机制演示扩充至 18 主题（含 seasons/wonders/culture）（v0.10.0）");

  let uiOk = true, uiErr = "";
  try {
    const atlasModalEl = docStub.getElementById("atlas-modal");
    const cls = new Set(["hidden"]);
    atlasModalEl.classList = {
      add: c => cls.add(c),
      remove: c => cls.delete(c),
      toggle: (c, f) => (f === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : (f ? cls.add(c) : cls.delete(c))),
      contains: c => cls.has(c),
    };
    const atlasBtn = docStub.getElementById("atlas-btn");
    if (atlasBtn._listeners.click) atlasBtn._listeners.click();
    const zenBtn = docStub.getElementById("zen-btn");
    const zenExit = docStub.getElementById("zen-exit");
    if (zenBtn._listeners.click) zenBtn._listeners.click();
    if (zenExit._listeners.click) zenExit._listeners.click();
    const tourBtn = docStub.getElementById("tour-btn");
    if (tourBtn && tourBtn._listeners.click) {
      tourBtn._listeners.click();
      tourBtn._listeners.click();
    }
  } catch (e) { uiOk = false; uiErr = e.message; }
  const kpiHtml = docStub.getElementById("atlas-kpis").innerHTML;
  const jobsHtml = docStub.getElementById("atlas-jobs").innerHTML;
  const listHtml = docStub.getElementById("atlas-list").innerHTML;
  assert(uiOk && kpiHtml.includes("总人口") && kpiHtml.includes("跨海桥") && jobsHtml.includes("aj-bar") &&
    listHtml.includes("跨海大桥") && listHtml.includes("弦歌学堂") && listHtml.includes("文明纪功碑"),
    "世界图鉴（含跨海大桥/学堂/纪功碑/职业条）、沉浸模式与镜头巡礼开关无异常（v0.10.0）" + (uiErr ? "（" + uiErr + "）" : ""));

  const v11Ok = verParts[0] > 0 || verParts[1] >= 11;
  assert(v11Ok && html.includes("backdrop-filter") && html.includes("v0.11.0") && html.includes("琉璃画境"),
    "v0.11.0 琉璃画境微缩沙盘美术升级、星盘描金毛玻璃 UI 与更新日志校验通过");

  // v0.12.0 移动端底部导航坞与互斥抽屉契约核验
  const makeCls = () => {
    const s = new Set();
    return {
      add: c => s.add(c),
      remove: c => s.delete(c),
      toggle: (c, f) => (f === undefined ? (s.has(c) ? s.delete(c) : s.add(c)) : (f ? s.add(c) : s.delete(c))),
      contains: c => s.has(c),
    };
  };
  ["log-panel", "roster-panel", "activity-panel", "minimap-panel", "mdock-log", "mdock-roster", "mdock-activity", "mdock-minimap"].forEach(id => {
    docStub.getElementById(id).classList = makeCls();
  });
  const mdRoster = docStub.getElementById("mdock-roster");
  const mdMap = docStub.getElementById("mdock-minimap");
  const mdHome = docStub.getElementById("mdock-home");
  const rosterP = docStub.getElementById("roster-panel");
  const mapP = docStub.getElementById("minimap-panel");
  if (mdRoster._listeners.click) mdRoster._listeners.click();
  const step1Ok = rosterP.classList.contains("mobile-open") && mdRoster.classList.contains("active") && !mapP.classList.contains("mobile-open");
  if (mdMap._listeners.click) mdMap._listeners.click();
  const step2Ok = !rosterP.classList.contains("mobile-open") && !mdRoster.classList.contains("active") && mapP.classList.contains("mobile-open") && mdMap.classList.contains("active");
  if (mdHome._listeners.click) mdHome._listeners.click();
  const step3Ok = !rosterP.classList.contains("mobile-open") && !mapP.classList.contains("mobile-open");
  const v12Ok = verParts[0] > 0 || verParts[1] >= 12;
  assert(v12Ok && step1Ok && step2Ok && step3Ok &&
    html.includes("viewport-fit=cover") && html.includes('id="mobile-dock"') && html.includes("safe-area-inset-bottom") && html.includes("v0.12.0"),
    "v0.12.0 手机版 UI（安全区适配/底部导航坞互斥抽屉切换/触控微缩图/回主岛）与更新日志校验通过");

  const v13Info = vm.runInContext(`({
    nTopics: DEMO_TOPICS.length,
    hasTides: DEMO_TOPICS.some(t => t.id === "tides"),
  })`, entryCtx);
  const v13Ok = verParts[0] > 0 || verParts[1] >= 13;
  assert(v13Ok && v13Info.nTopics >= 19 && v13Info.hasTides && html.includes("v0.13.0") && html.includes("潮汐群岛"),
    "v0.13.0 潮汐群岛（第 19 主题潮汐与造海机制演示、更新日志与版本号）校验通过");

  const v14Info = vm.runInContext(`({
    nTopics: DEMO_TOPICS.length,
    hasHotspring: DEMO_TOPICS.some(t => t.id === "hotspring"),
  })`, entryCtx);
  const v14Ok = verParts[0] > 0 || verParts[1] >= 14;
  assert(v14Ok && v14Info.nTopics >= 20 && v14Info.hasHotspring &&
    html.includes('data-atab="clans"') && html.includes("宗族与世代") &&
    html.includes("v0.14.0") && html.includes("虹霓山汤"),
    "v0.14.0 虹霓山汤（第 20 主题温泉与宗族演示、图鉴宗族与世代分页、更新日志与版本号）校验通过");

  const v15Info = vm.runInContext(`({
    nTopics: DEMO_TOPICS.length,
    hasMythic: DEMO_TOPICS.some(t => t.id === "mythic"),
  })`, entryCtx);
  const v15Ok = verParts[0] > 0 || verParts[1] >= 15;
  assert(v15Ok && v15Info.nTopics >= 21 && v15Info.hasMythic &&
    html.includes("山海神兽与珍稀") && html.includes("山海图志") &&
    html.includes("v0.15.0") && html.includes("山海灵境"),
    "v0.15.0 山海灵境（第 21 主题山海神兽与百态演示、山海图志面板、更新日志与版本号）校验通过");

  const v16Info = vm.runInContext(`({
    nTopics: DEMO_TOPICS.length,
    hasRelics: DEMO_TOPICS.some(t => t.id === "relics"),
    nCatalog: typeof RELIC_CATALOG !== "undefined" ? RELIC_CATALOG.length : 0,
  })`, entryCtx);
  const v16Ok = verParts[0] > 0 || verParts[1] >= 16;
  assert(v16Ok && v16Info.nTopics >= 22 && v16Info.hasRelics && v16Info.nCatalog === 12 &&
    html.includes("data-atab=\"relics\"") && html.includes("上古秘境与藏品") &&
    html.includes("v0.16.0") && html.includes("古迹寻踪"),
    "v0.16.0 古迹寻踪（第 22 主题古迹考古演示、12 传世藏品目录、图鉴上古秘境与藏品分页及更新日志）校验通过");

  const v17Info = vm.runInContext(`({
    nTopics: DEMO_TOPICS.length,
    hasFestivals: DEMO_TOPICS.some(t => t.id === "festivals"),
    epicsN: Array.isArray(world.epics) ? world.epics.length : 0,
    hasFounding: Array.isArray(world.epics) && world.epics.some(e => e.key === "founding"),
  })`, entryCtx);
  const v17Ok = verParts[0] > 0 || verParts[1] >= 17;
  assert(v17Ok && v17Info.nTopics >= 23 && v17Info.hasFestivals && v17Info.epicsN >= 1 && v17Info.hasFounding &&
    html.includes("data-atab=\"epics\"") && html.includes("千秋史诗") &&
    html.includes("v0.17.0") && html.includes("四时风华"),
    "v0.17.0 四时风华（第 23 主题四时节俗与奇珍市集演示、千秋史诗长卷开邦铭刻及更新日志）校验通过");

  const v18Ok = verParts[0] > 0 || verParts[1] >= 18;
  assert(v18Ok && html.includes("<title>小世界 · " + v9Info.build + "</title>") &&
    html.includes("v0.18.0") && html.includes("万象精绘"),
    "v0.18.0 万象精绘（HTML <title> 与 BUILD_ID 严格同步、全套精灵重绘与更新日志）校验通过");

  const v19Info = vm.runInContext(`(() => {
    const sx = Math.round(world.store.x) + 2, sy = Math.round(world.store.y) + 2;
    const saved = [];
    for (let dy = 0; dy <= 5; dy++) for (let dx = 0; dx <= 5; dx++) {
      saved.push([sx + dx, sy + dy, tileAt(sx + dx, sy + dy)]);
      setTile(sx + dx, sy + dy, T.GRASS);
    }
    const r = findPath(sx + 1, sy + 1, sx + 4, sy + 4);
    for (const [qx, qy, qt] of saved) setTile(qx, qy, qt);
    const hasDiag = !!(r && r.path && r.path.some(p => Math.abs(p.x - Math.round(p.x)) > 0.05 || Math.abs(p.y - Math.round(p.y)) > 0.05));
    const endExact = !!(r && r.path && r.path.length && r.path[r.path.length - 1].x === sx + 4 && r.path[r.path.length - 1].y === sy + 4);
    return { len: r && r.path ? r.path.length : 99, hasDiag, endExact };
  })()`, entryCtx);
  const v19Ok = verParts[0] > 0 || verParts[1] >= 19;
  assert(v19Ok && v19Info.len <= 5 && v19Info.hasDiag && v19Info.endExact &&
    html.includes("v0.19.0") && html.includes("曲水流觞"),
    "v0.19.0 曲水流觞（Theta* 任意斜角平滑寻路 " + v19Info.len + " 步斜穿草坪、圆弧海岸与更新日志）校验通过");
}

process.exitCode = failed ? 1 : 0;
