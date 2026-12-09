"use strict";
// 连续地形分块缓存、多边形农田裁剪、渴望路径、跨海拱桥、33 种生灵与全天象无头渲染测试（v1.0.0）
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

function makeMockCanvas(w, h) {
  const cv = {
    width: w || 16,
    height: h || 16,
    _draws: 0,
    getContext() {
      return {
        canvas: cv,
        fillStyle: "#000",
        strokeStyle: "#000",
        lineWidth: 1,
        lineCap: "butt",
        lineJoin: "miter",
        font: "12px sans-serif",
        textAlign: "left",
        imageSmoothingEnabled: true,
        save() {},
        restore() {},
        translate() {},
        rotate() {},
        scale() {},
        setTransform() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        quadraticCurveTo() {},
        arc() {},
        ellipse() {},
        clip() {},
        setLineDash() {},
        fill() { cv._draws++; },
        stroke() { cv._draws++; },
        fillRect() { cv._draws++; },
        strokeRect() { cv._draws++; },
        clearRect() {},
        fillText() { cv._draws++; },
        drawImage() { cv._draws++; },
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; },
        createImageData(iw, ih) { return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }; },
        getImageData(x, y, iw, ih) { return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }; },
        putImageData() { cv._draws++; },
      };
    },
  };
  return cv;
}

const root = path.join(__dirname, "..");
const logicSrc = fs.readFileSync(path.join(root, ".tmp_logic.js"), "utf8");
const spritesSrc = fs.readFileSync(path.join(root, "src", "sprites.js"), "utf8");
const renderSrc = fs.readFileSync(path.join(root, "src", "render.js"), "utf8");

const ctx = vm.createContext({
  Math, Date, Map, Set, Array, Object, Number, String, Boolean, RegExp, JSON, Error,
  Float32Array, Uint8Array, Uint8ClampedArray, Uint32Array, Int32Array, Buffer, console,
  document: { createElement: () => makeMockCanvas(16, 16) },
});

vm.runInContext(logicSrc + "\n" + spritesSrc + "\n" + renderSrc +
  "\nthis.__exp = { world, agents, creatures, simInit, simUpdate, renderWorld, renderMinimap, camera, " +
  "creatureSprite, CREATURE_META, BUILDING_DEFS, T, houseSprite, roofSnowSprite, buildingSprite, shipSprite, " +
  "floraPropSprite, rockPropSprite, riderSprite, agentBodySprite, agentPantsSprite, agentHeadSprite };", ctx);
const E = ctx.__exp;

E.simInit(20261208);
for (let i = 0; i < 4000; i++) E.simUpdate(0.25);

// 1. 校验全部 33 种生灵 × 三视图 × 6 帧生物力学动画烘焙零异常（594 张）
let sprCount = 0;
for (const tp of Object.keys(E.CREATURE_META)) {
  for (const vw of ["side", "front", "back"]) {
    for (let fr = 0; fr < 6; fr++) {
      const sp = E.creatureSprite(tp, fr, vw);
      assert(sp && sp.width > 0 && sp.height > 0, `生灵精灵烘焙失败: ${tp} ${vw} f=${fr}`);
      sprCount++;
    }
  }
}

// 2. 校验人物四相步态、7 类新姿态、神情与 20×26 四相骑手精灵
const poses = [
  "stand", "walk0", "walk1", "walk2", "walk3", "run0", "run1", "run2", "run3",
  "cheer1", "cheer2", "chat1", "chat2", "read1", "read2", "bathe1", "bathe2",
  "pet1", "pet2", "survey1", "survey2", "forage1", "forage2",
  "hammer1", "hammer2", "axe1", "axe2", "hoe1", "hoe2", "shovel1", "shovel2",
  "fish1", "fish2", "eat1", "eat2", "drink1", "drink2", "brew1", "brew2", "sleep", "stumble"
];
for (const sex of ["f", "m"]) {
  for (const vw of ["side", "front"]) {
    for (const p of poses) {
      const bs = E.agentBodySprite("#d96444", p, sex, vw);
      assert(bs && bs.width === 16 && bs.height === 16, `人物躯干精灵异常: ${p} ${sex} ${vw}`);
    }
  }
}
for (const lp of ["stand", "walk0", "walk1", "walk2", "walk3", "run0", "run1", "run2", "run3", "dance1", "dance2", "kneel", "fish"]) {
  const ps = E.agentPantsSprite("#394b6e", lp, "m", "#f6e0c2", "side");
  assert(ps && ps.width === 16 && ps.height === 16, `人物腿部精灵异常: ${lp}`);
}
for (const ex of ["", "blink", "happy", "towel"]) {
  const hs = E.agentHeadSprite("#f6e0c2", "bun", "#261d16", "f", false, "front", false, ex);
  assert(hs && hs.width === 16 && hs.height === 16, `人物头部表情精灵异常: ${ex}`);
}
for (let rf = 0; rf < 4; rf++) {
  const rs = E.riderSprite(rf);
  assert(rs && rs.width === 20 && rs.height === 26, `四相骑手精灵尺寸异常: f=${rf}`);
}

// 3. 校验 24×28 四季随风摇曳多树种与 24×24 山岩矿洞精灵
for (const sn of ["spring", "summer", "autumn", "winter"]) {
  for (let v = 0; v < 4; v++) {
    for (let sw = 0; sw < 3; sw++) {
      const fl = E.floraPropSprite(E.T.TREE, v, 3, sw, sn);
      assert(fl && fl.width === 24 && fl.height === 28, `四季乔木精灵异常: ${sn} v=${v} sw=${sw}`);
    }
  }
}
for (const ft of [E.T.FRUIT, E.T.BAMBOO, E.T.BERRY, E.T.MUSHROOM, E.T.MOONBLOOM]) {
  const fl = E.floraPropSprite(ft, 1, 2, 1, "spring");
  assert(fl && fl.width === 24 && fl.height === 28, `自然植被精灵异常: tile=${ft}`);
}
for (let v = 0; v < 4; v++) {
  const rk = E.rockPropSprite(false, v);
  const cv = E.rockPropSprite(true, v);
  assert(rk.width === 24 && rk.height === 24 && cv.width === 24 && cv.height === 24, "24×24 岩石/矿洞精灵异常");
}

// 4. 校验 24×38 三变体飞檐民居、24×6 屋顶积雪、全部地标建筑与双帧大帆船
for (let v = 0; v < 3; v++) {
  const hSpr = E.houseSprite(2, v === 1, v === 2, true, v);
  assert(hSpr && hSpr.width === 24 && hSpr.height === 38, `24×38 民居精灵异常: v=${v}`);
}
assert(E.roofSnowSprite(0).width === 24 && E.roofSnowSprite(0).height === 6, "24×6 飞檐覆雪尺寸异常");
for (const bk of Object.keys(E.BUILDING_DEFS)) {
  const def = E.BUILDING_DEFS[bk];
  if (bk !== "house" && bk !== "granary" && bk !== "dock") {
    const bSpr = E.buildingSprite(def.spr, 0);
    assert(bSpr && bSpr.width === 16 && bSpr.height >= 24, `地标精灵异常: ${bk}`);
  }
}
for (const sk of ["ship", "merchant", "boat", "rescue"]) {
  for (let fr = 0; fr < 2; fr++) {
    const sh = E.shipSprite(sk, fr);
    assert(sh && sh.width >= 18 && sh.height >= 12, `船只双帧精灵异常: ${sk} f=${fr}`);
  }
}

// 5. 注入全类型动态地标与丰富生活状态，校验白昼、黄昏、星夜 + 全天象渲染零报错
const st0 = E.world.settlements[0] || { x: 0, y: 0, id: 1 };
const extraBldgs = ["ferris", "carousel", "coaster", "observatory", "theater", "windmill", "bonfire", "hotspring", "market", "dock"];
for (let i = 0; i < extraBldgs.length; i++) {
  E.world.buildings.push({ id: 9000 + i, type: extraBldgs[i], x: st0.x + (i - 4) * 1.5, y: st0.y + 1.2, r: 0.9, floors: 2, variant: i % 3, angle: 0.5 });
}
const actKinds = ["bathe", "read", "chat", "pet", "survey", "cheer"];
for (let i = 0; i < Math.min(actKinds.length, E.agents.length); i++) {
  E.agents[i].state = "play";
  E.agents[i].actKind = actKinds[i];
}

const mainCv = makeMockCanvas(1360, 860);
const mainG = mainCv.getContext("2d");
const miniCv = makeMockCanvas(234, 156);

E.world.timeOfDay = 0.45;
E.world.rainbow = { t0: E.world.time, dur: 20 };
E.renderWorld(mainG, 1360, 860, { forceSync: true, selected: E.agents[0] });

E.world.timeOfDay = 0.74;
E.world.rain = { t0: E.world.time, dur: 20 };
E.renderWorld(mainG, 1360, 860, { forceSync: false });

E.world.timeOfDay = 0.05;
E.world.aurora = { t0: E.world.time, dur: 20 };
E.world.meteor = { t0: E.world.time, dur: 3 };
E.world.mirage = { t0: E.world.time, dur: 20 };
E.world.storm = { x: st0.x + 8, y: st0.y - 6, vx: -0.6, vy: 0.4, r: 13.5, t0: E.world.time, dur: 30 };
E.world.festival = { t0: E.world.time, dur: 20, kind: "summer", name: "河灯节", x: 0, y: 0 };
if (E.agents[0]) E.agents[0].loveVfxT = 4.0;
E.world.tasks.push({ id: 9801, type: "PLANT", x: st0.x + 2.5, y: st0.y - 1.5, progress: 2, need: 4, done: false });
E.world.ships.push(
  { id: 9901, kind: "boat", boat: true, state: "fishing", x: st0.x + 12, y: st0.y + 8, ang: 0.4 },
  { id: 9902, kind: "ship", state: "stranded", x: st0.x + 15, y: st0.y + 10, ang: 1.1 },
  { id: 9903, kind: "rescue", rescue: true, state: "outbound", x: st0.x + 10, y: st0.y + 9, toX: st0.x + 15, toY: st0.y + 10, ang: 0.2 }
);
E.renderWorld(mainG, 1360, 860, { forceSync: false, selected: E.world.ships[E.world.ships.length - 1] });

E.renderMinimap(miniCv, 1360, 860);

assert(mainCv._draws > 300, "主画布绘制指令数量异常偏低");
assert(miniCv._draws > 100, "小地图绘制指令数量异常偏低");
console.log(`PASS render.js — creaturesChecked=${sprCount}, mainDraws=${mainCv._draws}, miniDraws=${miniCv._draws}`);
