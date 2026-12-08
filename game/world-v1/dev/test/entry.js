"use strict";
// 单文件产物完整性、标题版本号同步与零外部依赖契约测试（v1.0.0）
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const root = path.join(__dirname, "..", "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const logic = fs.readFileSync(path.join(root, "dev", ".tmp_logic.js"), "utf8");
const pkg = require(path.join(root, "dev", "package.json"));

// 1. 校验无残留占位符与 <title> 版本号严格一致
assert(!html.includes("__BUILD_ID__"), "index.html 存在未替换的 __BUILD_ID__");
assert(!html.includes("/*__LOGIC__*/"), "index.html 存在未替换的 /*__LOGIC__*/");
assert(!html.includes("/*__RENDER__*/"), "index.html 存在未替换的 /*__RENDER__*/");
assert(!html.includes("/*__MAIN__*/"), "index.html 存在未替换的 /*__MAIN__*/");

const expectedVer = "v" + pkg.version;
assert(html.includes(`<title>小世界 · ${expectedVer}</title>`), `<title> 未同步为 ${expectedVer}`);
assert(html.includes('id="st-rate"') && html.includes("实际速率"), "顶栏缺少实际加速倍率 #st-rate 节点");

// 2. 校验零外部资源引用（file:// 离线直开）
assert(!/\b(?:src|href)\s*=\s*["']https?:\/\//i.test(html), "index.html 不得引用外部网络资源");

// 3. 校验逻辑层零 DOM 依赖
assert(!/\bdocument\./.test(logic), "逻辑层不得访问 document.*");

// 4. 校验内联整包 JS 语法可完整编译
const m = html.match(/<script>([\s\S]*)<\/script>/);
assert(m && m[1].length > 50000, "未找到主 <script> 块");
new vm.Script(m[1], { filename: "world-v1/index.html" });

console.log("PASS entry.js — title=" + expectedVer + ", st-rate=ok, script=" + (m[1].length / 1024).toFixed(1) + "KB");
