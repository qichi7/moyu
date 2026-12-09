"use strict";
// v0 程序化立体声混响、五大器乐合成、空间声像定位、网格环境音景与高倍速防噪测试（v0.19.2）
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

function makeParam(initVal, stats) {
  return {
    value: initVal || 0,
    setValueAtTime(v, t) {
      assert(Number.isFinite(v) && Number.isFinite(t), `非法 setValueAtTime(${v}, ${t})`);
      this.value = v;
    },
    linearRampToValueAtTime(v, t) {
      assert(Number.isFinite(v) && Number.isFinite(t), `非法 linearRamp(${v}, ${t})`);
      this.value = v;
    },
    exponentialRampToValueAtTime(v, t) {
      assert(Number.isFinite(v) && v > 0 && Number.isFinite(t), `非法 exponentialRamp(${v}, ${t}) — 值必须严格 > 0`);
      this.value = v;
    },
    setTargetAtTime(v, t, tc) {
      assert(Number.isFinite(v) && Number.isFinite(t) && tc > 0, `非法 setTargetAtTime(${v}, ${t}, ${tc})`);
      this.value = v;
      stats.targets++;
    },
  };
}

const audioStats = {
  oscs: 0,
  bufSrcs: 0,
  convolvers: 0,
  panners: 0,
  panValues: [],
  filters: 0,
  targets: 0,
};

class MockAudioContext {
  constructor() {
    this.sampleRate = 22050;
    this.currentTime = 1.0;
    this.state = "running";
    this.destination = { connect() {} };
  }
  resume() { this.state = "running"; }
  createGain() {
    return { gain: makeParam(1, audioStats), connect() {} };
  }
  createDynamicsCompressor() {
    return {
      threshold: makeParam(-15, audioStats),
      knee: makeParam(18, audioStats),
      ratio: makeParam(4, audioStats),
      attack: makeParam(0.004, audioStats),
      release: makeParam(0.2, audioStats),
      connect() {},
    };
  }
  createConvolver() {
    audioStats.convolvers++;
    return { buffer: null, connect() {} };
  }
  createStereoPanner() {
    audioStats.panners++;
    const p = makeParam(0, audioStats);
    const origSet = p.setValueAtTime.bind(p);
    p.setValueAtTime = (v, t) => { origSet(v, t); audioStats.panValues.push(v); };
    return { pan: p, connect() {} };
  }
  createBiquadFilter() {
    audioStats.filters++;
    return {
      type: "lowpass",
      frequency: makeParam(440, audioStats),
      Q: makeParam(1, audioStats),
      connect() {},
    };
  }
  createOscillator() {
    audioStats.oscs++;
    return {
      type: "sine",
      frequency: makeParam(440, audioStats),
      connect() {},
      start() {},
      stop() {},
    };
  }
  createBuffer(channels, length, sampleRate) {
    const chs = [];
    for (let c = 0; c < channels; c++) chs.push(new Float32Array(length));
    return {
      numberOfChannels: channels,
      length,
      sampleRate,
      getChannelData(c) { return chs[c]; },
    };
  }
  createBufferSource() {
    audioStats.bufSrcs++;
    return {
      buffer: null,
      loop: false,
      connect() {},
      start() {},
      stop() {},
    };
  }
}

const root = path.join(__dirname, "..");
const logicSrc = fs.readFileSync(path.join(root, ".tmp_logic.js"), "utf8");
const audioSrc = fs.readFileSync(path.join(root, "src", "audio.js"), "utf8");

let mockCtx = null;
const docListeners = {};
const mockDoc = {
  hidden: false,
  addEventListener(ev, fn) { docListeners[ev] = fn; },
};

const vmCtx = vm.createContext({
  Math, Date, Map, Set, Array, Object, Number, String, Boolean, RegExp, JSON, Error,
  Float32Array, Uint8Array, Uint8ClampedArray, Uint32Array, Int32Array, Buffer, console,
  camera: { x: 0, y: 0, zoom: 1.6 },
  document: mockDoc,
  window: {
    AudioContext: function () { mockCtx = new MockAudioContext(); return mockCtx; },
  },
});

vm.runInContext(logicSrc + "\n" + audioSrc +
  "\nthis.__exp = { world, agents, creatures, simInit, simUpdate, emit, sfx, camera, T, setTile };", vmCtx);
const E = vmCtx.__exp;

E.simInit(42);
E.sfx.init();
assert(mockCtx, "AudioContext 未初始化");
assert.strictEqual(audioStats.convolvers, 1, "未构建程序化立体声卷积混响脉冲");
assert(audioStats.bufSrcs >= 3, "未启动海浪/清风/细雨三层连续环境音轨");

// 1. 验证左右空间立体声声像定位（左侧事件负向 pan，右侧事件正向 pan）
mockCtx.currentTime += 10;
E.camera.x = 0; E.camera.y = 0; E.camera.zoom = 1.6;
audioStats.panValues.length = 0;
E.emit("build-done", { x: -8, y: 0, wonder: false });
assert(audioStats.panValues.some(v => v < -0.2), "左侧竣工事件未生成左声道负向声像");
mockCtx.currentTime += 5;
audioStats.panValues.length = 0;
E.emit("build-done", { x: 9, y: 0, wonder: true });
assert(audioStats.panValues.some(v => v > 0.2), "右侧奇观竣工事件未生成右声道正向声像");

// 2. v0 全事件覆盖校验（全部 23 类逻辑事件 + 晨昏与 3 类 UI 交互音均零异常发声）
const allEvents = [
  ["click", null, true],
  ["select", { x: 2, y: 1 }, true],
  ["modal", null, true],
  ["dawn", null, true],
  ["dusk", null, true],
  ["build-done", { x: -4, y: 2, wonder: true }],
  ["bridge-done", { x: 5, y: -3 }],
  ["farm-done", { x: -3, y: 2 }],
  ["pond-done", { x: 2, y: 3 }],
  ["birth", { x: 1, y: 1 }],
  ["tame", { x: -2, y: 1, type: "horse" }],
  ["ship-launch", { x: 10, y: 4 }],
  ["trade-arrive", { x: -10, y: 3 }],
  ["discovery", { x: 25, y: -15 }],
  ["expand", { x: -22, y: 18 }],
  ["settlement-up", { x: 0, y: 0, level: 2 }],
  ["era-up", { x: 0, y: 0, era: 3 }],
  ["relic-found", { ruinX: 18, ruinY: -12 }],
  ["mythic", { x: 3, y: -2, type: "azure_dragon" }],
  ["feast", { x: 0, y: 0 }],
  ["festival", { x: 0, y: 0 }],
  ["famine", null],
  ["season-change", null],
  ["rain-start", null],
  ["rainbow-start", null],
  ["aurora-start", null],
  ["mirage-start", null],
  ["meteor-start", null],
];

for (const [ev, payload, isDirect] of allEvents) {
  mockCtx.currentTime += 30;
  const before = audioStats.oscs + audioStats.bufSrcs;
  if (isDirect) E.sfx.play(ev, payload);
  else E.emit(ev, payload);
  const after = audioStats.oscs + audioStats.bufSrcs;
  assert(after > before, `音效事件未触发任何发声节点: ${ev}`);
}

// 3. 验证网格动态环境音景帧循环（海陆采样、台风/甘霖增幅、星夜虫鸣池塘水滴、近景劳作地标拟音与五声小品）
E.world.bonfires = [{ x: 1, y: 1 }];
E.world.parks = [{ x: -1, y: 1 }];
E.world.academies = [{ x: 2, y: -1 }];
E.world.hotsprings = [{ x: -2, y: -1 }];
if (E.world.ponds) E.world.ponds.add("0,0");
if (E.agents[0]) {
  E.agents[0].x = 0.5; E.agents[0].y = 0.5;
  E.agents[0].state = "work";
  E.agents[0].task = { type: "DIG", res: "wood" };
}
const beforeAmb = audioStats.oscs + audioStats.bufSrcs;
for (let step = 0; step < 260; step++) {
  mockCtx.currentTime += 0.2;
  if (step === 60) E.world.storm = { x: 2, y: 2, r: 12 };
  if (step === 100) { E.world.storm = null; E.world.rain = { t0: E.world.time, dur: 30 }; }
  if (step === 150) { E.world.rain = null; E.world.timeOfDay = 0.92; }
  E.sfx.tick(0.2);
}
assert(audioStats.oscs + audioStats.bufSrcs > beforeAmb + 15, "连续网格环境音景与五声小品未正常推进生成");

// 4. 验证高倍速（100×）智能防噪静默保护与静音切换
E.sfx.setSimSpeed(100);
mockCtx.currentTime += 40;
const beforeFast = audioStats.oscs;
E.emit("farm-done", { x: 0, y: 0 });
E.sfx.play("dawn");
assert.strictEqual(audioStats.oscs, beforeFast, "100× 高倍速下未自动静默高频琐碎音效");
E.emit("era-up", { x: 0, y: 0, era: 4 });
assert(audioStats.oscs > beforeFast, "100× 高倍速下重大时代演进里程碑音效不应被屏蔽");

E.sfx.setSimSpeed(1);
assert.strictEqual(E.sfx.toggle(), true, "静音切换返回值异常");
mockCtx.currentTime += 40;
const beforeMute = audioStats.oscs;
E.sfx.play("click");
assert.strictEqual(audioStats.oscs, beforeMute, "静音状态下不应发出任何声音");
assert.strictEqual(E.sfx.toggle(), false, "取消静音返回值异常");

// 5. 验证后台标签页自动柔化静音保护
mockDoc.hidden = true;
if (docListeners.visibilitychange) docListeners.visibilitychange();
mockCtx.currentTime += 40;
const beforeHidden = audioStats.oscs;
E.emit("era-up", { x: 0, y: 0, era: 4 });
assert.strictEqual(audioStats.oscs, beforeHidden, "后台隐藏标签页下不应触发新的音效节点");
mockDoc.hidden = false;
if (docListeners.visibilitychange) docListeners.visibilitychange();

console.log(`PASS v0 audio.js — oscs=${audioStats.oscs}, bufSrcs=${audioStats.bufSrcs}, panners=${audioStats.panners}, filters=${audioStats.filters}`);
