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
  "\nthis.__exp = { world, agents, creatures, simInit, simUpdate, renderWorld, renderMinimap, camera, creatureSprite, CREATURE_META };", ctx);
const E = ctx.__exp;

E.simInit(20261208);
for (let i = 0; i < 4000; i++) E.simUpdate(0.25);

// 校验全部 33 种生灵三视图烘焙零异常
let sprCount = 0;
for (const tp of Object.keys(E.CREATURE_META)) {
  for (const vw of ["side", "front", "back"]) {
    const sp = E.creatureSprite(tp, 0, vw);
    assert(sp && sp.width > 0 && sp.height > 0, `生灵精灵烘焙失败: ${tp} ${vw}`);
    sprCount++;
  }
}

// 校验白昼、黄昏、星夜 + 甘霖/彩虹/极光/节俗/流星全图层渲染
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
E.world.festival = { t0: E.world.time, dur: 20, kind: "summer", name: "河灯节", x: 0, y: 0 };
E.renderWorld(mainG, 1360, 860, { forceSync: false });

E.renderMinimap(miniCv, 1360, 860);

assert(mainCv._draws > 300, "主画布绘制指令数量异常偏低");
assert(miniCv._draws > 100, "小地图绘制指令数量异常偏低");
console.log(`PASS render.js — creaturesChecked=${sprCount}, mainDraws=${mainCv._draws}, miniDraws=${miniCv._draws}`);
