"use strict";
// ============ 小世界 v1.2.0 · 无格生境（纯连续空间无网格配置与核心类型表） ============
// 注意：v1.x 彻底废除 tile 方形网格——T 枚举仅作为 sprites.js 程序化像素精灵图集的造型标识符复用。

const BUILD_ID = "v1.2.0";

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
  BOAT_SPEED: 3.1,
  BOAT_MAX_DIST: 30,
  BOAT_CATCH: 11,
  RESCUE_SPEED_MUL: 1.32,
  RESCUE_PROV_GIFT: 28,
  TYPHOON_RADIUS: 13.5,
  TYPHOON_SPEED: 1.35,
  TOOL_WORK_BONUS: 0.22,
  JOB_REBALANCE_EVERY: 38,
  QUARRY_INTERVAL: 46,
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

const TOOL_NAMES = {
  axe: "玄铁伐木斧",
  pick: "山岳开山镐",
  hoe: "神农青铜锄",
  hammer: "鲁班营造锤",
  rod: "沧浪紫竹竿",
  compass: "远航星罗盘",
};

const JOB_TOOL_MAP = {
  woodcutter: "axe",
  miner: "pick",
  farmer: "hoe",
  builder: "hammer",
  fisher: "rod",
  hunter: "axe",
  explorer: "compass",
};
