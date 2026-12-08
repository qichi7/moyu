"use strict";
// ============ 世界：无限地图（chunk 按需生成） / 群岛 / 改造 ============
// 坐标系统：原点 (0,0) = 主岛中心，支持负坐标
// chunk 32×32；未生成区域等价于 VOID（不可走、渲染为深渊色）

const CHUNK = 32;

const world = {
  chunks: new Map(),  // "cx,cy" -> { tiles: Uint8Array, hp: Float32Array, gen: bool }
  noise: null,
  time: 0,
  timeOfDay: 0.3,
  food: 130,
  houses: [],        // [{x,y}]
  farms: [],         // [{x,y}]
  store: { x: 0, y: 0 },  // 主粮仓（原点附近）
  expansions: 0,
  era: 0,            // 时代索引（见 config.ERAS）
  zonesVersion: 0,   // 分区变化标记（渲染缓存重建用）
  active: { x0: 0, y0: 0, x1: 0, y1: 0 }, // 已开发包围盒（供扩张参考）
  islands: [],       // [{x,y,r,claimed}]
  settlements: [],   // [{x,y,name,level}]
  foundGrid: new Set(), // 已探索到的发现网格 "gx,gy"
  litCells: new Set(),  // 已被探索点亮的格子 "x,y"（点亮永久，重算时不黑回）
  berryStock: new Map(),// 浆果/果树果量 "x,y" → 份数
  fishStock: new Map(), // 浅海鱼群 "x,y" → 份数
  ponds: new Set(),     // 人工池塘格 "x,y"（EXCAV 挖出来的水，显示为池塘而非浅海）
  mushrooms: new Set(), // 蘑菇格 "x,y"（v0.5.0：一次性行走粮点，采完消失）
  parks: [],            // [{x,y,x0,y0,x1,y1,water}] 游乐园（v0.5.0 娱乐链，园区 bounding + 门楼）
  interBridges: new Set(), // 已立项/已建的岛际大桥对 "ax,ay|bx,by"（v0.5.1，同一对岛只修一条）
  bridges: [],          // [{key,fromName,toName,fromX,fromY,toX,toY,pts,total,built,done,startedAt,builtAt}] 跨海大桥工程注册表（v0.10.0）
  lastBridgeHead: null, // 上一条桥线的桥头（续接锚点）
  lastBridgeDir: null,  // 上一条桥线的走向（续接沿此直线延伸，保证笔直）
  pastures: [],         // [{x,y}] 牧场
  docks: [],            // [{x,y}] 码头
  ships: [],            // 远航船实体
  caves: [],            // [{x,y}] 洞穴（采石场选址）
  quarries: [],         // [{x,y}] 采石场（定期产石材）
  sandpits: [],         // [{x,y}] 沙场（定期产沙土）
  bonfires: [],         // [{x,y}] 篝火广场（v0.9.0）
  lighthouses: [],      // [{x,y}] 海岸灯塔（v0.9.0）
  windmills: [],        // [{x,y}] 风车磨坊（v0.9.0）
  observatories: [],    // [{x,y}] 星象台奇观（v0.9.0）
  academies: [],        // [{x,y}] 学堂（v0.10.0）
  monuments: [],        // [{x,y,city,title,builtAt}] 纪功碑（v0.10.0）
  hotsprings: [],       // [{x,y}] 山麓温泉（v0.14.0）
  ruins: [],            // [{x,y,theme,name,origin,surveyed,strata,relicId,discoverer,foundAt,lastSurveyAt}] 上古遗迹秘境（v0.16.0）
  museums: [],          // [{x,y,city,builtAt}] 文明藏品阁（v0.16.0）
  relics: [],           // [{id,name,icon,eraTag,bonusKey,lore,blessing,finder,ruinName,foundAt,housed,museumCity}] 出土传世藏品（v0.16.0）
  surveyCount: 0,       // 累计完成考古勘探奇遇次数（v0.16.0）
  markets: [],          // [{x,y,city,builtAt}] 四海奇珍市集（v0.17.0）
  mirage: null,         // 海市蜃楼（v0.17.0）：{ t0, dur }，null = 无
  mirageNext: 90,
  epics: [],            // [{key,t,icon,title,desc,x,y}] 千秋史诗里程碑长卷（v0.17.0）
  tradeCount: 0,        // 累计完成城际海贸航次（v0.9.0）
  festivalCount: 0,     // 累计举办岁时庆典次数（v0.10.0）
  maxGen: 1,            // 文明最高延续世代（v0.14.0）
  history: [],          // [{m,pop,food,mood,settles}] 月度文明历史统计采样（v0.9.0）
  rivers: new Set(),    // 河流水格登记表
  meteor: null,         // 流星（v0.6.14）：{ t0, dur }（sim 秒），null = 无
  meteorNext: 0,        // 下一颗流星的最早时刻（sim 秒）
  storm: null,          // 台风（v0.6.15）：{ x, y, dx, dy, born, life, r }，null = 无
  rain: null,           // 甘霖细雨（v0.10.0）：{ t0, dur }（sim 秒），null = 无
  rainNext: 60,         // 下一场细雨最早时刻（sim 秒）
  rainbow: null,        // 雨后双彩虹（v0.14.0）：{ t0, dur }（sim 秒），null = 无
  aurora: null,         // 冬夜极光（v0.14.0）：{ t0, dur }（sim 秒），null = 无
  auroraNext: 0,
  festival: null,       // 岁时庆典（v0.10.0）：{ t0, dur, kind, city, x, y }，null = 无
  festivalTag: "",
  logs: [],
};

function logMsg(text) {
  world.logSeq = (world.logSeq || 0) + 1; // 单调计数，供 HUD 判刷新——截断使 length 恒定，length 判据会永久停更
  world.logs.unshift({ t: world.time, text });
  if (world.logs.length > 200) world.logs.pop();
}

// ---- chunk 与 tile 访问 ----
const chunkKey = (cx, cy) => cx + "," + cy;
const _packChunk = (cx, cy) => (cx + 32768) * 65536 + (cy + 32768);
let _numChunks = new Map(), _numMapRef = null, _numMapSize = -1;
let _lastCx0 = 1e9, _lastCy0 = 1e9, _lastC0 = null;
let _lastCx1 = 1e9, _lastCy1 = 1e9, _lastC1 = null;
let _tileEditVer = 0;   // 地形改动版本号（供邻域 null 搜索缓存即时失效）

function _syncNumChunks(chunks) {
  _numChunks.clear();
  for (const [k, ch] of chunks) {
    const p = k.indexOf(",");
    if (p > 0) _numChunks.set(_packChunk(+k.slice(0, p), +k.slice(p + 1)), ch);
  }
  _numMapRef = chunks;
  _numMapSize = chunks.size;
  _lastCx0 = 1e9; _lastCy0 = 1e9; _lastC0 = null;
  _lastCx1 = 1e9; _lastCy1 = 1e9; _lastC1 = null;
}

function chunkAtFast(cx, cy) {
  const chunks = world.chunks;
  if (chunks !== _numMapRef || chunks.size !== _numMapSize) _syncNumChunks(chunks);
  if (cx === _lastCx0 && cy === _lastCy0) return _lastC0;
  if (cx === _lastCx1 && cy === _lastCy1) {
    const c = _lastC1;
    _lastCx1 = _lastCx0; _lastCy1 = _lastCy0; _lastC1 = _lastC0;
    _lastCx0 = cx; _lastCy0 = cy; _lastC0 = c;
    return c;
  }
  const pk = _packChunk(cx, cy);
  let c = _numChunks.get(pk);
  if (c === undefined) {
    c = chunks.get(cx + "," + cy) || null;
    _numChunks.set(pk, c);
  }
  _lastCx1 = _lastCx0; _lastCy1 = _lastCy0; _lastC1 = _lastC0;
  _lastCx0 = cx; _lastCy0 = cy; _lastC0 = c;
  return c;
}

function ensureChunk(cx, cy) {
  const chunks = world.chunks;
  if (chunks !== _numMapRef || chunks.size !== _numMapSize) _syncNumChunks(chunks);
  const pk = _packChunk(cx, cy);
  let c = _numChunks.get(pk);
  if (!c) {
    const k = chunkKey(cx, cy);
    c = chunks.get(k);
    if (!c) {
      c = { tiles: new Uint8Array(CHUNK * CHUNK), hp: new Float32Array(CHUNK * CHUNK), gen: false };
      chunks.set(k, c);
    }
    _numChunks.set(pk, c);
    _numMapSize = chunks.size;
    if (_lastCx1 === cx && _lastCy1 === cy) _lastC1 = c;
    _lastCx0 = cx; _lastCy0 = cy; _lastC0 = c;
  }
  return c;
}

const cIdx = (x, y) => (y & (CHUNK - 1)) * CHUNK + (x & (CHUNK - 1));

// 未生成的 chunk = 虚空（不可走、渲染为深渊色），探索到后由 generateRegion 显现内容。
// v0.8.0 性能：零字符串拼接的双槽 MRU + 整数键二级索引（含未探索负缓存），兼容外部直接替换/写入 world.chunks
function tileAt(x, y) {
  const chunks = world.chunks;
  const cx = x >> 5, cy = y >> 5;
  let c;
  if (chunks === _numMapRef && chunks.size === _numMapSize) {
    if (cx === _lastCx0 && cy === _lastCy0) c = _lastC0;
    else if (cx === _lastCx1 && cy === _lastCy1) {
      c = _lastC1;
      _lastCx1 = _lastCx0; _lastCy1 = _lastCy0; _lastC1 = _lastC0;
      _lastCx0 = cx; _lastCy0 = cy; _lastC0 = c;
    } else c = chunkAtFast(cx, cy);
  } else {
    c = chunkAtFast(cx, cy);
  }
  if (!c || !c.gen) return T.VOID;
  return c.tiles[(y & 31) * 32 + (x & 31)];
}
const _WALK_LUT = (() => {
  const lut = new Uint8Array(64);
  for (const k of Object.keys(TILE_META)) if (TILE_META[k] && TILE_META[k].walk === true) lut[+k] = 1;
  return lut;
})();
const walkable = (x, y) => _WALK_LUT[tileAt(x, y)] === 1;

function setTile(x, y, t) {
  const c = ensureChunk(x >> 5, y >> 5);
  c.gen = true;
  const i = cIdx(x, y);
  c.tiles[i] = t;
  c.hp[i] = 0;
  c.thumbDirty = true;                              // 缩略图缓存失效
  _tileEditVer++;
  const lk = x + "," + y;
  if (t === T.VOID) world.litCells.delete(lk);
  else world.litCells.add(lk);
  if (t !== T.WATER && world.ponds.size > 0) world.ponds.delete(lk); // 水格被改作他用：池塘标记移除
}

// 兼容旧调用点：无限地图无边界
const inWorld = () => true;

// ---- 气候带与洋流（v0.6.15 带划分+洋流；v0.6.16 边界噪声曲线化+连续强度场+浮冰船速）----
// 气候：以已定居区（房屋包围盒）南北缘为基线——北缘雪原、南缘旱带、中部温带。
// v0.6.16：雪线/旱线 y 值 = 基线 + fbm 噪声扰动（按 x 的纯函数，不进缓存），直线分界 → 平滑曲线。
// houses 变动（增删/换世界）即失效，另设 60s 兜底刷新（模块级缓存，基线计算低频）
const _climCache = { map: null, t: -1, n: -1, minY: 0, maxY: 0 };
function _climBase() {
  const c = _climCache;
  if (c.map !== world.chunks || world.time - c.t >= 60 || c.n !== world.houses.length) {
    let minY = Infinity, maxY = -Infinity;
    for (const h of world.houses) { if (h.y < minY) minY = h.y; if (h.y > maxY) maxY = h.y; }
    c.map = world.chunks; c.t = world.time; c.n = world.houses.length;
    c.minY = minY; c.maxY = maxY;
  }
  return c;
}
// 边界扰动：fbm 采样（x/48 尺度平滑，3 倍频）中心对称折算 → ±WOBBLE 漂移；
// 整数列 x 结果随当前 world.noise 缓存（渲染/农田按列高频复用，浮点船坐标仍精确直算）
let _wobNoise = null;
const _wobSnow = new Map(), _wobDrought = new Map();
function _climWobble(x, sx, sy, cache) {
  const N = world.noise;
  if (!N) return 0;
  if (N !== _wobNoise) { _wobNoise = N; _wobSnow.clear(); _wobDrought.clear(); }
  if (cache && x === (x | 0)) {
    let v = cache.get(x);
    if (v === undefined) { v = (N.fbm(x / 48 + sx, sy, 3) - 0.5) * 2; cache.set(x, v); }
    return v * SIM.CLIMATE.WOBBLE;
  }
  return (N.fbm(x / 48 + sx, sy, 3) - 0.5) * 2 * SIM.CLIMATE.WOBBLE;
}
// 雪线/旱线 y 值（纯函数，按 x）
const snowEdgeY = x => _climBase().minY + SIM.CLIMATE.EDGE_INSET + _climWobble(x, 137.5, 711.3, _wobSnow);
const droughtEdgeY = x => _climBase().maxY - SIM.CLIMATE.EDGE_INSET + _climWobble(x, 919.1, 313.7, _wobDrought);
function climateAt(x, y) {
  if (!world.houses.length) return "temperate";
  if (y < snowEdgeY(x)) return "snow";
  if (y > droughtEdgeY(x)) return "drought";
  return "temperate";
}
// 连续气候强度场（v0.6.16）：离开边界深入雪原/旱带的深度 0~1，FADE 带宽内线性爬坡，temperate 为 0。
// 纯函数；表现层按强度做地形贴花，浮冰船速以此判定
function climateIntensity(x, y) {
  if (!world.houses.length) return 0;
  const se = snowEdgeY(x), de = droughtEdgeY(x), F = SIM.CLIMATE.FADE;
  if (y < se) return Math.max(0, Math.min(1, (se - y) / F));
  if (y > de) return Math.max(0, Math.min(1, (y - de) / F));
  return 0;
}

// 洋流：16×16 海域块一个确定性流向（hash2 纯函数、无状态）；非水面返回零向量。
// 8 方向表取单位向量（斜向 1/√2），同块恒定、跨块跳变即成"流带"
const CURRENT_DIRS = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071],
  [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
function currentAt(x, y) {
  const t = tileAt(Math.floor(x), Math.floor(y));
  if (t !== T.WATER && t !== T.DEEP) return { dx: 0, dy: 0 };
  const d = CURRENT_DIRS[(hash2(Math.floor(x / 16) + 511, Math.floor(y / 16) + 977) * 8) | 0];
  return { dx: d[0], dy: d[1] };
}

// 船只环境航速乘数：洋流顺/逆流（航向·流向点积分档）+ 台风圈内减速 + 浮冰海面减速（v0.6.16；渔船/远航船共用）
function shipEnvMul(s, hx, hy) {
  const cur = currentAt(s.x, s.y);
  const dot = hx * cur.dx + hy * cur.dy;
  let m = dot > 0.25 ? SIM.CURRENT_SHIP_FAST : dot < -0.25 ? SIM.CURRENT_SHIP_SLOW : 1;
  const st = world.storm;
  if (st && Math.hypot(st.x - s.x, st.y - s.y) < st.r) m *= SIM.TYPHOON_SHIP;
  const t = tileAt(Math.floor(s.x), Math.floor(s.y));
  if ((t === T.WATER || t === T.DEEP) && climateIntensity(s.x, s.y) >= 0.5) m *= SIM.CLIMATE.ICE_SHIP || 0.85;
  return m;
}

// 四季节令与奇观光环辅助（v0.9.0：纯函数/空间邻近查询，零 rand 消耗）
const SEASON_KEYS = ["spring", "summer", "autumn", "winter"];
const SEASON_NAMES = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
const TRADE_ITEM_CN = { food: "粮食", wood: "木材", stone: "石材", beer: "麦酒", juice: "果汁", coffee: "咖啡" };
function seasonOf(t) {
  const tt = t === undefined ? world.time : t;
  const m = Math.max(0, Math.floor(tt / SIM.DAY_LEN)) % SIM.YEAR_DAYS;
  return SEASON_KEYS[(m / 3) | 0] || "spring";
}
function lighthouseNear(x, y) {
  const list = world.lighthouses;
  if (!list || !list.length) return false;
  const r = SIM.LIGHTHOUSE_R || 32, r2 = r * r;
  for (let i = 0; i < list.length; i++) {
    const dx = list[i].x + 0.5 - x, dy = list[i].y + 0.5 - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
function windmillNear(x, y) {
  const list = world.windmills;
  if (!list || !list.length) return false;
  const r = SIM.WINDMILL_R || 7, r2 = r * r;
  for (let i = 0; i < list.length; i++) {
    const dx = list[i].x - x, dy = list[i].y - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
function academyNear(x, y, rad) {
  const list = world.academies;
  if (!list || !list.length) return false;
  const r = rad || SIM.ACADEMY_R || 12, r2 = r * r;
  for (let i = 0; i < list.length; i++) {
    const dx = list[i].x + 0.5 - x, dy = list[i].y + 0.5 - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
function monumentNear(x, y, rad) {
  const list = world.monuments;
  if (!list || !list.length) return false;
  const r = rad || SIM.MONUMENT_R || 6, r2 = r * r;
  for (let i = 0; i < list.length; i++) {
    const dx = list[i].x + 0.5 - x, dy = list[i].y + 0.5 - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
function marketNear(x, y, rad) {
  const list = world.markets;
  if (!list || !list.length) return false;
  const r = rad || SIM.MARKET_R || 7, r2 = r * r;
  for (let i = 0; i < list.length; i++) {
    const dx = list[i].x + 0.5 - x, dy = list[i].y + 0.5 - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
function recordEpic(key, icon, title, desc, x, y) {
  if (!world.epics) world.epics = [];
  for (let i = 0; i < world.epics.length; i++) {
    if (world.epics[i].key === key) return;
  }
  world.epics.push({
    key,
    t: world.time || 0,
    icon: icon || "📜",
    title,
    desc: desc || "",
    x: Math.round(x || 0),
    y: Math.round(y || 0),
  });
  if (world.epics.length > 64) world.epics.shift();
}
function museumNear(x, y, rad) {
  const list = world.museums;
  if (!list || !list.length) return false;
  const r = rad || SIM.MUSEUM_R || 10, r2 = r * r;
  for (let i = 0; i < list.length; i++) {
    const dx = list[i].x + 0.5 - x, dy = list[i].y + 0.5 - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
function hasHousedRelic(bonusKey) {
  if (!world.museums || !world.museums.length || !world.relics || !world.relics.length) return false;
  for (let i = 0; i < world.relics.length; i++) {
    const r = world.relics[i];
    if (r.housed && r.bonusKey === bonusKey) return true;
  }
  return false;
}
function ruinAt(x, y) {
  const list = world.ruins;
  if (!list || !list.length) return null;
  for (let i = 0; i < list.length; i++) {
    if (list[i].x === x && list[i].y === y) return list[i];
  }
  return null;
}
const _RUIN_PRE = ["太古", "星陨", "归墟", "云梦", "蓬莱", "昆仑", "沧溟", "玄昊", "幽都", "羲和"];
const _RUIN_SUF = {
  altar: ["观星祭坛", "璇玑石阵", "祈天圣坛", "曜日古坛"],
  shrine: ["沧海神龛", "碧玉古祠", "潮音圣殿", "鲛人遗宫"],
  tablet: ["山海石窟", "饕餮摩崖", "藏书秘窟", "龙纹古碑"],
};
function registerRuin(x, y, origin, placeTile) {
  if (!world.ruins) world.ruins = [];
  for (let i = 0; i < world.ruins.length; i++) {
    if (Math.hypot(world.ruins[i].x - x, world.ruins[i].y - y) < 12) return null;
  }
  const themes = ["altar", "shrine", "tablet"];
  const theme = themes[(hash2(x * 131 + 7, y * 257 + 19) * 3) | 0] || "altar";
  const pre = _RUIN_PRE[(hash2(x * 71 + 11, y * 193 + 23) * _RUIN_PRE.length) | 0];
  const sufArr = _RUIN_SUF[theme];
  const suf = sufArr[(hash2(x * 197 + 31, y * 89 + 43) * sufArr.length) | 0];
  if (placeTile) setTile(x, y, T.RUIN);
  const rec = {
    x, y, theme,
    name: pre + suf,
    origin: origin || "远洋孤岛",
    surveyed: false,
    strata: 0,
    maxStrata: 2 + ((hash2(x + 409, y + 613) * 2) | 0),
    relicId: null,
    discoverer: null,
    foundAt: 0,
    lastSurveyAt: -999,
  };
  world.ruins.push(rec);
  return rec;
}
function trySpawnIslandRuin(isl) {
  if (!isl || isl._ruinChecked) return null;
  isl._ruinChecked = true;
  const ix = Math.round(isl.x), iy = Math.round(isl.y);
  if (Math.hypot(ix, iy) < 18 || (isl.r || 0) < 4.2) return null;
  if (hash2(ix * 313 + 17, iy * 577 + 29) > (SIM.RUIN_ISLAND_CHANCE || 0.72)) return null;
  const maxR = Math.max(3, Math.floor((isl.r || 6) * 0.75));
  let best = null, bestScore = -1e9;
  for (let dy = -maxR; dy <= maxR; dy++) {
    for (let dx = -maxR; dx <= maxR; dx++) {
      if (dx * dx + dy * dy > maxR * maxR) continue;
      const x = ix + dx, y = iy + dy;
      const t = tileAt(x, y);
      if (t !== T.GRASS && t !== T.TREE) continue;
      if (nearAny(x, y, [T.HOUSE, T.SITE, T.RUIN], 2)) continue;
      const walkN = (walkable(x + 1, y) ? 1 : 0) + (walkable(x - 1, y) ? 1 : 0) +
                    (walkable(x, y + 1) ? 1 : 0) + (walkable(x, y - 1) ? 1 : 0);
      if (walkN < 1) continue;
      const mtnNear = nearAny(x, y, [T.MOUNTAIN, T.CLIFF, T.TREE], 1) ? 3 : 0;
      const sc = mtnNear + walkN * 0.5 + hash2(x * 53, y * 97);
      if (sc > bestScore) { bestScore = sc; best = { x, y }; }
    }
  }
  if (!best) return null;
  return registerRuin(best.x, best.y, isl.name ? ("「" + isl.name + "」秘境") : "远洋秘境岛", true);
}
function hotspringNear(x, y, rad) {
  const list = world.hotsprings;
  if (!list || !list.length) return false;
  const r = rad || SIM.HOTSPRING_R || 6, r2 = r * r;
  for (let i = 0; i < list.length; i++) {
    const dx = list[i].x + 0.5 - x, dy = list[i].y + 0.5 - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
// 码头深水外港判定（v0.13.0）：码头近邻保留浅海停泊位，2~3 格外缘通达深海航槽即享深水港出港提速
function dockHasDeepChannel(dk) {
  if (!dk) return false;
  for (let dy = -3; dy <= 3; dy++) {
    for (let dx = -3; dx <= 3; dx++) {
      const md = Math.abs(dx) + Math.abs(dy);
      if (md >= 2 && md <= 3 && tileAt(dk.x + dx, dk.y + dy) === T.DEEP) return true;
    }
  }
  return false;
}
function dockDeepChannelNear(x, y) {
  const list = world.docks;
  if (!list || !list.length) return false;
  for (let i = 0; i < list.length; i++) {
    const dk = list[i];
    const dx = dk.x + 0.5 - x, dy = dk.y + 0.5 - y;
    if (dx * dx + dy * dy <= 100 && dockHasDeepChannel(dk)) return true;
  }
  return false;
}
function recordSeaFlash(x, y, kind) {
  if (!world.seaFlashes) world.seaFlashes = [];
  if (world.seaFlashes.length >= 24) world.seaFlashes.shift();
  world.seaFlashes.push({ x, y, kind: kind || "shoal", t0: world.time });
}
function kunpengNear(x, y) {
  if (typeof creatures === "undefined" || !creatures.length) return false;
  const r = SIM.KUNPENG_SHIP_R || 24, r2 = r * r;
  for (let i = 0; i < creatures.length; i++) {
    const c = creatures[i];
    if (c.dead || c.type !== "kunpeng") continue;
    const dx = c.x - x, dy = c.y - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
function azureDragonNear(x, y) {
  if (typeof creatures === "undefined" || !creatures.length) return false;
  const r = SIM.DRAGON_RAIN_R || 14, r2 = r * r;
  for (let i = 0; i < creatures.length; i++) {
    const c = creatures[i];
    if (c.dead || c.type !== "azure_dragon") continue;
    const dx = c.x - x, dy = c.y - y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}
// 船只综合航速乘数（v0.9.0+v0.13.0+v0.15.0）：环境乘数之上叠加海岸灯塔领航、深水港航道与北冥鲲鹏顺风护航加成
function shipNavMul(s, hx, hy) {
  let m = shipEnvMul(s, hx, hy);
  if (lighthouseNear(s.x, s.y)) m *= (SIM.LIGHTHOUSE_SHIP_FAST || 1.18);
  if (dockDeepChannelNear(s.x, s.y)) m *= (SIM.DOCK_CHANNEL_FAST || 1.12);
  if (kunpengNear(s.x, s.y)) m *= (SIM.KUNPENG_SHIP_FAST || 1.22);
  if (hasHousedRelic("shipSpeed")) m *= 1.07;
  return m;
}
// 查询某格所属的跨海大桥工程（v0.10.0：用于格点详情面板与图鉴统计）
function bridgeInfoAt(x, y) {
  const list = world.bridges;
  if (!list || !list.length) return null;
  for (let i = 0; i < list.length; i++) {
    const br = list[i], pts = br.pts;
    if (!pts) continue;
    for (let k = 0; k < pts.length; k++) {
      if (pts[k].x === x && pts[k].y === y) return br;
    }
  }
  return null;
}

// ---- 探索发现：虚空被探索到时，星罗显现群岛（确定性 hash，同一网格结果恒定） ----
function discoveryIslandAt(gx, gy) {
  const grid = SIM.DISCOVERY_GRID || 34;
  const chance = SIM.DISCOVERY_CHANCE || 0.68;
  if (hash2(gx * 7919 + 13, gy * 104729 + 7) > chance) return null;
  return {
    x: gx * grid + 6 + hash2(gx + 101, gy + 57) * (grid - 12),
    y: gy * grid + 6 + hash2(gx + 911, gy + 37) * (grid - 12),
    r: 4.8 + hash2(gx + 5, gy + 555) * 4.8,
  };
}

// 点到线段的欧氏距离（用于发现岛与开疆航线走廊的平滑连通判定）
function pointSegDist(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy;
  if (l2 <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

// 收集本区域覆盖的发现岛：仅当本次点亮斑块（litTest）真正触及岛缘影响圈时才发现，杜绝远处网格岛孤立凭空冒出
function collectDiscoveries(x0, y0, x1, y1, litTest) {
  const found = [];
  const grid = SIM.DISCOVERY_GRID || 34;
  const gx0 = Math.floor(x0 / grid), gx1 = Math.floor(x1 / grid);
  const gy0 = Math.floor(y0 / grid), gy1 = Math.floor(y1 / grid);
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const key = gx + "," + gy;
      if (world.foundGrid.has(key)) continue;
      const d = discoveryIslandAt(gx, gy);
      if (!d) continue;
      if (world.islands.some(o => Math.hypot(o.x - d.x, o.y - d.y) < o.r + d.r + 10)) { world.foundGrid.add(key); continue; }
      const ix = Math.round(d.x), iy = Math.round(d.y);
      if (litTest) {
        const cr = Math.ceil(d.r) + 5;
        let touched = litTest(ix, iy);
        for (let k = 0; k < 12 && !touched; k++) {
          const a = (k / 12) * Math.PI * 2;
          if (litTest(Math.round(ix + Math.cos(a) * cr), Math.round(iy + Math.sin(a) * cr)) ||
              litTest(Math.round(ix + Math.cos(a) * (cr * 0.5)), Math.round(iy + Math.sin(a) * (cr * 0.5)))) {
            touched = true;
          }
        }
        if (!touched) continue;   // 斑块尚未触及该岛：保留未发现，待人类走近/航近时再触发
      }
      world.foundGrid.add(key);
      d.x = ix; d.y = iy;         // 岛心坐标取整
      found.push(d);
      world.islands.push({ x: d.x, y: d.y, r: d.r, claimed: false });
      logThrottled("探险队在未知的远方发现了新的陆地！", 12);
    }
  }
  return found;
}

// ---- 区域生成：已知岛屿 + 探索发现物 ----
// reveal=false（视口生成/重算）：未点亮格保持虚空（即使落在未知岛影响圈内也不提前显形，防孤岛悬空）
// reveal=true （居民/船只/开疆点亮）：litTest 判定通过则点亮地形或深海，并记入 litCells 永久不黑回
let _grElev = new Float32Array(0);   // generateRegion 复用缓冲（海拔场）
let _grFirst = new Uint8Array(0);    // generateRegion 复用缓冲（陆地候选标记）

function generateRegion(x0, y0, x1, y1, noDiscover, reveal, litTest) {
  const N = world.noise;
  const ex0 = Math.floor(x0 / CHUNK) * CHUNK;
  const ex1 = Math.floor(x1 / CHUNK) * CHUNK + CHUNK - 1;
  const ey0 = Math.floor(y0 / CHUNK) * CHUNK;
  const ey1 = Math.floor(y1 / CHUNK) * CHUNK + CHUNK - 1;
  const discovered = noDiscover ? [] : collectDiscoveries(x0, y0, x1, y1, litTest);
  // 预过滤：只保留影响圈可能与本区域相交的岛
  const relevant = world.islands.filter(o =>
    o.x + o.r + 9 >= ex0 && o.x - o.r - 9 <= ex1 &&
    o.y + o.r + 9 >= ey0 && o.y - o.r - 9 <= ey1);
  for (const d of discovered) {
    if (d.x + d.r + 9 >= ex0 && d.x - d.r - 9 <= ex1 && d.y + d.r + 9 >= ey0 && d.y - d.r - 9 <= ey1) relevant.push(d);
  }
  const w = ex1 - ex0 + 1, h = ey1 - ey0 + 1;
  // 缓冲复用：elev/firstPass 模块级按需扩容（高频点亮时消除每次分配的 GC 压力）
  const need = w * h;
  if (_grElev.length < need) { _grElev = new Float32Array(need); _grFirst = new Uint8Array(need); }
  const elev = _grElev, firstPass = _grFirst;
  firstPass.fill(0, 0, need);
  let liveCnt = null;
  const trySeaSpawn = (x, y, type, cap) => {
    if (!liveCnt) {
      liveCnt = {};
      for (let k = 0; k < creatures.length; k++) {
        const cr = creatures[k];
        if (!cr.dead) liveCnt[cr.type] = (liveCnt[cr.type] || 0) + 1;
      }
    }
    if ((liveCnt[type] || 0) >= cap) return;
    const cx2 = x + 0.5, cy2 = y + 0.5;
    for (let k = 0; k < creatures.length; k++) {
      const cr = creatures[k];
      const dx = cr.x - cx2, dy = cr.y - cy2;
      if (dx > -1.5 && dx < 1.5 && dy > -1.5 && dy < 1.5 && dx * dx + dy * dy < 2.25) return;
    }
    spawnCreature(x, y, type);
    liveCnt[type] = (liveCnt[type] || 0) + 1;
  };
  for (let y = ey0; y <= ey1; y++) {
    for (let x = ex0; x <= ex1; x++) {
      const c = ensureChunk(x >> 5, y >> 5);
      c.thumbDirty = true;   // 缩略图缓存失效（tile 可能被点亮/生成改写）
      const wasGen = c.gen;
      c.gen = true;
      const i = cIdx(x, y);
      const li = (y - ey0) * w + (x - ex0);
      if (!relevant.length) { settleFarTile(c, i, x, y, reveal, litTest, wasGen); elev[li] = -1; continue; }
      let bump = 0, inInfluence = false;
      for (let k = 0; k < relevant.length; k++) {
        const o = relevant[k], rMax = o.r + 9;
        const dx = x - o.x, dy = y - o.y;
        if (dx <= -rMax || dx >= rMax || dy <= -rMax || dy >= rMax) continue;
        const d = Math.hypot(dx, dy);
        if (d < rMax) {
          inInfluence = true;
          const b = d < o.r ? 0.45 * (1 - d / o.r) + 0.1 : 0.1 * (1 - (d - o.r) / 9);
          if (b > bump) bump = b;
        }
      }
      if (!inInfluence) { settleFarTile(c, i, x, y, reveal, litTest, wasGen); elev[li] = -1; continue; }
      const curTile = c.tiles[i];
      const cachedE = c.elev ? c.elev[i] : -1;
      if (curTile !== T.VOID) {
        // 已生成格（房屋/道路/桥/农田/已点亮地形）：绝不改写 tile——点亮只属于虚空。
        // 海拔场已有数据（缓存）则零成本跳过；首次缺数据才补一次（渲染地势用）
        if (cachedE < 0) elev[li] = N.fbm(x * 0.05, y * 0.05, 4) * 0.55 + bump;
        else elev[li] = cachedE;
        continue;
      }
      // 岛影响圈内的 VOID 格同样受点亮契约约束（v0.9.1）：视口平移（reveal=false）不提前显形未知岛屿，
      // 只有点亮斑块覆盖（reveal && litTest）或曾被点亮（litCells）才生成真实海陆并登记进 litCells
      const lk = x + "," + y;
      const shouldLight = (reveal && (!litTest || litTest(x, y))) || world.litCells.has(lk);
      if (!shouldLight) {
        c.tiles[i] = T.VOID;
        elev[li] = -1;
        continue;
      }
      // VOID 格完整生成：bump=0（无岛影响）时海拔取 chunk 缓存——重叠点亮区零重复 fbm；
      // 岛缘格（bump>0）必须重算：发现岛的抬升依赖本轮 bump，缓存里没有
      const e = (cachedE >= 0 && bump === 0) ? cachedE : N.fbm(x * 0.05, y * 0.05, 4) * 0.55 + bump;
      const m = N.fbm(x * 0.06 + 90, y * 0.06 + 55, 3);
      elev[li] = e;
      firstPass[li] = 1;
      let t;
      if (e < 0.28) {
        t = T.DEEP;
        if (hash2(x + 441, y + 819) < 0.008) trySeaSpawn(x, y, "whale", SIM.WHALE_CAP);
        else if (hash2(x + 371, y + 533) < 0.004) trySeaSpawn(x, y, "shark", SIM.SPECIES_CAP.shark || 8);
        else if (hash2(x + 719, y + 421) < 0.002) trySeaSpawn(x, y, "moonfish", SIM.SPECIES_CAP.moonfish || 10);
      }
      else if (e < 0.38) {
        t = T.WATER;
        if (hash2(x + 555, y + 777) < 0.02) {
          world.fishStock.set(lk, 3);
          trySeaSpawn(x, y, "fish", SIM.SPECIES_CAP.fish || 60);
        }
        else if (hash2(x + 613, y + 209) < 0.005) trySeaSpawn(x, y, "turtle", SIM.TURTLE_CAP);
        else if (hash2(x + 827, y + 619) < 0.0025) trySeaSpawn(x, y, "koi", SIM.SPECIES_CAP.koi || 12);
        else if (hash2(x + 941, y + 701) < 0.0012) trySeaSpawn(x, y, "mermaid", SIM.SPECIES_CAP.mermaid || 6);
      }
      else if (e < 0.42) t = T.SAND;
      else if (e > 0.68) {
        if ((x * x + y * y) >= 484 && e < 0.74 && hash2(x * 733 + 41, y * 919 + 59) < (SIM.RUIN_MOUNTAIN_CHANCE || 0.0055) &&
            registerRuin(x, y, "深山幽谷秘境", false)) {
          t = T.RUIN;
        } else {
          t = hash2(x + 123, y + 321) < 0.03 ? T.CAVE : T.MOUNTAIN;
          if (t === T.CAVE) world.caves.push({ x, y });   // 洞穴：富矿点（采石场选址）
        }
      }
      else {
        t = T.GRASS;
        if (m > 0.58 && hash2(x, y) < 0.55) t = T.TREE;
        else if (hash2(x + 777, y + 331) < 0.012) { t = T.BERRY; world.berryStock.set(lk, SIM.BERRY_STOCK); }
        else if (hash2(x + 919, y + 553) < 0.005) { t = T.FRUIT; world.berryStock.set(lk, SIM.BERRY_STOCK); }
        else if (hash2(x + 257, y + 839) < 0.008) t = T.BAMBOO;
        else if (hash2(x + 457, y + 139) < 0.006) { t = T.MUSHROOM; world.mushrooms.add(lk); }
        else if (hash2(x + 613, y + 971) < 0.0012) t = T.MOONBLOOM;
      }
      c.tiles[i] = t;
      world.litCells.add(lk);
    }
  }
  // 第二遍：悬崖判定——陆地格与相邻格海拔落差大处（山脚/高地边缘）生成悬崖
  for (let y = ey0; y <= ey1; y++) {
    for (let x = ex0; x <= ex1; x++) {
      const li = (y - ey0) * w + (x - ex0);
      if (!firstPass[li]) continue;
      const e = elev[li];
      if (e <= 0.42) continue;
      const er = x < ex1 && firstPass[li + 1] ? elev[li + 1] : e;
      const ed = y < ey1 && firstPass[li + w] ? elev[li + w] : e;
      if (e > 0.5 && Math.max(e - er, e - ed) > 0.11) {
        const c = chunkAtFast(x >> 5, y >> 5);
        if (c && c.tiles[cIdx(x, y)] === T.VOID) c.tiles[cIdx(x, y)] = T.CLIFF;
      }
    }
  }
  // 地势渲染数据：chunk 记录海拔场
  for (let y = ey0; y <= ey1; y++) {
    for (let x = ex0; x <= ex1; x++) {
      const li = (y - ey0) * w + (x - ex0);
      if (elev[li] < 0) continue;
      const c = chunkAtFast(x >> 5, y >> 5);
      if (!c.elev) { c.elev = new Float32Array(CHUNK * CHUNK).fill(-1); }
      c.elev[cIdx(x, y)] = elev[li];
    }
  }
  _tileEditVer++;
  // 地形写入完成后才广播发现事件（监听器需要可通行的岛面来安置原住民）
  for (const d of discovered) emit("discovery", d);
  return discovered;
}

// 远航船：航海家坐船出海开拓地图——沿途点亮大片虚空，遇陆地靠岸（命名/定居化自然触发）
// 统一引用 world.ships（此前模块级 const ships 与 world.ships 割裂：玩家船冻结原地/救援船对渲染隐形）

// 人类船只统一贴边点亮辅助（v0.9.1）：所有人类船只（远航出海/返航/救援/渔船出港与归航/城际商船）
// 到达已点亮海域边缘（脚下已点亮且 8 邻含 VOID，或刚跨入紧邻已点亮区的 VOID 格）时立即以自身所在格为中心点亮，
// 确保斑块 100% 覆盖船身与来路（严禁对被测试瞬移进虚空深处的孤立船只凭空造飞地）
const _SHIP_DIR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function shipEdgeReveal(s, nx, ny, dt, radius, periodic) {
  const sx = Math.floor(nx), sy = Math.floor(ny);
  s.revealCd = (s.revealCd || 0) - dt;
  const movedTile = (sx !== s._litX || sy !== s._litY);
  if (!movedTile && s.revealCd > 0) return;
  const curLit = tileAt(sx, sy) !== T.VOID;
  let adjVoid = false, adjLit = curLit;
  for (let i = 0; i < 8; i++) {
    const nt = tileAt(sx + _SHIP_DIR8[i][0], sy + _SHIP_DIR8[i][1]);
    if (nt === T.VOID) adjVoid = true;
    else adjLit = true;
  }
  if (adjLit && ((!curLit || adjVoid) || (periodic && s.revealCd <= 0))) {
    s._litX = sx; s._litY = sy;
    s.revealCd = periodic ? 1.8 : 0.5;
    revealArea(sx, sy, radius);
    return;
  }
  if (movedTile) { s._litX = sx; s._litY = sy; }
  if (s.revealCd <= 0) s.revealCd = 0.5;
}

// 补给归零的被困判定：船停航呼救，等待救援船（水手需求冻结由 agent.state==="voyage" 覆盖）
function shipTick(dt) {
  const ships = world.ships;
  tickFishingBoats(dt);   // 渔船独立状态机（fishing/fishingReturn），与远航船共用实体表
  tickTradeShips(dt);     // 城际海上商船队（v0.9.0：富余港 → 紧缺港物资调配）
  // 被困呼救：为每艘被困船派一艘救援船（粮池足够才出发，不足则等待并提示）
  for (const s of ships) {
    if (s.state !== "stranded" || s.rescueQueued) continue;
    if (ships.some(r => r.state === "rescue" && r.target === s)) { s.rescueQueued = true; continue; }
    const d = Math.hypot(s.x - world.store.x, s.y - world.store.y);
    const need = Math.ceil(d * SIM.SHIP_PROVISION_RATE * 1.3 + SIM.SHIP_RESCUE_RESUPPLY);
    const homePort = ownerSettle(world.store.x, world.store.y);
    if (!homePort || ensureStock(homePort).food < need) { logThrottled("粮草不足，救援船队在码头待命……", 60); continue; }
    ensureStock(homePort).food -= need;
    ships.push({
      x: world.store.x + 0.5, y: world.store.y + 0.5,
      ang: Math.atan2(s.y - world.store.y, s.x - world.store.x),
      sailor: null, state: "rescue", target: s,
      prov: d * SIM.SHIP_PROVISION_RATE * 1.3, dist: 0, revealCd: 0,
    });
    s.rescueQueued = true;
    logMsg("救援船满载粮草出港，前去营救被困的航海家。");
  }
  for (const s of ships) {
    if (s.state !== "sailing") continue;
    s.ang += (rand() - 0.5) * 0.25;   // 轻微偏航，航线自然弯曲
    // 补给消耗与预留：余量不足以返航即调头（灯塔领航与鲲鹏顺风海域降低补给损耗）
    const provMul = (lighthouseNear(s.x, s.y) ? (SIM.LIGHTHOUSE_PROV_FACTOR || 0.85) : 1) * (kunpengNear(s.x, s.y) ? (SIM.KUNPENG_PROV_FACTOR || 0.75) : 1) * (hasHousedRelic("shipProv") ? 0.90 : 1);
    s.prov -= SIM.SHIP_PROVISION_RATE * provMul * dt;
    const dHome = Math.hypot(world.store.x - s.x, world.store.y - s.y);
    if (s.prov <= 0) {
      s.state = "stranded";
      if (s.sailor) logMsg(`航海家 ${s.sailor.name} 的船补给耗尽，被困海上，发出求救信号！`);
      continue;
    }
    if (s.prov < dHome * SIM.SHIP_PROVISION_RATE * 1.3) {
      s.state = "return";
      if (s.sailor) logMsg(`航海家 ${s.sailor.name} 的船补给仅够回程，调头返航。`);
      continue;
    }
    const spd = SIM.SHIP_SPEED * shipNavMul(s, Math.cos(s.ang), Math.sin(s.ang));   // 洋流顺逆 + 台风 + 灯塔领航（v0.9.0）
    const nx = s.x + Math.cos(s.ang) * spd * dt;
    const ny = s.y + Math.sin(s.ang) * spd * dt;
    // 航行沿途大面积点亮虚空（贴边即时点亮 + 周期开拓，确保航迹永不断连）
    shipEdgeReveal(s, nx, ny, dt, 15, true);
    const aheadX = Math.round(nx + Math.cos(s.ang) * 2.5), aheadY = Math.round(ny + Math.sin(s.ang) * 2.5);
    const ahead = tileAt(aheadX, aheadY);
    if (ahead !== T.VOID && ahead !== T.DEEP && ahead !== T.WATER && ahead !== T.BRIDGE) {
      // 发现陆地：靠岸下船（登岛命名/定居化由小人自身逻辑触发）
      // 靠岸点排除桥格（v0.5.0 船穿桥：船贴桥走时应继续航行，不能在桥头靠岸）
      const sailor = s.sailor;
      const shore = [{ x: aheadX, y: aheadY }, ...neighborsOf(aheadX, aheadY)]
        .find(p => walkable(p.x, p.y) && tileAt(p.x, p.y) !== T.BRIDGE);
      if (shore && sailor) {
        s.state = "docked";
        s.dockedAt = world.time;
        sailor.x = shore.x + 0.5; sailor.y = shore.y + 0.5;
        sailor.state = "idle"; sailor.voyaging = false;
        logMsg(`航海家 ${sailor.name} 的船靠岸了，新的土地已在眼前。`);
      } else if (sailor) {
        // 撞岸点无立足之地：大幅转向绕行，防止原地反复撞击（水手不硬着陆）
        s.ang += (rand() < 0.5 ? 1 : -1) * Math.PI / 3;
      } else {
        s.state = "docked"; s.dockedAt = world.time;   // 无水手船照常停靠
      }
      continue;
    }
    s.x = nx; s.y = ny;
    if (s.sailor) { s.sailor.x = s.x; s.sailor.y = s.y; }
    s.dist += SIM.SHIP_SPEED * dt;
    if (s.dist > SIM.SHIP_MAX_DIST) s.state = "return";   // 航程尽头：调头返航
  }
  for (const s of ships) {
    if (s.state !== "return") continue;
    const dx = world.store.x - s.x, dy = world.store.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    const provMul = (lighthouseNear(s.x, s.y) ? (SIM.LIGHTHOUSE_PROV_FACTOR || 0.85) : 1) * (kunpengNear(s.x, s.y) ? (SIM.KUNPENG_PROV_FACTOR || 0.75) : 1) * (hasHousedRelic("shipProv") ? 0.90 : 1);
    s.prov -= SIM.SHIP_PROVISION_RATE * provMul * dt;
    if (s.prov <= 0) {
      s.state = "stranded";
      if (s.sailor) logMsg(`航海家 ${s.sailor.name} 的船在归途中补给耗尽，被困海上，发出求救信号！`);
      continue;
    }
    const spd = SIM.SHIP_SPEED * shipNavMul(s, dx / d, dy / d);   // 洋流顺逆 + 台风 + 灯塔领航
    const nx = s.x + (dx / d) * spd * dt, ny = s.y + (dy / d) * spd * dt;
    shipEdgeReveal(s, nx, ny, dt, 15, true);
    const rx = Math.floor(nx), ry = Math.floor(ny);
    const aheadT = tileAt(rx, ry);
    if (walkable(rx, ry) && aheadT !== T.WATER && aheadT !== T.DEEP && aheadT !== T.BRIDGE) {
      s.state = "docked"; s.dockedAt = world.time;
      if (s.sailor) { s.sailor.x = rx + 0.5; s.sailor.y = ry + 0.5; s.sailor.state = "idle"; s.sailor.voyaging = false; }
      continue;
    }
    s.x = nx; s.y = ny;
    if (s.sailor) { s.sailor.x = s.x; s.sailor.y = s.y; }
  }
  for (const s of ships) {
    if (s.state !== "rescue") continue;
    const t = s.target;
    // 目标已自行脱困或消失 → 转入返航
    if (!t || t.state !== "stranded") { s.state = "return"; continue; }
    // 救援船补给可耗尽：营救使命优先，不设返航预留（路线偏离的余量已计入装载）
    const provMul = lighthouseNear(s.x, s.y) ? (SIM.LIGHTHOUSE_PROV_FACTOR || 0.85) : 1;
    s.prov -= SIM.SHIP_PROVISION_RATE * provMul * dt;
    const dx = t.x - s.x, dy = t.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 2.5) {
      // 会合：送达补给，两船各自返航
      t.prov += SIM.SHIP_RESCUE_RESUPPLY;
      t.state = "return"; t.rescueQueued = false;
      s.state = "return";
      if (t.sailor) logMsg(`救援船与航海家 ${t.sailor.name} 的船会合，粮草已送达，船队踏上归途。`);
      continue;
    }
    // 朝目标平滑转向；已在海面航行时若前方遇岛礁，向目标角两侧扇形扫描最近开阔水道绕行（出港离陆段直驶入海不打转）
    const isSea = tt => tt === T.VOID || tt === T.DEEP || tt === T.WATER || tt === T.BRIDGE;
    const onSea = isSea(tileAt(Math.floor(s.x), Math.floor(s.y)));
    const want = Math.atan2(dy, dx);
    let steer = want;
    const aheadT = tileAt(Math.round(s.x + Math.cos(s.ang) * 3), Math.round(s.y + Math.sin(s.ang) * 3));
    if (onSea && d > 5 && !isSea(aheadT)) {
      const sign = s._avoidDir || (s._avoidDir = (hash2(Math.round(t.x), Math.round(t.y)) < 0.5 ? 1 : -1));
      for (const off of [0.45, 0.85, 1.25, 1.65]) {
        const cand = want + sign * off;
        if (isSea(tileAt(Math.round(s.x + Math.cos(cand) * 3.2), Math.round(s.y + Math.sin(cand) * 3.2)))) { steer = cand; break; }
        const cand2 = want - sign * off;
        if (isSea(tileAt(Math.round(s.x + Math.cos(cand2) * 3.2), Math.round(s.y + Math.sin(cand2) * 3.2)))) { steer = cand2; break; }
      }
    } else {
      s._avoidDir = 0;
    }
    const diff = Math.atan2(Math.sin(steer - s.ang), Math.cos(steer - s.ang));
    s.ang += diff * Math.min(1, dt * 3.2);
    const spd = SIM.SHIP_SPEED * shipNavMul(s, Math.cos(s.ang), Math.sin(s.ang));
    const nx = s.x + Math.cos(s.ang) * spd * dt;
    const ny = s.y + Math.sin(s.ang) * spd * dt;
    shipEdgeReveal(s, nx, ny, dt, 10, false);
    s.x = nx;
    s.y = ny;
  }
  // 长期停靠的船清理（商船卸货后 30s 回收防塞港；远航船 600s 留作海岸风景）
  for (let i = ships.length - 1; i >= 0; i--) {
    const lim = ships[i].trade ? 30 : 600;
    if (ships[i].state === "docked" && world.time - ships[i].dockedAt > lim) ships.splice(i, 1);
  }
}

// 城际海上商船队（v0.9.0）：富余聚落 → 紧缺聚落自动调配粮/木/石/饮品；贴近未点亮海域边缘同样点亮虚空
function tickTradeShips(dt) {
  const ships = world.ships;
  for (const s of ships) {
    if (!s.trade || s.state !== "trading") continue;
    const tx = s.toX + 0.5, ty = s.toY + 0.5;
    const dx = tx - s.x, dy = ty - s.y;
    const d = Math.hypot(dx, dy) || 1;
    const age = world.time - (s.born || 0);
    const aheadX = Math.round(s.x + (dx / d) * 1.6), aheadY = Math.round(s.y + (dy / d) * 1.6);
    const aheadT = tileAt(aheadX, aheadY);
    const hitDestShore = d < 7 && aheadT !== T.VOID && aheadT !== T.DEEP && aheadT !== T.WATER && aheadT !== T.BRIDGE;
    if (d < 2.2 || hitDestShore || age > 220) {
      const dst = world.settlements.find(k => k.name === s.toName && Math.hypot(k.x - s.toX, k.y - s.toY) < 30) ||
                  world.settlements.find(k => k.name === s.toName) || ownerSettle(s.toX, s.toY);
      if (dst && s.cargoItem && s.cargoAmt > 0) {
        ensureStock(dst)[s.cargoItem] = (ensureStock(dst)[s.cargoItem] || 0) + s.cargoAmt;
        jointStockDirty();
        world.tradeCount = (world.tradeCount || 0) + 1;
        const boost = (SIM.TRADE_ARRIVE_MOOD || 6) + (hasHousedRelic("trade") ? 4 : 0);
        if (typeof agents !== "undefined") {
          for (let i = 0; i < agents.length; i++) {
            const a = agents[i];
            if (!a.dead && !a.sick && a.thinkCd < 1000 && ownerSettle(a.x, a.y) === dst) a.mood = Math.min(100, a.mood + boost);
          }
        }
        logMsg(`商船队自「${s.fromName || "远港"}」抵达「${dst.name}」，卸下 ${s.cargoAmt} 份${TRADE_ITEM_CN[s.cargoItem] || s.cargoItem}，港口一片欢腾。`);
        emit("trade-arrive", s);
      }
      s.cargoAmt = 0;
      s.state = "docked";
      s.dockedAt = world.time;
      continue;
    }
    const probeX = Math.round(s.x + Math.cos(s.ang) * 2.5), probeY = Math.round(s.y + Math.sin(s.ang) * 2.5);
    const probeT = tileAt(probeX, probeY);
    if (probeT !== T.VOID && probeT !== T.DEEP && probeT !== T.WATER && probeT !== T.BRIDGE) {
      s.ang += (hash2(probeX + 17, probeY + 53) < 0.5 ? 1 : -1) * 2.2 * dt;
    } else {
      const want = Math.atan2(dy, dx);
      s.ang += Math.atan2(Math.sin(want - s.ang), Math.cos(want - s.ang)) * Math.min(1, dt * 2.6);
    }
    const spd = SIM.SHIP_SPEED * 1.05 * shipNavMul(s, Math.cos(s.ang), Math.sin(s.ang));
    const nx = s.x + Math.cos(s.ang) * spd * dt;
    const ny = s.y + Math.sin(s.ang) * spd * dt;
    shipEdgeReveal(s, nx, ny, dt, 10, false);
    s.x = nx;
    s.y = ny;
    s.dist = (s.dist || 0) + spd * dt;
  }
}

// 渔船：近海捕捞（渔民驾船到鱼点起网，满舱或鱼点枯竭即返航卸货；出港与归航贴边均即时点亮虚空）
function tickFishingBoats(dt) {
  const ships = world.ships;
  for (const s of ships) {
    if (s.state !== "fishing") continue;
    shipEdgeReveal(s, s.x, s.y, dt, 9, false);
    // 无目标 / 满舱 → 返航
    if (!s.target || s.hold >= SIM.BOAT_HOLD_CAP) {
      if (s.hold > 0 && s.hold >= SIM.BOAT_HOLD_CAP && s.sailor) logMsg(`${s.sailor.name} 的渔船满载而归。`);
      s.state = "fishingReturn";
      continue;
    }
    const fk = Math.floor(s.target.x) + "," + Math.floor(s.target.y);
    if ((world.fishStock.get(fk) || 0) <= 0) {
      // 鱼点枯竭：换下一个近海鱼点，无鱼可捕则空舱返航
      const next = pickFishingSpot({ x: s.x, y: s.y });
      if (next) { s.target = next; }
      else {
        s.state = "fishingReturn";
        if (s.sailor) logMsg(`${s.sailor.name} 发现近海鱼群稀少，转舵回港。`);
        continue;
      }
    }
    const dx = s.target.x - s.x, dy = s.target.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 1.2) {
      // 朝鱼点航行；前方近处是陆地则侧向绕行
      const ax = Math.round(s.x + Math.cos(s.ang) * 3), ay = Math.round(s.y + Math.sin(s.ang) * 3);
      const aheadT = tileAt(ax, ay);
      if (aheadT !== T.VOID && aheadT !== T.DEEP && aheadT !== T.WATER && aheadT !== T.BRIDGE) {
        s.ang += (hash2(Math.floor(s.x), Math.floor(s.y)) < 0.5 ? 1 : -1) * 1.8 * dt;
      } else {
        const want = Math.atan2(dy, dx);
        s.ang += Math.atan2(Math.sin(want - s.ang), Math.cos(want - s.ang)) * Math.min(1, dt * 2);
      }
      const spd = SIM.SHIP_SPEED * shipNavMul(s, Math.cos(s.ang), Math.sin(s.ang));   // 洋流顺逆 + 台风 + 灯塔领航
      const nx = s.x + Math.cos(s.ang) * spd * dt;
      const ny = s.y + Math.sin(s.ang) * spd * dt;
      shipEdgeReveal(s, nx, ny, dt, 9, false);
      s.x = nx;
      s.y = ny;
    } else if (!(world.storm && Math.hypot(world.storm.x - s.x, world.storm.y - s.y) < world.storm.r)) {
      // 到点起网：扣鱼群资源，渔获入舱（夏季鱼汛起网加速 ×SEASON_FISH_FAST；台风圈内暂停捕捞）
      s.fishCd -= dt;
      if (s.fishCd <= 0) {
        s.fishCd = SIM.FISHING_INTERVAL * (seasonOf() === "summer" ? (SIM.SEASON_FISH_FAST || 0.8) : 1) * (hasHousedRelic("fish") ? 0.85 : 1);
        catchFish(Math.floor(s.target.x), Math.floor(s.target.y));
        s.hold += SIM.BOAT_FISH_YIELD;
      }
    }
    if (s.sailor) { s.sailor.x = s.x; s.sailor.y = s.y; }
  }
  for (const s of ships) {
    if (s.state !== "fishingReturn") continue;
    const dx = world.store.x - s.x, dy = world.store.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    const spd = SIM.SHIP_SPEED * shipNavMul(s, dx / d, dy / d);   // 洋流顺逆 + 台风 + 灯塔领航（渔船归航）
    const nx = s.x + (dx / d) * spd * dt, ny = s.y + (dy / d) * spd * dt;
    shipEdgeReveal(s, nx, ny, dt, 9, false);
    const rx = Math.floor(nx), ry = Math.floor(ny);
    const aheadT = tileAt(rx, ry);
    if (walkable(rx, ry) && aheadT !== T.WATER && aheadT !== T.DEEP && aheadT !== T.BRIDGE) {
      // 靠岸卸货：渔获就地入粮池，渔民下船休整（渔船停靠码头，由常规清理回收）
      s.state = "docked"; s.dockedAt = world.time;
      if (s.sailor) {
        s.sailor.x = rx + 0.5; s.sailor.y = ry + 0.5;
        s.sailor.state = "idle"; s.sailor.voyaging = false;
        if (s.hold > 0) { ensureStock(ownerSettle(s.x, s.y)).food += s.hold; logMsg(`渔船回港，${s.hold} 粮渔获入库。`); s.hold = 0; }
        s.sailor.boatRestT = world.time + 30;   // 渔民休整后才再出港
      }
      continue;
    }
    s.x = nx; s.y = ny;
    if (s.sailor) { s.sailor.x = s.x; s.sailor.y = s.y; }
  }
}

// 采石场/沙场产出（sim 每秒调用一次）：不可再生资源的稳定获取渠道
function quarryTick() {
  if (world.time % 60 > 1) return;
  for (const q of world.quarries) {
    const s = nearestSettlement(q.x, q.y);
    if (s) ensureStock(s).stone += 4;
  }
  for (const p of world.sandpits) {
    const s = nearestSettlement(p.x, p.y);
    if (s) ensureStock(s).sand += 3;
  }
}

// 河流刻蚀：从岛上山地出发，蜿蜒流向海（沿途草地/森林变水域，山体被冲开）
// 每座岛只刻蚀一次；河中偶有鱼群；沿岸冲积沙滩成为沙土采集点
function carveRiver(isl) {
  if (isl.riverDone) return;
  isl.riverDone = true;
  world.rivers = world.rivers || new Set();   // 惰性初始化：河流水格登记表（主岛与发现岛都经此函数，天然全覆盖）
  let x = Math.round(isl.x + randRange(-isl.r / 2, isl.r / 2));
  let y = Math.round(isl.y + randRange(-isl.r / 2, isl.r / 2));
  let ang = rand() * Math.PI * 2;
  const steps = Math.round(isl.r * 2.5);
  let carved = 0;
  for (let i = 0; i < steps; i++) {
    const t = tileAt(x, y);
    if (t === T.DEEP || t === T.WATER || t === T.BRIDGE) break;   // 入海
    if (t !== T.VOID) {
      setTile(x, y, T.WATER);
      world.rivers.add(x + "," + y);   // 登记被刻蚀为水的格（河流查询/灌溉判定用）
      if (hash2(x + 31, y + 97) < 0.08) world.fishStock.set(x + "," + y, 3);
      // 河岸冲积沙滩
      for (const p of neighborsOf(x, y)) {
        if (tileAt(p.x, p.y) === T.GRASS && hash2(p.x + 5, p.y + 9) < 0.5) setTile(p.x, p.y, T.SAND);
      }
      carved++;
    }
    ang += (rand() - 0.5) * 1.1;   // 蜿蜒
    x += Math.round(Math.cos(ang));
    y += Math.round(Math.sin(ang));
    if (!inWorld(x, y)) break;
  }
  if (carved > 4) logMsg(`勘探发现一条河流蜿蜒穿过「${isl.name || "岛屿"}」，河岸沙土丰厚。`);
}

// 远洋海床水深采样（v0.13.0：零 rand 确定性噪声——深海航槽间自然分布琉璃浅滩与远海鱼群，不再整片死板纯深海）
function _farSeaTile(x, y) {
  const N = world.noise;
  if (N && N.fbm(x * 0.055 + 31.7, y * 0.055 + 73.1, 3) > 0.62) {
    if (hash2(x + 555, y + 777) < 0.016) world.fishStock.set(x + "," + y, 3);
    return T.WATER;
  }
  return T.DEEP;
}

// 无陆地影响格的落格规则（点亮永久不黑回）
function settleFarTile(c, i, x, y, reveal, litTest, wasGen) {
  if (reveal) {
    // 点亮只作用于虚空（未生成格）：已生成的地形/造物绝不被海域覆盖
    if (c.tiles[i] === T.VOID && (!litTest || litTest(x, y))) {
      c.tiles[i] = _farSeaTile(x, y);
      world.litCells.add(x + "," + y);
    }
    // 非 VOID 或斑块外：保持原状（虚空留给未来探索）
  } else if (!wasGen) {
    c.tiles[i] = T.VOID;                       // 首次视口生成：未探索虚空
  } else if (world.litCells.has(x + "," + y)) {
    // v0.6.18 接缝修复：重算恢复点亮也只作用于 VOID——绝不覆盖已建桥/造物或已演化深浅海
    if (c.tiles[i] === T.VOID) c.tiles[i] = _farSeaTile(x, y);
  }
}

// 居民/船只探索点亮：把目标区域一块随机大小、边界自然的连续斑块显形（多层次海床 + 星罗群岛 + 点亮保底成岛）
// v0.9.1 连通性保证：光滑极坐标谐波星形域严格保证单次点亮 100% 4-连通；
// v0.13.0 群岛保底：在首次改写 VOID 前先统计新揭示虚空质心，若开阔新海域未命中网格岛且距既有岛缘留有航道，
// 则零 rand 确定性在前沿生成新岛屿，彻底杜绝「点亮大片虚空全是海」
function revealArea(cx, cy, r) {
  cx = Math.round(cx); cy = Math.round(cy);
  r = Math.max(4, r);
  const pr = r * (0.78 + rand() * 0.44);
  const wobRaw = 2.5 + rand() * 4;
  const ph = rand() * Math.PI * 2;
  const stretch = 0.88 + rand() * 0.24;   // 椭圆长短轴偏心 [0.88, 1.12]
  const wob = Math.min(wobRaw * 0.45, pr * 0.045);
  const litTest = (x, y) => {
    const dx = x - cx, dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d <= 2.2) return true;
    const ang = Math.atan2(dy, dx);
    const edge = pr + wob * (
      Math.sin(ang * 3 + ph) +
      Math.sin(ang * 5 + ph * 1.7) * 0.5 +
      Math.sin(ang * 7 - ph * 1.3) * 0.18
    );
    return d <= edge * (1 + Math.cos(ang - ph) * (stretch - 1));
  };
  const pad = Math.ceil(pr * 1.16 + wob * 2 + 4);
  const discovered = collectDiscoveries(cx - pad, cy - pad, cx + pad, cy + pad, litTest);
  if (!discovered.length && r >= (SIM.REVEAL_ISLAND_MIN_R || 9)) {
    const scanR = Math.ceil(pr + wob + 1);
    let newlyLit = 0, sx = 0, sy = 0;
    for (let y = cy - scanR; y <= cy + scanR; y++) {
      for (let x = cx - scanR; x <= cx + scanR; x++) {
        if (tileAt(x, y) === T.VOID && litTest(x, y)) {
          newlyLit++; sx += x; sy += y;
        }
      }
    }
    if (newlyLit >= (SIM.REVEAL_ISLAND_MIN_LIT || 40)) {
      const fx = Math.round(sx / newlyLit), fy = Math.round(sy / newlyLit);
      const irRad = 5.2 + hash2(fx * 131 + 17, fy * 197 + 29) * 3.6;
      if (!world.islands.some(o => Math.hypot(o.x - fx, o.y - fy) < o.r + irRad + 9)) {
        const bonus = { x: fx, y: fy, r: irRad, claimed: false };
        world.islands.push(bonus);
        discovered.push(bonus);
        logThrottled("探险队在新点亮的远洋深处发现了新的岛屿！", 12);
      }
    }
  }
  generateRegion(cx - pad, cy - pad, cx + pad, cy + pad, true, true, litTest);
  // 发现岛显现：点亮范围 = 探索斑块 ∪ 光滑岛缘海圆 ∪ 中心至岛心的胶囊走廊——确保 100% 4-连通且岛体完整显形后再激活生态
  for (const isl of discovered) {
    const ir = Math.ceil(isl.r) + 9;
    const islTest = (x, y) => {
      const dx = x - isl.x, dy = y - isl.y, d = Math.hypot(dx, dy);
      if (d <= ir - 2) return true;
      const ang = Math.atan2(dy, dx);
      return d <= ir + Math.sin(ang * 3 + isl.x * 0.7) * 1.1 + Math.sin(ang * 5 - isl.y * 0.5) * 0.5;
    };
    const bridgeTest = (x, y) => pointSegDist(x, y, cx, cy, isl.x, isl.y) <= 6.5;
    const combined = (x, y) => litTest(x, y) || islTest(x, y) || bridgeTest(x, y);
    generateRegion(
      Math.floor(Math.min(cx - 8, isl.x - ir - 3)),
      Math.floor(Math.min(cy - 8, isl.y - ir - 3)),
      Math.ceil(Math.max(cx + 8, isl.x + ir + 3)),
      Math.ceil(Math.max(cy + 8, isl.y + ir + 3)),
      true, true, combined
    );
    emit("discovery", isl);
  }
}

// 开疆航线与目标岛连通点亮（v0.9.1：零 rand 消耗，用光滑极坐标岛缘 + 光滑胶囊海域走廊把新定居点与母港连成一体）
function revealIslandAndCorridor(sx0, sy0, nx, ny, rad) {
  const ir = Math.ceil(rad) + 9;
  const vx = nx - sx0, vy = ny - sy0;
  const segLen = Math.hypot(vx, vy) || 1;
  const litTest = (x, y) => {
    const dx = x - nx, dy = y - ny, d = Math.hypot(dx, dy);
    if (d <= ir - 2) return true;
    const ang = Math.atan2(dy, dx);
    if (d <= ir + Math.sin(ang * 3 + nx * 0.37) * 1.1 + Math.sin(ang * 5 - ny * 0.53) * 0.5) return true;
    const t = Math.max(0, Math.min(1, ((x - sx0) * vx + (y - sy0) * vy) / (segLen * segLen)));
    const px = sx0 + vx * t, py = sy0 + vy * t;
    const distSeg = Math.hypot(x - px, y - py);
    const w = 7.5 + Math.sin(t * segLen * 0.18 + 1.1) * 1.0 + Math.sin(t * segLen * 0.31 - 0.6) * 0.45;
    return distSeg <= w;
  };
  const pad = ir + 4;
  generateRegion(
    Math.floor(Math.min(sx0, nx) - pad),
    Math.floor(Math.min(sy0, ny) - pad),
    Math.ceil(Math.max(sx0, nx) + pad),
    Math.ceil(Math.max(sy0, ny) + pad),
    true, true, litTest
  );
}

// 生成 + 揭示（视口外扩预创建 chunk 兼容入口：不越权点亮未知岛屿）
function generateAndReveal(x0, y0, x1, y1, noDiscover) {
  const discovered = generateRegion(x0, y0, x1, y1, noDiscover);
  for (const d of discovered) {
    generateRegion(
      Math.floor(d.x - d.r - 10), Math.floor(d.y - d.r - 10),
      Math.ceil(d.x + d.r + 10), Math.ceil(d.y + d.r + 10), true
    );
  }
  return discovered;
}

// 探索队列：视口触及的未生成 chunk 先入队，逐帧散开（探索有过程感，虚空可见）
const _exploreQueue = [];
const _queued = new Set();

function ensureChunksFor(x0, y0, x1, y1) {
  const cx0 = x0 >> 5, cy0 = y0 >> 5, cx1 = x1 >> 5, cy1 = y1 >> 5;
  for (let cy = cy0; cy <= cy1; cy++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const k = chunkKey(cx, cy);
      const c = world.chunks.get(k);
      if (c && c.gen) continue;
      if (!_queued.has(k)) { _queued.add(k); _exploreQueue.push({ cx, cy }); }
    }
  }
  processExplore(3);   // 每帧最多点亮 3 个 chunk
}

function processExplore(budget) {
  let discovered = [];
  while (budget-- > 0 && _exploreQueue.length) {
    const { cx, cy } = _exploreQueue.shift();
    _queued.delete(chunkKey(cx, cy));
    const c = world.chunks.get(chunkKey(cx, cy));
    if (c && c.gen) continue;
    discovered = discovered.concat(
      generateRegion(cx * CHUNK, cy * CHUNK, cx * CHUNK + CHUNK - 1, cy * CHUNK + CHUNK - 1, true)
    );
  }
  // 新发现的岛屿：强制重算周边 bounding，把旧虚空改造成岛与海域
  for (const d of discovered) {
    generateRegion(
      Math.floor(d.x - d.r - 10), Math.floor(d.y - d.r - 10),
      Math.ceil(d.x + d.r + 10), Math.ceil(d.y + d.r + 10), true
    );
  }
}

// ---- 初始生成：主岛在原点，2~6 座未知无人岛环布四周（隐于虚空，待探索/开疆点亮） ----
function genWorld(seed) {
  world.seed = seed || 1;   // v0.7.0 存档：记录生成种子（saveExport 序列化，读档经 genWorld(data.seed) 重建骨架）
  world.noise = makeNoise(seed || 1);
  _jsCache.t = -1;   // 新世界：联合库存缓存失效
  world.time = 0;
  world.timeOfDay = 0.3;
  world.era = 0;
  world.expansions = 0;
  world.birthSeq = 0;
  world.zonesVersion = 0;
  world.jobIdle = {};
  world.chunks = new Map();
  world.islands = [];
  world.settlements = [];
  world.houses = [];
  world.farms = [];
  world.foundGrid = new Set();
  world.litCells = new Set();
  world.ponds = new Set();
  world.mushrooms = new Set();
  world.parks = [];
  world.interBridges = new Set();
  world.bridges = [];
  world.rivers = new Set();
  world.lastBridgeHead = null;
  world.lastBridgeDir = null;
  world.berryStock = new Map();
  world.fishStock = new Map();
  world.pastures = [];
  world.docks = [];
  world.ships = [];
  world.caves = [];
  world.quarries = [];
  world.sandpits = [];
  world.bonfires = [];
  world.lighthouses = [];
  world.windmills = [];
  world.observatories = [];
  world.academies = [];
  world.monuments = [];
  world.hotsprings = [];
  world.ruins = [];
  world.museums = [];
  world.relics = [];
  world.surveyCount = 0;
  world.markets = [];
  world.mirage = null;
  world.mirageNext = 90;
  world.epics = [];
  world.tradeCount = 0;
  world.festivalCount = 0;
  world.maxGen = 1;
  world.seaSiltCount = 0;
  world.seaScourCount = 0;
  world.humanShoalCount = 0;
  world.humanDredgeCount = 0;
  world.seaFlashes = [];
  world.history = [];
  world.logs = [];
  world.logSeq = 0;
  world.meteor = null; world.meteorNext = 0; world.storm = null;   // 天象/天气随世界重置
  world.rain = null; world.rainNext = 60;
  world.rainbow = null; world.aurora = null; world.auroraNext = 0;
  world.festival = null; world.festivalTag = "";
  _exploreQueue.length = 0; _queued.clear();
  if (typeof tasks !== "undefined" && tasks.list) tasks.list.length = 0;
  if (typeof simResetTimers === "function") simResetTimers(0);
  if (typeof agentResetCaches === "function") agentResetCaches();
  // 种群随世界重置（v0.6.18 接缝修复）：creatures/agents 是模块级数组，同进程多次 simInit 清空防残留
  creatures.length = 0;
  agents.length = 0;

  world.islands.push({ x: 0, y: 0, r: 14, claimed: true });
  const islN = 2 + randInt(0, 4);   // 初始 2~6 座无人岛（总岛数 3~7 随机）
  for (let i = 0; i < islN; i++) {
    const a = (i / 5) * Math.PI * 2 + rand() * 0.6;
    const d = 28 + rand() * 8;
    world.islands.push({
      x: Math.round(Math.cos(a) * d),
      y: Math.round(Math.sin(a) * d),
      r: 10 + rand() * 5,
      claimed: false,
    });
  }

  // 开局点亮主岛及其近海自然海湾（零 rand 确定性星形域，确保初始地图为单一 4-连通块，外围未知岛隐于虚空）
  const initLit = (x, y) => {
    const d = Math.hypot(x, y);
    if (d <= 22) return true;
    const ang = Math.atan2(y, x);
    return d <= 25.5 + Math.sin(ang * 3 + 0.7) * 1.2 + Math.sin(ang * 5 + 1.9) * 0.6 + Math.sin(ang * 7 - 0.8) * 0.25;
  };
  generateRegion(-30, -30, 30, 30, true, true, initLit);
  world.active = { x0: -26, y0: -26, x1: 26, y1: 26 };

  const sc = findSpot(0, 0, 0, 5, T.GRASS) || { x: 0, y: 0 };
  world.store = { x: sc.x, y: sc.y };
  setTile(sc.x, sc.y, T.HOUSE);
  world.houses.push({ x: sc.x, y: sc.y, granary: true });
  world.settlements.push({ x: sc.x, y: sc.y, name: pickName(true), level: 0, stock: { wood: 40, stone: 15, sand: 30 } });

  for (let i = 0; i < 3; i++) {
    const s = findSpot(sc.x, sc.y, 3, 10, T.GRASS);
    if (s) { setTile(s.x, s.y, T.HOUSE); world.houses.push({ x: s.x, y: s.y }); }
  }
  logMsg(`先民在世界原点「${world.settlements[0].name}」登陆定居，粮仓落成。`);
  recordEpic("founding", "🏝", "先民登陆立基", `十二名先民在原点「${world.settlements[0].name}」筑起首座粮仓与茅舍。`, sc.x, sc.y);
}

const _NAME1 = ["临", "青", "沧", "月", "枫", "云", "石", "南", "白", "金", "岚", "汀"];
const _NAME2 = ["溪", "屿", "港", "湾", "崖", "林", "岩", "川", "沙", "浦"];
// 地名查重：聚落名与已命名岛屿都在同一命名空间（基础名不重复）；
// 两字池（120）用尽自动升级三字（1200），再耗尽走编号兜底——无限扩张不会死循环
function pickName(main) {
  const used = new Set();
  for (const s of world.settlements) used.add(s.name.replace(/城$/, ""));
  for (const o of world.islands) if (o.name) used.add(o.name);
  for (let i = 0; i < 200; i++) {
    const a = _NAME1[randInt(0, _NAME1.length - 1)], b = _NAME2[randInt(0, _NAME2.length - 1)];
    let n = a + b;
    if (used.has(n)) n = a + b + _NAME2[randInt(0, _NAME2.length - 1)];   // 直接升级三字
    if (!used.has(n)) return main ? n + "城" : n;
  }
  let k = used.size;
  while (used.has("新地" + k)) k++;
  return main ? "新地城" + k : "新地" + k;
}

// 在 (cx,cy) 附近 [rMin,rMax] 范围随机找一个 want 类型、周围干净的格子
function findSpot(cx, cy, rMin, rMax, want, around) {
  for (let i = 0; i < 150; i++) {
    const a = rand() * Math.PI * 2;
    const r = rMin + rand() * (rMax - rMin);
    const x = Math.round(cx + Math.cos(a) * r);
    const y = Math.round(cy + Math.sin(a) * r);
    if (tileAt(x, y) !== want) continue;
    if (nearAny(x, y, around || [T.HOUSE, T.FARM, T.SITE], 2)) continue;
    return { x, y };
  }
  return null;
}

// 设施聚簇：从基准设施 ref 逐圈向外（确定性，紧贴扩展）找 want 类型格
// 房屋传 rMin=2（房间留 1 格走道），农田传 rMin=1（田可紧贴连片）；跨聚落天然不聚集（逐圈局部性）
// exclude: 已规划占位（"x,y" 集合），同批多栋外扩时防撞位；want=GRASS 天然不与建筑/工地叠格，无需 around 排除
function expandSpot(ref, rMin, maxR, want, exclude) {
  for (let r = rMin; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;   // 只扫当前圈
        const x = ref.x + dx, y = ref.y + dy;
        if (exclude && exclude.has(x + "," + y)) continue;
        if (tileAt(x, y) !== want) continue;
        return { x, y };
      }
    }
  }
  return null;
}

function nearAny(x, y, types, r) {
  const n = types.length;
  if (n === 1) {
    const t0 = types[0];
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++)
        if (tileAt(x + dx, y + dy) === t0) return true;
    return false;
  }
  if (n === 2) {
    const t0 = types[0], t1 = types[1];
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const t = tileAt(x + dx, y + dy);
        if (t === t0 || t === t1) return true;
      }
    return false;
  }
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++)
      if (types.includes(tileAt(x + dx, y + dy))) return true;
  return false;
}

// ---- 世界扩张：优先渡海激活无人岛；没有就向远海造新岛 ----
function expand() {
  if (world.islands.length >= 500) return;   // 防极端内存保护，实际无限扩张
  world.expansions++;
  const acx = (world.active.x0 + world.active.x1) / 2;
  const acy = (world.active.y0 + world.active.y1) / 2;
  const sx0 = world.store.x, sy0 = world.store.y;

  let nx, ny, d, targetR;
  const unclaimed = world.islands.filter(o => !o.claimed);
  if (unclaimed.length) {
    unclaimed.sort((a, b) =>
      (Math.abs(a.x - acx) + Math.abs(a.y - acy)) - (Math.abs(b.x - acx) + Math.abs(b.y - acy)));
    const target = unclaimed[0];
    target.claimed = true;
    nx = Math.floor(target.x); ny = Math.floor(target.y);
    targetR = target.r;
    d = { name: pickIslandName(target) };
  } else {
    // 在岛群外缘随机方向造新岛，与既有岛保持距离
    let sx = 0, sy = 0, maxD = 0;
    for (const o of world.islands) { sx += o.x; sy += o.y; }
    sx /= world.islands.length; sy /= world.islands.length;
    for (const o of world.islands) maxD = Math.max(maxD, Math.hypot(o.x - sx, o.y - sy));
    nx = ny = 0;
    for (let tries = 0; tries < 20; tries++) {
      const a = rand() * Math.PI * 2;
      const dist = maxD + 35 + rand() * 25;
      const cx2 = Math.round(sx + Math.cos(a) * dist), cy2 = Math.round(sy + Math.sin(a) * dist);
      if (world.islands.every(o => Math.hypot(o.x - cx2, o.y - cy2) > 50)) { nx = cx2; ny = cy2; break; }
    }
    if (nx === 0 && ny === 0) { world.expansions--; return; }
    const r = 14 + randInt(0, 5);
    targetR = r;
    world.islands.push({ x: nx, y: ny, r, claimed: true });
    d = { name: pickName(false) };
  }

  // 点亮目标岛屿及主仓 → 新区的渡海走廊，确保新开辟疆域与母港地图无缝相连（无虚空断档）
  revealIslandAndCorridor(sx0, sy0, nx, ny, targetR);

  // 更新开发包围盒
  world.active.x0 = Math.min(world.active.x0, nx - 25);
  world.active.y0 = Math.min(world.active.y0, ny - 25);
  world.active.x1 = Math.max(world.active.x1, nx + 25);
  world.active.y1 = Math.max(world.active.y1, ny + 25);

  // 航线工程：主城 → 新区，1 格宽细长走廊线（细木桥跨水、开凿穿山——不再铺宽条带/菱形沙块）。
  const steps = Math.max(1, Math.max(Math.abs(nx - sx0), Math.abs(ny - sy0)));
  const dxs = (nx - sx0) / steps, dys = (ny - sy0) / steps;
  let bridges = 0, fills = 0, digs = 0;
  const seen = new Set();
  const addWork = (x, y, i) => {
    if (seen.has(x + "|" + y)) return;
    seen.add(x + "|" + y);
    const t = tileAt(x, y);
    // 跨水段不预置桥：工人的 goTo 被水挡住时动态立项（blocked 必邻工人所站格，首格必可达），
    // 完工后沿 corridor 链式续立到对岸
    if (t === T.WATER || t === T.DEEP) { bridges++; }
    else if (t === T.TREE || t === T.BAMBOO || t === T.MOUNTAIN) { tasksAdd({ type: "DIG", x, y }); digs++; }
  };
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(sx0 + dxs * i), y = Math.round(sy0 + dys * i);
    addWork(x, y, i);
    if (i % 7 === 0 && tileAt(x, y) === T.GRASS) {
      const roadSettle = nearestSettlement(x, y);
      if (roadSettle) {
        const stock = ensureStock(roadSettle);
        if (stock.stone >= 1) { stock.stone -= 1; setTile(x, y, T.PATH); }
      }
    }
  }

  // 新区配套：粮仓直接落成 + 预置建房/开荒任务，注册新聚落
  const g = findSpot(nx, ny, 2, 10, T.GRASS);
  if (g) {
    setTile(g.x, g.y, T.HOUSE);
    world.houses.push({ x: g.x, y: g.y, granary: true });
    world.settlements.push({ x: g.x, y: g.y, name: d.name, level: 0, stock: { wood: 15, stone: 5, sand: 10 } });
    logMsg(`渡海开辟「${d.name}」，粮仓落成，聚落注册。`);
  } else {
    logMsg(`渡海开辟${d.name}，先民登岛勘察。`);
  }
  // 新区预置：房与田围绕本区粮仓聚簇成村（确定性外扩 + 占位防撞；田链式锚定前一块，连片生长）
  const planned = new Set();
  if (g) planned.add(g.x + "," + g.y);
  for (let i = 0; i < 3; i++) {
    const s = (g && expandSpot(g, 2, 8, T.GRASS, planned)) || findSpot(nx, ny, 3, 13, T.GRASS);
    if (s) {
      tasksAdd({ type: "BUILD", x: s.x, y: s.y });
      planned.add(s.x + "," + s.y);
    }
  }
  let lastFarm = null;
  for (let i = 0; i < 2; i++) {
    const refF = lastFarm || g;
    const s = (refF && expandSpot(refF, 1, 8, T.GRASS, planned)) || findSpot(nx, ny, 3, 13, T.GRASS);
    if (s) {
      tasksAdd({ type: "FARM", x: s.x, y: s.y });
      planned.add(s.x + "," + s.y);
      lastFarm = s;
    }
  }


  logMsg(`国土工程：航线上需架桥 ${bridges} 座、填海 ${fills} 处、开山伐林 ${digs} 处（航线已纳入疆域图）。`);
  populateIslandCreatures(nx, ny, 16);   // 新岛屿也有野生动物
  trySpawnIslandRuin({ x: nx, y: ny, r: targetR || 12, name: d && d.name });
  emit("expand");
}

function pickIslandName(o) {
  if (o.name && !world.settlements.some(s => s.name === o.name)) return o.name;   // 探索者已命名且未重名的岛沿用其名
  const s = world.settlements.find(s => Math.hypot(s.x - o.x, s.y - o.y) <= o.r + 2);
  if (s && !world.settlements.some(k => k !== s && k.name === s.name)) return s.name;
  return pickName(false);
}

// 浆果/果树/鱼群再生（sim 每秒调用一次）
function berryTick() {
  if (world.time % 60 > 1) return;   // 粗粒度：每 60 sim 秒再生一轮
  // 气候因子（v0.6.15）：雪原 ×SNOW_BERRY、旱带 ×DROUGHT_BERRY——按再生格气候以概率折算
  //（格子再生是整份跳变，速率乘因子落成「本轮以因子概率 +1」，期望速率同乘）
  for (const [k, v] of world.berryStock) {
    if (v >= SIM.BERRY_STOCK) continue;
    const [x, y] = k.split(",").map(Number);
    const cl = climateAt(x, y);
    const f = cl === "snow" ? SIM.CLIMATE.SNOW_BERRY : cl === "drought" ? SIM.CLIMATE.DROUGHT_BERRY : 1;
    if (f >= 1 || rand() < f) world.berryStock.set(k, v + 1);
  }
  for (const [k, v] of world.fishStock) if (v < 3) world.fishStock.set(k, v + 1);
}

// 采集一份果量（返回是否成功）
function gatherBerry(x, y) {
  const k = x + "," + y;
  const v = world.berryStock.get(k) || 0;
  if (v <= 0) return false;
  world.berryStock.set(k, v - 1);
  return true;
}

// 捕一条鱼
function catchFish(x, y) {
  const k = x + "," + y;
  const v = world.fishStock.get(k) || 0;
  if (v <= 0) return false;
  world.fishStock.set(k, v - 1);
  return true;
}

// 选一个离锚点最近的仍有鱼的近海鱼点（渔船目标）
function pickFishingSpot(near) {
  let best = null, bd = 1e9;
  for (const [k, v] of world.fishStock) {
    if (v <= 0) continue;
    const [x, y] = k.split(",").map(Number);
    const d = Math.abs(x - near.x) + Math.abs(y - near.y);
    if (d < bd) { bd = d; best = { x: x + 0.5, y: y + 0.5 }; }
  }
  return best;
}

// 距离 (x,y) 最近的聚落（资源产出/消耗的归属方）
function nearestSettlement(x, y) {
  let best = null, bd = 1e9;
  for (const s of world.settlements) {
    const d = Math.abs(s.x - x) + Math.abs(s.y - y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// 聚落资源库存（wood/stone/sand/food + 饮品链 water/juice/beer/coffee/beans——粮食城市内共享，不是全图共享池）
function ensureStock(s) {
  if (!s.stock) s.stock = { wood: 0, stone: 0, sand: 0, food: 0, water: 0, juice: 0, beer: 0, coffee: 0, beans: 0 };
  // 旧聚落/字面量库存兼容：缺失字段统一补 0（含原有 food 兜底语义）
  for (const k of ["wood", "stone", "sand", "food", "water", "juice", "beer", "coffee", "beans"]) {
    if (s.stock[k] === undefined) s.stock[k] = 0;
  }
  return s.stock;
}
// 无半径最近的归属聚落（田/牧场/粮食产出的归属方；nearestSettlement 有 SETTLEMENT_RADIUS 上限不适用）
function ownerSettle(x, y) {
  let best = null, bd = 1e9;
  for (const s of world.settlements) {
    const d = Math.abs(s.x - x) + Math.abs(s.y - y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// 池塘选址：三级优先——①邻水格（贴着海/河/塘连片）②近水缘（3 格内有水）③纯内陆兜底
// anchor 为需求点（农田/聚落），maxR 限定寻找范围；一切以"塘连塘成湖，不零散"为纲
function findPondSpot(anchor, maxR) {
  // ① 邻水：anchor 附近逐圈找「GRASS 且 4 邻含水」
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = anchor.x + dx, y = anchor.y + dy;
      if (tileAt(x, y) !== T.GRASS || !walkable(x, y)) continue;
      if (nearAny(x, y, [T.HOUSE, T.SITE], 1)) continue;
      if (neighborsOf(x, y).some(p => tileAt(p.x, p.y) === T.WATER || tileAt(p.x, p.y) === T.DEEP)) return { x, y };
    }
  }
  // ② 近水缘：GRASS 且 3 格内有水（半连片）
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = anchor.x + dx, y = anchor.y + dy;
      if (tileAt(x, y) !== T.GRASS || !walkable(x, y)) continue;
      if (nearAny(x, y, [T.HOUSE, T.SITE], 1)) continue;
      if (nearAny(x, y, [T.WATER, T.DEEP], 3)) return { x, y };
    }
  }
  // ③ 纯内陆兜底：anchor 旁任意干净草地
  return findSpot(anchor.x, anchor.y, 2, Math.max(5, maxR), T.GRASS, [T.HOUSE, T.SITE]);
}
// 全域存粮总和（HUD/规划/告警的全局视角指标；实际进食只消耗所在城市库存）
function totalFood() {
  return world.settlements.reduce((sum, s) => sum + (s.stock ? s.stock.food || 0 : 0), 0);
}

// 联合库存：国家级工程（架桥/造陆）跨聚落汇总与扣费
// 缓存：每 sim 秒刷新一次快照（tasksTake 等高频调用共享），扣减后强制失效
let _jsCache = { t: -1, wood: 0, stone: 0, sand: 0 };
function jointStock(res) {
  const sec = world.time | 0;
  if (_jsCache.t !== sec) {
    _jsCache = { t: sec };
    for (const r of ["wood", "stone", "sand"]) {
      _jsCache[r] = world.settlements.reduce((sum, s) => sum + (s.stock ? s.stock[r] || 0 : 0), 0);
    }
  }
  return _jsCache[res] || 0;
}
// 外部直接修改 settlement.stock 后调用（缓存以 sim 秒为桶，步进外的写入不会自动失效）
function jointStockDirty() { _jsCache.t = -1; }
function jointConsume(res, n) {
  _jsCache.t = -1;   // 扣减后失效缓存
  for (const s of world.settlements) {
    const st = ensureStock(s);
    const take = Math.min(st[res] || 0, n);
    if (take > 0) { st[res] -= take; n -= take; }
    if (n <= 0) return;
  }
}

// ---- tile 改造：按任务类型决定成果 ----
function workTile(task, amount) {
  const x = task.x, y = task.y;
  const c = chunkAtFast(x >> 5, y >> 5);
  if (!c || !c.gen) return false;
  const t = c.tiles[cIdx(x, y)];
  const meta = TILE_META[t];
  let hpMax, target;
  if (task.type === "DIG" && meta.diggable) { hpMax = meta.hp; target = meta.digTo; }
  else if (task.type === "FILL" && meta.fillable) { hpMax = meta.hp; target = meta.fillTo; }
  else if (task.type === "BRIDGE" && meta.bridgeable) { hpMax = SIM.BRIDGE_HP; target = T.BRIDGE; }
  else return false;

  const i = cIdx(x, y);
  if (c.hp[i] <= 0) c.hp[i] = hpMax;
  c.hp[i] -= amount;
  if (c.hp[i] <= 0) {
    const was = t;   // 改造前 tile：tasksFinish 依赖它判产出（完工后 setTile 已改写，不能重读）
    setTile(x, y, target);
    return { done: true, was };
  }
  return false;
}
