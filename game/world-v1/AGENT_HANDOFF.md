# AGENT_HANDOFF · 小世界 v1 (world-v1)

## 当前版本与双线演进约定
- **当前版本**：`v1.0.1`（代号「无格生境」，`dev/src/config.js` 中 `BUILD_ID = "v1.0.1"` 为唯一真源，`dev/build.js` 自动同步 HTML `<title>` 与顶栏徽标）。
- **演进分工**：兄弟目录 `game/world`（`v0.19.0` 网格圆弧方案 A）暂时收官；后续开发与优化均在本目录 `game/world-v1`（`v1.x` 纯连续无网格方案 C）推进，当 `v1` 孵化出适合网格版的优秀机制或美术优化时可同步回迁更新至 `v0`。
- **提交流程铁律**：每次完成改动并构建验证后，必须限定当前子目录提交（`git add -A -- .` 与 `git commit -m "..." -- .`），并自动推送至远端仓库（`git push origin main`）。
- **核心玩法铁律**：严格保持**零干预观察者沙盒**（纯平移/无级缩放/速度档位 `0×~1000×`/检视/名录/编年史/文明图鉴/自动巡礼/沉浸模式/PNG `tEXt` 存档读档），严禁添加任何玩家神明干预指令；单文件 `index.html` 零外部依赖。

## 模块职责（`dev/src/`）
- `events.js` / `config.js` / `noise.js`：事件总线、连续海拔阈值 `ELEV`、自由碰撞半径建筑表 `BUILDING_DEFS`、33 种生灵与《山海经》瑞兽 `CREATURE_META`、可快照恢复的确定性随机数流。
- `spatial.js`：`SpatialHash` 二维连续空间哈希、点到线段距离、多边形面积/质心/点包含判定、Catmull-Rom 样条插值。
- `world.js`：纯连续标量高程/坡度/湿度场、`riverBuckets` 空间桶加速样条河流、椭球荷塘、高斯土方核 `earthworks`、极坐标有机迷雾透镜 `lensBuckets`。
- `polygons.js`：黄金角螺线无格选址 `findOrganicSite` / `findPolygonMeadowSite`、不规则 7～9 边形等高线垄作农田与敞门木栏牧场。
- `roads.js` + `nav.js`：居民足迹踩踏演化的三级渴望路径弯路图、360° 海峡最短法线跨海拱桥选线（按 `islAId`/`islBId` 岛屿对去重）、岛际连通 O(1) 剪枝与连续切线绕障导航。
- `entities.js` + `sim.js` + `save.js`：连续向量移动与柔和错身避让的居民/33 种生灵、时代演进与节俗天象调度、PNG `tEXt`（`XJSJ_V1_SAVE`）完整连续状态序列化。
- `audio.js` + `sprites.js` + `render.js` + `main.js`：Web Audio 合成音效、精绘像素精灵、`16×16` 世界单位（`192×192px`）连续地形分块缓存 + 多边形裁剪矢量混合渲染与毛玻璃星盘 UI。
