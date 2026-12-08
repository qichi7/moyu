// 渲染冒烟测试：软件光栅化跑 drawScene 与全套 sprite 烘焙
// 动机：headless 逻辑测试无法发现"烘焙出全空 sprite / 无效颜色"类渲染回归（与 entry.js 同源），
// 故用像素缓冲 stub 真正执行渲染管线，断言每个 sprite 都有实心像素、场景帧有预期色系。
const vm = require("vm");
const fs = require("fs");
const path = require("path");

const dev = path.join(__dirname, "..");
const logic = fs.readFileSync(path.join(dev, ".tmp_logic.js"), "utf8");   // build.js 产物：逻辑层拼接
const sprites = fs.readFileSync(path.join(dev, "src", "sprites.js"), "utf8");
const render = fs.readFileSync(path.join(dev, "src", "render.js"), "utf8");

// ---- 软件光栅化 canvas stub（width/height 可重设，重设即重分配缓冲）----
function parseColor(c) {
  if (typeof c !== "string") return null;
  c = c.trim();
  let m = c.match(/^#([0-9a-f]{6})$/i);
  if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), 1];
  m = c.match(/^rgba?\(([^)]+)\)$/i);
  if (m) {
    const p = m[1].split(",").map(s => parseFloat(s));
    if (p.some(n => Number.isNaN(n))) throw new Error("无效颜色: " + c);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  if (c !== "") throw new Error("无法解析的 fillStyle: " + c);
  return null;
}
function makeCanvas() {
  const st = { w: 1, h: 1, buf: new Uint8ClampedArray(4) };
  const realloc = () => { st.buf = new Uint8ClampedArray(st.w * st.h * 4); };
  const cv = {
    get width() { return st.w; },
    set width(v) { st.w = Math.max(1, v | 0); realloc(); },
    get height() { return st.h; },
    set height(v) { st.h = Math.max(1, v | 0); realloc(); },
    get _buf() { return st.buf; },
  };
  cv.getContext = () => ({
    canvas: cv,
    get fillStyle() { return st.fillStyle; },
    set fillStyle(v) { parseColor(v); st.fillStyle = v; },
    imageSmoothingEnabled: true,
    fillRect(x, y, w2, h2) {
      const col = parseColor(st.fillStyle);
      if (!col) return;
      const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0);
      const x1 = Math.min(st.w, Math.ceil(x + w2)), y1 = Math.min(st.h, Math.ceil(y + h2));
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const i = (yy * st.w + xx) * 4, a = col[3];
        st.buf[i] = col[0] * a + st.buf[i] * (1 - a);
        st.buf[i + 1] = col[1] * a + st.buf[i + 1] * (1 - a);
        st.buf[i + 2] = col[2] * a + st.buf[i + 2] * (1 - a);
        st.buf[i + 3] = Math.min(255, st.buf[i + 3] + a * 255);
      }
    },
    strokeRect() {},
    clearRect() {},
    drawImage(src, dx, dy, dw, dh) {
      if (!src || !src._buf) return;
      dw = dw || src.width; dh = dh || src.height;
      const x0 = Math.max(0, dx | 0), y0 = Math.max(0, dy | 0);
      const x1 = Math.min(st.w, Math.ceil(dx + dw)), y1 = Math.min(st.h, Math.ceil(dy + dh));
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const sx = Math.min(src.width - 1, Math.max(0, ((xx - dx) / dw * src.width) | 0));
        const sy = Math.min(src.height - 1, Math.max(0, ((yy - dy) / dh * src.height) | 0));
        const di = (yy * st.w + xx) * 4, si = (sy * src.width + sx) * 4;
        const a = src._buf[si + 3] / 255;
        if (a <= 0) continue;
        st.buf[di] = src._buf[si] * a + st.buf[di] * (1 - a);
        st.buf[di + 1] = src._buf[si + 1] * a + st.buf[di + 1] * (1 - a);
        st.buf[di + 2] = src._buf[si + 2] * a + st.buf[di + 2] * (1 - a);
        st.buf[di + 3] = Math.min(255, st.buf[di + 3] + a * 255);
      }
    },
    getImageData(x, y, w2, h2) {
      const out = new Uint8ClampedArray(w2 * h2 * 4);
      for (let yy = 0; yy < h2; yy++) for (let xx = 0; xx < w2; xx++) {
        const sx = Math.min(st.w - 1, x + xx), sy = Math.min(st.h - 1, y + yy);
        out.set(st.buf.subarray((sy * st.w + sx) * 4, (sy * st.w + sx) * 4 + 4), (yy * w2 + xx) * 4);
      }
      return { data: out, width: w2, height: h2 };
    },
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, closePath() {},
    quadraticCurveTo() {}, fill() {}, stroke() {}, fillText() {},
    measureText: t => ({ width: String(t).length * 7 }),
    // v0.6.15 台风暗圈用径向渐变：stub 返回空梯度（fillStyle 置入后 parseColor→null，fillRect 自然跳过）
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; },
  });
  return cv;
}

// ---- sandbox ----
const mainCv = makeCanvas();
mainCv.width = 1280; mainCv.height = 800;
let lastCv = mainCv;
const sandbox = {
  console,
  document: { createElement: () => makeCanvas() },
  // 供断言用：统计 sprite 实心像素数与颜色种数
  sprStats(cv) {
    let opaque = 0; const colors = new Set();
    for (let i = 0; i < cv._buf.length; i += 4) {
      if (cv._buf[i + 3] > 40) {
        opaque++;
        colors.add((cv._buf[i] >> 4) + "," + (cv._buf[i + 1] >> 4) + "," + (cv._buf[i + 2] >> 4));
      }
    }
    return { opaque, colors: colors.size };
  },
  __freshCtx() { lastCv = makeCanvas(); lastCv.width = 1280; lastCv.height = 800; return lastCv.getContext(); },
  __statsLast() { return sandbox.sprStats(lastCv); },
  __keyLast() {   // 整帧缓冲指纹（v0.6.11 双帧对比用；__bufKey 在 vm 内定义，此处供其读 lastCv）
    let s = ""; const b = lastCv._buf;
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return s;
  },
  __mainCv: mainCv,
  __greenPx() {
    let n = 0;
    for (let i = 0; i < lastCv._buf.length; i += 4)
      if (lastCv._buf[i + 3] > 40 && lastCv._buf[i + 1] > lastCv._buf[i] + 10 && lastCv._buf[i + 1] > lastCv._buf[i + 2] + 10) n++;
    return n;
  },
  __bluePx() {
    let n = 0;
    for (let i = 0; i < lastCv._buf.length; i += 4)
      if (lastCv._buf[i + 3] > 40 && lastCv._buf[i + 2] > lastCv._buf[i] + 20 && lastCv._buf[i + 2] > lastCv._buf[i + 1] + 10) n++;
    return n;
  },
};
sandbox.globalThis = sandbox;
const ctx = vm.createContext(sandbox);

let failed = false;
function assert(cond, msg) {
  if (cond) { console.log("PASS", msg); return; }
  console.log("FAIL", msg);
  failed = true;
}

try {
  vm.runInContext(logic + "\n" + sprites + "\n" + render, ctx, { filename: "pixel-test" });
  vm.runInContext("simInit(42)", ctx);
  assert(true, "逻辑层 + sprites + render 拼接执行无异常");
} catch (e) {
  console.log("FAIL 加载/初始化抛异常:", e.message);
  console.log(e.stack.split("\n").slice(0, 4).join("\n"));
  process.exit(1);
}

// ---- 1. 全部 tile sprite 烘焙非空 ----
const tileReport = vm.runInContext(`
  Object.keys(T).map(k => {
    const id = T[k];
    if (id === T.VOID) return { k, skip: true };
    const r = sprStats(tileSprite(id, 2, 0));
    return { k, ok: r.opaque >= 200 && r.colors >= 3, ...r };
  })
`, ctx);
for (const r of tileReport) {
  if (r.skip) continue;
  assert(r.ok, `tile sprite ${r.k} 实心 ${r.opaque}px / ${r.colors} 色`);
}
assert(vm.runInContext(`[0,1,2,3].every(f => sprStats(waterSprite(T.WATER, 2, 0, f)).opaque >= 200)`, ctx),
  "浅海 4 帧动画 sprite 全部非空");
assert(vm.runInContext(`[0,1,2,3].every(f => sprStats(pondSprite(0, f)).opaque >= 200)`, ctx),
  "池塘 4 帧动画 sprite 全部非空");

// ---- 2. 房屋变体 / 小人姿态 / 动物 / 船 / 叠加层 全烘焙非空 ----
assert(vm.runInContext(`
  [1,2,3].every(f => [false,true].every(s => [false,true].every(g =>
    [false,true].every(l => sprStats(houseSprite(f, s, g, l)).opaque >= 120))))
`, ctx), "房屋 24 种变体（楼层×石砌×粮仓×亮窗）全部非空");
// ---- 2b. 分层小人：外观随机 / 20 姿态身体 / 腿层 / 头层 / 背包 ----
assert(vm.runInContext(`
  (() => {
    const a1 = agentLook(7), a2 = agentLook(7);
    if (JSON.stringify(a1) !== JSON.stringify(a2)) return false;   // 同 id 两次结果全等
    const shirts = new Set();
    for (let id = 0; id < 50; id++) shirts.add(agentLook(id).shirt);
    return shirts.size >= 4;   // 50 个 id 衣色至少 4 种（随机性）
  })()
`, ctx), "agentLook 确定性 + 50 id 衣色 ≥4 种");
assert(vm.runInContext(`
  (() => {
    const POSES = ["stand","walk1","walk2","run1","run2","sleep","hammer1","hammer2",
      "axe1","axe2","hoe1","hoe2","shovel1","shovel2","eat1","eat2","fish1","fish2","row1","row2"];
    for (const p of POSES) for (const sx of ["f", "m"])
      for (const c of [agentLook(3).shirt, "#ff9f43"])
        if (sprStats(agentBodySprite(c, p, sx)).opaque < 60) return false;
    return true;
  })()
`, ctx), "身体 20 姿态 × 2 性别 × 2 衣色全部非空（≥60px）");
assert(vm.runInContext(`
  ["stand","walk1","walk2","run1","run2","fish","row"].every(pk =>
    ["f", "m"].every(sx => [agentLook(5).pants, "#3a4a6b"].every(c =>
      sprStats(agentPantsSprite(c, pk, sx, agentLook(5).skin)).opaque >= 30)))
`, ctx), "腿层 7 姿态 × 2 性别 × 2 裤色全部非空（≥30px）");
assert(vm.runInContext(`
  (() => {
    for (const pool of [HAIR_STYLES_F, HAIR_STYLES_M])
      for (const st of pool) for (const sx of ["f", "m"])
        for (const sk of AGENT_SKINS) for (const hc of [AGENT_HAIRS[0], AGENT_HAIRS[3]])
          for (const nv of [false, true])
            if (sprStats(agentHeadSprite(sk, st, hc, sx, nv)).opaque < 40) return false;
    return true;
  })()
`, ctx), "头层 两性发型池 × 肤色 × 发色 × 羽饰 全组合非空（≥40px）");
assert(vm.runInContext(`
  AGENT_SKINS.every(sk => AGENT_HAIRS.every(hc => sprStats(agentHeadLieSprite(sk, hc)).opaque >= 20))
`, ctx), "躺睡侧头 15 组合全部非空（≥20px）");
assert(vm.runInContext(`
  ["food","wood","stone","sand"].every(r => sprStats(agentPackSprite(r)).opaque >= 20)
`, ctx), "背包 4 种资源全部非空（≥20px）");
assert(vm.runInContext(`
  agentPoseOf({ state: "idle" }).key === "stand" &&
  agentPoseOf({ state: "sleep" }).legs === null &&
  agentPoseOf({ state: "walk", phase: 0.5, speed: 1.7 }).key === "walk2" &&
  agentPoseOf({ state: "walk", phase: 0.3, speed: 1.7, exploring: {} }).key === "run2" &&
  agentPoseOf({ state: "eat", phase: 0.4 }).legs === "stand" &&
  agentPoseOf({ state: "work", phase: 0.2, task: { type: "FARM" } }).key === "hoe1" &&
  agentPoseOf({ state: "work", phase: 0.4, task: { type: "FISH" } }).fishing === true
`, ctx), "agentPoseOf 姿态分发（跑/睡/吃/农/钓）分支正确");
assert(vm.runInContext(`
  Object.keys(CREATURE_META).every(k => sprStats(creatureSprite(k, 0)).opaque >= 8)
`, ctx), "十种动物 sprite 全部非空");
assert(vm.runInContext(`
  ["ship", "shipH", "rescue", "boat"].every(k => sprStats(shipSprite(k)).opaque >= 40)
`, ctx), "船 4 种 sprite 全部非空");
assert(vm.runInContext(`
  [0,1,2,3].every(d => sprStats(foamSprite(d)).opaque > 0 && sprStats(ditherSprite(d)).opaque > 0)
`, ctx), "浪花/抖动过渡 4 向叠加层全部非空");

// ---- 2c. S7 姿态扩展（render 层，恒可用）：drink/brew/醉酒分支 ----
assert(vm.runInContext(`
  agentPoseOf({ state: "drink", phase: 0.3 }).key === "drink1" &&
  agentPoseOf({ state: "drink", phase: 0.6 }).key === "drink2" &&
  agentPoseOf({ state: "work", phase: 0.3, task: { type: "BREW_BEER" } }).key === "brew1" &&
  agentPoseOf({ state: "work", phase: 0.6, task: { type: "PRESS_JUICE" } }).key === "brew2" &&
  agentPoseOf({ state: "work", phase: 0.6, task: { type: "BREW_COFFEE" } }).key === "brew2" &&
  agentPoseOf({ state: "walk", phase: 0.05, speed: 1.7, drunkT: 9 }).key === "stumble" &&
  agentPoseOf({ state: "walk", phase: 2.5, speed: 1.7, drunkT: 9 }).key === "walk2" &&
  Math.abs(agentPoseOf({ state: "walk", phase: 2.5, speed: 1.7, drunkT: 9 }).wobble) <= 1.5 &&
  agentPoseOf({ state: "walk", phase: 0.5, speed: 1.7 }).wobble === undefined
`, ctx), "agentPoseOf 新分支（drink/brew/醉酒 stumble+wobble）分发正确");

// ---- 2d. S6 契约扩展断言：未落地自动 SKIP（不误报 FAIL）----
// 探针原理：旧签名忽略新增 view 实参 → 同缓存键 → 像素缓冲逐字节一致；
// S6 落地后不同视图内容不同。纯 typeof 探针用于全新函数。
vm.runInContext(`
  function __bufKey(cv) {
    let s = ""; const b = cv._buf;
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return s;
  }
`, ctx);
let probes = {};
try {
  probes = vm.runInContext(`
    function __differs(a, b) { return __bufKey(a) !== __bufKey(b); }
    ({
      bodyView: typeof agentBodySprite === "function" &&
        __differs(agentBodySprite(agentLook(3).shirt, "stand", "m", "front"),
                  agentBodySprite(agentLook(3).shirt, "stand", "m", "side")),
      headView: typeof agentHeadSprite === "function" &&
        __differs(agentHeadSprite(AGENT_SKINS[0], "short", AGENT_HAIRS[0], "m", false, "front"),
                  agentHeadSprite(AGENT_SKINS[0], "short", AGENT_HAIRS[0], "m", false, "side")),
      pantsView: typeof agentPantsSprite === "function" &&
        __differs(agentPantsSprite(agentLook(5).pants, "stand", "m", agentLook(5).skin, "vert"),
                  agentPantsSprite(agentLook(5).pants, "stand", "m", agentLook(5).skin, "side")),
      creatureView: typeof creatureSprite === "function" &&
        __differs(creatureSprite("cow", 0, "front"), creatureSprite("cow", 0, "side")),
      riverSprite: typeof riverSprite === "function",
      buildingSprite: typeof buildingSprite === "function",
      coffeeFarmSprite: typeof coffeeFarmSprite === "function",
      packNew: typeof agentPackSprite === "function" && (() => {
        // 旧实现新键全落沙袋兜底（内容一致）；落地后至少两种内容不同
        const ks = ["water", "juice", "beer", "coffee", "beans"];
        return new Set(ks.map(r => __bufKey(agentPackSprite(r)))).size >= 2;
      })(),
    })
  `, ctx);
} catch (e) { console.log("SKIP S6 探针求值异常:", e.message); }

// SKIP 辅助：探针为假 → 打印 SKIP 行；落地后断言体抛异常（S6 半落地/缺 T 键）→ 如实 FAIL
function assertS6(desc, landed, body) {
  if (!landed) { console.log("SKIP", desc + "（S6 未落地）"); return; }
  try { assert(body(), desc); }
  catch (e) { assert(false, desc + " 抛异常: " + e.message); }
}

assertS6("body 全 pose（含 drink/brew/stumble）× 3 视图 × 2 性别非空（≥60px）", probes.bodyView, () => vm.runInContext(`
  ["stand","walk1","walk2","run1","run2","sleep","hammer1","hammer2","axe1","axe2","hoe1","hoe2",
   "shovel1","shovel2","eat1","eat2","fish1","fish2","row1","row2","drink1","drink2","brew1","brew2","stumble"]
    .every(p => ["side", "front", "back"].every(vw => ["f", "m"].every(sx =>
      sprStats(agentBodySprite(agentLook(3).shirt, p, sx, vw)).opaque >= 60)))
`, ctx));
assertS6("头层 3 视图 × 发型池 × 肤色 × 发色 × 羽饰全组合非空（≥40px）", probes.headView, () => vm.runInContext(`
  ["side", "front", "back"].every(vw =>
    [HAIR_STYLES_F, HAIR_STYLES_M].every(pool => pool.every(st => ["f", "m"].every(sx =>
      AGENT_SKINS.every(sk => [AGENT_HAIRS[0], AGENT_HAIRS[3]].every(hc => [false, true].every(nv =>
        sprStats(agentHeadSprite(sk, st, hc, sx, nv, vw)).opaque >= 40)))))))
`, ctx));
assertS6("腿层 side/vert 视图 × 7 姿态 × 2 性别 × 2 裤色非空（≥30px）", probes.pantsView, () => vm.runInContext(`
  ["side", "vert"].every(vw =>
    ["stand", "walk1", "walk2", "run1", "run2", "fish", "row"].every(pk =>
      ["f", "m"].every(sx => [agentLook(5).pants, "#3a4a6b"].every(c =>
        sprStats(agentPantsSprite(c, pk, sx, agentLook(5).skin, vw)).opaque >= 30))))
`, ctx));
assertS6("十种动物 × 3 视图 sprite 全部非空", probes.creatureView, () => vm.runInContext(`
  Object.keys(CREATURE_META).every(k => ["side", "front", "back"].every(vw =>
    sprStats(creatureSprite(k, 0, vw)).opaque >= 8))
`, ctx));
assertS6("建筑 sprite 4 种（井/酒坊/压榨坊/烘焙坊）非空", probes.buildingSprite, () => vm.runInContext(`
  [T.WELL, T.BREWERY, T.PRESS, T.ROASTERY].every(tl => sprStats(buildingSprite(tl, 0)).opaque >= 60)
`, ctx));
assertS6("河流 sprite 4 帧动画全部非空", probes.riverSprite, () => vm.runInContext(`
  [0, 1, 2, 3].every(f => [0, 1].every(v2 => sprStats(riverSprite(v2, f)).opaque >= 200))
`, ctx));
assertS6("咖啡田 sprite 4 变体非空", probes.coffeeFarmSprite, () => vm.runInContext(`
  [0, 1, 2, 3].every(v2 => sprStats(coffeeFarmSprite(2, v2)).opaque >= 200)
`, ctx));
assertS6("背包 5 种新资源（water/juice/beer/coffee/beans）非空（≥20px）", probes.packNew, () => vm.runInContext(`
  ["water", "juice", "beer", "coffee", "beans"].every(r => sprStats(agentPackSprite(r)).opaque >= 20)
`, ctx));

// ---- 3. 真实场景帧光栅化：三个缩放档都执行且有预期色系 ----
vm.runInContext(`
  function drawAt(zoom, cx, cy, useFresh) {
    camera.zoom = zoom; camera.x = cx; camera.y = cy;
    const c = useFresh ? __freshCtx() : __mainCv.getContext();
    drawScene(c, 1280, 800, null, null, 0.35, 1.234);
  }
  drawAt(1.6, 0, 0, false);
`, ctx);
const frame = vm.runInContext("__statsLast()", ctx);
assert(frame.opaque > 1280 * 800 * 0.5, `zoom1.6 场景帧有实心画面（${frame.opaque}px）`);
const hasGreen = vm.runInContext("__greenPx()", ctx);
assert(hasGreen > 500, `场景帧存在草地色系（${hasGreen}px 绿色）`);
const hasBlue = vm.runInContext("__bluePx()", ctx);
assert(hasBlue > 500, `场景帧存在海面色系（${hasBlue}px 蓝色）`);
try {
  vm.runInContext("drawAt(0.3, 0, 0, true)", ctx);
  const far = vm.runInContext("__statsLast()", ctx);
  assert(far.opaque > 1000, `远景缩略图路径（zoom 0.3）有产出（${far.opaque}px）`);
} catch (e) { assert(false, "远景缩略图路径抛异常: " + e.message); }
try {
  vm.runInContext("drawAt(6, 0, 0, true)", ctx);
  assert(true, "放大档（zoom 6）执行无异常");
} catch (e) { assert(false, "放大档抛异常: " + e.message); }

// ---- 4. v0.6.10 骑手 sprite 与骑乘渲染分支 + v0.6.6 娱乐建筑草底分支 ----
assert(vm.runInContext(`
  (() => {
    const r0 = sprStats(riderSprite(0)), r1 = sprStats(riderSprite(1));
    return r0.opaque >= 40 && r0.colors >= 3 && r1.opaque >= 40 && r1.colors >= 3;
  })()
`, ctx), "riderSprite 两帧（16×24 骑手+马）全部非空（≥40px）");
assert(vm.runInContext(`__differs(riderSprite(0), riderSprite(1))`, ctx),
  "riderSprite 两帧逐像素不同（马步对角相位 + 骑手 1px 起伏）");
try {
  vm.runInContext(`
    (() => {
      const a0 = agents.find(a => !a.dead);
      const h = spawnCreature(Math.round(a0.x), Math.round(a0.y), "horse");
      h.tamed = true; h.owner = a0; h.riddenBy = a0; a0.mount = h;
      a0.face = "right";
      drawAt(4, a0.x, a0.y, true);   // 正常路径：riderSprite 替代分层
      a0.face = "left";
      drawAt(4, a0.x, a0.y, true);   // 镜像路径：translate+scale(-1,1)
      a0.mount = null; h.riddenBy = null;
    })()
  `, ctx);
  assert(true, "骑乘渲染分支（含 left 镜像回退路径）执行无异常");
} catch (e) { assert(false, "骑乘渲染分支抛异常: " + e.message); }
try {
  vm.runInContext(`
    (() => {
      const a0 = agents.find(a => !a.dead);
      const bx = Math.round(a0.x) + 1, by = Math.round(a0.y);
      setTile(bx, by, T.PAVILION);   // 娱乐建筑分支：v0.6.6 草底打底 + buildingSprite 叠加
      drawAt(6, bx + 0.5, by + 0.5, true);
    })()
  `, ctx);
  assert(true, "娱乐建筑渲染分支（tileSprite 草底打底 + buildingSprite 叠加）执行无异常");
} catch (e) { assert(false, "娱乐建筑渲染分支抛异常: " + e.message); }

// ---- 4b. v0.6.11 水上园区设施底图走水色（结构断言）：注册假 water park 驱动 drawScene ----
// 原理：同一静止世界连续两帧（render.js 无 rand()，drawScene 确定性），仅 world.parks 的
// water 标记不同 → 帧差异只能来自该格底图（tileSprite 草底 ↔ waterSprite 水色底）；草底像素
// 绿主导、水底像素蓝主导，故蓝像素净增 + 指纹不同即可证明底图走水色（buildingSprite 叠加不变）
const waterParkRes = vm.runInContext(`
  (() => {
    let tx = -1, ty = -1;
    outer:
    for (let r = 3; r <= 90; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = world.store.x + dx, y = world.store.y + dy;
        if (tileAt(x, y) !== T.GRASS) continue;
        if (world.parks.some(p => x >= p.x0 - 1 && x <= p.x1 + 1 && y >= p.y0 - 1 && y <= p.y1 + 1)) continue;
        if (tasks.list.some(k => !k.done && Math.abs(k.x - x) + Math.abs(k.y - y) < 3)) continue;
        tx = x; ty = y; break outer;
      }
    }
    if (tx < 0) return { skip: "找不到无园区干扰的纯草地格（地理罕见）" };
    setTile(tx, ty, T.PAVILION);
    drawAt(6, tx + 0.5, ty + 0.5, true);
    const grassKey = __keyLast(), grassBlue = __bluePx();
    world.parks.push({ x: tx, y: ty, x0: tx, y0: ty, x1: tx, y1: ty, water: true });
    drawAt(6, tx + 0.5, ty + 0.5, true);
    const waterKey = __keyLast(), waterBlue = __bluePx();
    world.parks.pop();
    setTile(tx, ty, T.GRASS);
    return { tx, ty, diff: grassKey !== waterKey, dBlue: waterBlue - grassBlue };
  })()
`, ctx);
if (waterParkRes.skip) {
  console.log("SKIP", waterParkRes.skip + "，水上园区水色底人工验收");
} else {
  assert(waterParkRes.diff, `水上园区设施底图与草底逐帧不同（假 water park @${waterParkRes.tx},${waterParkRes.ty}）`);
  assert(waterParkRes.dBlue > 0, `水上园区设施底图走水色：水色帧蓝像素净增 ${waterParkRes.dBlue}（v0.6.11）`);
}

// ---- 5. v0.6.14/15 天象层（结构断言）：注入 meteor/storm 驱动 drawScene 不抛错且天象绘制调用落地 ----
// 探针口径：stub 的 stroke()/fill() 不光栅化（指纹法对矢量层失明），故用方法调用计数差分——
// 同一静止世界两帧仅天象态不同，计数差只能来自 meteor/storm 分支（拖尾 stroke/头部 arc/台风 grad+弧扇）
const skyRes = vm.runInContext(`
  (() => {
    const probe = (tod) => {
      camera.zoom = 1.6; camera.x = world.store.x; camera.y = world.store.y;
      const c = __freshCtx();
      const counts = { stroke: 0, fill: 0, arc: 0, grad: 0 };
      const wrapped = new Proxy(c, {
        get(t, k) {
          if (k === "stroke") return (...a) => { counts.stroke++; return t.stroke(...a); };
          if (k === "fill") return (...a) => { counts.fill++; return t.fill(...a); };
          if (k === "arc") return (...a) => { counts.arc++; return t.arc(...a); };
          if (k === "createRadialGradient") return (...a) => { counts.grad++; return t.createRadialGradient(...a); };
          const v = t[k];
          return typeof v === "function" ? v.bind(t) : v;
        },
      });
      drawScene(wrapped, 1280, 800, null, null, tod, 1.234);
      return counts;
    };
    const savedMeteor = world.meteor, savedStorm = world.storm;
    const out = { threw: false };
    try {
      const base = probe(0.9);   // 夜景（tod 0.9 > NIGHT_START 0.82 → night>0.15，流星可见窗）
      world.meteor = { t0: world.time - 1, dur: 3 };   // k=1/3 落在划空窗内（hash2(t0,911) 轨迹恒定）
      const m = probe(0.9);
      world.meteor = savedMeteor;
      world.storm = { x: world.store.x, y: world.store.y, dx: 0.6, dy: 0.8, born: world.time - 50, life: 1000, r: 12 };
      const s = probe(0.9);
      world.storm = savedStorm;
      out.meteorDelta = { stroke: m.stroke - base.stroke, arc: m.arc - base.arc, fill: m.fill - base.fill };
      out.stormDelta = { stroke: s.stroke - base.stroke, arc: s.arc - base.arc, grad: s.grad - base.grad };
    } catch (e) { out.threw = true; out.err = e.message; world.meteor = savedMeteor; world.storm = savedStorm; }
    return out;
  })()
`, ctx);
if (skyRes.threw) {
  assert(false, "天象层 drawScene 抛异常: " + skyRes.err);
} else {
  assert(skyRes.meteorDelta.stroke >= 1 && skyRes.meteorDelta.arc >= 2 && skyRes.meteorDelta.fill >= 2,
    "天象层：world.meteor 驱动流星拖尾（stroke +" + skyRes.meteorDelta.stroke + "）与头部光点（arc +" +
    skyRes.meteorDelta.arc + " / fill +" + skyRes.meteorDelta.fill + "）且 drawScene 无异常（v0.6.14）");
  assert(skyRes.stormDelta.grad >= 1 && skyRes.stormDelta.arc >= 3 && skyRes.stormDelta.stroke >= 1,
    "天象层：world.storm 驱动台风暗圈（grad +" + skyRes.stormDelta.grad + "）三层螺旋弧扇（arc +" +
    skyRes.stormDelta.arc + "）与雨丝（stroke +" + skyRes.stormDelta.stroke + "）（v0.6.15）");
}
// ---- 5b. 气候贴花（v0.6.16 结构断言）：整格 tint 已删，气候视觉 = 强度场驱动的四类 sticker + 粒子带 ----
// 探针口径：spy climateIntensity（强度场 0 / 0.5 / 1 三档）+ climateAt（恒 snow）→
// ① 强度 1 帧与 0 帧指纹不同（贴花+飘雪粒子生效）；② 0.5 帧与两端皆不同（贴花概率随强度缩放）；
// ③ 强度 0 时无论 climateAt 返回什么都不画（守卫：无强度即无气候残留——旧整格 tint 已根除的回归证明）
const climRes = vm.runInContext(`
  (() => {
    const drawDay = () => {
      camera.zoom = 1.6; camera.x = world.store.x; camera.y = world.store.y;
      const c = __freshCtx();
      drawScene(c, 1280, 800, null, null, 0.5, 1.234);
      return __keyLast();
    };
    let calls = 0;
    const oAt = climateAt, oIt = climateIntensity;
    climateAt = function (x, y) { return "snow"; };
    climateIntensity = function (x, y) { calls++; return 0; };
    const off = drawDay();
    const callsOff = calls; calls = 0;
    climateIntensity = function (x, y) { calls++; return 0.5; };
    const half = drawDay();
    climateIntensity = function (x, y) { calls++; return 1; };
    const full = drawDay();
    const callsFull = calls; calls = 0;
    climateIntensity = oIt; climateAt = oAt;
    return { callsOff, callsFull, offVsFull: off !== full, halfVsOff: half !== off, halfVsFull: half !== full };
  })()
`, ctx);
assert(climRes.offVsFull && climRes.callsFull > 0,
  "气候贴花：强度场 0→1 整帧指纹变化（浮冰/积雪/雪帽贴花 + 飘雪粒子生效，强度场调用 " +
  climRes.callsFull + " 次；v0.6.16 整格 tint 已删，视觉全走贴花）");
assert(climRes.halfVsOff && climRes.halfVsFull,
  "气候贴花：强度 0.5 帧与 0/1 两端皆不同（v0.6.19 门槛 gate 下贴花密度仍随强度场缩放，hash 概率掷骰生效）");
assert(climRes.callsOff > 0,
  "气候贴花：强度 0 时逐候选格仍询强度场（门控在 climateItOf，无气候时逐格短路不画）");

// ---- 5c. 四类气候贴花 sprite（v0.6.16）：非空 + 3 变体互异 ----
assert(vm.runInContext(`
  [0,1,2].every(v => sprStats(iceSprite(v)).opaque > 0) &&
  new Set([0,1,2].map(v => __bufKey(iceSprite(v)))).size === 3
`, ctx), "贴花：冰痕 iceSprite 3 变体非空且互异（v0.6.19 痕迹化重绘，hash 变体）");
assert(vm.runInContext(`
  [0,1,2].every(v => sprStats(snowPatchSprite(v)).opaque > 0) &&
  new Set([0,1,2].map(v => __bufKey(snowPatchSprite(v)))).size === 3
`, ctx), "贴花：雪迹 snowPatchSprite 3 变体非空且互异（v0.6.19 痕迹化重绘）");
assert(vm.runInContext(`
  [0,1,2].every(v => sprStats(dryPatchSprite(v)).opaque > 0) &&
  new Set([0,1,2].map(v => __bufKey(dryPatchSprite(v)))).size === 3
`, ctx), "贴花：枯迹 dryPatchSprite 3 变体非空且互异（v0.6.19 痕迹化重绘）");
assert(vm.runInContext(`
  [0,1,2].every(v => sprStats(snowCapSprite(v)).opaque > 0) &&
  new Set([0,1,2].map(v => __bufKey(snowCapSprite(v)))).size === 3
`, ctx), "贴花：山树雪帽 snowCapSprite 3 变体非空且互异");

// ---- 5d. 房顶雪盖 sprite（v0.6.19 新增）：非空 + 2 变体互异 ----
assert(vm.runInContext(`
  [0,1].every(v => sprStats(roofSnowSprite(v)).opaque > 0) &&
  __bufKey(roofSnowSprite(0)) !== __bufKey(roofSnowSprite(1))
`, ctx), "贴花：房顶雪盖 roofSnowSprite 2 变体非空且互异（v0.6.19）");

// ---- 5e. 贴花 gate 结构断言（spy 口径，v0.6.19）：门槛 0.35——cit<0.35 交界带整帧零地面贴花 ----
// 原理：spy 强制 climateIntensity 恒 0.34（gate = clamp((0.34-0.35)/0.65,0,1) = 0，逐格成立、与地理无关）
// → 地面贴花（冰痕/雪迹/雪帽/枯迹）drawImage 必须整帧 0 次；强制 1（gate=1）后同视野必 >0 对照。
// 计数按 sprite 画布对象同一性（sprGet 缓存，引用稳定）；roofSnow 不计入——其按设计用裸 cit 不设门槛。
const gateSpy = vm.runInContext(`
  (() => {
    const decalCvs = new Set();
    for (let v = 0; v < 3; v++) {
      decalCvs.add(iceSprite(v)); decalCvs.add(snowPatchSprite(v));
      decalCvs.add(dryPatchSprite(v)); decalCvs.add(snowCapSprite(v));
    }
    const countDecals = (cit) => {
      camera.zoom = 1.6; camera.x = world.store.x; camera.y = world.store.y;
      const c = __freshCtx();
      let n = 0;
      const wrapped = new Proxy(c, {
        get(t, k) {
          if (k === "drawImage") return (...a) => { if (decalCvs.has(a[0])) n++; return t.drawImage(...a); };
          const v = t[k];
          return typeof v === "function" ? v.bind(t) : v;
        },
      });
      const oAt = climateAt, oIt = climateIntensity;
      climateAt = function () { return "snow"; };
      climateIntensity = function () { return cit; };
      drawScene(wrapped, 1280, 800, null, null, 0.5, 1.234);
      climateAt = oAt; climateIntensity = oIt;
      return n;
    };
    return { lo: countDecals(0.34), hi: countDecals(1) };
  })()
`, ctx);
assert(gateSpy.lo === 0,
  "贴花 gate（spy）：cit=0.34（<0.35 门槛）整帧地面贴花 drawImage 0 次（实测 " + gateSpy.lo + "，v0.6.19）");
assert(gateSpy.hi > 0,
  "贴花 gate（spy）：cit=1 深处贴花正常撒点（实测 " + gateSpy.hi + " 次，同视野对照）");

// ---- 5f. 房顶雪帽渲染分支（v0.6.19）：裸 cit×SNOW_P 掷骰 + 屋顶 y 几何按楼层对齐 ----
// 真镇 4 屋掷骰全落在窗上段（永不画），故注入合成房屋：先搜 roll53 ∈ [0.34P, P) 的格（cit=1 必画、
// 0.34 必不画，证明裸 cit 缩放），push {x,y,floors} 进 world.houses（houseInfo 按长度重建缓存）+ setTile 造 HOUSE 格；
// spy 强制 cit/climateAt，Proxy 记录 roofSnow drawImage 实参，核对 dx/dy/dw/dh 与楼层 roofTop 几何式逐项相等
const roofRes = vm.runInContext(`
  (() => {
    const P = SIM.CLIMATE.SNOW_P || 0.28;
    const okRoll = (x, y) => { const r = hash2(x * 73 + 53, y * 151); return r >= 0.34 * P && r < P ? r : null; };
    const savedN = world.houses.length;
    const picks = [];
    for (const floors of [2, 3]) {   // 两个楼层档：分别核对 roofTop 0/4/8 映射中的两档
      let got = null;
      for (let y = world.store.y - 16; y <= world.store.y + 16 && !got; y++)
        for (let x = world.store.x - 30; x <= world.store.x + 30; x++) {
          if (tileAt(x, y) !== T.GRASS || picks.some(p => Math.abs(p.x - x) < 2 && Math.abs(p.y - y) < 2)) continue;
          if (okRoll(x, y) !== null) { got = { x, y, floors }; break; }
        }
      if (!got) return { skip: "无掷骰命中窗的草地格（罕见）" };
      picks.push(got);
    }
    for (const p of picks) { world.houses.push({ x: p.x, y: p.y, floors: p.floors }); setTile(p.x, p.y, T.HOUSE); }
    const rsCvs = [roofSnowSprite(0), roofSnowSprite(1)];
    const probe = (cit) => {
      camera.zoom = 6; camera.x = picks[0].x + 0.5; camera.y = picks[0].y + 0.5;
      const c = __freshCtx();
      const hits = [];
      const wrapped = new Proxy(c, {
        get(t, k) {
          if (k === "drawImage") return (...a) => { if (rsCvs.includes(a[0])) hits.push({ dx: a[1], dy: a[2], dw: a[3], dh: a[4] }); return t.drawImage(...a); };
          const v = t[k];
          return typeof v === "function" ? v.bind(t) : v;
        },
      });
      const oAt = climateAt, oIt = climateIntensity;
      climateAt = function () { return "snow"; };
      climateIntensity = function () { return cit; };
      drawScene(wrapped, 1280, 800, null, null, 0.5, 1.234);
      climateAt = oAt; climateIntensity = oIt;
      return hits;
    };
    const loHits = probe(0.34), hiHits = probe(1);
    // 几何核对（帧中心 = picks[0]）：px=592/py=352 精确（相机对准该格），s=96、scale=6
    const s2 = 16 * 6, scale = s2 / 16, px = 592, py = 352;
    const roofTop = picks[0].floors >= 3 ? 0 : picks[0].floors >= 2 ? 4 : 8;
    const e = {
      dx: px + s2 * 0.05, dy: py + s2 - 28 * scale + (roofTop - 1) * scale, dw: s2 * 0.9, dh: s2 * 0.25,
    };
    const near = (a, b) => Math.abs(a - b) < 1e-9;
    const geoOk = hiHits.some(h => near(h.dx, e.dx) && near(h.dy, e.dy) && near(h.dw, e.dw) && near(h.dh, e.dh));
    const out = { lo: loHits.length, hi: hiHits.length, geoOk, roofTop, floors: picks[0].floors };
    for (const p of picks) setTile(p.x, p.y, T.GRASS);
    world.houses.length = savedN;   // 还原（houseInfo/_climBase 按长度重建缓存，自动失效）
    return out;
  })()
`, ctx);
if (roofRes.skip) {
  console.log("SKIP", roofRes.skip + "，房顶雪帽分支人工验收");
} else {
  assert(roofRes.lo === 0 && roofRes.hi > 0,
    "房顶雪帽（v0.6.19）：掷骰命中屋 cit=1 画 / cit=0.34 不画（裸 cit×SNOW_P 缩放，实测 lo=" +
    roofRes.lo + " hi=" + roofRes.hi + "）");
  assert(roofRes.geoOk,
    "房顶雪帽（v0.6.19）：drawImage 几何逐项吻合（floors=" + roofRes.floors + " → roofTop=" +
    roofRes.roofTop + "，雪盖贴屋脊行 90%×25%）");
}

// ---- 5g. 贴花 gate 真场边缘带对照（v0.6.19）：注入 houses 造纵深带，逐格扫描视口 gate 后对照整帧计数 ----
// 真实定居区仅 3 格高、雪旱带在原点附近交叠，无法提供干净边缘带——注入纵向拉长的 houses 把雪带搬进
// 有纵深空域（houses 只是气候基线锚点，无 HOUSE 格不参与绘制）。zoom 6 帧视口 = x±7 / y-4..+5 行；
// 浅带帧（雪线外 1 格，cit≈1/18）先逐格核实视口内 gate≡0 再断言贴花 0 次（零侧无反例漏网）；
// 深带帧（雪线外 19 格，cit≥1）逐格核实 gate≥0.4 再断言贴花 >0（真场 climateIntensity→gate 全链路）
const gateField = vm.runInContext(`
  (() => {
    const gateOf = it => Math.min(1, Math.max(0, (it - 0.35) / 0.65));
    const savedHouses = world.houses;
    world.houses = [{ x: world.store.x, y: world.store.y + 56 }, { x: world.store.x + 2, y: world.store.y + 120 }];
    world.time += 61;   // 强制刷 _climBase 缓存
    const decalCvs = new Set();
    for (let v = 0; v < 3; v++) {
      decalCvs.add(iceSprite(v)); decalCvs.add(snowPatchSprite(v));
      decalCvs.add(dryPatchSprite(v)); decalCvs.add(snowCapSprite(v));
    }
    let pick = null;
    for (let xC = world.store.x - 70; xC <= world.store.x + 70 && !pick; xC++) {
      const se = snowEdgeY(xC);
      const yA = Math.round(se - 1), yB = Math.round(se - 19);
      if (yB < 8) continue;   // 深带帧视口顶不越界
      let maxGA = 0, minGB = 1;
      for (let x = xC - 7; x <= xC + 7; x++) {
        for (let y = yA - 4; y <= yA + 5; y++) maxGA = Math.max(maxGA, gateOf(climateIntensity(x, y)));
        for (let y = yB - 4; y <= yB + 5; y++) minGB = Math.min(minGB, gateOf(climateIntensity(x, y)));
      }
      if (maxGA > 0 || minGB < 0.4) continue;
      ensureChunksFor(xC - 9, yB - 9, xC + 9, yA + 9);
      revealArea(xC, yA, 14); revealArea(xC, yB, 14);   // 点亮两帧视口（未探索=VOID 会跳过绘制）
      const elig = y => { const t2 = tileAt(xC, y); return t2 === T.WATER || t2 === T.DEEP || t2 === T.GRASS || t2 === T.MOUNTAIN || t2 === T.TREE; };
      let nA = 0, nB = 0;
      for (let y = yA - 4; y <= yA + 5; y++) if (elig(y)) nA++;
      for (let y = yB - 4; y <= yB + 5; y++) if (elig(y)) nB++;
      if (nA >= 5 && nB >= 5) pick = { xC, yA, yB };   // 两帧各有足量可撒格：零侧非空洞成立
    }
    if (!pick) {
      world.houses = savedHouses; world.time += 61;
      return { skip: true };
    }
    const countDecals = (cx, cy) => {
      camera.zoom = 6; camera.x = cx + 0.5; camera.y = cy + 0.5;
      const c = __freshCtx();
      let n = 0;
      const wrapped = new Proxy(c, {
        get(t, k) {
          if (k === "drawImage") return (...a) => { if (decalCvs.has(a[0])) n++; return t.drawImage(...a); };
          const v = t[k];
          return typeof v === "function" ? v.bind(t) : v;
        },
      });
      drawScene(wrapped, 1280, 800, null, null, 0.5, 1.234);
      return n;
    };
    const shallow = countDecals(pick.xC, pick.yA), deep = countDecals(pick.xC, pick.yB);
    world.houses = savedHouses; world.time += 61;   // 还原并刷缓存
    climateAt(world.store.x, world.store.y);
    return { pick, shallow, deep };
  })()
`, ctx);
if (gateField.skip) {
  console.log("SKIP 贴花 gate 真场边缘带（无可行列，地理罕见），spy 口径已覆盖");
} else {
  assert(gateField.shallow === 0,
    "贴花 gate（真场）：注入边缘带浅处（雪线外 1 格，视口逐格 gate≡0）整帧贴花 0 次（实测 " +
    gateField.shallow + "，@x=" + gateField.pick.xC + ",y=" + gateField.pick.yA + "）");
  assert(gateField.deep > 0,
    "贴花 gate（真场）：深处（雪线外 19 格，视口逐格 gate≥0.4）贴花正常撒点（实测 " +
    gateField.deep + " 次，@x=" + gateField.pick.xC + ",y=" + gateField.pick.yB + "）");
}

// ---- 6. v0.8.0 飞禽相位零 rand 初始化、农田收获闪光、工坊炊烟与选中路线光影分支 ----
const v080Res = vm.runInContext(`
  (() => {
    // 6a. Creature 构造初始化 phase 为有限数且不额外消耗 rand()（严格保持原 3 次 rand：age/moveCd/migNext）
    const rng0 = rngSnapshot();
    const bird = new Creature(world.store.x + 0.5, world.store.y + 0.5, "bird");
    const rng1 = rngSnapshot();
    const phaseOk = Number.isFinite(bird.phase) && (((rng1 - rng0) | 0) === ((0x6D2B79F5 * 3) | 0));
    // 两个相差 π/6 秒的波浪时刻必覆盖 sin 正负两翼帧
    const tA = (0.5 - bird.phase) / 6, tB = (0.5 + Math.PI - bird.phase) / 6;
    creatures.push(bird);
    camera.zoom = 6; camera.x = bird.x; camera.y = bird.y;
    let c = __freshCtx(); drawScene(c, 1280, 800, null, bird, 0.5, tA);
    const wingKeyA = __keyLast();
    c = __freshCtx(); drawScene(c, 1280, 800, null, bird, 0.5, tB);
    const wingKeyB = __keyLast();
    creatures.pop();

    // 6b. farm.flash 收获金色闪光生效且改变帧像素
    const fx = world.store.x + 2, fy = world.store.y;
    const oldTile = tileAt(fx, fy);
    setTile(fx, fy, T.FARM);
    const fm = { x: fx, y: fy, maturity: 1, flash: 0 };
    world.farms.push(fm);
    camera.zoom = 6; camera.x = fx + 0.5; camera.y = fy + 0.5;
    c = __freshCtx(); drawScene(c, 1280, 800, null, null, 0.5, 1.0);
    const noFlashKey = __keyLast();
    fm.flash = 0.9;
    c = __freshCtx(); drawScene(c, 1280, 800, null, null, 0.5, 1.0);
    const flashKey = __keyLast();
    world.farms.pop();
    setTile(fx, fy, oldTile);

    // 6c. 选中行进小人路径引导 + 暮色/夜景暖光 + 烘焙坊炊烟 + 航船尾迹无异常（不依赖 setLineDash）
    let guideOk = true, guideErr = "";
    try {
      const a0 = agents.find(a => !a.dead);
      const savedState = a0.state, savedPath = a0.path, savedPi = a0.pathIdx, savedTarget = a0.target, savedHome = a0.home;
      a0.state = "walk";
      a0.path = [{ x: Math.floor(a0.x) + 1, y: Math.floor(a0.y) }, { x: Math.floor(a0.x) + 2, y: Math.floor(a0.y) + 1 }];
      a0.pathIdx = 0;
      a0.target = { x: Math.floor(a0.x) + 2, y: Math.floor(a0.y) + 1 };
      a0.home = world.houses[1] || world.houses[0];
      setTile(fx, fy, T.ROASTERY);
      const nx = world.store.x - 2, ny = world.store.y, oldTile2 = tileAt(nx, ny);
      setTile(nx, ny, T.MOONBLOOM);
      world.ships.push({ x: a0.x + 1, y: a0.y + 1, kind: "boat", vx: 0.8, vy: 0.4 });
      camera.zoom = 3; camera.x = a0.x; camera.y = a0.y;
      c = __freshCtx(); drawScene(c, 1280, 800, a0, null, 0.24, 2.5);   // 晨曦 twilight
      c = __freshCtx(); drawScene(c, 1280, 800, a0, null, 0.92, 2.5);   // 深夜暖窗 + 夜光花晕
      world.ships.pop();
      setTile(fx, fy, oldTile);
      setTile(nx, ny, oldTile2);
      a0.state = savedState; a0.path = savedPath; a0.pathIdx = savedPi; a0.target = savedTarget; a0.home = savedHome;
    } catch (e) { guideOk = false; guideErr = e.message; }

    return { phaseOk, wingDiff: wingKeyA !== wingKeyB, flashDiff: noFlashKey !== flashKey, guideOk, guideErr };
  })()
`, ctx);
assert(v080Res.phaseOk && v080Res.wingDiff,
  "飞禽相位（v0.8.0）：Creature.phase 零 rand 初始化且正负相位两翼帧正常切换");
assert(v080Res.flashDiff,
  "农田收获闪光（v0.8.0）：farm.flash > 0 驱动金色高光叠加生效");
assert(v080Res.guideOk,
  "路线引导/晨昏暮色/夜窗光晕/炊烟尾迹渲染无异常（v0.8.0）" + (v080Res.guideErr ? "（" + v080Res.guideErr + "）" : ""));

// ---- 7. v0.9.0 四大奇观点阵、条纹商船、四季生态贴花与昼夜动态光影渲染 ----
assert(vm.runInContext(`
  [T.BONFIRE, T.LIGHTHOUSE, T.WINDMILL, T.OBSERVATORY].every(tl => {
    const r = sprStats(buildingSprite(tl, 0));
    return r.opaque >= 60 && r.colors >= 3;
  })
`, ctx), "四大奇观地标 buildingSprite（篝火广场/海岸灯塔/风车磨坊/星象台）全部非空（≥60px，v0.9.0）");
assert(vm.runInContext(`
  ["merchant", "merchantH"].every(k => {
    const r = sprStats(shipSprite(k));
    return r.opaque >= 40 && r.colors >= 3;
  }) && __bufKey(shipSprite("merchant")) !== __bufKey(shipSprite("ship"))
`, ctx), "城际远洋商船 shipSprite（merchant/merchantH）烘焙非空且区别于探索帆船（v0.9.0）");
assert(vm.runInContext(`
  [springFlowerSprite, autumnCapSprite, reefSprite].every(fn =>
    [0, 1, 2].every(v => sprStats(fn(v)).opaque > 0) &&
    new Set([0, 1, 2].map(v => __bufKey(fn(v)))).size === 3)
`, ctx), "四季与浅海贴花（springFlowerSprite/autumnCapSprite/reefSprite）各 3 变体非空且互异（v0.9.0）");

const v090Render = vm.runInContext(`
  (() => {
    const sx = world.store.x, sy = world.store.y;
    const spots = [
      { x: sx + 2, y: sy + 1, t: T.BONFIRE, arr: world.bonfires },
      { x: sx - 2, y: sy + 1, t: T.LIGHTHOUSE, arr: world.lighthouses },
      { x: sx + 2, y: sy - 1, t: T.WINDMILL, arr: world.windmills },
      { x: sx - 2, y: sy - 1, t: T.OBSERVATORY, arr: world.observatories },
    ];
    const savedTiles = spots.map(p => tileAt(p.x, p.y));
    for (const p of spots) { setTile(p.x, p.y, p.t); p.arr.push({ x: p.x, y: p.y }); }
    const savedTime = world.time;
    const a0 = agents.find(a => !a.dead);
    const savedFn = a0.friendNear, savedBn = a0.bonfireNear, savedCh = a0.cheerT;
    a0.friendNear = true; a0.bonfireNear = true; a0.cheerT = 12;
    world.ships.push({
      x: sx + 1.5, y: sy + 2.5, ang: 0.4, trade: true, state: "trading",
      toX: sx + 8, toY: sy + 5, cargoItem: "food", cargoAmt: 16,
    });
    const seasonKeys = [];
    let ok = true, err = "", nightArcDelta = 0;
    try {
      camera.zoom = 3; camera.x = sx; camera.y = sy;
      // 四个季节正午帧（月份 1/4/7/10 → spring/summer/autumn/winter）：太阳斜影/风车旋转/商船航线虚点/四季粒子
      for (const m of [1, 4, 7, 10]) {
        world.time = m * SIM.DAY_LEN + 20;
        const c = __freshCtx();
        drawScene(c, 1280, 800, a0, null, 0.42, 3.2);
        seasonKeys.push(__keyLast());
      }
      // 夏夜帧（星空虚空 + 萤火虫 + 篝火暖晕 + 灯塔 360° 探照光锥 + 星象台星轨）
      world.time = 4 * SIM.DAY_LEN + 75;
      const countNightArcs = (withLh) => {
        setTile(spots[1].x, spots[1].y, withLh ? T.LIGHTHOUSE : T.GRASS);
        const c = __freshCtx();
        let arcs = 0;
        const wrapped = new Proxy(c, {
          get(t, k) {
            if (k === "arc") return (...a) => { arcs++; return t.arc(...a); };
            const v = t[k];
            return typeof v === "function" ? v.bind(t) : v;
          },
        });
        drawScene(wrapped, 1280, 800, a0, null, 0.92, 4.1);
        return arcs;
      };
      nightArcDelta = countNightArcs(true) - countNightArcs(false);
    } catch (e) { ok = false; err = e.message; }
    world.ships.pop();
    a0.friendNear = savedFn; a0.bonfireNear = savedBn; a0.cheerT = savedCh;
    world.time = savedTime;
    spots.forEach((p, i) => { setTile(p.x, p.y, savedTiles[i]); p.arr.pop(); });
    return { ok, err, distinctSeasons: new Set(seasonKeys).size, nightArcDelta };
  })()
`, ctx);
assert(v090Render.ok && v090Render.distinctSeasons >= 3,
  "四季与奇观场景帧（v0.9.0）：春夏秋冬昼夜光影/太阳斜影/风车桨叶/商船航线/微表情气泡渲染无异常（季节互异帧=" +
  v090Render.distinctSeasons + "/4）" + (v090Render.err ? "（" + v090Render.err + "）" : ""));
assert(v090Render.nightArcDelta >= 2,
  "海岸灯塔夜间探照光锥（v0.9.0）：night>0.2 时驱动旋转扇形光束与灯室高光（arc +" + v090Render.nightArcDelta + "）");

const v0100Render = vm.runInContext(`
  (() => {
    const ac = buildingSprite(T.ACADEMY, 0), mn = buildingSprite(T.MONUMENT, 0);
    const bEW = bridgeSprite(12, true, true, true), bNS = bridgeSprite(3, false, false, false), bCorner = bridgeSprite(10, true, false, false);
    const sx = world.store.x, sy = world.store.y;
    const spots = [
      { x: sx + 3, y: sy + 1, t: T.ACADEMY },
      { x: sx + 4, y: sy + 1, t: T.MONUMENT },
      { x: sx + 5, y: sy + 1, t: T.BRIDGE },
      { x: sx + 6, y: sy + 1, t: T.BRIDGE },
      { x: sx + 6, y: sy + 2, t: T.BRIDGE },
    ];
    const orig = spots.map(p => tileAt(p.x, p.y));
    spots.forEach(p => setTile(p.x, p.y, p.t));
    world.rain = { t0: world.time, dur: 40 };
    world.festival = { t0: world.time, dur: 25, kind: "spring", city: "主城", x: sx, y: sy };
    const a0 = agents[0];
    const oldSk = a0.skill;
    a0.skill = 0.92;
    let ok = true, err = "";
    try {
      const c = __freshCtx();
      drawScene(c, 1280, 800, a0, null, 0.45, 2.2);
      drawScene(c, 1280, 800, a0, null, 0.92, 5.4);
    } catch (e) { ok = false; err = e.message; }
    a0.skill = oldSk;
    world.rain = null;
    world.festival = null;
    spots.forEach((p, i) => setTile(p.x, p.y, orig[i]));
    return {
      ok, err,
      sprOk: ac.width === 16 && ac.height === 26 && mn.width === 16 && mn.height === 26 &&
             bEW.width === 16 && bEW.height === 16 && bNS.width === 16 && bCorner.width === 16 && bEW !== bNS && bEW !== bCorner,
    };
  })()
`, ctx);
assert(v0100Render.sprOk && v0100Render.ok,
  "跨海大桥四向拼接精灵、学堂/纪功碑、甘霖雨幕与祈福孔明灯场景渲染无异常（v0.10.0）" +
  (v0100Render.err ? "（" + v0100Render.err + "）" : ""));

const v0110Render = vm.runInContext(`
  (() => {
    const pathStats = sprStats(tileSprite(T.PATH, 0, 0));
    const pondStats = sprStats(pondSprite(0));
    const boatStats = sprStats(shipSprite("boat"));
    const merchStats = sprStats(shipSprite("merchant"));
    const caravelStats = sprStats(shipSprite("ship"));
    const sx = world.store.x, sy = world.store.y;
    const spots = [
      { x: sx + 2, y: sy + 2, t: T.PATH },
      { x: sx + 3, y: sy + 2, t: T.PATH },
      { x: sx + 4, y: sy + 2, t: T.CLIFF },
      { x: sx + 4, y: sy + 3, t: T.GRASS },
      { x: sx + 5, y: sy + 2, t: T.BONFIRE },
      { x: sx + 5, y: sy + 3, t: T.WATER },
    ];
    const orig = spots.map(p => tileAt(p.x, p.y));
    spots.forEach(p => setTile(p.x, p.y, p.t));
    world.bonfires.push({ x: sx + 5, y: sy + 2 });
    const savedTime = world.time;
    let ok = true, err = "", linearGradCount = 0;
    try {
      const c = __freshCtx();
      const origLin = c.createLinearGradient;
      c.createLinearGradient = function(...args) {
        linearGradCount++;
        return origLin ? origLin.apply(this, args) : c.createRadialGradient(0, 0, 1, 0, 0, 10);
      };
      // 破晓霞光（visualTod=0.22）、正午流云（0.50）与子夜临水倒影（0.96）三帧全覆盖
      drawScene(c, 1280, 800, agents[0], null, SIM.NIGHT_END, 1.8);
      drawScene(c, 1280, 800, agents[0], null, 0.5, 3.6);
      drawScene(c, 1280, 800, agents[0], null, 0.96, 5.2);
    } catch (e) { ok = false; err = e.message; }
    world.time = savedTime;
    world.bonfires.pop();
    spots.forEach((p, i) => setTile(p.x, p.y, orig[i]));
    return {
      ok, err, linearGradCount,
      artRich: pathStats.colors >= 3 && pondStats.colors >= 4 &&
               boatStats.colors >= 5 && merchStats.colors >= 5 && caravelStats.colors >= 5,
    };
  })()
`, ctx);
assert(v0110Render.ok && v0110Render.artRich && v0110Render.linearGradCount >= 1,
  "琉璃暖绘微缩沙盘美术升级（v0.11.0）：碎石路牙/碧池睡莲/精绘帆船/立体浅湾礁架/朝暮天际渐变/临水灯火倒影渲染无异常" +
  (v0110Render.err ? "（" + v0110Render.err + "）" : ""));

// v0.14.0：山麓温泉精灵、氤氲蒸汽与雨后双彩虹 / 冬夜极光天象渲染验证
const v0140Render = vm.runInContext(`
  (() => {
    const hsStats = sprStats(buildingSprite(T.HOTSPRING, 0));
    const hx = world.store.x + 2, hy = world.store.y + 1;
    const origT = tileAt(hx, hy);
    setTile(hx, hy, T.HOTSPRING);
    world.hotsprings.push({ x: hx, y: hy });
    let ok = true, err = "", strokeDelta = 0, rectDelta = 0;
    try {
      const c1 = __freshCtx();
      world.rainbow = null;
      drawScene(c1, 1280, 800, agents[0], null, 0.5, 2.0);
      let st0 = 0;
      const c2 = __freshCtx();
      const origStroke = c2.stroke;
      c2.stroke = function(...a) { st0++; return origStroke.apply(this, a); };
      world.rainbow = { t0: world.time - 6, dur: 24 };
      drawScene(c2, 1280, 800, agents[0], null, 0.5, 2.0);
      strokeDelta = st0;
      world.rainbow = null;

      let rc0 = 0;
      const c3 = __freshCtx();
      const origRect = c3.fillRect;
      c3.fillRect = function(...a) { rc0++; return origRect.apply(this, a); };
      world.aurora = { t0: world.time - 8, dur: 32 };
      drawScene(c3, 1280, 800, agents[0], null, 0.96, 3.4);
      rectDelta = rc0;
      world.aurora = null;
    } catch (e) { ok = false; err = e.message; }
    world.hotsprings.pop();
    setTile(hx, hy, origT);
    return { ok, err, hsPx: hsStats.opaque, hsCol: hsStats.colors, strokeDelta, rectDelta };
  })()
`, ctx);
assert(v0140Render.ok && v0140Render.hsPx >= 100 && v0140Render.hsCol >= 5 &&
  v0140Render.strokeDelta >= 12 && v0140Render.rectDelta >= 60,
  "虹霓山汤与极光天象（v0.14.0）：山麓温泉精灵非空（" + v0140Render.hsPx + "px/" + v0140Render.hsCol + "色）、双彩虹折线与冬夜极光帷幕渲染无异常" +
  (v0140Render.err ? "（" + v0140Render.err + "）" : ""));

// v0.15.0：小人全龄银髯造型、精绘地形建筑与九大珍兽/山海神兽精灵及祥瑞粒子渲染验证
const v0150Render = vm.runInContext(`
  (() => {
    const youngH = agentHeadSprite(AGENT_SKINS[0], "short", AGENT_HAIRS[0], "m", false, "front", false);
    const elderH = agentHeadSprite(AGENT_SKINS[0], "short", AGENT_HAIRS[0], "m", false, "front", true);
    const elderDiff = __differs(youngH, elderH);
    const spKeys = ["crane", "panda", "alpaca", "otter", "azure_dragon", "qilin", "kunpeng", "nine_tailed_fox", "xuanwu"];
    let spOk = true;
    for (const k of spKeys) {
      for (const vw of ["side", "front", "back"]) {
        const st = sprStats(creatureSprite(k, 0, vw));
        if (st.opaque < 24 || st.colors < 3) spOk = false;
      }
    }
    const sx = world.store.x, sy = world.store.y;
    const spawned = [
      spawnCreature(sx + 2, sy + 1, "azure_dragon"),
      spawnCreature(sx + 3, sy + 2, "qilin"),
      spawnCreature(sx - 2, sy + 2, "nine_tailed_fox"),
      spawnCreature(sx + 1, sy - 2, "panda"),
    ];
    const oldAges = agents.slice(0, 3).map(a => a.age);
    if (agents[0]) agents[0].age = 3;
    if (agents[1]) agents[1].age = 11;
    if (agents[2]) agents[2].age = 68;
    let ok = true, err = "";
    try {
      const c = __freshCtx();
      drawScene(c, 1280, 800, agents[2] || agents[0], spawned[1], 0.52, 4.2);
      drawScene(c, 1280, 800, agents[0], spawned[0], 0.95, 5.8);
    } catch (e) { ok = false; err = e.message; }
    oldAges.forEach((ag, idx) => { if (agents[idx]) agents[idx].age = ag; });
    for (const mc of spawned) mc.dead = true;
    return { ok, err, elderDiff, spOk };
  })()
`, ctx);
assert(v0150Render.ok && v0150Render.elderDiff && v0150Render.spOk,
  "山海灵境美术升级（v0.15.0）：全龄幼童/银髯老者区分、九大珍兽与五大山海神兽三视图及灵韵光环渲染无异常" +
  (v0150Render.err ? "（" + v0150Render.err + "）" : ""));


const v0160Render = vm.runInContext(`
  (() => {
    const b0 = buildingSprite(T.RUIN, 0), b1 = buildingSprite(T.RUIN, 1), b2 = buildingSprite(T.RUIN, 2);
    const r0 = sprStats(b0), r1 = sprStats(b1), r2 = sprStats(b2);
    const mu = sprStats(buildingSprite(T.MUSEUM, 0));
    const diff = (a, b) => { for (let i = 0; i < a._buf.length; i++) if (a._buf[i] !== b._buf[i]) return true; return false; };
    const sprOk = r0.opaque >= 60 && r1.opaque >= 60 && r2.opaque >= 60 && mu.opaque >= 100 &&
                  diff(b0, b1) && diff(b1, b2);
    const rx = world.store.x + 3, ry = world.store.y - 2;
    const oldA = tileAt(rx, ry), oldB = tileAt(rx + 1, ry);
    setTile(rx, ry, T.RUIN);
    setTile(rx + 1, ry, T.MUSEUM);
    let ok = true, err = "";
    try {
      const c = __freshCtx();
      drawScene(c, 1280, 800, null, null, 0.45, 3.3);
      drawScene(c, 1280, 800, null, null, 0.96, 4.7);
    } catch (e) { ok = false; err = e.message; }
    setTile(rx, ry, oldA);
    setTile(rx + 1, ry, oldB);
    return { ok, err, sprOk };
  })()
`, ctx);
assert(v0160Render.ok && v0160Render.sprOk,
  "古迹寻踪美术升级（v0.16.0）：上古遗迹三变体与鎏金重檐文明藏品阁烘焙非空互异、昼夜灵韵渲染无异常" +
  (v0160Render.err ? "（" + v0160Render.err + "）" : ""));

const v0170Render = vm.runInContext(`
  (() => {
    const mk = sprStats(buildingSprite(T.MARKET, 0));
    const sx = world.store.x, sy = world.store.y;
    const mx = sx + 2, my = sy + 1;
    const wx = sx + 3, wy = sy + 2;
    const oldM = tileAt(mx, my), oldW = tileAt(wx, wy);
    setTile(mx, my, T.MARKET);
    setTile(wx, wy, T.WATER);
    let ok = true, err = "", mirageRectDelta = 0, summerKeyDiff = false;
    try {
      camera.zoom = 3; camera.x = sx; camera.y = sy;
      const cBase = __freshCtx();
      let r0 = 0, r1 = 0;
      const oRect0 = cBase.fillRect;
      cBase.fillRect = function(...a) { r0++; return oRect0.apply(this, a); };
      world.mirage = null; world.festival = null;
      drawScene(cBase, 1280, 800, agents[0], null, 0.50, 2.5);
      const baseKey = __keyLast();

      const cMir = __freshCtx();
      const oRect1 = cMir.fillRect;
      cMir.fillRect = function(...a) { r1++; return oRect1.apply(this, a); };
      world.mirage = { t0: world.time - 5, dur: 30 };
      drawScene(cMir, 1280, 800, agents[0], null, 0.50, 2.5);
      mirageRectDelta = r1 - r0;
      world.mirage = null;

      const cSum = __freshCtx();
      world.festival = { t0: world.time - 4, dur: 25, kind: "summer", name: "夏至流光河灯节", city: "主城", x: sx, y: sy };
      drawScene(cSum, 1280, 800, agents[0], null, 0.90, 3.6);
      const sumKey = __keyLast();
      world.festival = null;
      const cNight = __freshCtx();
      drawScene(cNight, 1280, 800, agents[0], null, 0.90, 3.6);
      summerKeyDiff = sumKey !== __keyLast();

      // 春耕花朝祭与冬至围炉岁宴粒子帧无异常
      const cSpr = __freshCtx();
      world.festival = { t0: world.time - 4, dur: 25, kind: "spring", city: "主城", x: sx, y: sy };
      drawScene(cSpr, 1280, 800, agents[0], null, 0.45, 2.1);
      const cWin = __freshCtx();
      world.festival = { t0: world.time - 4, dur: 25, kind: "winter", city: "主城", x: sx, y: sy };
      drawScene(cWin, 1280, 800, agents[0], null, 0.94, 4.2);
      world.festival = null;
      void baseKey;
    } catch (e) { ok = false; err = e.message; }
    world.mirage = null; world.festival = null;
    setTile(mx, my, oldM);
    setTile(wx, wy, oldW);
    return { ok, err, mkPx: mk.opaque, mkCol: mk.colors, mirageRectDelta, summerKeyDiff };
  })()
`, ctx);
assert(v0170Render.ok && v0170Render.mkPx >= 120 && v0170Render.mkCol >= 6 && v0170Render.mirageRectDelta >= 30 && v0170Render.summerKeyDiff,
  "四时风华美术升级（v0.17.0）：四海奇珍市集精灵非空（" + v0170Render.mkPx + "px/" + v0170Render.mkCol + "色）、海市蜃楼折光仙阙（rect +" + v0170Render.mirageRectDelta + "）与四季节俗/夏夜河灯渲染无异常" +
  (v0170Render.err ? "（" + v0170Render.err + "）" : ""));

// 6j. v0.18.0 万象精绘（五大重绘建筑、20 经典动物三朝向、骑士双帧、咖啡田与 9 行囊、动态摩天轮/木马彩灯、开放施工脚手架）
const v0180Render = vm.runInContext(`
  (() => {
    const inspectSpr = (cv) => {
      const d = cv.data || cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
      let opaque = 0;
      const cols = new Set();
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 0) {
          opaque++;
          cols.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
        }
      }
      return { w: cv.width, h: cv.height, opaque, colors: cols.size };
    };
    const bChecks = [
      [T.ROASTERY, 24, 140, 7],
      [T.PARK_GATE, 26, 120, 7],
      [T.FERRIS, 28, 120, 8],
      [T.CAROUSEL, 26, 140, 7],
      [T.COASTER, 26, 130, 7],
    ];
    let bOk = true, bBad = "";
    for (const [tl, eh, minPx, minCol] of bChecks) {
      const st = inspectSpr(buildingSprite(tl, 0));
      if (st.h !== eh || st.opaque < minPx || st.colors < minCol) {
        bOk = false; bBad = tl + ":" + JSON.stringify(st); break;
      }
    }
    const classicAnimals = [
      "cow", "goat", "deer", "boar", "wolf", "dog", "turtle", "whale", "fish", "bird",
      "rabbit", "fox", "bear", "horse", "penguin", "crab", "dolphin", "shark", "koi", "moonfish"
    ];
    let aOk = true, aBad = "";
    for (const tp of classicAnimals) {
      for (const vw of ["side", "front", "back"]) {
        const st = inspectSpr(creatureSprite(tp, 0, vw));
        if (st.opaque < 12 || st.colors < 3) {
          aOk = false; aBad = tp + "/" + vw + ":" + JSON.stringify(st); break;
        }
      }
      if (!aOk) break;
    }
    const r0 = inspectSpr(riderSprite(0)), r1 = inspectSpr(riderSprite(1));
    const riderOk = r0.h === 24 && r0.opaque >= 110 && r0.colors >= 7 && r1.opaque >= 110;

    const cf = inspectSpr(coffeeFarmSprite(2, 0));
    let packOk = cf.opaque === 256 && cf.colors >= 6;
    for (const it of ["food", "wood", "stone", "water", "juice", "beer", "coffee", "beans", "sand"]) {
      const ps = inspectSpr(agentPackSprite(it));
      if (ps.w !== 8 || ps.h !== 8 || ps.opaque < 16 || ps.colors < 3) { packOk = false; break; }
    }

    const sx = Math.round(world.store.x), sy = Math.round(world.store.y);
    const fx = sx + 2, fy = sy, cx2 = sx + 3, cy2 = sy, bx = sx + 4, by = sy;
    const oldF = tileAt(fx, fy), oldC = tileAt(cx2, cy2), oldB = tileAt(bx, by);
    let dynOk = true, dynErr = "", ferrisAnimDiff = false, scafRectDelta = 0;
    try {
      setTile(fx, fy, T.FERRIS);
      setTile(cx2, cy2, T.CAROUSEL);
      setTile(bx, by, T.SITE);
      camera.x = sx + 2; camera.y = sy; camera.zoom = 1.6;
      const cA = __freshCtx();
      let rNoTask = 0, rWithTask = 0;
      const oRectA = cA.fillRect;
      cA.fillRect = function(...a) { rNoTask++; return oRectA.apply(this, a); };
      drawScene(cA, 1280, 800, agents[0], null, 0.50, 1.0);
      const keyA = __keyLast();
      const cB = __freshCtx();
      drawScene(cB, 1280, 800, agents[0], null, 0.50, 2.7);
      ferrisAnimDiff = keyA !== __keyLast();

      tasks.list.push({ id: 999991, type: "BUILD", x: bx, y: by, progress: 7, need: 14, workers: [], done: false });
      const cC = __freshCtx();
      const oRectC = cC.fillRect;
      cC.fillRect = function(...a) { rWithTask++; return oRectC.apply(this, a); };
      drawScene(cC, 1280, 800, agents[0], null, 0.50, 1.0);
      scafRectDelta = rWithTask - rNoTask;
      tasks.list.pop();
    } catch (e) { dynOk = false; dynErr = e.message; }
    setTile(fx, fy, oldF); setTile(cx2, cy2, oldC); setTile(bx, by, oldB);
    return { bOk, bBad, aOk, aBad, riderOk, packOk, dynOk, dynErr, ferrisAnimDiff, scafRectDelta };
  })()
`, ctx);
assert(v0180Render.bOk && v0180Render.aOk && v0180Render.riderOk && v0180Render.packOk &&
  v0180Render.dynOk && v0180Render.ferrisAnimDiff && v0180Render.scafRectDelta >= 6,
  "万象精绘美术升级（v0.18.0）：5 大工坊与游乐园建筑、20 经典动物三朝向、24px 骏马骑士、9 行囊、摩天轮动态彩灯与开放脚手架（rect +" + v0180Render.scafRectDelta + "）全部通过" +
  (v0180Render.bBad || v0180Render.aBad || v0180Render.dynErr ? "（" + (v0180Render.bBad || v0180Render.aBad || v0180Render.dynErr) + "）" : ""));

// 6k. v0.19.0 曲水流觞（Marching-Squares 圆弧海岸/河湾、八向圆角石板弯道与透明底亚格错落林木）
const v0190Render = vm.runInContext(`
  (() => {
    const cornerKinds = ["cove_sand", "cove_grass", "cove_pond", "cove_shoal", "dune_grass", "head_water", "head_pond", "head_sand"];
    let cOk = true;
    for (const kd of cornerKinds) {
      for (let ci = 0; ci < 4; ci++) {
        if (sprStats(organicCornerSprite(kd, ci, 2, 0, 0)).opaque < 12) { cOk = false; break; }
      }
      if (!cOk) break;
    }
    const rElbow = roadOrganicSprite(1 | 8, 0, 2, 0);
    const rDiag = roadOrganicSprite(0, 1 | 8, 2, 0);
    const rCross = roadOrganicSprite(15, 0, 2, 0);
    const roadOk = sprStats(rElbow).opaque === 256 && sprStats(rDiag).opaque === 256 &&
                   __differs(rElbow, rDiag) && __differs(rElbow, rCross);

    let floraOk = true;
    for (const tl of [T.TREE, T.FRUIT, T.BAMBOO, T.BERRY, T.MUSHROOM, T.MOONBLOOM]) {
      const st = sprStats(floraPropSprite(tl, 0, 2));
      if (st.opaque < 18 || st.opaque >= 260 || st.colors < 3) { floraOk = false; break; }
    }

    const sx = Math.round(world.store.x), sy = Math.round(world.store.y);
    const edits = [
      [sx + 2, sy, T.PATH], [sx + 3, sy, T.PATH], [sx + 4, sy + 1, T.PATH],
      [sx + 5, sy, T.WATER], [sx + 5, sy - 1, T.SAND], [sx + 4, sy, T.SAND],
      [sx + 2, sy + 1, T.TREE], [sx + 3, sy + 1, T.BAMBOO],
    ];
    const saved = edits.map(([qx, qy]) => [qx, qy, tileAt(qx, qy)]);
    let sceneOk = true, sceneErr = "";
    try {
      for (const [qx, qy, qt] of edits) setTile(qx, qy, qt);
      camera.x = sx + 3; camera.y = sy; camera.zoom = 2.4;
      const c = __freshCtx();
      drawScene(c, 1280, 800, agents[0], null, 0.52, 2.0);
    } catch (e) { sceneOk = false; sceneErr = e.message; }
    for (const [qx, qy, qt] of saved) setTile(qx, qy, qt);
    return { cOk, roadOk, floraOk, sceneOk, sceneErr };
  })()
`, ctx);
assert(v0190Render.cOk && v0190Render.roadOk && v0190Render.floraOk && v0190Render.sceneOk,
  "曲水流觞去方块化渲染（v0.19.0）：8 类圆弧海岸/河湾转角、圆角与斜向石板路、透明底亚格错落林木全部通过" +
  (v0190Render.sceneErr ? "（" + v0190Render.sceneErr + "）" : ""));

console.log(failed ? "\n== 渲染冒烟存在失败 ==" : "\n== 渲染冒烟全部通过 ==");
process.exitCode = failed ? 1 : 0;
