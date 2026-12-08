"use strict";
// 连续无网格群岛多年自治演化冒烟测试（验证方案 C 全部核心子系统：连续地形/多边形田牧/渴望路径/自由跨海拱桥/奇观/神兽）
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const logicSrc = fs.readFileSync(path.join(__dirname, "..", ".tmp_logic.js"), "utf8");
const ctx = vm.createContext({
  Math, Date, Map, Set, Array, Object, Number, String, Boolean, RegExp, JSON, Error,
  Float32Array, Uint8Array, Uint32Array, Int32Array, Buffer, console,
});
vm.runInContext(logicSrc + "\nthis.__exp = { world, agents, creatures, simInit, simUpdate, rawElevationAt, terrainKindAt, revealStrengthAt, roadTierOf, CREATURE_META };", ctx);
const { world, agents, creatures, simInit, simUpdate, rawElevationAt, terrainKindAt, revealStrengthAt, roadTierOf, CREATURE_META } = ctx.__exp;

simInit(20261208);

// 1. 校验连续地形标量场与非整数自由坐标
assert(world.rivers.length >= 1, "主岛未生成连续 Catmull-Rom 样条河流");
assert(world.buildings.some(b => Math.abs(b.x - Math.round(b.x)) > 0.02 && Math.abs(b.y - Math.round(b.y)) > 0.02),
  "建筑坐标应为无网格自由浮点坐标");
assert(world.farms.length >= 2 && world.farms[0].poly.length >= 7, "初始不规则多边形农田未生成");

// 2. 连续推进 9600 步（2400 秒 ≈ 3.3 年文明自治演化）
for (let step = 0; step < 9600; step++) {
  simUpdate(0.25);
}

const livePop = agents.filter(a => !a.dead).length;
const tier2Roads = world.roadEdges.filter(e => roadTierOf(e.traffic) >= 2).length;
const tier3Roads = world.roadEdges.filter(e => roadTierOf(e.traffic) >= 3).length;
const mythicCount = creatures.filter(c => !c.dead && CREATURE_META[c.type] && CREATURE_META[c.type].mythic).length;
const specialBldgs = world.buildings.filter(b => b.type !== "house" && b.type !== "granary").map(b => b.type);

assert(livePop >= 13, `人口未正常繁衍成长: livePop=${livePop}`);
assert(world.era >= 1, `文明时代未跃迁: era=${world.era}`);
assert(world.farms.length >= 3, `不规则多边形农田数量不足: farms=${world.farms.length}`);
assert(world.pastures.length >= 1, `多边形木围栏牧场未建立: pastures=${world.pastures.length}`);
assert(world.roadEdges.length >= 8 && tier2Roads >= 3, `渴望路径未能由足迹演化成型: edges=${world.roadEdges.length}, tier2+=${tier2Roads}`);
assert(specialBldgs.length >= 4, `自由地标工坊未正常营造: ${specialBldgs.join(",")}`);
assert(mythicCount >= 1, `山海神兽未能感召降临: mythic=${mythicCount}`);

// 校验建筑两两无非法穿模重叠
for (let i = 0; i < world.buildings.length; i++) {
  for (let j = i + 1; j < world.buildings.length; j++) {
    const a = world.buildings[i], b = world.buildings[j];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    assert(d >= 0.45, `建筑 ${a.type} 与 ${b.type} 间距过近 (${d.toFixed(2)}m)`);
  }
}

console.log(
  `PASS smoke.js — pop=${livePop}, era=${world.era}, settles=${world.settlements.length}, ` +
  `bldg=${world.buildings.length} (${[...new Set(specialBldgs)].join("/")}), ` +
  `polyFarms=${world.farms.length}, polyPastures=${world.pastures.length}, ` +
  `roads=${world.roadEdges.length}(T2+:${tier2Roads},T3:${tier3Roads}), bridges=${world.bridges.length}, mythic=${mythicCount}`
);
