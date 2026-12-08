"use strict";
// 构建脚本（小世界 v1.0.0 · 无格生境）：拼接连续空间逻辑层与渲染层为零依赖单文件 index.html
const fs = require("fs");
const path = require("path");

const root = __dirname;
const outRoot = path.join(root, "..");
const read = f => fs.readFileSync(path.join(root, "src", f), "utf8");

const logicFiles = [
  "events.js",
  "config.js",
  "noise.js",
  "spatial.js",
  "world.js",
  "polygons.js",
  "roads.js",
  "nav.js",
  "entities.js",
  "sim.js",
  "save.js",
];

const renderFiles = [
  "audio.js",
  "sprites.js",
  "render.js",
];

const logic = logicFiles.map(read).join("\n\n");
const render = renderFiles.map(read).join("\n\n");
const main = read("main.js");

const cfgSrc = read("config.js");
const buildIdMatch = cfgSrc.match(/const\s+BUILD_ID\s*=\s*"([^"]+)"/);
const buildId = buildIdMatch ? buildIdMatch[1] : ("v" + require("./package.json").version);

const tpl = fs.readFileSync(path.join(root, "template.html"), "utf8");
const out = tpl
  .replace(/__BUILD_ID__/g, buildId)
  .replace("/*__LOGIC__*/", logic)
  .replace("/*__RENDER__*/", render)
  .replace("/*__MAIN__*/", main);

fs.writeFileSync(path.join(outRoot, "index.html"), out);
fs.writeFileSync(path.join(root, ".tmp_logic.js"), logic);
console.log("built world-v1/index.html [" + buildId + "] (" + (out.length / 1024).toFixed(1) + " KB)");
