"use strict";
// 连续世界序列化与 PNG tEXt 元数据往返一致性测试（v1.0.0）
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const logicSrc = fs.readFileSync(path.join(__dirname, "..", ".tmp_logic.js"), "utf8");
const ctx = vm.createContext({
  Math, Date, Map, Set, Array, Object, Number, String, Boolean, RegExp, JSON, Error,
  Float32Array, Uint8Array, Uint32Array, Int32Array, Buffer, console,
});
vm.runInContext(logicSrc + "\nthis.__exp = { world, agents, creatures, simInit, simUpdate, saveSerialize, saveDeserialize, embedSaveIntoPngBytes, extractSaveFromPngBytes, roadSpeedMulAt, isRevealed };", ctx);
const E = ctx.__exp;

E.simInit(778899);
for (let i = 0; i < 2400; i++) E.simUpdate(0.25);

const json1 = E.saveSerialize();
assert(json1.length > 5000, "序列化 JSON 过短");

// 构造合法最小 PNG（签名 + IHDR + IEND）验证 tEXt 嵌入与提取
const minPng = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10,
  0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137,
  0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);
const savedPng = E.embedSaveIntoPngBytes(minPng, json1);
assert(savedPng.length > minPng.length + 1000, "PNG 未成功写入 tEXt 块");
const extractedJson = E.extractSaveFromPngBytes(savedPng);
assert.strictEqual(extractedJson, json1, "从 PNG tEXt 提取的 JSON 与原始存档不一致");

const snapPop = E.agents.length;
const snapFarms = E.world.farms.length;
const snapRoads = E.world.roadEdges.length;
const snapTime = E.world.time;
const a0Pos = { x: E.agents[0].x, y: E.agents[0].y };

// 污染当前世界后再执行读档恢复
E.simInit(12345);
assert.notStrictEqual(E.world.time, snapTime);

E.saveDeserialize(extractedJson);
assert.strictEqual(E.world.time, snapTime, "读档后世界时间不一致");
assert.strictEqual(E.agents.length, snapPop, "读档后居民数量不一致");
assert.strictEqual(E.world.farms.length, snapFarms, "读档后多边形农田数量不一致");
assert.strictEqual(E.world.roadEdges.length, snapRoads, "读档后渴望路径边数不一致");
assert(Math.hypot(E.agents[0].x - a0Pos.x, E.agents[0].y - a0Pos.y) < 1e-9, "读档后居民浮点坐标不一致");
assert(E.isRevealed(0, 0), "读档后极坐标迷雾透镜索引未重建");

// 读档后继续推进 400 步确保空间哈希与双向道路节点无悬空引用
for (let i = 0; i < 400; i++) E.simUpdate(0.25);
assert(E.world.time > snapTime + 90, "读档后模拟未能平滑续演");

console.log(`PASS save.js — json=${(json1.length / 1024).toFixed(1)}KB, png=${(savedPng.length / 1024).toFixed(1)}KB, postSimPop=${E.agents.filter(a => !a.dead).length}`);
