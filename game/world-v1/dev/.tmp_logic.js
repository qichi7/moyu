"use strict";
// ============ 事件总线：逻辑层发事件，表现层订阅 ============
// 逻辑层不依赖音频/DOM（headless 测试可跑）；未注册监听时 emit 是 no-op

const _listeners = {};

function onEvent(name, fn) {
  (_listeners[name] = _listeners[name] || []).push(fn);
}

function emit(name, data) {
  const l = _listeners[name];
  if (l) for (const f of l) f(data);
}


"use strict";
// ============ 小世界 v1.1.1 · 无格生境（纯连续空间无网格配置与核心类型表） ============
// 注意：v1.x 彻底废除 tile 方形网格——T 枚举仅作为 sprites.js 程序化像素精灵图集的造型标识符复用。

const BUILD_ID = "v1.1.1";

const T = {
  VOID: 0, DEEP: 1, WATER: 2, SAND: 3, GRASS: 4, TREE: 5,
  MOUNTAIN: 6, FARM: 7, HOUSE: 8, PATH: 9, SITE: 10, BRIDGE: 11,
  BERRY: 12, FRUIT: 13, PASTURE: 14, CAVE: 15, CLIFF: 16, FENCE: 17,
  QUARRY: 18, SANDPIT: 19, DOCK: 20,
  WELL: 21, BREWERY: 22, PRESS: 23, ROASTERY: 24,
  BAMBOO: 25, MUSHROOM: 26, MOONBLOOM: 27,
  PAVILION: 28, THEATER: 29, ARENA: 30,
  PARK_GATE: 31, FERRIS: 32, CAROUSEL: 33, COASTER: 34, PIER: 35,
  GATE: 36, BONFIRE: 37, LIGHTHOUSE: 38, WINDMILL: 39, OBSERVATORY: 40,
  ACADEMY: 41, MONUMENT: 42, HOTSPRING: 43, RUIN: 44, MUSEUM: 45, MARKET: 46,
};

const TILE_META = {
  [T.VOID]: { name: "未探星渊", color: "#070b14" },
  [T.DEEP]: { name: "沧溟深海", color: "#0f3760" },
  [T.WATER]: { name: "琉璃浅湾", color: "#1e6aa8" },
  [T.SAND]: { name: "金瑚海滩", color: "#dec992" },
  [T.GRASS]: { name: "芳草平畴", color: "#58994e" },
  [T.TREE]: { name: "乔木林莽", color: "#2c6634" },
  [T.MOUNTAIN]: { name: "巍峨雪岭", color: "#768090" },
  [T.FARM]: { name: "有机田畴", color: "#9eb84c" },
  [T.HOUSE]: { name: "居舍", color: "#b85c38" },
  [T.PATH]: { name: "渴望曲径", color: "#c2b194" },
  [T.SITE]: { name: "营造工地", color: "#d2c295" },
  [T.BRIDGE]: { name: "跨海拱桥", color: "#b5834d" },
  [T.BERRY]: { name: "浆果灌丛", color: "#3d7438" },
  [T.FRUIT]: { name: "野果林", color: "#48833c" },
  [T.PASTURE]: { name: "多边围牧场", color: "#a49660" },
  [T.CAVE]: { name: "富矿岩洞", color: "#303340" },
  [T.CLIFF]: { name: "层理断崖", color: "#5f6876" },
  [T.FENCE]: { name: "木栏", color: "#825f32" },
  [T.QUARRY]: { name: "山麓石场", color: "#91897d" },
  [T.SANDPIT]: { name: "河湾沙场", color: "#e0cf98" },
  [T.DOCK]: { name: "临海栈桥码头", color: "#947146" },
  [T.WELL]: { name: "青石水井", color: "#8f9ca8" },
  [T.BREWERY]: { name: "麦酒坊", color: "#7a4a3a" },
  [T.PRESS]: { name: "鲜果压榨坊", color: "#6a7a4a" },
  [T.ROASTERY]: { name: "咖啡烘焙坊", color: "#5a4a3a" },
  [T.BAMBOO]: { name: "翠竹丛", color: "#3f7a3f" },
  [T.MUSHROOM]: { name: "苔木双菌", color: "#c9a37a" },
  [T.MOONBLOOM]: { name: "星蕊月光莲", color: "#aebfe4" },
  [T.PAVILION]: { name: "飞檐凉亭", color: "#b0554a" },
  [T.THEATER]: { name: "彩灯古戏台", color: "#a06048" },
  [T.ARENA]: { name: "拱券斗兽场", color: "#b0a088" },
  [T.PARK_GATE]: { name: "游乐园门楼", color: "#d0885a" },
  [T.FERRIS]: { name: "八彩摩天轮", color: "#6a9ad0" },
  [T.CAROUSEL]: { name: "鎏金旋转木马", color: "#d08aa0" },
  [T.COASTER]: { name: "木桁过山车", color: "#c07840" },
  [T.PIER]: { name: "水上浮台", color: "#9a8468" },
  [T.GATE]: { name: "牧门", color: "#7a5a2e" },
  [T.BONFIRE]: { name: "篝火广场", color: "#d86c28" },
  [T.LIGHTHOUSE]: { name: "海岸灯塔", color: "#e6dec8" },
  [T.WINDMILL]: { name: "四翼风车磨坊", color: "#c89c5a" },
  [T.OBSERVATORY]: { name: "浑天星象台", color: "#7090d0" },
  [T.ACADEMY]: { name: "弦歌学堂", color: "#54768c" },
  [T.MONUMENT]: { name: "千秋纪功碑", color: "#c9be9e" },
  [T.HOTSPRING]: { name: "山麓暖汤", color: "#5cb8ba" },
  [T.RUIN]: { name: "上古遗迹秘境", color: "#6d8778" },
  [T.MUSEUM]: { name: "文明藏品阁", color: "#a86838" },
  [T.MARKET]: { name: "四海奇珍市集", color: "#c95b3c" },
};

// 连续地形标量场海拔分界线（全连续浮点场，无任何网格台阶）
const ELEV = {
  DEEP_MAX: 0.28,       // < 0.28 沧溟深海
  WATER_MAX: 0.38,      // 0.28 ~ 0.38 琉璃浅海礁盘
  SAND_MAX: 0.422,      // 0.38 ~ 0.422 金沙海滩（可自由行走）
  MEADOW_MAX: 0.675,    // 0.422 ~ 0.675 芳草平原与疏林（可自由行走与自由城建）
  FOOTHILL_MAX: 0.745,  // 0.675 ~ 0.745 岩坡断崖带（不可直行，可凿石采矿、辟山麓温泉）
};

// 自由坐标建筑规格定义：半径 r（连续碰撞与间距圆）、建造工时 need、木石消耗与聚落繁荣度贡献
const BUILDING_DEFS = {
  granary:     { name: "聚落主粮仓", spr: T.HOUSE, r: 0.92, need: 0, wood: 0, stone: 0, score: 5 },
  house:       { name: "民居", spr: T.HOUSE, r: 0.72, need: 12, wood: 3, stone: 0, score: 3 },
  dock:        { name: "临海码头", spr: T.DOCK, r: 0.85, need: 14, wood: 5, stone: 0, score: 3 },
  well:        { name: "青石水井", spr: T.WELL, r: 0.65, need: 10, wood: 1, stone: 2, score: 2 },
  brewery:     { name: "麦酒坊", spr: T.BREWERY, r: 0.84, need: 16, wood: 4, stone: 2, score: 4 },
  press:       { name: "鲜果压榨坊", spr: T.PRESS, r: 0.80, need: 14, wood: 4, stone: 1, score: 3 },
  roastery:    { name: "咖啡烘焙坊", spr: T.ROASTERY, r: 0.84, need: 16, wood: 3, stone: 3, score: 4 },
  quarry:      { name: "山麓采石场", spr: T.QUARRY, r: 0.90, need: 15, wood: 3, stone: 0, score: 3 },
  sandpit:     { name: "河湾筛沙场", spr: T.SANDPIT, r: 0.82, need: 12, wood: 2, stone: 0, score: 2 },
  pavilion:    { name: "飞檐凉亭", spr: T.PAVILION, r: 0.76, need: 12, wood: 3, stone: 1, score: 3 },
  theater:     { name: "古戏台", spr: T.THEATER, r: 0.88, need: 16, wood: 5, stone: 2, score: 4 },
  arena:       { name: "拱券斗兽场", spr: T.ARENA, r: 0.95, need: 18, wood: 3, stone: 5, score: 5 },
  bonfire:     { name: "篝火广场", spr: T.BONFIRE, r: 0.72, need: 9, wood: 3, stone: 1, score: 3 },
  windmill:    { name: "风车磨坊", spr: T.WINDMILL, r: 0.86, need: 16, wood: 5, stone: 2, score: 4 },
  lighthouse:  { name: "海岸灯塔", spr: T.LIGHTHOUSE, r: 0.84, need: 18, wood: 3, stone: 5, score: 5 },
  academy:     { name: "弦歌学堂", spr: T.ACADEMY, r: 0.88, need: 16, wood: 4, stone: 3, score: 5 },
  monument:    { name: "纪功丰碑", spr: T.MONUMENT, r: 0.76, need: 16, wood: 1, stone: 5, score: 5 },
  hotspring:   { name: "山麓温泉", spr: T.HOTSPRING, r: 0.92, need: 15, wood: 2, stone: 3, score: 5 },
  observatory: { name: "浑天星象台", spr: T.OBSERVATORY, r: 0.96, need: 22, wood: 4, stone: 6, score: 8 },
  ruin:        { name: "上古遗迹秘境", spr: T.RUIN, r: 0.88, need: 0, wood: 0, stone: 0, score: 0 },
  museum:      { name: "文明藏品阁", spr: T.MUSEUM, r: 0.98, need: 20, wood: 5, stone: 5, score: 6 },
  market:      { name: "四海奇珍市集", spr: T.MARKET, r: 0.92, need: 16, wood: 4, stone: 2, score: 5 },
  park_gate:   { name: "游乐园门楼", spr: T.PARK_GATE, r: 0.88, need: 16, wood: 5, stone: 3, score: 4 },
  ferris:      { name: "八彩摩天轮", spr: T.FERRIS, r: 0.96, need: 20, wood: 5, stone: 4, score: 5 },
  carousel:    { name: "鎏金旋转木马", spr: T.CAROUSEL, r: 0.88, need: 16, wood: 4, stone: 2, score: 4 },
  coaster:     { name: "木桁过山车", spr: T.COASTER, r: 0.94, need: 18, wood: 6, stone: 2, score: 4 },
};

const CREATURE_META = {
  cow:             { name: "黄白奶牛", habitat: "land", speed: 0.65, size: 1.05, yield: 8, pasture: true },
  goat:            { name: "盘角绵羊", habitat: "land", speed: 0.80, size: 0.92, yield: 5, pasture: true },
  deer:            { name: "梅花鹿", habitat: "land", speed: 1.25, size: 1.0, yield: 4 },
  boar:            { name: "棕毛野猪", habitat: "land", speed: 0.95, size: 0.95, yield: 6 },
  wolf:            { name: "银胸苍狼", habitat: "land", speed: 1.35, size: 0.95, predator: true },
  dog:             { name: "赤金柴犬", habitat: "land", speed: 1.45, size: 0.78, tamable: true, tameJoy: 15 },
  rabbit:          { name: "雪兔", habitat: "land", speed: 1.30, size: 0.65, yield: 2 },
  fox:             { name: "白尾赤狐", habitat: "land", speed: 1.25, size: 0.82, yield: 3 },
  bear:            { name: "肩峰棕熊", habitat: "land", speed: 0.85, size: 1.22, yield: 10 },
  horse:           { name: "踏雪骏马", habitat: "land", speed: 1.65, size: 1.14, tamable: true, mount: true, tameJoy: 20 },
  panda:           { name: "食铁兽", habitat: "land", speed: 0.62, size: 1.08, tamable: true, pasture: true, rare: true, tameJoy: 24, lore: "栖于翠竹幽谷的黑白瑞兽，憨态可掬。" },
  alpaca:          { name: "高地羊驼", habitat: "land", speed: 0.88, size: 1.02, tamable: true, pasture: true, tameJoy: 18, lore: "温顺蓬松的山地灵畜，善伴牧人。" },
  otter:           { name: "浅湾水獭", habitat: "shore", speed: 1.05, size: 0.76, rare: true, lore: "嬉游于河口与浅滩之间的灵巧水兽。" },
  penguin:         { name: "帝企鹅", habitat: "shore", speed: 0.65, size: 0.82 },
  crab:            { name: "金钳海蟹", habitat: "shore", speed: 0.55, size: 0.66, yield: 1 },
  turtle:          { name: "金缘海龟", habitat: "water", speed: 0.55, size: 0.88 },
  fish:            { name: "银鳞鱼群", habitat: "water", speed: 0.75, size: 0.70 },
  koi:             { name: "三色锦鲤", habitat: "water", speed: 0.82, size: 0.68, rare: true },
  moonfish:        { name: "冰蓝月光鱼", habitat: "deep", speed: 0.90, size: 0.72, rare: true },
  dolphin:         { name: "跃波海豚", habitat: "water", speed: 1.75, size: 1.12 },
  shark:           { name: "灰白鲨", habitat: "deep", speed: 1.55, size: 1.32 },
  whale:           { name: "沟纹蓝鲸", habitat: "deep", speed: 0.92, size: 1.85 },
  mermaid:         { name: "沧海鲛人", habitat: "water", speed: 0.95, size: 0.98, rare: true },
  bird:            { name: "白腹海燕", habitat: "air", speed: 2.1, size: 0.34, flier: true },
  crane:           { name: "云间丹顶鹤", habitat: "air", speed: 1.85, size: 0.52, flier: true, rare: true, lore: "翩然掠过松云与水泽的仙禽。" },
  phoenix:         { name: "三翎火凤", habitat: "air", speed: 2.2, size: 0.62, flier: true, rare: true },
  fairy:           { name: "蝶翼仙龙", habitat: "air", speed: 1.9, size: 0.48, flier: true, rare: true },
  unicorn:         { name: "瑶光独角兽", habitat: "land", speed: 1.55, size: 1.12, tamable: true, rare: true, tameJoy: 25 },
  azure_dragon:    { name: "东海青龙", habitat: "air", speed: 2.05, size: 0.88, flier: true, rare: true, mythic: true, blessing: "行云布雨：14 米内有机田畴免灌提速 ×1.25", lore: "《山海经》东方灵兽，御风布泽，润养百谷。" },
  qilin:           { name: "仁兽麒麟", habitat: "land", speed: 1.35, size: 1.24, tamable: true, rare: true, mythic: true, tameJoy: 32, blessing: "祥瑞疗愈：10 米内居民精力回升、消解抑郁", lore: "含仁怀义，步不履生虫，折不折生草。" },
  kunpeng:         { name: "北冥鲲鹏", habitat: "deep", speed: 1.35, size: 2.05, rare: true, mythic: true, blessing: "万里扶摇：24 米海域船队顺风提速 ×1.22", lore: "北冥有鱼，其名为鲲；化而为鸟，其名为鹏。" },
  nine_tailed_fox: { name: "青丘九尾灵狐", habitat: "land", speed: 1.30, size: 1.08, tamable: true, rare: true, mythic: true, tameJoy: 30, blessing: "灵慧启智：10 米内百工技艺成长 ×1.35", lore: "青丘之山有兽焉，其状如狐而九尾，见则天下安宁。" },
  xuanwu:          { name: "北海玄武", habitat: "water", speed: 0.62, size: 1.36, rare: true, mythic: true, blessing: "镇海丰渔：持续滋养周边浅海鱼群生态", lore: "龟蛇合体之北方灵兽，镇守沧溟潮汐。" },
};

const SIM = {
  DAY_LEN: 90,
  YEAR_DAYS: 12,
  NIGHT_START: 0.82,
  NIGHT_END: 0.18,
  PLANNER_INTERVAL: 3.5,
  AGENT_SPEED: 2.1,
  WORK_EFFORT: 1.45,
  HUNGER_DECAY: 0.52,
  THIRST_DECAY: 0.34,
  ENERGY_DECAY: 0.56,
  ENERGY_REGEN: 9.5,
  MOOD_DECAY: 0.30,
  FARM_MATURITY: 48,
  FARM_YIELD: 5,
  COFFEE_MATURITY: 78,
  COFFEE_YIELD: 2,
  SETTLEMENT_RADIUS: 18,
  SETTLEMENT_SCORE: [14, 38, 88],
  EXPAND_EVERY: 26,
  SHIP_SPEED: 3.6,
  SHIP_COST: 8,
  SHIP_MAX_DIST: 210,
  RIDE_SPEED_FACTOR: 1.75,
  RIDE_MOUNT_DIST: 10,
};

const RELIC_CATALOG = [
  { id: "astrolabe", icon: "🧭", name: "青铜璇玑星盘", eraTag: "星陨纪元", bonusKey: "reveal", blessing: "入阁加持：探险视野半径 +3 米" },
  { id: "pearl",     icon: "🔮", name: "沧海鲛人夜明珠", eraTag: "归墟古国", bonusKey: "shipSpeed", blessing: "入阁加持：远航与海贸船速 ×1.10" },
  { id: "plow",      icon: "🌾", name: "神农百草青玉耜", eraTag: "炎黄先民", bonusKey: "farm", blessing: "入阁加持：全境多边形田畴成熟 ×1.12" },
  { id: "carpenter", icon: "📐", name: "鲁班天工玄铁矩", eraTag: "百工盛世", bonusKey: "build", blessing: "入阁加持：全境自由营造与跨海拱桥工效 ×1.14" },
  { id: "jade",      icon: "📿", name: "蓬莱万年暖阳璧", eraTag: "蓬莱仙洲", bonusKey: "mood", blessing: "入阁加持：全境居民心境舒缓、抑郁消融" },
  { id: "chime",     icon: "🔔", name: "东皇太一鎏金钟", eraTag: "云梦古朝", bonusKey: "festival", blessing: "入阁加持：四时节俗庆典欢愉 ×1.25" },
  { id: "cauldron",  icon: "🏺", name: "大禹九牧镇海鼎", eraTag: "九州盟约", bonusKey: "prosper", blessing: "入阁加持：藏品阁所在聚落繁荣度 +10" },
  { id: "tablet",    icon: "📜", name: "山海河图洛书卷", eraTag: "太古洪荒", bonusKey: "skill", blessing: "入阁加持：居民百工技艺成长 ×1.22" },
];

const SPECIES_AGE = {
  human: { name: "人", lifespan: 80, stages: [15, 40, 60] },
  default: { name: "生灵", lifespan: 24, stages: [2, 10, 18] },
};

const ERAS = [
  { name: "蛮荒时代" },
  { name: "定居时代" },
  { name: "城邦时代" },
  { name: "文明时代" },
  { name: "黄金时代" },
];

const SURNAMES = [
  "林", "周", "沈", "苏", "顾", "陆", "陈", "江", "白", "谢", "温", "许", "宋", "叶", "程", "裴",
  "秦", "孟", "萧", "柳", "韩", "唐", "楚", "徐", "方", "宁", "贺", "钟", "欧阳", "长孙", "司马", "慕容",
];
const GIVEN_M = ["星", "禾", "铮", "川", "野", "舟", "岳", "松", "澜", "牧", "霄", "远", "辰", "砚", "霖", "峥", "曜", "风"];
const GIVEN_F = ["若", "棠", "芷", "瑶", "溪", "月", "宁", "荷", "雪", "微", "清", "岚", "昭", "音", "萝", "烟", "萤", "露"];
const CITY_PRE = ["沧", "云", "青", "白", "岚", "月", "星", "枫", "汀", "松", "瑶", "澄", "碧", "霞"];
const CITY_SUF = ["岩", "浦", "湾", "港", "屿", "洲", "川", "林", "津", "渚", "台", "原"];

const JOB_NAMES = {
  farmer: "农夫",
  woodcutter: "伐木工",
  miner: "采石工",
  builder: "营造匠",
  fisher: "渔民",
  hunter: "猎人",
  explorer: "探险家",
};

const HOBBY_NAMES = {
  explore: "向往远方",
  flower: "赏花踏青",
  drink: "小酌佳酿",
  climb: "登高望海",
  fish: "临渊垂钓",
  animal: "亲近生灵",
  homebody: "恋家守望",
};

const ITEM_NAMES = {
  food: "粮食",
  wood: "木材",
  stone: "石料",
  sand: "细沙",
  water: "清泉",
  juice: "鲜果汁",
  beer: "麦酒",
  coffee: "醇香咖啡",
  beans: "咖啡豆",
};


"use strict";
// ============ 随机与噪声 ============

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 全局模拟用 rng（有种子，可复现）——状态外置 _rngState（v0.7.0 存档/读档：快照与写回，
// rand 序列逐位续演）。算术与 mulberry32 完全同款（s 已是 int32，省去入口 |0，逐位等价）
const _rngState = { s: 20260916 | 0 };
function rngNext() {
  _rngState.s = (_rngState.s + 0x6D2B79F5) | 0;
  let t = Math.imul(_rngState.s ^ (_rngState.s >>> 15), 1 | _rngState.s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rng = rngNext;
const rand = () => rng();
const randRange = (a, b) => a + rng() * (b - a);
const randInt = (a, b) => Math.floor(a + rng() * (b - a + 1));

// 存档系统入口（v0.7.0）：全局随机流快照/写回（save.js 调用）
function rngSnapshot() { return _rngState.s; }
function rngRestore(s) { _rngState.s = s | 0; }

function makeNoise(seed) {
  const next = mulberry32(seed);
  const P = 256;
  const perm = new Uint8Array(P * 2);
  const val = new Float32Array(P);
  for (let i = 0; i < P; i++) { perm[i] = i; val[i] = next(); }
  for (let i = P - 1; i > 0; i--) { const j = (next() * (i + 1)) | 0; const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < P; i++) perm[i + P] = perm[i];

  // 值噪声：网格随机值 + 平滑双线性插值
  function n2(x, y) {
    const fx = Math.floor(x), fy = Math.floor(y);
    const xi = fx & 255, yi = fy & 255;
    const xf = x - fx, yf = y - fy;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const h = (X, Y) => val[perm[perm[X & 255] + (Y & 255)]];
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // 分形叠加，输出约 0..1
  function fbm(x, y, oct) {
    let f = 0, amp = 0.5, s = 1, norm = 0;
    for (let i = 0; i < oct; i++) { f += amp * n2(x * s, y * s); norm += amp; s *= 2; amp *= 0.5; }
    return f / norm;
  }
  return { n2, fbm };
}

// tile 坐标 hash，用于渲染微扰（稳定不闪烁）
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function rngSeed(s) { _rngState.s = (s || 20260916) | 0; }


"use strict";
// ============ 连续二维空间哈希与几何原语（SpatialHash + 多边形/样条纯函数） ============
// 支撑完全无网格连续空间中的 O(1) 邻域检索、圆碰撞间距判定、多边形点包含与 Catmull-Rom 平滑曲线采样。

class SpatialHash {
  constructor(cellSize) {
    this.cs = cellSize || 6;
    this.inv = 1 / this.cs;
    this.buckets = new Map();
  }

  clear() {
    this.buckets.clear();
  }

  _key(cx, cy) {
    // 打包两个有符号 16 位桶坐标为 32 位整数键，零字符串拼接分配
    return ((cx + 32768) << 16) | ((cy + 32768) & 0xffff);
  }

  insert(obj) {
    const cx = Math.floor(obj.x * this.inv);
    const cy = Math.floor(obj.y * this.inv);
    const k = this._key(cx, cy);
    obj._shKey = k;
    let b = this.buckets.get(k);
    if (!b) { b = []; this.buckets.set(k, b); }
    b.push(obj);
  }

  remove(obj) {
    const k = obj._shKey;
    if (k === undefined) return;
    const b = this.buckets.get(k);
    if (b) {
      const idx = b.indexOf(obj);
      if (idx >= 0) {
        b[idx] = b[b.length - 1];
        b.pop();
      }
    }
    obj._shKey = undefined;
  }

  move(obj, nx, ny) {
    obj.x = nx; obj.y = ny;
    const ncx = Math.floor(nx * this.inv);
    const ncy = Math.floor(ny * this.inv);
    const nk = this._key(ncx, ncy);
    if (nk === obj._shKey) return;
    this.remove(obj);
    obj._shKey = nk;
    let b = this.buckets.get(nk);
    if (!b) { b = []; this.buckets.set(nk, b); }
    b.push(obj);
  }

  queryRadius(x, y, r, filterFn, out) {
    const res = out || [];
    const r2 = r * r;
    const cx0 = Math.floor((x - r) * this.inv), cx1 = Math.floor((x + r) * this.inv);
    const cy0 = Math.floor((y - r) * this.inv), cy1 = Math.floor((y + r) * this.inv);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const b = this.buckets.get(this._key(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.length; i++) {
          const o = b[i];
          const dx = o.x - x, dy = o.y - y;
          if (dx * dx + dy * dy <= r2 && (!filterFn || filterFn(o))) res.push(o);
        }
      }
    }
    return res;
  }

  nearest(x, y, maxR, filterFn) {
    let best = null, bestD2 = maxR * maxR;
    const cx0 = Math.floor((x - maxR) * this.inv), cx1 = Math.floor((x + maxR) * this.inv);
    const cy0 = Math.floor((y - maxR) * this.inv), cy1 = Math.floor((y + maxR) * this.inv);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const b = this.buckets.get(this._key(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.length; i++) {
          const o = b[i];
          if (filterFn && !filterFn(o)) continue;
          const dx = o.x - x, dy = o.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) { bestD2 = d2; best = o; }
        }
      }
    }
    return best;
  }

  hasOverlap(x, y, r, pad, ignoreObj) {
    const scanR = r + (pad || 0) + 2.4;
    const cx0 = Math.floor((x - scanR) * this.inv), cx1 = Math.floor((x + scanR) * this.inv);
    const cy0 = Math.floor((y - scanR) * this.inv), cy1 = Math.floor((y + scanR) * this.inv);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const b = this.buckets.get(this._key(cx, cy));
        if (!b) continue;
        for (let i = 0; i < b.length; i++) {
          const o = b[i];
          if (o === ignoreObj || o.dead || o.depleted) continue;
          const minD = r + (o.r || 0.5) + (pad || 0);
          const dx = o.x - x, dy = o.y - y;
          if (dx * dx + dy * dy < minD * minD) return true;
        }
      }
    }
    return false;
  }
}

function distToSegmentSq(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const l2 = vx * vx + vy * vy;
  if (l2 < 1e-8) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  let t = ((px - ax) * vx + (py - ay) * vy) / l2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const dx = px - (ax + vx * t), dy = py - (ay + vy * t);
  return dx * dx + dy * dy;
}

function distToSegment(px, py, ax, ay, bx, by) {
  return Math.sqrt(distToSegmentSq(px, py, ax, ay, bx, by));
}

function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    const hit = ((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function polygonCentroid(poly) {
  let sx = 0, sy = 0;
  for (let i = 0; i < poly.length; i++) { sx += poly[i].x; sy += poly[i].y; }
  const n = Math.max(1, poly.length);
  return { x: sx / n, y: sy / n };
}

function polygonArea(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    a += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y);
  }
  return Math.abs(a * 0.5);
}

// Catmull-Rom 平滑样条插值点列（将折线顶点加密为圆润自然曲线，用于连续河道与渴望路径道路绘制）
function catmullRomSpline(pts, subdiv) {
  if (!pts || pts.length < 2) return pts || [];
  if (pts.length === 2) return pts.slice();
  const sub = subdiv || 4;
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < sub; s++) {
      const t = s / sub, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      const w = (p1.w !== undefined && p2.w !== undefined) ? (p1.w + (p2.w - p1.w) * t) : (p1.w || 1);
      out.push({ x, y, w });
    }
  }
  const last = pts[pts.length - 1];
  out.push({ x: last.x, y: last.y, w: last.w || 1 });
  return out;
}


"use strict";
// ============ 连续标量场群岛世界引擎（零网格 · C¹连续高程场 + 样条河流 + 紧支集造海 + 星形迷雾透镜） ============

const world = {
  seed: 42,
  noise: null,
  moistNoise: null,
  time: 0,
  timeOfDay: 0.32,
  era: 0,
  terrainVersion: 1,
  terrainEpoch: 1,
  dirtyRects: [],
  nextId: 1,

  // 连续地理层
  islands: [],       // [{id, name, x, y, r, ph2, ph3, ph5, a2, a3, a5, settled, named, discovered}]
  earthworks: [],    // [{x, y, r, dh}] 紧支集光滑土方改造核（填海筑滩 dh>0 / 疏浚深港 dh<0）
  rivers: [],        // [{id, islandId, pts:[{x,y,w}], spline:[{x,y,w}], minX, maxX, minY, maxY}]
  ponds: [],         // [{id, x, y, rx, ry, rot}] 人工引水椭球碧池
  lenses: [],        // [{x, y, r, phA, phB}] 已点亮有机极坐标视野透镜
  foundCells: new Set(),

  // 自由空间实体层
  settlements: [],   // [{id, name, x, y, level, stock, zones, builtAt}]
  buildings: [],     // [{id, type, x, y, r, angle, floors, stone, granary, settlementId, ...}]
  props: [],         // [{id, kind, x, y, r, scale, stock, maxStock, regenT}] 树木/果树/竹/浆果/菌/月光莲/岩矿/鱼群
  farms: [],         // [{id, cx, cy, poly:[{x,y}], crop, furrowAngle, maturity, flash, settlementId}]
  pastures: [],      // [{id, cx, cy, poly:[{x,y}], gateIdx, gatePos:{x,y}, settlementId, prodT, breedT}]
  roadNodes: [],     // [{id, x, y, deg}]
  roadEdges: [],     // [{id, a, b, traffic, lamp}] 渴望路径自然踩踏成路
  bridges: [],       // [{id, x1, y1, x2, y2, cx, cy, width, progress, need, done, fromName, toName}]
  tasks: [],         // [{id, type, x, y, progress, need, workers:[], done, meta, blocked, createdAt}]
  ships: [],         // [{id, kind, x, y, ang, state, sailor, prov, hold, cargoItem, cargoAmt, toX, toY, ...}]
  relics: [],        // [{id, catId, icon, name, blessing, bonusKey, city, housed, foundAt}]
  epics: [],         // [{key, t, icon, title, desc, x, y}]

  // 空间哈希索引（建筑 + 资源景物统一快速邻域/碰撞查询）
  propHash: new SpatialHash(6),
  bldgHash: new SpatialHash(6),
  lensBuckets: new Map(),
  riverBuckets: new Map(),

  // 天象、节俗与统计历史
  storm: null,
  meteor: null,
  rain: null,
  rainbow: null,
  aurora: null,
  mirage: null,
  festival: null,
  history: [],       // [{t, pop, food, mood, settles}]
  logs: [],
  logSeq: 0,
  maxGen: 1,
  tradeCount: 0,
  earthworkCount: 0,
  usedNames: new Set(),
};

// 标记局部地形缓存脏矩形（精准刷新局部变更块，严禁全图清空导致黑边横切闪断）
function markTerrainDirtyRect(minX, minY, maxX, maxY) {
  world.terrainVersion++;
  if (!world.dirtyRects) world.dirtyRects = [];
  if (world.dirtyRects.length < 256) {
    world.dirtyRects.push({ minX, minY, maxX, maxY });
  } else {
    const d0 = world.dirtyRects[0];
    d0.minX = Math.min(d0.minX, minX);
    d0.minY = Math.min(d0.minY, minY);
    d0.maxX = Math.max(d0.maxX, maxX);
    d0.maxY = Math.max(d0.maxY, maxY);
  }
}

const _logThrottle = new Map();
function logMsg(text, cat) {
  world.logSeq++;
  let c = cat || "life";
  if (!cat) {
    if (/兴建|落成|升级|时代|桥|市集|藏品阁|学堂|纪功碑|温泉|水井|坊|码头|路/.test(text)) c = "city";
    else if (/探索|点亮|发现|命名|出海|远航|遗迹|出土|商船/.test(text)) c = "explore";
    else if (/鱼|鲸|兽|鹿|狼|青龙|麒麟|鲲鹏|灵狐|玄武|雨|虹|极光|蜃楼|台风|潮汐/.test(text)) c = "eco";
  }
  world.logs.push({ id: world.logSeq, t: world.time, text, cat: c });
  if (world.logs.length > 140) world.logs.shift();
}

function logThrottled(text, cdSec, cat) {
  const prev = _logThrottle.get(text);
  if (prev !== undefined && world.time - prev < (cdSec || 30)) return;
  _logThrottle.set(text, world.time);
  logMsg(text, cat);
}

function recordEpic(key, icon, title, desc, x, y) {
  if (world.epics.some(e => e.key === key)) return;
  world.epics.push({ key, t: world.time, icon, title, desc, x: x || 0, y: y || 0 });
}

function uniqueCityName() {
  for (let tr = 0; tr < 120; tr++) {
    const nm = CITY_PRE[randInt(0, CITY_PRE.length - 1)] + CITY_SUF[randInt(0, CITY_SUF.length - 1)];
    if (!world.usedNames.has(nm)) { world.usedNames.add(nm); return nm; }
  }
  const fb = CITY_PRE[world.settlements.length % CITY_PRE.length] + "州" + (world.settlements.length + 1);
  world.usedNames.add(fb);
  return fb;
}

function uniquePersonName(surname, sex) {
  const s = surname || SURNAMES[randInt(0, SURNAMES.length - 1)];
  const pool = sex === "f" ? GIVEN_F : GIVEN_M;
  for (let tr = 0; tr < 60; tr++) {
    const g1 = pool[randInt(0, pool.length - 1)];
    const g2 = tr > 16 || rand() < 0.42 ? pool[randInt(0, pool.length - 1)] : "";
    const full = s + g1 + (g2 !== g1 ? g2 : "");
    if (!world.usedNames.has(full)) { world.usedNames.add(full); return { surname: s, name: full }; }
  }
  const full = s + pool[randInt(0, pool.length - 1)] + (world.nextId++);
  world.usedNames.add(full);
  return { surname: s, name: full };
}

// ---- 1. 连续迷雾透镜（C¹ 光滑极坐标星形域并集，边界处严格平滑归零无跳变） ----
function _lensBucketKey(bx, by) { return ((bx + 16384) << 15) | ((by + 16384) & 0x7fff); }

function _indexLens(ln) {
  const pad = ln.r * 1.22;
  const x0 = Math.floor((ln.x - pad) / 32), x1 = Math.floor((ln.x + pad) / 32);
  const y0 = Math.floor((ln.y - pad) / 32), y1 = Math.floor((ln.y + pad) / 32);
  for (let by = y0; by <= y1; by++) {
    for (let bx = x0; bx <= x1; bx++) {
      const k = _lensBucketKey(bx, by);
      let arr = world.lensBuckets.get(k);
      if (!arr) { arr = []; world.lensBuckets.set(k, arr); }
      arr.push(ln);
    }
  }
}

function revealStrengthAt(x, y) {
  const k = _lensBucketKey(Math.floor(x / 32), Math.floor(y / 32));
  const arr = world.lensBuckets.get(k);
  if (!arr) return 0;
  let best = 0;
  for (let i = 0; i < arr.length; i++) {
    const ln = arr[i];
    const dx = x - ln.x, dy = y - ln.y;
    const maxR = ln.r * 1.18;
    if (dx * dx + dy * dy > maxR * maxR) continue;
    const d = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const effR = ln.r * (1 + 0.08 * Math.cos(3 * ang + ln.phA) + 0.05 * Math.sin(5 * ang + ln.phB));
    if (d < effR) {
      const t = Math.min(1, (effR - d) / Math.max(2.4, effR * 0.18));
      const s = t * t * (3 - 2 * t);
      if (s > best) best = s;
      if (best >= 0.999) return 1;
    }
  }
  return best;
}

function isRevealed(x, y) {
  return revealStrengthAt(x, y) > 0.05;
}

// ---- 2. C¹ 连续地形标量场：高程、湿度、河流与水池解析查询（全域零断层零切线） ----
function rawElevationAt(x, y) {
  if (!world.noise) return 0.18;
  const nLow = world.noise.fbm(x * 0.032 + 11.3, y * 0.032 - 7.9, 4);
  const nDet = world.noise.n2(x * 0.14 + 53.1, y * 0.14 + 29.7);
  let bump = 0;
  const isls = world.islands;
  for (let i = 0; i < isls.length; i++) {
    const isl = isls[i];
    const dx = x - isl.x, dy = y - isl.y;
    // 严格覆盖最大极坐标谐波外扩半径 + 10m 浅海大陆架（确保在边界处 b 已平滑衰减至 0）
    const maxSpan = isl.r * (1 + isl.a2 + isl.a3 + isl.a5) + 10.5;
    if (dx * dx + dy * dy > maxSpan * maxSpan) continue;
    const d = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const effR = isl.r * (1 + isl.a2 * Math.cos(2 * ang + isl.ph2) +
                              isl.a3 * Math.cos(3 * ang + isl.ph3) +
                              isl.a5 * Math.sin(5 * ang + isl.ph5));
    let b = 0;
    if (d < effR) {
      const u = 1 - d / effR;
      b = 0.44 * Math.pow(u, 0.78) + 0.12;
      // 山峰隆起使用各向同性半径 isl.r * 0.54，消除岛心 (dx=0,dy=0) 极角奇点造成的折痕断崖
      const peakR = isl.r * 0.54;
      const ridgeD = Math.hypot(dx - isl.rxOff, dy - isl.ryOff);
      if (ridgeD < peakR) {
        const ru = 1 - ridgeD / peakR;
        b += isl.peakBoost * ru * ru * (3 - 2 * ru);
      }
    } else if (d < effR + 10) {
      const u = 1 - (d - effR) / 10;
      b = 0.12 * u * u;
    }
    if (b > bump) bump = b;
  }

  // 远洋天然星罗珊瑚浅滩：随岛架隆起 bump 在 [0, 0.08] 内做 C¹ Hermite 平滑消隐（根治 bump===0 阶跃切岛 bug）
  let elev = nLow * 0.46 + nDet * 0.07 + bump;
  if (nLow > 0.67 && bump < 0.08) {
    const sw = 1 - bump / 0.08;
    elev += (nLow - 0.67) * 0.42 * sw * sw * (3 - 2 * sw);
  }

  // 叠加人为紧支集 C² 多项式土方工程核（在 d = 2r 处函数值与一阶二阶导数均精确为 0，零截断痕迹）
  const ews = world.earthworks;
  for (let i = 0; i < ews.length; i++) {
    const ew = ews[i];
    const dx = x - ew.x, dy = y - ew.y;
    const d2 = dx * dx + dy * dy;
    const cut2 = ew.r * ew.r * 4.0;
    if (d2 >= cut2) continue;
    const t = 1 - d2 / cut2;
    elev += ew.dh * t * t * t;
  }
  return elev;
}

function _rbKey(bx, by) { return ((bx + 16384) << 15) | ((by + 16384) & 0x7fff); }
function _indexRiverSegs(rv) {
  const sp = rv.spline || [];
  for (let j = 0; j < sp.length - 1; j++) {
    const a = sp[j], b = sp[j + 1];
    const vx = b.x - a.x, vy = b.y - a.y;
    const len2 = vx * vx + vy * vy;
    const maxW = Math.max(a.w, b.w);
    const pad = maxW + 0.42;
    const x0 = Math.floor((Math.min(a.x, b.x) - pad) / 3), x1 = Math.floor((Math.max(a.x, b.x) + pad) / 3);
    const y0 = Math.floor((Math.min(a.y, b.y) - pad) / 3), y1 = Math.floor((Math.max(a.y, b.y) + pad) / 3);
    const seg = { rv, ax: a.x, ay: a.y, vx, vy, len2, aw: a.w, bw: b.w, maxR2: (maxW + 0.36) * (maxW + 0.36) };
    for (let by = y0; by <= y1; by++) {
      for (let bx = x0; bx <= x1; bx++) {
        const k = _rbKey(bx, by);
        let arr = world.riverBuckets.get(k);
        if (!arr) { arr = []; world.riverBuckets.set(k, arr); }
        arr.push(seg);
      }
    }
  }
}
function rebuildRiverBuckets() {
  world.riverBuckets.clear();
  for (let i = 0; i < world.rivers.length; i++) _indexRiverSegs(world.rivers[i]);
}
// 连续平滑河流距离场查询（全局取最小归一化距离 u = dist / w(t)）
function riverFieldAt(x, y) {
  const arr = world.riverBuckets.get(_rbKey(Math.floor(x / 3), Math.floor(y / 3)));
  if (!arr) return null;
  let bestU = Infinity, bestDist = 0, bestW = 0, bestRv = null;
  for (let i = 0; i < arr.length; i++) {
    const s = arr[i];
    let t = s.len2 > 1e-8 ? (((x - s.ax) * s.vx + (y - s.ay) * s.vy) / s.len2) : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const dx = x - (s.ax + s.vx * t), dy = y - (s.ay + s.vy * t);
    const d2 = dx * dx + dy * dy;
    if (d2 > s.maxR2) continue;
    const d = Math.sqrt(d2);
    const w = s.aw + (s.bw - s.aw) * t;
    if (d > w + 0.34) continue;
    const u = d / Math.max(0.12, w);
    if (u < bestU) {
      bestU = u; bestDist = d; bestW = w; bestRv = s.rv;
    }
  }
  return bestRv ? { river: bestRv, dist: bestDist, width: bestW, u: bestU } : null;
}
function riverInfoAt(x, y) {
  const rf = riverFieldAt(x, y);
  return (rf && rf.u <= 1.0) ? { river: rf.river, dist: rf.dist, width: rf.width } : null;
}

function pondAt(x, y) {
  const pds = world.ponds;
  for (let i = 0; i < pds.length; i++) {
    const p = pds[i];
    const dx = x - p.x, dy = y - p.y;
    if (dx * dx + dy * dy > Math.max(p.rx, p.ry) * Math.max(p.rx, p.ry) * 1.3) continue;
    const ca = Math.cos(-p.rot), sa = Math.sin(-p.rot);
    const lx = (dx * ca - dy * sa) / p.rx;
    const ly = (dx * sa + dy * ca) / p.ry;
    if (lx * lx + ly * ly <= 1.0) return p;
  }
  return null;
}

function elevationAt(x, y) {
  let e = rawElevationAt(x, y);
  if (e >= ELEV.WATER_MAX - 0.02) {
    if (pondAt(x, y)) return 0.34;
    const ri = riverInfoAt(x, y);
    if (ri) return 0.345;
  }
  return e;
}

function slopeAt(x, y) {
  const eps = 0.45;
  const gx = (rawElevationAt(x + eps, y) - rawElevationAt(x - eps, y)) / (2 * eps);
  const gy = (rawElevationAt(x, y + eps) - rawElevationAt(x, y - eps)) / (2 * eps);
  return { gx, gy, mag: Math.hypot(gx, gy) };
}

function moistureAt(x, y) {
  if (!world.moistNoise) return 0.5;
  return world.moistNoise.fbm(x * 0.045 + 91.7, y * 0.045 - 41.2, 3);
}

// 地形语义分类（供 UI 检视、行走判定、生态栖息地与小地图着色共用）
function terrainKindAt(x, y) {
  if (pondAt(x, y)) return "pond";
  if (riverInfoAt(x, y)) return "river";
  const e = rawElevationAt(x, y);
  if (e < ELEV.DEEP_MAX) return "deep";
  if (e < ELEV.WATER_MAX) return "water";
  if (e < ELEV.SAND_MAX) return "sand";
  if (e < ELEV.MEADOW_MAX) return "meadow";
  if (e < ELEV.FOOTHILL_MAX) return "foothill";
  return "mountain";
}

function bridgeDeckAt(x, y) {
  for (let i = 0; i < world.bridges.length; i++) {
    const br = world.bridges[i];
    if (!br.done && (br.progress || 0) < (br.need || 10) * 0.25) continue;
    const ratio = br.done ? 1.0 : Math.min(1.0, Math.max(0.15, (br.progress || 0) / Math.max(1, br.need || 10)));
    const ex = br.x1 + (br.x2 - br.x1) * ratio;
    const ey = br.y1 + (br.y2 - br.y1) * ratio;
    const d2 = distToSegmentSq(x, y, br.x1, br.y1, ex, ey);
    if (d2 <= (br.width * 0.65) * (br.width * 0.65)) return br;
  }
  return null;
}

function isWalkablePoint(x, y) {
  if (bridgeDeckAt(x, y)) return true;
  if (pondAt(x, y)) return false;
  // 细浅溪流允许涉水跨过，宽阔河口需绕行或走桥
  const ri = riverInfoAt(x, y);
  if (ri && ri.width > 0.72) return false;
  const e = rawElevationAt(x, y);
  return e >= ELEV.WATER_MAX && e <= ELEV.FOOTHILL_MAX;
}

function hasFreshWaterNear(x, y, radius) {
  const r = radius || 7.5;
  for (let i = 0; i < world.ponds.length; i++) {
    const p = world.ponds[i];
    if (Math.hypot(p.x - x, p.y - y) <= r + p.rx) return true;
  }
  for (let i = 0; i < world.rivers.length; i++) {
    const rv = world.rivers[i];
    if (x < rv.minX - r || x > rv.maxX + r || y < rv.minY - r || y > rv.maxY + r) continue;
    for (let j = 0; j < rv.pts.length; j++) {
      if (Math.hypot(rv.pts[j].x - x, rv.pts[j].y - y) <= r) return true;
    }
  }
  for (let i = 0; i < world.buildings.length; i++) {
    const b = world.buildings[i];
    if (b.type === "well" && Math.hypot(b.x - x, b.y - y) <= r) return true;
  }
  if (world.rain) return true;
  for (let a = 0; a < 8; a++) {
    const ang = a * (Math.PI * 0.25);
    const e = rawElevationAt(x + Math.cos(ang) * (r * 0.75), y + Math.sin(ang) * (r * 0.75));
    if (e < ELEV.WATER_MAX) return true;
  }
  return false;
}

// ---- 3. 连续样条河流刻蚀：幂等防重，从山麓泉眼沿负梯度 -∇elev 蜿蜒直通大海 ----
function carveContinuousRiver(isl) {
  if (!isl || isl.riverCarved || isl.r < 9.5) return;
  isl.riverCarved = true;
  if (world.rivers.some(rv => rv.islandId === isl.id)) return;

  let bestX = isl.x + isl.rxOff, bestY = isl.y + isl.ryOff, bestE = -1;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rad = isl.r * (0.18 + 0.26 * hash2(isl.id * 31 + i, 701));
    const px = isl.x + Math.cos(a) * rad, py = isl.y + Math.sin(a) * rad;
    const e = rawElevationAt(px, py);
    if (e > bestE && e < 0.76) { bestE = e; bestX = px; bestY = py; }
  }
  if (bestE < 0.50) return;

  const pts = [{ x: bestX, y: bestY, w: 0.21 }];
  let cx = bestX, cy = bestY;
  let dirX = Math.cos(isl.ph2), dirY = Math.sin(isl.ph2);
  let reachedSea = false;
  for (let step = 0; step < 56; step++) {
    const sl = slopeAt(cx, cy);
    const outDx = cx - isl.x, outDy = cy - isl.y;
    const outN = Math.hypot(outDx, outDy) || 1;
    const ox = outDx / outN, oy = outDy / outN;
    let gx = -sl.gx, gy = -sl.gy;
    const gn = Math.hypot(gx, gy);
    if (gn > 0.004) {
      gx = (gx / gn) * 0.82 + ox * 0.18;
      gy = (gy / gn) * 0.82 + oy * 0.18;
      const nn = Math.hypot(gx, gy) || 1;
      gx /= nn; gy /= nn;
    } else {
      gx = ox; gy = oy;
    }
    const perpX = -gy, perpY = gx;
    const meander = Math.sin(step * 0.62 + isl.ph3) * 0.34;
    dirX = dirX * 0.40 + (gx + perpX * meander) * 0.60;
    dirY = dirY * 0.40 + (gy + perpY * meander) * 0.60;
    const dn = Math.hypot(dirX, dirY) || 1;
    dirX /= dn; dirY /= dn;

    cx += dirX * 1.25;
    cy += dirY * 1.25;
    const e = rawElevationAt(cx, cy);
    const frac = Math.min(1, (step + 1) / 26);
    const estuaryBoost = e < ELEV.SAND_MAX ? Math.max(0, (ELEV.SAND_MAX - e) / 0.05) * 0.16 : 0;
    const w = 0.21 + 0.58 * Math.pow(frac, 1.22) + estuaryBoost;
    pts.push({ x: cx, y: cy, w });
    if (e < ELEV.WATER_MAX - 0.024) { reachedSea = true; break; }
  }
  if (pts.length < 5) return;
  // 若内陆盆地极罕见未能入海，末端自然收束为溪潭（防内陆断头截断）
  if (!reachedSea) {
    const n = pts.length;
    pts[n - 2].w *= 0.62;
    pts[n - 1].w = 0.18;
  }
  const spline = catmullRomSpline(pts, 6);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < spline.length; i++) {
    const p = spline[i];
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  const rvObj = {
    id: world.nextId++, islandId: isl.id, pts, spline,
    minX: minX - 1.6, maxX: maxX + 1.6, minY: minY - 1.6, maxY: maxY + 1.6,
  };
  world.rivers.push(rvObj);
  _indexRiverSegs(rvObj);
  markTerrainDirtyRect(rvObj.minX, rvObj.minY, rvObj.maxX, rvObj.maxY);
}

// ---- 4. 岛屿生态散布（蓝噪声 Poisson 采样：乔木林、果树、翠竹、浆果、奇花、山岩与近海鱼群） ----
function addProp(kind, x, y, r, stock) {
  const p = {
    id: world.nextId++, kind, x, y, r: r || 0.52,
    scale: 0.88 + hash2(Math.floor(x * 100), Math.floor(y * 100)) * 0.28,
    variant: (hash2(Math.floor(x * 73), Math.floor(y * 131)) * 4) | 0,
    stock: stock === undefined ? 3 : stock,
    maxStock: stock === undefined ? 3 : stock,
    regenT: 0,
    hp: kind === "rock" ? 14 : kind === "tree" ? 5 : 4,
    depleted: false,
  };
  world.props.push(p);
  world.propHash.insert(p);
  return p;
}

function populateIslandEcology(isl) {
  if (isl.populated) return;
  isl.populated = true;
  const areaSamples = Math.round(isl.r * isl.r * 1.15);
  for (let i = 0; i < areaSamples; i++) {
    const h1 = hash2(isl.id * 977 + i, 101), h2 = hash2(isl.id * 977 + i, 203), h3 = hash2(isl.id * 977 + i, 307);
    const rad = Math.sqrt(h1) * (isl.r + 3.5);
    const ang = h2 * Math.PI * 2;
    const px = isl.x + Math.cos(ang) * rad;
    const py = isl.y + Math.sin(ang) * rad;
    const tk = terrainKindAt(px, py);

    if (tk === "water") {
      if (h3 < 0.08 && !world.propHash.hasOverlap(px, py, 1.2, 1.6)) {
        addProp("fish_spot", px, py, 0.8, 5);
        if (typeof spawnCreature === "function") spawnCreature(px, py, h3 < 0.015 ? "koi" : "fish");
      }
      continue;
    }
    if (tk === "foothill" || tk === "mountain") {
      if (h3 < 0.24 && !world.propHash.hasOverlap(px, py, 0.65, 0.45)) {
        addProp(h3 < 0.04 ? "cave" : "rock", px, py, 0.68, 8);
      }
      continue;
    }
    if (tk !== "meadow") continue;
    if (isl.id === 1 && Math.hypot(px - isl.x, py - isl.y) < 4.6) continue;
    const m = moistureAt(px, py);
    if (world.propHash.hasOverlap(px, py, 0.55, 0.35)) continue;
    if (m > 0.53 && h3 < 0.48) {
      const kind = h3 < 0.05 ? "fruit" : h3 < 0.12 ? "bamboo" : h3 < 0.16 ? "mushroom" : "tree";
      addProp(kind, px, py, kind === "mushroom" ? 0.38 : 0.55, 3);
    } else if (h3 < 0.075) {
      addProp(h3 < 0.022 ? "moonbloom" : "berry", px, py, 0.44, 3);
    }
  }

  if (isl.id > 1 && hash2(isl.id * 53, 881) < 0.72) {
    for (let tr = 0; tr < 24; tr++) {
      const a = hash2(isl.id * 17 + tr, 882) * Math.PI * 2;
      const d = isl.r * (0.2 + 0.45 * hash2(isl.id * 17 + tr, 883));
      const rx = isl.x + Math.cos(a) * d, ry = isl.y + Math.sin(a) * d;
      if (terrainKindAt(rx, ry) === "meadow" && !world.bldgHash.hasOverlap(rx, ry, 1.0, 0.8)) {
        addBuilding("ruin", rx, ry, { islandId: isl.id, surveyed: 0 });
        break;
      }
    }
  }

  if (typeof spawnIslandWildlife === "function") spawnIslandWildlife(isl);
}

function createIslandRecord(x, y, r, seedSalt, settled) {
  const id = world.islands.length + 1;
  // 谐波参数仅由纯空间盐值决定（或回退 id*131），不依赖远洋航线到达先后顺序
  const salt = seedSalt !== undefined ? (seedSalt * 131 + (world.seed & 4095)) : (id * 131);
  const h = k => hash2(salt, k);
  const a2 = 0.07 + h(11) * 0.08;
  const a3 = 0.05 + h(13) * 0.07;
  const a5 = 0.03 + h(15) * 0.04;
  const isl = {
    id,
    name: settled ? uniqueCityName() : "",
    x, y, r,
    a2, ph2: h(12) * Math.PI * 2,
    a3, ph3: h(14) * Math.PI * 2,
    a5, ph5: h(16) * Math.PI * 2,
    rxOff: (h(17) - 0.5) * r * 0.42,
    ryOff: (h(18) - 0.55) * r * 0.42,
    peakBoost: r >= 12 ? (0.14 + h(19) * 0.09) : (0.07 + h(19) * 0.07),
    settled: !!settled,
    named: !!settled,
    discovered: !!settled,
    populated: false,
    riverCarved: false,
  };
  world.islands.push(isl);
  const span = r * (1 + a2 + a3 + a5) + 11;
  markTerrainDirtyRect(x - span, y - span, x + span, y + span);
  return isl;
}

// 远洋扇区确定性预生成：在视野迷雾揭开前（提前 r + 42m 缓冲区）先将周边扇区岛屿与河道定型，
// 彻底杜绝「先渲染成空海、船走近后突兀冒出半截岛屿并产生分块拼接切痕」的不连贯问题
function ensureFarSectorsNear(x, y, reach) {
  const G = 36;
  const span = (reach || 16) + 42;
  const gx0 = Math.floor((x - span) / G), gx1 = Math.floor((x + span) / G);
  const gy0 = Math.floor((y - span) / G), gy1 = Math.floor((y + span) / G);
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      if (Math.abs(gx) <= 1 && Math.abs(gy) <= 1) continue;
      const gk = gx + "," + gy;
      if (world.foundCells.has(gk)) continue;
      world.foundCells.add(gk);
      const roll = hash2(gx * 193 + (world.seed & 1023), gy * 389 + 17);
      // 偶发保底扇区令任意远航方向皆有群岛可循，且完全由 (gx,gy,seed) 纯函数决定
      const guaranteed = (((gx * 7 + gy * 13) & 3) === 0);
      if (roll < 0.68 || guaranteed) {
        const ix = (gx + 0.22 + hash2(gx, gy * 3 + 1) * 0.56) * G;
        const iy = (gy + 0.22 + hash2(gx * 5 + 2, gy) * 0.56) * G;
        const ir = 8.5 + hash2(gx * 11, gy * 13) * 6.5;
        if (!world.islands.some(o => Math.hypot(o.x - ix, o.y - iy) < o.r + ir + 7)) {
          const nisl = createIslandRecord(ix, iy, ir, gx * 977 + gy * 613, false);
          carveContinuousRiver(nisl);
        }
      }
    }
  }
}

function _pushRawLens(x, y, r) {
  const idx = world.lenses.length + 1;
  const ln = {
    x, y, r,
    phA: hash2(idx * 41 + Math.floor(x), 501) * Math.PI * 2,
    phB: hash2(idx * 67 + Math.floor(y), 502) * Math.PI * 2,
  };
  world.lenses.push(ln);
  _indexLens(ln);
  const pad = r * 1.20;
  markTerrainDirtyRect(x - pad, y - pad, x + pad, y + pad);
  return ln;
}

// 点亮连续有机视野透镜，并在触及新岛时自然舒展点亮整座岛屿轮廓（防止新岛被迷雾生硬劈成半截）
function revealLens(x, y, radius) {
  const r = Math.max(4, radius || 14);
  ensureFarSectorsNear(x, y, r);

  let skipPush = false;
  const bArr = world.lensBuckets.get(_lensBucketKey(Math.floor(x / 32), Math.floor(y / 32)));
  if (bArr) {
    for (let i = 0; i < bArr.length; i++) {
      const ln = bArr[i];
      if (Math.hypot(ln.x - x, ln.y - y) < Math.max(3.8, r * 0.42) && ln.r >= r * 0.90) {
        skipPush = true;
        break;
      }
    }
  }
  if (!skipPush) _pushRawLens(x, y, r);

  let foundNew = false;
  for (let i = 0; i < world.islands.length; i++) {
    const isl = world.islands[i];
    if (!isl.discovered && Math.hypot(isl.x - x, isl.y - y) <= r + isl.r * 0.82) {
      isl.discovered = true;
      foundNew = true;
      carveContinuousRiver(isl);
      populateIslandEcology(isl);
      // 同步柔和拨开整座新岛的海岸云雾，避免岛体一半显露一半被黑雾齐腰切断
      _pushRawLens(isl.x, isl.y, isl.r * 1.32 + 3.2);
      logMsg(`探索视野拨开海雾，一座完整蜿蜒的翠绿新岛在 (${Math.round(isl.x)},${Math.round(isl.y)}) 显露真容！`, "explore");
      emit("discover", { x: isl.x, y: isl.y });
    }
  }
  return !skipPush || foundNew;
}

// 施加紧支集连续土方核（dh > 0 填海造滩；dh < 0 疏浚深水良港）
function addEarthwork(x, y, r, dh) {
  const rad = r || 2.8;
  world.earthworks.push({ x, y, r: rad, dh });
  world.earthworkCount = (world.earthworkCount || 0) + 1;
  const pad = rad * 2.1;
  markTerrainDirtyRect(x - pad, y - pad, x + pad, y + pad);
}

function addBuilding(type, x, y, extra) {
  const def = BUILDING_DEFS[type] || BUILDING_DEFS.house;
  const b = Object.assign({
    id: world.nextId++,
    type,
    x, y,
    r: def.r,
    angle: 0,
    floors: 1,
    stone: false,
    granary: type === "granary",
    variant: (hash2(Math.floor(x * 100), Math.floor(y * 100)) * 4) | 0,
    settlementId: world.settlements[0] ? world.settlements[0].id : 1,
    builtAt: world.time,
  }, extra || {});
  world.buildings.push(b);
  world.bldgHash.insert(b);
  const hitProps = world.propHash.queryRadius(x, y, b.r + 0.55);
  for (let i = 0; i < hitProps.length; i++) {
    const p = hitProps[i];
    if (p.kind !== "fish_spot" && p.kind !== "cave") {
      p.depleted = true;
      world.propHash.remove(p);
    }
  }
  return b;
}

function ensureStock(s) {
  if (!s.stock) {
    s.stock = { food: 36, wood: 18, stone: 10, sand: 6, water: 12, juice: 0, beer: 0, coffee: 0, beans: 0 };
  }
  return s.stock;
}

function totalFood() {
  let sum = 0;
  for (let i = 0; i < world.settlements.length; i++) sum += (ensureStock(world.settlements[i]).food || 0);
  return Math.round(sum);
}

function nearestSettlement(x, y) {
  let best = null, bd = Infinity;
  for (let i = 0; i < world.settlements.length; i++) {
    const s = world.settlements[i];
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

function seasonOf(t) {
  const month = Math.floor(((t === undefined ? world.time : t) / SIM.DAY_LEN)) % SIM.YEAR_DAYS;
  return month < 3 ? "spring" : month < 6 ? "summer" : month < 9 ? "autumn" : "winter";
}

function hasHousedRelic(bonusKey) {
  if (!world.buildings.some(b => b.type === "museum")) return false;
  return world.relics.some(r => r.housed && r.bonusKey === bonusKey);
}


"use strict";
// ============ 无网格有机多边形田畴、自由围栏牧场与黄金螺线蓝噪声选址（v1.0.0 方案 C） ============
// 彻底摒弃 1×1 方块农田与矩形牧场：农田与牧场均以黄金角采样点 + 地形等高线自适应伸缩生成不规则多边形。

const GOLDEN_ANGLE = 2.399963229728653;

function overlapsAnyPolygon(x, y, pad) {
  const p = pad || 0.4;
  for (let i = 0; i < world.farms.length; i++) {
    const f = world.farms[i];
    const d = Math.hypot(x - f.cx, y - f.cy);
    if (d < f.maxR + p) {
      if (d < f.minR + p * 0.6 || pointInPolygon(x, y, f.poly)) return true;
      for (let j = 0; j < f.poly.length; j++) {
        const a = f.poly[j], b = f.poly[(j + 1) % f.poly.length];
        if (distToSegment(x, y, a.x, a.y, b.x, b.y) < p) return true;
      }
    }
  }
  for (let i = 0; i < world.pastures.length; i++) {
    const ps = world.pastures[i];
    const d = Math.hypot(x - ps.cx, y - ps.cy);
    if (d < ps.maxR + p) {
      if (d < ps.minR + p * 0.6 || pointInPolygon(x, y, ps.poly)) return true;
      for (let j = 0; j < ps.poly.length; j++) {
        const a = ps.poly[j], b = ps.poly[(j + 1) % ps.poly.length];
        if (distToSegment(x, y, a.x, a.y, b.x, b.y) < p) return true;
      }
    }
  }
  return false;
}

// 黄金角费马螺线（Vogel Spiral）无网格选址：候选点呈向日葵籽般的均匀蓝噪声有机分布，绝不落入正交网格
function _overlapsPendingSiteTask(px, py, clearance) {
  for (let i = 0; i < world.tasks.length; i++) {
    const tk = world.tasks[i];
    if (tk.done) continue;
    if (tk.type === "BUILD_BLDG" || tk.type === "POLY_FARM" || tk.type === "POLY_PASTURE" || tk.type === "DIG_POND") {
      const tr = tk.type === "POLY_PASTURE" ? 2.4 : tk.type === "POLY_FARM" || tk.type === "DIG_POND" ? 2.0 : 1.0;
      if (Math.hypot(tk.x - px, tk.y - py) < clearance + tr + 0.45) return true;
    }
  }
  return false;
}

function findOrganicSite(ax, ay, rMin, rMax, clearance, checkFn, samples) {
  const N = samples || 80;
  const rot0 = hash2(((ax * 37) | 0) + world.buildings.length * 13 + world.tasks.length * 5,
                     ((ay * 59) | 0) + world.farms.length * 11 + world.pastures.length * 17) * Math.PI * 2;
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N;
    const rad = rMin + (rMax - rMin) * Math.sqrt(u);
    const ang = rot0 + i * GOLDEN_ANGLE;
    const px = ax + Math.cos(ang) * rad;
    const py = ay + Math.sin(ang) * rad;
    if (!isRevealed(px, py)) continue;
    if (world.bldgHash.hasOverlap(px, py, clearance, 0.55)) continue;
    if (overlapsAnyPolygon(px, py, clearance + 0.35)) continue;
    if (_overlapsPendingSiteTask(px, py, clearance)) continue;
    // 双向避让：新建房屋与田牧中心自动避开既有村道中线（坐落于街巷两侧而不压路）
    const roadClear = clearance >= 1.3 ? 1.12 : Math.min(0.82, clearance * 0.65 + 0.18);
    if (typeof distToNearestRoad === "function" && distToNearestRoad(px, py, roadClear + 0.4) < roadClear) continue;
    if (checkFn && !checkFn(px, py)) continue;
    return { x: px, y: py };
  }
  return null;
}

// 专为多边形田畴/牧场定制的有机空间选址：确保中心及四周八向均有充裕可耕草甸，避免单侧贴河或贴房被裁窄
function findPolygonMeadowSite(ax, ay, rMin, rMax, minClearR) {
  const reqR = minClearR || 1.45;
  return findOrganicSite(ax, ay, rMin, rMax, reqR, (px, py) => {
    if (terrainKindAt(px, py) !== "meadow") return false;
    for (let k = 0; k < 8; k++) {
      const a = k * (Math.PI * 0.25);
      const vx = px + Math.cos(a) * reqR;
      const vy = py + Math.sin(a) * reqR;
      const tk = terrainKindAt(vx, vy);
      if (tk !== "meadow" && tk !== "sand") return false;
      if (world.bldgHash.hasOverlap(vx, vy, 0.45, 0.25)) return false;
      if (overlapsAnyPolygon(vx, vy, 0.35)) return false;
    }
    return true;
  }, 76);
}

// 寻找紧贴海岸等高线（elev ≈ 0.39）的有机泊位与法向出海角（供栈桥码头与海岸灯塔选址）
function findShorelineSite(ax, ay, rMax, clearance) {
  const N = 84;
  const rot0 = hash2((ax * 19) | 0, (ay * 43) | 0) * Math.PI * 2;
  for (let i = 0; i < N; i++) {
    const rad = 3.0 + (rMax - 3.0) * Math.sqrt((i + 0.5) / N);
    const ang = rot0 + i * GOLDEN_ANGLE;
    const px = ax + Math.cos(ang) * rad;
    const py = ay + Math.sin(ang) * rad;
    if (!isRevealed(px, py)) continue;
    const e = rawElevationAt(px, py);
    if (e < ELEV.WATER_MAX + 0.005 || e > ELEV.SAND_MAX + 0.045) continue;
    if (pondAt(px, py) || riverInfoAt(px, py)) continue;
    if (world.bldgHash.hasOverlap(px, py, clearance || 1.1, 0.9)) continue;
    if (overlapsAnyPolygon(px, py, (clearance || 1.1) + 0.3)) continue;
    const sl = slopeAt(px, py);
    const seaAng = Math.atan2(-sl.gy, -sl.gx);
    const probeX = px + Math.cos(seaAng) * 2.4, probeY = py + Math.sin(seaAng) * 2.4;
    if (rawElevationAt(probeX, probeY) < ELEV.WATER_MAX - 0.015) {
      return { x: px, y: py, seaAngle: seaAng };
    }
  }
  return null;
}

// 生成贴合海岸、河道、坡地与邻近建筑的有机不规则多边形轮廓（nVerts = 7..9）
function buildAdaptivePolygon(cx, cy, targetR, nVerts, salt) {
  const nv = nVerts || 8;
  const baseRot = hash2(salt * 29 + 3, 401) * Math.PI * 2;
  const stretchA = 0.85 + hash2(salt * 31 + 5, 402) * 0.36;
  const stretchAng = hash2(salt * 37 + 7, 403) * Math.PI;
  const rawR = new Array(nv);

  for (let i = 0; i < nv; i++) {
    const ang = baseRot + (i / nv) * Math.PI * 2 + (hash2(salt + i * 11, 404) - 0.5) * (0.35 / nv) * Math.PI * 2;
    const ell = 1 + (stretchA - 1) * Math.cos(2 * (ang - stretchAng));
    const maxWanted = targetR * ell * (0.88 + 0.24 * hash2(salt + i * 17, 405));
    let safeR = 0.85;
    for (let r = 0.88; r <= maxWanted; r += 0.18) {
      const vx = cx + Math.cos(ang) * r;
      const vy = cy + Math.sin(ang) * r;
      const tk = terrainKindAt(vx, vy);
      if (tk !== "meadow" && tk !== "sand") break;
      if (r > 0.96 && typeof riverFieldAt === "function") { const rf = riverFieldAt(vx, vy); if (rf && rf.dist <= rf.width + 0.15) break; }
      if (rawElevationAt(vx, vy) > ELEV.MEADOW_MAX) break;
      if (world.bldgHash.hasOverlap(vx, vy, 0.45, 0.25)) break;
      if (overlapsAnyPolygon(vx, vy, 0.34)) break;
      // 多边形田埂外扩时顺应既有村道弧线自然收边（保底半径 1.08 后贴路留出 0.38m 路肩走廊）
      if (r > 1.08 && typeof distToNearestRoad === "function" && distToNearestRoad(vx, vy, 0.7) < 0.38) break;
      safeR = r;
    }
    rawR[i] = { ang, r: safeR };
  }

  // 拉普拉斯圆滑相邻顶点半径，令田埂线条温润自然无尖刺
  const poly = [];
  let minR = Infinity, maxR = 0;
  for (let i = 0; i < nv; i++) {
    const prev = rawR[(i + nv - 1) % nv].r;
    const curr = rawR[i].r;
    const next = rawR[(i + 1) % nv].r;
    const sr = prev * 0.22 + curr * 0.56 + next * 0.22;
    if (sr < minR) minR = sr;
    if (sr > maxR) maxR = sr;
    poly.push({
      x: cx + Math.cos(rawR[i].ang) * sr,
      y: cy + Math.sin(rawR[i].ang) * sr,
    });
  }
  return { poly, minR, maxR, stretchAng };
}

function _polyRadiiFromCenter(poly, cx, cy) {
  let minR = Infinity, maxR = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dv = Math.hypot(a.x - cx, a.y - cy);
    const de = distToSegment(cx, cy, a.x, a.y, b.x, b.y);
    if (de < minR) minR = de;
    if (dv > maxR) maxR = dv;
  }
  return { minR, maxR };
}

function createPolygonFarm(cx, cy, crop, settlementId) {
  const id = world.nextId++;
  const targetR = 1.95 + hash2(id * 19, 611) * 0.75;
  const built = buildAdaptivePolygon(cx, cy, targetR, 7 + (id % 3), id);
  if (built.minR < 0.92 || polygonArea(built.poly) < 2.8) return null;
  const cen = polygonCentroid(built.poly);
  const rad = _polyRadiiFromCenter(built.poly, cen.x, cen.y);
  const sl = slopeAt(cen.x, cen.y);
  const furrowAngle = sl.mag > 0.015 ? Math.atan2(sl.gx, -sl.gy) : built.stretchAng;

  const clearProps = world.propHash.queryRadius(cen.x, cen.y, rad.maxR + 0.3);
  for (let i = 0; i < clearProps.length; i++) {
    const p = clearProps[i];
    if (p.kind !== "fish_spot" && p.kind !== "cave" && pointInPolygon(p.x, p.y, built.poly)) {
      p.depleted = true;
      world.propHash.remove(p);
    }
  }

  const farm = {
    id,
    cx: cen.x,
    cy: cen.y,
    poly: built.poly,
    minR: rad.minR,
    maxR: rad.maxR,
    area: polygonArea(built.poly),
    crop: crop || "grain",
    furrowAngle,
    maturity: 0.12,
    irrigated: hasFreshWaterNear(cen.x, cen.y, 8.5),
    flash: 0,
    settlementId: settlementId || (world.settlements[0] && world.settlements[0].id) || 1,
  };
  world.farms.push(farm);
  return farm;
}

function createPolygonPasture(cx, cy, settlementId) {
  const id = world.nextId++;
  const built = buildAdaptivePolygon(cx, cy, 2.45, 9, id + 500);
  if (built.minR < 1.15 || polygonArea(built.poly) < 4.2) return null;
  const cen = polygonCentroid(built.poly);
  const rad = _polyRadiiFromCenter(built.poly, cen.x, cen.y);
  const st = world.settlements.find(s => s.id === settlementId) || nearestSettlement(cen.x, cen.y);

  let gateIdx = 0, bestD = Infinity;
  for (let i = 0; i < built.poly.length; i++) {
    const a = built.poly[i], b = built.poly[(i + 1) % built.poly.length];
    const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
    const d = st ? Math.hypot(mx - st.x, my - st.y) : Math.hypot(mx, my);
    if (d < bestD) { bestD = d; gateIdx = i; }
  }
  const ga = built.poly[gateIdx], gb = built.poly[(gateIdx + 1) % built.poly.length];
  const gatePos = { x: (ga.x + gb.x) * 0.5, y: (ga.y + gb.y) * 0.5 };

  const clearProps = world.propHash.queryRadius(cen.x, cen.y, rad.maxR + 0.3);
  for (let i = 0; i < clearProps.length; i++) {
    const p = clearProps[i];
    if (p.kind !== "fish_spot" && p.kind !== "cave" && pointInPolygon(p.x, p.y, built.poly)) {
      p.depleted = true;
      world.propHash.remove(p);
    }
  }

  const pasture = {
    id,
    cx: cen.x,
    cy: cen.y,
    poly: built.poly,
    minR: rad.minR,
    maxR: rad.maxR,
    gateIdx,
    gatePos,
    settlementId: st ? st.id : 1,
    prodT: 0,
    breedT: 0,
  };
  world.pastures.push(pasture);
  return pasture;
}

function farmAtPoint(x, y) {
  for (let i = 0; i < world.farms.length; i++) {
    const f = world.farms[i];
    if (Math.hypot(x - f.cx, y - f.cy) <= f.maxR && pointInPolygon(x, y, f.poly)) return f;
  }
  return null;
}

function pastureAtPoint(x, y) {
  for (let i = 0; i < world.pastures.length; i++) {
    const p = world.pastures[i];
    if (Math.hypot(x - p.cx, y - p.cy) <= p.maxR && pointInPolygon(x, y, p.poly)) return p;
  }
  return null;
}


"use strict";
// ============ 层次化村落主干道 + 门前支径路网与跨海拱桥（v1.0.1 去杂乱蛛网 · 地形/田畴/建筑双向避让） ============
// 设计准则：
// 1. 树状主干层次（Steiner/MST 就近接驳）：新建筑与田牧不再全部拉放射线回粮仓，而是从「门前踏石 / 田头路口 / 牧门」
//    就近接入最近既有道路节点，自然汇聚为 1~2 条清晰主街 + 短促整洁门前支径；
// 2. 严格地形与实体边界互尊：道路绝不横穿多边形农田内部、牧场内部、池塘、沙滩或建筑核心；跨越山涧细溪时自动生成木栈小桥；
// 3. 抑制低频散步杂乱蛛网：增大节点归并半径（2.45m）、同向 44° 锐角分叉合并、Gabriel 三角斜弦剪枝，荒野偶发踏痕自动退回芳草。

const _roadNodeHash = new SpatialHash(4);
const _roadEdgeMap = new Map(); // "minId,maxId" -> edge

function resetRoadIndex() {
  _roadNodeHash.clear();
  _roadEdgeMap.clear();
  for (let i = 0; i < world.roadNodes.length; i++) _roadNodeHash.insert(world.roadNodes[i]);
  for (let i = 0; i < world.roadEdges.length; i++) {
    const e = world.roadEdges[i];
    const k = e.a < e.b ? (e.a + "," + e.b) : (e.b + "," + e.a);
    _roadEdgeMap.set(k, e);
  }
}

function roadTierOf(traffic) {
  if (traffic >= 38) return 3; // 青石曲街（配街灯）
  if (traffic >= 13) return 2; // 蜿蜒砂土村径
  if (traffic >= 5.2) return 1;// 草间浅踏痕
  return 0;
}

function _isPointBlockedForRoad(x, y, allowEndpointBldg) {
  const e = rawElevationAt(x, y);
  if (e < ELEV.WATER_MAX + 0.014 || e > ELEV.MEADOW_MAX + 0.012) return true;
  if (pondAt(x, y)) return true;
  const ri = riverInfoAt(x, y);
  if (ri && ri.width > 0.54) return true;
  if (typeof farmAtPoint === "function" && farmAtPoint(x, y)) return true;
  if (typeof pastureAtPoint === "function" && pastureAtPoint(x, y)) return true;
  if (!allowEndpointBldg && world.bldgHash.hasOverlap(x, y, 0.34, 0.08)) return true;
  return false;
}

function _inspectRoadCorridor(ax, ay, bx, by) {
  let ford = null;
  for (let s = 1; s <= 3; s++) {
    const t = s * 0.25;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    const e = rawElevationAt(px, py);
    if (e < ELEV.WATER_MAX + 0.012 || e > ELEV.MEADOW_MAX + 0.015) return { ok: false };
    if (pondAt(px, py)) return { ok: false };
    if (typeof farmAtPoint === "function" && farmAtPoint(px, py)) return { ok: false };
    if (typeof pastureAtPoint === "function" && pastureAtPoint(px, py)) return { ok: false };
    // 中段严禁穿过建筑本体中心
    if (world.bldgHash.hasOverlap(px, py, 0.28, -0.05)) return { ok: false };
    const ri = riverInfoAt(px, py);
    if (ri) {
      if (ri.width > 0.54) return { ok: false };
      if (!ford || ri.width > ford.w) {
        ford = { x: px, y: py, ang: Math.atan2(by - ay, bx - ax), w: ri.width };
      }
    }
  }
  return { ok: true, ford };
}

function getOrCreateRoadNode(x, y, snapRadius) {
  const snapR = snapRadius || 2.40;
  const near = _roadNodeHash.nearest(x, y, snapR);
  if (near) return near;
  if (_isPointBlockedForRoad(x, y, true)) return null;
  const nd = { id: world.nextId++, x, y, neighbors: [] };
  world.roadNodes.push(nd);
  _roadNodeHash.insert(nd);
  return nd;
}

// 查询某坐标到最近可见道路线段的欧氏距离（供新建房屋、多边形农田与牧场自动退让路侧留白）
function distToNearestRoad(x, y, searchR) {
  if (!world.roadEdges.length) return Infinity;
  const r = (searchR || 1.5) + 3.2;
  const nodes = _roadNodeHash.queryRadius(x, y, r);
  if (!nodes.length) return Infinity;
  let best2 = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const nA = nodes[i];
    const nbs = nA.neighbors;
    if (!nbs) continue;
    for (let j = 0; j < nbs.length; j++) {
      const nB = nbs[j];
      if (nB.id < nA.id) continue;
      const d2 = distToSegmentSq(x, y, nA.x, nA.y, nB.x, nB.y);
      if (d2 >= best2) continue;
      const ed = _roadEdgeMap.get(nA.id + "," + nB.id);
      if (ed && ed.traffic >= 4.5) best2 = d2;
    }
  }
  return best2 === Infinity ? Infinity : Math.sqrt(best2);
}

function _findAcuteNeighborEdge(anchor, target, cosThresh) {
  const nbs = anchor.neighbors;
  if (!nbs || !nbs.length) return null;
  const vx = target.x - anchor.x, vy = target.y - anchor.y;
  const vn = Math.hypot(vx, vy) || 1;
  for (let i = 0; i < nbs.length; i++) {
    const nb = nbs[i];
    if (nb.id === target.id) continue;
    const ux = nb.x - anchor.x, uy = nb.y - anchor.y;
    const un = Math.hypot(ux, uy) || 1;
    const cos = (vx * ux + vy * uy) / (vn * un);
    if (cos >= cosThresh && un <= vn * 1.45) {
      const k = anchor.id < nb.id ? (anchor.id + "," + nb.id) : (nb.id + "," + anchor.id);
      const ed = _roadEdgeMap.get(k);
      if (ed) return ed;
    }
  }
  return null;
}

function reinforceRoadSegment(nA, nB, weight, isPlannedBranch) {
  if (!nA || !nB || nA.id === nB.id) return null;
  const dist = Math.hypot(nB.x - nA.x, nB.y - nA.y);
  if (dist > 4.4 || dist < 0.75) return null;

  const k = nA.id < nB.id ? (nA.id + "," + nB.id) : (nB.id + "," + nA.id);
  let edge = _roadEdgeMap.get(k);
  const prevTier = edge ? roadTierOf(edge.traffic) : 0;

  if (!edge) {
    if (world.roadEdges.length >= 115) return null;
    // 限制单节点分叉度数（普通路口最多 3 岔，核心广场最多 4 岔），彻底杜绝海星状乱岔口
    const maxDegA = nA.hub ? 4 : 3;
    const maxDegB = nB.hub ? 4 : 3;
    if ((nA.neighbors && nA.neighbors.length >= maxDegA) ||
        (nB.neighbors && nB.neighbors.length >= maxDegB)) {
      const alt = _findAcuteNeighborEdge(nA, nB, 0.55) || _findAcuteNeighborEdge(nB, nA, 0.55);
      if (alt) { alt.traffic = Math.min(120, alt.traffic + (weight || 1) * 0.6); return alt; }
      if (!isPlannedBranch) return null;
    }

    // 1) 锐角近平行双轨合并（夹角 < 44° 时直接汇入既有道路，不拉平行副线）
    const cosLim = isPlannedBranch ? 0.92 : 0.72;
    const acute = _findAcuteNeighborEdge(nA, nB, cosLim) || _findAcuteNeighborEdge(nB, nA, cosLim);
    if (acute) {
      acute.traffic = Math.min(120, acute.traffic + (weight || 1) * 0.75);
      return acute;
    }

    // 2) Gabriel 图三角斜弦剪枝：若已通过公共邻居 nC 连通则强化两段主街，禁止拉对角捷径弦
    if (nA.neighbors && nB.neighbors) {
      for (let i = 0; i < nA.neighbors.length; i++) {
        const nC = nA.neighbors[i];
        if (nB.neighbors.includes(nC)) {
          const dAC = Math.hypot(nC.x - nA.x, nC.y - nA.y);
          const dBC = Math.hypot(nC.x - nB.x, nC.y - nB.y);
          if (dAC + dBC <= dist * 1.65) {
            const k1 = nA.id < nC.id ? (nA.id + "," + nC.id) : (nC.id + "," + nA.id);
            const k2 = nB.id < nC.id ? (nB.id + "," + nC.id) : (nC.id + "," + nB.id);
            const e1 = _roadEdgeMap.get(k1), e2 = _roadEdgeMap.get(k2);
            if (e1) e1.traffic = Math.min(120, e1.traffic + (weight || 1) * 0.5);
            if (e2) e2.traffic = Math.min(120, e2.traffic + (weight || 1) * 0.5);
            return e1 || e2;
          }
        }
      }
    }

    // 3) 检查走廊地形、农田、牧场、建筑与溪流交互
    const check = _inspectRoadCorridor(nA.x, nA.y, nB.x, nB.y);
    if (!check.ok) return null;

    edge = {
      id: world.nextId++,
      a: nA.id,
      b: nB.id,
      nA, nB,
      traffic: weight || 1,
      lamp: ((nA.id + nB.id) % 3) === 0,
      ford: check.ford || null,
    };
    world.roadEdges.push(edge);
    _roadEdgeMap.set(k, edge);
    if (!nA.neighbors) nA.neighbors = [];
    if (!nB.neighbors) nB.neighbors = [];
    nA.neighbors.push(nB);
    nB.neighbors.push(nA);
  } else {
    edge.traffic = Math.min(120, edge.traffic + (weight || 1));
  }

  const newTier = roadTierOf(edge.traffic);
  if (prevTier < 3 && newTier === 3) {
    logThrottled("往来行人络绎不绝，村落主干土径被铺筑升级为青石路灯长街。", 55, "city");
  }

  // 有机曲线轻柔顺滑（确保顺滑后节点及相邻两段路廊均绝不侵入农田、牧场或建筑内部）
  if (nA.neighbors && nA.neighbors.length === 2 && !nA.pinned && edge.traffic < 48) {
    const p1 = nA.neighbors[0], p2 = nA.neighbors[1];
    const tx = (p1.x + p2.x) * 0.5, ty = (p1.y + p2.y) * 0.5;
    const nx = nA.x + (tx - nA.x) * 0.04, ny = nA.y + (ty - nA.y) * 0.04;
    if (!_isPointBlockedForRoad(nx, ny, false) &&
        _inspectRoadCorridor(p1.x, p1.y, nx, ny).ok &&
        _inspectRoadCorridor(nx, ny, p2.x, p2.y).ok) {
      _roadNodeHash.move(nA, nx, ny);
    }
  }
  return edge;
}

// 居民负重搬运或执行任务通勤时，优先强化脚下既有村道；严禁在农田内、沙滩、林间闲逛踩出乱路
function recordAgentFootstep(agent) {
  if (!agent.carry && !agent.task) return;
  if (agent._footX !== undefined && Math.hypot(agent.x - agent._footX, agent.y - agent._footY) < 2.35) {
    return;
  }
  agent._footX = agent.x;
  agent._footY = agent.y;
  if (bridgeDeckAt(agent.x, agent.y)) return;
  const e = rawElevationAt(agent.x, agent.y);
  if (e < ELEV.SAND_MAX + 0.006 || e > ELEV.MEADOW_MAX) return;
  if (_isPointBlockedForRoad(agent.x, agent.y, false)) return;

  // 若附近已有成型道路节点，优先吸附强化既有村落干道；仅在聚落核心生活圈内允许自然萌发新支径
  let curNode = _roadNodeHash.nearest(agent.x, agent.y, 2.65);
  if (!curNode) {
    const st = nearestSettlement(agent.x, agent.y);
    if (!st || Math.hypot(agent.x - st.x, agent.y - st.y) > 14.5) {
      agent._lastRoadNode = null;
      return;
    }
    curNode = getOrCreateRoadNode(agent.x, agent.y, 2.45);
  }
  if (!curNode) return;
  if (agent._lastRoadNode && agent._lastRoadNode._shKey !== undefined && agent._lastRoadNode !== curNode) {
    reinforceRoadSegment(agent._lastRoadNode, curNode, agent.carry ? 1.15 : 0.65, false);
  }
  agent._lastRoadNode = curNode;
}

function roadSpeedMulAt(x, y) {
  if (bridgeDeckAt(x, y)) return 1.18;
  const near = _roadNodeHash.nearest(x, y, 2.5);
  if (!near || !near.neighbors || !near.neighbors.length) return 1.0;
  let bestTier = 0;
  for (let i = 0; i < near.neighbors.length; i++) {
    const nb = near.neighbors[i];
    const k = near.id < nb.id ? (near.id + "," + nb.id) : (nb.id + "," + near.id);
    const ed = _roadEdgeMap.get(k);
    if (!ed) continue;
    const tier = roadTierOf(ed.traffic);
    if (tier > bestTier && distToSegmentSq(x, y, near.x, near.y, nb.x, nb.y) <= 0.9025) {
      bestTier = tier;
    }
  }
  return bestTier === 3 ? 1.22 : bestTier === 2 ? 1.13 : bestTier === 1 ? 1.06 : 1.0;
}

function _unlinkNeighbor(nd, other) {
  if (!nd || !nd.neighbors) return;
  const idx = nd.neighbors.indexOf(other);
  if (idx >= 0) nd.neighbors.splice(idx, 1);
}

function roadDecayTick(dt) {
  let removedEdge = false;
  for (let i = world.roadEdges.length - 1; i >= 0; i--) {
    const ed = world.roadEdges[i];
    // 已成型的主干砂土村道与青石街稳定保留；低频偶发草间踏痕更快退回碧绿草甸，保持画面清爽干净
    if (ed.traffic < 13.5) {
      ed.traffic -= dt * 0.032;
      if (ed.traffic <= 0.35) {
        const k = ed.a < ed.b ? (ed.a + "," + ed.b) : (ed.b + "," + ed.a);
        _roadEdgeMap.delete(k);
        _unlinkNeighbor(ed.nA, ed.nB);
        _unlinkNeighbor(ed.nB, ed.nA);
        world.roadEdges.splice(i, 1);
        removedEdge = true;
      }
    }
  }
  if (removedEdge) {
    for (let i = world.roadNodes.length - 1; i >= 0; i--) {
      const nd = world.roadNodes[i];
      if (!nd.hub && (!nd.neighbors || nd.neighbors.length === 0)) {
        _roadNodeHash.remove(nd);
        world.roadNodes.splice(i, 1);
      }
    }
  }
}

// 计算建筑的门前道路接驳点（落在正门石阶前缘或码头陆侧入口，绝不戳进屋顶中心）
function buildingDoorAnchor(b) {
  if (b.type === "dock" || b.type === "lighthouse") {
    const ax = b.x - Math.cos(b.angle || 0) * 0.65;
    const ay = b.y - Math.sin(b.angle || 0) * 0.65;
    return { x: ax, y: ay };
  }
  return { x: b.x, y: b.y + (b.r || 0.78) * 0.72 };
}

// 计算多边形农田的田头接驳口（选取朝向聚落/最近主路的一侧田埂边中点外侧，绝不穿入麦田中央）
function farmBorderAnchor(fm, st) {
  const refX = st ? st.x : 0, refY = st ? st.y : 0;
  let bestX = fm.cx, bestY = fm.cy, bestScore = Infinity;
  const poly = fm.poly || [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
    // 沿田埂外法线微退 0.28m，确保路端优雅停在石砌田埂外缘
    const od = Math.hypot(mx - fm.cx, my - fm.cy) || 1;
    const ox = mx + ((mx - fm.cx) / od) * 0.28;
    const oy = my + ((my - fm.cy) / od) * 0.28;
    const nearRd = _roadNodeHash.nearest(ox, oy, 10);
    const d = nearRd ? Math.hypot(ox - nearRd.x, oy - nearRd.y) : Math.hypot(ox - refX, oy - refY);
    if (d < bestScore && !_isPointBlockedForRoad(ox, oy, true)) {
      bestScore = d; bestX = ox; bestY = oy;
    }
  }
  fm.entryPos = { x: bestX, y: bestY };
  return fm.entryPos;
}

// 树状就近接驳（Nearest-Node Branching）：将目标门前点连向最近的既有道路节点（无路时连向聚落广场），形成主街+短支径
function connectSiteToRoadNetwork(tx, ty, st, initTraffic) {
  const hubX = st ? st.x : 0, hubY = st ? st.y + 0.65 : 0.65;
  let startNode = null;
  // 在同岛连通域 15m 内寻找距离 (tx,ty) 最近的活跃道路节点作为分支起点（过滤孤立死点与隔海节点）
  const candidates = _roadNodeHash.queryRadius(tx, ty, 15.5);
  let bestD = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const nd = candidates[i];
    if (!nd.hub && (!nd.neighbors || nd.neighbors.length === 0)) continue;
    const d = Math.hypot(nd.x - tx, nd.y - ty);
    if (d < 0.7 || d >= bestD) continue;
    if (typeof arePointsLandConnected === "function" && !arePointsLandConnected(nd.x, nd.y, tx, ty)) continue;
    bestD = d;
    startNode = nd;
  }
  if (!startNode) {
    startNode = getOrCreateRoadNode(hubX, hubY, 1.8);
    if (startNode) { startNode.hub = true; startNode.pinned = true; }
  }
  if (!startNode) return;

  const dist = Math.hypot(tx - startNode.x, ty - startNode.y);
  if (dist < 0.85 || dist > 20) return;

  const steps = Math.max(1, Math.round(dist / 2.45));
  let prev = startNode;
  const perpX = -(ty - startNode.y) / dist, perpY = (tx - startNode.x) / dist;
  const bow = (hash2((tx * 19) | 0, (ty * 37) | 0) - 0.5) * Math.min(0.95, dist * 0.10);

  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const isEnd = s === steps;
    const arc = Math.sin(t * Math.PI) * bow;
    let px = startNode.x + (tx - startNode.x) * t + perpX * arc;
    let py = startNode.y + (ty - startNode.y) * t + perpY * arc;

    // 若中间点碰触田畴或建筑边缘，沿切向轻微绕让
    if (!isEnd && _isPointBlockedForRoad(px, py, false)) {
      const alt1X = px + perpX * 1.1, alt1Y = py + perpY * 1.1;
      const alt2X = px - perpX * 1.1, alt2Y = py - perpY * 1.1;
      if (!_isPointBlockedForRoad(alt1X, alt1Y, false)) { px = alt1X; py = alt1Y; }
      else if (!_isPointBlockedForRoad(alt2X, alt2Y, false)) { px = alt2X; py = alt2Y; }
      else break;
    }

    const cur = getOrCreateRoadNode(px, py, isEnd ? 1.45 : 2.25);
    if (!cur) break;
    if (isEnd) cur.pinned = true;
    // 主干连接头几段赋予更高基础流量，形成「主街宽、入户小径窄」的自然层级
    const segW = Math.max(14.8, (initTraffic || 17) * (s < steps ? 1.18 : 0.94));
    reinforceRoadSegment(prev, cur, segW, true);
    prev = cur;
  }
}

// 兼容旧调用签名：自动路由至树状就近接驳
function seedInitialTrail(x1, y1, x2, y2, initTraffic) {
  const st = nearestSettlement(x1, y1) || world.settlements[0];
  connectSiteToRoadNetwork(x2, y2, st, Math.max(13.8, initTraffic || 14));
}

function connectBuildingToRoad(b, st) {
  if (!b || b.type === "ruin") return;
  const door = buildingDoorAnchor(b);
  b.doorX = door.x; b.doorY = door.y;
  const traffic = (b.type === "granary" || b.type === "market" || b.type === "museum" || b.type === "park_gate") ? 28 : 17.5;
  connectSiteToRoadNetwork(door.x, door.y, st, traffic);
}

function connectFarmToRoad(fm, st) {
  if (!fm) return;
  const anchor = farmBorderAnchor(fm, st);
  connectSiteToRoadNetwork(anchor.x, anchor.y, st, 16.2);
}

// ---- 任意 360° 角度跨海微弧木石拱桥选线 ----
function findBestCrossSeaBridgeCandidate() {
  if (world.islands.length < 2) return null;
  for (let i = 0; i < world.islands.length; i++) {
    const a = world.islands[i];
    if (!a.settled) continue;
    for (let j = 0; j < world.islands.length; j++) {
      if (i === j) continue;
      const b = world.islands[j];
      if (!b.discovered) continue;
      const centerD = Math.hypot(b.x - a.x, b.y - a.y);
      if (centerD > a.r + b.r + 28) continue;
      const already = world.bridges.some(br =>
        (br.islAId === a.id && br.islBId === b.id) ||
        (br.islAId === b.id && br.islBId === a.id) ||
        (Math.hypot(br.x1 - a.x, br.y1 - a.y) < a.r + 9 && Math.hypot(br.x2 - b.x, br.y2 - b.y) < b.r + 9) ||
        (Math.hypot(br.x2 - a.x, br.y2 - a.y) < a.r + 9 && Math.hypot(br.x1 - b.x, br.y1 - b.y) < b.r + 9)
      );
      if (already) continue;

      const baseAng = Math.atan2(b.y - a.y, b.x - a.x);
      let best = null, bestSpan = Infinity;
      for (let da = -2; da <= 2; da++) {
        const ang = baseAng + da * 0.11;
        const ux = Math.cos(ang), uy = Math.sin(ang);
        let shoreA = null, shoreB = null;
        const limA = a.r * 1.38 + 10, limB = b.r * 1.38 + 10;
        for (let d = 2; d <= limA; d += 0.6) {
          const px = a.x + ux * d, py = a.y + uy * d;
          if (rawElevationAt(px, py) >= ELEV.WATER_MAX + 0.008) shoreA = { x: px, y: py };
        }
        for (let d = 2; d <= limB; d += 0.6) {
          const px = b.x - ux * d, py = b.y - uy * d;
          if (rawElevationAt(px, py) >= ELEV.WATER_MAX + 0.008) shoreB = { x: px, y: py };
        }
        if (!shoreA || !shoreB) continue;
        const span = Math.hypot(shoreB.x - shoreA.x, shoreB.y - shoreA.y);
        let allSea = true;
        for (let st = 1; st <= 7; st++) {
          const u = st / 8;
          const mx = shoreA.x + (shoreB.x - shoreA.x) * u;
          const my = shoreA.y + (shoreB.y - shoreA.y) * u;
          if (rawElevationAt(mx, my) >= ELEV.WATER_MAX - 0.004) { allSea = false; break; }
        }
        if (allSea && span >= 3.5 && span <= 26 && span < bestSpan) {
          bestSpan = span;
          best = { x1: shoreA.x, y1: shoreA.y, x2: shoreB.x, y2: shoreB.y, span, islA: a, islB: b };
        }
      }
      if (best) return best;
    }
  }
  return null;
}


"use strict";
// ============ 连续空间 360° 视线寻路与岛际连通判定导航引擎（v1.0.0 方案 C · 零全局网格） ============
// 1. 岛屿连通域 O(1) 剪枝：若起终点分属不同岛屿，未通桥时零搜索瞬时拒止，已通桥时直接经自由跨海拱桥门户接驳；
// 2. 同岛优先零搜索 360° 连续射线直达（canWalkSegment）；
// 3. 遇海湾、湖泊或山脊阻隔时，展开轻量 12 向连续极坐标绕障 + 连续视线拉直，输出贴合等高线的切线航点。

const _NAV_ANGS = 12;
const _NAV_COS = new Float64Array(_NAV_ANGS);
const _NAV_SIN = new Float64Array(_NAV_ANGS);
for (let i = 0; i < _NAV_ANGS; i++) {
  const a = (i / _NAV_ANGS) * Math.PI * 2;
  _NAV_COS[i] = Math.cos(a);
  _NAV_SIN[i] = Math.sin(a);
}

function islandOfPoint(x, y) {
  let best = null, bestScore = Infinity;
  for (let i = 0; i < world.islands.length; i++) {
    const isl = world.islands[i];
    const d = Math.hypot(x - isl.x, y - isl.y);
    const maxSpan = isl.r * (1 + (isl.a2 || 0.12) + (isl.a3 || 0.09) + (isl.a5 || 0.05)) + 9.5;
    if (d <= maxSpan) {
      const ratio = d / Math.max(1, maxSpan);
      if (ratio < bestScore) { bestScore = ratio; best = isl; }
    }
  }
  return best;
}

function _bridgeEndpointsIslands(br) {
  const id1 = br.islAId || (islandOfPoint(br.x1, br.y1) && islandOfPoint(br.x1, br.y1).id) || 0;
  const id2 = br.islBId || (islandOfPoint(br.x2, br.y2) && islandOfPoint(br.x2, br.y2).id) || 0;
  return (id1 && id2 && id1 !== id2) ? { id1, id2 } : null;
}

// BFS 搜索多跳跨海拱桥连通链（支持 A↔B↔C 多岛联桥贯通）
function _findBridgeChain(idA, idB) {
  if (idA === idB) return [];
  const adj = new Map();
  for (let i = 0; i < world.bridges.length; i++) {
    const br = world.bridges[i];
    if (!br.done) continue;
    const ep = _bridgeEndpointsIslands(br);
    if (!ep) continue;
    if (!adj.has(ep.id1)) adj.set(ep.id1, []);
    if (!adj.has(ep.id2)) adj.set(ep.id2, []);
    adj.get(ep.id1).push({ to: ep.id2, nearX: br.x1, nearY: br.y1, farX: br.x2, farY: br.y2 });
    adj.get(ep.id2).push({ to: ep.id1, nearX: br.x2, nearY: br.y2, farX: br.x1, farY: br.y1 });
  }
  if (!adj.has(idA) || !adj.has(idB)) return null;
  const prev = new Map([[idA, null]]);
  const q = [idA];
  for (let qi = 0; qi < q.length; qi++) {
    const cur = q[qi];
    const edges = adj.get(cur) || [];
    for (let i = 0; i < edges.length; i++) {
      const ed = edges[i];
      if (prev.has(ed.to)) continue;
      prev.set(ed.to, { from: cur, hop: ed });
      if (ed.to === idB) {
        const chain = [];
        let k = idB;
        while (k !== idA) {
          const p = prev.get(k);
          chain.push(p.hop);
          k = p.from;
        }
        chain.reverse();
        return chain;
      }
      q.push(ed.to);
    }
  }
  return null;
}

function areIslandsBridged(idA, idB) {
  if (idA === idB) return true;
  return _findBridgeChain(idA, idB) !== null;
}

function arePointsLandConnected(x0, y0, x1, y1) {
  const iA = islandOfPoint(x0, y0);
  const iB = islandOfPoint(x1, y1);
  if (!iA || !iB) return Math.hypot(x1 - x0, y1 - y0) < 16 && canWalkSegment(x0, y0, x1, y1);
  return areIslandsBridged(iA.id, iB.id);
}

function canWalkSegment(x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.25) return isWalkablePoint(x1, y1);
  const steps = Math.max(2, Math.ceil(dist / 0.52));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!isWalkablePoint(x0 + dx * t, y0 + dy * t)) return false;
  }
  return true;
}

function snapToWalkable(tx, ty, fromX, fromY) {
  if (isWalkablePoint(tx, ty)) return { x: tx, y: ty };
  const baseAng = (fromX !== undefined) ? Math.atan2(fromY - ty, fromX - tx) : 0;
  for (let r = 0.6; r <= 3.0; r += 0.6) {
    for (let k = 0; k < 12; k++) {
      const a = baseAng + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
      const px = tx + Math.cos(a) * r, py = ty + Math.sin(a) * r;
      if (isWalkablePoint(px, py)) return { x: px, y: py };
    }
  }
  return null;
}

function _localContinuousSearch(sx, sy, tx, ty, maxIter) {
  const step = 1.85;
  const qKey = (x, y) => Math.round((x - sx) / 0.92) + "," + Math.round((y - sy) / 0.92);
  const visited = new Map();
  const open = [{ x: sx, y: sy, g: 0, f: Math.hypot(tx - sx, ty - sy), parent: null }];
  visited.set(qKey(sx, sy), 0);

  const limit = maxIter || 160;
  let iter = 0;

  while (open.length > 0 && iter++ < limit) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();

    const dGoal = Math.hypot(tx - cur.x, ty - cur.y);
    if (dGoal <= step * 1.35 && canWalkSegment(cur.x, cur.y, tx, ty)) {
      const raw = [{ x: tx, y: ty }];
      let p = cur;
      while (p && p.parent) { raw.push({ x: p.x, y: p.y }); p = p.parent; }
      raw.reverse();
      return _pullContinuousWaypoints(sx, sy, raw);
    }

    for (let d = 0; d < _NAV_ANGS; d++) {
      const nx = cur.x + _NAV_COS[d] * step;
      const ny = cur.y + _NAV_SIN[d] * step;
      if (!isWalkablePoint(nx, ny)) continue;
      if (!isWalkablePoint((cur.x + nx) * 0.5, (cur.y + ny) * 0.5)) continue;
      const k = qKey(nx, ny);
      const ng = cur.g + step;
      const prevG = visited.get(k);
      if (prevG !== undefined && prevG <= ng) continue;
      visited.set(k, ng);
      open.push({ x: nx, y: ny, g: ng, f: ng + Math.hypot(tx - nx, ty - ny) * 1.15, parent: cur });
    }
  }
  return null;
}

function _pullContinuousWaypoints(sx, sy, pts) {
  if (pts.length <= 1) return pts;
  const out = [];
  let ax = sx, ay = sy;
  let i = 0;
  while (i < pts.length) {
    let farthest = i;
    for (let j = pts.length - 1; j > i; j--) {
      if (canWalkSegment(ax, ay, pts[j].x, pts[j].y)) { farthest = j; break; }
    }
    out.push(pts[farthest]);
    ax = pts[farthest].x;
    ay = pts[farthest].y;
    i = farthest + 1;
  }
  return out;
}

function planContinuousRoute(sx, sy, tx, ty, allowBridgePortal) {
  const goal = snapToWalkable(tx, ty, sx, sy);
  if (!goal) return null;
  if (Math.hypot(goal.x - sx, goal.y - sy) < 0.25) return [goal];

  const iStart = islandOfPoint(sx, sy);
  const iGoal = islandOfPoint(goal.x, goal.y);

  // 跨岛多跳连通剪枝：不同岛屿若未通桥直接返回 null，若已通单桥或多桥链则依次经各跨海拱桥门户接驳
  if (iStart && iGoal && iStart.id !== iGoal.id) {
    if (allowBridgePortal === false) return null;
    const chain = _findBridgeChain(iStart.id, iGoal.id);
    if (!chain || !chain.length) return null;
    const fullRoute = [];
    let cx = sx, cy = sy;
    for (let i = 0; i < chain.length; i++) {
      const hop = chain[i];
      const leg = planContinuousRoute(cx, cy, hop.nearX, hop.nearY, false);
      if (!leg) return null;
      for (let j = 0; j < leg.length; j++) fullRoute.push(leg[j]);
      const farWalk = snapToWalkable(hop.farX, hop.farY, hop.nearX, hop.nearY) || { x: hop.farX, y: hop.farY };
      fullRoute.push(farWalk);
      cx = farWalk.x; cy = farWalk.y;
    }
    const lastLeg = planContinuousRoute(cx, cy, goal.x, goal.y, false);
    if (!lastLeg) return null;
    for (let j = 0; j < lastLeg.length; j++) fullRoute.push(lastLeg[j]);
    return fullRoute;
  }

  // 1. 同岛无遮挡 360° 连续直线秒达
  if (canWalkSegment(sx, sy, goal.x, goal.y)) {
    return [goal];
  }

  // 2. 同岛海湾/池塘/中心雪峰 12 向连续切线绕障（充裕步数支持环岛半周绕越雪岭）
  return _localContinuousSearch(sx, sy, goal.x, goal.y, 180);
}


"use strict";
// ============ 连续空间居民（Agent）与全生态/山海神兽（Creature）状态机（v1.0.0 方案 C） ============

const agents = [];
const creatures = [];

function faceTurn(ent, dx, dy, dt) {
  ent.faceHoldT = Math.max(0, (ent.faceHoldT || 0) - (dt || 0.05));
  const want = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "right" : "left") : (dy >= 0 ? "down" : "up");
  if (!ent.face || want === ent.face) return;
  const opp = (ent.face === "left" && want === "right") || (ent.face === "right" && want === "left") ||
              (ent.face === "up" && want === "down") || (ent.face === "down" && want === "up");
  if (opp || ent.faceHoldT <= 0) {
    ent.face = want;
    ent.faceHoldT = 0.55;
  }
}

class Creature {
  constructor(x, y, type) {
    this.id = world.nextId++;
    this.type = type;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.face = "right";
    this.faceHoldT = 0;
    this.phase = hash2(this.id * 37, 901) * 10;
    this.age = 1 + hash2(this.id * 19, 902) * 5;
    this.tamed = false;
    this.tameness = 0;
    this.ownerId = null;
    this.riddenBy = null;
    this.pastureId = null;
    this.target = null;
    this.moveCd = 1 + rand() * 3;
    this.dead = false;
    this.deathReason = "";
  }

  habitatValid(px, py) {
    const meta = CREATURE_META[this.type] || CREATURE_META.deer;
    if (meta.flier || meta.habitat === "air") return true;
    const tk = terrainKindAt(px, py);
    if (meta.habitat === "deep") return tk === "deep" || tk === "water";
    if (meta.habitat === "water") return tk === "water" || tk === "deep" || tk === "pond" || tk === "river";
    if (meta.habitat === "shore") return tk === "sand" || tk === "water" || tk === "meadow" || tk === "river";
    return tk === "meadow" || tk === "sand";
  }

  update(dt) {
    if (this.dead) return;
    const meta = CREATURE_META[this.type] || CREATURE_META.deer;
    this.phase += dt * (this.moving || meta.flier ? 4.4 : 2.1);
    this.age += dt / (SIM.DAY_LEN * SIM.YEAR_DAYS);

    if (this.riddenBy) {
      if (this.riddenBy.dead || this.riddenBy.mount !== this) {
        this.riddenBy = null;
      } else {
        this.x = this.riddenBy.x;
        this.y = this.riddenBy.y;
        this.face = this.riddenBy.face;
        this.moving = this.riddenBy.state === "walk";
        return;
      }
    }

    // 已认主灵宠（柴犬/麒麟/九尾狐/独角兽）柔和伴随主人游走
    if (this.tamed && this.ownerId && !meta.mount) {
      const ow = agents.find(a => a.id === this.ownerId && !a.dead);
      if (ow && ow.state !== "voyage") {
        const d = Math.hypot(ow.x - this.x, ow.y - this.y);
        if (d > 2.6) {
          this.target = { x: ow.x + (hash2(this.id, (world.time | 0)) - 0.5) * 1.6, y: ow.y + 0.8 };
          this.grazeT = 0;
        }
      }
    }

    // 北海玄武镇海丰渔：周期性滋养周边 18 米浅海鱼群生态
    if (this.type === "xuanwu") {
      this._nourishCd = (this._nourishCd === undefined ? 10 : this._nourishCd) - dt;
      if (this._nourishCd <= 0) {
        this._nourishCd = 18;
        const spots = world.propHash.queryRadius(this.x, this.y, 18, p => !p.depleted && p.kind === "fish_spot");
        for (let i = 0; i < spots.length; i++) spots[i].stock = spots[i].maxStock || 5;
      }
    }

    // 陆生/岸栖生灵抵达后自然驻足低头啮草、嚼竹、摇尾或理羽，而非永不停歇机械折返
    if (this.grazeT > 0 && !meta.flier && meta.habitat !== "deep") {
      this.grazeT -= dt;
      this.moving = false;
      return;
    }

    this.moveCd -= dt;
    if (this.moveCd <= 0 || !this.target) {
      this.moveCd = 2.4 + rand() * 4.2;
      if (this.pastureId) {
        const ps = world.pastures.find(p => p.id === this.pastureId);
        if (ps) {
          const distCenter = Math.hypot(this.x - ps.cx, this.y - ps.cy);
          if (distCenter > ps.maxR + 4.5) {
            this.target = { x: ps.gatePos.x, y: ps.gatePos.y };
          } else if (rand() < 0.25) {
            const ang = rand() * Math.PI * 2;
            this.target = { x: ps.gatePos.x + Math.cos(ang) * 3.0, y: ps.gatePos.y + Math.sin(ang) * 3.0 };
          } else {
            const ang = rand() * Math.PI * 2;
            const rr = rand() * ps.minR * 0.82;
            this.target = { x: ps.cx + Math.cos(ang) * rr, y: ps.cy + Math.sin(ang) * rr };
          }
        }
      } else {
        for (let tr = 0; tr < 8; tr++) {
          const ang = rand() * Math.PI * 2;
          const dist = 2.5 + rand() * (meta.flier ? 12 : 6.5);
          const nx = this.x + Math.cos(ang) * dist;
          const ny = this.y + Math.sin(ang) * dist;
          if (isRevealed(nx, ny) && this.habitatValid(nx, ny)) {
            this.target = { x: nx, y: ny };
            break;
          }
        }
      }
    }

    if (this.target) {
      const dx = this.target.x - this.x, dy = this.target.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.35) {
        this.target = null;
        this.moving = false;
        if (!meta.flier && meta.habitat !== "deep") this.grazeT = 1.5 + rand() * 2.1;
      } else {
        const spd = (meta.speed || 0.9) * dt;
        const nx = this.x + (dx / dist) * Math.min(dist, spd);
        const ny = this.y + (dy / dist) * Math.min(dist, spd);
        const checkHab = meta.flier || (((this.id + ((world.time * 4) | 0)) & 3) !== 0) || this.habitatValid(nx, ny);
        if (checkHab) {
          this.x = nx;
          this.y = ny;
          this.moving = true;
          faceTurn(this, dx, dy, dt);
        } else {
          this.target = null;
          this.moving = false;
        }
      }
    } else {
      this.moving = false;
    }
  }
}

function spawnCreature(x, y, type) {
  const c = new Creature(x, y, type);
  creatures.push(c);
  return c;
}

function spawnIslandWildlife(isl) {
  const landTypes = ["deer", "rabbit", "fox", "boar", "cow", "goat", "horse"];
  if (isl.r >= 11) landTypes.push("panda", "alpaca", "bear");
  const count = Math.max(4, Math.round(isl.r * 0.7));
  for (let i = 0; i < count; i++) {
    const a = hash2(isl.id * 43 + i, 911) * Math.PI * 2;
    const d = isl.r * (0.18 + 0.55 * hash2(isl.id * 43 + i, 912));
    const px = isl.x + Math.cos(a) * d, py = isl.y + Math.sin(a) * d;
    const tk = terrainKindAt(px, py);
    if (tk === "meadow") {
      const tp = landTypes[(i + isl.id) % landTypes.length];
      spawnCreature(px, py, tp);
    } else if (tk === "sand") {
      spawnCreature(px, py, (i & 1) ? "crab" : "penguin");
    }
  }
  // 岸畔海龟、海豚、飞鸟与远洋鲸
  spawnCreature(isl.x + isl.r + 3.2, isl.y, "turtle");
  spawnCreature(isl.x - isl.r - 3.6, isl.y + 1.5, "dolphin");
  spawnCreature(isl.x + 1.5, isl.y - 1.5, isl.id % 3 === 0 ? "crane" : "bird");
  if (isl.id <= 2) {
    for (let k = 0; k < 8; k++) {
      const wa = k * (Math.PI / 4);
      const wx = isl.x + Math.cos(wa) * (isl.r + 8.5), wy = isl.y + Math.sin(wa) * (isl.r + 8.5);
      if (terrainKindAt(wx, wy) === "deep") { spawnCreature(wx, wy, "whale"); break; }
    }
  }
}

class Agent {
  constructor(x, y, opts) {
    const o = opts || {};
    this.id = world.nextId++;
    this.sex = o.sex || ((hash2(this.id, 17) < 0.5) ? "f" : "m");
    const nm = uniquePersonName(o.surname, this.sex);
    this.surname = nm.surname;
    this.name = o.name || nm.name;
    this.x = x;
    this.y = y;
    this.face = "down";
    this.faceHoldT = 0;
    this.phase = hash2(this.id, 31) * 6;
    this.age = o.age !== undefined ? o.age : (20 + Math.floor(rand() * 20));
    this.gen = o.gen || 1;
    this.fatherId = o.fatherId || null;
    this.motherId = o.motherId || null;
    this.mentor = null;
    this.friendId = null;
    this.native = !!o.native;

    this.adventure = 0.2 + hash2(this.id, 53) * 0.8;
    this.diligence = 0.55 + hash2(this.id, 71) * 0.45;
    this.skill = o.skill || (0.06 + hash2(this.id, 89) * 0.14);
    const jobs = ["farmer", "woodcutter", "builder", "miner", "fisher", "hunter", "explorer"];
    this.job = o.job || (this.adventure > 0.82 ? "explorer" : jobs[this.id % jobs.length]);
    const hobbies = ["explore", "flower", "drink", "climb", "fish", "animal", "homebody"];
    this.hobby = hobbies[(this.id * 3) % hobbies.length];

    this.hunger = 86 + rand() * 14;
    this.thirst = 86 + rand() * 14;
    this.energy = 84 + rand() * 16;
    this.mood = 82 + hash2(this.id, 107) * 16;
    this.speed = SIM.AGENT_SPEED * (0.9 + hash2(this.id, 113) * 0.22);

    this.state = "idle";
    this.waypoints = null;
    this.wpIdx = 0;
    this.onArrive = null;
    this.actionT = 0;
    this.thinkCd = rand() * 1.2;
    this.homeId = null;
    this.settlementId = o.settlementId || (world.settlements[0] && world.settlements[0].id) || 1;
    this.task = null;
    this.carry = null; // { item, count }
    this.pack = [];
    this.mount = null;
    this.drunkT = 0;
    this.coffeeT = 0;
    this.cheerT = 0;
    this.depressed = false;
    this.sick = false;
    this.dead = false;
    this.deathReason = "";
    this.friendNear = false;
    this.bonfireNear = false;
    this.academyNear = false;
    this.hotspringNear = false;
    this.marketNear = false;
    this._revealCd = 0;
  }

  mySettlement() {
    return world.settlements.find(s => s.id === this.settlementId) || nearestSettlement(this.x, this.y) || world.settlements[0];
  }

  myHome() {
    return this.homeId ? world.buildings.find(b => b.id === this.homeId) : null;
  }

  goTo(tx, ty, onArriveFn) {
    const route = planContinuousRoute(this.x, this.y, tx, ty);
    if (!route) return false;
    this.waypoints = route;
    this.wpIdx = 0;
    this.state = "walk";
    this.onArrive = onArriveFn || null;
    // 远途自动唤马骑乘
    const totalDist = Math.hypot(tx - this.x, ty - this.y);
    if (!this.mount && totalDist >= SIM.RIDE_MOUNT_DIST) {
      for (let i = 0; i < creatures.length; i++) {
        const c = creatures[i];
        if (!c.dead && c.type === "horse" && c.tamed && (!c.ownerId || c.ownerId === this.id) &&
            !c.riddenBy && Math.hypot(c.x - this.x, c.y - this.y) <= 3.5) {
          this.mount = c;
          c.riddenBy = this;
          break;
        }
      }
    }
    return true;
  }

  dismount() {
    if (this.mount) {
      this.mount.riddenBy = null;
      this.mount = null;
    }
  }

  update(dt) {
    if (this.dead) return;
    if (this.state === "voyage") return;

    this.phase += dt * (this.state === "walk" ? (this.coffeeT > 0 ? 5.6 : 4.2) : 2.5);
    this.age += dt / (SIM.DAY_LEN * SIM.YEAR_DAYS);
    if (this.age > 82 && rand() < dt * 0.004) {
      this.die("寿终正寝");
      return;
    }

    if (this.drunkT > 0) this.drunkT = Math.max(0, this.drunkT - dt);
    if (this.coffeeT > 0) this.coffeeT = Math.max(0, this.coffeeT - dt);
    if (this.cheerT > 0) this.cheerT = Math.max(0, this.cheerT - dt);

    // 贴近未知星渊边缘时主动揭示有机透镜视野
    this._revealCd -= dt;
    if (this._revealCd <= 0 && (this._revX === undefined || Math.hypot(this.x - this._revX, this.y - this._revY) > 2.8)) {
      this._revealCd = 1.8; this._revX = this.x; this._revY = this.y;
      for (let a = 0; a < 6; a++) {
        const ang = a * (Math.PI / 3);
        const px = this.x + Math.cos(ang) * 4.5, py = this.y + Math.sin(ang) * 4.5;
        if (!isRevealed(px, py)) {
          const bonus = hasHousedRelic("reveal") ? 3 : 0;
          revealLens(this.x, this.y, 13 + this.adventure * 5 + bonus);
          break;
        }
      }
    }

    // 需求代谢与地标/神兽光环
    const isSleep = this.state === "sleep";
    const isNight = world.timeOfDay > SIM.NIGHT_START || world.timeOfDay < SIM.NIGHT_END;
    this.hunger = Math.max(0, this.hunger - SIM.HUNGER_DECAY * (isSleep ? 0.45 : 1.0) * dt);
    this.thirst = Math.max(0, this.thirst - SIM.THIRST_DECAY * (isSleep ? 0.5 : 1.0) * dt);
    if (isSleep) {
      this.energy = Math.min(100, this.energy + SIM.ENERGY_REGEN * dt);
      this.mood = Math.min(100, this.mood + 1.1 * dt);
    } else {
      const cfMul = this.coffeeT > 0 ? 0.58 : 1.0;
      const winMul = (world.festival && world.festival.kind === "winter") ? 0.82 : 1.0;
      this.energy = Math.max(0, this.energy - SIM.ENERGY_DECAY * cfMul * winMul * dt);
      const cheerMul = this.cheerT > 0 ? 0.4 : 1.0;
      this.mood = Math.max(5, this.mood - SIM.MOOD_DECAY * cheerMul * dt);
    }

    // 周期性环境邻近感知（篝火/学堂/温泉/市集/神兽/驯兽与师徒传艺）
    if (((this.id + (world.time * 2 | 0)) & 7) === 0) {
      this._senseSurroundings(dt * 4, isNight);
    }

    if (this.actionT > 0) {
      this.actionT -= dt;
      if (this.actionT <= 0) {
        this.state = "idle";
        this.actKind = "";
        if (this.onArrive) { const fn = this.onArrive; this.onArrive = null; fn(); }
      }
      return;
    }

    if (this.state === "sleep") {
      if ((!isNight && this.energy >= 94) || this.energy >= 99.5) {
        this.state = "idle";
      }
      return;
    }

    if (this.state === "walk") {
      this._stepContinuous(dt);
      return;
    }

    if (this.state === "work") {
      this._doContinuousWork(dt);
      return;
    }

    this.thinkCd -= dt;
    if (this.thinkCd <= 0) {
      this.thinkCd = 0.65 + rand() * 0.7;
      this.decide(isNight);
    }
  }

  _senseSurroundings(dtSpan, isNight) {
    this.bonfireNear = false; this.academyNear = false; this.hotspringNear = false; this.marketNear = false;
    const nearB = world.bldgHash.queryRadius(this.x, this.y, 8.5);
    for (let i = 0; i < nearB.length; i++) {
      const b = nearB[i];
      if (b.type === "bonfire") { this.bonfireNear = true; if (isNight) this.mood = Math.min(100, this.mood + 0.45 * dtSpan); }
      else if (b.type === "academy") { this.academyNear = true; if (this.age < 20) this.skill = Math.min(1, this.skill + 0.003 * dtSpan); }
      else if (b.type === "hotspring") { this.hotspringNear = true; this.mood = Math.min(100, this.mood + 0.5 * dtSpan); this.energy = Math.min(100, this.energy + 1.1 * dtSpan); this.depressed = false; }
      else if (b.type === "market") { this.marketNear = true; this.mood = Math.min(100, this.mood + 0.25 * dtSpan); }
      else if (b.type === "museum") { this.mood = Math.min(100, this.mood + 0.35 * dtSpan); }
    }
    if (world.rainbow || world.aurora || world.mirage || world.festival) {
      const festBoost = (world.festival && hasHousedRelic("festival")) ? 1.25 : 1.0;
      this.mood = Math.min(100, this.mood + 0.32 * festBoost * dtSpan);
    }
    if (hasHousedRelic("mood")) {
      this.mood = Math.min(100, this.mood + 0.22 * dtSpan);
      this.depressed = false;
    }
    // 亲近驯化野马、柴犬、食铁兽或山海瑞兽
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      if (c.dead) continue;
      const d = Math.hypot(c.x - this.x, c.y - this.y);
      const cm = CREATURE_META[c.type];
      if (cm && cm.mythic && d <= 10) {
        this.mood = Math.min(100, this.mood + 0.55 * dtSpan);
        if (c.type === "nine_tailed_fox") this.skill = Math.min(1, this.skill + 0.004 * dtSpan);
        else if (c.type === "qilin") { this.energy = Math.min(100, this.energy + 1.25 * dtSpan); this.depressed = false; }
      }
      if (cm && cm.tamable && !c.tamed && d <= 2.4) {
        c.tameness = (c.tameness || 0) + dtSpan * (this.hobby === "animal" ? 0.9 : 0.45);
        if (c.tameness >= 3.0) {
          c.tamed = true;
          c.ownerId = this.id;
          this.mood = Math.min(100, this.mood + (cm.tameJoy || 18));
          logMsg(`${this.name} 温言抚慰，与一只${cm.name}结下灵犀羁绊！`, "eco");
          emit("tame", { x: this.x, y: this.y, type: c.type });
        }
      }
    }
    // 挚友同行与宗师传艺
    this.friendNear = false;
    for (let i = 0; i < agents.length; i++) {
      const o = agents[i];
      if (o === this || o.dead || o.state === "voyage") continue;
      const d = Math.hypot(o.x - this.x, o.y - this.y);
      if (d <= 3.2) {
        if (!this.friendId && rand() < 0.04) { this.friendId = o.id; o.friendId = this.id; }
        if (this.friendId === o.id) { this.friendNear = true; this.mood = Math.min(100, this.mood + 0.25 * dtSpan); }
        if (this.skill >= 0.72 && o.skill < this.skill - 0.15 && o.age < 40) {
          o.skill = Math.min(1, o.skill + 0.005 * dtSpan);
          if (!o.mentor) o.mentor = this.name;
        }
      }
    }
  }

  _leaveTask() {
    if (!this.task) return;
    const ws = this.task.workers;
    if (ws) {
      const idx = ws.indexOf(this);
      if (idx >= 0) ws.splice(idx, 1);
    }
    this.task = null;
  }

  _stepContinuous(dt) {
    if (!this.waypoints || this.wpIdx >= this.waypoints.length) {
      this.waypoints = null;
      this.dismount();
      this.state = "idle";
      if (this.onArrive) { const fn = this.onArrive; this.onArrive = null; fn(); }
      return;
    }
    const wp = this.waypoints[this.wpIdx];
    let dx = wp.x - this.x, dy = wp.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (this._rdMul === undefined || (((this.id + ((world.time * 4) | 0)) & 3) === 0)) this._rdMul = roadSpeedMulAt(this.x, this.y);
    const roadMul = this._rdMul;
    const mountMul = this.mount ? SIM.RIDE_SPEED_FACTOR : 1.0;
    const drunkMul = this.drunkT > 0 ? 0.68 : 1.0;
    const step = this.speed * roadMul * mountMul * drunkMul * dt;

    if (dist <= step + 0.08) {
      if (isWalkablePoint(wp.x, wp.y)) {
        this.x = wp.x;
        this.y = wp.y;
      }
      this.wpIdx++;
      recordAgentFootstep(this);
      if (this.wpIdx >= this.waypoints.length) {
        this.waypoints = null;
        this.dismount();
        this.state = "idle";
        if (this.onArrive) { const fn = this.onArrive; this.onArrive = null; fn(); }
      }
      return;
    }

    // 柔和同伴避让分离力（Soft Crowd Separation：多人在曲街相遇自然微弧错身，绝不死板重叠）
    let sepX = 0, sepY = 0;
    for (let i = 0; i < agents.length; i++) {
      const o = agents[i];
      if (o === this || o.dead || o.state === "voyage") continue;
      const ox = this.x - o.x, oy = this.y - o.y;
      const od2 = ox * ox + oy * oy;
      if (od2 > 1e-4 && od2 < 0.42) {
        const inv = 0.18 / Math.sqrt(od2);
        sepX += ox * inv; sepY += oy * inv;
      }
    }

    let vx = dx / dist + sepX, vy = dy / dist + sepY;
    const vn = Math.hypot(vx, vy) || 1;
    vx /= vn; vy /= vn;
    const nx = this.x + vx * step, ny = this.y + vy * step;
    if (isWalkablePoint(nx, ny)) {
      this.x = nx;
      this.y = ny;
    } else {
      const gx = this.x + (dx / dist) * step, gy = this.y + (dy / dist) * step;
      if (isWalkablePoint(gx, gy)) {
        this.x = gx;
        this.y = gy;
      } else {
        // 遇到新挖荷塘或海湾阻隔时尝试切向滑移，若仍受阻则安全重规划路径，绝不踏入水域
        const baseA = Math.atan2(dy, dx);
        let moved = false;
        for (const off of [0.72, -0.72, 1.32, -1.32]) {
          const tx = this.x + Math.cos(baseA + off) * step;
          const ty = this.y + Math.sin(baseA + off) * step;
          if (isWalkablePoint(tx, ty)) { this.x = tx; this.y = ty; moved = true; break; }
        }
        if (!moved) {
          this.waypoints = null;
          this.onArrive = null;
          this.dismount();
          this.state = "idle";
          return;
        }
      }
    }
    faceTurn(this, dx, dy, dt);
    recordAgentFootstep(this);
  }

  _depositCarry() {
    if (!this.carry) return;
    const st = this.mySettlement();
    if (st) {
      const sk = ensureStock(st);
      sk[this.carry.item] = (sk[this.carry.item] || 0) + this.carry.count;
    }
    this.carry = null;
    this.pack = [];
  }

  _setCarry(item, count) {
    this.carry = { item, count };
    this.pack = [{ item, n: count, haul: true }];
  }

  _doContinuousWork(dt) {
    const tk = this.task;
    if (!tk || tk.done) {
      this._leaveTask();
      this.state = "idle";
      return;
    }
    const skillBonus = 1 + this.skill * 0.35 + (hasHousedRelic("build") ? 0.14 : 0);
    const effort = SIM.WORK_EFFORT * this.diligence * skillBonus * dt;
    tk.progress += effort;
    if (tk.type === "BRIDGE" && tk.meta && tk.meta.bridge) {
      tk.meta.bridge.progress = Math.min(tk.need, tk.progress);
    }
    this.skill = Math.min(1, this.skill + (this.academyNear ? 0.004 : 0.002) * (hasHousedRelic("skill") ? 1.22 : 1) * dt);

    if (tk.progress >= tk.need) {
      completeWorldTask(tk, this);
      this._leaveTask();
      if (this.carry) {
        const st = this.mySettlement();
        if (st && this.goTo(st.x, st.y, () => { this._depositCarry(); this.state = "idle"; })) return;
        this._depositCarry();
      }
      this.state = "idle";
    }
  }

  decide(isNight) {
    const st = this.mySettlement();
    const sk = st ? ensureStock(st) : null;

    // 1. 夜间或疲惫归家安眠
    if (this.energy < 20 || (isNight && this.energy < 84)) {
      const hm = this.myHome() || st;
      if (hm && Math.hypot(hm.x - this.x, hm.y - this.y) > 1.5) {
        if (this.goTo(hm.x, hm.y, () => { this.state = "sleep"; })) return;
      }
      this.state = "sleep";
      return;
    }

    // 2. 饥饿觅食
    if (this.hunger < 34) {
      if (sk && sk.food >= 1) {
        if (Math.hypot(st.x - this.x, st.y - this.y) > 1.8) {
          if (this.goTo(st.x, st.y, () => {
            if (sk.food >= 1) sk.food -= 1;
            this.hunger = 100;
            this.state = "eat";
            this.actionT = 1.2;
          })) return;
        }
        sk.food = Math.max(0, sk.food - 1);
        this.hunger = 100;
        this.state = "eat";
        this.actionT = 1.2;
        return;
      }
      const berry = world.propHash.nearest(this.x, this.y, 26, p => !p.depleted && (p.kind === "berry" || p.kind === "fruit" || p.kind === "mushroom") && p.stock > 0);
      if (berry && this.goTo(berry.x, berry.y, () => {
        berry.stock = Math.max(0, berry.stock - 1);
        this.hunger = Math.min(100, this.hunger + 68);
        this.state = "eat";
        this.actionT = 1.2;
      })) return;
    }

    // 3. 口渴畅饮（优先享用咖啡/果汁/麦酒，次选井水与曲流清泉）
    if (this.thirst < 34) {
      if (sk && (sk.coffee > 0 || sk.juice > 0 || sk.beer > 0 || sk.water > 0)) {
        const goDrink = () => {
          if (sk.coffee > 0) { sk.coffee--; this.coffeeT = 110; this.mood = Math.min(100, this.mood + 10); }
          else if (sk.beer > 0) { sk.beer--; this.drunkT = 32; this.mood = Math.min(100, this.mood + 26); }
          else if (sk.juice > 0) { sk.juice--; this.energy = Math.min(100, this.energy + 12); this.mood = Math.min(100, this.mood + 14); }
          else if (sk.water > 0) { sk.water--; this.mood = Math.min(100, this.mood + 4); }
          this.thirst = 100;
          this.state = "drink";
          this.actionT = 1.1;
        };
        if (Math.hypot(st.x - this.x, st.y - this.y) > 1.8) {
          if (this.goTo(st.x, st.y, goDrink)) return;
        }
        goDrink();
        return;
      }
      const well = world.buildings.find(b => b.type === "well" && Math.hypot(b.x - this.x, b.y - this.y) < 28 && arePointsLandConnected(this.x, this.y, b.x, b.y));
      if (well && this.goTo(well.x, well.y, () => { this.thirst = 100; this.state = "drink"; this.actionT = 1.0; })) return;
      this.thirst = Math.min(100, this.thirst + 65);
      return;
    }

    // 4. 送缴身上搬运物资回仓
    if (this.carry && st) {
      if (Math.hypot(st.x - this.x, st.y - this.y) > 1.8) {
        if (this.goTo(st.x, st.y, () => { this._depositCarry(); this.state = "idle"; })) return;
      }
      this._depositCarry();
      return;
    }

    // 5. 闲暇游乐与巡游散心（泡山麓温泉、研读经卷、瞻仰藏品阁、观戏欢舞、畅玩游乐园；仅选陆路/桥路连通处）
    if ((this.mood < 58 || world.festival) && rand() < (world.festival ? 0.58 : 0.45)) {
      const funSpots = world.buildings.filter(b =>
        (b.type === "hotspring" || b.type === "market" || b.type === "museum" || b.type === "academy" ||
         b.type === "ferris" || b.type === "carousel" || b.type === "theater" || b.type === "pavilion" || b.type === "bonfire") &&
        arePointsLandConnected(this.x, this.y, b.x, b.y)
      );
      if (funSpots.length > 0) {
        const sp = funSpots[randInt(0, funSpots.length - 1)];
        if (this.goTo(sp.x, sp.y, () => {
          this.state = "play";
          this.actKind = sp.type === "hotspring" ? "bathe"
            : (sp.type === "academy" || sp.type === "museum") ? "read"
            : (sp.type === "pavilion" || sp.type === "market") ? "chat" : "cheer";
          this.actionT = sp.type === "hotspring" ? 3.2 : 2.8;
          this.mood = Math.min(100, this.mood + (sp.type === "ferris" || sp.type === "carousel" ? 30 : 22));
          this.cheerT = 160;
        })) return;
      }
    }

    // 6. 认领连续空间营造/农耕/采集/考古/造海任务（自动清理失效工位并仅选陆路/跨海桥可达任务）
    let bestTask = null, bestScore = Infinity;
    for (let i = 0; i < world.tasks.length; i++) {
      const tk = world.tasks[i];
      if (tk.done) continue;
      if (tk.workers && tk.workers.length) {
        for (let w = tk.workers.length - 1; w >= 0; w--) {
          const wk = tk.workers[w];
          if (!wk || wk.dead || wk.task !== tk) tk.workers.splice(w, 1);
        }
      }
      if (tk.workers.length >= (tk.maxWorkers || 2)) continue;
      if (!arePointsLandConnected(this.x, this.y, tk.x, tk.y)) continue;
      const d = Math.hypot(tk.x - this.x, tk.y - this.y);
      const jobMatch = (tk.job && tk.job === this.job) ? -14 : 0;
      const sc = d + jobMatch;
      if (sc < bestScore) { bestScore = sc; bestTask = tk; }
    }
    if (bestTask) {
      if (this.goTo(bestTask.x, bestTask.y, () => {
        if (bestTask.done) { this.state = "idle"; return; }
        this._leaveTask();
        this.task = bestTask;
        if (!bestTask.workers.includes(this)) bestTask.workers.push(this);
        this.face = bestTask.x >= this.x ? "right" : "left";
        this.state = "work";
      })) return;
    }

    // 7. 探险家扬帆远航或陆上拓荒点亮未知星渊
    if ((this.job === "explorer" || this.hobby === "explore") && rand() < 0.45) {
      const dock = world.buildings.find(b => b.type === "dock" && Math.hypot(b.x - this.x, b.y - this.y) < 30 && arePointsLandConnected(this.x, this.y, b.x, b.y));
      if (dock && sk && sk.wood >= SIM.SHIP_COST && world.ships.filter(s => !s.trade && !s.boat).length < 2 && rand() < 0.45) {
        if (this.goTo(dock.x, dock.y, () => {
          if (sk.wood >= SIM.SHIP_COST) {
            sk.wood -= SIM.SHIP_COST;
            launchExplorerShip(dock, this);
          }
        })) return;
      }
      const ang = rand() * Math.PI * 2;
      const dist = 6 + rand() * 10;
      const ex = this.x + Math.cos(ang) * dist, ey = this.y + Math.sin(ang) * dist;
      if (isWalkablePoint(ex, ey) && canWalkSegment(this.x, this.y, ex, ey) && this.goTo(ex, ey, () => {
        revealLens(this.x, this.y, 15 + (hasHousedRelic("reveal") ? 3 : 0));
        this.state = "play";
        this.actKind = "survey";
        this.actionT = 1.8;
      })) return;
    }

    // 8. 邻里寒暄、抚慰灵宠、执卷赏景或沿芳草曲街闲庭信步
    if (this.friendNear && rand() < 0.34) {
      this.state = "play";
      this.actKind = "chat";
      this.actionT = 2.1;
      this.mood = Math.min(100, this.mood + 6);
      return;
    }
    const nearPet = creatures.find(c => !c.dead && c.tamed && Math.hypot(c.x - this.x, c.y - this.y) <= 2.2);
    if (nearPet && rand() < 0.30) {
      this.face = nearPet.x >= this.x ? "right" : "left";
      this.state = "play";
      this.actKind = "pet";
      this.actionT = 2.0;
      this.mood = Math.min(100, this.mood + 8);
      return;
    }
    if (this.academyNear && rand() < 0.28) {
      this.state = "play";
      this.actKind = "read";
      this.actionT = 2.4;
      return;
    }
    if (world.festival && rand() < 0.38) {
      this.state = "play";
      this.actKind = "cheer";
      this.actionT = 2.4;
      return;
    }

    const base = st || { x: this.x, y: this.y };
    for (let tr = 0; tr < 4; tr++) {
      const ang = rand() * Math.PI * 2;
      const rad = 2.0 + rand() * 5.8;
      const wx = base.x + Math.cos(ang) * rad, wy = base.y + Math.sin(ang) * rad;
      if (isWalkablePoint(wx, wy) && canWalkSegment(this.x, this.y, wx, wy)) {
        this.waypoints = [{ x: wx, y: wy }];
        this.wpIdx = 0;
        this.onArrive = null;
        this.state = "walk";
        break;
      }
    }
  }

  die(reason) {
    if (this.dead) return;
    this.dead = true;
    this.deathReason = reason || "寿终正寝";
    this._leaveTask();
    this.dismount();
    logMsg(`${this.name}（享年 ${Math.floor(this.age)} 岁）${this.deathReason}。`, "life");
    emit("death", this);
  }
}

function spawnAgent(x, y, opts) {
  const a = new Agent(x, y, opts);
  agents.push(a);
  return a;
}


"use strict";
// ============ 无网格连续空间自治文明模拟调度器（规划署 / 任务结算 / 航船 / 天象节俗 / 时代史诗） ============

let _plannerAcc = 0;
let _histAcc = 0;
let _breedAcc = 0;

function settlementScoreOf(s) {
  let sc = 0;
  const R = SIM.SETTLEMENT_RADIUS;
  for (let i = 0; i < world.buildings.length; i++) {
    const b = world.buildings[i];
    if (Math.hypot(b.x - s.x, b.y - s.y) <= R + 3) {
      const def = BUILDING_DEFS[b.type];
      sc += def ? (def.score || 3) : 3;
      if (b.type === "house" && (b.floors || 1) > 1) sc += (b.floors - 1) * 2;
      if (b.type === "museum" && hasHousedRelic("prosper")) sc += 10;
    }
  }
  for (let i = 0; i < world.farms.length; i++) {
    const f = world.farms[i];
    if (Math.hypot(f.cx - s.x, f.cy - s.y) <= R + 2) sc += 3;
  }
  for (let i = 0; i < world.pastures.length; i++) {
    const p = world.pastures[i];
    if (Math.hypot(p.cx - s.x, p.cy - s.y) <= R + 3) sc += 4;
  }
  return sc;
}

function addTask(type, x, y, need, job, meta) {
  if (world.tasks.some(k => !k.done && k.type === type && Math.hypot(k.x - x, k.y - y) < 2.2)) return null;
  const tk = {
    id: world.nextId++,
    type, x, y,
    progress: 0,
    need: need || 10,
    job: job || null,
    maxWorkers: type === "BRIDGE" ? 3 : 2,
    workers: [],
    done: false,
    meta: meta || {},
    createdAt: world.time,
  };
  world.tasks.push(tk);
  return tk;
}

function assignHomesContinuous() {
  const occ = new Map();
  let hasHomeless = false;
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (a.dead) continue;
    if (a.homeId) occ.set(a.homeId, (occ.get(a.homeId) || 0) + 1);
    else hasHomeless = true;
  }
  if (!hasHomeless) return;
  const houses = world.buildings.filter(b => b.type === "house" || b.type === "granary");
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (a.dead || a.homeId) continue;
    let best = null, bd = Infinity;
    for (let j = 0; j < houses.length; j++) {
      const h = houses[j];
      const cap = h.granary ? 2 : (2 + (h.floors || 1));
      if ((occ.get(h.id) || 0) >= cap) continue;
      const d = Math.hypot(h.x - a.x, h.y - a.y);
      if (d < bd) { bd = d; best = h; }
    }
    if (best) {
      a.homeId = best.id;
      a.settlementId = best.settlementId;
      occ.set(best.id, (occ.get(best.id) || 0) + 1);
    }
  }
}

function completeWorldTask(tk, worker) {
  if (tk.done) return;
  tk.done = true;
  const st = (worker && worker.mySettlement()) || nearestSettlement(tk.x, tk.y) || world.settlements[0];
  const sk = st ? ensureStock(st) : null;

  if (tk.type === "BUILD_BLDG") {
    const bType = tk.meta.bType || "house";
    const b = addBuilding(bType, tk.x, tk.y, {
      settlementId: st ? st.id : 1,
      angle: tk.meta.seaAngle || 0,
      stone: st && st.level >= 2,
      floors: (bType === "house" && st && st.level >= 3) ? 2 : 1,
    });
    if (st) connectBuildingToRoad(b, st);
    if (bType === "house") assignHomesContinuous();
    const def = BUILDING_DEFS[bType];
    if (bType !== "house") {
      logMsg(`「${st ? st.name : "聚落"}」落成自由建筑「${def ? def.name : bType}」！`, "city");
      if (bType === "market") recordEpic("first_market", "🏮", "首开四海市集", `「${st.name}」开市迎客，百货云集`, b.x, b.y);
      else if (bType === "museum") {
        recordEpic("first_museum", "🏛", "首筑文明藏品阁", `「${st.name}」筑起鎏金重檐藏品阁`, b.x, b.y);
        for (let i = 0; i < world.relics.length; i++) world.relics[i].housed = true;
      } else if (bType === "observatory") {
        recordEpic("first_obs", "🔭", "仰观星象奇观", `「${st.name}」建成浑天星象台`, b.x, b.y);
      } else if (bType === "hotspring") {
        recordEpic("first_spring", "♨️", "开辟山麓暖汤", `「${st.name}」引山泉成氤氲暖汤`, b.x, b.y);
      }
    }
    emit("build", { x: b.x, y: b.y, bType });
  } else if (tk.type === "POLY_FARM") {
    const fm = createPolygonFarm(tk.x, tk.y, tk.meta.crop || "grain", st ? st.id : 1);
    if (fm && st) {
      connectFarmToRoad(fm, st);
      logThrottled(`农夫顺应地势等高线，在 (${Math.round(fm.cx)},${Math.round(fm.cy)}) 开辟出一片不规则有机${fm.crop === "coffee" ? "咖啡园" : "田畴"}。`, 22, "city");
    }
    emit("farm", { x: tk.x, y: tk.y });
  } else if (tk.type === "POLY_PASTURE") {
    const ps = createPolygonPasture(tk.x, tk.y, st ? st.id : 1);
    if (ps) {
      if (st) connectSiteToRoadNetwork(ps.gatePos.x, ps.gatePos.y, st, 15.0);
      // 仅招引同岛连通域内无主野生牛羊/羊驼入栏，绝不跨海瞬移已驯灵宠
      let added = 0;
      for (let i = 0; i < creatures.length && added < 3; i++) {
        const c = creatures[i];
        if (!c.dead && !c.pastureId && !c.tamed && !c.riddenBy &&
            (c.type === "cow" || c.type === "goat" || c.type === "alpaca") &&
            arePointsLandConnected(c.x, c.y, ps.cx, ps.cy)) {
          c.pastureId = ps.id;
          c.x = ps.cx + (added - 1) * 0.55;
          c.y = ps.cy;
          added++;
        }
      }
      while (added < 2) {
        const c0 = spawnCreature(ps.cx + (added - 0.5) * 0.55, ps.cy, added === 0 ? "cow" : "goat");
        c0.pastureId = ps.id;
        added++;
      }
      logMsg(`「${st ? st.name : "聚落"}」顺坡围起多边形木栏牧场，牛羊可经牧门自由散养。`, "city");
      emit("farm", { x: ps.cx, y: ps.cy });
    }
  } else if (tk.type === "DIG_POND") {
    const rx = 1.55 + hash2(tk.id, 11) * 0.45;
    const ry = 1.25 + hash2(tk.id, 13) * 0.40;
    world.ponds.push({
      id: world.nextId++,
      x: tk.x, y: tk.y,
      rx, ry,
      rot: hash2(tk.id, 17) * Math.PI,
    });
    const pad = Math.max(rx, ry) + 0.6;
    markTerrainDirtyRect(tk.x - pad, tk.y - pad, tk.x + pad, tk.y + pad);
    for (let i = 0; i < world.farms.length; i++) {
      const f = world.farms[i];
      if (!f.irrigated) f.irrigated = hasFreshWaterNear(f.cx, f.cy, 8.5);
    }
    logThrottled("营造匠引泉凿池，一汪碧绿有机水塘润泽四方田畴。", 35, "city");
    emit("pond-done", { x: tk.x, y: tk.y });
  } else if (tk.type === "CHOP" || tk.type === "MINE" || tk.type === "FORAGE" || tk.type === "FISH") {
    const pr = tk.meta.prop;
    if (pr && !pr.depleted) {
      if (tk.type === "CHOP") {
        pr.depleted = true;
        world.propHash.remove(pr);
        if (worker) worker._setCarry("wood", pr.kind === "bamboo" ? 4 : 6);
      } else if (tk.type === "MINE") {
        if (pr.kind === "rock") { pr.depleted = true; world.propHash.remove(pr); }
        if (worker) worker._setCarry("stone", pr.kind === "cave" ? 9 : 6);
      } else if (tk.type === "FORAGE") {
        pr.stock = Math.max(0, (pr.stock || 1) - 1);
        if (worker) worker._setCarry("food", 4);
      } else if (tk.type === "FISH") {
        if (worker) worker._setCarry("food", 5);
      }
    } else if (worker) {
      worker._setCarry(tk.type === "CHOP" ? "wood" : tk.type === "MINE" ? "stone" : "food", 4);
    }
  } else if (tk.type === "CRAFT_DRINK") {
    if (sk) {
      const kind = tk.meta.drink || "beer";
      if (kind === "beer" && sk.food >= 2) { sk.food -= 2; sk.beer = (sk.beer || 0) + 2; }
      else if (kind === "juice" && sk.food >= 1) { sk.food -= 1; sk.juice = (sk.juice || 0) + 2; }
      else if (kind === "coffee" && (sk.beans || 0) >= 1) { sk.beans -= 1; sk.coffee = (sk.coffee || 0) + 2; }
      else sk.water = (sk.water || 0) + 4;
    }
  } else if (tk.type === "BRIDGE") {
    const br = tk.meta.bridge;
    if (br) {
      br.progress = br.need;
      br.done = true;
      connectSiteToRoadNetwork(br.x1, br.y1, st, 24);
      logMsg(`跨海飞虹！连接「${br.fromName}」与「${br.toName}」的自由角度跨海木石拱桥合龙贯通！`, "city");
      recordEpic("first_bridge", "🌉", "跨海飞虹合龙", `首座任意角度跨海拱桥连通「${br.fromName}」与「${br.toName}」`, (br.x1 + br.x2) * 0.5, (br.y1 + br.y2) * 0.5);
      // 若对岸尚未设聚落，立即登岸开拓分城并将桥头接入新邦主街
      if (tk.meta.islB && !tk.meta.islB.settled) {
        const newSt = foundSettlementOnIsland(tk.meta.islB, worker ? worker.name : "先驱工匠");
        if (newSt) connectSiteToRoadNetwork(br.x2, br.y2, newSt, 22);
      }
      emit("bridge-done", { x: (br.x1 + br.x2) * 0.5, y: (br.y1 + br.y2) * 0.5 });
    }
  } else if (tk.type === "EARTHWORK") {
    const isShoal = tk.meta.mode === "shoal";
    const ex = tk.meta.tx !== undefined ? tk.meta.tx : tk.x;
    const ey = tk.meta.ty !== undefined ? tk.meta.ty : tk.y;
    addEarthwork(ex, ey, 2.7, isShoal ? 0.11 : -0.09);
    if (!isShoal && worker) worker._setCarry("sand", 3);
    logThrottled(isShoal
      ? "工匠向近岸渊薮抛石筑滩，连续海床平滑隆起化作新月浅滩。"
      : "工匠疏浚港湾外海航槽，深水良港令出港船队航速倍增。", 40, "city");
  } else if (tk.type === "SURVEY") {
    const ruin = tk.meta.ruin;
    if (ruin) {
      ruin.surveyed = (ruin.surveyed || 0) + 1;
      const unhousedCat = RELIC_CATALOG.find(rc => !world.relics.some(r => r.catId === rc.id));
      if (unhousedCat) {
        const hasMus = world.buildings.some(b => b.type === "museum");
        const rel = {
          id: world.nextId++,
          catId: unhousedCat.id,
          icon: unhousedCat.icon,
          name: unhousedCat.name,
          blessing: unhousedCat.blessing,
          bonusKey: unhousedCat.bonusKey,
          city: st ? st.name : "主城",
          housed: hasMus,
          foundAt: world.time,
        };
        world.relics.push(rel);
        logMsg(`考古奇遇！${worker ? worker.name : "探险家"}在古迹秘境出土传世至宝「${rel.icon}${rel.name}」！`, "explore");
        recordEpic("relic_" + rel.catId, rel.icon, `出土${rel.name}`, rel.blessing, ruin.x, ruin.y);
        emit("relic", { x: ruin.x, y: ruin.y });
      } else if (worker) {
        worker.skill = Math.min(1, worker.skill + 0.18);
        worker.mood = 100;
        logMsg(`${worker.name} 在古迹石壁破译上古百工图谱，技艺顿悟精进！`, "explore");
      }
    }
  }
}

function foundSettlementOnIsland(isl, founderName) {
  if (isl.settled) return null;
  isl.settled = true;
  isl.named = true;
  isl.discovered = true;
  if (!isl.name) isl.name = uniqueCityName();
  revealLens(isl.x, isl.y, isl.r + 9);
  carveContinuousRiver(isl);
  populateIslandEcology(isl);

  // 在新岛平坦芳草地选定自由聚落中心
  let cx = isl.x, cy = isl.y;
  const spot = findOrganicSite(isl.x, isl.y, 0.5, isl.r * 0.55, 1.1, (px, py) => terrainKindAt(px, py) === "meadow");
  if (spot) { cx = spot.x; cy = spot.y; }

  const st = {
    id: world.nextId++,
    name: isl.name,
    x: cx, y: cy,
    level: 0,
    islandId: isl.id,
    stock: { food: 28, wood: 14, stone: 8, sand: 4, water: 10, juice: 0, beer: 0, coffee: 0, beans: 0 },
    builtAt: world.time,
  };
  world.settlements.push(st);
  addBuilding("granary", cx, cy, { settlementId: st.id, granary: true });

  // 新岛伴生 2 名原住民或先驱定居者
  for (let i = 0; i < 2; i++) {
    const a = spawnAgent(cx + (i === 0 ? -1.1 : 1.1), cy + 0.8, { settlementId: st.id, native: true });
    void a;
  }
  logMsg(`${founderName || "远航先驱"}登岸开辟新邦，将其命名为「${st.name}」！`, "explore");
  recordEpic("settle_" + st.id, "🏝", `开辟新邦「${st.name}」`, `${founderName || "远航先驱"}跨海拓土建立新聚落`, cx, cy);
  emit("expand", { x: cx, y: cy });
  return st;
}

function launchExplorerShip(dock, sailor) {
  const ang = dock.angle || 0;
  sailor.dismount();
  sailor.state = "voyage";
  const sx = dock.x + Math.cos(ang) * 2.1;
  const sy = dock.y + Math.sin(ang) * 2.1;
  const sh = {
    id: world.nextId++,
    kind: "ship",
    x: sx, y: sy,
    ang,
    state: "sailing",
    sailor,
    homeX: sx, homeY: sy,
    prov: 42,
    dist: 0,
    revealCd: 0,
  };
  world.ships.push(sh);
  logMsg(`航海家 ${sailor.name} 自码头扬帆入海，驶向无垠星渊！`, "explore");
  emit("ship-launch", { x: sx, y: sy });
}

function tickShipsAndFleet(dt) {
  const relicFast = hasHousedRelic("shipSpeed") ? 1.10 : 1.0;
  for (let i = world.ships.length - 1; i >= 0; i--) {
    const sh = world.ships[i];
    // 灯塔与北冥鲲鹏顺风护航加成
    let navMul = relicFast;
    for (let j = 0; j < world.buildings.length; j++) {
      const b = world.buildings[j];
      if (b.type === "lighthouse" && Math.hypot(b.x - sh.x, b.y - sh.y) <= 32) { navMul *= 1.18; break; }
    }
    for (let j = 0; j < creatures.length; j++) {
      const c = creatures[j];
      if (!c.dead && c.type === "kunpeng" && Math.hypot(c.x - sh.x, c.y - sh.y) <= 24) { navMul *= 1.22; break; }
    }
    if (world.storm && Math.hypot(world.storm.x - sh.x, world.storm.y - sh.y) <= world.storm.r) navMul *= 0.62;

    if (sh.trade) {
      const dx = sh.toX - sh.x, dy = sh.toY - sh.y;
      const d = Math.hypot(dx, dy);
      const wantAng = Math.atan2(dy, dx);
      const step = SIM.SHIP_SPEED * 0.92 * navMul * dt;
      sh.dist = (sh.dist || 0) + step;
      if (d <= step + 2.2 || sh.dist > 320) {
        const dstS = world.settlements.find(s => s.id === sh.toSettleId);
        if (dstS) {
          const sk = ensureStock(dstS);
          sk[sh.cargoItem] = (sk[sh.cargoItem] || 0) + sh.cargoAmt;
          world.tradeCount++;
          logThrottled(`红白海贸商船抵达「${dstS.name}」港湾，卸下 ${sh.cargoAmt} 份物资。`, 35, "explore");
          emit("trade-arrive", { x: sh.x, y: sh.y });
        }
        sh.dead = true;
        world.ships.splice(i, 1);
      } else {
        // 严格沿水域绕行半岛礁岸，绝不旱地行舟横穿内陆
        let moved = false;
        for (const off of [0, 0.45, -0.45, 0.92, -0.92, 1.45, -1.45, 2.1, -2.1]) {
          const ta = wantAng + off;
          const tx = sh.x + Math.cos(ta) * step;
          const ty = sh.y + Math.sin(ta) * step;
          if (rawElevationAt(tx, ty) < ELEV.WATER_MAX - 0.002) {
            sh.x = tx; sh.y = ty; sh.ang = ta; moved = true;
            break;
          }
        }
        if (!moved) {
          // 若已贴抵目的岛近岸浅滩则直接卸货入仓
          const dstS = world.settlements.find(s => s.id === sh.toSettleId);
          if (dstS && Math.hypot(dstS.x - sh.x, dstS.y - sh.y) <= 24) {
            const sk = ensureStock(dstS);
            sk[sh.cargoItem] = (sk[sh.cargoItem] || 0) + sh.cargoAmt;
            world.tradeCount++;
            emit("trade-arrive", { x: sh.x, y: sh.y });
          }
          sh.dead = true;
          world.ships.splice(i, 1);
          continue;
        }
        sh.revealCd = (sh.revealCd || 0) - dt;
        if (sh.revealCd <= 0) { sh.revealCd = 1.8; revealLens(sh.x, sh.y, 12); }
      }
      continue;
    }

    // 远航探索帆船
    sh.ang += (hash2((sh.id * 17 + (world.time * 2 | 0)), 733) - 0.5) * 0.55 * dt;
    if (sh.state === "return") {
      sh.ang = Math.atan2(sh.homeY - sh.y, sh.homeX - sh.x);
    }
    const step = SIM.SHIP_SPEED * navMul * dt;
    const nx = sh.x + Math.cos(sh.ang) * step;
    const ny = sh.y + Math.sin(sh.ang) * step;
    sh.prov -= 0.14 * dt;

    sh.revealCd = (sh.revealCd || 0) - dt;
    if (sh.revealCd <= 0) {
      sh.revealCd = 1.2;
      revealLens(sh.x, sh.y, 16 + (hasHousedRelic("reveal") ? 3 : 0));
    }

    const e = rawElevationAt(nx, ny);
    if (e >= ELEV.WATER_MAX) {
      // 触岸登陆：若为未定居新岛则当场命名立邦！
      const hitIsl = islandOfPoint(nx, ny) || world.islands.find(isl => Math.hypot(isl.x - nx, isl.y - ny) <= isl.r * 1.38 + 8);
      if (hitIsl && !hitIsl.settled && sh.dist > 12) {
        const st = foundSettlementOnIsland(hitIsl, sh.sailor ? sh.sailor.name : "航海家");
        if (sh.sailor && !sh.sailor.dead) {
          const landPt = snapToWalkable(nx, ny, sh.x, sh.y) || { x: st ? st.x : hitIsl.x, y: st ? st.y : hitIsl.y };
          sh.sailor.x = landPt.x; sh.sailor.y = landPt.y;
          sh.sailor.state = "idle";
          if (st) sh.sailor.settlementId = st.id;
        }
        sh.dead = true;
        world.ships.splice(i, 1);
        continue;
      }
      if (sh.state === "return" || sh.dist > 26 || sh.prov <= 0) {
        if (sh.sailor && !sh.sailor.dead) {
          const fb = nearestSettlement(nx, ny) || world.settlements[0];
          const landPt = snapToWalkable(nx, ny, sh.x, sh.y) || { x: fb.x, y: fb.y };
          sh.sailor.x = landPt.x; sh.sailor.y = landPt.y;
          sh.sailor.state = "idle";
        }
        sh.dead = true;
        world.ships.splice(i, 1);
        continue;
      }
      sh.ang += Math.PI * 0.65;
    } else {
      sh.x = nx;
      sh.y = ny;
      sh.dist += step;
      if (sh.sailor) { sh.sailor.x = nx; sh.sailor.y = ny; }
    }
    if (sh.state === "sailing" && (sh.prov < 14 || sh.dist > SIM.SHIP_MAX_DIST)) {
      sh.state = "return";
    }
  }
}

function tickFarmsPasturesAndProps(dt) {
  const curSeason = seasonOf(world.time);
  const seasonMul = curSeason === "spring" ? 1.14 : curSeason === "autumn" ? 1.18 : curSeason === "winter" ? 0.86 : 1.05;
  const festMul = (world.festival && world.festival.kind === "spring") ? 1.15 : 1.0;
  const relicMul = hasHousedRelic("farm") ? 1.12 : 1.0;

  for (let i = 0; i < world.farms.length; i++) {
    const f = world.farms[i];
    if (f.flash > 0) f.flash = Math.max(0, f.flash - dt);
    const dragonNear = creatures.some(c => !c.dead && c.type === "azure_dragon" && Math.hypot(c.x - f.cx, c.y - f.cy) <= 14);
    if (!f.irrigated && !world.rain && !dragonNear) {
      if (((world.time | 0) & 7) === 0) f.irrigated = hasFreshWaterNear(f.cx, f.cy, 8.5);
      if (!f.irrigated) continue;
    }
    const wmNear = world.buildings.some(b => b.type === "windmill" && Math.hypot(b.x - f.cx, b.y - f.cy) <= 9.5);
    const matTime = f.crop === "coffee" ? SIM.COFFEE_MATURITY : SIM.FARM_MATURITY;
    const rate = seasonMul * festMul * relicMul * (wmNear ? 1.22 : 1.0) * (dragonNear ? 1.25 : 1.0);
    f.maturity += (dt / matTime) * rate;
    if (f.maturity >= 1.0) {
      f.maturity -= 1.0;
      f.flash = 0.65;
      const st = world.settlements.find(s => s.id === f.settlementId) || nearestSettlement(f.cx, f.cy) || world.settlements[0];
      if (st) {
        const sk = ensureStock(st);
        if (f.crop === "coffee") sk.beans = (sk.beans || 0) + SIM.COFFEE_YIELD;
        else sk.food = (sk.food || 0) + SIM.FARM_YIELD + (wmNear ? 1 : 0);
      }
    }
  }

  for (let i = 0; i < world.pastures.length; i++) {
    const p = world.pastures[i];
    p.prodT = (p.prodT || 0) + dt;
    if (p.prodT >= 55) {
      p.prodT = 0;
      const herd = creatures.filter(c => !c.dead && c.pastureId === p.id).length;
      if (herd > 0) {
        const st = world.settlements.find(s => s.id === p.settlementId) || world.settlements[0];
        if (st) ensureStock(st).food += Math.min(6, herd * 2);
      }
    }
  }

  // 浆果果树再生与采石场/筛沙场自动产出
  for (let i = 0; i < world.props.length; i++) {
    const pr = world.props[i];
    if (pr.depleted || pr.stock >= pr.maxStock) continue;
    pr.regenT += dt;
    if (pr.regenT >= 45) { pr.regenT = 0; pr.stock++; }
  }
}

function tickSkyAndFestivals(dt) {
  const t = world.time;
  const tod = world.timeOfDay;
  const isNight = tod > SIM.NIGHT_START || tod < SIM.NIGHT_END;
  const curSeason = seasonOf(t);

  // 流星
  if (world.meteor && t - world.meteor.t0 > world.meteor.dur) world.meteor = null;
  if (!world.meteor && isNight && hash2((t * 0.5) | 0, 7101) < 0.012 * dt * 2) {
    world.meteor = { t0: t, dur: 3.4 };
    logThrottled("一颗璀璨流星划破无垠夜空，仰望星河的居民心生喜悦。", 90, "eco");
    emit("sky-wonder", { kind: "meteor" });
  }

  // 甘霖春雨 -> 雨霁双彩虹
  if (world.rain) {
    if (t - world.rain.t0 > world.rain.dur) {
      world.rain = null;
      if (!isNight) {
        world.rainbow = { t0: t, dur: 24 };
        logThrottled("雨霁初晴！一道主虹与副霓相映的双彩虹横跨翡翠海湾。", 90, "eco");
        emit("sky-wonder", { kind: "rainbow" });
      }
    }
  } else if (curSeason !== "winter" && hash2((t * 0.25) | 0, 7207) < 0.004 * dt * 4) {
    world.rain = { t0: t, dur: 36 };
    logThrottled("天降甘霖细雨，润泽岛屿万顷有机田畴。", 100, "eco");
    emit("rain-start");
  }
  if (world.rainbow && t - world.rainbow.t0 > world.rainbow.dur) world.rainbow = null;

  // 冬夜极光
  if (world.aurora && t - world.aurora.t0 > world.aurora.dur) world.aurora = null;
  if (!world.aurora && curSeason === "winter" && isNight && hash2((t * 0.25) | 0, 7309) < 0.01 * dt * 4) {
    world.aurora = { t0: t, dur: 32 };
    logThrottled("凛冬晴夜，翡翠与紫罗兰交织的极光帷幕在群岛天际静静流淌。", 110, "eco");
    recordEpic("first_aurora", "🌌", "初见冬夜极光", "极光天幕首次照亮凛冬群岛", 0, 0);
    emit("sky-wonder", { kind: "aurora" });
  }

  // 海市蜃楼
  if (world.mirage && t - world.mirage.t0 > world.mirage.dur) world.mirage = null;
  if (!world.mirage && !world.rain && !isNight && curSeason !== "winter" && hash2((t * 0.25) | 0, 7411) < 0.006 * dt * 4) {
    world.mirage = { t0: t, dur: 28 };
    logThrottled("晴空海面热浪折光，远洋水天之际浮现缥缈的蓬莱海市蜃楼！", 120, "eco");
    recordEpic("first_mirage", "🏯", "海天蜃楼初现", "远洋水天交界首现蓬莱仙阙虚像", 0, 0);
    emit("sky-wonder", { kind: "mirage" });
  }

  // 四时节俗盛景（正月春花朝 / 五月夏河灯 / 九月秋庙会 / 腊月冬围炉）
  if (world.festival && t - world.festival.t0 > world.festival.dur) world.festival = null;
  const monthIdx = Math.floor(t / SIM.DAY_LEN) % SIM.YEAR_DAYS;
  const dayFrac = (t % SIM.DAY_LEN) / SIM.DAY_LEN;
  let livePop = 0;
  for (let i = 0; i < agents.length; i++) if (!agents[i].dead) livePop++;
  if (!world.festival && world.era >= 1 && livePop >= 10 && totalFood() >= 35 && dayFrac > 0.72 && dayFrac < 0.78) {
    const mainS = world.settlements[0];
    if (mainS && (monthIdx === 0 || monthIdx === 4 || monthIdx === 8 || monthIdx === 11)) {
      const fMap = {
        0: { kind: "spring", name: "春耕花朝祭" },
        4: { kind: "summer", name: "夏至流光河灯节" },
        8: { kind: "autumn", name: "金秋丰年庙会" },
        11:{ kind: "winter", name: "冬至围炉岁宴" },
      };
      const fm = fMap[monthIdx];
      world.festival = { t0: t, dur: 24, kind: fm.kind, name: fm.name, city: mainS.name, x: mainS.x, y: mainS.y };
      logThrottled(`岁时良辰！「${mainS.name}」隆重举行「${fm.name}」，万家欢腾！`, 75, "life");
      emit("feast", { x: mainS.x, y: mainS.y });
    }
  }
}

function _findSettlementHarborWater(st, towardX, towardY) {
  // 优先取该聚落所属码头外海泊位，次选沿目标方向最近的浅海水域锚点（杜绝商船旱地行舟）
  const dock = world.buildings.find(b => b.type === "dock" && (b.settlementId === st.id || Math.hypot(b.x - st.x, b.y - st.y) <= 22));
  if (dock) {
    const wx = dock.x + Math.cos(dock.angle || 0) * 2.3;
    const wy = dock.y + Math.sin(dock.angle || 0) * 2.3;
    if (rawElevationAt(wx, wy) < ELEV.WATER_MAX - 0.004) return { x: wx, y: wy };
  }
  const baseAng = Math.atan2(towardY - st.y, towardX - st.x);
  for (let r = 4; r <= 28; r += 1.5) {
    for (const off of [0, 0.35, -0.35, 0.75, -0.75, 1.25, -1.25, Math.PI]) {
      const px = st.x + Math.cos(baseAng + off) * r;
      const py = st.y + Math.sin(baseAng + off) * r;
      if (rawElevationAt(px, py) < ELEV.WATER_MAX - 0.01) return { x: px, y: py };
    }
  }
  return null;
}

function plannerTick() {
  const liveAgents = agents.filter(a => !a.dead && a.state !== "voyage");
  const pop = agents.filter(a => !a.dead).length;
  if (!pop || !world.settlements.length) return;

  // 清理已完成旧任务与超时无人可达的悬空任务（防止未通桥外岛任务卡死队列）
  for (let i = world.tasks.length - 1; i >= 0; i--) {
    const k = world.tasks[i];
    if (k.done) {
      if (world.tasks.length > 40) world.tasks.splice(i, 1);
      continue;
    }
    if (k.workers && k.workers.length) {
      k.workers = k.workers.filter(w => w && !w.dead && w.task === k);
    }
    if ((!k.workers || k.workers.length === 0) && (k.progress || 0) <= 0.01 && (world.time - (k.createdAt || 0)) > 90) {
      if (k.type === "BRIDGE" && k.meta && k.meta.bridge && !k.meta.bridge.done) {
        const bi = world.bridges.indexOf(k.meta.bridge);
        if (bi >= 0) world.bridges.splice(bi, 1);
      }
      world.tasks.splice(i, 1);
    }
  }
  const hasWorkerFor = (px, py) => liveAgents.some(a => arePointsLandConnected(a.x, a.y, px, py));
  const activeSettles = world.settlements.filter(s => hasWorkerFor(s.x, s.y));
  const pendingOf = tp => world.tasks.filter(k => !k.done && k.type === tp).length;
  const pendingBldg = bt => world.tasks.filter(k => !k.done && k.type === "BUILD_BLDG" && k.meta.bType === bt).length;

  assignHomesContinuous();
  const mainS = activeSettles[0] || world.settlements[0];

  // 1. 自由居舍扩张（黄金螺线蓝噪声落位，彻底无网格）
  const houses = world.buildings.filter(b => b.type === "house" || b.type === "granary");
  let cap = 0;
  for (let i = 0; i < houses.length; i++) cap += houses[i].granary ? 2 : (2 + (houses[i].floors || 1));
  if (cap <= pop + 2 && pendingBldg("house") < 2) {
    const targetS = activeSettles[activeSettles.length - 1] || mainS;
    const site = findOrganicSite(targetS.x, targetS.y, 2.2, 13.5, BUILDING_DEFS.house.r,
      (px, py) => terrainKindAt(px, py) === "meadow");
    if (site) {
      addTask("BUILD_BLDG", site.x, site.y, BUILDING_DEFS.house.need, "builder", { bType: "house" });
    }
  }

  // 2. 不规则有机多边形农田与引水碧池
  const grainFarms = world.farms.filter(f => f.crop !== "coffee").length;
  if (grainFarms * 4.5 < pop + 4 && pendingOf("POLY_FARM") < 1) {
    const poolS = activeSettles.length ? activeSettles : world.settlements;
    const targetS = poolS[randInt(0, poolS.length - 1)] || mainS;
    const fSite = findPolygonMeadowSite(targetS.x, targetS.y, 3.2, 15.5, 1.45);
    if (fSite) {
      if (!hasFreshWaterNear(fSite.x, fSite.y, 8.5) && pendingOf("DIG_POND") < 1) {
        const pSite = findOrganicSite(fSite.x, fSite.y, 2.6, 6.2, 2.25, (px, py) => terrainKindAt(px, py) === "meadow");
        if (pSite) addTask("DIG_POND", pSite.x, pSite.y, 10, "builder");
      }
      addTask("POLY_FARM", fSite.x, fSite.y, 10, "farmer", { crop: "grain" });
    }
  }
  if (world.era >= 2 && world.farms.filter(f => f.crop === "coffee").length < Math.max(1, Math.floor(pop / 18)) && pendingOf("POLY_FARM") < 1) {
    const cSite = findPolygonMeadowSite(mainS.x, mainS.y, 3.5, 15.5, 1.4);
    if (cSite) addTask("POLY_FARM", cSite.x, cSite.y, 11, "farmer", { crop: "coffee" });
  }

  // 3. 多边形木围栏牧场
  if (world.pastures.length < Math.max(1, Math.floor(pop / 16)) && pendingOf("POLY_PASTURE") < 1) {
    const pSite = findPolygonMeadowSite(mainS.x, mainS.y, 4.2, 16.0, 1.75);
    if (pSite) addTask("POLY_PASTURE", pSite.x, pSite.y, 13, "hunter");
  }

  // 4. 木材、石矿、野果与近岸渔获补给
  const sk0 = ensureStock(mainS);
  if (sk0.wood < 24 && pendingOf("CHOP") < 3) {
    const tr = world.propHash.nearest(mainS.x, mainS.y, 28, p => !p.depleted && (p.kind === "tree" || p.kind === "bamboo"));
    if (tr) addTask("CHOP", tr.x, tr.y, 4.5, "woodcutter", { prop: tr });
  }
  if (sk0.stone < 18 && pendingOf("MINE") < 2) {
    const rk = world.propHash.nearest(mainS.x, mainS.y, 32, p => !p.depleted && (p.kind === "rock" || p.kind === "cave"));
    if (rk) addTask("MINE", rk.x, rk.y, 6.5, "miner", { prop: rk });
  }
  if (sk0.food < pop * 2.4 && pendingOf("FORAGE") < 2) {
    const br = world.propHash.nearest(mainS.x, mainS.y, 28, p => !p.depleted && (p.kind === "berry" || p.kind === "fruit" || p.kind === "mushroom") && p.stock > 0);
    if (br) addTask("FORAGE", br.x, br.y, 3.8, "farmer", { prop: br });
    const fs = world.propHash.nearest(mainS.x, mainS.y, 28, p => !p.depleted && p.kind === "fish_spot");
    if (fs && pendingOf("FISH") < 2) addTask("FISH", fs.x, fs.y, 4.5, "fisher", { prop: fs });
  }

  // 5. 自由地标、码头、奇观、工坊与游乐园按时代生长
  const hasBldg = tp => world.buildings.some(b => b.type === tp) || pendingBldg(tp) > 0;
  if (world.era >= 1) {
    if (!hasBldg("well")) {
      const s = findOrganicSite(mainS.x, mainS.y, 2.0, 8.5, 0.85, (px, py) => terrainKindAt(px, py) === "meadow");
      if (s) addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS.well.need, "builder", { bType: "well" });
    }
    if (!hasBldg("dock")) {
      const ds = findShorelineSite(mainS.x, mainS.y, 19, 1.1);
      if (ds) addTask("BUILD_BLDG", ds.x, ds.y, BUILDING_DEFS.dock.need, "builder", { bType: "dock", seaAngle: ds.seaAngle });
    }
    if (!hasBldg("bonfire") && pop >= 12) {
      const s = findOrganicSite(mainS.x, mainS.y, 2.0, 7.5, 0.9, (px, py) => terrainKindAt(px, py) === "meadow");
      if (s) addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS.bonfire.need, "builder", { bType: "bonfire" });
    }
    if (!hasBldg("pavilion") && pop >= 10) {
      const s = findOrganicSite(mainS.x, mainS.y, 2.8, 10.5, 0.9, (px, py) => terrainKindAt(px, py) === "meadow");
      if (s) addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS.pavilion.need, "builder", { bType: "pavilion" });
    }
  }
  if (world.era >= 2) {
    const era2List = ["windmill", "academy", "brewery", "press", "market", "theater", "museum", "monument"];
    for (let i = 0; i < era2List.length; i++) {
      const bt = era2List[i];
      if (!hasBldg(bt)) {
        const s = findOrganicSite(mainS.x, mainS.y, 2.6, 13.5, BUILDING_DEFS[bt].r, (px, py) => terrainKindAt(px, py) === "meadow");
        if (s) { addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS[bt].need, "builder", { bType: bt }); break; }
      }
    }
    if (!hasBldg("lighthouse")) {
      const ls = findShorelineSite(mainS.x, mainS.y, 20, 1.0);
      if (ls) addTask("BUILD_BLDG", ls.x, ls.y, BUILDING_DEFS.lighthouse.need, "builder", { bType: "lighthouse", seaAngle: ls.seaAngle });
    }
    if (!hasBldg("hotspring")) {
      const hs = findOrganicSite(mainS.x, mainS.y, 4.0, 17.5, 1.0, (px, py) => {
        const e = rawElevationAt(px, py);
        return e >= 0.58 && e <= ELEV.FOOTHILL_MAX;
      }, 96);
      if (hs) addTask("BUILD_BLDG", hs.x, hs.y, BUILDING_DEFS.hotspring.need, "builder", { bType: "hotspring" });
    }
  }
  if (world.era >= 3) {
    for (const bt of ["roastery", "observatory", "park_gate", "ferris", "carousel", "coaster"]) {
      if (!hasBldg(bt)) {
        const anchor = world.buildings.find(b => b.type === "park_gate") || mainS;
        const rMax = bt === "ferris" || bt === "carousel" || bt === "coaster" ? 5.5 : 14.5;
        const s = findOrganicSite(anchor.x, anchor.y, 1.9, rMax, BUILDING_DEFS[bt].r, (px, py) => terrainKindAt(px, py) === "meadow");
        if (s) { addTask("BUILD_BLDG", s.x, s.y, BUILDING_DEFS[bt].need, "builder", { bType: bt }); break; }
      }
    }
  }

  // 饮品酿造与烘焙任务
  if (pendingOf("CRAFT_DRINK") < 1) {
    if (world.buildings.some(b => b.type === "brewery") && sk0.food > 30 && (sk0.beer || 0) < 4) {
      const b = world.buildings.find(x => x.type === "brewery");
      addTask("CRAFT_DRINK", b.x, b.y, 6, "farmer", { drink: "beer" });
    } else if (world.buildings.some(b => b.type === "roastery") && (sk0.beans || 0) >= 1 && (sk0.coffee || 0) < 4) {
      const b = world.buildings.find(x => x.type === "roastery");
      addTask("CRAFT_DRINK", b.x, b.y, 6, "farmer", { drink: "coffee" });
    } else if (world.buildings.some(b => b.type === "press") && sk0.food > 24 && (sk0.juice || 0) < 4) {
      const b = world.buildings.find(x => x.type === "press");
      addTask("CRAFT_DRINK", b.x, b.y, 5, "farmer", { drink: "juice" });
    }
  }

  // 6. 任意角度跨海木石拱桥立项与高斯土方造海
  if (world.era >= 1 && world.bridges.length < 6 && pendingOf("BRIDGE") < 1) {
    const cand = findBestCrossSeaBridgeCandidate();
    if (cand) {
      revealLens((cand.x1 + cand.x2) * 0.5, (cand.y1 + cand.y2) * 0.5, cand.span * 0.7 + 7);
      const br = {
        id: world.nextId++,
        islAId: cand.islA.id,
        islBId: cand.islB.id,
        x1: cand.x1, y1: cand.y1,
        x2: cand.x2, y2: cand.y2,
        width: 1.35,
        length: cand.span,
        progress: 0,
        need: Math.max(14, Math.round(cand.span * 1.4)),
        done: false,
        fromName: cand.islA.name || "本岛",
        toName: cand.islB.name || "彼岸新岛",
      };
      world.bridges.push(br);
      addTask("BRIDGE", cand.x1, cand.y1, br.need, "builder", { bridge: br, islB: cand.islB });
      logMsg(`规划署勘定海峡水文，动工架设通往「${br.toName}」的自由角度跨海拱桥！`, "city");
    }
  }
  if (world.era >= 2 && world.earthworks.length < 8 && pendingOf("EARTHWORK") < 1 && rand() < 0.18) {
    const dk = world.buildings.find(b => b.type === "dock" && hasWorkerFor(b.x, b.y));
    if (dk) {
      const ex = dk.x + Math.cos(dk.angle) * 3.6, ey = dk.y + Math.sin(dk.angle) * 3.6;
      if (terrainKindAt(ex, ey) === "water" && rawElevationAt(ex, ey) > 0.25) {
        addTask("EARTHWORK", dk.x, dk.y, 11, "builder", { mode: "dredge", tx: ex, ty: ey });
      }
    }
  }

  // 7. 远岛上古遗迹考古发掘（仅针对已有居民或跨海拱桥可达的遗迹立项，防止未登陆孤岛任务永久卡队）
  if (pendingOf("SURVEY") < 1) {
    const ru = world.buildings.find(b => b.type === "ruin" && (b.surveyed || 0) < 2 && isRevealed(b.x, b.y) && hasWorkerFor(b.x, b.y));
    if (ru) addTask("SURVEY", ru.x, ru.y, 12, "explorer", { ruin: ru });
  }

  // 8. 城际海上商船调配（严格自港口水域起航驶向彼岸港湾水域）
  if (world.settlements.length >= 2 && world.buildings.some(b => b.type === "dock") &&
      world.ships.filter(s => s.trade).length < 2 && rand() < 0.35) {
    const sA = world.settlements[0];
    const sB = world.settlements[1 + randInt(0, world.settlements.length - 2)];
    if (sB && sB.id !== sA.id && ensureStock(sA).food > 36) {
      const wA = _findSettlementHarborWater(sA, sB.x, sB.y);
      const wB = _findSettlementHarborWater(sB, sA.x, sA.y);
      if (wA && wB) {
        const batch = world.buildings.some(b => b.type === "market") ? 15 : 12;
        ensureStock(sA).food -= batch;
        world.ships.push({
          id: world.nextId++, kind: "merchant", trade: true, state: "trading",
          x: wA.x, y: wA.y, toX: wB.x, toY: wB.y, toSettleId: sB.id,
          ang: Math.atan2(wB.y - wA.y, wB.x - wA.x), cargoItem: "food", cargoAmt: batch, dist: 0, revealCd: 0,
        });
      }
    }
  }

  // 9. 新生代繁衍与世代宗族传承（生态承载上限 76 人 + 自然繁衍节律）
  if (pop < 76 && totalFood() > 26 + pop * 1.1 && cap > pop &&
      (world.time - (world._lastBirthT === undefined ? -99 : world._lastBirthT)) >= 14 && rand() < 0.22) {
    world._lastBirthT = world.time;
    const allLive = agents.filter(a => !a.dead);
    const adults = allLive.filter(a => a.age >= 20 && a.age <= 60);
    if (adults.length >= 2) {
      const m = adults[randInt(0, adults.length - 1)];
      const opp = adults.filter(a => a !== m && a.sex !== m.sex);
      const pool = opp.length ? opp : adults.filter(a => a !== m);
      const f = pool[randInt(0, pool.length - 1)] || m;
      const hm = m.myHome() || mainS;
      const gen = Math.max(m.gen || 1, f.gen || 1) + 1;
      if (gen > world.maxGen) {
        world.maxGen = gen;
        if (gen >= 3) recordEpic("gen_" + gen, "👨‍👩‍👧", `氏族绵延第 ${gen} 代`, `${m.surname}氏家族迎来第 ${gen} 代新生命`, hm.x, hm.y);
      }
      const pt = snapToWalkable(hm.x + (rand() - 0.5) * 1.2, hm.y + 0.6, hm.x, hm.y) || { x: mainS.x, y: mainS.y };
      const child = spawnAgent(pt.x, pt.y, {
        surname: rand() < 0.5 ? m.surname : f.surname,
        age: 0.2,
        gen,
        motherId: m.sex === "f" ? m.id : f.id,
        fatherId: m.sex === "m" ? m.id : f.id,
        settlementId: m.settlementId,
      });
      ensureStock(mainS).food = Math.max(0, ensureStock(mainS).food - 4);
      assignHomesContinuous();
      logMsg(`新生命降临！${m.name} 与 ${f.name} 喜迎第 ${gen} 代孩童 ${child.name}（总人口 ${pop + 1}）。`, "life");
      emit("birth", { x: pt.x, y: pt.y });
    }
  }

  // 10. 聚落繁荣度升级、时代跃迁与山海神兽感召降临
  let maxLv = 0;
  for (let i = 0; i < world.settlements.length; i++) {
    const s = world.settlements[i];
    const sc = settlementScoreOf(s);
    const lv = sc >= SIM.SETTLEMENT_SCORE[2] ? 3 : sc >= SIM.SETTLEMENT_SCORE[1] ? 2 : sc >= SIM.SETTLEMENT_SCORE[0] ? 1 : 0;
    if (lv > s.level) {
      s.level = lv;
      const title = ["定居点", "村庄", "城镇", "城市"][lv];
      logMsg(`「${s.name}」自由街巷繁华兴盛（繁荣 ${sc}），晋升为${title}！`, "city");
      if (lv >= 2) {
        for (const b of world.buildings) {
          if (b.type === "house" && b.settlementId === s.id) {
            b.stone = true;
            if (lv >= 3 && (b.floors || 1) < 3 && hash2(b.id, 77) < 0.6) b.floors = (b.floors || 1) + 1;
          }
        }
      }
      emit("settlement-up", { x: s.x, y: s.y, level: lv });
    }
    if (s.level > maxLv) maxLv = s.level;
  }

  let targetEra = maxLv;
  if (maxLv >= 3 && pop >= 66 && world.relics.filter(r => r.housed).length >= 2) targetEra = 4;
  if (targetEra > world.era) {
    world.era = targetEra;
    const eName = ERAS[world.era].name;
    logMsg(`文明迈入新纪元——${eName}！`, "city");
    recordEpic("era_" + world.era, "👑", `迈入${eName}`, `群岛文明演进至${eName}（人口 ${pop}）`, mainS.x, mainS.y);
    emit("era-up", { x: mainS.x, y: mainS.y, era: world.era });
  }

  // 感召五大山海神兽与仙禽奇珍依次降临
  if (world.era >= 1 && !creatures.some(c => !c.dead && c.type === "qilin")) {
    const qp = snapToWalkable(mainS.x + 3.8, mainS.y - 2.4, mainS.x, mainS.y) || { x: mainS.x, y: mainS.y };
    spawnCreature(qp.x, qp.y, "qilin");
    logMsg("瑞气东来！仁兽「麒麟」踏芳草降临群岛，护佑四方居民安康！", "eco");
    emit("mythic", { x: qp.x, y: qp.y, type: "qilin" });
  }
  if (world.era >= 2 && !creatures.some(c => !c.dead && c.type === "azure_dragon")) {
    spawnCreature(mainS.x - 4.5, mainS.y - 3.5, "azure_dragon");
    const fp = snapToWalkable(mainS.x + 2.8, mainS.y + 3.2, mainS.x, mainS.y) || { x: mainS.x, y: mainS.y };
    spawnCreature(fp.x, fp.y, "nine_tailed_fox");
    const kw = _findSettlementHarborWater(mainS, mainS.x + 24, mainS.y - 16) || { x: mainS.x + 22, y: mainS.y - 14 };
    spawnCreature(kw.x, kw.y, "kunpeng");
    logMsg("山海灵境共鸣！「东海青龙」「青丘九尾灵狐」与「北冥鲲鹏」现身沧海云天！", "eco");
    recordEpic("mythic_descent", "🐉", "山海神兽降瑞", "青龙行云、鲲鹏护航、灵狐启智", mainS.x, mainS.y);
    emit("mythic", { x: mainS.x, y: mainS.y, type: "azure_dragon" });
  }
  if (world.era >= 3 && !creatures.some(c => !c.dead && c.type === "xuanwu")) {
    const xw = _findSettlementHarborWater(mainS, mainS.x - 20, mainS.y + 18) || { x: mainS.x - 20, y: mainS.y + 18 };
    spawnCreature(xw.x, xw.y, "xuanwu");
    spawnCreature(mainS.x + 1.5, mainS.y - 4.2, "phoenix");
    const up = snapToWalkable(mainS.x - 3.2, mainS.y + 2.6, mainS.x, mainS.y) || { x: mainS.x, y: mainS.y };
    spawnCreature(up.x, up.y, "unicorn");
    logMsg("四海升平！「北海玄武」镇海丰渔，更有「三翎火凤」与「瑶光独角兽」翩然来仪！", "eco");
    emit("mythic", { x: xw.x, y: xw.y, type: "xuanwu" });
  }
}

function simInit(seed) {
  const s = (seed === undefined ? Math.floor(Math.random() * 1e9) : seed) | 0 || 42;
  world.seed = s;
  rngSeed(s);
  world.noise = makeNoise(s);
  world.moistNoise = makeNoise(s ^ 0x5a3c91);
  world.time = 0;
  world.timeOfDay = 0.32;
  world.era = 0;
  world.terrainVersion = 1;
  world.terrainEpoch = (world.terrainEpoch || 0) + 1;
  world.dirtyRects = [];
  world.nextId = 1;

  world.islands = [];
  world.earthworks = [];
  world.rivers = [];
  world.ponds = [];
  world.lenses = [];
  world.foundCells.clear();
  world.settlements = [];
  world.buildings = [];
  world.props = [];
  world.farms = [];
  world.pastures = [];
  world.roadNodes = [];
  world.roadEdges = [];
  world.bridges = [];
  world.tasks = [];
  world.ships = [];
  world.relics = [];
  world.epics = [];
  world.propHash.clear();
  world.bldgHash.clear();
  world.lensBuckets.clear();
  if (world.riverBuckets) world.riverBuckets.clear();
  world.storm = null; world.meteor = null; world.rain = null;
  world.rainbow = null; world.aurora = null; world.mirage = null; world.festival = null;
  world.history = [];
  world.logs = [];
  world.logSeq = 0;
  world.maxGen = 1;
  world.tradeCount = 0;
  world.earthworkCount = 0;
  world._lastBirthT = -99;
  world._prevSeason = "spring";
  world.usedNames.clear();
  _logThrottle.clear();
  resetRoadIndex();
  agents.length = 0;
  creatures.length = 0;
  _plannerAcc = 0; _histAcc = 0; _breedAcc = 0;

  // 1. 生成主岛（r ≈ 16.5m 连续有机海岸）与 4 座环绕群岛（其中 1 座近邻海峡岛可架设任意角度跨海拱桥）
  const mainIsl = createIslandRecord(0, 0, 16.5, 1, true);
  const ringCount = 4;
  const baseA = rand() * Math.PI * 2;
  for (let i = 0; i < ringCount; i++) {
    const ang = baseA + (i / ringCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const ir = 10.0 + rand() * 4.5;
    const dist = i === 0 ? (mainIsl.r + ir + 5.8) : (mainIsl.r + ir + 13 + rand() * 10);
    createIslandRecord(Math.cos(ang) * dist, Math.sin(ang) * dist, ir, i * 37 + 9, false);
  }

  // 2. 刻蚀连续 Catmull-Rom 蛇曲河流、点亮初始星盘透镜、散布蓝噪声林海生态
  carveContinuousRiver(mainIsl);
  revealLens(0, 0, 27.5);
  populateIslandEcology(mainIsl);

  // 3. 在主岛芳草缓坡设立开邦主聚落（彻底无网格黄金螺线排布）
  let sx = 0, sy = 0.8;
  for (let tr = 0; tr < 40; tr++) {
    const a = tr * GOLDEN_ANGLE, r = tr * 0.25;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (terrainKindAt(px, py) === "meadow") { sx = px; sy = py; break; }
  }
  const st0 = {
    id: world.nextId++,
    name: mainIsl.name,
    x: sx, y: sy,
    level: 0,
    islandId: mainIsl.id,
    stock: { food: 48, wood: 24, stone: 14, sand: 8, water: 16, juice: 2, beer: 2, coffee: 0, beans: 0 },
    builtAt: 0,
  };
  world.settlements.push(st0);
  const g0 = addBuilding("granary", sx, sy, { settlementId: st0.id, granary: true });
  connectBuildingToRoad(g0, st0);

  // 初始 4 座自由散落茅舍与 2 片不规则多边形田畴 + 树状就近门前小径
  for (let i = 0; i < 4; i++) {
    const hs = findOrganicSite(sx, sy, 2.5, 7.5, BUILDING_DEFS.house.r, (px, py) => terrainKindAt(px, py) === "meadow");
    if (hs) {
      const b = addBuilding("house", hs.x, hs.y, { settlementId: st0.id });
      connectBuildingToRoad(b, st0);
    }
  }
  for (let i = 0; i < 2; i++) {
    const fs = findPolygonMeadowSite(sx, sy, 3.6, 12.8, 1.45);
    if (fs) {
      const fm = createPolygonFarm(fs.x, fs.y, "grain", st0.id);
      if (fm) connectFarmToRoad(fm, st0);
    }
  }

  // 初始 12 位先民与 2 只伙伴柴犬、2 匹野马
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const px = sx + Math.cos(ang) * (1.5 + (i % 3) * 0.6);
    const py = sy + Math.sin(ang) * (1.5 + (i % 3) * 0.6);
    const pt = snapToWalkable(px, py, sx, sy) || { x: sx, y: sy };
    spawnAgent(pt.x, pt.y, { settlementId: st0.id });
  }
  assignHomesContinuous();
  spawnCreature(sx + 1.4, sy + 1.1, "dog");
  spawnCreature(sx - 1.6, sy + 0.9, "dog");
  const hSpot = findOrganicSite(sx, sy, 3.0, 9.0, 0.6, (px, py) => terrainKindAt(px, py) === "meadow");
  if (hSpot) spawnCreature(hSpot.x, hSpot.y, "horse");

  logMsg(`先民登临无格碧岛，创立「${st0.name}」，顺应山水等高线自由筑舍垦田！`, "city");
  recordEpic("founding", "🏛", `开邦立基「${st0.name}」`, "先民在纯连续无格群岛建立首座家园", sx, sy);
  world.history.push({ t: 0, pop: agents.length, food: totalFood(), mood: 88, settles: 1 });
}

function simUpdate(dt) {
  if (dt <= 0) return;
  world.time += dt;
  const prevTod = world.timeOfDay;
  world.timeOfDay = (world.timeOfDay + dt / SIM.DAY_LEN) % 1;
  if (dt < SIM.DAY_LEN * 0.4) {
    if (prevTod < SIM.NIGHT_END && world.timeOfDay >= SIM.NIGHT_END) emit("dawn");
    else if (prevTod <= SIM.NIGHT_START && world.timeOfDay > SIM.NIGHT_START) emit("dusk");
  }
  const curSn = seasonOf(world.time);
  if (world._prevSeason && world._prevSeason !== curSn) {
    world._prevSeason = curSn;
    emit("season-change");
  } else if (!world._prevSeason) {
    world._prevSeason = curSn;
  }

  tickSkyAndFestivals(dt);
  tickFarmsPasturesAndProps(dt);
  tickShipsAndFleet(dt);
  roadDecayTick(dt);

  for (let i = 0; i < agents.length; i++) {
    if (!agents[i].dead) agents[i].update(dt);
  }
  for (let i = 0; i < creatures.length; i++) {
    if (!creatures[i].dead) creatures[i].update(dt);
  }

  _plannerAcc += dt;
  if (_plannerAcc >= SIM.PLANNER_INTERVAL) {
    _plannerAcc = 0;
    plannerTick();
  }

  _breedAcc += dt;
  if (_breedAcc >= 45) {
    _breedAcc = 0;
    if (creatures.filter(c => !c.dead).length < 130 && world.islands.length > 0) {
      const isl = world.islands[randInt(0, world.islands.length - 1)];
      if (isl.discovered) {
        const a = rand() * Math.PI * 2, d = rand() * isl.r * 0.6;
        const px = isl.x + Math.cos(a) * d, py = isl.y + Math.sin(a) * d;
        if (terrainKindAt(px, py) === "meadow") spawnCreature(px, py, ["deer", "rabbit", "goat", "fox"][randInt(0, 3)]);
      }
    }
  }

  _histAcc += dt;
  if (_histAcc >= 22) {
    _histAcc = 0;
    const live = agents.filter(a => !a.dead);
    const avgMood = live.length ? live.reduce((s, a) => s + a.mood, 0) / live.length : 80;
    world.history.push({
      t: world.time,
      pop: live.length,
      food: totalFood(),
      mood: Math.round(avgMood),
      settles: world.settlements.length,
    });
    if (world.history.length > 180) world.history.shift();
  }
}


"use strict";
// ============ 无格连续世界快照序列化与 PNG tEXt 元数据存档系统（v1.0.0 方案 C） ============
// 支持将完整连续地形状态（高斯造海核、样条河流、有机透镜、多边形农田牧场、渴望路径弯路网、跨海拱桥、小人与生灵）
// 嵌入游戏实景截图 PNG 的 tEXt 块（关键字 XJSJ_V1_SAVE），一张截图即是完整世界存档。

const SAVE_MAGIC = "XJSJ_V1_SAVE";
const SAVE_SCHEMA = 1;

const _CRC32_TAB = (() => {
  const tab = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    tab[n] = c >>> 0;
  }
  return tab;
})();

function _crc32(bytes, start, end) {
  let c = 0xFFFFFFFF;
  for (let i = start; i < end; i++) c = _CRC32_TAB[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function saveSerialize() {
  const payload = {
    magic: SAVE_MAGIC,
    schema: SAVE_SCHEMA,
    build: BUILD_ID,
    savedAt: Date.now(),
    seed: world.seed,
    rng: rngSnapshot(),
    time: world.time,
    timeOfDay: world.timeOfDay,
    era: world.era,
    nextId: world.nextId,
    maxGen: world.maxGen,
    tradeCount: world.tradeCount,
    earthworkCount: world.earthworkCount,
    lastBirthT: world._lastBirthT,
    logSeq: world.logSeq,
    foundCells: Array.from(world.foundCells),
    usedNames: Array.from(world.usedNames),
    islands: world.islands,
    earthworks: world.earthworks,
    rivers: world.rivers,
    ponds: world.ponds,
    lenses: world.lenses,
    settlements: world.settlements,
    buildings: world.buildings,
    props: world.props.map(p => ({
      id: p.id, kind: p.kind, x: p.x, y: p.y, r: p.r, scale: p.scale,
      variant: p.variant, stock: p.stock, maxStock: p.maxStock,
      regenT: p.regenT, hp: p.hp, depleted: !!p.depleted,
    })),
    farms: world.farms,
    pastures: world.pastures,
    roadNodes: world.roadNodes.map(n => ({ id: n.id, x: n.x, y: n.y, hub: !!n.hub, pinned: !!n.pinned })),
    roadEdges: world.roadEdges.map(e => ({ id: e.id, a: e.a, b: e.b, traffic: e.traffic, lamp: !!e.lamp, ford: e.ford || null })),
    bridges: world.bridges,
    tasks: world.tasks.filter(t => !t.done).map(t => {
      const m = t.meta || {};
      return {
        id: t.id, type: t.type, x: t.x, y: t.y,
        progress: t.progress, need: t.need, job: t.job, maxWorkers: t.maxWorkers,
        done: !!t.done, createdAt: t.createdAt,
        workerIds: (t.workers || []).map(w => w.id),
        meta: {
          bType: m.bType, seaAngle: m.seaAngle, crop: m.crop, drink: m.drink,
          mode: m.mode, tx: m.tx, ty: m.ty,
          propId: m.prop ? m.prop.id : null,
          bridgeId: m.bridge ? m.bridge.id : null,
          ruinId: m.ruin ? m.ruin.id : null,
          islBId: m.islB ? m.islB.id : null,
        },
      };
    }),
    ships: world.ships.map(sh => ({
      id: sh.id, kind: sh.kind, trade: !!sh.trade, x: sh.x, y: sh.y, ang: sh.ang,
      state: sh.state, homeX: sh.homeX, homeY: sh.homeY, prov: sh.prov, dist: sh.dist,
      revealCd: sh.revealCd, toX: sh.toX, toY: sh.toY, toSettleId: sh.toSettleId,
      cargoItem: sh.cargoItem, cargoAmt: sh.cargoAmt,
      sailorId: sh.sailor ? sh.sailor.id : null,
    })),
    relics: world.relics,
    epics: world.epics,
    history: world.history,
    logs: world.logs,
    sky: {
      storm: world.storm, meteor: world.meteor, rain: world.rain,
      rainbow: world.rainbow, aurora: world.aurora, mirage: world.mirage, festival: world.festival,
    },
    agents: agents.map(a => ({
      id: a.id, sex: a.sex, surname: a.surname, name: a.name,
      x: a.x, y: a.y, face: a.face, faceHoldT: a.faceHoldT, phase: a.phase,
      age: a.age, gen: a.gen, fatherId: a.fatherId, motherId: a.motherId,
      mentor: a.mentor, friendId: a.friendId, native: a.native,
      adventure: a.adventure, diligence: a.diligence, skill: a.skill,
      job: a.job, hobby: a.hobby,
      hunger: a.hunger, thirst: a.thirst, energy: a.energy, mood: a.mood, speed: a.speed,
      state: a.state === "walk" && !a.waypoints ? "idle" : a.state,
      waypoints: a.waypoints, wpIdx: a.wpIdx, actionT: a.actionT, thinkCd: a.thinkCd,
      homeId: a.homeId, settlementId: a.settlementId,
      carry: a.carry, pack: a.pack,
      drunkT: a.drunkT, coffeeT: a.coffeeT, cheerT: a.cheerT,
      depressed: a.depressed, sick: a.sick, dead: a.dead, deathReason: a.deathReason,
      mountId: a.mount ? a.mount.id : null,
      taskId: a.task ? a.task.id : null,
      lastRoadNodeId: a._lastRoadNode ? a._lastRoadNode.id : null,
      footX: a._footX, footY: a._footY,
    })),
    creatures: creatures.map(c => ({
      id: c.id, type: c.type, x: c.x, y: c.y, vx: c.vx, vy: c.vy,
      face: c.face, faceHoldT: c.faceHoldT, phase: c.phase, age: c.age,
      tamed: c.tamed, tameness: c.tameness, ownerId: c.ownerId,
      riddenById: c.riddenBy ? c.riddenBy.id : null,
      pastureId: c.pastureId, target: c.target, moveCd: c.moveCd,
      dead: c.dead, deathReason: c.deathReason,
    })),
  };
  return JSON.stringify(payload);
}

function saveDeserialize(jsonStr) {
  const d = typeof jsonStr === "string" ? JSON.parse(jsonStr) : jsonStr;
  if (!d || d.magic !== SAVE_MAGIC) {
    throw new Error("存档格式不匹配（非小世界 v1 连续世界存档）");
  }

  world.seed = d.seed | 0;
  world.noise = makeNoise(world.seed);
  world.moistNoise = makeNoise(world.seed ^ 0x5a3c91);
  rngRestore(d.rng | 0);
  world.time = d.time || 0;
  world.timeOfDay = d.timeOfDay || 0.32;
  world.era = d.era || 0;
  world.nextId = d.nextId || 1000;
  world.maxGen = d.maxGen || 1;
  world.tradeCount = d.tradeCount || 0;
  world.earthworkCount = d.earthworkCount || 0;
  world._lastBirthT = d.lastBirthT !== undefined ? Math.min(world.time, d.lastBirthT) : -99;
  world._prevSeason = seasonOf(world.time);
  if (typeof _logThrottle !== "undefined") _logThrottle.clear();
  world.logSeq = d.logSeq || 0;
  world.terrainVersion = (world.terrainVersion || 1) + 1;
  world.terrainEpoch = (world.terrainEpoch || 0) + 1;
  world.dirtyRects = [];

  world.foundCells = new Set(d.foundCells || []);
  world.usedNames = new Set(d.usedNames || []);
  world.islands = d.islands || [];
  world.earthworks = d.earthworks || [];
  world.rivers = d.rivers || [];
  if (typeof rebuildRiverBuckets === 'function') rebuildRiverBuckets();
  world.ponds = d.ponds || [];
  world.lenses = d.lenses || [];
  world.lensBuckets.clear();
  for (let i = 0; i < world.lenses.length; i++) _indexLens(world.lenses[i]);

  world.settlements = d.settlements || [];
  world.buildings = d.buildings || [];
  world.bldgHash.clear();
  for (let i = 0; i < world.buildings.length; i++) world.bldgHash.insert(world.buildings[i]);

  world.props = d.props || [];
  world.propHash.clear();
  for (let i = 0; i < world.props.length; i++) {
    if (!world.props[i].depleted) world.propHash.insert(world.props[i]);
  }

  world.farms = d.farms || [];
  world.pastures = d.pastures || [];
  world.bridges = d.bridges || [];
  world.relics = d.relics || [];
  world.epics = d.epics || [];
  world.history = d.history || [];
  world.logs = d.logs || [];

  const sky = d.sky || {};
  world.storm = sky.storm || null;
  world.meteor = sky.meteor || null;
  world.rain = sky.rain || null;
  world.rainbow = sky.rainbow || null;
  world.aurora = sky.aurora || null;
  world.mirage = sky.mirage || null;
  world.festival = sky.festival || null;

  // 重建渴望路径图与双向邻接引用
  const nodeById = new Map();
  world.roadNodes = (d.roadNodes || []).map(n => {
    const nd = { id: n.id, x: n.x, y: n.y, hub: !!n.hub, pinned: !!n.pinned, neighbors: [] };
    nodeById.set(nd.id, nd);
    return nd;
  });
  world.roadEdges = [];
  for (const e of (d.roadEdges || [])) {
    const nA = nodeById.get(e.a), nB = nodeById.get(e.b);
    if (!nA || !nB) continue;
    nA.neighbors.push(nB);
    nB.neighbors.push(nA);
    world.roadEdges.push({ id: e.id, a: e.a, b: e.b, nA, nB, traffic: e.traffic, lamp: !!e.lamp, ford: e.ford || null });
  }
  resetRoadIndex();

  // 重建生灵与小人实例及交叉引用
  creatures.length = 0;
  const creatureById = new Map();
  for (const cd of (d.creatures || [])) {
    const c = Object.create(Creature.prototype);
    Object.assign(c, cd);
    c.riddenBy = null;
    creatures.push(c);
    creatureById.set(c.id, c);
  }

  agents.length = 0;
  const agentById = new Map();
  for (const ad of (d.agents || [])) {
    const a = Object.create(Agent.prototype);
    Object.assign(a, ad);
    a.onArrive = null;
    a.mount = ad.mountId ? (creatureById.get(ad.mountId) || null) : null;
    if (a.mount) a.mount.riddenBy = a;
    a._lastRoadNode = ad.lastRoadNodeId ? (nodeById.get(ad.lastRoadNodeId) || null) : null;
    a._footX = ad.footX;
    a._footY = ad.footY;
    a._revealCd = 0.5;
    a.task = null;
    agents.push(a);
    agentById.set(a.id, a);
  }

  // 重建任务与工匠引用
  const propById = new Map(world.props.map(p => [p.id, p]));
  const bridgeById = new Map(world.bridges.map(b => [b.id, b]));
  const bldgById = new Map(world.buildings.map(b => [b.id, b]));
  const islById = new Map(world.islands.map(isl => [isl.id, isl]));

  world.tasks = (d.tasks || []).map(td => {
    const m = td.meta || {};
    const tk = {
      id: td.id, type: td.type, x: td.x, y: td.y,
      progress: td.progress, need: td.need, job: td.job, maxWorkers: td.maxWorkers || 2,
      done: !!td.done, createdAt: td.createdAt || 0,
      workers: [],
      meta: {
        bType: m.bType, seaAngle: m.seaAngle, crop: m.crop, drink: m.drink,
        mode: m.mode, tx: m.tx, ty: m.ty,
        prop: m.propId ? propById.get(m.propId) : null,
        bridge: m.bridgeId ? bridgeById.get(m.bridgeId) : null,
        ruin: m.ruinId ? bldgById.get(m.ruinId) : null,
        islB: m.islBId ? islById.get(m.islBId) : null,
      },
    };
    for (const wid of (td.workerIds || [])) {
      const ag = agentById.get(wid);
      if (ag && !ag.dead) {
        tk.workers.push(ag);
        ag.task = tk;
      }
    }
    return tk;
  });

  // 重建船队引用并校验远航状态一致性（杜绝无船悬空 voyage 孤立状态与 nextId 回退冲突）
  const activeSailors = new Set();
  world.ships = (d.ships || []).map(sd => {
    const sh = Object.assign({}, sd);
    sh.sailor = sd.sailorId ? (agentById.get(sd.sailorId) || null) : null;
    if (sh.sailor) activeSailors.add(sh.sailor);
    return sh;
  });
  let maxId = world.nextId;
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (a.id >= maxId) maxId = a.id + 1;
    if (a.state === "voyage" && !activeSailors.has(a)) a.state = "idle";
  }
  for (let i = 0; i < creatures.length; i++) if (creatures[i].id >= maxId) maxId = creatures[i].id + 1;
  for (let i = 0; i < world.buildings.length; i++) if (world.buildings[i].id >= maxId) maxId = world.buildings[i].id + 1;
  world.nextId = maxId;

  return true;
}

// ---- PNG tEXt 元数据嵌入与解析（Latin-1 编码 UTF-8 字节流） ----
function _strToUtf8Bytes(str) {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str);
  const b = Buffer.from(str, "utf8");
  return new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
}

function _utf8BytesToStr(bytes) {
  if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(bytes);
  return Buffer.from(bytes).toString("utf8");
}

function embedSaveIntoPngBytes(pngBytes, jsonStr) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (pngBytes[i] !== sig[i]) throw new Error("无效的 PNG 图像字节流");
  }
  const keyBytes = _strToUtf8Bytes(SAVE_MAGIC);
  // Base64 包装 JSON 保证纯 ASCII 兼容标准 PNG tEXt Latin-1 规范
  const b64Str = typeof btoa === "function"
    ? btoa(unescape(encodeURIComponent(jsonStr)))
    : Buffer.from(jsonStr, "utf8").toString("base64");
  const valBytes = _strToUtf8Bytes(b64Str);
  const dataLen = keyBytes.length + 1 + valBytes.length;

  const chunk = new Uint8Array(12 + dataLen);
  chunk[0] = (dataLen >>> 24) & 0xFF;
  chunk[1] = (dataLen >>> 16) & 0xFF;
  chunk[2] = (dataLen >>> 8) & 0xFF;
  chunk[3] = dataLen & 0xFF;
  // "tEXt"
  chunk[4] = 116; chunk[5] = 69; chunk[6] = 88; chunk[7] = 116;
  chunk.set(keyBytes, 8);
  chunk[8 + keyBytes.length] = 0;
  chunk.set(valBytes, 9 + keyBytes.length);

  const crc = _crc32(chunk, 4, 8 + dataLen);
  const cOff = 8 + dataLen;
  chunk[cOff] = (crc >>> 24) & 0xFF;
  chunk[cOff + 1] = (crc >>> 16) & 0xFF;
  chunk[cOff + 2] = (crc >>> 8) & 0xFF;
  chunk[cOff + 3] = crc & 0xFF;

  // 清理已有同名存档 tEXt 块并插入在 IEND 块之前（支持对已有存档 PNG 二次覆写不留旧块）
  const kept = [pngBytes.subarray(0, 8)];
  let totalKept = 8;
  let pos = 8;
  while (pos + 8 <= pngBytes.length) {
    const len = ((pngBytes[pos] << 24) | (pngBytes[pos + 1] << 16) | (pngBytes[pos + 2] << 8) | pngBytes[pos + 3]) >>> 0;
    const tp = String.fromCharCode(pngBytes[pos + 4], pngBytes[pos + 5], pngBytes[pos + 6], pngBytes[pos + 7]);
    const nextPos = Math.min(pngBytes.length, pos + 12 + len);
    if (tp === "IEND") {
      kept.push(chunk);
      totalKept += chunk.length;
      const tail = pngBytes.subarray(pos);
      kept.push(tail);
      totalKept += tail.length;
      break;
    }
    let isOldSave = false;
    if (tp === "tEXt") {
      const start = pos + 8;
      let nul = start;
      while (nul < start + len && pngBytes[nul] !== 0) nul++;
      if (_utf8BytesToStr(pngBytes.subarray(start, nul)) === SAVE_MAGIC) isOldSave = true;
    }
    if (!isOldSave) {
      const seg = pngBytes.subarray(pos, nextPos);
      kept.push(seg);
      totalKept += seg.length;
    }
    pos = nextPos;
  }

  const out = new Uint8Array(totalKept);
  let off = 0;
  for (let i = 0; i < kept.length; i++) {
    out.set(kept[i], off);
    off += kept[i].length;
  }
  return out;
}

function extractSaveFromPngBytes(pngBytes) {
  let pos = 8;
  while (pos + 8 <= pngBytes.length) {
    const len = ((pngBytes[pos] << 24) | (pngBytes[pos + 1] << 16) | (pngBytes[pos + 2] << 8) | pngBytes[pos + 3]) >>> 0;
    const tp = String.fromCharCode(pngBytes[pos + 4], pngBytes[pos + 5], pngBytes[pos + 6], pngBytes[pos + 7]);
    if (tp === "tEXt") {
      const start = pos + 8;
      let nul = start;
      while (nul < start + len && pngBytes[nul] !== 0) nul++;
      const key = _utf8BytesToStr(pngBytes.subarray(start, nul));
      if (key === SAVE_MAGIC) {
        const b64 = _utf8BytesToStr(pngBytes.subarray(nul + 1, start + len));
        const jsonStr = typeof atob === "function"
          ? decodeURIComponent(escape(atob(b64)))
          : Buffer.from(b64, "base64").toString("utf8");
        return jsonStr;
      }
    }
    if (tp === "IEND") break;
    pos += 12 + len;
  }
  throw new Error("该 PNG 图片中未找到小世界 v1 存档元数据块");
}
