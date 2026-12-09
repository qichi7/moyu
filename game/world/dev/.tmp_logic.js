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
// ============ 全局配置 ============
const BUILD_ID = "v0.19.2";

// tile 类型
const T = {
  VOID: 0, DEEP: 1, WATER: 2, SAND: 3, GRASS: 4, TREE: 5,
  MOUNTAIN: 6, FARM: 7, HOUSE: 8, PATH: 9, SITE: 10, BRIDGE: 11,
  BERRY: 12, FRUIT: 13, PASTURE: 14, CAVE: 15, CLIFF: 16, FENCE: 17,
  QUARRY: 18, SANDPIT: 19, DOCK: 20,
  WELL: 21, BREWERY: 22, PRESS: 23, ROASTERY: 24,
  BAMBOO: 25, MUSHROOM: 26, MOONBLOOM: 27,   // v0.5.0 新植物：竹林（快木材）/蘑菇（林地小粮）/月光花（夜光环）
  PAVILION: 28, THEATER: 29, ARENA: 30,      // v0.5.0 娱乐链：凉亭（era1）/戏台（era2）/斗兽场（era2）
  PARK_GATE: 31, FERRIS: 32, CAROUSEL: 33, COASTER: 34, PIER: 35,   // 游乐园：门楼/摩天轮/旋转木马/过山车/水上浮台
  GATE: 36,                                // 牧场门（v0.5.3：围栏留门，牲畜可外出自由活动）
  BONFIRE: 37, LIGHTHOUSE: 38, WINDMILL: 39, OBSERVATORY: 40,       // v0.9.0 地标与奇观：篝火广场/海岸灯塔/风车磨坊/星象台
  ACADEMY: 41, MONUMENT: 42,                                        // v0.10.0 文化与传承：学堂/纪功碑
  HOTSPRING: 43,                                                    // v0.14.0 疗愈地标：山麓温泉
  RUIN: 44, MUSEUM: 45,                                             // v0.16.0 古迹寻踪：上古遗迹秘境/文明藏品阁
  MARKET: 46,                                                       // v0.17.0 四时风华：四海奇珍市集
};

const TILE_META = {
  [T.VOID]:     { name: "虚空", color: "#070b14", walk: false, h: 0 },
  [T.DEEP]:     { name: "深海", color: "#0f3760", walk: false, bridgeable: true, hp: 8 },
  [T.WATER]:    { name: "浅海", color: "#1e6aa8", walk: false, fillable: true, bridgeable: true, fillTo: T.SAND, hp: 8 },
  [T.SAND]:     { name: "沙滩", color: "#dec992", walk: true, h: 0 },
  [T.GRASS]:    { name: "草地", color: "#58994e", walk: true, h: 0 },
  [T.TREE]:     { name: "森林", color: "#2c6634", walk: false, diggable: true, digTo: T.GRASS, hp: 4 },
  [T.MOUNTAIN]: { name: "山",   color: "#768090", walk: false, diggable: true, digTo: T.GRASS, hp: 16 },
  [T.FARM]:     { name: "农田", color: "#9eb84c", walk: true, h: 0 },
  [T.HOUSE]:    { name: "房屋", color: "#b85c38", walk: false, h: 0 },
  [T.PATH]:     { name: "道路", color: "#c2b194", walk: true, h: 0 },
  [T.SITE]:     { name: "工地", color: "#d2c295", walk: true, h: 0 },
  [T.BRIDGE]:   { name: "木桥", color: "#b5834d", walk: true, h: 0 },
  [T.BERRY]:    { name: "浆果丛", color: "#3d7438", walk: true, h: 0 },
  [T.FRUIT]:    { name: "果树", color: "#48833c", walk: true, h: 0 },
  [T.PASTURE]:  { name: "牧场", color: "#a49660", walk: true, h: 0 },
  [T.CAVE]:     { name: "洞穴", color: "#303340", walk: false, h: 0 },
  [T.CLIFF]:    { name: "悬崖", color: "#5f6876", walk: false, h: 0 },
  [T.FENCE]:    { name: "围栏", color: "#825f32", walk: false, h: 0 },
  [T.QUARRY]:   { name: "采石场", color: "#91897d", walk: true, h: 0 },
  [T.SANDPIT]:  { name: "沙场", color: "#e0cf98", walk: true, h: 0 },
  [T.DOCK]:     { name: "码头", color: "#947146", walk: true, h: 0 },
  [T.WELL]:     { name: "水井",   color: "#8f9ca8", walk: false, h: 0 },
  [T.BREWERY]:  { name: "酒坊",   color: "#7a4a3a", walk: false, h: 0 },
  [T.PRESS]:    { name: "压榨坊", color: "#6a7a4a", walk: false, h: 0 },
  [T.ROASTERY]: { name: "烘焙坊", color: "#5a4a3a", walk: false, h: 0 },
  [T.BAMBOO]:   { name: "竹林",   color: "#3f7a3f", walk: false, diggable: true, digTo: T.GRASS, hp: 3 },
  [T.MUSHROOM]: { name: "蘑菇",   color: "#c9a37a", walk: true, h: 0 },
  [T.MOONBLOOM]:{ name: "月光花", color: "#aebfe4", walk: true, h: 0 },
  [T.PAVILION]: { name: "凉亭",   color: "#b0554a", walk: false, h: 0 },
  [T.THEATER]:  { name: "戏台",   color: "#a06048", walk: false, h: 0 },
  [T.ARENA]:    { name: "斗兽场", color: "#b0a088", walk: false, h: 0 },
  [T.PARK_GATE]:{ name: "游乐园门楼", color: "#d0885a", walk: false, h: 0 },
  [T.FERRIS]:   { name: "摩天轮", color: "#6a9ad0", walk: false, h: 0 },
  [T.CAROUSEL]: { name: "旋转木马", color: "#d08aa0", walk: false, h: 0 },
  [T.COASTER]:  { name: "过山车", color: "#c07840", walk: false, h: 0 },
  [T.PIER]:     { name: "水上浮台", color: "#9a8468", walk: true, h: 0 },
  [T.GATE]:     { name: "牧场门", color: "#7a5a2e", walk: true, h: 0 },
  [T.BONFIRE]:  { name: "篝火广场", color: "#d86c28", walk: false, h: 0 },
  [T.LIGHTHOUSE]:{ name: "海岸灯塔", color: "#e6dec8", walk: false, h: 0 },
  [T.WINDMILL]: { name: "风车磨坊", color: "#c89c5a", walk: false, h: 0 },
  [T.OBSERVATORY]:{ name: "星象台", color: "#7090d0", walk: false, h: 0 },
  [T.ACADEMY]:  { name: "学堂",   color: "#54768c", walk: false, h: 0 },
  [T.MONUMENT]: { name: "纪功碑", color: "#c9be9e", walk: false, h: 0 },
  [T.HOTSPRING]:{ name: "山麓温泉", color: "#5cb8ba", walk: false, h: 0 },
  [T.RUIN]:     { name: "上古遗迹", color: "#6d8778", walk: false, h: 0 },
  [T.MUSEUM]:   { name: "文明藏品阁", color: "#a86838", walk: false, h: 0 },
  [T.MARKET]:   { name: "奇珍市集", color: "#c95b3c", walk: false, h: 0 },
};

const WORLD_W = 240, WORLD_H = 180;   // 仅作语义参考：无限地图时代初始生成以主岛原点为中心（genWorld），无固定区域

const SIM = {
  DAY_LEN: 90,          // 一个昼夜 = 90 sim 秒
  NIGHT_START: 0.82,    // timeOfDay > 0.82 或 < 0.18 为夜
  NIGHT_END: 0.18,
  PLANNER_INTERVAL: 4,  // 规划器每 4 sim 秒跑一次
  AGENT_SPEED: 1.7,     // tile/秒 基准
  HUNGER_DECAY: 0.55,   // hunger 每秒下降（v0.5.4：减半——生活节奏放缓）
  ENERGY_DECAY: 0.6,    // 醒着时 energy 每秒下降（0.9 时 100 能量只够往返 95 格，扩张区任务必过劳死）
  ENERGY_REGEN: 9,      // 睡觉时每秒恢复
  WORK_EFFORT: 1.3,     // 每个工人每秒任务进度
  FARM_MATURITY: 55,    // 农田成熟秒数
  FARM_YIELD: 4,        // 每次成熟产粮
  BIRTH_CHECK: 0.05,    // 出生概率（规划器内按 4 秒窗口换算）
  // EXPAND_POP_CAP 已废弃：人口不设上限，扩张由住房饱和与选址失败驱动
  SETTLEMENT_SCORE: [12, 36, 90],    // 聚落升级分数线：村庄/城镇/城市（v0.6.18 调低：era2 城镇 ≈ 8 房+6 田/辖区，人口 35~45 时主聚落自然达成；era3 城市 80~100 人可达）
  EXPAND_EVERY: 30,                  // 疆土生长阈值（v0.6.18）：人口每增 30 人规划署开辟一片新疆土
  SETTLEMENT_RADIUS: 14,             // 聚落繁荣度统计半径
  BRIDGE_HP: 3,         // 架一座桥所需工时（比填海快得多）
  EXPLORE_CHANCE: 0.06, // 探索欲 1.0 的小人每次决策触发探索的概率
  EXPLORE_LEGS: 6,      // 一次探索旅程最多延伸的段数
  REVEAL_RADIUS: 18,    // 探索点亮的斑块半径上限（格），实际大小随机且边界有噪声扰动
  // ---- 食物体系 ----
  BERRY_STOCK: 3,       // 每丛浆果/果树的果量上限
  BERRY_REGEN: 60,      // 每 60 秒再生 1 份
  GATHER_YIELD: 3,      // 采集一次入粮池
  HUNT_YIELD: { cow: 8, goat: 5 },
  PASTURE_INTERVAL: 80, // 牧场产粮周期（秒）
  PASTURE_YIELD: 2,     // 每次产粮
  PASTURE_CAP: 6,       // 单牧场圈养上限
  BREED_CHANCE: 0.1,    // 繁殖概率（每 120 秒判定）
  WILD_BREED_CAP: 120,  // 陆生系野生总量护栏（v0.6.17 性能护栏：控制无专键陆生牛群与全局陆生上限）
  WILD_BREED_SAFETY: 1.25,  // 均衡出生安全系数：期望出生 = 种群×tick÷寿命秒×此值（替换率 1.0 留 25% 爬坡余量，种群向物种上限缓慢恢复）
  TURTLE_CAP: 12,       // 海龟总量上限
  WHALE_CAP: 5,         // 鲸总量上限
  // ---- 物种扩充（v0.5.0）：新物种繁衍上限（珍稀物种种群小而延续；flier 飞行类不在此繁衍）----
  // v0.6.17 补：goat/deer/boar/wolf（旧版无专键 → 无每物种上限，wildBreedTick 全局池随机选亲致种群失衡灭绝）
  SPECIES_CAP: { fish: 60, rabbit: 30, fox: 16, bear: 8, horse: 14, penguin: 20, crab: 26,
    dolphin: 14, shark: 8, unicorn: 6, moonfish: 10, koi: 12, mermaid: 6,
    goat: 40, deer: 20, boar: 16, wolf: 6,
    crane: 14, panda: 8, alpaca: 12, otter: 14,
    azure_dragon: 2, qilin: 3, kunpeng: 2, nine_tailed_fox: 3, xuanwu: 3 },
  ECO_FLOOR: 4,         // 狩猎/捕获保护线（v0.6.17）：目标物种非圈养活体（驯服计入）≤ 此值 → 该物种不立项（在办任务照常完成）
  ANIMAL_STRAND_DEATH: 180, // 动物被困（脚下不再是栖息地）坚持时长（秒），超时死亡——给救援留足窗口
  // ---- 航海 ----
  SHIP_COST: 10,        // 造一艘远航船耗木材（联合库存）
  SHIP_SPEED: 3,        // 船速（格/秒）
  SHIP_MAX_DIST: 220,   // 单次远航最大航程
  SHIP_PROVISION_RATE: 0.15,  // 船只补给消耗（粮/秒）——船速 3 格/s 即每格 0.05 粮
  SHIP_PROVISION_LOAD: 40,    // 出航满载补给（粮）——满载续航 267s ≈ 800 格，正常往返富余
  SHIP_RESCUE_RESUPPLY: 25,   // 救援船送达的补给量（粮）——最远被困点返航需 11 粮，足够
  BOAT_COST: 4,               // 小渔船耗木材（联合库存）——远低于远航船
  FISHING_BOAT_CAP: 2,        // 同时在海的渔船数上限
  BOAT_HOLD_CAP: 20,          // 渔船满舱载鱼量（粮）
  BOAT_FISH_YIELD: 2,         // 渔船每次起网渔获
  FISHING_INTERVAL: 10,       // 渔船起网周期（秒）
  // ---- 口渴与饮品 ----
  THIRST_DECAY: 0.35,         // 口渴每秒下降（v0.5.4：减半——walk 实际 ≈0.42/s，直饮一次可撑 ~240s）
  STATE_HUNGER: { idle: 1.0, walk: 1.15, run: 1.5, work: 1.45, sleep: 0.5 },  // 饥饿衰减按状态倍率（睡觉减半）
  STATE_ENERGY: { idle: 0.85, walk: 1.1, run: 1.6, work: 1.35 },              // 体力衰减按状态倍率（睡觉不衰减，走 ENERGY_REGEN 恢复）
  STATE_THIRST: { idle: 1.0, walk: 1.2, run: 1.5, work: 1.3, sleep: 0.55 },   // 口渴衰减按状态倍率
  DRINK_RESTORE: { water: 100, juice: 100, beer: 100, coffee: 100 },          // 各饮品一次饮用的解渴量（统一 100 喝一次回满；果汁/麦酒/咖啡另有效果见下）
  DRUNK_TIME: 40,             // 醉酒状态持续时间（秒）
  COFFEE_TIME: 120,           // 咖啡因提神持续时间（秒）
  COFFEE_ENERGY_FACTOR: 0.55, // 咖啡因期间体力衰减倍率
  BEER_HUNGER_FACTOR: 0.85,   // 醉酒期间饥饿衰减倍率（酒能顶饿）
  DRUNK_SPEED_FACTOR: 0.65,   // 醉酒移动速度倍率
  DEHYDRY_TIME: 40,           // 口渴归零后的脱水耐受时长（秒），超时进入脱水伤害
  SAFE_THIRST: 12,            // 行程预算：按当前路径走完时渴值预计低于此 → 中途弃程先喝水（防隧道视野渴死）
  SAFE_HUNGER: 8,             // 行程预算：按当前路径走完时饥饿预计低于此 → 中途弃程先吃饭
  // ---- 背包（v0.4.0：粮仓补给 + 路上自用 + 工具加成）----
  PACK_RESTOCK_DIST: 15,      // 领任务距离超过此值 → 先补给背包再出发（近活不值得跑仓）
  PACK_LOW: 35,               // 路上自用阈值：hunger/thirst 低于此且包内有货 → 就地吃喝（不停步不换 state）
  PACK_TOOL_BONUS: 1.2,       // 持有对应工具时的工作进度倍率（首次执行该类工作自动领取，永久持有）
  PACK_STACK: { food: 3, water: 3, juice: 3, beer: 3, coffee: 3, wood: 3, stone: 3, sand: 3, rod: 1, axe: 1, pick: 1, hoe: 1, hammer: 1 },  // 背包堆叠上限（v0.4.1：资源入包 wood/stone/sand ×3）
  PACK_RESTOCK: { food: 3, water: 2, juice: 1, beer: 1, coffee: 1 },          // 补给目标量（有城库货才拿并扣城库 stock；工具不补）
  PACK_RESTORE: { food: 50, water: 65, juice: 75, beer: 60, coffee: 50 },     // 路上自用恢复量（果汁/麦酒/咖啡另有精力/醉/咖啡因效果）
  PACK_JUICE_ENERGY: 10,      // 果汁自用额外恢复的精力
  // ---- 心情与抑郁（v0.5.0）----
  MOOD_DECAY: 0.35,           // 心情基准衰减/秒（idle；工作最磨人，低落会找乐子）
  STATE_MOOD: { idle: 1.0, walk: 0.9, run: 1.1, work: 1.9, sleep: 0 },   // 心情衰减状态倍率（睡觉不衰减，另行回复）
  MOOD_SLEEP_REGEN: 1.0,      // 睡觉心情回复/秒（一夜约 +30：不用花钱的慢通道自愈）
  MOOD_BEER: 30,              // 喝麦酒的开心（附赠微醺）
  MOOD_JUICE: 12,             // 喝果汁的开心
  MOOD_COFFEE: 8,             // 喝咖啡的开心
  MOOD_WATER: 3,              // 喝清水的开心（解渴不等于开心）
  MOOD_DRUNK_JOY: 0.4,        // 醉醺醺期间持续微醺快乐/秒
  MOOD_LIKED_JOY: 1.0,        // 做喜好匹配的事/秒（覆盖工作衰减：干自己爱干的活不叫上班）
  MOOD_FEAST: 25,             // 丰收宴席全体+
  MOOD_TAME_BONUS: 15,        // 驯服狗的喜悦（奇幻物种另有 tameJoy）
  MOOD_SEEK: 35,              // 低于此 → 决策找乐子（城库有酒先喝一杯）
  MOOD_DEPRESS: 12,           // 心情低于此持续 DEPRESS_TIME → 抑郁
  DEPRESS_TIME: 60,           // 抑郁判定持续时长（秒）
  MOOD_RECOVER: 45,           // 心情回到此线持续 MOOD_RECOVER_TIME → 走出抑郁
  MOOD_RECOVER_TIME: 20,
  MOOD_SICK_TIME: 300,        // 抑郁累计此时长 → 郁结成疾病倒（sickSource="mood"，走不出则不治）
  JOY_CD: 60,                 // 找乐子失败冷却（城库无酒时防连帧重试）
  // ---- 乐事强度画像（v0.6.7）：每人每项乐事的愉悦倍率（hash2 确定性分档；调档值/盐值来这里）----
  JOY_KEYS: ["flower", "drink", "explore", "climb", "fish", "animal", "home"],
  JOY_NAMES: { flower: "赏花", drink: "喝酒", explore: "探险", climb: "爬山", fish: "垂钓", animal: "牧畜", home: "恋家" },
  JOY_TIERS: [0.4, 0.7, 1.0, 1.4, 1.8],
  JOY_SALTS: { flower: 7101, drink: 7103, explore: 7107, climb: 7111, fish: 7121, animal: 7127, home: 7133 },
  JOY_HOBBY_MIN: 1.4,          // 主喜好键保底档
  // ---- 意外死亡（v0.6.0 config 化：每秒掷骰概率，测试可临时调 1 强制触发）----
  ACCIDENT: { cliff: 1 / 20000, shark: 1 / 15000, choke: 1 / 6000 },
  // ---- 娱乐链与游乐园（v0.5.0）----
  ENT_POP_MIN: 6,             // 凉亭人口门槛（era≥1，每城一座）
  THEATER_POP_MIN: 10,        // 戏台/斗兽场人口门槛（era≥2，每城各一座）
  PARK_POP_MIN: 16,           // 游乐园人口门槛（era≥3，全域唯一）
  PARK_SIZE: 3,               // 游乐园边长（3×3）
  PLAY_MOOD: { gazebo: 12, theater: 18, arena: 20, hotspring: 24, market: 22, museum: 26, park: 35 },   // 各设施游玩心情回复
  PLAY_TIME: { gazebo: 3, theater: 5, arena: 6, hotspring: 5, market: 4, museum: 5, park: 8 },        // 游玩驻留秒数
  PLAY_SEEK: 70,              // 心情低于此会想去玩（<45 必去；45~70 看心情掷骰）
  PLAY_CD: 120,               // 玩过一次的冷却（防一直赖在游乐设施里）
  CHEER_TIME: 300,            // 尽兴而归：游乐园余韵时长（期间心情衰减 ×CHEER）
  MOOD_CHEER_FACTOR: 0.35,    // 余韵期间心情衰减倍率（「开心值很持久」的机制落点）
  // ---- 骑乘（v0.6.10）：驯服马可骑，长途赶路提速 ----
  RIDE_SPEED_FACTOR: 1.8,     // 骑乘移速倍率
  RIDE_MOUNT_DIST: 8,         // 剩余路径超过此格数才找马代步（短途不值得）
  RIDE_MOUNT_R: 1.5,          // 上马判定半径（格）
  // ---- 咖啡田 ----
  COFFEE_MATURITY: 90,        // 咖啡田成熟秒数（粮食田用 FARM_MATURITY）
  COFFEE_YIELD: 2,            // 咖啡田每次成熟产豆量
  // ---- 历法与年龄 ----
  YEAR_DAYS: 12,        // 1 昼夜 = 1 个月，12 昼夜 = 1 年（1 岁）
  // ---- 动物迁徙（v0.6.14）：兽群/候鸟/鲸群按周期远行 ----
  MIGRATION_PERIOD_MIN: 4 * 90,   // 迁徙间隔下限（sim 秒，4 游戏月；1 游戏月 = DAY_LEN = 90s；v0.6.17 修正旧版 ×30 的单位错误）
  MIGRATION_PERIOD_MAX: 6 * 90,   // 迁徙间隔上限（sim 秒，6 游戏月）
  MIGRATION_DIST_MIN: 30,     // 单次迁徙距离下限（格）
  MIGRATION_DIST_MAX: 80,     // 单次迁徙距离上限（格）
  // ---- 流星（v0.6.14）：夜间偶现，划空 3 秒；上颗之后 2~4 游戏夜冷却 ----
  METEOR_GAP_MIN: 90 * 2,
  METEOR_GAP_MAX: 90 * 4,
  METEOR_DUR: 3,
  METEOR_MOOD: 0.3,           // 目睹流星的心情回复/秒
  // ---- 气候与洋流（v0.6.15 定居区北缘雪原/南缘旱带+顺逆流航速+台风；v0.6.16 边界噪声曲线化+连续强度场+浮冰船速）----
  CLIMATE: { EDGE_INSET: 4, SNOW_FARM: 0.85, SNOW_BERRY: 0.8, DROUGHT_FARM: 0.8, DROUGHT_BERRY: 0.7,
    WOBBLE: 20, FADE: 18,                    // 雪线/旱线噪声扰动幅度（±格）/ 强度场爬坡带宽（格）；v0.6.19 收窄：只探入定居区 4 格、总纵深 ~22 格
    ICE_P: 0.3, SNOW_P: 0.28, DRY_P: 0.3,    // 贴花概率基准（v0.6.19 边疆 fringe：门槛 0.35、深处封顶——强度<0.35 交界带不出现；出现概率 = P × clamp((强度-0.35)/0.65, 0, 1)）
    ICE_SHIP: 0.85 },                        // 浮冰海面船速倍率（水面且 climateIntensity≥0.5）
  CURRENT_SHIP_FAST: 1.15,    // 顺流航速倍率
  CURRENT_SHIP_SLOW: 0.9,     // 逆流航速倍率
  TYPHOON_R: 12,              // 台风影响半径（格）
  TYPHOON_SHIP: 0.6,          // 台风圈内船速倍率
  TYPHOON_MAN: 0.85,          // 台风圈内行人移速倍率
  TYPHOON_CHANCE: 1 / 20000,  // 每秒窗口生成概率
  TYPHOON_LIFE_MIN: 60,       // 台风寿命下限（秒）
  TYPHOON_LIFE_MAX: 120,      // 台风寿命上限（秒）
  // ---- 四季节令（v0.9.0：1 年 12 个月 = 春/夏/秋/冬各 3 个月）----
  SEASON_FARM: { spring: 1.12, summer: 1.05, autumn: 1.18, winter: 0.85 },   // 四季农田生长倍率（年均 1.05）
  SEASON_FLOWER_JOY: 1.25,    // 春季赏花愉悦倍率
  SEASON_FISH_FAST: 0.8,      // 夏季渔船起网周期倍率（鱼汛更频）
  // ---- 地标与奇观（v0.9.0）----
  BONFIRE_POP_MIN: 20,        // 篝火广场人口门槛（era≥1，每城一座）
  BONFIRE_R: 4,               // 篝火暖意光环半径（格）
  BONFIRE_MOOD: 0.45,         // 篝火夜话心情回复/秒
  BONFIRE_ENERGY_FACTOR: 0.78,// 篝火旁夜间精力消耗倍率
  LIGHTHOUSE_POP_MIN: 18,     // 海岸灯塔人口门槛（era≥2，沿海聚落）
  LIGHTHOUSE_R: 32,           // 灯塔领航海域半径（格）
  LIGHTHOUSE_SHIP_FAST: 1.18, // 灯塔海域航速倍率（shipNavMul 叠加，不污染 shipEnvMul 单元契约）
  LIGHTHOUSE_PROV_FACTOR: 0.85,// 灯塔海域远航补给消耗倍率
  WINDMILL_POP_MIN: 16,       // 风车磨坊人口门槛（era≥2，每城最多 1 座）
  WINDMILL_R: 7,              // 风车磨坊惠农半径（格）
  WINDMILL_FARM_FAST: 1.2,    // 磨坊周边农田成熟提速倍率
  WINDMILL_YIELD_BONUS: 1,    // 磨坊周边粮田每次收成额外产粮
  OBSERVATORY_POP_MIN: 28,    // 星象台奇观人口门槛（era≥3，全域唯一）
  OBSERVATORY_REVEAL_BONUS: 3,// 星象台建成后探险点亮视野额外半径（格）
  OBSERVATORY_METEOR_MUL: 2.0,// 星象台建成后流星夜心情回复翻倍
  // ---- 城际海上商船队（v0.9.0：多城物资调配，富余港 → 紧缺港）----
  TRADE_SHIP_CAP: 3,          // 同时在航商船上限
  TRADE_CD: 45,               // 商船调度间隔（sim 秒）
  TRADE_BATCH: { food: 16, wood: 12, stone: 8, beer: 3, juice: 3, coffee: 2 },   // 单航次调配货量
  TRADE_SURPLUS: { food: 75, wood: 36, stone: 18, beer: 4, juice: 4, coffee: 3 },// 出口港富余门槛
  TRADE_DEFICIT: { food: 35, wood: 14, stone: 6, beer: 1, juice: 1, coffee: 0 }, // 进口港紧缺门槛
  TRADE_ARRIVE_MOOD: 6,       // 商船抵港卸货时本城居民欣喜心情+
  // ---- 居民挚友羁绊（v0.9.0：协同劳作/篝火夜话结缘，零 rand 确定性判定）----
  FRIEND_MOOD: 0.25,          // 挚友同行（4 格内）心情回复/秒
  // ---- 学堂技艺传承、纪功碑、甘霖细雨与岁时庆典（v0.10.0：全 hash2 确定性，零 rand 消耗）----
  ACADEMY_POP_MIN: 14,        // 学堂人口门槛（era≥2，每座升级聚落各一座）
  ACADEMY_R: 12,              // 学堂治学进修圈半径（格）：圈内劳作熟练度成长翻倍
  ACADEMY_TEACH_R: 6,         // 学堂启蒙讲学半径（格）：少年/闲暇居民熏陶习艺并缓慢回甘
  SKILL_GAIN: 0.0025,         // 劳作每秒积累熟练度基准（满值 1.0 ≈ 400s 实操，学堂圈内 200s）
  SKILL_ACADEMY_MUL: 2.0,     // 学堂圈内熟练度成长倍率
  SKILL_YOUTH_GAIN: 0.004,    // 学堂旁少年/闲暇居民每秒熏陶熟练度成长
  SKILL_MAX_BONUS: 0.35,      // 宗师满熟练度最高工作效率加成（+35%）
  MONUMENT_POP_MIN: 24,       // 纪功碑人口门槛（era≥2，城镇/城市立碑铭记文明里程碑）
  MONUMENT_R: 6,              // 纪功碑荣光半径（格）：圈内居民心情衰减放缓
  MONUMENT_DECAY_FACTOR: 0.82,// 纪功碑旁心情衰减倍率
  RAIN_CHANCE: 0.0045,        // 春夏秋甘霖细雨每秒确定性触发率（hash2 掷点，零 rand）
  RAIN_DUR_MIN: 35,           // 单场细雨最短持续秒数
  RAIN_DUR_MAX: 55,           // 单场细雨最长持续秒数
  RAIN_GAP_MIN: 150,          // 两场细雨最短间隔秒数
  RAIN_GAP_MAX: 260,          // 两场细雨最长间隔秒数
  RAIN_FARM_FAST: 1.12,       // 甘霖期间全域农田自然灌溉且生长提速倍率
  RAIN_THIRST_RELIEF: 0.08,   // 户外沐雨居民每秒轻微润渴量
  FESTIVAL_POP_MIN: 14,       // 岁首迎春灯会/金秋丰年祭触发最低人口（era≥1 且存粮充裕）
  FESTIVAL_DUR: 25,           // 岁时庆典持续时长（sim 秒，放飞孔明灯、全城回甘）
  FESTIVAL_MOOD: 0.42,        // 庆典举办城居民每秒喜悦心情回复
  // ---- 远洋星罗群岛与深浅海双向演化（v0.13.0：全 hash2 确定性，零 rand 消耗）----
  DISCOVERY_GRID: 34,         // 远洋发现岛网格尺度（34×34，较旧 48×48 加密一倍）
  DISCOVERY_CHANCE: 0.68,     // 每网格天然成岛概率（68%，保障点亮虚空群岛星罗棋布）
  REVEAL_ISLAND_MIN_R: 9,     // 触发点亮虚空保底成岛的最小揭示半径
  REVEAL_ISLAND_MIN_LIT: 40,  // 触发点亮虚空保底成岛的最少新揭示虚空格数
  SEA_MORPH_INTERVAL: 6,      // 自然潮汐冲淤周期（sim 秒）
  SEA_SILT_CHANCE: 0.16,      // 沿岸/河口/连片浅滩旁深海泥沙淤浅概率（DEEP → WATER）
  SEA_SCOUR_CHANCE: 0.14,     // 外海孤立浅滩受强洋流下切冲深概率（WATER → DEEP）
  SEA_STORM_SCOUR_CHANCE: 0.36,// 台风圈内受风暴潮侵蚀浅海加深概率（WATER → DEEP）
  DOCK_CHANNEL_FAST: 1.12,    // 拥有深水航道（2 格内通深海）的港口出港船速倍率
  // ---- 山麓温泉疗愈、雨后双彩虹与冬夜极光（v0.14.0：全 hash2 确定性，零 rand 消耗）----
  HOTSPRING_POP_MIN: 16,      // 山麓温泉人口门槛（era≥2，依山/临崖聚落各一座）
  HOTSPRING_R: 6,             // 温泉暖雾光环半径（格）：圈内恢复心情、舒缓疲劳并消解抑郁苗头
  HOTSPRING_MOOD: 0.42,       // 温泉暖雾每秒心情回复（严冬 ×1.35）
  HOTSPRING_ENERGY: 1.35,     // 温泉暖雾每秒精力舒缓回复
  RAINBOW_DUR: 24,            // 雨霁初晴白昼跨海双彩虹持续时长（sim 秒）
  RAINBOW_MOOD: 0.28,         // 仰望双彩虹时清醒居民每秒喜悦心情回复
  AURORA_CHANCE: 0.008,       // 凛冬晴夜每秒确定性触发极光概率（hash2，零 rand）
  AURORA_DUR_MIN: 28,         // 极光最短持续秒数
  AURORA_DUR_MAX: 42,         // 极光最长持续秒数
  AURORA_MOOD: 0.25,          // 冬夜仰望极光时清醒居民每秒心情回复
  // ---- 山海神兽与祥瑞设定（v0.15.0）----
  MYTHIC_BLESS_R: 10,         // 陆栖神兽（麒麟/九尾灵狐）祥瑞光环半径（格）
  DRAGON_RAIN_R: 14,          // 东海青龙行云布雨半径（格）：圈内农田免水源润泽且生长提速
  DRAGON_FARM_FAST: 1.25,     // 青龙甘霖下农田生长倍率
  KUNPENG_SHIP_R: 24,         // 北冥鲲鹏顺风护航半径（格）
  KUNPENG_SHIP_FAST: 1.22,    // 鲲鹏航迹圈内船速倍率
  KUNPENG_PROV_FACTOR: 0.75,  // 鲲鹏航迹圈内远航补给消耗倍率
  // ---- 上古遗迹秘境、探险家考古奇遇与文明藏品阁（v0.16.0：全 hash2 确定性，零 rand 消耗）----
  RUIN_ISLAND_CHANCE: 0.72,   // 远洋未知岛屿伴生上古遗迹秘境概率
  RUIN_MOUNTAIN_CHANCE: 0.0055,// 远方深山高地伴生上古遗迹秘境概率（距原点 ≥22 格）
  RUIN_RESURVEY_CD: 160,      // 已发掘遗迹再次触发深层考古奇遇冷却秒数（最多 3 层文化层）
  MUSEUM_POP_MIN: 18,         // 文明藏品阁人口门槛（era≥2 或已出土藏品且 era≥1）
  MUSEUM_R: 10,               // 藏品阁人文教化光环半径（格）：圈内心情回甘、百工进修加速
  MUSEUM_MOOD: 0.36,          // 藏品阁光环每秒心情回复
  MENTOR_SKILL_MIN: 0.72,     // 百工师徒传艺导师熟练度门槛
  MENTOR_GAIN: 0.0045,        // 师徒传艺每秒额外技艺成长
  // ---- 四时节俗盛景、海市蜃楼、四海奇珍市集与千秋史诗（v0.17.0：全 hash2 确定性，零 rand 消耗）----
  MARKET_POP_MIN: 16,         // 奇珍市集人口门槛（era≥2，每座 L2+ 城镇一座）
  MARKET_R: 7,                // 市集烟火繁华半径（格）：圈内心情微回、海贸装货加成
  MIRAGE_CHANCE: 0.0065,      // 晴日白昼海面浮现海市蜃楼概率（hash2，零 rand）
  MIRAGE_DUR_MIN: 24,         // 海市蜃楼最短持续秒数
  MIRAGE_DUR_MAX: 38,         // 海市蜃楼最长持续秒数
  MIRAGE_MOOD: 0.32,          // 远眺海市蜃楼时清醒居民/水手每秒心情回甘
};

// 上古文明十二传世藏品名录（v0.16.0：确定性出土、入藏文明藏品阁后赋予全境/城邦被动加成）
const RELIC_CATALOG = [
  { id: "astrolabe", icon: "🧭", name: "青铜璇玑星盘", eraTag: "星陨纪元", bonusKey: "reveal",
    lore: "镌刻二十八宿与沧海潮汐的青铜浑仪，指针随北辰微光自转。", blessing: "入阁加持：全域探险点亮视野 +2 格" },
  { id: "pearl",     icon: "🔮", name: "沧海鲛人夜明珠", eraTag: "归墟古国", bonusKey: "shipProv",
    lore: "出自远洋渊薮的莹白宝珠，暗夜生辉如满月映波。", blessing: "入阁加持：远航船队补给消耗 ×0.90" },
  { id: "plow",      icon: "🌾", name: "神农百草青玉耜", eraTag: "炎黄先民", bonusKey: "farm",
    lore: "温润青玉雕琢的古农具，刃口仍萦绕生生不息的谷物灵气。", blessing: "入阁加持：全境农田作物生长速度 ×1.08" },
  { id: "carpenter", icon: "📐", name: "鲁班天工玄铁矩", eraTag: "百工盛世", bonusKey: "build",
    lore: "严丝合缝的古工匠曲尺与墨斗，内藏榫卯营造秘要。", blessing: "入阁加持：全境建造与跨海架桥工效 ×1.10" },
  { id: "jade",      icon: "📿", name: "蓬莱万年暖阳璧", eraTag: "蓬莱仙洲", bonusKey: "mood",
    lore: "触手生温的羊脂古玉璧，纹饰如云霞流转，令人心神宁和。", blessing: "入阁加持：藏品阁光环心情回甘 +40% 且消融抑郁" },
  { id: "chime",     icon: "🔔", name: "东皇太一鎏金钟", eraTag: "云梦古朝", bonusKey: "festival",
    lore: "双音青铜编钟，轻叩则金声玉振，余音回荡群岛。", blessing: "入阁加持：岁时庆典与观演喜悦效果 ×1.25" },
  { id: "compass",   icon: "⛵", name: "轩辕司南定海盘", eraTag: "拓海先驱", bonusKey: "shipSpeed",
    lore: "天然磁石琢成的司南勺，纵遇迷雾风暴亦直指航向。", blessing: "入阁加持：全境远航船、渔船与商船航速 ×1.07" },
  { id: "tablet",    icon: "📜", name: "山海河图洛书卷", eraTag: "太古洪荒", bonusKey: "skill",
    lore: "玉简编联的古地理与百工图谱，记载山川脉络与匠作真解。", blessing: "入阁加持：全境居民百工技艺研习成长 ×1.18" },
  { id: "cauldron",  icon: "🏺", name: "大禹九牧镇海鼎", eraTag: "九州盟约", bonusKey: "prosper",
    lore: "铸有山川奇兽纹饰的三足重鼎，镇守城邦气运。", blessing: "入阁加持：藏品阁所在聚落繁荣度 +10" },
  { id: "shuttle",   icon: "🪡", name: "嫘祖云锦流光梭", eraTag: "桑麻古邦", bonusKey: "trade",
    lore: "金丝镶玉的织锦飞梭，见证上古丝绸海贸的繁华。", blessing: "入阁加持：商船抵港欢腾喜悦 +4 且海贸装货富余度提升" },
  { id: "flame",     icon: "🔥", name: "祝融不灭琉璃灯", eraTag: "燧人遗泽", bonusKey: "nightEnergy",
    lore: "封存地脉火精的古琉璃宫灯，千年不熄，驱散寒夜疲惫。", blessing: "入阁加持：全境居民夜间精力损耗 ×0.90" },
  { id: "conch",     icon: "🐚", name: "北冥潮音碧玉螺", eraTag: "沧溟神族", bonusKey: "fish",
    lore: "螺旋内壁隐现潮汐符文的碧玉海螺，吹响可引鱼群汇聚。", blessing: "入阁加持：渔船起网速度与海岸捕鱼效率提升" },
];

// 高倍速模拟调度：decide 每帧预算（main.js 按倍速写入，agent 消费；headless 测试默认不限）
const SCHED = { decideBudget: Infinity };

// 物种寿命与年龄分档（岁）：幼年 < s0、青年 < s1、中年 < s2、老年 ≥ s2；超过 lifespan 封顶
const SPECIES_AGE = {
  human: { name: "人",   lifespan: 80, stages: [15, 40, 60] },
  cow:   { name: "牛",   lifespan: 15, stages: [2, 8, 12] },
  goat:  { name: "羊",   lifespan: 12, stages: [2, 6, 9] },
  dog:   { name: "狗",   lifespan: 10, stages: [2, 5, 8] },
  deer:  { name: "鹿",   lifespan: 12, stages: [2, 5, 8] },
  boar:  { name: "野猪", lifespan: 10, stages: [2, 5, 7] },
  wolf:  { name: "狼",   lifespan: 10, stages: [2, 5, 7] },
  fish:  { name: "鱼群", lifespan: 5,  stages: [1, 2, 3] },
  turtle:{ name: "海龟", lifespan: 30, stages: [5, 15, 22] },
  whale: { name: "鲸",   lifespan: 50, stages: [10, 25, 38] },
  bird:  { name: "鸟",   lifespan: 6,  stages: [1, 3, 4] },
  // ---- 物种扩充（v0.5.0）----
  rabbit:  { name: "兔",     lifespan: 7,   stages: [0.5, 2, 4] },
  fox:     { name: "狐",     lifespan: 10,  stages: [1, 4, 7] },
  bear:    { name: "熊",     lifespan: 20,  stages: [2, 8, 14] },
  horse:   { name: "马",     lifespan: 22,  stages: [2, 8, 15] },
  penguin: { name: "企鹅",   lifespan: 12,  stages: [1, 4, 8] },
  crab:    { name: "蟹",     lifespan: 5,   stages: [0.5, 2, 3] },
  dolphin: { name: "海豚",   lifespan: 30,  stages: [3, 10, 20] },
  shark:   { name: "鲨",     lifespan: 25,  stages: [3, 10, 18] },
  unicorn: { name: "独角兽", lifespan: 120, stages: [10, 40, 80] },
  moonfish:{ name: "月光鱼", lifespan: 8,   stages: [1, 3, 5] },
  koi:     { name: "锦鲤",   lifespan: 15,  stages: [1, 5, 10] },
  phoenix: { name: "凤凰",   lifespan: 200, stages: [20, 80, 150] },
  fairy:   { name: "小仙龙", lifespan: 150, stages: [10, 50, 100] },
  mermaid: { name: "人鱼",   lifespan: 100, stages: [10, 40, 70] },
  // ---- 自然珍禽异兽与山海神兽（v0.15.0）----
  crane:           { name: "丹顶鹤",   lifespan: 40,  stages: [3, 12, 28] },
  panda:           { name: "食铁兽",   lifespan: 26,  stages: [3, 10, 18] },
  alpaca:          { name: "羊驼",     lifespan: 20,  stages: [2, 8, 14] },
  otter:           { name: "水獭",     lifespan: 14,  stages: [1, 5, 10] },
  azure_dragon:    { name: "青龙",     lifespan: 500, stages: [40, 180, 380] },
  qilin:           { name: "麒麟",     lifespan: 360, stages: [30, 120, 260] },
  kunpeng:         { name: "鲲鹏",     lifespan: 600, stages: [50, 220, 460] },
  nine_tailed_fox: { name: "九尾灵狐", lifespan: 300, stages: [25, 100, 220] },
  xuanwu:          { name: "玄武",     lifespan: 500, stages: [40, 180, 380] },
};

// 时代划分：按已达到的最高聚落等级 / 人口里程碑
const ERAS = [
  { name: "蛮荒时代", need: null },      // 初始
  { name: "定居时代", need: { settle: 1 } },
  { name: "城邦时代", need: { settle: 2 } },   // 解锁功能分区
  { name: "文明时代", need: { settle: 3 } },   // 解锁高楼社区
  { name: "黄金时代", need: { pop: 150, cities: 2 } },
];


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


"use strict";
// ============ 寻路引擎：窗口 BFS + 严格超覆盖视线拉直任意角度平滑（v0.19.0 方案 A） ============
// 窗口：以起点为中心 160×160；先由零分配 4 向 BFS 求连通最短拓扑路径，再经无切角超覆盖视线检测
// （Supercover LOS）拉直为任意角度连续折线，并按 ~1 格步距重采样浮点路点（保留木桥/牧门锚点与整数终点）。

const PF_W = 160, PF_H = 160;
const _pfPrev = new Int32Array(PF_W * PF_H);
const _pfStamp = new Int32Array(PF_W * PF_H);
const _pfQueue = new Int32Array(PF_W * PF_H);
const _PF_DX = [1, -1, 0, 0];
const _PF_DY = [0, 0, 1, -1];
const _pfChunks = new Array(49);   // 160×160 窗口至多跨 6×6 个 32×32 chunk，预留 7×7 局部网格直接寻址
let _pfGen = 0;

function _pfTileFast(wx, wy, cxBase, cyBase) {
  const tiles = _pfChunks[((wy >> 5) - cyBase) * 7 + ((wx >> 5) - cxBase)];
  return tiles ? tiles[(wy & 31) * 32 + (wx & 31)] : 0;
}

// 严格无切角超覆盖视线检测：确保线段 (x0+0.5,y0+0.5)→(x1+0.5,y1+0.5) 经过及擦过的全部格皆可通行，
// 且不把木桥/牧门窄通道拉偏到水角或围栏角上，亦不越出已点亮边界旁虚空。
function _pfHasLOS(x0, y0, x1, y1, cxBase, cyBase) {
  const dx = x1 - x0, dy = y1 - y0;
  const adx = Math.abs(dx), ady = Math.abs(dy);
  if (adx + ady <= 1) return true;
  const n = Math.max(adx, ady) * 4;
  let prevGx = x0, prevGy = y0;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const fx = x0 + 0.5 + dx * t;
    const fy = y0 + 0.5 + dy * t;
    const gx = Math.floor(fx), gy = Math.floor(fy);
    const tl = _pfTileFast(gx, gy, cxBase, cyBase);
    if (_WALK_LUT[tl] === 0) return false;
    // 禁止把单格宽木桥或牧门斜拉切角
    if ((tl === T.BRIDGE || tl === T.GATE) && adx > 0 && ady > 0) return false;
    if (gx !== prevGx && gy !== prevGy) {
      // 对角跨格时两侧正交肩格均须可通行（彻底杜绝贴水岸/山崖/围栏斜切穿模）
      if (_WALK_LUT[_pfTileFast(prevGx, gy, cxBase, cyBase)] === 0) return false;
      if (_WALK_LUT[_pfTileFast(gx, prevGy, cxBase, cyBase)] === 0) return false;
    }
    // 距格边过近时同步核验邻格，保证圆滑行走视觉留有安全路肩
    const rx = fx - gx, ry = fy - gy;
    if (rx < 0.18 && _WALK_LUT[_pfTileFast(gx - 1, gy, cxBase, cyBase)] === 0) return false;
    if (rx > 0.82 && _WALK_LUT[_pfTileFast(gx + 1, gy, cxBase, cyBase)] === 0) return false;
    if (ry < 0.18 && _WALK_LUT[_pfTileFast(gx, gy - 1, cxBase, cyBase)] === 0) return false;
    if (ry > 0.82 && _WALK_LUT[_pfTileFast(gx, gy + 1, cxBase, cyBase)] === 0) return false;
    prevGx = gx; prevGy = gy;
  }
  return true;
}

function _smoothAnyAnglePath(sx, sy, raw, cxBase, cyBase) {
  const n = raw.length;
  if (n < 2) return raw;
  // 1. 贪心视线拉直（String-Pulling）：提取无遮挡可见折点序列
  const knotsX = [sx], knotsY = [sy];
  let anchorX = sx, anchorY = sy;
  let idx = 0;
  while (idx < n - 1) {
    const curTl = _pfTileFast(raw[idx].x, raw[idx].y, cxBase, cyBase);
    if (curTl === T.BRIDGE || curTl === T.GATE) {
      knotsX.push(raw[idx].x); knotsY.push(raw[idx].y);
      anchorX = raw[idx].x; anchorY = raw[idx].y;
      idx++;
      continue;
    }
    // 先尝试较远跳距再二分收敛，控制长路径拉直为 O(N)
    let farthest = idx;
    const maxLook = Math.min(n - 1, idx + 36);
    for (let probe = idx + 1; probe <= maxLook; probe++) {
      const p = raw[probe];
      const pTl = _pfTileFast(p.x, p.y, cxBase, cyBase);
      if (!_pfHasLOS(anchorX, anchorY, p.x, p.y, cxBase, cyBase)) break;
      farthest = probe;
      if (pTl === T.BRIDGE || pTl === T.GATE) break;
    }
    const chosen = raw[farthest];
    knotsX.push(chosen.x); knotsY.push(chosen.y);
    anchorX = chosen.x; anchorY = chosen.y;
    idx = farthest === idx ? idx + 1 : farthest;
  }
  if (knotsX[knotsX.length - 1] !== raw[n - 1].x || knotsY[knotsY.length - 1] !== raw[n - 1].y) {
    knotsX.push(raw[n - 1].x); knotsY.push(raw[n - 1].y);
  }

  // 2. 按 ~1.0 单位欧氏步长重采样浮点路点：既让小人沿 360° 任意斜角顺滑行进，
  //    又保持 path.length 与真实路程一致（兼容骑马距离门控与地面圆润足迹点列），终点保持精确整数格
  const out = [];
  for (let k = 0; k < knotsX.length - 1; k++) {
    const ax = knotsX[k], ay = knotsY[k];
    const bx = knotsX[k + 1], by = knotsY[k + 1];
    const dx = bx - ax, dy = by - ay;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.round(dist));
    for (let s = 1; s < steps; s++) {
      const r = s / steps;
      out.push({ x: ax + dx * r, y: ay + dy * r });
    }
    out.push({ x: bx, y: by });
  }
  return out;
}

// 返回 { path, blocked, compBig }
// blocked = 搜到过离起点最近的不可通行格（山/水/树），用于触发改造
// compBig = BFS 已证实起点连通可走块 ≥41 格（调用方无需再跑受困 flood-fill）
function findPath(sx, sy, tx, ty, maxNodes) {
  maxNodes = maxNodes || 20000;
  sx = Math.floor(sx); sy = Math.floor(sy); tx = Math.floor(tx); ty = Math.floor(ty);
  const wx0 = sx - (PF_W >> 1), wy0 = sy - (PF_H >> 1);

  // 目标不可走 → 找它相邻的可走格作为实际目标（内联 4 邻，零对象数组分配，顺序与 neighborsOf 一致）
  if (!walkable(tx, ty)) {
    let foundAlt = false;
    for (let k = 0; k < 4; k++) {
      const ax = tx + _PF_DX[k], ay = ty + _PF_DY[k];
      if (walkable(ax, ay)) { tx = ax; ty = ay; foundAlt = true; break; }
    }
    if (!foundAlt) return { path: null, blocked: null, compBig: false };
  }
  if (sx === tx && sy === ty) return { path: [], blocked: null, compBig: true };

  // 目标/起点出窗 → 不可达
  if (tx < wx0 || tx >= wx0 + PF_W || ty < wy0 || ty >= wy0 + PF_H ||
      sx < wx0 || sx >= wx0 + PF_W || sy < wy0 || sy >= wy0 + PF_H) {
    return { path: null, blocked: null, compBig: false };
  }

  // 预取窗口覆盖的 7×7 chunk 指针表：热循环内直接数组下标取 tile，零函数调用
  const cxBase = wx0 >> 5, cyBase = wy0 >> 5;
  const cxMax = (wx0 + PF_W - 1) >> 5, cyMax = (wy0 + PF_H - 1) >> 5;
  for (let cy = cyBase; cy <= cyMax; cy++) {
    const rowOff = (cy - cyBase) * 7;
    for (let cx = cxBase; cx <= cxMax; cx++) {
      const ch = chunkAtFast(cx, cy);
      _pfChunks[rowOff + (cx - cxBase)] = (ch && ch.gen) ? ch.tiles : null;
    }
  }

  _pfGen++;
  if (_pfGen >= 0x7fffffff) { _pfStamp.fill(0); _pfGen = 1; }
  let qh = 0, qt = 0, nodes = 0;
  const si = (sy - wy0) * PF_W + (sx - wx0);
  _pfQueue[qt++] = si;
  _pfStamp[si] = _pfGen;
  _pfPrev[si] = -1;

  let blocked = null, blockedD = 1e9;
  let found = false;
  const tc = tx - wx0, tr = ty - wy0;

  while (qh < qt && nodes < maxNodes) {
    const cur = _pfQueue[qh++];
    const cr = (cur / PF_W) | 0, cc = cur - cr * PF_W;
    nodes++;

    for (let k = 0; k < 4; k++) {
      const nc = cc + _PF_DX[k], nr = cr + _PF_DY[k];
      if (nc < 0 || nc >= PF_W || nr < 0 || nr >= PF_H) continue;
      const ni = nr * PF_W + nc;
      if (_pfStamp[ni] === _pfGen) continue;
      _pfStamp[ni] = _pfGen;

      const nx = wx0 + nc, ny = wy0 + nr;
      const tiles = _pfChunks[((ny >> 5) - cyBase) * 7 + ((nx >> 5) - cxBase)];
      const tl = tiles ? tiles[(ny & 31) * 32 + (nx & 31)] : 0;
      if (_WALK_LUT[tl] === 0) {
        const d = Math.abs(nx - sx) + Math.abs(ny - sy);
        if (d < blockedD) {
          const meta = TILE_META[tl];
          if (meta.diggable || meta.fillable || meta.bridgeable) { blockedD = d; blocked = { x: nx, y: ny }; }
        }
        continue;
      }
      _pfPrev[ni] = cur;
      if (nc === tc && nr === tr) { found = true; qh = qt; break; }
      _pfQueue[qt++] = ni;
    }
  }
  if (!found) return { path: null, blocked, compBig: qt > 41 };

  const rawPath = [];
  let cur = tr * PF_W + tc;
  while (cur !== -1) {
    const cr = (cur / PF_W) | 0;
    rawPath.push({ x: wx0 + (cur - cr * PF_W), y: wy0 + cr });
    cur = _pfPrev[cur];
  }
  rawPath.pop(); // 起点不要
  rawPath.reverse();
  const path = _smoothAnyAnglePath(sx, sy, rawPath, cxBase, cyBase);
  return { path, blocked, compBig: true };
}

function neighborsOf(x, y) {
  return [{ x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 }];
}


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


"use strict";
// ============ 任务系统：建造 / 开荒 / 移山 / 填海 ============

let _taskId = 1;
let _taskVer = 0;   // 任务池结构/解冻版本号（供同帧任务候选预筛缓存失效）
function bumpTaskVer() { _taskVer++; }

// 存档系统入口（v0.7.0）：任务 id 序列快照/写回——读档后新任务不再与存量任务撞号（save.js 调用）
function taskIdSeqGet() { return _taskId; }
function taskIdSeqSet(v) { _taskId = v | 0; _taskVer++; }
let _lastPond = null;   // 最近挖的塘（池塘聚簇：下一个塘贴着它挖）
const tasks = {
  list: [],
};

const TASK_DEFAULT_NEED = { BUILD: 10, FARM: 9, GATHER: 4, HUNT: 6, PASTURE: 16, CAPTURE: 5, FISH: 5, PLANT: 4, QUARRY: 18, SANDPIT: 12, PLANT_BERRY: 5, BRIDGE: 3, FILL: 10, EXCAV: 8,
  SHOAL: 7, DREDGE: 8,
  WELL: 12, BREWERY: 18, PRESS: 14, ROASTERY: 16, FETCH_WATER: 4, PRESS_JUICE: 6, BREW_BEER: 8, BREW_COFFEE: 7,
  GAZEBO: 8, THEATER: 14, ARENA: 16, PARK: 30, FERRIS: 24, CAROUSEL: 16, COASTER: 20,
  BONFIRE: 10, LIGHTHOUSE: 22, WINDMILL: 18, OBSERVATORY: 28, ACADEMY: 20, MONUMENT: 24, HOTSPRING: 18, SURVEY: 14, MUSEUM: 24, MARKET: 18 };
// 工程资源消耗：架桥耗木材、造陆耗沙土、筑浅耗石材（联合库存结算，doWork 挂起 + tasksTake 跳过双处生效）；
// 制作型任务耗水/粮/豆（非联合库存：完工时从所属城市库存扣除，tasksTake 领取时同步过滤——不足跳过省工）
const TASK_RESOURCE_COST = { BRIDGE: { wood: 1 }, FILL: { sand: 1 }, SHOAL: { stone: 1 },
  PRESS_JUICE: { water: 1, food: 2 }, BREW_BEER: { water: 1, food: 3 }, BREW_COFFEE: { water: 1, beans: 2 } };

function tasksAdd(t) {
  t.id = _taskId++;
  t.progress = 0;
  t.need = t.need !== undefined ? t.need : (TASK_DEFAULT_NEED[t.type] || 0); // 兜底：漏设 need 的任务永不完工、占死名额
  t.born = world.time;   // 立项时间：任务老化防饥饿（越久越优先被领取）
  t.workers = new Set();
  if (t.type === "BUILD" || t.type === "FARM" || t.type === "PASTURE" ||
      t.type === "WELL" || t.type === "BREWERY" || t.type === "PRESS" || t.type === "ROASTERY" ||
      t.type === "BONFIRE" || t.type === "LIGHTHOUSE" || t.type === "WINDMILL" || t.type === "OBSERVATORY" ||
      t.type === "ACADEMY" || t.type === "MONUMENT" || t.type === "HOTSPRING" || t.type === "MUSEUM" || t.type === "MARKET") {
    t._origTile = tileAt(t.x, t.y);
    setTile(t.x, t.y, T.SITE); // 立项即圈地（记录原地面供冻结放弃还原，如沙滩灯塔工地）
  }
  // PARK 圈地（v0.5.0）：整个 bounding 铺 SITE 为工地；水面格登记进 waterCells（完工转浮台）
  if (t.type === "PARK") {
    t.waterCells = [];
    for (let y = t.y0; y <= t.y1; y++) for (let x = t.x0; x <= t.x1; x++) {
      const tt = tileAt(x, y);
      if (tt === T.WATER || tt === T.DEEP) t.waterCells.push(x + "," + y);
      setTile(x, y, T.SITE);
    }
  }
  tasks.list.push(t);
  _taskVer++;
  return t;
}

function tasksPending(type, excludeFrozen) {
  const out = [], list = tasks.list;
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    if (t.done) continue;
    if (type && t.type !== type) continue;
    if (excludeFrozen && (t.blockedCount || 0) >= 3) continue;
    out.push(t);
  }
  return out;
}

// 任务 → 职业偏好映射（DIG 按 res 区分伐木/采石；CAPTURE 鱼群归渔民、牲畜归猎人）
function taskJobPref(t) {
  switch (t.type) {
    case "FARM": return "FARM";
    case "BUILD": case "BRIDGE": case "FILL": case "SHOAL": case "DREDGE": case "PASTURE": case "PLANT": case "PLANT_BERRY": case "QUARRY": case "SANDPIT": case "EXCAV":
    case "WELL": case "BREWERY": case "PRESS": case "ROASTERY":
    case "GAZEBO": case "THEATER": case "ARENA": case "PARK": case "FERRIS": case "CAROUSEL": case "COASTER":
    case "BONFIRE": case "LIGHTHOUSE": case "WINDMILL": case "OBSERVATORY":
    case "ACADEMY": case "MONUMENT": case "HOTSPRING": case "MUSEUM": case "MARKET": case "MUSEUM": return "BUILD";
    case "SURVEY": return "EXPLORE";
    case "CAPTURE": return t.creature && t.creature.type === "fish" ? "FISH" : "HUNT";
    case "HUNT": return "HUNT";
    case "FISH": return "FISH";
    case "DIG": return t.res === "stone" ? "DIG_STONE" : "DIG_WOOD";
    default: return null;
  }
}

// 小人领取任务：职业匹配者优先（不锁死，防止没人干导致停摆）；
// 工程任务资源不足时跳过（小人转去做资源采集，不空转）；
// 先做"够得着"的（blockedCount 低者优先），再按距离取最近
// 同时间步活跃候选池：后期大量冻结任务（blockedCount≥3）与缺料工程驻留 tasks.list，
// 按 (time, _taskVer, length, wood, sand, stone) 预筛一次活跃子集，同帧多居民共享遍历，行为逐位等价
let _eligT = -1, _eligVer = -1, _eligLen = -1, _eligWood = -1, _eligSand = -1, _eligStone = -1;
const _eligTasks = [];

function tasksTake(agent) {
  const list = tasks.list;
  const nList = list.length;
  if (!nList) return null;
  const woodStock = jointStock("wood");
  const sandStock = jointStock("sand");
  const stoneStock = jointStock("stone");
  const now = world.time;
  if (now !== _eligT || _taskVer !== _eligVer || nList !== _eligLen || woodStock !== _eligWood || sandStock !== _eligSand || stoneStock !== _eligStone) {
    _eligT = now; _eligVer = _taskVer; _eligLen = nList; _eligWood = woodStock; _eligSand = sandStock; _eligStone = stoneStock;
    _eligTasks.length = 0;
    for (let i = 0; i < nList; i++) {
      const t = list[i];
      if (t.done || (t.blockedCount || 0) >= 3) continue;
      const tp = t.type;
      if (tp === "BRIDGE" && woodStock < 1) continue;
      if (tp === "FILL" && sandStock < 1) continue;
      if (tp === "SHOAL" && stoneStock < 1) continue;
      _eligTasks.push(t);
    }
  }
  const nElig = _eligTasks.length;
  if (!nElig) return null;
  const ax = Math.floor(agent.x), ay = Math.floor(agent.y);   // floor：负坐标段 |0 向零截断会错一行
  const myJob = JOBS[agent.job] ? JOBS[agent.job].task : null;
  const crisisWood = Math.max(0, 8 - woodStock) * 200;
  const thirsty = agent.thirst < 35;
  let best = null, bestScore = Infinity;
  for (let i = 0; i < nElig; i++) {
    const t = _eligTasks[i];
    if (t.done) continue;
    const bc = t.blockedCount || 0;
    if (bc >= 3) continue;
    const tp = t.type;
    const cap = (tp === "BUILD" || tp === "FARM") ? 2 : 4;
    if (t.workers.size >= cap) continue;
    if (tp === "PRESS_JUICE" || tp === "BREW_BEER" || tp === "BREW_COFFEE") {
      // 制作型任务：原料在所属城市库存（非联合库存），不足则跳过领取（领了也得挂起，提前跳过省工）
      const s = ownerSettle(t.x, t.y) || nearestSettlement(t.x, t.y);
      if (!s) continue;
      const st = ensureStock(s);
      if ((st.water || 0) < 1) continue;
      if (tp === "PRESS_JUICE" && (st.food || 0) < 2) continue;
      if (tp === "BREW_BEER" && (st.food || 0) < 3) continue;
      if (tp === "BREW_COFFEE" && (st.beans || 0) < 2) continue;
    }
    const d = Math.abs(t.x - ax) + Math.abs(t.y - ay);
    const pref = t._pref !== undefined ? t._pref : (t._pref = taskJobPref(t));
    const jobMatch = tp === "SURVEY" ? ((agent.job === "explorer" || agent.hobby === "explore") ? 1 : 0) : (myJob && pref === myJob ? 1 : 0);
    const age = now - (t.born !== undefined ? t.born : now);   // 任务老化：立项越久越优先，远任务不饿死
    const crisis = (tp === "DIG" && t.res === "wood") ? crisisWood : 0;
    const natl = tp === "BRIDGE" && t.corridor ? (t.corridor.bridgeKey ? 2800 : 1500) : 0;
    const thirstFetch = thirsty && tp === "FETCH_WATER" && d <= 30 ? -800 : 0;
    const score = bc * 100000 + d * 10 - jobMatch * 5000 - age * 3 - crisis - natl + thirstFetch;
    if (score < bestScore) { bestScore = score; best = t; }
  }
  if (best) grantTaskTool(best, agent);   // 成功领取 → 首次执行对应工作自动领取工具（v0.4.0）
  return best;
}

// ---- 背包工具（v0.4.0 冻结契约）----// 任务 → 对应工具：FISH→钓竿、DIG 伐木→斧头、DIG 其他（采石等）→镐、FARM→锄头、
// BUILD 及建造类（含 BRIDGE/FILL/DOCK 等工程）→锤子。DIG 的伐木判定与 taskJobPref 同口径
// （res==="stone" 为采石，其余含缺省视为伐木——走廊/扩区随手立项的 DIG 不带 res，多为清树）
function taskToolOf(t) {
  switch (t.type) {
    case "FISH": return "rod";
    case "FARM": return "hoe";
    case "DIG": return t.res === "stone" ? "pick" : "axe";
    case "DREDGE": case "SURVEY": return "pick";
    case "BUILD": case "PASTURE": case "PLANT": case "PLANT_BERRY": case "QUARRY": case "SANDPIT":
    case "EXCAV": case "WELL": case "BREWERY": case "PRESS": case "ROASTERY":
    case "GAZEBO": case "THEATER": case "ARENA": case "PARK": case "FERRIS": case "CAROUSEL": case "COASTER":
    case "BONFIRE": case "LIGHTHOUSE": case "WINDMILL": case "OBSERVATORY":
    case "ACADEMY": case "MONUMENT": case "HOTSPRING":
    case "BRIDGE": case "FILL": case "SHOAL": case "DOCK": return "hammer";
    default: return null;   // HUNT/GATHER/CAPTURE/FETCH_WATER 等徒手活不发工具
  }
}

const _TOOL_NAMES = { rod: "钓竿", axe: "斧头", pick: "镐头", hoe: "锄头", hammer: "锤子" };

// 搬运产出入包（冻结契约 v0.4.1）：资源（木/石/沙/粮/水）先进背包 haul 槽，回仓 deposit 再入库；
// 包满装不下的差额就地入库兜底（产出不蒸发）。返回实装入包数
function grantCarry(agent, res, amount) {
  const got = agent && agent.pack ? packAdd(agent.pack, res, amount, true) : 0;
  if (got < amount) {
    const s = ownerSettle(agent.x, agent.y) || nearestSettlement(agent.x, agent.y);
    if (s) ensureStock(s)[res] += (amount - got);
  }
  return got;
}

// 发放工具：永久持有无限耐久，重复领取不加（对应工作进度 ×1.2 的加成判定在 agent.doWork）。
// 钓竿是木作：扣联合木 1，库存不足也照发（工具是劳动资料，不该被库存卡死生产），只记不同日志
function grantTaskTool(t, agent) {
  const tool = taskToolOf(t);
  if (!tool) return;
  const p = agent.pack || (agent.pack = new Array(10).fill(null));
  if (packCount(p, tool) > 0) return;   // 已持有：永久工具不重复领取
  packAdd(p, tool, 1);                  // 入槽（非 haul；工具堆叠上限 ×1）
  if (tool === "rod") {
    const ok = jointStock("wood") >= 1;
    if (ok) jointConsume("wood", 1);
    logThrottled(`${agent.name} 从仓库取了一根钓竿${ok ? "" : "（联合木料不足，仍先行发放）"}。`, 30);
  } else {
    logThrottled(`${agent.name} 从仓库取了一把${_TOOL_NAMES[tool]}。`, 30);
  }
}

function tasksRelease(t, agent) {
  if (t) t.workers.delete(agent);
}

// 生成严格 4-连通的正交栈道点列（首点为 (x0,y0)，每步曼哈顿距离恒为 1，杜绝 45° 斜角断路）
function buildOrthoCorridorPts(x0, y0, x1, y1, maxSteps, vertFirst) {
  const pts = [{ x: x0, y: y0 }];
  const cap = maxSteps || 64;
  let cx = x0, cy = y0;
  const stepAxis = horiz => {
    if (horiz) {
      const sx = Math.sign(x1 - cx);
      while (cx !== x1 && pts.length <= cap) { cx += sx; pts.push({ x: cx, y: cy }); }
    } else {
      const sy = Math.sign(y1 - cy);
      while (cy !== y1 && pts.length <= cap) { cy += sy; pts.push({ x: cx, y: cy }); }
    }
  };
  if (vertFirst) { stepAxis(false); stepAxis(true); }
  else { stepAxis(true); stepAxis(false); }
  return pts;
}

// 同步跨海大桥工程进度与合龙纪事（v0.10.0）
function syncBridgeProgress(bridgeKey, reachedEnd) {
  if (!bridgeKey || !world.bridges || !world.bridges.length) return;
  const br = world.bridges.find(b => b.key === bridgeKey);
  if (!br || !br.pts) return;
  let built = 0, seaTotal = 0;
  for (let i = 0; i < br.pts.length; i++) {
    const p = br.pts[i], tt = tileAt(p.x, p.y);
    if (tt === T.BRIDGE) { built++; seaTotal++; }
    else if (tt === T.WATER || tt === T.DEEP || tt === T.VOID) seaTotal++;
  }
  br.built = built;
  if (seaTotal > (br.total || 0)) br.total = seaTotal;
  if (!br.done && (reachedEnd || ((br.total || 0) > 0 && built >= br.total))) {
    br.done = true;
    br.built = Math.max(br.built, br.total || built);
    br.builtAt = br.builtAt || world.time;
    logMsg(`长虹卧波！「${br.fromName || "此岸"}」与「${br.toName || "彼岸"}」跨海大桥全线合龙贯通，两岛自此陆路相连！`);
    if (typeof recordEpic === "function") recordEpic("first_bridge", "🌉", "首座跨海大桥合龙", `「${br.fromName || "此岸"}」与「${br.toName || "彼岸"}」飞桥贯通沧海。`, br.fromX, br.fromY);
    emit("bridge-done", { x: br.fromX, y: br.fromY });
  }
}

// 桥工接力：刚铺完上一节桥板的工匠若精力/饱食/木材充裕，直接接手紧邻的下一节桥板，省去长途折返
function _tryRelayBridgeWorker(nt, agent) {
  if (!nt || nt.type !== "BRIDGE" || !agent || agent.dead || agent.depressed || agent.sick) return;
  if (agent.thinkCd >= 1000 || agent.task || nt.workers.size > 0) return;
  if (agent.energy <= 24 || agent.hunger <= 30 || agent.thirst <= 30 || jointStock("wood") < 1) return;
  if (walkable(nt.x + 1, nt.y) || walkable(nt.x - 1, nt.y) || walkable(nt.x, nt.y + 1) || walkable(nt.x, nt.y - 1)) {
    agent.task = nt;
    nt.workers.add(agent);
    grantTaskTool(nt, agent);
  }
}

// 跨海走廊链式推进（v0.10.0）：支持 4-连通 pts 点列与旧版 {dx,dy,remain}，自动跨越海中沙洲/既有桥、
// 零 rand 确定性点亮未揭示海峡虚空、自动开凿对岸挡路林石并在贯通时宣告合龙
function advanceBridgeCorridor(corridor, fromX, fromY, agent) {
  if (!corridor) return null;
  let pts = corridor.pts, idx = corridor.idx || 0;
  const bridgeKey = corridor.bridgeKey || "";
  if (!pts) {
    const rem = corridor.remain || 0;
    if (rem <= 0) return null;
    const dx = corridor.dx || 0, dy = corridor.dy || 0;
    if (!dx && !dy) return null;
    const tx = fromX + dx * rem, ty = fromY + dy * rem;
    pts = buildOrthoCorridorPts(fromX, fromY, tx, ty, dx && dy ? rem * 2 : rem, Math.abs(dy) > Math.abs(dx));
    idx = 1;
  }
  while (idx < pts.length) {
    const p = pts[idx], nx = p.x, ny = p.y;
    if (tileAt(nx, ny) === T.VOID) {
      generateRegion(nx - 6, ny - 6, nx + 6, ny + 6, true, true, (x, y) => Math.hypot(x - nx, y - ny) <= 5.5);
    }
    const exist = tasks.list.find(k => !k.done && k.x === nx && k.y === ny);
    if (exist) {
      if (!exist.corridor) {
        exist.corridor = { pts, idx: idx + 1, bridgeKey, remain: Math.max(0, pts.length - idx - 1) };
      }
      if ((exist.blockedCount || 0) >= 3 &&
          (walkable(nx + 1, ny) || walkable(nx - 1, ny) || walkable(nx, ny + 1) || walkable(nx, ny - 1))) {
        exist.blockedCount = 0;
        bumpTaskVer();
      }
      return exist;
    }
    const tt = tileAt(nx, ny);
    if (walkable(nx, ny)) {
      idx++;
      continue;
    }
    const nextC = { pts, idx: idx + 1, bridgeKey, remain: Math.max(0, pts.length - idx - 1) };
    if (tt === T.WATER || tt === T.DEEP) {
      const nt = tasksAdd({ type: "BRIDGE", x: nx, y: ny, corridor: nextC });
      syncBridgeProgress(bridgeKey, false);
      _tryRelayBridgeWorker(nt, agent);
      return nt;
    }
    if (TILE_META[tt] && TILE_META[tt].diggable) {
      const nt = tasksAdd({ type: "DIG", x: nx, y: ny, res: tt === T.MOUNTAIN ? "stone" : "wood", corridor: nextC });
      syncBridgeProgress(bridgeKey, false);
      return nt;
    }
    if (idx >= pts.length - 2 && idx > 0) {
      const prev = pts[idx - 1];
      if (tileAt(prev.x, prev.y) === T.BRIDGE &&
          neighborsOf(prev.x, prev.y).some(q => walkable(q.x, q.y) && tileAt(q.x, q.y) !== T.BRIDGE)) {
        syncBridgeProgress(bridgeKey, true);
        return null;
      }
    }
    break;
  }
  if (idx >= pts.length) syncBridgeProgress(bridgeKey, true);
  return null;
}

function tasksFinish(t, agent, was) {
  t.done = true;
  _taskVer++;
  // 同任务的其他工人：引用清空 + 状态复位（否则他们对已完成任务继续施工——卡死/重复结算）
  for (const w of t.workers) {
    if (w.task === t) { w.task = null; w.onArrive = null; }
    if (w.state === "work") w.state = "idle";
  }
  t.workers.clear();
  const i = tasks.list.indexOf(t);
  if (i >= 0) tasks.list.splice(i, 1);

  // 改造完成会改变通行性，解锁附近被冻结的任务
  for (let j = 0; j < tasks.list.length; j++) {
    const k = tasks.list[j];
    if (Math.abs(k.x - t.x) + Math.abs(k.y - t.y) < 30) k.blockedCount = 0;
  }

  switch (t.type) {
    case "BUILD": {
      setTile(t.x, t.y, T.HOUSE);
      // 楼层：文明时代的高楼社区任务指定 3 层；城镇辖区 2 层小楼；其余平房
      const s = world.settlements.find(k => Math.abs(k.x - t.x) + Math.abs(k.y - t.y) <= SIM.SETTLEMENT_RADIUS);
      const floors = t.floors || (s ? (s.level >= 3 ? 3 : s.level >= 2 ? 2 : 1) : 1);
      world.houses.push({ x: t.x, y: t.y, floors });
      logMsg(`新居落成（${world.houses.length} 座房屋）。`);
      emit("build-done", { x: t.x, y: t.y });
      break;
    }
    case "FARM": {
      setTile(t.x, t.y, T.FARM);
      // crop 透传（"coffee"|undefined，undefined=普通粮田——消费方须容错缺省）
      world.farms.push({ x: t.x, y: t.y, grow: randRange(0, SIM.FARM_MATURITY * 0.5), crop: t.crop });
      logMsg(`开垦新农田（共 ${world.farms.length} 块）。`);
      emit("farm-done", { x: t.x, y: t.y });
      break;
    }
    case "DIG": {
      setTile(t.x, t.y, T.GRASS);
      if (t.corridor) advanceBridgeCorridor(t.corridor, t.x, t.y, null);
      // 产出由工人背包搬运回仓：伐木得木材、采石得石材（was 由 workTile 传入——完工后 tile 已改写，不能重读）
      if (was === T.TREE) { grantCarry(agent, "wood", 6); return null; }
      if (was === T.BAMBOO) { grantCarry(agent, "wood", 4); return null; }   // 竹林：快木材（工时短产出略薄）
      if (was === T.MOUNTAIN) { grantCarry(agent, "stone", 7); return null; }
      break;
    }
    case "FILL": {
      const s = nearestSettlement(t.x, t.y);
      if (s) ensureStock(s).sand += 2;   // 挖海泥回填，就地结算
      setTile(t.x, t.y, T.SAND);
      // 该格原有鱼群被填：移除鱼群实体与库存
      const fk = t.x + "," + t.y;
      if (world.fishStock.has(fk)) {
        world.fishStock.delete(fk);
        for (let i = creatures.length - 1; i >= 0; i--) {
          const c = creatures[i];
          if (c.type === "fish" && Math.hypot(c.x - t.x - 0.5, c.y - t.y - 0.5) < 1.5) {
            const refuge = findSpot(Math.round(c.x), Math.round(c.y), 2, 8, T.WATER);
            if (refuge) { c.x = refuge.x + 0.5; c.y = refuge.y + 0.5; }
            else creatures.splice(i, 1);
          }
        }
      }
      break;
    }
    case "BRIDGE": {
      setTile(t.x, t.y, T.BRIDGE);
      logThrottled("工匠们在海峡上架起了木桥。", 30);
      if (t.corridor) {
        advanceBridgeCorridor(t.corridor, t.x, t.y, agent);
      } else if (typeof bridgeInfoAt === "function") {
        const bi = bridgeInfoAt(t.x, t.y);
        if (bi) syncBridgeProgress(bi.key, false);
      }
      break;
    }
    case "PLANT": {
      setTile(t.x, t.y, T.TREE);   // 种树：木材可持续再生
      logThrottled("居民种下了新的树苗，森林会慢慢长回来。", 30);
      break;
    }
    case "PLANT_BERRY": {
      // 种浆果：从现有丛采种培育新丛（果量 1 份起步，随时间再生到 3）
      setTile(t.x, t.y, T.BERRY);
      world.berryStock.set(t.x + "," + t.y, 1);
      logThrottled("居民培育了新的浆果丛，来年就有源源不断的果子。", 30);
      break;
    }
    case "FISH": {
      // 珍稀渔获（v0.5.0）：鱼点旁有 rare+fishJoy 物种 → 消耗一条，丰厚渔获 + 巨大喜悦 + 纪事
      let rare = null;
      for (const c of creatures) {
        const rm = CREATURE_META[c.type];
        if (!c.dead && rm.rare && rm.fishJoy &&
            Math.hypot(c.x - (t.fishX + 0.5), c.y - (t.fishY + 0.5)) < 1.5) { rare = c; break; }
      }
      if (rare && agent) {
        rare.dead = true;
        rare.deathReason = "被钓起";
        grantCarry(agent, "food", 8);
        agent.mood = Math.min(100, (agent.mood || 0) + CREATURE_META[rare.type].fishJoy);
        logMsg(`${agent.name} 钓到了珍稀的${CREATURE_META[rare.type].name}！这足以炫耀好些天。`);
        return null;
      }
      if (catchFish(t.fishX, t.fishY)) { grantCarry(agent, "food", 4); return null; }
      break;
    }
    case "GATHER": {
      // 采集：浆果/果树 → 粮；沙滩 → 沙土；蘑菇 → 一次性采粮（tile 变回草地，v0.5.0）
      if (t.res === "sand") { grantCarry(agent, "sand", 3); return null; }
      if (tileAt(t.x, t.y) === T.MUSHROOM) {
        setTile(t.x, t.y, T.GRASS);
        if (world.mushrooms) world.mushrooms.delete(t.x + "," + t.y);
        grantCarry(agent, "food", 2);
        return null;
      }
      if (gatherBerry(t.x, t.y)) { grantCarry(agent, "food", SIM.GATHER_YIELD); return null; }
      break;
    }
    case "HUNT": {
      // 狩猎：猎物从世界移除，肉由猎手背包搬运回仓；同时撤销绑同一猎物的捕获任务
      const c = t.creature;
      if (c && !c.dead) {
        c.dead = true;
        c.deathReason = "被狩猎";
        for (let i = tasks.list.length - 1; i >= 0; i--) {
          const k = tasks.list[i];
          if (k !== t && k.creature === c && !k.done) {
            for (const w of k.workers) { if (w.task === k) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
            tasks.list.splice(i, 1);
          }
        }
        grantCarry(agent, "food", huntReward(c));
        return null;
      }
      break;
    }
    case "PASTURE": {
      setTile(t.x, t.y, T.PASTURE);
      // 自动圈地：牧场四周立起围栏，圈养的牲畜从此只能在栏内活动
      // v0.5.3：环上必留一道门（T.GATE 可走）——牲畜可以自己出门在附近溜达，不必全程圈死；
      // 门优先取南侧正中，该格不可圈（水/建筑等）则取第一个可圈格，保证有环就有门
      const ring = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const tt = tileAt(t.x + dx, t.y + dy);
        if (tt === T.GRASS || tt === T.SAND) ring.push([dx, dy]);
      }
      const gate = ring.find(([dx, dy]) => dx === 0 && dy === 1) ||
                   ring.find(([dx, dy]) => dx === 0 || dy === 0) ||   // 门放在正交向（对角开门太怪）
                   ring[0] || null;
      for (const [dx, dy] of ring) {
        const isGate = gate && dx === gate[0] && dy === gate[1];
        setTile(t.x + dx, t.y + dy, isGate ? T.GATE : T.FENCE);
      }
      world.pastures.push({ x: t.x, y: t.y });
      logMsg(`新的牧场建成了，围栏圈地留了道门——牲畜偶尔会自己出门溜达。`);
      emit("farm-done", { x: t.x, y: t.y });
      break;
    }
    case "QUARRY": {
      setTile(t.x, t.y, T.QUARRY);
      world.quarries.push({ x: t.x, y: t.y });
      logMsg(`采石场在洞穴旁建成，石材将源源不断。`);
      emit("build-done", { x: t.x, y: t.y });
      break;
    }
    case "SANDPIT": {
      setTile(t.x, t.y, T.SANDPIT);
      world.sandpits.push({ x: t.x, y: t.y });
      logMsg(`河滩沙场开工，沙土供给稳定了。`);
      emit("build-done", { x: t.x, y: t.y });
      break;
    }
    case "DOCK": {
      setTile(t.x, t.y, T.DOCK);
      world.docks.push({ x: t.x, y: t.y });
      logMsg(`码头建成，航海家们开始筹划远航。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "WELL": {
      // 水井落成（tile 常量由 config 契约提供，falsy 容错防集成期半成品崩溃）
      if (T.WELL !== undefined) setTile(t.x, t.y, T.WELL);
      logMsg(`水井落成，清冽的井水近在眼前。`);
      emit("build-done", { x: t.x, y: t.y });
      break;
    }
    case "BREWERY": {
      if (T.BREWERY !== undefined) setTile(t.x, t.y, T.BREWERY);
      logMsg(`酒坊落成，粮谷将在这里酿成醉人的麦酒。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "PRESS": {
      if (T.PRESS !== undefined) setTile(t.x, t.y, T.PRESS);
      logMsg(`压榨坊落成，鲜果将在这里榨成清甜的果汁。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "ROASTERY": {
      if (T.ROASTERY !== undefined) setTile(t.x, t.y, T.ROASTERY);
      logMsg(`烘焙坊落成，咖啡豆的焦香将唤醒小镇的清晨。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "GAZEBO": {
      setTile(t.x, t.y, T.PAVILION);
      logMsg(`凉亭落成，路过的居民可以在此歇脚乘凉。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "THEATER": {
      setTile(t.x, t.y, T.THEATER);
      logMsg(`戏台搭好了，锣鼓一响全城都热闹。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "ARENA": {
      setTile(t.x, t.y, T.ARENA);
      logMsg(`斗兽场建成，勇者们有了展示胆识的舞台。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "PARK": {
      // 游乐园开园（v0.5.0）：水面格转浮台 PIER，其余工地格还原草地，门楼落成，注册进 world.parks
      for (const k of (t.waterCells || [])) {
        const [px, py] = k.split(",").map(Number);
        setTile(px, py, T.PIER);
      }
      for (let y = t.y0; y <= t.y1; y++) for (let x = t.x0; x <= t.x1; x++) {
        if (tileAt(x, y) === T.SITE) setTile(x, y, T.GRASS);
      }
      setTile(t.gx, t.gy, T.PARK_GATE);
      world.parks.push({ x: t.gx, y: t.gy, x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, water: !!t.water });
      logMsg(`游乐园开园了！摩天轮与旋转木马即将立起，全城都盼着开玩。`);
      emit("build-done", { x: t.gx, y: t.gy, wonder: true });
      break;
    }
    case "FERRIS": {
      setTile(t.x, t.y, T.FERRIS);
      logMsg(`摩天轮立起来了，坐在最高格能看到整片群岛。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "CAROUSEL": {
      setTile(t.x, t.y, T.CAROUSEL);
      logThrottled(`旋转木马转起来了，音乐盒的旋律飘出很远。`, 30);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "COASTER": {
      setTile(t.x, t.y, T.COASTER);
      logThrottled(`过山车铺完了最后一截轨道，尖叫声即将响彻园区。`, 30);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "BONFIRE": {
      setTile(t.x, t.y, T.BONFIRE);
      if (!world.bonfires.some(b => b.x === t.x && b.y === t.y)) world.bonfires.push({ x: t.x, y: t.y });
      logMsg(`篝火广场燃起温暖的火光，夜晚归来的居民有了围炉夜话的去处。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "LIGHTHOUSE": {
      setTile(t.x, t.y, T.LIGHTHOUSE);
      if (!world.lighthouses.some(b => b.x === t.x && b.y === t.y)) world.lighthouses.push({ x: t.x, y: t.y });
      logMsg(`海岸灯塔高耸入云，旋转的光束为近海船队照亮航道！`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "WINDMILL": {
      setTile(t.x, t.y, T.WINDMILL);
      if (!world.windmills.some(b => b.x === t.x && b.y === t.y)) world.windmills.push({ x: t.x, y: t.y });
      logMsg(`风车磨坊迎风转动，周边的农田灌溉与碾谷效率大幅提升。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "OBSERVATORY": {
      setTile(t.x, t.y, T.OBSERVATORY);
      if (!world.observatories.some(b => b.x === t.x && b.y === t.y)) world.observatories.push({ x: t.x, y: t.y });
      logMsg(`奇观「星象台」落成！居民仰望群星，探险视野与观星喜悦迈入新境界。`);
      if (typeof recordEpic === "function") recordEpic("first_obs", "🔭", "奇观星象台落成", "群岛仰望星空，探险视野与天象感悟迈入新境。", t.x, t.y);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "ACADEMY": {
      setTile(t.x, t.y, T.ACADEMY);
      if (!world.academies.some(b => b.x === t.x && b.y === t.y)) world.academies.push({ x: t.x, y: t.y });
      const sc = ownerSettle(t.x, t.y);
      logMsg(`书声琅琅！「${sc ? sc.name : "城邦"}」建成学堂，百工技艺与少年启蒙皆获传承。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "MONUMENT": {
      setTile(t.x, t.y, T.MONUMENT);
      const sc = ownerSettle(t.x, t.y);
      const cname = sc ? sc.name : "群岛";
      const title = world.era >= 4 ? `「${cname}」黄金盛世丰碑`
        : (world.tradeCount || 0) >= 3 ? `「${cname}」四海通商纪功碑`
        : (world.interBridges && world.interBridges.size > 0) ? `「${cname}」连岛通衢纪功碑`
        : world.docks.length > 0 ? `「${cname}」扬帆拓海纪功碑`
        : `「${cname}」开埠兴邦纪念碑`;
      if (!world.monuments.some(b => b.x === t.x && b.y === t.y)) {
        world.monuments.push({ x: t.x, y: t.y, city: cname, title, builtAt: world.time });
      }
      logMsg(`${title}巍然耸立，铭刻先民筚路蓝缕之功！`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "MARKET": {
      setTile(t.x, t.y, T.MARKET);
      if (!world.markets) world.markets = [];
      const sc = ownerSettle(t.x, t.y);
      const cname = sc ? sc.name : "城镇";
      if (!world.markets.some(m => m.x === t.x && m.y === t.y)) {
        world.markets.push({ x: t.x, y: t.y, city: cname, builtAt: world.time });
      }
      logMsg(`市列珠玑！「${cname}」建成四海奇珍市集，商贾云集、百货互通有无！`);
      if (typeof recordEpic === "function") recordEpic("first_market", "🏮", "四海奇珍市集开市", `「${cname}」建立首座奇珍市集，城际商贸愈发繁盛。`, t.x, t.y);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "MUSEUM": {
      setTile(t.x, t.y, T.MUSEUM);
      if (!world.museums) world.museums = [];
      const sc = ownerSettle(t.x, t.y);
      const cname = sc ? sc.name : "主城";
      if (!world.museums.some(m => m.x === t.x && m.y === t.y)) {
        world.museums.push({ x: t.x, y: t.y, city: cname, builtAt: world.time });
      }
      let newlyHoused = 0;
      for (const r of (world.relics || [])) {
        if (!r.housed) { r.housed = true; r.museumCity = cname; newlyHoused++; }
      }
      logMsg(newlyHoused > 0
        ? `鎏金飞檐！「${cname}」建成文明藏品阁，先期出土的 ${newlyHoused} 件上古奇珍正式入阁奉藏，福祉泽被全境！`
        : `鎏金飞檐！「${cname}」落成文明藏品阁，静候探险家自远洋与深山迎回上古遗珍。`);
      if (typeof recordEpic === "function") recordEpic("first_museum", "🏛", "文明藏品阁落成", `「${cname}」立起鎏金重檐藏品阁，奉藏千古遗珍。`, t.x, t.y);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "SURVEY": {
      if (!world.ruins) world.ruins = [];
      if (!world.relics) world.relics = [];
      let ruin = (typeof ruinAt === "function" && ruinAt(t.x, t.y)) || null;
      if (!ruin && typeof registerRuin === "function") ruin = registerRuin(t.x, t.y, "秘境古迹", false);
      if (!ruin) break;
      world.surveyCount = (world.surveyCount || 0) + 1;
      ruin.strata = (ruin.strata || 0) + 1;
      ruin.lastSurveyAt = world.time;
      const aname = agent ? agent.name : "探险家";
      if (!ruin.discoverer) ruin.discoverer = aname;
      const unfound = (typeof RELIC_CATALOG !== "undefined" ? RELIC_CATALOG : []).filter(rc => !world.relics.some(er => er.id === rc.id));
      if (!ruin.surveyed && unfound.length > 0) {
        ruin.surveyed = true;
        ruin.foundAt = world.time;
        const pickIdx = (hash2(t.x * 173 + world.relics.length * 37, t.y * 293 + 11) * unfound.length) | 0;
        const meta = unfound[Math.max(0, Math.min(unfound.length - 1, pickIdx))];
        let nearMus = null, bestMd = Infinity;
        for (const m of (world.museums || [])) {
          const md = Math.abs(m.x - t.x) + Math.abs(m.y - t.y);
          if (md < bestMd) { bestMd = md; nearMus = m; }
        }
        const housed = !!nearMus;
        const museumCity = nearMus ? nearMus.city : null;
        const rec = {
          id: meta.id, name: meta.name, icon: meta.icon, eraTag: meta.eraTag,
          bonusKey: meta.bonusKey, lore: meta.lore, blessing: meta.blessing,
          finder: aname, ruinName: ruin.name, ruinX: ruin.x, ruinY: ruin.y,
          foundAt: world.time, housed, museumCity,
        };
        world.relics.push(rec);
        ruin.relicId = meta.id;
        if (agent) {
          agent.relicsFound = (agent.relicsFound || 0) + 1;
          agent.mood = 100;
          agent.skill = Math.min(1, (agent.skill || 0) + 0.18);
        }
        logMsg(`考古奇遇！${aname} 在${ruin.origin}「${ruin.name}」发掘出${meta.eraTag}至宝【${meta.icon}${meta.name}】${housed ? `，已迎入「${museumCity}」文明藏品阁奉藏` : "，待文明藏品阁建成后即可入阁陈列"}！`);
        if (typeof recordEpic === "function") recordEpic("relic_" + meta.id, meta.icon, "出土至宝「" + meta.name + "」", `${aname} 在「${ruin.name}」发掘出${meta.eraTag}奇珍。`, ruin.x, ruin.y);
        emit("relic-found", rec);
      } else {
        ruin.surveyed = true;
        if (!ruin.foundAt) ruin.foundAt = world.time;
        const roll = (hash2(t.x * 97 + ruin.strata * 53, t.y * 191 + 7) * 4) | 0;
        const sc = ownerSettle(t.x, t.y) || nearestSettlement(t.x, t.y);
        if (roll === 0) {
          if (agent) {
            agent.skill = Math.min(1, (agent.skill || 0) + 0.26);
            agent.mood = 100;
          }
          logMsg(`考古奇遇！${aname} 在「${ruin.name}」深层破译上古百工碑铭，豁然顿悟、技艺大进！`);
        } else if (roll === 1) {
          if (agent) {
            agent.hunger = 100; agent.thirst = 100; agent.energy = 100; agent.mood = 100;
            agent.cheerT = Math.max(agent.cheerT || 0, 220);
            grantCarry(agent, "food", 6);
          }
          logMsg(`考古奇遇！${aname} 在「${ruin.name}」秘窟饮下千年灵泉甘露，疲乏尽消并采得古灵果归仓！`);
          return null;
        } else if (roll === 2 && sc) {
          const stk = ensureStock(sc);
          stk.stone += 10; stk.wood += 10; stk.food += 12;
          jointStockDirty();
          logMsg(`考古奇遇！${aname} 开启「${ruin.name}」尘封古仓，大批良材与精石运抵「${sc.name}」！`);
        } else {
          const mythPool = ["qilin", "nine_tailed_fox", "phoenix"];
          const mk = mythPool[(hash2(t.x + 31, t.y + ruin.strata * 17) * mythPool.length) | 0];
          const liveM = creatures.filter(c => !c.dead && c.type === mk).length;
          const capM = (SIM.SPECIES_CAP && SIM.SPECIES_CAP[mk]) || 3;
          const sp = neighborsOf(t.x, t.y).find(q => walkable(q.x, q.y));
          if (sp && liveM < capM) {
            spawnCreature(sp.x, sp.y, mk);
            logMsg(`考古奇遇！「${ruin.name}」古祭坛霞光共鸣，引来瑞兽${CREATURE_META[mk] ? CREATURE_META[mk].name : mk}降临秘境！`);
            emit("mythic", { x: sp.x, y: sp.y, type: mk });
          } else {
            if (agent) { agent.mood = 100; agent.skill = Math.min(1, (agent.skill || 0) + 0.16); }
            logMsg(`考古奇遇！${aname} 拓印「${ruin.name}」残卷星图，满怀喜悦而归。`);
          }
        }
      }
      break;
    }
    case "HOTSPRING": {
      setTile(t.x, t.y, T.HOTSPRING);
      if (!world.hotsprings) world.hotsprings = [];
      if (!world.hotsprings.some(b => b.x === t.x && b.y === t.y)) world.hotsprings.push({ x: t.x, y: t.y });
      const sc = ownerSettle(t.x, t.y);
      logMsg(`汤泉氤氲！「${sc ? sc.name : "山麓"}」开辟出山麓露天温泉，居民疲乏与冬寒自此有处消解。`);
      emit("build-done", { x: t.x, y: t.y, wonder: true });
      break;
    }
    case "FETCH_WATER": {
      // 打水：完成者背包驮水回仓（haul 槽，deposit 入所属城市 water 字段）；
      // 一趟 5 桶跨两格驮（3+2，低衰减口径下一次直饮约抵 5 桶，库存才攒得起来，酿造链才有原料）
      grantCarry(agent, "water", 5);
      return null;
    }
    case "PRESS_JUICE": case "BREW_BEER": case "BREW_COFFEE": {
      // 制作：原料从所属城市库存扣除（与 tasksTake 领取过滤双处生效；不足时钳到 0 防负库存），
      // 产出直接入库不走搬运（ownerSettle 无主则最近聚落兜底，参照 FILL 就地结算写法）
      const s = ownerSettle(t.x, t.y) || nearestSettlement(t.x, t.y);
      const cost = TASK_RESOURCE_COST[t.type];
      if (s && cost) {
        const st = ensureStock(s);
        for (const k of Object.keys(cost)) st[k] = Math.max(0, (st[k] || 0) - cost[k]);
        const out = t.type === "PRESS_JUICE" ? "juice" : t.type === "BREW_BEER" ? "beer" : "coffee";
        st[out] = (st[out] || 0) + 1;
        logThrottled(t.type === "PRESS_JUICE" ? "压榨坊榨出了新鲜的果汁。"
          : t.type === "BREW_BEER" ? "酒坊酿出了一桶麦酒。" : "烘焙坊烘出了新一批咖啡。", 30);
      }
      break;
    }
    case "EXCAV": {
      // 挖塘：陆格挖成水（灌溉/养鱼的人工水域，显示为池塘）
      setTile(t.x, t.y, T.WATER);
      world.ponds.add(t.x + "," + t.y);
      _lastPond = { x: t.x, y: t.y };   // 连击记忆：下一个塘默认贴着这个挖
      logThrottled("居民挖出了新的水塘，水波在塘里荡开。", 30);
      emit("pond-done", { x: t.x, y: t.y });
      break;
    }
    case "SHOAL": {
      // 抛石筑浅（v0.13.0 人为深海→浅海）：近岸深海投石垫高为琉璃浅滩，可引鱼群聚集或供后续造陆
      if (tileAt(t.x, t.y) === T.DEEP) {
        setTile(t.x, t.y, T.WATER);
        world.humanShoalCount = (world.humanShoalCount || 0) + 1;
        if (hash2(t.x + 19, t.y + 83) < 0.35) world.fishStock.set(t.x + "," + t.y, 3);
        if (typeof recordSeaFlash === "function") recordSeaFlash(t.x, t.y, "shoal");
        logThrottled("工匠们抛石填渊，将一处近岸深海垫筑为碧波浅滩。", 25);
      }
      break;
    }
    case "DREDGE": {
      // 疏浚航道（v0.13.0 人为浅海→深海）：外港浅滩挖深为深海良港航槽，并产出海沙回仓
      if (tileAt(t.x, t.y) === T.WATER && !world.ponds.has(t.x + "," + t.y)) {
        const fk = t.x + "," + t.y;
        if (world.fishStock.has(fk)) {
          world.fishStock.delete(fk);
          for (let fi = creatures.length - 1; fi >= 0; fi--) {
            const c = creatures[fi];
            if (c.type === "fish" && !c.pasture && Math.hypot(c.x - t.x - 0.5, c.y - t.y - 0.5) < 1.5) {
              const refuge = findSpot(Math.round(c.x), Math.round(c.y), 1, 8, T.WATER);
              if (refuge) { c.x = refuge.x + 0.5; c.y = refuge.y + 0.5; }
              else creatures.splice(fi, 1);
            }
          }
        }
        setTile(t.x, t.y, T.DEEP);
        world.humanDredgeCount = (world.humanDredgeCount || 0) + 1;
        if (typeof recordSeaFlash === "function") recordSeaFlash(t.x, t.y, "dredge");
        logThrottled("工匠们疏浚近岸浅滩，辟出深水航槽并淘得丰厚海沙。", 25);
        grantCarry(agent, "sand", 3);
        return null;
      }
      break;
    }
    case "CAPTURE": {
      // 捕获：把野生牲畜安置进牧场；鱼群圈进水域渔场（t.dest 指定时运往该处圈养，否则原地）
      const c = t.creature;
      if (c && !c.dead && c.isWild()) {
        const dest = t.dest || t.pasture;
        c.pasture = { x: dest.x, y: dest.y };
        c.x = dest.x + 0.5; c.y = dest.y + 0.5;
        if (c.type === "fish") {
          world.fishStock.delete(dest.x + "," + dest.y);   // 圈养后走渔场产出，不再作野生钓点
          world.fishStock.delete(t.pasture.x + "," + t.pasture.y);
          logThrottled(t.dest ? "渔人把鱼苗挑到了新挖的水塘里放养。" : "渔人把鱼群圈进了水上渔场，渔场将定期供给鲜鱼。", 25);
        } else {
          logThrottled("牧民把新的牲畜赶进了牧场。", 25);
        }
      }
      break;
    }
  }
}


"use strict";
// ============ 动物实体：牛 / 羊 / 狗 ============
// 牛羊：野生兽群游荡，可狩猎（HUNT）；城邦时代后可捕获圈养（牧场产粮+繁殖）
// 狗：聚落伙伴，跟随最近的小人，主人狩猎时在旁助阵（围堵猎物）

const CREATURE_META = {
  cow:   { name: "牛",   yield: 8, speed: 0.55, flee: 1.1,  size: 1.0,  habitat: "grass",  hunt: true },
  goat:  { name: "羊",   yield: 5, speed: 0.7,  flee: 1.25, size: 0.8,  habitat: "grass",  hunt: true },
  deer:  { name: "鹿",   yield: 4, speed: 1.3,  flee: 1.7,  size: 0.85, habitat: "grass",  hunt: true },
  boar:  { name: "野猪", yield: 6, speed: 0.9,  flee: 1.0,  size: 0.9,  habitat: "forest", hunt: true },
  dog:   { name: "狗",   yield: 0, speed: 2.2,  flee: 0,    size: 0.55, habitat: "grass",  hunt: false, tamable: true, tameJoy: 15 },
  wolf:  { name: "狼",   yield: 0, speed: 1.2,  flee: 0,    size: 0.7,  habitat: "forest", hunt: false, predates: "goat" },
  fish:  { name: "鱼群", yield: 0, speed: 0.8,  flee: 0,    size: 0.5,  habitat: "water",  hunt: false, school: 4 },
  turtle:{ name: "海龟", yield: 0, speed: 0.25, flee: 0,    size: 0.6,  habitat: "water",  hunt: false },
  whale: { name: "鲸",   yield: 0, speed: 0.6,  flee: 0,    size: 2.6,  habitat: "deep",   hunt: false },
  bird:  { name: "鸟",   yield: 0, speed: 2.5,  flee: 0,    size: 0.3,  habitat: "air",    hunt: false, flier: true },
  // ---- 物种扩充（v0.5.0）----
  rabbit:  { name: "兔",     yield: 2, speed: 1.7,  flee: 2.0,  size: 0.4,  habitat: "grass",  hunt: true },
  fox:     { name: "狐",     yield: 3, speed: 1.5,  flee: 1.9,  size: 0.6,  habitat: "forest", hunt: true },
  bear:    { name: "熊",     yield: 10, speed: 0.85, flee: 0.7, size: 1.2,  habitat: "forest", hunt: true },
  horse:   { name: "马",     yield: 0, speed: 1.3,  flee: 1.7,  size: 1.1,  habitat: "grass",  hunt: false, tamable: true, tameJoy: 20 },
  penguin: { name: "企鹅",   yield: 0, speed: 0.45, flee: 0.8,  size: 0.45, habitat: "sand",   hunt: false },
  crab:    { name: "蟹",     yield: 1, speed: 0.5,  flee: 0.9,  size: 0.3,  habitat: "sand",   hunt: true },
  dolphin: { name: "海豚",   yield: 0, speed: 2.2,  flee: 0,    size: 0.9,  habitat: "water",  hunt: false },
  shark:   { name: "鲨",     yield: 0, speed: 1.2,  flee: 0,    size: 1.7,  habitat: "deep",   hunt: false },
  unicorn: { name: "独角兽", yield: 0, speed: 1.6,  flee: 1.5,  size: 0.95, habitat: "grass",  hunt: false, tamable: true, tameJoy: 25, rare: true, lore: "踏露而行的雪白灵驹，额生流金螺旋圣角", blessing: "圣洁灵韵：认主时赐予驯服者 +25 喜悦" },
  moonfish:{ name: "月光鱼", yield: 0, speed: 0.7,  flee: 0,    size: 0.48, habitat: "deep",   hunt: false, rare: true, fishJoy: 25, lore: "汲取深海月华的幽蓝奇鱼，夜海游弋如流萤" },
  koi:     { name: "锦鲤",   yield: 0, speed: 0.9,  flee: 0,    size: 0.45, habitat: "water",  hunt: false, rare: true, fishJoy: 15, lore: "红白相映的金尾瑞鱼，寓意连年丰饶" },
  phoenix: { name: "凤凰",   yield: 0, speed: 2.4,  flee: 0,    size: 0.95, habitat: "air",    hunt: false, flier: true, rare: true, mythic: true, lore: "丹穴山浴火神鸟，五彩羽尾垂曳金辉，非梧桐不栖", blessing: "丹凤朝阳：掠过之处居民心怀欣喜（+0.35/s）" },
  fairy:   { name: "小仙龙", yield: 0, speed: 2.6,  flee: 0,    size: 0.55, habitat: "air",    hunt: false, flier: true, rare: true, lore: "林间晨雾孕育的翠翼微龙，振翅洒落星辉" },
  mermaid: { name: "人鱼",   yield: 0, speed: 0.6,  flee: 0,    size: 0.75, habitat: "water",  hunt: false, rare: true, mythic: true, lore: "南海鲛人，泣泪成珠，常于珊瑚浅湾抚歌伴航", blessing: "鲛歌伴航：浅湾歌声抚慰过往渔民与水手心境" },
  // ---- v0.15.0 自然珍禽异兽与山海神兽录 ----
  crane:   { name: "丹顶鹤", yield: 0, speed: 2.1,  flee: 0,    size: 0.58, habitat: "air",    hunt: false, flier: true, lore: "雪羽朱冠的云间仙禽，常伴松竹清泉翩然起舞" },
  panda:   { name: "食铁兽", yield: 0, speed: 0.65, flee: 0.5,  size: 0.95, habitat: "forest", hunt: false, tamable: true, tameJoy: 22, lore: "隐居翠竹深林的黑白憨兽，古称食铁，性情温厚可亲" },
  alpaca:  { name: "羊驼",   yield: 0, speed: 0.85, flee: 1.2,  size: 0.88, habitat: "grass",  hunt: false, tamable: true, tameJoy: 18, lore: "披覆蓬松云绒的高地灵兽，步态悠然讨人喜爱" },
  otter:   { name: "水獭",   yield: 0, speed: 1.25, flee: 1.1,  size: 0.50, habitat: "water",  hunt: false, lore: "嬉游浅湾礁石间的灵巧水兽，常仰浮水面抱贝而食" },
  azure_dragon:    { name: "青龙",     yield: 0, speed: 2.3,  flee: 0,   size: 1.35, habitat: "air",    hunt: false, flier: true, rare: true, mythic: true, lore: "东方苍龙，角似鹿、鳞若翠玉，乘云气御阴阳而泽被苍生", blessing: "行云布雨：14 格内旱田免水源润泽且生长 ×1.25 · 居民心情 +0.45/s" },
  qilin:           { name: "麒麟",     yield: 0, speed: 1.5,  flee: 1.1, size: 1.08, habitat: "grass",  hunt: false, tamable: true, tameJoy: 40, rare: true, mythic: true, lore: "含仁怀义之瑞兽，金鳞翠鬃，步履生莲而不折生草", blessing: "仁瑞安康：10 格内居民心情 +0.5/s · 精力 +0.6/s · 消融抑郁" },
  kunpeng:         { name: "鲲鹏",     yield: 0, speed: 0.85, flee: 0,   size: 3.1,  habitat: "deep",   hunt: false, rare: true, mythic: true, lore: "北冥有鱼其名为鲲，背若垂天星海，翼展激起千里顺风洋流", blessing: "扶摇护航：24 格海域内船速 ×1.22 · 远航补给消耗 ×0.75" },
  nine_tailed_fox: { name: "九尾灵狐", yield: 0, speed: 1.55, flee: 1.3, size: 0.88, habitat: "forest", hunt: false, tamable: true, tameJoy: 35, rare: true, mythic: true, lore: "青丘神兽，雪毛绯耳、九尾流苏如月华，通晓百工巧思", blessing: "青丘启智：10 格内百工技艺成长 ×1.35 · 居民心情 +0.38/s" },
  xuanwu:          { name: "玄武",     yield: 0, speed: 0.35, flee: 0,   size: 1.38, habitat: "water",  hunt: false, rare: true, mythic: true, lore: "北海灵岳神龟，甲镌古篆、背负灵蛇松影，镇守岛礁潮汐", blessing: "镇海丰渔：游弋之处自动滋养丰沛近海鱼群" },
};

// 栖息地判定（v0.10.0 预编译查表加速：长跑约 176 万次/8000 步高频调用，O(1) 定长数组直读替代字符串分支）
const _HAB_LUTS = (() => {
  const mk = tiles => { const a = new Uint8Array(64); for (const t of tiles) a[t] = 1; return a; };
  const air = new Uint8Array(64); air.fill(1);
  return {
    water:  mk([T.WATER]),
    deep:   mk([T.DEEP, T.WATER]),
    forest: mk([T.GRASS, T.TREE]),
    sand:   mk([T.SAND]),
    air,
    grass:  mk([T.GRASS, T.SAND]),
  };
})();
for (const k of Object.keys(CREATURE_META)) {
  CREATURE_META[k]._habLut = _HAB_LUTS[CREATURE_META[k].habitat] || _HAB_LUTS.grass;
}
function habitatOk(c, x, y) {
  const t = tileAt(x, y);
  const meta = CREATURE_META[c.type];
  if (meta && meta._habLut && t >= 0 && t < 64) return meta._habLut[t] === 1;
  switch (meta && meta.habitat) {
    case "water":  return t === T.WATER;
    case "deep":   return t === T.DEEP || t === T.WATER;
    case "forest": return t === T.GRASS || t === T.TREE;
    case "sand":   return t === T.SAND;
    case "air":    return true;
    default:       return t === T.GRASS || t === T.SAND;
  }
}

// 圈养动物通行判定（v0.6.8）：栖息地 + 门 + 栏内；非圈养生物即 habitatOk（野生语义零改动）
// （严格布尔收口：假分支短路可能透出 undefined/falsy 链——单元探针与后续调用方都值得恒定布尔契约）
function pasturePassable(c, x, y) {
  if (habitatOk(c, x, y)) return true;
  return !!(c.pasture && (tileAt(x, y) === T.GATE || tileAt(x, y) === T.PASTURE));
}

// 育龄判定（v0.6.2）：幼年（<stages[0]）不能生、老年（≥stages[2]）停育；无寿命表物种兜底不限
function breedAgeOk(c) {
  const spAge = SPECIES_AGE[c.type];
  return !spAge || (c.age >= spAge.stages[0] && c.age < spAge.stages[2]);
}

const creatures = [];

class Creature {
  constructor(x, y, type) {
    const meta = CREATURE_META[type];
    const spAge = SPECIES_AGE[type];
    this.type = type;
    this.x = x + 0.5; this.y = y + 0.5;
    this.speed = meta.speed;
    this.dead = false;
    this.age = spAge ? randRange(spAge.stages[1], spAge.stages[2]) : 1;   // 初始青年~中年（无寿命表物种兜底）
    this.pasture = null;      // {x,y} 圈养位置（null = 野生）
    this.face = "down";       // 朝向：up/down/left/right（stepToward 实际位移后更新）
    this.faceHoldT = 1;       // 朝向持锁计时：1 = 不持锁（首次设向不受锁），切换后归 0 重新计锁（与 agent 同口径）
    this.phase = hash2(x, y) * 10;   // 飞禽振翅相位（hash2 确定性，零 rand 消耗；修复 undefined 导致 NaN 锁死第 0 帧）
    this.moveCd = randRange(0, 2);
    this.breedCd = 120;
    this.outputCd = SIM.PASTURE_INTERVAL;
    this.tameness = 0;        // 驯化进度（v0.5.0 修正：原版从未初始化——undefined+dt=NaN 永远到不了 3，驯化静默失效）
    this.riddenBy = null;     // 骑乘者（agent）；骑乘中自主行为全冻结（v0.6.10）
    this.migration = null;    // 迁徙目标（v0.6.14）：null = 定居期；{x,y} = 迁徙途中
    this.migNext = world.time + randRange(SIM.MIGRATION_PERIOD_MIN, SIM.MIGRATION_PERIOD_MAX);
  }

  // v0.6.10 口径：保持 dog/bird 排除不变，追加排除「已驯化的 tamable 生物」——
  // 马/独角兽驯化认主后不再算野生动物（不被狩猎/捕获池统计；v0.6.17 起 wildBreedTick
  // 的种群计数与亲代兜底仍计入驯服个体——驯化不再掏空繁衍池）；
  // 未驯化的 tamable 生物仍是 isWild（马驯化前照旧可捕获/被生态计数）
  isWild() { return !this.pasture && this.type !== "dog" && this.type !== "bird" &&
    !(CREATURE_META[this.type].tamable && this.tamed); }

  update(dt) {
    if (this.dead) return;
    // 朝向持锁计时累计（+dt 封顶 1；undefined 视为 1 首次不受锁）——faceTurn 的非反向变向闸门
    this.faceHoldT = Math.min(1, (this.faceHoldT === undefined ? 1 : this.faceHoldT) + dt);
    // 被人搬运：坐标跟随搬运者，跳过一切自主行为（搬运者死亡则掉落原地）
    if (this.carriedBy) {
      if (this.carriedBy.dead) { this.carriedBy = null; return; }
      this.x = this.carriedBy.x - 0.4; this.y = this.carriedBy.y - 0.4;
      return;
    }
    // 年龄：1 游戏年长 1 岁，寿命封顶（无寿命表的物种不老化）——骑乘中也照常增长（v0.6.10）
    const spAge = SPECIES_AGE[this.type];
    if (spAge) this.age = Math.min(spAge.lifespan, this.age + dt / (SIM.DAY_LEN * SIM.YEAR_DAYS));
    // 骑乘中（v0.6.10）：坐标由骑手每帧同步（agent 侧契约），自身自主行为全冻结——游荡/驯化扫描
    // 一概跳过；老死骰不掷：骑乘中的马由骑手照料，不会中途倒下（riddenBy 解除后恢复常规老死判定）
    if (this.riddenBy) {
      if (this.riddenBy.dead) { this.riddenBy = null; return; }
      return;
    }
    // 老死：寿命耗尽后平均 3 天内自然离世（概率衰减避免同龄瞬灭）
    if (spAge && this.age >= spAge.lifespan && rand() < dt / (SIM.DAY_LEN * 3)) {
      this.dead = true;
      this.deathReason = "寿终正寝";
      logMsg(`一只年迈的${CREATURE_META[this.type].name}寿终正寝。`);
      return;
    }
    // 搁浅/被困：施工（填海/造陆）改变地形后脚下不再是栖息地，困太久会死，等待有人救援
    // （圈养动物在人类管理的牧场里，脚下是 PASTURE tile，不参与搁浅判定；
    //   v0.6.2 起散养的牲畜（this.pasture 非空）同属人类聚落管理范围，一样不参与搁浅死亡）
    // 位置取整必须 Math.floor（v0.5.0 修正）：实体坐标是 tile 中心 +0.5，Math.round(10.5)=11 会向东偏一格——
    // 岸边的鱼/蟹/锦鲤被误判站上沙滩/虚空 → 假搁浅潮 → 救援吸干劳动力 → 农田停摆饥荒（round/floor 家族，同死锁 #20）
    if (this.type !== "bird" && !this.pasture && !habitatOk(this, Math.floor(this.x), Math.floor(this.y))) {
      this.strandT = (this.strandT || 0) + dt;
      if (this.strandT > SIM.ANIMAL_STRAND_DEATH) {
        this.dead = true;
        this.deathReason = this.type === "whale" ? "搁浅身亡" : "被困于陌生的地形";
        logMsg(this.type === "whale"
          ? "搁浅的鲸在滩涂上停止了呼吸。"
          : `一只${CREATURE_META[this.type].name}被困在陌生的地形里，没能撑下去。`);
        return;
      }
      return;   // 被困时无法移动（移动路径本就被 habitatOk 挡住），原地等待
    }
    this.strandT = 0;
    // 迁徙（v0.6.14）：迁徙中接管全部自主行为（搁浅判定在其上——迁徙者被困照旧原地求救）
    // 迁徙途中被圈养/驯化认主（migEligible 翻转）→ 立即弃迁（否则圈养个体被迁徙分支永久接管）
    if (this.migration && !this.migEligible()) { this.migration = null; this.migSide = null; this.migBlock = 0; }
    if (this.migration) { this.updateMigration(dt); return; }
    this.tryMigrate();
    if (this.pasture) { this.updatePasture(dt); return; }
    // 行为分发泛化（v0.5.0）：tamable 走驯化/跟随路径（狗/独角兽/马），flier 走飞行路径（鸟/凤凰/仙龙）
    if (CREATURE_META[this.type].tamable) { this.updateDog(dt); return; }
    if (CREATURE_META[this.type].flier) { this.updateBird(dt); return; }
    if (this.type === "wolf") { this.updateWolf(dt); return; }
    if (this.type === "dolphin") { this.updateDolphin(dt); return; }
    this.updateWild(dt);
  }

  // 野生：游荡（栖息地内）。v0.5.6：可猎兽不再躲避人类——猎物从容吃草，猎人技艺只看工时
  // （原逃跑/疲劳/猎犬围堵逻辑整体移除，顺带省掉每只可猎兽的逐帧威胁扫描）
  updateWild(dt) {
    const meta = CREATURE_META[this.type];
    // 游荡：栖息地内随机走
    this.moveCd -= dt;
    if (this.moveCd <= 0) {
      this.moveCd = 2 + rand() * 3;
      const a = rand() * Math.PI * 2;
      const dist = meta.habitat === "deep" || meta.habitat === "air" ? 4 : 2;
      const nx = Math.round(this.x + Math.cos(a) * dist), ny = Math.round(this.y + Math.sin(a) * dist);
      if (habitatOk(this, nx, ny)) this.target = { x: nx + 0.5, y: ny + 0.5 };
    }
    if (this.target) {
      const dx = this.target.x - this.x, dy = this.target.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = meta.speed * dt;
      const ox = this.x, oy = this.y;
      const nx = this.x + (dx / d) * sp, ny = this.y + (dy / d) * sp;
      if (habitatOk(this, Math.floor(nx), Math.floor(ny))) { this.x = nx; this.y = ny; }
      if (this.x !== ox || this.y !== oy) this.updateFace(dx, dy);   // 实际位移才更新（被栖息地挡住则保持）——与 stepToward 同口径
      if (d <= sp) this.target = null;
    }
  }

  // 狼：捕食野生羊（自然生态——靠近羊群停留数秒后羊消失），不主动攻击人
  updateWolf(dt) {
    this.moveCd -= dt;
    let prey = null;
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      if (c.dead || c.type !== "goat" || !c.isWild()) continue;
      const dx = c.x - this.x, dy = c.y - this.y;
      if (dx > -4 && dx < 4 && dy > -4 && dy < 4 && dx * dx + dy * dy < 16) { prey = c; break; }
    }
    if (prey) {
      this.preyT = (this.preyT || 0) + dt;
      if (this.preyT > 4) {
        prey.dead = true;
        prey.deathReason = "成了狼群的晚餐";
        this.preyT = 0;
        logThrottled("林间传来狼嚎——有野羊成了狼群的晚餐。", 60);
      }
      return;
    }
    this.preyT = 0;
    if (this.moveCd <= 0) {
      this.moveCd = 2 + rand() * 3;
      const a = rand() * Math.PI * 2;
      const nx = Math.round(this.x + Math.cos(a) * 3), ny = Math.round(this.y + Math.sin(a) * 3);
      if (habitatOk(this, nx, ny)) this.target = { x: nx + 0.5, y: ny + 0.5 };
    }
    if (this.target) {
      const dx = this.target.x - this.x, dy = this.target.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = CREATURE_META[this.type].speed * dt;
      const ox = this.x, oy = this.y;
      const nx = this.x + (dx / d) * sp, ny = this.y + (dy / d) * sp;
      if (habitatOk(this, Math.floor(nx), Math.floor(ny))) { this.x = nx; this.y = ny; }
      if (this.x !== ox || this.y !== oy) this.updateFace(dx, dy);   // 同 updateWild：实际位移才更新朝向
      if (d <= sp) this.target = null;
    }
  }

  // 鸟：空中缓慢漂移（纯装饰，不受地形限制）
  updateBird(dt) {
    this.moveCd -= dt;
    if (this.moveCd <= 0) {
      this.moveCd = 3 + rand() * 3;
      const a = rand() * Math.PI * 2;
      this.target = { x: this.x + Math.cos(a) * 8, y: this.y + Math.sin(a) * 8 };
    }
    if (this.target) this.stepToward(this.target, this.speed * dt);
  }

  // ---- 迁徙（v0.6.14）----
  // 物种表：陆生鹿/野猪/马/兔 + 深海鲸 + 飞禽鸟；鱼群/海龟/海豚/狼不迁徙，
  // 驯化认主与圈养个体不迁徙。bird 天然被 isWild() 排除（v0.6.10 口径），
  // 资格按「物种表 + 非圈养 + 未驯化」判定——对非鸟物种与 isWild() 逐位等价
  migEligible() {
    if (this.pasture) return false;
    if (CREATURE_META[this.type].tamable && this.tamed) return false;
    return this.type === "deer" || this.type === "boar" || this.type === "horse" ||
      this.type === "rabbit" || this.type === "whale" || this.type === "bird";
  }

  // 触发：到点（migNext）掷 0.5 概率，向随机方向 30~80 格找 habitatOk 的目标点
  //（40 次尝试，找不到则本轮放弃、下个周期再试）；按物种分文案各自限频
  tryMigrate() {
    if (!this.migEligible() || world.time < this.migNext) return;
    this.migNext = world.time + randRange(SIM.MIGRATION_PERIOD_MIN, SIM.MIGRATION_PERIOD_MAX);
    if (rand() >= 0.5) return;
    for (let i = 0; i < 40; i++) {
      const a = rand() * Math.PI * 2;
      const dist = randRange(SIM.MIGRATION_DIST_MIN, SIM.MIGRATION_DIST_MAX);
      const nx = Math.round(this.x + Math.cos(a) * dist), ny = Math.round(this.y + Math.sin(a) * dist);
      if (!habitatOk(this, nx, ny)) continue;
      this.migration = { x: nx + 0.5, y: ny + 0.5 };
      this.migSide = null;   // 绕行持边重置（每次新迁徙重掷）
      this.migBlock = 0;     // 连续受阻计数归零
      logThrottled(this.type === "bird" ? "候鸟结队远行。"
        : this.type === "whale" ? "鲸群游向新海域。"
        : "兽群开始向远方迁徙，追逐水草与季节。", 120);
      return;
    }
  }

  // 迁徙位移：stepToward 直奔目标；被栖息地挡住（moveBy 置空 target 且未到达）时沿切向
  // ±90°（持边：侧向掷定贯穿本轮，防障碍前来回横跳）重设 5~10 格内同栖息地中转目标，
  // 到达（原始目标或中转皆同）即结束本轮并排下个周期——「回 goal 续程」会在凹形障碍上
  // 打转（海湾近岸 orbiting，实测 400s 净进 0），到点安家即本轮迁徙语义。
  // 兜底：连续受阻 8 轮选址皆未走通 → 本轮就地放弃重排（必然终止，无永久打转/卡死）。
  // （bird 目标即远点：air 全地形无阻挡，天然直达；鲸/陆生的搁浅安全网在 update() 上游保留）
  updateMigration(dt) {
    const dx = this.migration.x - this.x, dy = this.migration.y - this.y;
    const d = Math.hypot(dx, dy);
    const step = CREATURE_META[this.type].speed * dt;
    const endMigration = () => {
      this.migration = null;
      this.migSide = null;
      this.migBlock = 0;
      this.migNext = world.time + randRange(SIM.MIGRATION_PERIOD_MIN, SIM.MIGRATION_PERIOD_MAX);
    };
    if (d <= step) {
      this.x = this.migration.x; this.y = this.migration.y;
      endMigration();
      return;
    }
    this.target = this.migration;   // 哨兵：moveBy 被挡时置空 target，借以检测本帧受阻
    this.stepToward(this.migration, step);
    if (this.target === null && this.migration) {
      if ((this.migBlock || 0) >= 8) { endMigration(); return; }   // 受阻预算耗尽：就地放弃
      this.migBlock = (this.migBlock || 0) + 1;
      const td = d || 1;
      let side = this.migSide || (rand() < 0.5 ? 1 : -1);
      for (let attempt = 0; attempt < 2; attempt++, side = -side) {
        const px = -dy / td * side, py = dx / td * side;   // ±90° 切向单位向量
        for (let i = 0; i < 10; i++) {
          const r = randRange(5, 10);
          const wx = Math.round(this.x + px * r), wy = Math.round(this.y + py * r);
          if (habitatOk(this, wx, wy)) {
            this.migSide = side;
            this.migration = { x: wx + 0.5, y: wy + 0.5 };
            return;
          }
        }
      }
    }
  }

  // 狗：认定了固定主人就一生跟随（主人去世后才重新认主）
  // 驯化（v0.5.0 泛化）：野生个体需要被靠近驯化——有人停留累计驯化进度，成功后认定固定主人；
  // tamable 物种共用本路径（狗 / 独角兽 / 马），驯化成功的喜悦按 meta.tameJoy 回馈驯服者
  updateDog(dt) {
    if (!this.tamed || !this.owner || this.owner.dead) {
      // 未驯化（或主人去世重新待驯）：游荡 + 驯化检测
      this.tamed = false;
      this.owner = null;
      this.moveCd -= dt;
      if (this.moveCd <= 0) {
        this.moveCd = 1.5 + rand() * 2;
        const a = rand() * Math.PI * 2;
        const nx = Math.round(this.x + Math.cos(a) * 2), ny = Math.round(this.y + Math.sin(a) * 2);
        if (walkable(nx, ny)) this.target = { x: nx + 0.5, y: ny + 0.5 };
      }
      if (this.target) this.stepToward(this.target, this.speed * dt);
      // 驯化：有小人靠近（1.5 格内）累计驯化度，喜爱牲畜的人在旁进度翻倍
      let tamer = null, tamerD2 = 2.25;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        const dx = a.x - this.x, dy = a.y - this.y;
        if (dx <= -1.5 || dx >= 1.5 || dy <= -1.5 || dy >= 1.5) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 < tamerD2) { tamerD2 = d2; tamer = a; }
      }
      if (tamer) {
        this.tameness += dt * (tamer.hobby === "animal" ? 2 : 1);
        if (this.tameness >= 3) {
          this.tamed = true;
          this.owner = tamer;
          // 驯化的喜悦（v0.5.0）：驯服者心情大涨（独角兽 25 / 狗 15，meta.tameJoy 定义）
          tamer.mood = Math.min(100, (tamer.mood || 0) + (CREATURE_META[this.type].tameJoy || SIM.MOOD_TAME_BONUS || 15));
          logThrottled(`${tamer.name} 驯服了一条${CREATURE_META[this.type].name}，它认定他为主人。`, 15);
          emit("tame", { x: this.x, y: this.y, type: this.type });
        }
      }
      return;
    }
    const d = Math.hypot(this.owner.x - this.x, this.owner.y - this.y);
    if (d > 4) this.stepToward(this.owner, this.speed * dt);
  }

  // 海豚（v0.5.0）：追随航行的船嬉戏（追随 26 格内最近的海上船只；无船则普通游荡）
  updateDolphin(dt) {
    let best = null, bd2 = 676;
    const ships = world.ships;
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s.state !== "sailing" && s.state !== "fishing" && s.state !== "return") continue;
      const dx = s.x - this.x, dy = s.y - this.y;
      if (dx <= -26 || dx >= 26 || dy <= -26 || dy >= 26) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd2) { bd2 = d2; best = s; }
    }
    if (best) { this.stepToward(best, this.speed * dt); return; }
    this.updateWild(dt);
  }

  // 圈养：栏内小范围活动 + 定期产粮 + 繁殖（水生物种圈养于水域渔场，游荡判定走栖息地）。
  // v0.6.2 散养语义：牲畜以牧场为家自由溜达——陆生 roam 半径 11 格（可经 GATE 门外出），
  // 水生 4 格（仍被栖息地拦在水域内，鱼出不了水是既有语义）；离牧场中心 >6 格的陆生牲畜
  // 下一目标改为确定性回栏（朝中心方向 min(d,5)，不掷随机角度）；moveBy 对圈养动物放行
  // GATE 闸门，野生生物的栖息地语义一个字不改；繁殖受育龄（breedAgeOk）约束。
  // v0.6.8：确定性回栏被山/树挡住时会无限顶墙（moveBy 置空 target→下轮重选同一目标）——
  // 受阻退避：回栏位移 <1 格计一次失败，连败 2 次本轮退回随机游走；陆生目标校验统一走
  // pasturePassable（栖息地 + 门 + 栏内），与 moveBy 圈养放行分支同源。
  updatePasture(dt) {
    const waterBound = CREATURE_META[this.type].habitat === "water" || CREATURE_META[this.type].habitat === "deep";
    this.moveCd -= dt;
    if (this.moveCd <= 0) {
      this.moveCd = 1.5 + rand() * 2;
      const pcx = this.pasture.x + 0.5, pcy = this.pasture.y + 0.5;
      const dCenter = Math.hypot(this.x - pcx, this.y - pcy);
      let tx, ty, useRet = false;
      if (!waterBound && dCenter > 6) {
        // 受阻评估：上轮选的是回栏目标且此后位移 <1 格 → 记一次失败；否则归 0
        // （retMark 只在回栏分支产出候选时记录，非回栏选路即清空——保证「上轮是回栏」判定准确）
        if (this.retMark && Math.hypot(this.x - this.retMark.x, this.y - this.retMark.y) < 1) {
          this.retFail = (this.retFail || 0) + 1;
        } else {
          this.retFail = 0;
        }
        useRet = this.retFail < 2;
        if (!useRet) this.retMark = null;
      } else {
        this.retFail = 0; this.retMark = null;   // 离栏心 ≤6（或水生）：清受阻状态
      }
      if (useRet) {
        // 回栏偏置（v0.6.2，确定性）：离群过远则朝牧场中心走 min(d,5)，不消耗随机角度
        const d = Math.min(dCenter, 5);
        tx = this.x + (pcx - this.x) / dCenter * d;
        ty = this.y + (pcy - this.y) / dCenter * d;
        this.retMark = { x: this.x, y: this.y };
      } else {
        const a = rand() * Math.PI * 2;
        const roam = waterBound ? 4 : 11;   // 陆生散养半径 10~12（取 11，经门外出），水生仍在水域内
        tx = pcx + Math.cos(a) * roam; ty = pcy + Math.sin(a) * roam;
      }
      const ok = waterBound
        ? habitatOk(this, Math.floor(tx), Math.floor(ty))
        : pasturePassable(this, Math.floor(tx), Math.floor(ty));
      if (ok) this.target = { x: tx, y: ty };
    }
    if (this.target) this.stepToward(this.target, this.speed * dt);

    this.outputCd -= dt;
    if (this.outputCd <= 0) {
      this.outputCd = SIM.PASTURE_INTERVAL;
      const st = ownerSettle(this.pasture.x, this.pasture.y);
      if (st) ensureStock(st).food += SIM.PASTURE_YIELD;
    }
    this.breedCd -= dt;
    if (this.breedCd <= 0) {
      this.breedCd = 120;
      let penN = 0, totalN = 0;
      const px = this.pasture.x, py = this.pasture.y;
      for (let i = 0; i < creatures.length; i++) {
        const c = creatures[i];
        if (c.dead || c.type !== this.type) continue;
        totalN++;
        if (c.pasture && Math.abs(c.x - px) + Math.abs(c.y - py) < 6) penN++;
      }
      const capAll = SIM.SPECIES_CAP[this.type] !== undefined ? SIM.SPECIES_CAP[this.type]
        : this.type === "turtle" ? SIM.TURTLE_CAP : this.type === "whale" ? SIM.WHALE_CAP : Infinity;
      if (penN < SIM.PASTURE_CAP && rand() < SIM.BREED_CHANCE && breedAgeOk(this) && totalN < capAll) {
        spawnCreature(px, py, this.type, true);
      }
    }
  }

  stepToward(t, step) {
    const dx = t.x - this.x, dy = t.y - this.y;
    const d = Math.hypot(dx, dy);
    if (d <= step) {
      this.x = t.x; this.y = t.y; this.target = null;
      if (d > 1e-6) this.updateFace(dx, dy);
      return;
    }
    const ox = this.x, oy = this.y;
    this.moveBy((dx / d) * step, (dy / d) * step);
    if (this.x !== ox || this.y !== oy) this.updateFace(dx, dy);   // 实际位移了才更新朝向（被栖息地挡住不动则保持）
  }

  // 朝向：按实际位移主轴更新——走 faceTurn 持锁迟滞（与小人 stepAlong 同口径；
  // stepToward 的「实际位移才更新」判定保留在外层不动）
  updateFace(dx, dy) {
    faceTurn(this, dx, dy);
  }

  moveBy(mx, my) {
    const nx = this.x + mx, ny = this.y + my;
    // v0.6.2 散养通行：圈养动物（this.pasture 非空）放行牧场门 GATE 与栏内地板 PASTURE——
    // 圈养牲畜生在栏心 PASTURE tile 上，其栖息地（GRASS/SAND）不含栏心，不放行则永远钉死在
    // 栏心一格（v0.5.3「出门溜达」对陆生牲畜实际从未生效的根因）；野生生物栖息地语义不变。
    // v0.6.8：放行分支统一收敛到 pasturePassable——非圈养生物即 habitatOk，语义逐位不变
    const ok = pasturePassable(this, Math.floor(nx), Math.floor(ny));
    if (ok) { this.x = nx; this.y = ny; }
    else this.target = null;
  }
}

function spawnCreature(x, y, type, captured) {
  const c = new Creature(x, y, type);
  if (captured) c.pasture = { x, y };
  // 狗出生时是野生的，需要有人靠近驯化后才会认主
  creatures.push(c);
  return c;
}

// 在一座岛上散布生物：牲畜兽群 + 野生鹿/野猪/狼 + 海龟（按栖息地落位）+ 新物种散布（v0.5.0）
function populateIslandCreatures(bx, by, r) {
  let grass = 0, forestEdge = 0, water = 0, sand = 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const t = tileAt(bx + dx, by + dy);
    if (t === T.GRASS) grass++;
    if (t === T.TREE) forestEdge++;
    if (t === T.WATER) water++;
    if (t === T.SAND) sand++;
  }
  let n = 0;
  if (grass < 12) return 0;
  // 上限守卫（v0.6.17 接缝修复）：underCap 原先只护「新物种散布」段，旧生态段（牲畜兽群/鹿/
  // 野猪/狼/海龟）漏护——探索点亮新岛时种群随岛屿数无界增长（生态普查实测 goat 53/40、
  // turtle 20/12）。生成侧统一对齐 SPECIES_CAP 语义；cow 无专键由 Infinity 兜底（护栏另管）。
  // capOf 折算 turtle/whale 专键——与 wildBreedTick/updatePasture 同口径（探针实测无键放行 13~20/12）
  const capOf = type => SIM.SPECIES_CAP[type] !== undefined ? SIM.SPECIES_CAP[type]
    : type === "turtle" ? SIM.TURTLE_CAP : type === "whale" ? SIM.WHALE_CAP : Infinity;
  const underCap = type => creatures.filter(c => c.type === type && !c.dead).length < capOf(type);
  // 牲畜兽群
  const herds = 1 + Math.floor(grass / 60);
  for (let h = 0; h < herds; h++) {
    const type = rand() < 0.5 ? "cow" : "goat";
    if (!underCap(type)) continue;
    const cnt = type === "cow" ? 3 + randInt(0, 3) : 4 + randInt(0, 4);
    const cx = bx + randInt(-r + 3, r - 3), cy = by + randInt(-r + 3, r - 3);
    for (let i = 0; i < cnt && underCap(type); i++) {
      const s = findSpot(cx, cy, 0, 4, T.GRASS);
      if (s) { spawnCreature(s.x, s.y, type); n++; }
    }
  }
  // 野生鹿群（草地）
  const deerCnt = 2 + randInt(0, 3);
  for (let i = 0; i < deerCnt && underCap("deer"); i++) {
    const s = findSpot(bx, by, 3, r, T.GRASS);
    if (s) { spawnCreature(s.x, s.y, "deer"); n++; }
  }
  // 野猪与狼（林地边缘）
  if (forestEdge > 6) {
    for (let i = 0; i < 2 + randInt(0, 2) && underCap("boar"); i++) {
      const s = findSpot(bx, by, 2, r, T.GRASS, [T.BERRY, T.FRUIT]);
      if (s) { spawnCreature(s.x, s.y, "boar"); n++; }
    }
    if (rand() < 0.5 && underCap("wolf")) {
      const s = findSpot(bx, by, 2, r, T.GRASS);
      if (s) { spawnCreature(s.x, s.y, "wolf"); n++; }
    }
  }
  // 海龟（浅水）
  for (let i = 0; i < 2 && water > 8 && underCap("turtle"); i++) {
    for (let tries = 0; tries < 40; tries++) {
      const cx = bx + randInt(-r, r), cy = by + randInt(-r, r);
      if (tileAt(cx, cy) === T.WATER) { spawnCreature(cx, cy, "turtle"); n++; break; }
    }
  }
  // ---- 新物种散布（v0.5.0）----
  // 上限守卫：每岛散布不受繁衍上限约束会让种群随岛屿数无界增长（性能与生态双重问题）——
  // 生成前查全局计数，已达 SIM.SPECIES_CAP 的物种跳过（underCap 定义已上移至函数头，v0.6.17 起全段共用）
  // 沙滩：企鹅与螃蟹混居（沿岸栖息带）
  if (sand > 5 && (underCap("penguin") || underCap("crab"))) {
    for (let i = 0; i < 1 + randInt(0, 2); i++) {
      const kind = rand() < 0.5 ? "penguin" : "crab";
      if (!underCap(kind)) continue;
      const s = findSpot(bx, by, 1, r, T.SAND);
      if (s) { spawnCreature(s.x, s.y, kind); n++; }
    }
  }
  // 草地加种：兔群（快繁衍）+ 零星野马
  for (let i = 0; i < 1 + randInt(0, 3) && underCap("rabbit"); i++) {
    const s = findSpot(bx, by, 2, r, T.GRASS);
    if (s) { spawnCreature(s.x, s.y, "rabbit"); n++; }
  }
  if (rand() < 0.4 && underCap("horse")) {
    const s = findSpot(bx, by, 3, r, T.GRASS);
    if (s) { spawnCreature(s.x, s.y, "horse"); n++; }
  }
  // 林地加种：狐；大森林偶见熊（猎物丰厚但危险）
  if (forestEdge > 6) {
    for (let i = 0; i < 1 + randInt(0, 2) && underCap("fox"); i++) {
      const s = findSpot(bx, by, 2, r, T.GRASS, [T.BERRY, T.FRUIT]);
      if (s) { spawnCreature(s.x, s.y, "fox"); n++; }
    }
    if (rand() < 0.3 && underCap("bear")) {
      const s = findSpot(bx, by, 2, r, T.TREE);
      if (s) { spawnCreature(s.x, s.y, "bear"); n++; }
    }
  }
  // 珍稀：独角兽（约 1/8 的岛有一只，雪白草地幻兽，可驯化）
  if (rand() < 0.12 && underCap("unicorn")) {
    const s = findSpot(bx, by, 3, r, T.GRASS);
    if (s) { spawnCreature(s.x, s.y, "unicorn"); n++; logThrottled("传闻这座岛上有独角兽出没。", 60); }
  }
  // v0.15.0 自然珍禽异兽与山海神兽岛屿生态（按岛坐标 hash2 判定出没，保持早期动物确定性平衡）
  const ih = hash2(bx * 73 + 19, by * 131 + 7);
  if (ih < 0.45 && underCap("alpaca")) {
    const s = findSpot(bx, by, 2, r, T.GRASS);
    if (s) { spawnCreature(s.x, s.y, "alpaca"); n++; }
  }
  if (forestEdge > 5 && hash2(bx * 89 + 3, by * 53 + 11) < 0.42 && underCap("panda")) {
    const s = findSpot(bx, by, 2, r, T.GRASS, [T.BAMBOO, T.TREE]) || findSpot(bx, by, 2, r, T.TREE);
    if (s) { spawnCreature(s.x, s.y, "panda"); n++; }
  }
  if (water > 8 && hash2(bx * 41 + 23, by * 97 + 5) < 0.48 && underCap("otter")) {
    const s = findSpot(bx, by, 2, r, T.WATER);
    if (s) { spawnCreature(s.x, s.y, "otter"); n++; }
  }
  if (hash2(bx * 61 + 29, by * 107 + 13) < 0.38 && underCap("crane")) {
    spawnCreature(bx, by, "crane"); n++;
  }
  if (hash2(bx * 149 + 31, by * 163 + 17) < 0.14 && underCap("qilin")) {
    const s = findSpot(bx, by, 3, r, T.GRASS);
    if (s) { spawnCreature(s.x, s.y, "qilin"); n++; logThrottled("瑞气盈岛，草甸间隐约可见神兽麒麟踏莲而行！", 60); }
  }
  if (forestEdge > 6 && hash2(bx * 173 + 37, by * 181 + 19) < 0.15 && underCap("nine_tailed_fox")) {
    const s = findSpot(bx, by, 2, r, T.GRASS) || findSpot(bx, by, 2, r, T.TREE);
    if (s) { spawnCreature(s.x, s.y, "nine_tailed_fox"); n++; logThrottled("林间月影摇曳，一只青丘九尾灵狐悄然现身。", 60); }
  }
  if (water > 10 && hash2(bx * 191 + 43, by * 197 + 23) < 0.14 && underCap("xuanwu")) {
    const s = findSpot(bx, by, 3, r, T.WATER);
    if (s) { spawnCreature(s.x, s.y, "xuanwu"); n++; logThrottled("浅湾潮平浪静，北海灵兽玄武浮出碧海巡弋。", 60); }
  }
  return n;
}

// 野生总量自然增长（防止猎绝）。v0.6.17 繁衍均衡化：旧版「全局池随机选亲、每 tick 陆生至多 1 只」
// 结构性追不上死亡率（探针实测 33 游戏年山羊/鹿/兔/野猪/鱼/鲨/熊/蟹灭绝、狐独占 60），重构为
// 「每物种均衡出生」——期望出生 = 种群 × 120 ÷ 寿命秒 × WILD_BREED_SAFETY（与死亡率同量纲，
// 替换率留 25% 爬坡余量）；floor + 概率进位取整；超每物种硬上限钳制；选址失败少生不硬造。
// 计数口径：非死亡、非圈养（pasture 为空），驯服（tamed）个体计入——修马/独角兽被驯化掏空繁衍池；
// 出生仍落野生（spawnCreature 不带 captured）；亲代育龄内（breedAgeOk），野生优先、无野生取驯服。
// 上限表：SPECIES_CAP 全键 + 海龟/鲸既有专键折算；无表物种（牛）无专键，由全局护栏兜底。
function wildBreedTick() {
  if (world.time % 120 > 1) return;
  const habTile = { grass: T.GRASS, forest: T.TREE, sand: T.SAND, water: T.WATER, deep: T.DEEP };
  // 统一可繁衍物种表：陆生 hunt 系 + 狼 + 海龟 + 鲸 + SPECIES_CAP 全部键（去重；flier 飞行类不在此繁衍）
  const species = [];
  const seen = {};
  for (const type of Object.keys(CREATURE_META)) {
    if (CREATURE_META[type].hunt || type === "wolf") { species.push(type); seen[type] = true; }
  }
  for (const t of ["turtle", "whale"]) if (!seen[t]) { species.push(t); seen[t] = true; }
  for (const type of Object.keys(SIM.SPECIES_CAP || {})) {
    if (seen[type] || !CREATURE_META[type] || CREATURE_META[type].flier) continue;
    species.push(type); seen[type] = true;
  }
  // 全局护栏：陆生系（hunt 系+狼，与旧陆生分支同集）非圈养活体（驯服计入）合计 ≥ WILD_BREED_CAP
  // → 本 tick 跳过剩余陆生物种（性能护栏，非生态上限）
  const isLand = type => !!(CREATURE_META[type].hunt || type === "wolf");
  let landPop = 0;
  for (const c of creatures) if (!c.dead && !c.pasture && isLand(c.type)) landPop++;
  let landBorn = 0;   // 本 tick 陆生系已出生数（计入护栏）
  for (const type of species) {
    // 每物种硬上限：SPECIES_CAP 专键；海龟/鲸折算既有专键；无表物种兜底 Infinity（护栏兜底）
    const cap = SIM.SPECIES_CAP[type] !== undefined ? SIM.SPECIES_CAP[type]
      : type === "turtle" ? SIM.TURTLE_CAP : type === "whale" ? SIM.WHALE_CAP : Infinity;
    let poolN = 0, total = 0;
    const parents = [], wildParents = [];
    for (let ci = 0; ci < creatures.length; ci++) {
      const c = creatures[ci];
      if (c.dead || c.type !== type) continue;
      total++;
      if (c.pasture) continue;
      poolN++;
      if (breedAgeOk(c)) {
        parents.push(c);
        if (c.isWild()) wildParents.push(c);
      }
    }
    if (poolN === 0 || total >= cap || parents.length === 0) continue;
    if (isLand(type) && landPop + landBorn >= SIM.WILD_BREED_CAP) continue;
    const chosen = wildParents.length ? wildParents : parents;   // 亲代野生优先、无野生再取驯服
    // 期望出生：pop×120÷寿命秒×安全系数（寿命秒 = 游戏年×1080）；floor + 概率进位；钳到 cap-总数
    const spAge = SPECIES_AGE[type];
    const lifeS = spAge ? spAge.lifespan * SIM.DAY_LEN * SIM.YEAR_DAYS : 12 * SIM.DAY_LEN * SIM.YEAR_DAYS;
    const expected = poolN * 120 / lifeS * SIM.WILD_BREED_SAFETY;
    const fl = Math.floor(expected);
    let n = fl + (rand() < expected - fl ? 1 : 0);
    n = Math.min(n, cap - total);
    for (let i = 0; i < n; i++) {
      const ref = chosen[randInt(0, chosen.length - 1)];
      // 选址沿用各栖息地旧 findSpot 半径口径：陆 0~3 / 狼林 0~5 兜底 / 龟水 0~5 / 鲸深 0~8 / SPECIES_CAP 系 0~6
      const s = type === "wolf" ? (findSpot(Math.round(ref.x), Math.round(ref.y), 0, 3, T.GRASS) ||
        findSpot(Math.round(ref.x), Math.round(ref.y), 0, 5, T.TREE))
        : type === "turtle" ? findSpot(Math.round(ref.x), Math.round(ref.y), 0, 5, T.WATER)
        : type === "whale" ? findSpot(Math.round(ref.x), Math.round(ref.y), 0, 8, T.DEEP)
        : SIM.SPECIES_CAP[type] !== undefined
          ? findSpot(Math.round(ref.x), Math.round(ref.y), 0, 6, habTile[CREATURE_META[type].habitat] || T.GRASS)
          : findSpot(Math.round(ref.x), Math.round(ref.y), 0, 3, T.GRASS);
      if (!s) break;   // 选址失败少生，不硬造
      spawnCreature(s.x, s.y, type);
      if (isLand(type)) landBorn++;
    }
  }
}
// 鲸：深海罕见生物（航海氛围），随深海探索偶现
function spawnWhaleOccasionally() {
  if (world.time % 240 > 1) return;
  if (creatures.filter(c => c.type === "whale" && !c.dead).length >= SIM.WHALE_CAP) return;
  for (let tries = 0; tries < 60; tries++) {
    const x = Math.round(world.store.x + randRange(-160, 160));
    const y = Math.round(world.store.y + randRange(-160, 160));
    if (tileAt(x, y) === T.DEEP && !creatures.some(c => !c.dead && Math.hypot(c.x - x, c.y - y) < 40)) {
      spawnCreature(x, y, "whale");
      return;
    }
  }
}

// 山海神兽降世与镇海滋养（v0.15.0：随文明演进感召青龙、鲲鹏、麒麟、九尾灵狐、玄武降临）
function mythicEcologyTick() {
  const sec = Math.floor(world.time);
  if (sec === world._mythicSec) return;
  world._mythicSec = sec;
  // 玄武镇海丰渔：每 30 秒滋养脚下及邻格浅海鱼群
  if (sec % 30 === 0 && world.fishStock) {
    const maxF = SIM.FISH_STOCK || 16;
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      if (c.dead || c.type !== "xuanwu") continue;
      const cx = Math.floor(c.x), cy = Math.floor(c.y);
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const tx = cx + dx, ty = cy + dy;
        if (tileAt(tx, ty) === T.WATER) {
          const fk = tx + "," + ty;
          if (world.fishStock.has(fk)) world.fishStock.set(fk, Math.min(maxF, (world.fishStock.get(fk) || 0) + 2));
        }
      }
    }
  }
  // 每 150 秒随文明兴盛确定性感召上古神兽降世（仅在真正生成时落位）
  if (sec > 0 && sec % 150 === 0 && (world.era || 0) >= 1) {
    const countOf = tp => { let k = 0; for (let i = 0; i < creatures.length; i++) if (!creatures[i].dead && creatures[i].type === tp) k++; return k; };
    const capOf = tp => (SIM.SPECIES_CAP && SIM.SPECIES_CAP[tp]) || 2;
    const roll = hash2(sec, (world.seed || 1) + 4507);
    if ((world.era || 0) >= 2 && countOf("azure_dragon") < capOf("azure_dragon") && roll < 0.38) {
      const ref = world.settlements[(sec / 150 | 0) % Math.max(1, world.settlements.length)] || world.store;
      spawnCreature(ref.x + 6, ref.y - 6, "azure_dragon");
      logMsg("祥云缭绕，东海青龙凌空掠过群岛天际，行云布雨泽被田畴！");
      emit("mythic", { x: ref.x + 6, y: ref.y - 6, type: "azure_dragon" });
    } else if (countOf("kunpeng") < capOf("kunpeng") && roll < 0.68) {
      for (let tr = 0; tr < 40; tr++) {
        const ang = hash2(sec + tr, 4513) * Math.PI * 2;
        const dist = 36 + hash2(sec + tr, 4517) * 85;
        const tx = Math.round(world.store.x + Math.cos(ang) * dist);
        const ty = Math.round(world.store.y + Math.sin(ang) * dist);
        if (tileAt(tx, ty) === T.DEEP) {
          spawnCreature(tx, ty, "kunpeng");
          logMsg("远洋波涌如星海，北冥神兽鲲鹏浮现深海，翼展激起万里顺风！");
          emit("mythic", { x: tx, y: ty, type: "kunpeng" });
          break;
        }
      }
    } else if (countOf("qilin") < capOf("qilin")) {
      const ref = world.settlements[0] || world.store;
      const s = findSpot(ref.x, ref.y, 4, 18, T.GRASS);
      if (s) {
        spawnCreature(s.x, s.y, "qilin");
        logMsg("紫气东来，瑞兽麒麟降临草甸，所行之处百草生辉、民心安宁！");
        emit("mythic", { x: s.x, y: s.y, type: "qilin" });
      }
    }
  }
}

// 狩猎收益
function huntReward(c) {
  return CREATURE_META[c.type].yield;
}


"use strict";
// ============ 小人 Agent ============

// 命名：尽量不重复；单姓 56 个、复姓 20 个（抽取占比约 9%，稀有感）；名用字分男女池（各 24 字）
const _SURNAMES = ["张", "王", "李", "陈", "杨", "赵", "周", "吴", "郑", "孙", "林", "何", "高", "苏", "叶", "宋", "罗", "程", "袁", "许",
  "黄", "谢", "唐", "韩", "曹", "萧", "石", "冯", "蒋", "沈", "卢", "崔", "姜", "邹", "孟", "秦", "严", "薛", "杜", "魏",
  "范", "彭", "吕", "董", "贾", "毛", "邓", "康", "傅", "邵", "温", "于", "徐", "马", "朱", "胡"];
const _SURNAMES_CP = ["欧阳", "司马", "诸葛", "上官", "东方", "独孤", "南宫", "西门", "慕容", "皇甫",
  "尉迟", "公孙", "长孙", "宇文", "轩辕", "令狐", "夏侯", "钟离", "闻人", "澹台"];
const _GIVEN_M = ["石", "安", "松", "青", "远", "川", "枫", "桥", "野", "舟",
  "岳", "峰", "磊", "恒", "铮", "弘", "毅", "昊", "霆", "潮", "湃", "澈", "瀚", "煜"];   // 男名用字
const _GIVEN_F = ["禾", "梅", "竹", "云", "岚", "星", "宁", "秋", "白", "棠",
  "汀", "芷", "若", "蕙", "萱", "蓉", "莺", "湘", "沁", "潇", "澜", "玥", "珊", "瑶"];   // 女名用字
const _usedNames = new Set();
function pickAgentName(sex, surname) {
  const pool = sex === "f" ? _GIVEN_F : _GIVEN_M;
  // 两轮尝试（40 + 400 次）：第二轮放开双字名概率并加大尝试量——姓氏传家（新生儿继承父/母姓）
  // 时同名池会被同姓挤穿，40 次撞满就会掉进「居民44」这类编号兜底（v0.5.5 修复）
  for (let round = 0; round < 2; round++) {
    const tries = round === 0 ? 40 : 400;
    for (let i = 0; i < tries; i++) {
      const si = randInt(0, _SURNAMES.length * 3 + _SURNAMES_CP.length - 1);
      const sn = surname || (si < _SURNAMES.length * 3 ? _SURNAMES[si % _SURNAMES.length] : _SURNAMES_CP[si - _SURNAMES.length * 3]);
      const g1 = pool[randInt(0, pool.length - 1)];
      const g2 = pool[randInt(0, pool.length - 1)];
      // 第二轮：名字长度不限（双字概率拉满，缀第三字 20%），大幅扩大组合空间
      const n = round === 0
        ? sn + g1 + (rand() < 0.4 ? g2 : "")
        : sn + g1 + (rand() < 0.8 ? g2 : "") + (rand() < 0.2 ? pool[randInt(0, pool.length - 1)] : "");
      if (!_usedNames.has(n)) { _usedNames.add(n); return n; }
    }
  }
  // 终极兜底：单姓 + 「氏」+ 序号——永远唯一，绝不再出现「居民44」
  const base = surname || _SURNAMES[0];
  let k = 1;
  while (_usedNames.has(base + "氏" + (k > 1 ? k : ""))) k++;
  const n = base + "氏" + (k > 1 ? k : "");
  _usedNames.add(n);
  return n;
}

// 姓氏：命中复姓前缀取前两字，否则取首字
function surnameOf(name) {
  for (const s of _SURNAMES_CP) if (name.startsWith(s)) return s;
  return name[0];
}

// 原住民部落小名（查重：原住民多，12 个单字必重，扩展双字组合 + 池尽编号）
const _NATIVE = ["岩", "木", "禾", "川", "石", "叶", "风", "泉", "星", "鹿", "火", "溪"];
const _usedNative = new Set();
function pickNativeName() {
  for (let i = 0; i < 60; i++) {
    const n = "阿" + _NATIVE[randInt(0, _NATIVE.length - 1)] +
              (rand() < 0.5 ? _NATIVE[randInt(0, _NATIVE.length - 1)] : "");
    if (!_usedNative.has(n)) { _usedNative.add(n); return n; }
  }
  let k = 1;
  while (_usedNative.has("阿石" + k)) k++;
  _usedNative.add("阿石" + k);
  return "阿石" + k;
}

let _agentIdSeq = 1;
const _LIT_DIR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// ---- 存档系统入口（v0.7.0）：id 序列与名字唯一池的最小读写包装（save.js 调用）----
function agentIdSeqGet() { return _agentIdSeq; }
function agentIdSeqSet(v) { _agentIdSeq = v | 0; }
function agentNamePoolDump() { return { names: [..._usedNames], native: [..._usedNative] }; }
function agentNamePoolRestore(pool) {
  if (!pool) return;
  if (Array.isArray(pool.names)) { _usedNames.clear(); for (const n of pool.names) _usedNames.add(n); }
  if (Array.isArray(pool.native)) { _usedNative.clear(); for (const n of pool.native) _usedNative.add(n); }
}

// 受困动物扫描缓存（decide 2.8 全局 1s 节流，见 decide）
const _rescueScan = { t: -9, victim: null };

// 主喜好 → 乐事键映射（joyProfile 保底与面板「最爱乐事」共用）：none 无映射即无保底
const _HOBBY_JOY = { explore: "explore", homebody: "home", animal: "animal", fishing: "fish" };

// 职业表与社会需求比例：探险家看探索欲、工匠看勤劳，其余随机
const JOBS = {
  farmer:      { name: "农夫",   task: "FARM" },
  lumberjack:  { name: "伐木工", task: "DIG_WOOD" },
  miner:       { name: "采石工", task: "DIG_STONE" },
  hunter:      { name: "猎人",   task: "HUNT" },
  fisher:      { name: "渔民",   task: "FISH" },
  builder:     { name: "工匠",   task: "BUILD" },
  explorer:    { name: "探险家", task: null },
};
const _JOB_POOL = ["farmer", "farmer", "lumberjack", "miner", "hunter", "fisher", "builder"];

// ---- 口渴与饮品（冻结契约 v0.3.0）----
// 全部数值常量（THIRST_DECAY/STATE_*/DRINK_RESTORE/DRUNK_*/COFFEE_*/DEHYDRY_TIME 等）统一定义在
// config.js 的 SIM 里（调数值去那里）；此处只留取用顺序表（纯逻辑，非数值）
const DRINK_ORDER = ["coffee", "juice", "beer", "water"];   // 城库取用顺序：有货者优先喝高阶

// 喜好（私人生活倾向，驱动空闲时的自发行为）：
// explore 向往远方 / homebody 恋家 / animal 喜爱牲畜（陪伴加成牧场） / fishing 垂钓 / none 随遇而安
const _HOBBY_ROLL = () => {
  const r = rand();
  return r < 0.22 ? "explore" : r < 0.44 ? "homebody" : r < 0.64 ? "animal" : r < 0.84 ? "fishing" : "none";
};

// ---- 心情与喜好快乐（冻结契约 v0.5.0；v0.6.7 重构：返回命中的乐事键，配 joyProfile 分档强度）----
// likedJoyOf：小人此刻是否在做「乐事匹配」的事——命中返回乐事键（"explore"/"fish"/"animal"/
// "home"/"flower"/"climb"），否则 0；updateMood 按 joyProfile[键] 的倍率回心情。
// 映射（用户口径逐字落地）：
//   explore 向往远方 → 航海（voyage）/铺路搭桥（BRIDGE/FILL 工程）/自发探索远行
//   animal  喜爱牲畜 → 捕获/建牧场任务；idle/walk 时 4 格内有圈养牲畜（牧羊）
//   fishing 垂钓爱好者 → FISH 捕鱼任务
//   homebody 恋家 → idle 时守在家里 2.5 格内
//   none 随遇而安 → 无专属快乐，但心情衰减 ×0.8（看得开，在 updateMood 内实现）
//   众乐乐（v0.6.7 新增，不限喜好）：idle/walk 时邻近花丛果树（赏花）或山崖（爬山）
// 判定纯读 agent/creature 状态零副作用；creature.js 在拼接序中先于 agent.js，creatures 可直接引用
function likedJoyOf(a) {
  if (a.hobby === "explore") {
    if (a.state === "voyage" || a.exploring) return "explore";
    if (a.state === "work" && a.task && (a.task.type === "BRIDGE" || a.task.type === "FILL" || a.task.type === "SURVEY")) return "explore";
  }
  if (a.hobby === "fishing" && a.state === "work" && a.task && a.task.type === "FISH") return "fish";
  if (a.hobby === "animal") {
    if (a.state === "work" && a.task && (a.task.type === "CAPTURE" || a.task.type === "PASTURE")) return "animal";
    // 牧羊邻近判定走 1s 节流缓存（a.pastureNear，update 内扫描）——生物扩容后逐帧全表扫是性能热点
    if ((a.state === "idle" || a.state === "walk") && a.pastureNear) return "animal";
  }
  if (a.hobby === "homebody" && a.home && (a.state === "idle" || a.state === "walk") &&
      Math.hypot(a.home.x + 0.5 - a.x, a.home.y + 0.5 - a.y) < 2.5) return "home";
  // 赏花/爬山邻近（1s 节流缓存 flowerNear/mountainNear，update 内扫描）：人人可享的乐事
  if ((a.state === "idle" || a.state === "walk") && a.flowerNear) return "flower";
  if ((a.state === "idle" || a.state === "walk") && a.mountainNear) return "climb";
  return 0;
}

// ---- 四方向朝向（冻结契约）：主轴判定 + 持锁迟滞（agent 与 creature 统一口径）----
// faceOf：位移方向 → 朝向主轴（|dx|>|dy| 取水平，否则取垂直）
function faceOf(dx, dy) {
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
}

// faceTurn：带「持锁迟滞」的朝向变更判定——
// - 与当前朝向相同：不动；
// - 反向（left↔right / up↔down）：掉头立即切（玩家预期即时响应）；
// - 非反向（90° 转向）：需持锁计时 faceHoldT >= 0.8 才切（undefined 视为 1 = 首次设向不受锁）。
// faceHoldT 由各实体 update(dt) 累计（+dt 封顶 1），切换后归 0 重新计锁。
// 效果：BFS 阶梯步（斜向行进时水平/垂直步交替，变向间隔 ~0.5s < 0.8s 锁）期间朝向稳定不抖动；
// 持续直行 0.8s 后自然转向。显式朝向（faceTo 开工面向任务格）绕过本锁直接设。
function faceTurn(e, dx, dy) {
  const want = faceOf(dx, dy);
  if (want === e.face) return;
  const reverse = (want === "left" && e.face === "right") || (want === "right" && e.face === "left") ||
                  (want === "up" && e.face === "down") || (want === "down" && e.face === "up");
  if (!reverse && (e.faceHoldT === undefined ? 1 : e.faceHoldT) < 0.8) return;   // 持锁中：保持原朝向
  e.face = want;
  e.faceHoldT = 0;
}

// ---- 槽位背包（冻结契约 v0.4.1）：10 个物理格子装任意东西 ----
// a.pack = Array(10).fill(null)；slot = { item, n, haul? }，haul=true 的槽是搬运货（回仓 deposit 自动入库）。
// 堆叠上限查 config.SIM.PACK_STACK（消耗品/资源 ×3、工具 ×1）；可 haul 类型：wood/stone/sand/food/water。
// 合并规则：同 item 且同 haul 标记（haul 有无视为不同类）先合并，堆满开新格，无空格返回实装数（< 请求数）。
// haul 参数缺省 = 非 haul 槽。四个助手 + packHaulCount 定义在顶层：tasks.js/render.js 同作用域直接调用。
function packCount(pack, item, haul) {
  if (!pack) return 0;
  const flag = !!haul;
  let sum = 0;
  for (const s of pack) if (s && s.item === item && !!s.haul === flag) sum += s.n;
  return sum;
}

function packAdd(pack, item, n, haul) {
  if (!pack || n <= 0) return 0;
  const cap = SIM.PACK_STACK[item] || 0;
  if (cap <= 0) return 0;
  const flag = !!haul;
  let left = n;
  const hasSame = pack.some(s => s && s.item === item && !!s.haul === flag);
  for (const s of pack) {          // ① 同类槽先合并（同 item 且同 haul 标记）
    if (left <= 0) break;
    if (s && s.item === item && !!s.haul === flag && s.n < cap) {
      const put = Math.min(cap - s.n, left);
      s.n += put; left -= put;
    }
  }
  for (let i = 0; i < pack.length && left > 0; i++) {   // ② 堆满开新格；无空格剩余作罢
    if (pack[i]) continue;
    if (cap <= 1 && hasSame) break;   // 唯一物（工具 ×1）已持有：拒绝重复，不再开格
    const put = Math.min(cap, left);
    pack[i] = { item, n: put, haul: flag };
    left -= put;
  }
  return n - left;                 // 实际装入数（包满时 < 请求数）
}

function packTake(pack, item, n, haul) {
  if (!pack || n <= 0) return 0;
  const flag = !!haul;
  let left = n;
  for (let i = 0; i < pack.length && left > 0; i++) {   // 跨格实扣，扣空置 null
    const s = pack[i];
    if (!s || s.item !== item || !!s.haul !== flag) continue;
    const take = Math.min(s.n, left);
    s.n -= take; left -= take;
    if (s.n <= 0) pack[i] = null;
  }
  return n - left;
}

function packFree(pack) {
  if (!pack) return 0;
  let c = 0;
  for (const s of pack) if (!s) c++;
  return c;
}

// 搬运货总量（haul 槽求和）：decide 搬运分支 / die 遗产 / 渲染叠加层共用
function packHaulCount(pack) {
  if (!pack) return 0;
  let sum = 0;
  for (const s of pack) if (s && s.haul) sum += s.n;
  return sum;
}

class Agent {
  constructor(x, y, native, opts) {
    this.x = x + 0.5; this.y = y + 0.5;   // 浮点 tile 坐标，格中心
    this.id = _agentIdSeq++;               // 稳定唯一 id（名册引用，不受数组增删影响）
    this.dead = false;
    this.native = !!native;                // 原住民（被发现岛屿上的部落居民）
    this.sex = hash2(this.id, 9172) < 0.5 ? "f" : "m";   // 性别：id 确定性推导（不消耗 rand 流），出生定死
    this.name = this.native ? pickNativeName() : pickAgentName(this.sex, opts && opts.surname);
    this.surname = (opts && opts.surname) || surnameOf(this.name);   // 姓氏字段：固定姓优先，否则从名字推导（复姓取前两字；原住民「阿」无害）
    this.father = (opts && opts.father) || null;   // 父名（字符串）
    this.mother = (opts && opts.mother) || null;   // 母名（字符串）
    this.fatherId = (opts && opts.fatherId) || null; // 父稳定 id（v0.14.0 家谱跳转）
    this.motherId = (opts && opts.motherId) || null; // 母稳定 id（v0.14.0 家谱跳转）
    this.gen = (opts && opts.gen) || 1;            // 家族世代（v0.14.0：先民与原住民初代=1，子代=max(父母)+1）

    // 个体属性（0~1，人各不同）
    this.adventure = this.native ? randRange(0.5, 1) : randRange(0.05, 1); // 探索欲：高的常远行，低的恋家
    this.diligence = randRange(0.25, 1);   // 勤劳：影响干活效率
    // 岁数：1 游戏年（12 昼夜）长 1 岁；下限随 v0.6.4 育龄 20 对齐——初始队列必须含育龄内女性，
    // 否则开局仅个别适龄女性、早亡后（抑郁/意外）全境再无育龄人口（幼年长到 20 岁需 20 游戏年），
    // 世界必然陷入绝育崩盘（seed42 smoke 实测人口归零）
    this.age = randRange(20, 45);
    // 职业：探险家看探索欲，工匠看勤劳，其余按社会需求比例随机
    this.job = this.adventure > 0.75 ? "explorer"
             : this.diligence > 0.8 ? "builder"
             : _JOB_POOL[randInt(0, _JOB_POOL.length - 1)];
    // 喜好：与探索欲自洽——爱探索的人探索欲天然高，宅家的人天然低
    this.hobby = this.adventure > 0.7 ? "explore"
               : this.adventure < 0.22 ? "homebody"
               : _HOBBY_ROLL();
    this.hunger = randRange(85, 100);      // 100 = 吃饱（85 起步：开局到首批口粮落地约 45s，
                                           // 60 起步的居民会在头粮前饿穿进入必死病程——开局崩盘的种子）
    this.energy = randRange(55, 100);
    this.thirst = 100;                     // 水分：0~100，100 = 不渴（<30 找水喝，<8 持续脱水病倒）
    // 心情：0~100，100 = 开心（工作磨人、喜好回甘；<12 持续抑郁，走不出会郁结成疾）。
    // 初值走 id hash 确定性（80~100 起步），不消耗 rand 流——保持既有随机序列逐位一致（v0.5.0 契约）
    this.mood = 80 + hash2(this.id, 7777) * 20;
    this.depressed = false;                // 抑郁：什么都不想干，长期走不出会病倒
    this.cheerT = 0;                       // 尽兴而归：游乐园游玩后心情衰减放缓的剩余秒数
    this.drunkT = 0;                       // 醉酒剩余秒数（喝麦酒：移速放缓、饥饿衰减放缓）
    this.coffeeT = 0;                      // 咖啡因剩余秒数（喝咖啡：精力衰减放缓）
    // 乐事强度画像（v0.6.7）：每项乐事的愉悦倍率（JOY_TIERS 0.4~1.8）——hash2 确定性生成，
    // 不消耗 rand 流；主喜好键保底 JOY_HOBBY_MIN（none 无保底，衰减 ×0.8 的「看得开」语义不变）
    this.joyProfile = {};
    for (const k of SIM.JOY_KEYS) {
      let tier = SIM.JOY_TIERS[(hash2(this.id, SIM.JOY_SALTS[k]) * 5) | 0];
      if (k === _HOBBY_JOY[this.hobby]) tier = Math.max(tier, SIM.JOY_HOBBY_MIN);
      this.joyProfile[k] = tier;
    }
    this.mount = null;                     // 坐骑（驯服马；creature.riddenBy 指回自己时坐标由本侧同步）
    this.mountCd = 0;                      // 上马判定节流
    this.friend = null;                    // 挚友羁绊引用（v0.9.0：协同劳作/夜话结缘，零 rand 确定性判定）
    this.friendId = null;
    this.bonfireNear = false;
    this.friendNear = false;
    this.skill = 0;                        // 技艺专精（v0.10.0：0~1，劳作与学堂研习积累，最高 +35% 工效）
    this.academyNear = false;
    this.monumentNear = false;
    this.museumNear = false;
    this.marketNear = false;
    this.mentor = null;
    this.mentorId = null;
    this.relicsFound = 0;
    // 随身背包（冻结契约 v0.4.1）：10 个物理槽位装任意东西（slot = { item, n, haul? }，全空起步）
    this.pack = new Array(10).fill(null);
    this.face = "down";                    // 朝向：up/down/left/right（移动按实际位移更新，开工面向任务格）
    this.faceHoldT = 1;                    // 朝向持锁计时：1 = 不持锁（首次设向不受锁），切换后归 0 重新计锁
    this.home = null;                      // {x,y} 房屋
    this.task = null;
    this.path = null;
    this.pi = 0;
    this.state = "idle";                   // idle/walk/eat/sleep/work/drink/voyage
    this.thinkCd = randRange(0, 0.5);      // 决策冷却，防抖
    this.speed = SIM.AGENT_SPEED * randRange(0.85, 1.2);
    this.phase = rand() * 10;              // 动画相位
    this.starving = false;
  }

  update(dt) {
    this.phase += dt;
    this.thinkCd -= dt;
    // 朝向持锁计时累计（+dt 封顶 1；undefined 视为 1 首次不受锁）——faceTurn 的非反向变向闸门
    this.faceHoldT = Math.min(1, (this.faceHoldT === undefined ? 1 : this.faceHoldT) + dt);
    // 年龄：1 游戏年（12 昼夜）长 1 岁，寿命封顶
    this.age = Math.min(SPECIES_AGE.human.lifespan, this.age + dt / (SIM.DAY_LEN * SIM.YEAR_DAYS));

    // 航海中：一切需求冻结（船上有补给），坐标由船携带。
    // 例外——航海喜悦（v0.5.0 起 explore 专属，v0.6.7 放开全民）：出海按各自探险乐事强度回甘
    // （必须在早退之前处理，否则远航心情永远冻结；voyage 早退期间 likedJoyOf 不会被调，无双重计分）
    if (this.state === "voyage") {
      const mirAdd = world.mirage ? (SIM.MIRAGE_MOOD || 0.32) : 0;
      this.mood = Math.min(100, this.mood + (SIM.MOOD_LIKED_JOY * (this.joyProfile.explore || 1) + mirAdd) * dt);
      return;
    }

    // 被动点亮（v0.9.1+v0.10.0 内陆静驻缓存）：所有人类单位到达已点亮区边缘时立即点亮毗邻虚空；
    // 若 8 邻已全点亮且地图版本未变，原地驻留时跳过 8 邻重扫
    const px = Math.floor(this.x), py = Math.floor(this.y);
    this.litCd = (this.litCd || 0) - dt;
    if (px !== this._litX || py !== this._litY || this.litCd <= 0) {
      const skipInner = (px === this._litX && py === this._litY && this._litAll8 && this._litVer === _tileEditVer);
      this._litX = px; this._litY = py;
      this.litCd = 0.5;
      if (!skipInner) {
        if (tileAt(px, py) !== T.VOID) {
          let hitVoid = false;
          for (let i = 0; i < 8; i++) {
            const dx = _LIT_DIR8[i][0], dy = _LIT_DIR8[i][1];
            if (tileAt(px + dx, py + dy) === T.VOID) {
              revealArea(px + dx, py + dy, 7);
              hitVoid = true;
              break;
            }
          }
          this._litAll8 = !hitVoid;
          this._litVer = _tileEditVer;
        } else {
          this._litAll8 = false;
        }
      }
    }

    // ---- 登岛命名：第一个踏上未知岛屿的人为它取名，并就地升格为定居点 ----
    this.islandCheckCd = (this.islandCheckCd || 0) - dt;
    if (this.islandCheckCd <= 0) {
      this.islandCheckCd = 1;
      const tx = Math.floor(this.x), ty = Math.floor(this.y);
      const standing = tileAt(tx, ty);
      if (standing !== T.VOID && standing !== T.DEEP && standing !== T.WATER) {
        for (const o of world.islands) {
          if (o.name) continue;   // 已有名字的岛跳过
          if (Math.hypot(o.x - tx, o.y - ty) <= o.r + 1) {
            o.name = pickName(false);
            o.claimed = true;
            logMsg(`${this.name} 第一个登上未知岛屿，将它命名为「${o.name}」。`);
            // 命名即定居化：面积足够的岛立即立城（粮仓+建房+开荒），纳入版图
            if (o.r >= 5 && !world.settlements.some(s => Math.hypot(s.x - o.x, s.y - o.y) < o.r + 5)) {
              const sc = findSpot(o.x, o.y, 0, Math.max(4, o.r * 0.6), T.GRASS);
              if (sc) {
                setTile(sc.x, sc.y, T.HOUSE);
                world.houses.push({ x: sc.x, y: sc.y, granary: true });
                world.settlements.push({ x: sc.x, y: sc.y, name: o.name, level: 0, stock: { wood: 15, stone: 5, sand: 10 } });
                // 房与田围绕粮仓聚簇成村（确定性外扩 + 占位防撞；田链式锚定前一块，连片生长）
                const planned = new Set([sc.x + "," + sc.y]);
                for (let i = 0; i < 3; i++) {
                  const b = expandSpot(sc, 2, Math.max(8, o.r * 0.8), T.GRASS, planned) ||
                            findSpot(sc.x, sc.y, 2, Math.max(6, o.r * 0.8), T.GRASS);
                  if (b) { tasksAdd({ type: "BUILD", x: b.x, y: b.y, need: 10 }); planned.add(b.x + "," + b.y); }
                }
                let lastFarm = null;
                for (let i = 0; i < 2; i++) {
                  const refF = lastFarm || sc;
                  const f = expandSpot(refF, 1, Math.max(8, o.r), T.GRASS, planned) ||
                            findSpot(sc.x, sc.y, 3, Math.max(8, o.r), T.GRASS, [T.HOUSE, T.SITE]);
                  if (f) { tasksAdd({ type: "FARM", x: f.x, y: f.y, need: 9 }); planned.add(f.x + "," + f.y); lastFarm = f; }
                }
                logMsg(`「${o.name}」升格为定居点，先民渡海建设，粮仓落成。`);
                emit("expand");
                emit("island-settled", o);
              }
            }
            break;
          }
        }
      }
    }

    // ---- 死亡机制 ----
    // 老死：进入老年后每天判定，越老概率越高（60 岁日均 1%，此后每岁 +0.3%）
    if (this.age >= SPECIES_AGE.human.stages[2]) {
      this.oldAgeRoll = (this.oldAgeRoll || 0) + dt;
      if (this.oldAgeRoll >= SIM.DAY_LEN) {
        this.oldAgeRoll = 0;
        const over = this.age - SPECIES_AGE.human.stages[2];
        if (rand() < 0.01 + over * 0.003) { this.die("寿终正寝"); return; }
      }
    }
    // ---- 意外死亡（v0.5.8，极小概率的世界事故；概率 v0.6.0 config 化便于测试与调参）----
    // 每秒掷一次：崖边失足 / 浅滩遇鲨 / 进食噎住——概率调得极低，只是生活的无常点缀
    this.accCd = (this.accCd || 0) - dt;
    if (this.accCd <= 0) {
      this.accCd = 1;
      const ax = Math.round(this.x), ay = Math.round(this.y);
      const ACC = SIM.ACCIDENT || { cliff: 1 / 20000, shark: 1 / 15000, choke: 1 / 6000 };
      if (neighborsOf(ax, ay).some(p => tileAt(p.x, p.y) === T.CLIFF) && rand() < ACC.cliff) {
        this.die("在崖边失足坠落，当场身亡");
        return;
      }
      if (creatures.some(c => c.type === "shark" && !c.dead && Math.hypot(c.x - this.x, c.y - this.y) < 2.2) &&
          rand() < ACC.shark) {
        this.die("在浅滩戏水时被鲨鱼拖下了水");
        return;
      }
      if (this.state === "eat" && rand() < ACC.choke) {
        this.die("进食时狼吞虎咽，不幸噎住身亡");
        return;
      }
    }

    // 脱水：thirst<8 持续 DEHYDRY_TIME 秒 → 复用病倒机制（sickSource="thirst"，痊愈需水分恢复）
    if (this.thirst < 8) {
      this.dehydrT = (this.dehydrT || 0) + dt;
      if (!this.sick && this.dehydrT >= SIM.DEHYDRY_TIME) {
        this.sick = true;
        this.sickSource = "thirst";
        this.sickTime = 0;
        logThrottled(`${this.name} 脱水病倒了……`, 10);
      }
    } else this.dehydrT = 0;

    // ---- 心情与抑郁（v0.5.0）----
    // mood < MOOD_DEPRESS 持续 DEPRESS_TIME → 抑郁（放下手头一切活计）；
    // mood ≥ MOOD_RECOVER 持续 MOOD_RECOVER_TIME → 走出抑郁；抑郁累计 MOOD_SICK_TIME → 郁结成疾
    if (this.mood < SIM.MOOD_DEPRESS && !this.depressed) {
      this.depressT = (this.depressT || 0) + dt;
      if (this.depressT >= SIM.DEPRESS_TIME) {
        this.depressed = true;
        this.depressT = 0;
        this.depressAge = 0;
        if (this.task) this.abandonTask();   // 什么都不想干：在施工地也一并放下（工位释放，防死任务占名额）
        logMsg(`${this.name} 陷入了抑郁，对什么都提不起劲……`);
      }
    } else if (this.mood >= SIM.MOOD_DEPRESS) this.depressT = 0;
    if (this.depressed) {
      if (this.mood >= SIM.MOOD_RECOVER) {
        this.moodOkT = (this.moodOkT || 0) + dt;
        if (this.moodOkT >= SIM.MOOD_RECOVER_TIME) {
          this.depressed = false;
          this.moodOkT = 0;
          this.depressAge = 0;
          logMsg(`${this.name} 走出了抑郁的阴影，重新振作起来。`);
        }
      } else this.moodOkT = 0;
      if (this.depressed) {   // 走出判定可能在上一帧刚生效：仍抑郁才累计病倒计时
        this.depressAge = (this.depressAge || 0) + dt;
        if (!this.sick && this.depressAge >= SIM.MOOD_SICK_TIME) {
          this.sick = true;
          this.sickSource = "mood";
          this.sickTime = 0;
          logMsg(`${this.name} 郁结于心，病倒了。`);
        }
      }
    } else this.depressAge = 0;

    // 生病：饥饿或精力归零持续 30 秒 → 病倒；脱水（thirst<8）持续 40 秒 → 病倒；抑郁走不出 → 郁结成疾；
    //      再持续 60 秒无救治 → 死亡。痊愈条件：饱食与精力都恢复到 40 以上（脱水另需水分恢复；抑郁另需走出）
    const ailment = this.hunger <= 0 ? "hunger" : (this.energy <= 0 ? "energy" :
      (this.thirst < 8 ? "thirst" : (this.depressed && this.sickSource === "mood" ? "mood" : null)));
    if (ailment === "hunger" || ailment === "energy") {
      this.ailmentCd = (this.ailmentCd || 0) + dt;
      if (!this.sick && this.ailmentCd > 30) {
        this.sick = true;
        this.sickSource = ailment;
        this.sickTime = 0;
        logThrottled(`${this.name} 病倒了……`, 10);
      }
    } else {
      this.ailmentCd = 0;
    }
    // 病倒后的恶化与痊愈（脱水与饥饿/力竭共用同一条 60 秒不治线）
    if (this.sick && ailment) {
      this.sickTime += dt;
      if (this.sickTime > 60) {
        this.die(ailment === "hunger" ? "因长期饥饿病倒，不治身亡"
               : ailment === "thirst" ? "因脱水病倒，不治身亡"
               : ailment === "mood" ? "因长期抑郁病倒，不治身亡"
               : "积劳成疾，撒手人寰");
        return;
      }
    } else if (!ailment && this.sick && this.hunger > 40 && this.energy > 40 &&
               (this.sickSource !== "thirst" || this.thirst > 30) &&
               (this.sickSource !== "mood" || !this.depressed)) {
      this.sick = false;
      logThrottled(`${this.name} 痊愈了，重新投入生活。`, 20);
    }

    // ---- 骑乘（v0.6.10）：坐骑坐标同步与失效/下马解除（须在移动 step 计算前）----
    // 马被骑时自主行为冻结（creature.js 侧），坐标由骑手携带；坐骑死亡/易主/未驯化，
    // 或骑手离开 walk 态（骑乘只服务于赶路，decide 改道/到达转态在此集中解除）→ 下马
    if (this.mount) {
      const h = this.mount;
      if (h.dead || h.riddenBy !== this || !h.tamed || h.owner !== this || this.state !== "walk") {
        if (h.riddenBy === this) h.riddenBy = null;
        this.mount = null;
      } else {
        h.x = this.x; h.y = this.y;
      }
    }

    // 需求演化：按状态系数衰减（"run" 判定与渲染同口径：探索冲刺/高速赶路/追猎 且 处于行走态）。
    // 状态系数表在 config.js 的 SIM.STATE_*；eat/drink 等缺省态按 idle 口径兜底
    const stKey = this.state === "walk" &&
      (this.exploring || this.speed > 1.85 || (this.task && (this.task.type === "HUNT" || this.task.type === "CAPTURE")))
      ? "run" : this.state;
    const stMul = tbl => (tbl[stKey] !== undefined ? tbl[stKey] : tbl.idle);
    // 饮品效果：醉酒时饥饿衰减放缓（酒液充饥）；咖啡因生效时精力衰减放缓（提神）；夜晚篝火旁暖身省力（v0.9.0）
    this.hunger -= SIM.HUNGER_DECAY * stMul(SIM.STATE_HUNGER) * (this.drunkT > 0 ? SIM.BEER_HUNGER_FACTOR : 1) * dt;
    const winFestMul = (world.festival && world.festival.kind === "winter" && this.thinkCd < 1000) ? 0.82 : 1;
    const bfEnergyMul = winFestMul * ((!isDaytime() && this.bonfireNear && this.thinkCd < 1000) ? (SIM.BONFIRE_ENERGY_FACTOR || 0.78) : 1) * ((!isDaytime() && this.thinkCd < 1000 && typeof hasHousedRelic === "function" && hasHousedRelic("nightEnergy")) ? 0.90 : 1);
    if (this.state !== "sleep") this.energy -= SIM.ENERGY_DECAY * stMul(SIM.STATE_ENERGY) * (this.coffeeT > 0 ? SIM.COFFEE_ENERGY_FACTOR : 1) * bfEnergyMul * dt;
    this.thirst = Math.max(0, this.thirst - SIM.THIRST_DECAY * stMul(SIM.STATE_THIRST) * dt);
    if (world.rain && this.thinkCd < 1000 && this.state !== "sleep") {
      this.thirst = Math.min(100, this.thirst + (SIM.RAIN_THIRST_RELIEF || 0.08) * dt);
    }
    this.updateMood(dt, stMul);

    // 饮品效果计时：醉酒/咖啡因随时间消退
    if (this.drunkT > 0) this.drunkT = Math.max(0, this.drunkT - dt);
    if (this.coffeeT > 0) this.coffeeT = Math.max(0, this.coffeeT - dt);

    // 月光花光环 + 赏花/爬山/牧羊/篝火/挚友邻近扫描（1s 节流；花田夜游/乐事/牧羊/夜话的快乐）
    this.bloomCd = (this.bloomCd || 0) - dt;
    if (this.bloomCd <= 0) {
      this.bloomCd = 1;
      if (this.scanBloom === Agent.prototype.scanBloom &&
          this.scanFlower === Agent.prototype.scanFlower &&
          this.scanMountain === Agent.prototype.scanMountain) {
        this._scanSurroundings();
      } else {
        this.scanBloom();
        this.scanFlower();
        this.scanMountain();
      }
      this.pastureNear = false;
      if (this.hobby === "animal") {
        for (let i = 0; i < creatures.length; i++) {
          const c = creatures[i];
          if (c.dead || !c.pasture) continue;
          const dx = c.x - this.x, dy = c.y - this.y;
          if (dx > -4 && dx < 4 && dy > -4 && dy < 4 && dx * dx + dy * dy < 16) { this.pastureNear = true; break; }
        }
      }
      // 篝火广场暖意光环与挚友羁绊结缘（v0.9.0：thinkCd<1000 隔离测试冻结样本，hash2 零 rand 确定性）
      this.bonfireNear = false;
      if (this.thinkCd < 1000 && world.bonfires && world.bonfires.length) {
        const br = SIM.BONFIRE_R || 4, br2 = br * br;
        for (let i = 0; i < world.bonfires.length; i++) {
          const b = world.bonfires[i];
          const dx = b.x + 0.5 - this.x, dy = b.y + 0.5 - this.y;
          if (dx * dx + dy * dy <= br2) { this.bonfireNear = true; break; }
        }
      }
      if (this.friend && this.friend.dead) { this.friend = null; this.friendId = null; }
      this.friendNear = false;
      if (this.thinkCd < 1000) {
        if (this.friend) {
          const fdx = this.friend.x - this.x, fdy = this.friend.y - this.y;
          this.friendNear = (fdx * fdx + fdy * fdy <= 16);
        } else if (!this.depressed && !this.sick && this.age >= 12) {
          let cand = null;
          if (this.state === "work" && this.task && this.task.workers && this.task.workers.size >= 2) {
            for (const w of this.task.workers) {
              if (w !== this && !w.dead && !w.friend && w.age >= 12) { cand = w; break; }
            }
          } else if (this.bonfireNear || this.state === "play") {
            for (let i = 0; i < agents.length; i++) {
              const o = agents[i];
              if (o === this || o.dead || o.friend || o.age < 12 || o.thinkCd >= 1000) continue;
              const odx = o.x - this.x, ody = o.y - this.y;
              if (odx > -3 && odx < 3 && ody > -3 && ody < 3 && odx * odx + ody * ody < 9) { cand = o; break; }
            }
          }
          if (cand && hash2(this.id * 97 + cand.id * 31, world.time | 0) < 0.08) {
            this.friend = cand; this.friendId = cand.id;
            cand.friend = this; cand.friendId = this.id;
            this.friendNear = true; cand.friendNear = true;
            logThrottled(`${this.name} 与 ${cand.name} 在并肩劳作与夜话中结为挚友。`, 45);
          }
        }
      }
      // 学堂传道授业、纪功碑荣光、山麓温泉疗愈与虹光极光喜悦（v0.10.0+v0.14.0：1s 节流，thinkCd<1000 隔离单元测试冻结样本）
      this.academyNear = false;
      this.monumentNear = false;
      this.hotspringNear = false;
      if (this.thinkCd < 1000) {
        if (typeof academyNear === "function" && world.academies && world.academies.length) {
          this.academyNear = !!academyNear(this.x, this.y, SIM.ACADEMY_R || 12);
          if (this.academyNear && (this.age < 20 || this.state === "idle") &&
              academyNear(this.x, this.y, SIM.ACADEMY_TEACH_R || 6)) {
            this.skill = Math.min(1, (this.skill || 0) + (SIM.SKILL_YOUTH_GAIN || 0.004));
            this.mood = Math.min(100, this.mood + 0.18);
          }
        }
        if (typeof monumentNear === "function" && world.monuments && world.monuments.length) {
          this.monumentNear = !!monumentNear(this.x, this.y, SIM.MONUMENT_R || 6);
        }
        if (typeof hotspringNear === "function" && world.hotsprings && world.hotsprings.length) {
          this.hotspringNear = !!hotspringNear(this.x, this.y, SIM.HOTSPRING_R || 6);
          if (this.hotspringNear && this.state !== "sleep") {
            const winMul = (typeof seasonOf === "function" && seasonOf() === "winter") ? 1.35 : 1;
            this.mood = Math.min(100, this.mood + (SIM.HOTSPRING_MOOD || 0.42) * winMul);
            this.energy = Math.min(100, this.energy + (SIM.HOTSPRING_ENERGY || 1.35));
            if (this.depressT > 0) this.depressT = Math.max(0, this.depressT - 1.5);
          }
        }
        if (this.state !== "sleep") {
          if (world.rainbow && isDaytime()) {
            this.mood = Math.min(100, this.mood + (SIM.RAINBOW_MOOD || 0.28));
          }
          if (world.aurora && !isDaytime()) {
            this.mood = Math.min(100, this.mood + (SIM.AURORA_MOOD || 0.25));
          }
          if (world.mirage && isDaytime()) {
            this.mood = Math.min(100, this.mood + (SIM.MIRAGE_MOOD || 0.32));
          }
        }
        // 文明藏品阁人文光环、上古遗迹首见播报与百工师徒传艺（v0.16.0：1s 节流，零 rand 消耗）
        this.marketNear = false;
        if (typeof marketNear === "function" && world.markets && world.markets.length) {
          this.marketNear = !!marketNear(this.x, this.y, SIM.MARKET_R || 7);
          if (this.marketNear && this.state !== "sleep") {
            this.mood = Math.min(100, this.mood + 0.20);
          }
        }
        this.museumNear = false;
        if (typeof museumNear === "function" && world.museums && world.museums.length) {
          this.museumNear = !!museumNear(this.x, this.y, SIM.MUSEUM_R || 10);
          if (this.museumNear && this.state !== "sleep") {
            const jadeMul = (typeof hasHousedRelic === "function" && hasHousedRelic("mood")) ? 1.4 : 1;
            this.mood = Math.min(100, this.mood + (SIM.MUSEUM_MOOD || 0.36) * jadeMul);
            if (jadeMul > 1 && this.depressT > 0) this.depressT = Math.max(0, this.depressT - 1.2);
          }
        }
        if (world.ruins && world.ruins.length) {
          for (let ri = 0; ri < world.ruins.length; ri++) {
            const ru = world.ruins[ri];
            if (ru.discoverer) continue;
            const rdx = ru.x + 0.5 - this.x, rdy = ru.y + 0.5 - this.y;
            if (rdx * rdx + rdy * rdy <= 49) {
              ru.discoverer = this.name;
              logMsg(`秘境初现！${this.name} 在${ru.origin}发现了上古遗迹「${ru.name}」，残碑间灵光流转！`);
              break;
            }
          }
        }
        if (!this.depressed && !this.sick && this.state !== "sleep" && (this.skill || 0) >= (SIM.MENTOR_SKILL_MIN || 0.72)) {
          for (let ai = 0; ai < agents.length; ai++) {
            const ap = agents[ai];
            if (ap === this || ap.dead || ap.thinkCd >= 1000 || ap.state === "sleep" || ap.age < 8 || (ap.skill || 0) >= 0.50) continue;
            const adx = ap.x - this.x, ady = ap.y - this.y;
            if (adx > -3 && adx < 3 && ady > -3 && ady < 3 && adx * adx + ady * ady <= 9) {
              ap.skill = Math.min(1, (ap.skill || 0) + (SIM.MENTOR_GAIN || 0.0045));
              ap.mood = Math.min(100, ap.mood + 0.22);
              if (!ap.mentor) {
                ap.mentor = this.name;
                ap.mentorId = this.id;
                logThrottled(`薪火相传！百工宗师 ${this.name} 倾囊指点后辈 ${ap.name} 匠作诀窍。`, 75);
              }
              break;
            }
          }
        }
        // 山海神兽祥瑞沐浴（v0.15.0：1s 节流，thinkCd<1000 隔离冻结样本）
        this.mythicNear = null;
        const mr = SIM.MYTHIC_BLESS_R || 10, mr2 = mr * mr;
        for (let ci = 0; ci < creatures.length; ci++) {
          const c = creatures[ci];
          if (c.dead) continue;
          const cm = CREATURE_META[c.type];
          if (!cm || !cm.mythic) continue;
          const rad2 = c.type === "azure_dragon" ? (SIM.DRAGON_RAIN_R || 14) * (SIM.DRAGON_RAIN_R || 14) : mr2;
          const dx = c.x - this.x, dy = c.y - this.y;
          if (dx * dx + dy * dy <= rad2) {
            this.mythicNear = c.type;
            if (this.state !== "sleep") {
              if (c.type === "qilin") {
                this.mood = Math.min(100, this.mood + 0.50);
                this.energy = Math.min(100, this.energy + 0.60);
                if (this.depressT > 0) this.depressT = Math.max(0, this.depressT - 1.5);
              } else if (c.type === "azure_dragon") {
                this.mood = Math.min(100, this.mood + 0.45);
              } else if (c.type === "nine_tailed_fox") {
                this.mood = Math.min(100, this.mood + 0.38);
                this.skill = Math.min(1, (this.skill || 0) + 0.002);
              } else {
                this.mood = Math.min(100, this.mood + 0.32);
              }
            }
            break;
          }
        }
      }
      // 台风邻近（1s 节流缓存）：圈内的行人顶风跋涉，stepAlong 移速 ×TYPHOON_MAN
      this.stormNear = !!(world.storm && Math.hypot(world.storm.x - this.x, world.storm.y - this.y) < SIM.TYPHOON_R);
      // 上马判定（1s 节流，mountCd）：长途中（剩余路径 > RIDE_MOUNT_DIST）且身旁有自己
      // 驯服的空载马 → 骑上赶路（零 rand 消耗；短途不骑，骑乘只服务于赶路）
      if (this.mountCd > 0) this.mountCd -= 1;
      else if (!this.mount && this.state === "walk" && this.path &&
               (this.path.length - this.pi) > SIM.RIDE_MOUNT_DIST) {
        const rMax = SIM.RIDE_MOUNT_R, rMax2 = rMax * rMax;
        for (let i = 0; i < creatures.length; i++) {
          const c = creatures[i];
          if (c.dead || c.type !== "horse" || !c.tamed || c.owner !== this || c.riddenBy) continue;
          const dx = c.x - this.x, dy = c.y - this.y;
          if (dx > -rMax && dx < rMax && dy > -rMax && dy < rMax && dx * dx + dy * dy < rMax2) {
            this.mount = c; c.riddenBy = this; c.x = this.x; c.y = this.y; this.mountCd = 1;
            break;
          }
        }
      }
    }

    if (this.hunger <= 0) {
      this.hunger = 0;
      if (!this.starving) { this.starving = true; logThrottled("有人饿着肚子在挨饿！", 8); }
    } else this.starving = false;

    // 长期挨饿 → 迁居到食物充裕的街区（饥饿的后果不是死亡，是搬家）
    if (this.hunger < 10) this.starveT = (this.starveT || 0) + dt;
    else this.starveT = 0;
    if (this.starveT > 40) { this.starveT = 0; this.migrate(); }

    // ---- 背包路上自用（v0.4.1 槽位背包）：需求衰减后、决策（seekDrink 分支）前——
    // 包内有存货就地吃喝，不停步不换 state；包空才走 decide 里的 seekDrink/行程预算老路。
    // 取用顺序：自购（非 haul）槽优先，吃完才动搬运的口粮（同 item 的 haul 槽回退——
    // wood/stone/sand 的 haul 槽按 item 查找天然不在取食范围）----
    const pk = this.pack;
    if (pk && (this.hunger < SIM.PACK_LOW || this.thirst < SIM.PACK_LOW)) {
      if (this.hunger < SIM.PACK_LOW &&
          (packTake(pk, "food", 1) > 0 || packTake(pk, "food", 1, true) > 0)) {
        this.hunger = Math.min(100, this.hunger + SIM.PACK_RESTORE.food);
      }
      if (this.thirst < SIM.PACK_LOW) {
        if (packTake(pk, "water", 1) > 0 || packTake(pk, "water", 1, true) > 0) {
          this.thirst = Math.min(100, this.thirst + SIM.PACK_RESTORE.water);
        } else {
          // 无水但有其他饮品：依序取用果汁/麦酒/咖啡（恢复与副作用和城库饮用一致）
          const alt = packCount(pk, "juice") > 0 ? "juice" : packCount(pk, "beer") > 0 ? "beer" : packCount(pk, "coffee") > 0 ? "coffee" : null;
          if (alt) {
            packTake(pk, alt, 1);
            this.thirst = Math.min(100, this.thirst + SIM.PACK_RESTORE[alt]);
            if (alt === "juice") this.energy = Math.min(100, this.energy + SIM.PACK_JUICE_ENERGY);
            else if (alt === "beer") { this.drunkT = SIM.DRUNK_TIME; this.mood = Math.min(100, this.mood + SIM.MOOD_BEER * (this.joyProfile.drink || 1)); }
            else this.coffeeT = SIM.COFFEE_TIME;
          }
        }
      }
    }

    // 决策：thinkCd 门控 + 高倍速下的全局轮询预算（SCHED.decideBudget 由 main.js 按倍速设定，
    // headless 测试默认 Infinity 不受影响）——未轮到时稍后重试，保证决策频率与倍速解耦
    if (this.thinkCd <= 0) {
      this.thinkCd = 0.4 + rand() * 0.3;
      if (SCHED.decideBudget > 0) { SCHED.decideBudget--; this.decide(); }
      else this.thinkCd = 0.05;
    }

    switch (this.state) {
      case "walk": this.stepAlong(dt); break;
      case "eat": {
        // 城市内共享粮食：吃所在城市（无半径最近聚落）的库存
        const sc = ownerSettle(this.x, this.y);
        const st = sc && ensureStock(sc);
        if (st && st.food > 0) {
          st.food -= 1; this.hunger = 100;
          this.restockPack(sc);   // 粮仓结算顺路补给背包（补给点①）
          this.state = "idle";
        } else { this.state = "idle"; } // 本城没粮，回去等规划器开荒/挖塘
        break;
      }
      case "drink": {
        // 原地饮用 1 秒后结算：城库饮品扣库存 1 + 给效果；水井/河湖直饮 +100 无副作用
        this.drinkWait -= dt;
        if (this.drinkWait > 0) break;
        if (this.drinkRes && this.drinkCity) {
          const st = ensureStock(this.drinkCity);
          if ((st[this.drinkRes] || 0) > 0) {
            st[this.drinkRes] -= 1;
            this.thirst = Math.min(100, this.thirst + SIM.DRINK_RESTORE[this.drinkRes]);
            // 心情分档回复（v0.5.0）：酒最开心、果汁/咖啡其次、清水只是解渴
            //（v0.6.7：麦酒按 joyProfile.drink 分档——千杯少与沾酒眠，果汁/咖啡/清水不分档）
            this.mood = Math.min(100, this.mood + (SIM["MOOD_" + this.drinkRes.toUpperCase()] || 0) *
              (this.drinkRes === "beer" ? (this.joyProfile.drink || 1) : 1));
            if (this.drinkRes === "beer") { this.drunkT = SIM.DRUNK_TIME; logThrottled(`${this.name} 畅饮了麦酒，脚步都有点飘了。`, 20); }
            else if (this.drinkRes === "coffee") { this.coffeeT = SIM.COFFEE_TIME; logThrottled(`${this.name} 畅饮了热咖啡，精神抖擞。`, 20); }
            else if (this.drinkRes === "juice") { this.energy = Math.min(100, this.energy + 10); logThrottled(`${this.name} 畅饮了鲜果汁。`, 20); }
            else logThrottled(`${this.name} 畅饮了清水。`, 20);
          }
          // 库存恰被喝光：白跑一趟，等下次决策另寻水源
        } else {
          this.thirst = Math.min(100, this.thirst + SIM.DRINK_RESTORE.water);   // 井水/河水直饮（恢复量与城库清水同源：100）
          this.mood = Math.min(100, this.mood + SIM.MOOD_WATER);
          logThrottled(`${this.name} 趴在水边畅饮了一通。`, 20);
        }
        this.drinkRes = null; this.drinkCity = null;
        this.state = "idle";
        break;
      }
      case "sleep":
        this.energy += SIM.ENERGY_REGEN * dt;
        if (this.energy >= 100 || isDaytime()) this.state = "idle";
        break;
      case "play": {
        // 游玩驻留（v0.5.0 娱乐链）：到点结算心情；游乐园另给 cheerT 余韵（衰减 ×0.35，开心很持久）
        this.playWait -= dt;
        if (this.playWait <= 0) {
          const chimeMul = (typeof hasHousedRelic === "function" && hasHousedRelic("festival")) ? 1.25 : 1;
          const m = (SIM.PLAY_MOOD[this.playKind] || 10) * chimeMul;
          this.mood = Math.min(100, this.mood + m);
          if (this.playKind === "park") {
            this.cheerT = SIM.CHEER_TIME;
            logThrottled(`${this.name} 在游乐园玩了个痛快，尽兴而归。`, 30);
          } else if (this.playKind === "market") {
            const mCity = ownerSettle(this.x, this.y);
            if (mCity && ensureStock(mCity).food > 5 && this.pack) packAdd(this.pack, "food", 1, false);
            logThrottled(`${this.name} 在奇珍市集逛庙会淘货，尝了鲜食、满载欢喜而归。`, 30);
          } else if (this.playKind === "museum") {
            this.skill = Math.min(1, (this.skill || 0) + 0.015);
            this.depressT = 0;
            logThrottled(`${this.name} 在文明藏品阁瞻仰上古奇珍，眼界大开、心旷神怡。`, 30);
          } else if (this.playKind === "hotspring") {
            this.energy = Math.min(100, this.energy + 18);
            this.depressT = 0;
            logThrottled(`${this.name} 在山麓温泉泡了个暖汤，浑身疲乏一扫而空。`, 30);
          } else {
            logThrottled(`${this.name} 玩得很开心，心情舒畅多了。`, 30);
          }
          this.playCdUntil = world.time + (SIM.PLAY_CD || 120);
          this.state = "idle";
        }
        break;
      }
      case "work": this.doWork(dt); break;
    }
  }

  // 单遍合并邻域扫描（1s 节流，零数组分配）：一次 7×7 圈扫描同时更新月光花/赏花/爬山三项标志
  _scanSurroundings() {
    const bx = Math.round(this.x), by = Math.round(this.y);
    const bl = T.MOONBLOOM, br = T.BERRY, fr = T.FRUIT, mt = T.MOUNTAIN, cl = T.CLIFF;
    let bloom = false, flower = false, mountain = false;
    for (let dy = -3; dy <= 3; dy++) {
      const y = by + dy;
      for (let dx = -3; dx <= 3; dx++) {
        const t = tileAt(bx + dx, y);
        if (t === bl) { bloom = true; flower = true; }
        else if (t === br || t === fr) flower = true;
        else if (t === mt || t === cl) mountain = true;
      }
      if (bloom && flower && mountain) break;
    }
    this.bloomNear = bloom;
    this.flowerNear = flower;
    this.mountainNear = mountain;
  }

  // 月光花光环扫描（保留原型方法契约，兼容测试对单实例覆盖 scanFlower/scanMountain）
  scanBloom() {
    const bl = T.MOONBLOOM;
    if (bl === undefined) { this.bloomNear = false; return; }
    const bx = Math.round(this.x), by = Math.round(this.y);
    let near = false;
    for (let dy = -3; dy <= 3 && !near; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (tileAt(bx + dx, by + dy) === bl) { near = true; break; }
      }
    }
    this.bloomNear = near;
  }

  _scanNear(tiles, key) {
    const set = tiles.filter(v => v !== undefined);
    if (!set.length) { this[key] = false; return; }
    const bx = Math.round(this.x), by = Math.round(this.y);
    let near = false;
    for (let dy = -3; dy <= 3 && !near; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (set.includes(tileAt(bx + dx, by + dy))) { near = true; break; }
      }
    }
    this[key] = near;
  }

  scanFlower() {
    const bx = Math.round(this.x), by = Math.round(this.y);
    const bl = T.MOONBLOOM, br = T.BERRY, fr = T.FRUIT;
    let near = false;
    for (let dy = -3; dy <= 3 && !near; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const t = tileAt(bx + dx, by + dy);
        if ((br !== undefined && t === br) || (fr !== undefined && t === fr) || (bl !== undefined && t === bl)) { near = true; break; }
      }
    }
    this.flowerNear = near;
  }

  scanMountain() {
    const bx = Math.round(this.x), by = Math.round(this.y);
    const mt = T.MOUNTAIN, cl = T.CLIFF;
    let near = false;
    for (let dy = -3; dy <= 3 && !near; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const t = tileAt(bx + dx, by + dy);
        if ((mt !== undefined && t === mt) || (cl !== undefined && t === cl)) { near = true; break; }
      }
    }
    this.mountainNear = near;
  }

  // 最近娱乐设施（decide 2.95 用，结果含 null 缓存 2s，地形或园区变化即时失效）
  nearestFunSpot() {
    const cx = Math.round(this.x), cy = Math.round(this.y);
    const parksN = world.parks ? world.parks.length : 0;
    const moodLow = this.mood < 50;
    if (this.funScanT !== undefined && world.time - this.funScanT < 2 &&
        (this.funCache || (this.funScanVer === _tileEditVer && this.funScanX === cx && this.funScanY === cy &&
         this.funParksN === parksN && this.funMoodLow === moodLow))) {
      if (!this.funCache || (this.funParksN === parksN && this.funScanVer === _tileEditVer)) return this.funCache;
    }
    this.funScanT = world.time;
    this.funScanVer = _tileEditVer; this.funScanX = cx; this.funScanY = cy;
    this.funParksN = parksN; this.funMoodLow = moodLow;
    let park = null, parkD = Infinity;
    for (const p of (world.parks || [])) {
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      if (d < parkD) { parkD = d; park = { x: p.x, y: p.y, kind: "park" }; }
    }
    if (park && parkD < 80 && moodLow) { this.funCache = park; return park; }
    let best = null, bestD2 = Infinity;
    const R = 24;
    for (let dy = -R; dy <= R; dy++) {
      const dy2 = dy * dy;
      if (dy2 >= bestD2) continue;
      for (let dx = -R; dx <= R; dx++) {
        const d2 = dx * dx + dy2;
        if (d2 >= bestD2) continue;
        const t = tileAt(cx + dx, cy + dy);
        let kind = null;
        if (t === T.PAVILION) kind = "gazebo";
        else if (t === T.THEATER) kind = "theater";
        else if (t === T.ARENA) kind = "arena";
        else if (t === T.HOTSPRING) kind = "hotspring";
        else if (t === T.MUSEUM) kind = "museum";
        else if (t === T.MARKET) kind = "market";
        if (!kind) continue;
        bestD2 = d2;
        best = { x: cx + dx, y: cy + dy, kind };
      }
    }
    if (!best && park && parkD < 80) best = park;
    this.funCache = best;
    return best;
  }

  // 最近乐事景点（decide 2.9 用，逐圈周长扫描 + 零数组分配，结果含 null 缓存 2s）
  nearestJoySpot(kind) {
    const isClimb = kind === "climb";
    const key = isClimb ? "climbCache" : "flowerCache";
    if (key in this && world.time - (this[key + "T"] !== undefined ? this[key + "T"] : -9) < 2 &&
        (this[key] || this[key + "V"] === _tileEditVer)) return this[key];
    this[key + "T"] = world.time;
    this[key + "V"] = _tileEditVer;
    const t0 = isClimb ? T.MOUNTAIN : T.BERRY;
    const t1 = isClimb ? T.CLIFF : T.FRUIT;
    const t2 = isClimb ? -1 : T.MOONBLOOM;
    if (t0 === undefined && t1 === undefined && (t2 === undefined || t2 < 0)) { this[key] = null; return null; }
    const cx = Math.round(this.x), cy = Math.round(this.y);
    const match = (x, y) => {
      const t = tileAt(x, y);
      if (t !== t0 && t !== t1 && t !== t2) return null;
      if (walkable(x, y)) return { x, y };
      if (walkable(x + 1, y)) return { x: x + 1, y };
      if (walkable(x - 1, y)) return { x: x - 1, y };
      if (walkable(x, y + 1)) return { x, y: y + 1 };
      if (walkable(x, y - 1)) return { x, y: y - 1 };
      return null;
    };
    const R = 24;
    for (let r = 1; r <= R; r++) {
      const yT = cy - r, yB = cy + r, xL = cx - r, xR = cx + r;
      for (let x = xL; x <= xR; x++) { const s = match(x, yT); if (s) { this[key] = s; return s; } }
      for (let y = yT + 1; y <= yB - 1; y++) {
        let s = match(xL, y); if (s) { this[key] = s; return s; }
        s = match(xR, y); if (s) { this[key] = s; return s; }
      }
      for (let x = xL; x <= xR; x++) { const s = match(x, yB); if (s) { this[key] = s; return s; } }
    }
    this[key] = null;
    return null;
  }

  // 去乐事景点赏玩（decide 2.9 用）：走到花丛/山脚即到达（不新增 state），到达后 idle 驻留，
  // 靠 update 的 1s 邻近扫描（flowerNear/mountainNear）经 likedJoyOf 被动回心情
  goJoySpot(kind) {
    const spot = this.nearestJoySpot(kind);
    if (!spot || !this.goTo(spot.x, spot.y)) return false;
    this.state = "walk";
    this.onArrive = () => { this.state = "idle"; };
    return true;
  }

  // 心情演化（v0.5.0）：基准衰减 × 状态倍率（睡觉不衰减、改按 MOOD_SLEEP_REGEN 回复——
  // 睡一觉约 +30，是不花资源的慢通道自愈）；做喜好匹配的事 → 快乐回复；醉酒微醺持续回甘；
  // 月光花夜间光环；cheerT 余韵（游乐园尽兴而归）期间衰减 ×MOOD_CHEER_FACTOR
  updateMood(dt, stMul) {
    if (this.cheerT > 0) this.cheerT = Math.max(0, this.cheerT - dt);
    if (this.state === "sleep") {
      this.mood = Math.min(100, this.mood + SIM.MOOD_SLEEP_REGEN * dt);
      return;
    }
    let decay = SIM.MOOD_DECAY * stMul(SIM.STATE_MOOD) * (this.hobby === "none" ? 0.8 : 1);
    if (this.cheerT > 0) decay *= SIM.MOOD_CHEER_FACTOR || 0.35;
    if (this.monumentNear && this.thinkCd < 1000) decay *= SIM.MONUMENT_DECAY_FACTOR || 0.82;
    this.mood -= decay * dt;
    // 乐事回甘（v0.6.7；v0.9.0 春季赏花加成 ×SEASON_FLOWER_JOY）
    const jk = likedJoyOf(this);
    if (jk) {
      const sJoy = (jk === "flower" && typeof seasonOf === "function" && seasonOf() === "spring") ? (SIM.SEASON_FLOWER_JOY || 1.25) : 1;
      this.mood = Math.min(100, this.mood + SIM.MOOD_LIKED_JOY * (this.joyProfile[jk] || 1) * sJoy * dt);
    }
    if (this.drunkT > 0) this.mood = Math.min(100, this.mood + SIM.MOOD_DRUNK_JOY * dt);
    if (this.bloomNear && !isDaytime()) this.mood = Math.min(100, this.mood + 0.5 * dt);
    if (this.bonfireNear && !isDaytime() && this.thinkCd < 1000) this.mood = Math.min(100, this.mood + (SIM.BONFIRE_MOOD || 0.45) * dt);
    if (this.friendNear && this.thinkCd < 1000) this.mood = Math.min(100, this.mood + (SIM.FRIEND_MOOD || 0.25) * dt);
    if (world.festival && this.thinkCd < 1000 &&
        Math.hypot((world.festival.x || 0) - this.x, (world.festival.y || 0) - this.y) <= SIM.SETTLEMENT_RADIUS + 6) {
      this.mood = Math.min(100, this.mood + (SIM.FESTIVAL_MOOD || 0.42) * ((typeof hasHousedRelic === "function" && hasHousedRelic("festival")) ? 1.25 : 1) * dt);
    }
    // 流星夜（v0.6.14；v0.9.0 星象台奇观落成后活跃居民流星观星喜悦翻倍）
    if (world.meteor && !this.sick) {
      const obsMul = (this.thinkCd < 1000 && world.observatories && world.observatories.length > 0) ? (SIM.OBSERVATORY_METEOR_MUL || 2.0) : 1;
      this.mood = Math.min(100, this.mood + (SIM.METEOR_MOOD || 0) * obsMul * dt);
    }
    if (this.mood < 0) this.mood = 0;
  }

  decide() {
    if (this.state === "sleep" || this.state === "drink" || this.state === "play") return;
    // 有明确目的地的行走途中不做重新决策，防止反复重设路径；
    // 例外（行程预算抢救）：按当前路径剩余距离推算到达时的渴/饿值，预计跌破生命线 →
    // 放弃当前目的地先吃喝（任务不清空，复工由下方"手上有任务但走丢了"分支承接）。
    // 正在赶去吃/喝的路上不抢救（目的地本身就是解药，弃了反而抖动活锁）。
    if (this.state === "walk" && this.onArrive && this.path && this.pi < this.path.length) {
      const remain = (this.path.length - this.pi) / Math.max(0.1, this.speed);
      const thArr = this.thirst - remain * SIM.THIRST_DECAY * 1.5;   // 1.5 = 冲刺(run)系数包络，宁早勿晚
      const huArr = this.hunger - remain * SIM.HUNGER_DECAY * 1.5;
      if (thArr < SIM.SAFE_THIRST || huArr < SIM.SAFE_HUNGER) {
        const dest = this.path[this.path.length - 1];
        const w = this.thirst < 30 ? this.nearestWaterSpot() : null;
        const f = this.hunger < 30 ? this.nearestFoodSpot() : null;
        // 救援途中（送搁浅动物回栖息地）豁免：路程短且使命必达，弃程反而把认领锁变成幽灵锁
        const headingToCure = this.rescuing ||
          (w && w.x === dest.x && w.y === dest.y) || (f && f.x === dest.x && f.y === dest.y);
        if (!headingToCure) {
          this.path = null; this.onArrive = null; this.state = "idle";
          // 真弃程时解开身上的认领锁：否则搁浅动物被不再赶路的「幽灵救援者」锁死到 timeout
          if (this.rescuing) {
            if (this.rescuing.rescuer === this) this.rescuing.rescuer = null;
            this.rescuing = null;
          }
        }
      }
    }
    if (this.state === "walk" && this.onArrive) return;
    const night = !isDaytime();

    // 1. 累了或天黑 → 回家睡（工作可以被打断，活着比干活重要）
    //    白天低体力会 sleep↔idle 抖动（isDaytime 即醒）：抖动期间不吃不喝会渴死/饿死——生命需求优先于休息
    if ((this.energy < 18 || (night && this.energy < 92)) && this.hunger >= 30 && this.thirst >= 30) {
      this.goSleep();
      return;
    }
    // 2. 饿了 → 就近取食（最近的农田或粮仓）。城库确有粮才动身：空库白跑会把人锁进
    //    「走→eat 失败→再走」死循环——本分支恒先于 2.5 喝水与 3 领任务，开局粮尽时
    //    居民会被掐断饮水与劳作，又渴又饿死在粮仓门口（探针实测 9/12 人死于这条隧道，
    //    死锁 #18 残留的真正根源；有粮时行为与旧版完全一致）
    if (this.hunger < 30) {
      const dest = this.nearestFoodSpot();
      const fcity = dest && ownerSettle(dest.x, dest.y);
      if (dest && (!fcity || ensureStock(fcity).food > 0) && this.goTo(dest.x, dest.y)) {
        this.state = "walk";
        this.onArrive = () => { this.state = "eat"; };
        return;
      }
    }
    // 2.5 渴了 → 喝水（确定性触发，无概率门；必须先于领任务——防工蜂化渴死）
    if (this.thirst < 30 && this.seekDrink()) return;
    // 2.8 救助被困动物：施工改变地形后，搁浅的动物需要有人送回栖息地（紧急事项，优先于领任务；喜爱牲畜者更积极）
    //     任务在身者同样响应：救援是短途使命，任务引用保留，放归后经「手上有任务」分支自动复工——
    //     否则全员在岗时救援无人可派（旧版只轮空手者，谁有空全看运气）。受困者（trapUntil，见 goTo）不参与
    //     抑郁者不参与（什么都不想干）
    //     受困扫描 1s 全局节流（v0.5.0）：生物扩容后 decide 高频全表扫成为热点——结果缓存共享，
    //     认领条件（rescuer/carriedBy/存活）在使用前重验，失效即强制重扫
    if (!this.voyaging && !this.depressed && world.time >= (this.trapUntil || 0)) {
      if (world.time - _rescueScan.t > 1) {
        _rescueScan.t = world.time;
        _rescueScan.victim = creatures.find(c => !c.dead && !c.carriedBy && !c.rescuer &&
          (c.strandT || 0) > 3 && c.type !== "bird" && c.type !== "fish" &&
          (!c.noRescueT || world.time > c.noRescueT)) || null;
      }
      let victim = _rescueScan.victim;
      if (victim && (victim.dead || victim.carriedBy || victim.rescuer || (victim.strandT || 0) <= 3)) {
        _rescueScan.t = -9; victim = null;   // 缓存失效：下帧重扫
      }
      if (victim && rand() < (this.hobby === "animal" ? 0.5 : 0.15)) {
        if (this.goTo(victim.x, victim.y)) {
          victim.rescuer = this;
          this.rescuing = victim;
          this.state = "walk";
          this.onArrive = () => this.pickupAnimal(victim);
          return;
        }
        victim.noRescueT = world.time + 60;   // 暂时无法接近：冷却重试，不永久放弃
        _rescueScan.t = -9;
      }
    }

    // 2.9 心情低落 → 找乐子（v0.5.0 喝一杯；v0.6.7 扩展）：按每人乐事强度加权随机挑去处——
    //     喝酒（城库有酒/果汁才去，不拿白水糊弄）、赏花（就近花丛/果树）、爬山（就近山脚），
    //     选中项落地失败（无货/无景点/不可达）依次回退其他候选，全落空冷却 JOY_CD 防连帧重试；
    //     抑郁者跳过（连开心都懒得找，只能靠睡觉与运气自愈）
    if (!this.depressed && this.mood < SIM.MOOD_SEEK &&
        this.hunger >= 30 && this.thirst >= 30 && world.time >= (this.joyUntil || 0)) {
      const cands = [
        { w: this.joyProfile.drink || 1, act: () => this.seekDrink(["beer", "juice"]) },
        { w: this.joyProfile.flower || 1, act: () => this.goJoySpot("flower") },
        { w: this.joyProfile.climb || 1, act: () => this.goJoySpot("climb") },
      ];
      // 加权无放回抽样排出尝试顺序（decide 本就是随机路径，允许消耗 rand 流）
      const order = [];
      while (cands.length) {
        let sum = 0;
        for (const c of cands) sum += c.w;
        let r = rand() * sum, i = 0;
        for (; i < cands.length - 1; i++) { r -= cands[i].w; if (r < 0) break; }
        order.push(cands.splice(i, 1)[0]);
      }
      let gone = false;
      for (const c of order) { if (c.act()) { gone = true; break; } }
      if (gone) return;
      this.joyUntil = world.time + SIM.JOY_CD;
    }

    // 2.95 游玩（v0.5.0 娱乐链）：心情不满且附近有娱乐设施 → 去玩（凉亭/戏台/斗兽场/游乐园）。
    //     mood<45 必去，45~70 看心情掷骰；玩过有 PLAY_CD 冷却；抑郁者连玩都提不起劲；
    //     粮食紧张（<2 天消耗）时不游玩——肚子比开心优先，防娱乐挤垮食物链
    if (!this.depressed && this.hunger >= 30 && this.thirst >= 30 && this.energy > 25 &&
        totalFood() > agents.length * 2 &&
        world.time >= (this.playCdUntil || 0) &&
        (this.mood < 45 || (this.mood < SIM.PLAY_SEEK && rand() < 0.15))) {
      const spot = this.nearestFunSpot();
      if (spot) {
        if (this.goTo(spot.x, spot.y)) {
          this.state = "walk";
          this.onArrive = () => { this.state = "play"; this.playKind = spot.kind; this.playWait = SIM.PLAY_TIME[spot.kind] || 4; };
          return;
        }
        this.playCdUntil = world.time + 60;   // 设施不可达：冷却后重试（路修好再去）
      }
    }

    // 3. 领任务干活（受困者跳过：寻路必败只会把远处任务的 blockedCount 刷到冻结；抑郁者不想干活）
    if (!this.depressed && !this.task && world.time >= (this.trapUntil || 0)) {
      // 保险：手上有产出先就地登记入库（否则领新任务 → 旧产出被下次完工覆盖而蒸发）
      if (packHaulCount(this.pack) > 0) this.deposit();
      const t = tasksTake(this);
      if (t) {
        // 劳动保护：路程耗能（ENERGY_DECAY 0.9/s ÷ 船速 1.7 格/s 往返）预估不足 → 先睡觉，防止远途过劳死
        const d = Math.abs(t.x - this.x) + Math.abs(t.y - this.y);
        // 领远任务先补给背包（补给点③）：远途自给粮水，减少中途跑粮仓/水井的往返
        if (d > SIM.PACK_RESTOCK_DIST) this.restockPack(ownerSettle(this.x, this.y));
        if (this.energy < Math.min(95, 18 + d * (this.job === "explorer" ? 0.4 : 0.75))) { this.goSleep(); return; }   // 探索者耐走（系数减半）
        // 生命需求先行：渴跌破临界平线不接新任务（thirst<35 与分支 2.5 喝水线同档——
        // 旧版 min(65,22+d×1.7) 行程门曾把渴值常驻 30~65 区间的居民全数拦成「渴而不工」，
        // 打水任务因此恒 0 工人；现直饮/城库水恢复量已匹配低衰减，平线即可，且 seekDrink
        // 是自带出口的（喝完回来必过线）。任务老化因子保证远任务最终仍会被领走，不会死任务）。
        // 例外：近处的打水任务豁免——终点就是水井边，渴人打水顺路自饮（打水若也被拦，
        // 半数劳力沦为纯喝水人口，城库水永远攒不起来）；远水不救近渴，远的仍先喝。
        // hunger 门保持距离线：探针实测它不是过度拦截源（开局 famine 中 0 次拦截；
        // 全程 ~19% 拦截在吃完一顿 hunger=100 后自愈），压平徒增随机流漂移无收益
        if (this.thirst < 35 && !(t.type === "FETCH_WATER" && d <= 30)) { this.seekDrink(); return; }
        if (this.hunger < Math.min(55, 18 + d * 1.3)) return;
        this.task = t;
        t.workers.add(this);
        if (this.goTo(t.x, t.y)) {
          this.state = "walk";
          this.onArrive = () => { this.state = "work"; this.faceTo(t.x + 0.5, t.y + 0.5); };   // 开工面向任务格
          return;
        }
        // 去不了工地 → 记一次"路不通"，累计 3 次该任务冻结（等周边改造后解锁）
        t.blockedCount = (t.blockedCount || 0) + 1;
        this.abandonTask();
        return;
      }
    } else if (!this.depressed && this.task && this.state !== "work" && this.state !== "walk") {
      // 手上有任务但走丢了（被打断）→ 继续去工地
      const tk = this.task;   // 闭包捕获：onArrive 触发时任务可能已被协同完工释放
      if (this.goTo(tk.x, tk.y)) { this.state = "walk"; this.onArrive = () => { this.state = "work"; this.faceTo(tk.x + 0.5, tk.y + 0.5); }; return; }
    }
    // 3.5 搬运：身上有产出（haul 槽）先送回仓库入库（名称即语义：仓库里的才算资源）；抑郁者不搬
    if (!this.depressed && packHaulCount(this.pack) > 0 && this.state === "idle") {
      const s = nearestSettlement(Math.round(this.x), Math.round(this.y));
      if (s && this.goTo(s.x, s.y)) {
        this.state = "walk";
        this.onArrive = () => this.deposit();
        return;
      }
      this.deposit();   // 仓库不可达的兜底（就地登记入库）
    }

    // 3.8 航海：探险家/向往远方的居民从码头坐船出海开拓（消耗联合木材造船）；抑郁者不出海
    if (!this.depressed && !this.task && !this.voyaging && world.docks.length &&
        (this.job === "explorer" || this.hobby === "explore") && this.adventure > 0.4 &&
        rand() < 0.08) {
      const dock = world.docks.reduce((b, d) =>
        !b || Math.abs(d.x - this.x) + Math.abs(d.y - this.y) < Math.abs(b.x - this.x) + Math.abs(b.y - this.y) ? d : b, null);
      if (dock && this.goTo(dock.x, dock.y)) {
        this.state = "walk";
        this.onArrive = () => this.startVoyage(dock);
        return;
      }
    }

    // 3.95 专职探索者：前沿螺旋探索——找到最近「陆地与虚空接壤」的前沿格前往大面积点亮；
    //      局部扫不到前沿（或前沿被水隔开）时倾向出海（航海回退，点亮新海域后前沿自然出现）
    if (!this.depressed && this.job === "explorer" && !this.task && !this.voyaging && this.energy > 30 && this.hunger > 40) {
      // 前沿扫描节流：每 8 sim 秒一次（v0.5.0 原 2s——80 格螺旋扫是热点，前沿推进速度用不着高频）
      if (world.time - (this.frontScanT || -9) > 8) {
        this.frontScanT = world.time;
        this.frontCache = findFrontier(Math.floor(this.x), Math.floor(this.y), 80);   // 扫描 80 格：点亮推进后新前沿仍在视野
      }
      const front = this.frontCache;
      if (front) {
        if (this.goTo(front.x, front.y)) {
          this.state = "walk";
          this.onArrive = () => {
            this.state = "idle";
            // 到达前沿：大面积点亮 + 连击（次级斑块圆心距严格约束在两斑块最小内切半径之和内，杜绝跨虚空飞地）
            if (tileAt(front.x, front.y) !== T.VOID) {
              const obsR = ((world.observatories && world.observatories.length > 0) ? (SIM.OBSERVATORY_REVEAL_BONUS || 3) : 0) + ((typeof hasHousedRelic === "function" && hasHousedRelic("reveal")) ? 2 : 0);
              const r1 = 12 + Math.round(this.adventure * 6) + obsR;
              const r2 = 10 + obsR;
              revealArea(front.x, front.y, r1);
              const minD2 = r1 * 0.42, maxD2 = (r1 + r2) * 0.52;
              for (let k = 0; k < 2; k++) {
                const ang = rand() * Math.PI * 2, d2 = minD2 + rand() * Math.max(1.5, maxD2 - minD2);
                const px = Math.round(front.x + Math.cos(ang) * d2), py = Math.round(front.y + Math.sin(ang) * d2);
                revealArea(px, py, r2);
              }
            }
          };
          return;
        }
        this.frontCache = null;   // 前沿被水隔开不可达：清缓存，转出海判定
      }
      if (!front && world.docks.length && rand() < 0.5) {
        const dock = world.docks.reduce((b, d) =>
          !b || Math.abs(d.x - this.x) + Math.abs(d.y - this.y) < Math.abs(b.x - this.x) + Math.abs(b.y - this.y) ? d : b, null);
        if (dock && this.goTo(dock.x, dock.y)) {
          this.state = "walk";
          this.onArrive = () => this.startVoyage(dock);
          return;
        }
      }
    }

    // 4. 探索欲：高探索欲的居民会主动向未知远方进发（点亮虚空、发现新岛）；抑郁者连远方都懒得看
    if (!this.depressed && !this.task) {
      if (this.exploring) {
        // 探索旅程进行中：精力/饥饿尚可且腿数未满 → 继续向外延伸（专职探索者不受腿数限制）
        if (this.energy > 30 && this.hunger > 40 &&
            this.exploreLegs < (this.job === "explorer" ? Infinity : 2 + this.adventure * 4)) {
          this.exploreLegs++;
          this.exploreLeg();
          return;
        }
        this.exploring = null;   // 探索结束
      } else if (this.state === "idle" && rand() < SIM.EXPLORE_CHANCE * this.adventure) {
        // 选方向：8 向采样，优先「虚空出现最近」的方向
        let best = null;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + rand() * 0.5;
          const dx = Math.cos(a), dy = Math.sin(a);
          let voidAt = Infinity;
          for (let k = 4; k <= 18; k++) {
            if (tileAt(Math.round(this.x + dx * k), Math.round(this.y + dy * k)) === T.VOID) { voidAt = k; break; }
          }
          if (!best || voidAt < best.voidAt) best = { dx, dy, voidAt };
        }
        if (best && best.voidAt < Infinity) {
          this.exploring = best;
          this.exploreLegs = 0;
          logThrottled("有居民怀着探索的欲望向未知的远方进发。", 20);
          this.exploreLegs++;
          this.exploreLeg();
          return;
        }
      }
    }

    // 5. 闲逛（恋家的人活动半径更小）
    if (this.state === "idle") {
      const homebody = this.adventure < 0.3;
      const tx = Math.floor(this.x) + randInt(homebody ? -2 : -5, homebody ? 2 : 5);
      const ty = Math.floor(this.y) + randInt(homebody ? -2 : -5, homebody ? 2 : 5);
      if (this.goTo(tx, ty)) this.state = "walk";
    }
  }

  // 入库：把搬运的产出（haul 槽）登记进仓库（粮食与其他资源一致：进所属城市库存，城市内共享）。
  // 非 haul 槽不动——自己的口粮与工具不上缴；暂无归属聚落则货留在包里下次再送（不蒸发）
  deposit() {
    const p = this.pack;
    if (!p || packHaulCount(p) <= 0) return;
    const s = ownerSettle(Math.round(this.x), Math.round(this.y));
    if (!s) return;
    const st = ensureStock(s);
    let hauled = false;
    for (let i = 0; i < p.length; i++) {
      const sl = p[i];
      if (!sl || !sl.haul) continue;
      st[sl.item] += sl.n;
      p[i] = null;
      hauled = true;
    }
    if (hauled) this.restockPack(s);   // 入库结算顺路补给背包（补给点②）
  }

  // 背包补给（补给点③见 decide 领远任务分支；工具不补——首次执行对应工作时自动领取，永久持有）：
  // food 补至 3、water 补至 2、果汁/麦酒/咖啡各补 1，有城库货才拿并扣城库 stock（堆叠上限 PACK_STACK 封顶）
  restockPack(city) {
    const st = city && ensureStock(city);
    const p = this.pack;
    if (!st || !p) return;
    for (const k of Object.keys(SIM.PACK_RESTOCK)) {
      const have = packCount(p, k);   // 非 haul 计数（补给进自己的槽，不混入搬运货）
      const want = Math.min(SIM.PACK_RESTOCK[k] - have, (SIM.PACK_STACK[k] || 0) - have, st[k] || 0);
      if (want > 0) {
        const got = packAdd(p, k, want);   // 实装数可能 < want（无空格时）：按实装扣城库
        if (got > 0) st[k] -= got;
      }
    }
  }

  // 死亡结算：释放任务与住房，通知世界（背包产出就地登记——拓荒者的遗物不白白散失）
  die(reason) {
    if (this.dead) return;
    this.dead = true;
    this.deathReason = reason;   // 死因随行（v0.5.9 死亡广播用）
    if (this.task) { tasksRelease(this.task, this); this.task = null; }
    if (this.rescuing) { this.rescuing.rescuer = null; this.rescuing = null; }   // 释放被困动物的认领锁
    if (this.friend && this.friend.friend === this) {
      this.friend.friend = null; this.friend.friendId = null; this.friend.friendNear = false;
    }
    this.friend = null; this.friendId = null;
    if (packHaulCount(this.pack) > 0) this.deposit();   // 遗产：搬运产出就地登记入库
    this.home = null;
    logMsg(`${this.name} ${reason}，享年 ${Math.floor(this.age)} 岁。`);
    emit("agent-death", this);
  }

  // 抱起搁浅动物：找最近的可达栖息地（水生物种由岸边送回水中），动身前往。
  // v0.5.0 加固：岸边不可达（跨海峡）曾直接放弃认领 → 无限「认领→失败→再认领」直到动物
  // 超过搁浅死亡线——现在多轮换候选栖息地重试，全败才放弃并给 noRescueT 冷却
  pickupAnimal(c) {
    if (c.dead || c.rescuer !== this) { this.rescuing = null; return; }
    const want = c.type === "whale" ? T.DEEP : (CREATURE_META[c.type].habitat === "water" ? T.WATER : T.GRASS);
    let carried = false;
    for (let attempt = 0; attempt < 4 && !carried; attempt++) {
      // 栖息格 + 小人可站立的岸边格配对（水格本身不可通行，从岸边把动物送下水）
      let spot = null, stand = null;
      for (let i = 0; i < 6 && !spot; i++) {
        const s = findSpot(Math.round(this.x), Math.round(this.y), 2, 30, want);
        if (!s) break;
        if (want === T.GRASS) { spot = s; stand = s; break; }   // 陆生直接走到放归点
        const sh = neighborsOf(s.x, s.y).find(p => walkable(p.x, p.y));
        if (sh) { spot = s; stand = sh; }
      }
      if (!spot) break;   // 附近找不到栖息地：放弃
      c.carriedBy = this;
      c.strandT = 0;
      if (this.goTo(stand.x, stand.y)) {
        this.state = "walk";
        this.onArrive = () => this.releaseAnimal(c, spot);
        carried = true;
      } else {
        c.carriedBy = null;   // 这处岸边不可达：换下一候选（跨海峡的放归点走不过去）
      }
    }
    if (!carried) {
      // 尽力了仍送不到：放下动物原地等待 + 60s 冷却（防无限认领循环耗尽搁浅耐受时长）
      c.rescuer = null;
      this.rescuing = null;
      c.noRescueT = world.time + 60;
    }
  }

  // 到达放归点：动物回到栖息地，恢复自由
  releaseAnimal(c, spot) {
    c.carriedBy = null;
    if (!c.dead) {
      c.x = spot.x + 0.5; c.y = spot.y + 0.5;
      c.strandT = 0; c.target = null;
      logMsg(`${this.name} 把被困的${CREATURE_META[c.type].name}送回了安全的栖息地。`);
    }
    c.rescuer = null;
    this.rescuing = null;
    this.state = "idle";
  }

  // 驾小渔船出海捕鱼：造船耗少量联合木材，近海鱼点起网，满舱返航卸货（船逻辑见 shipTick 渔船分支）
  startFishingTrip(dock) {
    if (this.voyaging || this.state === "voyage") return false;   // 已在海上的人不能再出海
    const water = neighborsOf(dock.x, dock.y).find(p => tileAt(p.x, p.y) === T.WATER);
    if (!water) { logThrottled("码头旁没有足够的水域停渔船。", 40); return; }
    // 木材安全余量：留 12 木给通路工程（桥/填海优先于渔船，防止工程被造船饿死）
    if (jointStock("wood") < SIM.BOAT_COST + 12) {
      logThrottled("木材不足，无力打造渔船。", 40);
      return;
    }
    jointConsume("wood", SIM.BOAT_COST);
    world.ships.push({
      x: water.x + 0.5, y: water.y + 0.5,
      ang: rand() * Math.PI * 2, sailor: this, state: "fishing",
      boat: true, hold: 0, fishCd: 0, target: pickFishingSpot(dock), revealCd: 0, dist: 0,
    });
    this.state = "voyage";
    this.voyaging = true;
    this.task = null;
    logMsg(`${this.name} 驾着小渔船出海捕鱼了。`);
    emit("ship-launch", { x: water.x, y: water.y });
    return true;
  }

  // 出海远航：造船消耗联合木材，装载粮草做补给，登船后航向未知海域（船逻辑见 world.shipTick）
  startVoyage(dock) {
    const water = neighborsOf(dock.x, dock.y).find(p => tileAt(p.x, p.y) === T.WATER);
    if (!water) { logThrottled("码头旁没有足够的水域停船。", 40); return; }
    // 先探明码头周边水域（点亮生成真实地形，避免朝向落入"VOID 生成后变陆地"的陷阱）
    revealArea(water.x, water.y, 9);
    // 初始朝向：均匀扫描 24 个方位角找前方 3 格开阔的方向（确定性，地理允许即必命中）
    let ang = -1;
    for (let k = 0; k < 24; k++) {
      const tAng = (k / 24) * Math.PI * 2 + rand() * 0.15;
      let open = true;
      for (let d = 1.5; d <= 3; d += 0.5) {
        const t = tileAt(Math.round(water.x + Math.cos(tAng) * d), Math.round(water.y + Math.sin(tAng) * d));
        if (t !== T.VOID && t !== T.DEEP && t !== T.WATER) { open = false; break; }
      }
      if (open) { ang = tAng; break; }
    }
    if (ang < 0) { logThrottled("码头周边水路不畅，远航船无法出港。", 40); return; }
    // 同样留木材安全余量给通路工程
    if (jointStock("wood") < SIM.SHIP_COST + 12) {
      logThrottled("木材不足，无法造船远航。", 40);
      return;
    }
    jointConsume("wood", SIM.SHIP_COST);
    // 装载补给（粮食）：从码头所属城市库存装粮，有多少装多少，不满也出海
    const portCity = ownerSettle(dock.x, dock.y);
    const supply = portCity ? ensureStock(portCity).food : 0;
    const load = Math.min(SIM.SHIP_PROVISION_LOAD, Math.floor(supply));
    if (load < SIM.SHIP_PROVISION_LOAD) {
      logMsg(`${this.name} 的船粮草不满（${load}/${SIM.SHIP_PROVISION_LOAD}），仍执意扬帆出海。`);
    }
    if (portCity) ensureStock(portCity).food -= load;
    world.ships.push({
      x: water.x + 0.5, y: water.y + 0.5,
      ang, sailor: this, state: "sailing",
      prov: load, dist: 0, revealCd: 0,
    });
    this.state = "voyage";
    this.voyaging = true;
    this.task = null;
    logMsg(`航海家 ${this.name} 从码头扬帆出海，驶向未知的海域。`);
    emit("ship-launch", { x: water.x, y: water.y });
  }

  // 探索延伸一腿：从小人当前位置贴身向前点亮（斑块最小内切半径必覆盖脚下格），然后走向点亮区
  exploreLeg() {
    const ax = Math.floor(this.x), ay = Math.floor(this.y);
    const dist = 2.5 + rand() * 2.5;
    const tx = Math.round(this.x + this.exploring.dx * dist);
    const ty = Math.round(this.y + this.exploring.dy * dist);
    const obsR = ((world.observatories && world.observatories.length > 0) ? (SIM.OBSERVATORY_REVEAL_BONUS || 3) : 0) + ((typeof hasHousedRelic === "function" && hasHousedRelic("reveal")) ? 2 : 0);
    const dMain = Math.hypot(tx - ax, ty - ay);
    revealArea(tx, ty, Math.max(dMain * 1.8 + 2, randRange(7.5, SIM.REVEAL_RADIUS) + obsR));
    // 走向点亮区前沿（而非跳过它）
    const stepTo = Math.min(dist, 5);
    const gx = Math.round(this.x + this.exploring.dx * stepTo);
    const gy = Math.round(this.y + this.exploring.dy * stepTo);
    if (this.goTo(gx, gy)) {
      this.state = "walk";
      this.onArrive = () => { this.state = "idle"; };
      return;
    }
    // 前沿走不通（点亮后仍是海/山）→ 尝试侧向一次（同样保证点亮斑块必覆盖脚下格）
    const sx = Math.round(this.x + (this.exploring.dx * 0.7 - this.exploring.dy * 0.7) * dist);
    const sy = Math.round(this.y + (this.exploring.dy * 0.7 + this.exploring.dx * 0.7) * dist);
    const dSide = Math.hypot(sx - ax, sy - ay);
    revealArea(sx, sy, Math.max(dSide * 1.8 + 2, randRange(6, SIM.REVEAL_RADIUS * 0.7) + obsR * 0.7));
    if (this.goTo(sx, sy)) {
      this.state = "walk";
      this.onArrive = () => { this.state = "idle"; };
      return;
    }
    logThrottled("探索者抵达了已知世界的边缘，止步于茫茫大海。", 25);
    this.exploring = null;
    this.state = "idle";
  }

  goSleep() {
    if (this.home && this.goTo(this.home.x, this.home.y)) {
      this.state = "walk";
      this.onArrive = () => { this.state = "sleep"; };
    } else {
      this.state = "sleep"; // 没家，就地睡（心情差点，v1 不建模心情）
    }
  }

  // 最近的进食点：粮仓（含新区粮仓）或任一农田，避免全城挤一个仓
  nearestFoodSpot() {
    return nearestFoodTo(this.x, this.y).spot;
  }

  // 最近可直饮水源：水井（T.WELL，世界未定义该 tile 前容错跳过）或河湖浅水格（须有可站立格）。
  // 口渴是高频决策，结果缓存 2 秒防重复全图扫描（找不到也缓存，避免连帧重扫）
  nearestWaterSpot() {
    const cx = Math.round(this.x), cy = Math.round(this.y);
    if (this.waterScanT !== undefined && world.time - this.waterScanT < 2 &&
        (this.waterCache || (this.waterScanVer === _tileEditVer && this.waterScanX === cx && this.waterScanY === cy))) {
      return this.waterCache;
    }
    this.waterScanT = world.time;
    this.waterScanVer = _tileEditVer; this.waterScanX = cx; this.waterScanY = cy;
    const well = typeof T.WELL === "number" ? T.WELL : -1;   // 水井 tile（缺省容错）
    const check = (x, y) => {
      const t = tileAt(x, y);
      if (t !== T.WATER && t !== well) return null;
      if (walkable(x, y)) return { x, y };
      if (walkable(x + 1, y)) return { x: x + 1, y };
      if (walkable(x - 1, y)) return { x: x - 1, y };
      if (walkable(x, y + 1)) return { x, y: y + 1 };
      if (walkable(x, y - 1)) return { x, y: y - 1 };
      return null;
    };
    for (let r = 1; r <= 40; r++) {
      const yT = cy - r, yB = cy + r, xL = cx - r, xR = cx + r;
      for (let x = xL; x <= xR; x++) { const s = check(x, yT); if (s) { this.waterCache = s; return s; } }
      for (let y = yT + 1; y <= yB - 1; y++) {
        let s = check(xL, y); if (s) { this.waterCache = s; return s; }
        s = check(xR, y); if (s) { this.waterCache = s; return s; }
      }
      for (let x = xL; x <= xR; x++) { const s = check(x, yB); if (s) { this.waterCache = s; return s; } }
    }
    this.waterCache = null;
    return null;
  }

  // 寻水解渴（decide 2.5 与领任务行程门共用）：成功派出取水行程 → true，找不到水源 → false
  // ① 城库存有饮品：去最近聚落粮仓饮用（缺省按 coffee > juice > beer > water，有货者优先喝高阶；
  //    传 prefer 数组（如找乐子的 ["beer","juice"]）则按偏好序取用，城库无货 → false，不退而求其次）
  // ② 城库无饮品（或无城可归）：找最近水井/河湖水格直饮
  seekDrink(prefer) {
    const sc = nearestSettlement(Math.round(this.x), Math.round(this.y));
    const stk = sc && ensureStock(sc);
    let pick = null;
    if (stk) {
      const order = Array.isArray(prefer) ? prefer : DRINK_ORDER;
      for (const r of order) if ((stk[r] || 0) > 0) { pick = r; break; }
    }
    if (!pick && Array.isArray(prefer)) return false;   // 偏好落空：找乐子不能拿白水解，交由调用方冷却兜底
    if (pick && sc && this.goTo(sc.x, sc.y)) {
      this.state = "walk";
      this.onArrive = () => { this.state = "drink"; this.drinkWait = 1; this.drinkRes = pick; this.drinkCity = sc; };
      return true;
    }
    const w = this.nearestWaterSpot();
    if (w && this.goTo(w.x, w.y)) {
      this.state = "walk";
      this.onArrive = () => { this.state = "drink"; this.drinkWait = 1; this.drinkRes = null; this.drinkCity = null; };
      return true;
    }
    return false;   // ③ 找不到任何水源：调用方回退后续分支
  }

  // 面向某点（world 坐标）：开工面向任务格是显式朝向——绕过持锁迟滞直接设（并重置计锁）；
  // 移动朝向由 stepAlong 按实际位移实时更新
  faceTo(px, py) {
    const dx = px - this.x, dy = py - this.y;
    if (dx === 0 && dy === 0) return;   // 原地：保持最后朝向
    this.face = faceOf(dx, dy);
    this.faceHoldT = 0;
  }

  // 设置去 (tx,ty) 的路径；顺带处理"路被堵"→ 触发移山填海
  // 浮点坐标取整必须用 Math.floor：负坐标段（出生区跨 y<0）用 |0 会向零截断错一行——
  // 站在 y=-3 行草地上的居民被当成 y=-2 行的山体，寻路起点落在不可通行格上必败，
  // 表现为「在粮仓门口活活渴死饿死」（开局连环死亡的真正根源，探针实锤）
  goTo(tx, ty) {
    const sx = Math.floor(this.x), sy = Math.floor(this.y);
    const r = findPath(sx, sy, tx, ty);
    if (r && r.path) {
      this.path = r.path; this.pi = 0;
      return true;
    }
    // 起点受困检测：脚下连通块又小又不含目标（房/树/围栏/水面完工把人围进死角）→
    // 挤到 2 格内最近的圈外开放格（施工缝隙）后重试寻路；找不到出口才标记受困 60s。
    // 否则围困是连环死亡陷阱：受困者喝不到水吃不到粮必然病死，还会垄断救援掷骰、
    // 把远处任务的 blockedCount 刷到冻结
    let res = r;
    if (r && !r.compBig && !walkComponentHas(sx, sy, Math.floor(tx), Math.floor(ty))) {
      const out = findEscapeSpot(sx, sy);
      if (out) {
        this.x = out.x + 0.5; this.y = out.y + 0.5;
        logThrottled(`${this.name} 被施工围在了死角，从缝隙里挤了出来。`, 60);
        res = findPath(Math.floor(this.x), Math.floor(this.y), tx, ty);
        if (res && res.path) { this.path = res.path; this.pi = 0; return true; }
      } else {
        if (world.time >= (this.trapUntil || 0)) logThrottled(`${this.name} 被施工围在了死角，暂时动弹不得。`, 60);
        this.trapUntil = world.time + 60;
      }
    }
    // 不可达：如果挡路的是山/水/树，有概率立项改造（协作修路的来源之一）
    if (res && res.blocked && rand() < 0.6) {
      const b = res.blocked;
      const t = tileAt(b.x, b.y);
      const meta = TILE_META[t];
      if (meta.diggable) {
        // 山/树/竹：单格立项开凿（总量护栏：物种扩容后跨海不可达的 blocked 会 endless 立项——40 条封顶）
        const exist = tasks.list.find(k => !k.done && k.x === b.x && k.y === b.y);
        if (!exist && tasksPending("DIG").length < 40) {
          tasksAdd({ type: "DIG", x: b.x, y: b.y });
          logThrottled(`通路受阻：(${b.x},${b.y}) 的${meta.name}挡住了去路，立项改造。`, 15);
        }
      } else if (t === T.WATER || t === T.DEEP) {
        // 跨水：链式桥——立项首格（blocked 必邻工人所站格，必可达），带朝目标方向与剩余步数；
        // 建成后 tasksFinish 沿方向续立下一格（remain 递减到 0 停，桥不无限穿海），
        // 工人跟进过桥，走到新桥头再续——细长桥线直通对岸
        const dup = tasks.list.some(k => !k.done && k.x === b.x && k.y === b.y);
        // 同海峡只架一条桥：25 格内已有桥则不另起炉灶，小水塘绕行不架桥；路线严格走 4-连通正交栈道杜绝 45° 斜角断链
        if (!dup && !nearAny(b.x, b.y, [T.BRIDGE], 25) && !waterRegionSmall(b.x, b.y, 12) && tasksPending("BRIDGE", true).length < 40) {
          const itx = Math.floor(tx), ity = Math.floor(ty);
          const pts = buildOrthoCorridorPts(b.x, b.y, itx, ity, 36, Math.abs(ity - b.y) > Math.abs(itx - b.x));
          tasksAdd({ type: "BRIDGE", x: b.x, y: b.y,
            corridor: { pts, idx: 1, remain: Math.max(0, pts.length - 1) } });
          logThrottled(`通路受阻：(${b.x},${b.y}) 的水域挡住了去路，开始架桥。`, 15);
        }
      } else if (meta.fillable) {
        // 其余可填格（罕见）：兜底单格填平
        if (!tasks.list.some(k => !k.done && k.x === b.x && k.y === b.y)) tasksAdd({ type: "FILL", x: b.x, y: b.y });
      }
    }
    return false;
  }

  // 迁居：放弃旧居，搬到最近进食点旁"还有名额"的房子
  migrate() {
    this.home = null;
    if (!world.houses.length) return;
    const spot = this.nearestFoodSpot();
    const occMap = {};
    for (let i = 0; i < agents.length; i++) {
      const hm = agents[i].home;
      if (hm) {
        const k = hm.x + "," + hm.y;
        occMap[k] = (occMap[k] || 0) + 1;
      }
    }
    let best = null, bestD = Infinity;
    for (let i = 0; i < world.houses.length; i++) {
      const h = world.houses[i];
      if ((occMap[h.x + "," + h.y] || 0) >= 3) continue;
      const d = Math.abs(h.x - spot.x) + Math.abs(h.y - spot.y);
      if (d < bestD) { bestD = d; best = h; }
    }
    if (best) this.home = { x: best.x, y: best.y };
    logThrottled("饥民迁居：一批人搬往食物充裕的街区。", 60);
  }

  abandonTask() {
    if (!this.task) return;
    tasksRelease(this.task, this);
    this.task = null;
    this.state = "idle";
  }

  stepAlong(dt) {
    if (!this.path || this.pi >= this.path.length) {
      this.path = null;
      if (this.onArrive) { const f = this.onArrive; this.onArrive = null; f(); }
      else this.state = "idle";
      return;
    }
    const target = this.path[this.pi];
    const gx = target.x + 0.5, gy = target.y + 0.5;
    const dx = gx - this.x, dy = gy - this.y;
    const dist = Math.hypot(dx, dy);
    const footT = this.thinkCd < 1000 ? tileAt(Math.floor(this.x), Math.floor(this.y)) : 0;
    const roadMul = (footT === T.BRIDGE || footT === T.PATH) ? 1.12 : 1;
    const step = this.speed * dt * roadMul * (this.drunkT > 0 ? SIM.DRUNK_SPEED_FACTOR : 1) *
                 (this.mount ? SIM.RIDE_SPEED_FACTOR : 1) *
                 (this.stormNear ? SIM.TYPHOON_MAN : 1);   // 石路/木桥畅行 +12% / 醉酒放缓 / 骑马提速 / 台风顶风
    if (dist <= step) {
      this.x = gx; this.y = gy;
      this.pi++;
    } else {
      this.x += (dx / dist) * step;
      this.y += (dy / dist) * step;
    }
    // 朝向：按本帧实际位移主轴更新——走 faceTurn 持锁迟滞（斜向阶梯步不抖动，反向即时掉头）
    if (dist > 1e-6) {
      faceTurn(this, dx, dy);
    }
  }

  doWork(dt) {
    const t = this.task;
    if (!t) { this.state = "idle"; return; }
    if (t.done) { this.task = null; this.state = "idle"; return; }   // 任务已被其他工人完成（防御网）

    // 狩猎/捕获：猎物会跑，实时追踪；猎物消失则任务作废
    // 水生猎物（鱼群）不追踪——渔人守在立项给的岸边格，圈养水域由任务结算处理
    let gx = t.x, gy = t.y, chaseR = 2.2;
    if (t.creature) {
      if (t.creature.dead) { this.abandonTask(); return; }
      const waterPrey = CREATURE_META[t.creature.type].habitat === "water";
      if (!waterPrey) {
        gx = t.creature.x - 0.5; gy = t.creature.y - 0.5;
        chaseR = 5;
        const d = Math.hypot(gx + 0.5 - this.x, gy + 0.5 - this.y);
        if (d > 6) {
          if (this.goTo(Math.round(gx), Math.round(gy))) { this.state = "walk"; this.onArrive = () => { this.state = "work"; this.faceTo(gx + 0.5, gy + 0.5); }; }
          else this.abandonTask();
          return;
        }
      }
    }
    const d = Math.abs((gx + 0.5) - this.x) + Math.abs((gy + 0.5) - this.y);
    if (d > chaseR) {
      if (this.goTo(gx, gy)) { this.state = "walk"; this.onArrive = () => { this.state = "work"; this.faceTo(gx + 0.5, gy + 0.5); }; }
      else this.abandonTask();
      return;
    }
    // 干活：建造类推进任务进度；改造类直接磨 tile 血量（勤劳的人手快）
    let effort = SIM.WORK_EFFORT * (0.7 + this.diligence * 0.6) * dt;
    // 猎犬助阵：主人狩猎且随行狗在 6 格内 → 效率 ×1.5
    if (t.type === "HUNT") {
      for (const c of creatures) {
        if (c.type === "dog" && !c.dead && Math.hypot(c.x - this.x, c.y - this.y) < 6) {
          effort *= 1.5;
          logThrottled("猎犬紧紧咬住猎物的退路，狩猎顺利多了。", 40);
          break;
        }
      }
    }
    // 工具加成（v0.4.1 槽位背包）：持有对应工具（首次执行该类工作自动领取，永久持有）→ 进度 ×1.2。
    // 加成加在 effort 源头：doWork 的进度制（t.progress += effort）与 DIG 的 workTile 磨血
    // （workTile(t, effort)）两条进度路径共用这一个变量，一处乘算两处生效
    const tool = taskToolOf(t);
    if (tool && packCount(this.pack, tool) > 0) effort *= SIM.PACK_TOOL_BONUS;
    // 技艺专精与学堂研习（v0.10.0：thinkCd<1000 隔离单元测试样本；学堂旁熟练度成长翻倍，满级提速 +35%）
    if (this.thinkCd < 1000) {
      const gainMul = (this.academyNear ? (SIM.SKILL_ACADEMY_MUL || 2.0) : 1) * (this.mythicNear === "nine_tailed_fox" ? 1.35 : 1) * (this.museumNear ? 1.15 : 1) * ((typeof hasHousedRelic === "function" && hasHousedRelic("skill")) ? 1.18 : 1);
      this.skill = Math.min(1, (this.skill || 0) + (SIM.SKILL_GAIN || 0.0025) * gainMul * dt);
      effort *= 1 + this.skill * (SIM.SKILL_MAX_BONUS || 0.35);
      if (typeof hasHousedRelic === "function" && hasHousedRelic("build") && (t.type === "BUILD" || t.type === "BRIDGE" || t.type === "MUSEUM" || t.type === "ACADEMY" || t.type === "MONUMENT")) effort *= 1.10;
    }
    // 工程资源检查：架桥耗木材、造陆耗沙土、筑浅耗石材（联合库存，跨聚落汇总），不足则挂起等补给
    if (t.type === "BRIDGE" || t.type === "FILL" || t.type === "SHOAL") {
      const cost = TASK_RESOURCE_COST[t.type];
      const res = Object.keys(cost)[0];
      if (jointStock(res) < cost[res]) {
        logThrottled(`${res === "wood" ? "木材" : res === "stone" ? "石材" : "沙土"}不足，工程暂停等待补给。`, 30);
        return;
      }
      t.progress += effort;
      if (t.progress >= (t.need || 0)) {
        jointConsume(res, cost[res]);   // 完工结算资源
        this.task = null;
        this.state = "idle";
        tasksFinish(t, this);           // 传入工匠实例以支持紧邻下一节桥面的桥工接力
      }
      this.energy -= SIM.ENERGY_DECAY * dt * 0.5;
      return;
    }
    if (t.type === "DIG") {
      // 伐木/采石：磨 tile 血量，产出由 tasksFinish 直接入包（haul 槽，回仓入库）
      const r = workTile(t, effort);
      if (r && r.done) {
        tasksFinish(t, this, r.was);   // 完成任务，传入改造前 tile 判定产出（死锁 #16 的 was 语义）
        this.task = null;
        this.state = "idle";           // 下一轮决策将回仓入库
      }
    } else {
      // 其余任务一律进度制（建造/农牧/畜牧/采集/狩猎等），防止无出口的假 workTile 卡死
      t.progress += effort;
      if (t.progress >= t.need) {
        tasksFinish(t, this);   // 完成任务，产出已由 tasksFinish 入包（haul 槽）
        this.task = null;
        this.state = "idle";    // 下一轮决策将回仓入库
      }
    }
    this.energy -= SIM.ENERGY_DECAY * dt * 0.5;
  }
}

// 零分配局部连通块缓冲（半径 ≤41 恒落在 85×85 局部窗内，彻底消除 Set 与字符串拼接开销）
const _WC_SPAN = 96, _WC_HALF = 48;
const _wcStamp = new Int32Array(_WC_SPAN * _WC_SPAN);
const _wcQx = new Int32Array(128), _wcQy = new Int32Array(128);
let _wcGen = 0;

// 起点连通块是否覆盖目标（容量 41 的局部 flood fill）：块小且不含目标 = 起点被施工围死；
// 块达到 41 上限即视为健康（大组件必有出路，远处/窗外目标不可达属正常失败，不判受困）
function walkComponentHas(sx, sy, tx, ty, cap) {
  cap = cap || 41;
  if (cap > 45) {
    // 超大 cap 自定义调用兼容路径
    const seen = new Set([sx + "," + sy]);
    const q = [[sx, sy]];
    while (q.length) {
      const [cx, cy] = q.pop();
      if (cx === tx && cy === ty) return true;
      for (const p of neighborsOf(cx, cy)) {
        const k = p.x + "," + p.y;
        if (seen.has(k) || !walkable(p.x, p.y)) continue;
        if (seen.size >= cap) return true;
        seen.add(k); q.push([p.x, p.y]);
      }
    }
    return false;
  }
  _wcGen++;
  if (_wcGen >= 0x7fffffff) { _wcStamp.fill(0); _wcGen = 1; }
  const x0 = sx - _WC_HALF, y0 = sy - _WC_HALF;
  _wcStamp[_WC_HALF * _WC_SPAN + _WC_HALF] = _wcGen;
  let top = 0, seenN = 1;
  _wcQx[top] = sx; _wcQy[top] = sy; top++;
  while (top > 0) {
    top--;
    const cx = _wcQx[top], cy = _wcQy[top];
    if (cx === tx && cy === ty) return true;
    for (let k = 0; k < 4; k++) {
      const nx = cx + _PF_DX[k], ny = cy + _PF_DY[k];
      const idx = (ny - y0) * _WC_SPAN + (nx - x0);
      if (_wcStamp[idx] === _wcGen || !walkable(nx, ny)) continue;
      if (seenN >= cap) return true;
      _wcStamp[idx] = _wcGen;
      seenN++;
      _wcQx[top] = nx; _wcQy[top] = ny; top++;
    }
  }
  return false;
}

// 受困脱身：从 (sx,sy) 螺旋 2 格内找第一个「不在脚下小连通块里」的可站立格（刚围拢的施工缝隙）。
function findEscapeSpot(sx, sy) {
  _wcGen++;
  if (_wcGen >= 0x7fffffff) { _wcStamp.fill(0); _wcGen = 1; }
  const x0 = sx - _WC_HALF, y0 = sy - _WC_HALF;
  _wcStamp[_WC_HALF * _WC_SPAN + _WC_HALF] = _wcGen;
  let top = 0, seenN = 1;
  _wcQx[top] = sx; _wcQy[top] = sy; top++;
  while (top > 0 && seenN < 41) {
    top--;
    const cx = _wcQx[top], cy = _wcQy[top];
    for (let k = 0; k < 4; k++) {
      const nx = cx + _PF_DX[k], ny = cy + _PF_DY[k];
      const idx = (ny - y0) * _WC_SPAN + (nx - x0);
      if (_wcStamp[idx] === _wcGen || !walkable(nx, ny)) continue;
      _wcStamp[idx] = _wcGen;
      seenN++;
      if (seenN >= 41) break;
      _wcQx[top] = nx; _wcQy[top] = ny; top++;
    }
  }
  for (let rr = 1; rr <= 2; rr++) {
    for (let dy = -rr; dy <= rr; dy++) {
      for (let dx = -rr; dx <= rr; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rr) continue;   // 只扫当前圈
        const x = sx + dx, y = sy + dy;
        const idx = (y - y0) * _WC_SPAN + (x - x0);
        if (_wcStamp[idx] === _wcGen || !walkable(x, y)) continue;
        return { x, y };
      }
    }
  }
  return null;
}

// 螺旋向外找最近的前沿格：可站立陆地且 4 邻含 VOID（探索者的目标点；只扫局部，成本受 maxR 约束）。
// v0.5.0 性能：内联 4 邻判定（neighborsOf 每格分配数组是扫描热点），调用方另有 2s→8s 节流
function findFrontier(cx, cy, maxR) {
  // 逐圈周长直读（v0.6.15 性能收口）：与旧「整方格内圈选 + continue」的访问顺序逐位一致
  //（上行 → 左右边 → 下行），但省掉每圈 (2r+1)² 的空转迭代——80 格无解扫描从 ~68 万次循环
  // 降到 ~2.6 万次（此前单次可达 ~100ms，多探索者 8s 节流下仍构成长跑主要开销）
  for (let r = 1; r <= maxR; r++) {
    const yT = cy - r, yB = cy + r, xL = cx - r, xR = cx + r;
    for (let x = cx - r; x <= cx + r; x++) {
      if (walkable(x, yT) && (tileAt(x + 1, yT) === T.VOID || tileAt(x - 1, yT) === T.VOID ||
          tileAt(x, yT + 1) === T.VOID || tileAt(x, yT - 1) === T.VOID)) return { x, y: yT };
    }
    for (let y = cy - r + 1; y <= cy + r - 1; y++) {
      if (walkable(xL, y) && (tileAt(xL + 1, y) === T.VOID || tileAt(xL - 1, y) === T.VOID ||
          tileAt(xL, y + 1) === T.VOID || tileAt(xL, y - 1) === T.VOID)) return { x: xL, y };
      if (walkable(xR, y) && (tileAt(xR + 1, y) === T.VOID || tileAt(xR - 1, y) === T.VOID ||
          tileAt(xR, y + 1) === T.VOID || tileAt(xR, y - 1) === T.VOID)) return { x: xR, y };
    }
    for (let x = cx - r; x <= cx + r; x++) {
      if (walkable(x, yB) && (tileAt(x + 1, yB) === T.VOID || tileAt(x - 1, yB) === T.VOID ||
          tileAt(x, yB + 1) === T.VOID || tileAt(x, yB - 1) === T.VOID)) return { x, y: yB };
    }
  }
  return null;
}

// 从 (x,y) 的连通浅水格数（只走 WATER）是否 ≤cap——小池塘不需要架桥
function waterRegionSmall(x, y, cap) {
  const seen = new Set([x + "," + y]);
  const q = [[x, y]];
  let count = 1;
  while (q.length) {
    const [cx, cy] = q.pop();
    for (const p of neighborsOf(cx, cy)) {
      const k = p.x + "," + p.y;
      if (seen.has(k)) continue;
      if (tileAt(p.x, p.y) !== T.WATER) continue;
      seen.add(k); count++;
      if (count > cap) return false;
      q.push([p.x, p.y]);
    }
  }
  return true;
}

function isDaytime() {
  return world.timeOfDay > SIM.NIGHT_END && world.timeOfDay < SIM.NIGHT_START;
}

// 节流日志：同类消息 minGap（sim 秒）内只发一次；时间倒流（读旧档/重置世界）时自动复位防锁死
const _logLast = {};
function logThrottled(text, minGap) {
  const now = world.time;
  const gap = minGap || 30;
  const prev = _logLast[text];
  if (prev !== undefined && prev <= now && now - prev < gap) return;
  _logLast[text] = now;
  logMsg(text);
}

function agentResetCaches() {
  _rescueScan.t = -9;
  _rescueScan.victim = null;
  for (const k of Object.keys(_logLast)) delete _logLast[k];
}


"use strict";
// ============ 模拟调度：出生 / 规划器（需求聚合） / 主更新 ============

const agents = [];

function spawnAgent(x, y, native, opts) {
  const a = new Agent(x, y, native, opts);
  agents.push(a);
  return a;
}

// 发现岛上的原住民部落：友好相遇，帮他们盖第一座居所，并纳入世界体系
onEvent("discovery", isl => {
  carveRiver(isl);                                 // 显现的岛可能带河流
  populateIslandCreatures(Math.round(isl.x), Math.round(isl.y), Math.ceil(isl.r));   // 岛上兽群
  if (typeof trySpawnIslandRuin === "function") trySpawnIslandRuin(isl);   // 远洋未知岛屿伴生上古遗迹秘境（零 rand）
  if (rand() >= 0.6) return;                       // 60% 的发现岛有原住民
  let born = 0;
  for (let i = 0; i < 30 && born < 2 + randInt(0, 2); i++) {
    const spot = findSpot(Math.round(isl.x), Math.round(isl.y), 0, Math.max(3, isl.r), T.GRASS);
    if (spot) { spawnAgent(spot.x, spot.y, true); born++; }
  }
  if (!born) return;
  const s = findSpot(Math.round(isl.x), Math.round(isl.y), 2, Math.max(5, isl.r), T.GRASS);
  if (s) tasksAdd({ type: "BUILD", x: s.x, y: s.y, need: 10 });
  logMsg(`探险队与远方原住民部落友好相遇（${born} 人），并为他们筹划第一座居所。`);
});

// 全局：离 (x,y) 最近的进食点（主粮仓 + 新区粮仓 + 农田）
// exclude: 排除与该坐标重合的粮仓（测锚点自身缺粮程度时用）
function nearestFoodTo(x, y, exclude) {
  let bestX = world.store.x, bestY = world.store.y, useStore = true;
  let bestD = Math.abs(bestX - x) + Math.abs(bestY - y);
  const ex = !!exclude, exX = ex ? exclude.x : 0, exY = ex ? exclude.y : 0;
  const farms = world.farms;
  for (let i = 0; i < farms.length; i++) {
    const f = farms[i];
    if (f.crop === "coffee") continue;   // 咖啡田不产粮：不算进食点
    if (ex && f.x === exX && f.y === exY) continue;
    const d = Math.abs(f.x - x) + Math.abs(f.y - y);
    if (d < bestD) { bestD = d; bestX = f.x; bestY = f.y; useStore = false; }
  }
  const houses = world.houses;
  for (let i = 0; i < houses.length; i++) {
    const h = houses[i];
    if (!h.granary) continue;
    if (ex && h.x === exX && h.y === exY) continue;
    const d = Math.abs(h.x - x) + Math.abs(h.y - y);
    if (d < bestD) { bestD = d; bestX = h.x; bestY = h.y; useStore = false; }
  }
  return { spot: useStore ? world.store : { x: bestX, y: bestY }, dist: bestD };
}

// 一群点的重心
function centroidOf(list) {
  if (!list.length) return null;
  let sx = 0, sy = 0;
  for (const a of list) { sx += a.x; sy += a.y; }
  return { x: sx / list.length, y: sy / list.length };
}

// 给无房小人分配房屋（一房三户，与"房屋容量 = 房数×3"的口径一致）
// 评分 = 离人距离×0.3 + 离食物距离 + 地区人口密度倾向：
//   探索型居民（先锋者）偏好人口少的地区（向往边疆），恋家者偏好人口多的成熟社区
function assignHomes() {
  const count = {};
  let hasHomeless = false;
  for (let i = 0; i < agents.length; i++) {
    const hm = agents[i].home;
    if (hm) {
      const k = hm.x + "," + hm.y;
      count[k] = (count[k] || 0) + 1;
    } else {
      hasHomeless = true;
    }
  }
  if (!hasHomeless || !world.houses.length) return;
  // 预计算尚有空位的房屋到最近粮源距离（v0.18.0：O(A×H×F) 降至 O(H×F + A×H)，严格保持原遍历序与打分）
  const openHouses = [];
  for (let i = 0; i < world.houses.length; i++) {
    const h = world.houses[i];
    const k = h.x + "," + h.y;
    if ((count[k] || 0) >= 3) continue;
    openHouses.push({ h, k, food: nearestFoodTo(h.x, h.y).dist });
  }
  if (!openHouses.length) return;
  for (let ai = 0; ai < agents.length; ai++) {
    const a = agents[ai];
    if (a.home) continue;
    const pioneer = a.hobby === "explore" || a.adventure > 0.6;
    let best = null, bestScore = Infinity, bestKey = null;
    for (let hi = 0; hi < openHouses.length; hi++) {
      const oh = openHouses[hi];
      const crowd = count[oh.k] || 0;
      if (crowd >= 3) continue;
      const h = oh.h;
      const crowdTerm = pioneer ? -crowd * 1.2 : crowd * 0.5;
      const score = (Math.abs(h.x - a.x) + Math.abs(h.y - a.y)) * 0.3 + oh.food + crowdTerm;
      if (score < bestScore) { bestScore = score; best = h; bestKey = oh.k; }
    }
    if (best) {
      a.home = { x: best.x, y: best.y };
      count[bestKey] = (count[bestKey] || 0) + 1;
    }
  }
}

// 选址锚点：主粮仓 + 各新区粮仓。建筑围绕各自的生活区生长，不再全部挤在出生点
function pickAnchor() {
  const anchors = [world.store];
  for (const h of world.houses) {
    if (h.granary && !(h.x === world.store.x && h.y === world.store.y)) anchors.push(h);
  }
  return anchors[randInt(0, anchors.length - 1)];
}

// ---- 规划器：聚合小人状态 → 触发世界变化 ----
// 距 (x,y) 最近的同类设施（聚簇基准点）
function nearestOf(list, p) {
  let best = null, bd = 1e9;
  for (const o of list) {
    const d = Math.abs(o.x - p.x) + Math.abs(o.y - p.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}

// 同聚落内的设施列表（聚簇只在区内进行——用户需求：不同地区之间不需要聚集）
// 归属判定用无半径最近聚落（设施选址半径可大于 SETTLEMENT_RADIUS，nearestSettlement 会误判为无主）
function localFacilities(list, settle) {
  if (!settle) return list;
  return list.filter(o => ownerSettle(o.x, o.y) === settle);
}

// 新式设施（水井/酒坊/压榨坊/烘焙坊）立项时一律立在各城粮仓周边（expandSpot 半径 ≤8、
// findSpot 兜底可到 10 格），因此检索不必扫全图：遍历粮仓、扫其 ±12 邻域即可覆盖全域
//（v0.6.18 由 ±9 扩到 ±12：兜底选址落 9~10 格的凉亭也能被查重命中，否则同城会立出第二座）
function facilityNear(cx, cy, type) {
  for (let dy = -12; dy <= 12; dy++)
    for (let dx = -12; dx <= 12; dx++)
      if (tileAt(cx + dx, cy + dy) === type) return { x: cx + dx, y: cy + dy };
  return null;
}
// 全域第一座指定设施（逐粮仓扫描，找到即早退）
function findFacility(type) {
  for (const h of world.houses) {
    if (!h.granary) continue;
    const p = facilityNear(h.x, h.y, type);
    if (p) return p;
  }
  return null;
}
// 指定聚落辖区内的设施（按粮仓归属聚落过滤）
function settlementFacility(s, type) {
  for (const h of world.houses) {
    if (!h.granary || ownerSettle(h.x, h.y) !== s) continue;
    const p = facilityNear(h.x, h.y, type);
    if (p) return p;
  }
  return null;
}
// 饮品链库存全域汇总（water/juice/beer/coffee/beans：逐城 ensureStock 兜底后求和，世界不设全局池）
function totalStockOf(res) {
  return world.settlements.reduce((sum, s) => sum + (ensureStock(s)[res] || 0), 0);
}

// 确定性零 rand 地标选址（v0.9.0：海岸灯塔取临海草地/沙滩；星象台优先临山高地，回退开阔草地）
function coastalLandmarkSpot(cx, cy, maxR, busy) {
  for (let r = 3; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy;
      if (busy && busy.has(x + "," + y)) continue;
      const t = tileAt(x, y);
      if (t !== T.GRASS && t !== T.SAND) continue;
      if (nearAny(x, y, [T.LIGHTHOUSE, T.DOCK, T.HOUSE], 2)) continue;
      const hasSea = tileAt(x + 1, y) === T.WATER || tileAt(x - 1, y) === T.WATER ||
                     tileAt(x, y + 1) === T.WATER || tileAt(x, y - 1) === T.WATER ||
                     tileAt(x + 1, y) === T.DEEP || tileAt(x - 1, y) === T.DEEP ||
                     tileAt(x, y + 1) === T.DEEP || tileAt(x, y - 1) === T.DEEP;
      if (hasSea) return { x, y };
    }
  }
  return null;
}
function highlandLandmarkSpot(cx, cy, maxR, busy) {
  for (let r = 2; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy;
      if (busy && busy.has(x + "," + y)) continue;
      if (tileAt(x, y) !== T.GRASS) continue;
      if (nearAny(x, y, [T.MOUNTAIN, T.CLIFF], 1) && !nearAny(x, y, [T.HOUSE, T.SITE], 1)) return { x, y };
    }
  }
  return expandSpot({ x: cx, y: cy }, 3, maxR, T.GRASS, busy);
}
function coastalWaterNear(cx, cy, maxR) {
  for (const d of world.docks) {
    if (Math.abs(d.x - cx) + Math.abs(d.y - cy) <= maxR) {
      const w = neighborsOf(d.x, d.y).find(p => tileAt(p.x, p.y) === T.WATER || tileAt(p.x, p.y) === T.DEEP);
      if (w) return w;
    }
  }
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy;
      const t = tileAt(x, y);
      if (t !== T.WATER && t !== T.DEEP) continue;
      if (walkable(x + 1, y) || walkable(x - 1, y) || walkable(x, y + 1) || walkable(x, y - 1)) return { x, y };
    }
  }
  return null;
}

function plannerTick() {
  const pop = agents.length;
  const homelessList = [];
  for (let i = 0; i < pop; i++) if (!agents[i].home) homelessList.push(agents[i]);
  const homeless = homelessList.length;
  // 产粮田数：咖啡田（crop==="coffee"）不产粮，排除出粮食产能口径；边界与阈值系数保持原样
  let foodFarms = 0;
  for (let i = 0; i < world.farms.length; i++) if (!world.farms[i].crop) foodFarms++;

  // 1. 住房前瞻：容量余量不足（或已有人无家）→ 建房；选址失败说明本区
  //    已无立足之地 → 直接开辟新区。房屋富余（够住且多 3 间以上）则不新建
  //    闸门只统计"还在正常推进"的任务，冻结任务不算数，防止堵死建房通道；
  //    无家者超过 6 人时无视账面容量富余，强制补建（孤立地段的房不算有效容量）
  //    选址偏好：同聚落内房子聚簇（新屋挨着已有房屋 3 格内，房间距防贴脸），跨聚落不要求
  const capacity = world.houses.length * 3;
  if ((homeless > 6 || capacity - pop <= 2) && capacity <= pop + 8 && tasksPending("BUILD", true).length < 3) {
    // 锚点优先：有居住区划的聚落 → 居住区（区内也聚簇：新屋挨已有房屋）；再无家者重心；再粮仓锚点
    let s = null;
    for (const st of world.settlements) {
      if (!st.zones) continue;
      const z = st.zones.find(z => z.type === "housing");
      if (z) {
        const ref = nearestOf(localFacilities(world.houses, st), z);
        s = (ref && expandSpot(ref, 2, 6, T.GRASS)) ||
            findSpot(z.x, z.y, 0, z.r, T.GRASS);
        if (s) break;
      }
    }
    if (!s) {
      const c = centroidOf(homelessList);
      const anchor = c || pickAnchor();
      const ref = nearestOf(localFacilities(world.houses, nearestSettlement(anchor.x, anchor.y)), anchor);
      s = (ref && expandSpot(ref, 2, 6, T.GRASS)) ||
          (c && findSpot(Math.floor(c.x), Math.floor(c.y), 2, 14, T.GRASS)) ||
          findSpot(anchor.x, anchor.y, 3, 18, T.GRASS);
    }
    if (s) {
      tasksAdd({ type: "BUILD", x: s.x, y: s.y, need: 14 });
      logThrottled(`规划署：${homeless} 人无家可归，批准在 (${s.x},${s.y}) 兴建新居。`, 10);
    } else {
      logMsg(`规划署：本区已无建房空间，人口压力迫使向外开辟疆土。`);
      expand();
      return;
    }
  }

  // 2. 粮食压力 → 多渠道补粮：农田 / 浆果采集 / 狩猎 / 畜牧（城邦解锁）
  //    选址偏好：同聚落内农田连片（新田挨着已有农田 3 格内，田可紧贴成片），跨聚落不要求
  //    v0.6.18 接缝修复：立项门 ×6<pop+8 比出生线 ×5≥pop+4 松一档，f≥5 时存在 (5f-4, 6f-8] 死带
  //    （生育与补田同时关闭→人口/发展全局冻结，era2 永不可达，三 seed 探针实测卡 62 人 30000s）。
  //    门改 ×5<pop+6：补田领先出生线一步，兑现本分支「田先于人到位」的既有注释承诺
  if (foodFarms * 5 < pop + 6 && tasksPending("FARM", true).length < 2) {
    let s = null;
    for (const st of world.settlements) {
      if (!st.zones) continue;
      const z = st.zones.find(z => z.type === "farm");
      if (z) {
        const ref = nearestOf(localFacilities(world.farms, st), z);
        s = (ref && expandSpot(ref, 1, 6, T.GRASS)) ||
            findSpot(z.x, z.y, 0, z.r, T.GRASS, [T.HOUSE, T.SITE]);
        if (s) break;
      }
    }
    if (!s) {
      const starving = agents.filter(a => a.hunger < 40);
      const c = starving.length >= 3 ? centroidOf(starving) : null;
      const anchor = c || pickAnchor();
      const ref = nearestOf(localFacilities(world.farms, nearestSettlement(anchor.x, anchor.y)), anchor);
      s = (ref && expandSpot(ref, 1, 6, T.GRASS)) ||
          findSpot(anchor.x, anchor.y, c ? 3 : 4, c ? 16 : 26, T.GRASS, [T.HOUSE, T.SITE]);
    }
    if (s) {
      // 灌溉约束：农田 5 格内需有水（海/塘均可）；选址无水 → 先挖塘引水
      // 挖塘方向性：向最近水源的水缘挖（塘从天然水"长"向农田，连片不零散）；无水可依才贴田独立挖
      if (nearAny(s.x, s.y, [T.WATER, T.DEEP], 5)) {
        tasksAdd({ type: "FARM", x: s.x, y: s.y, need: 9 });
        logThrottled(`规划署：粮食储备吃紧（${Math.floor(totalFood())}），批准开垦 (${s.x},${s.y})。`, 10);
      } else if (tasksPending("EXCAV", true).length < 1) {
        // 找最近水源：以农田为心螺旋 30 格
        let water = null;
        outerW:
        for (let r = 6; r <= 30; r++) {
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const t2 = tileAt(s.x + dx, s.y + dy);
            if (t2 === T.WATER || t2 === T.DEEP) { water = { x: s.x + dx, y: s.y + dy }; break outerW; }
          }
        }
        // 水缘朝农田侧挖（贴着天然水连片）；无水才贴田独立挖
        const pond = (water && findPondSpot(water, 4)) ||
                     (water && findPondSpot(s, 6)) ||
                     expandSpot(s, 2, 6, T.GRASS, new Set()) ||
                     findSpot(s.x, s.y, 2, 5, T.GRASS, [T.FARM, T.HOUSE]);
        if (pond) {
          tasksAdd({ type: "EXCAV", x: pond.x, y: pond.y, need: 8 });
          logThrottled(`规划署：新农田远离水源，先在 (${pond.x},${pond.y}) 挖塘引水。`, 20);
        } else {
          tasksAdd({ type: "FARM", x: s.x, y: s.y, need: 9 });   // 无处挖塘：照旧建田（等世界变化）
        }
      }
      // 已有 EXCAV 在挖：暂缓建田（水到渠成）
    }
  }
  // 2b. 采集：附近有果量充足的浆果丛/果树 → 采集队
  if (totalFood() < 60 + pop * 3 && tasksPending("GATHER", true).length < 2) {
    for (const [k, v] of world.berryStock) {
      if (v < 2) continue;
      const [bx, by] = k.split(",").map(Number);
      const a = pickAnchor();
      if (Math.abs(bx - a.x) + Math.abs(by - a.y) < 26 && tileAt(bx, by) !== T.VOID) {
        tasksAdd({ type: "GATHER", x: bx, y: by, need: 4 });
        break;
      }
    }
  }
  // 2b2. 蘑菇采集（v0.5.0）：附近有蘑菇格 → 一次性采粮（采完 tile 变回草地）
  if (totalFood() < 60 + pop * 3 && tasksPending("GATHER", true).length < 3 &&
      world.mushrooms && world.mushrooms.size) {
    const a = pickAnchor();
    for (const k of world.mushrooms) {
      const [bx, by] = k.split(",").map(Number);
      if (Math.abs(bx - a.x) + Math.abs(by - a.y) < 26 && tileAt(bx, by) === T.MUSHROOM) {
        tasksAdd({ type: "GATHER", x: bx, y: by, need: 3 });
        break;
      }
    }
  }
  // 狩猎保护线（v0.6.17）：目标物种非圈养活体（驯服计入）≤ ECO_FLOOR → 该物种不立项
  //（在办任务照常完成——只在候选过滤层拦截新立项，不动 worker 侧）
  const ecoCount = {};
  for (const c of creatures) if (!c.dead && !c.pasture) ecoCount[c.type] = (ecoCount[c.type] || 0) + 1;
  const ecoOk = type => (ecoCount[type] || 0) > SIM.ECO_FLOOR;
  // 2c. 狩猎：附近有野生牛羊 → 猎队（立项前确认动物存活，且未被捕获任务占用；物种过保护线不立项）
  if (totalFood() < 60 + pop * 3 && tasksPending("HUNT", true).length < 1) {
    const a = pickAnchor();
    const wild = creatures.filter(c => c.isWild() && !c.dead && CREATURE_META[c.type].hunt && ecoOk(c.type) &&
      Math.abs(c.x - a.x) + Math.abs(c.y - a.y) < 30 && !tasks.list.some(k => k.creature === c && !k.done));
    if (wild.length) {
      const c = wild[0];
      tasksAdd({ type: "HUNT", x: Math.round(c.x - 0.5), y: Math.round(c.y - 0.5), creature: c });
    }
  }
  // 兜底清理：猎物已死的 HUNT/CAPTURE 任务立即移除（否则永久占位阻塞该物种新立项）
  for (let i = tasks.list.length - 1; i >= 0; i--) {
    const t = tasks.list[i];
    if ((t.type === "HUNT" || t.type === "CAPTURE") && t.creature && t.creature.dead) {
      for (const w of t.workers) { if (w.task === t) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
      tasks.list.splice(i, 1);
    }
  }
  // 2d. 畜牧（开局解锁：驯化早于定居文明）：无牧场 → 建牧场；有牧场有空位且附近有野生牲畜 → 捕获
  if (world.era >= 0) {
    if (world.pastures.length === 0 && tasksPending("PASTURE").length < 1) {
      const a = pickAnchor();
      const s = findSpot(a.x, a.y, 4, 14, T.GRASS);
      if (s) tasksAdd({ type: "PASTURE", x: s.x, y: s.y, need: 16 });
    } else if (world.pastures.length > 0 && tasksPending("CAPTURE", true).length < 1 && tasksPending("CAPTURE").length < 3) {
      const pas = world.pastures[0];
      // v0.5.3：陆上牧场只圈陆生牲畜——水生动物（鱼群/海龟/鲸）不入陆栏（脚下不是水会搁浅），
      // 它们的圈养走 2d2 渔场路径（水上渔场/池塘 dest）
      const cap = creatures.filter(c => c.isWild() && !c.dead && ecoOk(c.type) &&
        Math.hypot(c.x - pas.x, c.y - pas.y) < 40 && c.type !== "dog" &&
        CREATURE_META[c.type].habitat !== "water" && CREATURE_META[c.type].habitat !== "deep" &&
        !tasks.list.some(k => k.creature === c && !k.done) &&
        creatures.filter(k => k.pasture && k.type === c.type).length < SIM.PASTURE_CAP);
      if (cap.length) {
        const c = cap[0];
        tasksAdd({ type: "CAPTURE", x: Math.round(c.x - 0.5), y: Math.round(c.y - 0.5), creature: c, pasture: pas });
      }
    }
  }
  // 2d2. 渔场：圈养鱼群不足 → 三级策略
  //      ① 近岸有野生鱼群 → 原地圈养（水域即渔场，无需建筑）
  //      ② 无近岸鱼群但聚落近处有水域 → 从远处野生鱼群捕苗运来圈养（dest 指定水域）
  //      ③ 连可用的水域都没有 → 先挖塘（EXCAV，塘成后回到②）
  if (tasksPending("CAPTURE", true).length < 1 && tasksPending("CAPTURE").length < 3 &&
      creatures.filter(c => c.pasture && c.type === "fish" && !c.dead).length < SIM.PASTURE_CAP) {
    const a = pickAnchor();
    const wild = creatures.filter(c => c.isWild() && !c.dead && c.type === "fish" && ecoOk(c.type) &&
      !tasks.list.some(k => k.creature === c && !k.done));
    let placed = false;
    // ① 原地圈养
    for (const f of wild) {
      const fx = Math.round(f.x - 0.5), fy = Math.round(f.y - 0.5);
      if (Math.abs(fx - a.x) + Math.abs(fy - a.y) > 30) continue;
      const shore = neighborsOf(fx, fy).find(p => walkable(p.x, p.y));
      if (shore) {
        tasksAdd({ type: "CAPTURE", x: shore.x, y: shore.y, need: 5, creature: f, pasture: { x: fx, y: fy } });
        placed = true;
        break;
      }
    }
    // ② 运鱼到聚落近处水域
    if (!placed) {
      const dest = findSpot(a.x, a.y, 4, 18, T.WATER, [T.DOCK]);
      if (dest && wild.length && !creatures.some(c => c.pasture && c.type === "fish" &&
          Math.abs(c.pasture.x - dest.x) + Math.abs(c.pasture.y - dest.y) < 3)) {
        const seed = wild[0];
        const sx = Math.round(seed.x - 0.5), sy = Math.round(seed.y - 0.5);
        const shore = neighborsOf(sx, sy).find(p => walkable(p.x, p.y));
        if (shore) {
          tasksAdd({ type: "CAPTURE", x: shore.x, y: shore.y, need: 5, creature: seed,
            pasture: { x: sx, y: sy }, dest: { x: dest.x, y: dest.y } });
          logThrottled("渔人打算捕些鱼苗，送到近处的水域里放养。", 30);
          placed = true;
        }
      }
    }
    // ③ 挖塘：聚簇选址（连击优先贴上次的塘，其次贴天然水，最后独立）
    if (!placed && tasksPending("EXCAV", true).length < 1) {
      const pond = (_lastPond && expandSpot(_lastPond, 1, 6, T.GRASS, new Set())) ||
                   findPondSpot(a, 12) ||
                   findSpot(a.x, a.y, 3, 12, T.GRASS, [T.FARM, T.HOUSE]);
      if (pond) {
        tasksAdd({ type: "EXCAV", x: pond.x, y: pond.y, need: 8 });
        logThrottled("规划署：近处没有可养鱼的水域，先挖一口鱼塘。", 30);
      }
    }
  }
  // 2e. 资源采集：各聚落木材/石材/沙土低于阈值 → 立项伐木/采石/采沙/植树
  //     20s 节流（v0.5.0）：findSpot 半径 30 螺旋扫是规划器热点，资源点位变化慢，无需每 4s 全扫
  if (++_resScanTick % 5 === 0) for (const s of world.settlements) {
    const stock = ensureStock(s);
    const digPending = type => tasksPending("DIG", true).filter(t => t.res === type).length;
    if (stock.wood < 25 && digPending("wood") < 6) {   // 储备线 25：造船消耗大，伐木要跑在前面
      const t = findSpot(s.x, s.y, 2, 30, T.TREE) || findSpot(s.x, s.y, 2, 30, T.BAMBOO);   // 竹林是快木材（v0.5.0）
      if (t) tasksAdd({ type: "DIG", x: t.x, y: t.y, res: "wood" });
    }
    if (stock.stone < 8 && digPending("stone") < 1) {
      const t = findSpot(s.x, s.y, 2, 18, T.MOUNTAIN);
      if (t) tasksAdd({ type: "DIG", x: t.x, y: t.y, res: "stone" });
    }
    if (stock.sand < 6 && tasksPending("GATHER", true).filter(t => t.res === "sand").length < 3) {
      const t = findSpot(s.x, s.y, 2, 18, T.SAND);
      if (t) tasksAdd({ type: "GATHER", x: t.x, y: t.y, need: 4, res: "sand" });
    }
    if (stock.wood < 15 && tasksPending("PLANT", true).length < 2) {
      const t = findSpot(s.x, s.y, 3, 12, T.GRASS);
      if (t) tasksAdd({ type: "PLANT", x: t.x, y: t.y, need: 4 });
    }
  }
  // 2e2. 码头（定居时代解锁）：临水草地建码头，开启航海时代
  if (world.era >= 1 && world.docks.length === 0 && tasksPending("DOCK").length < 1) {
    for (const s of world.settlements) {
      const shore = findSpot(s.x, s.y, 3, 26, T.GRASS, [T.DOCK]);
      if (shore && neighborsOf(shore.x, shore.y).some(p => tileAt(p.x, p.y) === T.WATER)) {
        tasksAdd({ type: "DOCK", x: shore.x, y: shore.y, need: 20 });
        break;
      }
      // 找不到临水格 → 聚落 30 格内找浅水邻格的草地
      let placed = false;
      for (let tries = 0; tries < 100 && !placed; tries++) {
        const cx = s.x + randInt(-30, 30), cy = s.y + randInt(-30, 30);
        if (tileAt(cx, cy) !== T.GRASS) continue;
        if (neighborsOf(cx, cy).some(p => tileAt(p.x, p.y) === T.WATER)) {
          tasksAdd({ type: "DOCK", x: cx, y: cy, need: 20 });
          placed = true;
        }
      }
      if (placed) break;
    }
  }
  // 不可再生资源的替代渠道（城邦解锁）：洞穴旁建采石场、河滩建沙场
  if (world.era >= 2) {
    for (const s of world.settlements) {
      if (world.quarries.length < 2 && tasksPending("QUARRY").length < 1) {
        const cave = world.caves.find(cv => Math.abs(cv.x - s.x) + Math.abs(cv.y - s.y) < 60 &&
          !world.quarries.some(q => Math.abs(q.x - cv.x) + Math.abs(q.y - cv.y) < 8));
        if (cave) {
          const spot = neighborsOf(cave.x, cave.y).find(p => walkable(p.x, p.y));
          if (spot) tasksAdd({ type: "QUARRY", x: spot.x, y: spot.y, need: 18 });
        }
      }
      if (world.sandpits.length < 3 && tasksPending("SANDPIT").length < 1) {
        const shore = findSpot(s.x, s.y, 2, 30, T.SAND, [T.QUARRY, T.SANDPIT]);
        if (shore && neighborsOf(shore.x, shore.y).some(p => tileAt(p.x, p.y) === T.WATER)) {
          tasksAdd({ type: "SANDPIT", x: shore.x, y: shore.y, need: 12 });
        }
      }
    }
  }
  // 2f. 饮品链（时代解锁）：水井/打水 era≥1，酒坊/压榨坊 era≥2，烘焙坊/咖啡田 era≥3。
  //     新式建筑各城限 1 座（先建人口最多的城），立项前查全域 tile + pending 防重；
  //     触发阈值全部是库存/数量的确定性条件，不引入新的概率门（随机流保持原样）
  if (world.era >= 1 && pop >= 8) {
    // 人口最多的聚落（平局取先出现者，确定性）及其粮仓锚点：新式建筑一律立粮仓周边草地
    let metro = null, metroPop = -1;
    for (const s of world.settlements) {
      const n = agents.filter(a => !a.dead && ownerSettle(a.x, a.y) === s).length;
      if (n > metroPop) { metroPop = n; metro = s; }
    }
    if (metro) {
      const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === metro) || metro;
      // 水井：全域唯一，打水解渴的源头（pop≥8 才立项，小聚落就近吃塘水/雨水）
      if (!findFacility(T.WELL) && tasksPending("WELL").length < 1) {
        const spot = expandSpot(g, 1, 6, T.GRASS) || findSpot(g.x, g.y, 1, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "WELL", x: spot.x, y: spot.y });
          logThrottled(`规划署在「${metro.name}」的粮仓旁打了一口水井。`, 20);
        }
      }
      // 酒坊（城邦解锁）
      if (world.era >= 2 && !findFacility(T.BREWERY) && tasksPending("BREWERY").length < 1) {
        const spot = expandSpot(g, 1, 6, T.GRASS) || findSpot(g.x, g.y, 1, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "BREWERY", x: spot.x, y: spot.y });
          logThrottled(`规划署在「${metro.name}」的粮仓旁筹建酒坊。`, 20);
        }
      }
      // 压榨坊（城邦解锁）
      if (world.era >= 2 && !findFacility(T.PRESS) && tasksPending("PRESS").length < 1) {
        const spot = expandSpot(g, 1, 6, T.GRASS) || findSpot(g.x, g.y, 1, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "PRESS", x: spot.x, y: spot.y });
          logThrottled(`规划署在「${metro.name}」的粮仓旁筹建压榨坊。`, 20);
        }
      }
      // 烘焙坊（文明解锁）
      if (world.era >= 3 && !findFacility(T.ROASTERY) && tasksPending("ROASTERY").length < 1) {
        const spot = expandSpot(g, 1, 6, T.GRASS) || findSpot(g.x, g.y, 1, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "ROASTERY", x: spot.x, y: spot.y });
          logThrottled(`规划署在「${metro.name}」的粮仓旁筹建烘焙坊。`, 20);
        }
      }
    }
  }
  // 打水：全域存水低于人口底线（pop×0.4）→ 在存水最少的有井之城立项（无井则跳过，靠上面先建井）
  if (world.era >= 1 && totalStockOf("water") < pop * 0.4 && tasksPending("FETCH_WATER", true).length < 2 && tasksPending("FETCH_WATER").length < 3) {
    let city = null, well = null, least = 1e9;
    for (const s of world.settlements) {
      const w = settlementFacility(s, T.WELL);
      if (!w) continue;
      const sw = ensureStock(s).water || 0;
      if (sw < least) { least = sw; city = s; well = w; }
    }
    if (well) {
      const shore = neighborsOf(well.x, well.y).find(p => walkable(p.x, p.y));
      if (shore && !tasks.list.some(k => !k.done && k.type === "FETCH_WATER" && k.x === shore.x && k.y === shore.y)) {
        tasksAdd({ type: "FETCH_WATER", x: shore.x, y: shore.y });
        logThrottled(`「${city.name}」的水缸见底了，居民挑起水桶去井边打水。`, 20);
      }
    }
  }
  // 酿酒：粮食富余（与丰收宴席同一条富余线，先吃饱再酿酒）且有酒坊 → 酿一桶麦酒
  if (world.era >= 2 && totalFood() > 60 + pop * 5 && totalStockOf("beer") < pop / 12 &&
      tasksPending("BREW_BEER", true).length < 1) {
    const br = findFacility(T.BREWERY);
    const spot = br && neighborsOf(br.x, br.y).find(p => walkable(p.x, p.y));
    if (spot) {
      tasksAdd({ type: "BREW_BEER", x: spot.x, y: spot.y });
      logThrottled("酒坊飘出麦香，一桶新酒正在酝酿。", 20);
    }
  }
  // 榨汁：有压榨坊且果汁不足（原料成本检查在 tasksTake，规划只看结果库存）
  if (world.era >= 2 && totalStockOf("juice") < pop / 12 && tasksPending("PRESS_JUICE", true).length < 1) {
    const pr = findFacility(T.PRESS);
    const spot = pr && neighborsOf(pr.x, pr.y).find(p => walkable(p.x, p.y));
    if (spot) {
      tasksAdd({ type: "PRESS_JUICE", x: spot.x, y: spot.y });
      logThrottled("压榨坊开工，鲜果正在榨汁入桶。", 20);
    }
  }
  // 烘咖啡：烘焙坊在、咖啡豆够烘一炉（全域 ≥2）且咖啡存量不足
  if (world.era >= 3 && totalStockOf("beans") >= 2 && totalStockOf("coffee") < pop / 15 &&
      tasksPending("BREW_COFFEE", true).length < 1) {
    const ro = findFacility(T.ROASTERY);
    const spot = ro && neighborsOf(ro.x, ro.y).find(p => walkable(p.x, p.y));
    if (spot) {
      tasksAdd({ type: "BREW_COFFEE", x: spot.x, y: spot.y });
      logThrottled("烘焙坊里咖啡豆噼啪作响，浓香飘满了小世界。", 20);
    }
  }
  // 咖啡田扩种：文明时代咖啡田不足（人口/20）→ 近水草地新垦（选址同开荒：农业分区聚簇 → 锚点兜底）
  if (world.era >= 3) {
    const coffeeFarms = world.farms.filter(f => f.crop === "coffee").length;
    if (coffeeFarms < pop / 20 && !tasksPending("FARM", true).some(t => t.crop === "coffee")) {
      let s = null;
      for (const st of world.settlements) {
        if (!st.zones) continue;
        const z = st.zones.find(z => z.type === "farm");
        if (z) {
          const ref = nearestOf(localFacilities(world.farms, st), z);
          s = (ref && expandSpot(ref, 1, 6, T.GRASS)) ||
              findSpot(z.x, z.y, 0, z.r, T.GRASS, [T.HOUSE, T.SITE]);
          if (s) break;
        }
      }
      if (!s) {
        const a = pickAnchor();
        const ref = nearestOf(localFacilities(world.farms, nearestSettlement(a.x, a.y)), a);
        s = (ref && expandSpot(ref, 1, 6, T.GRASS)) ||
            findSpot(a.x, a.y, 4, 18, T.GRASS, [T.HOUSE, T.SITE]);
      }
      // 咖啡田同样要灌溉：选址 5 格内无水则本轮放弃（不为咖啡挖塘，水源优先保粮食田）
      if (s && nearAny(s.x, s.y, [T.WATER, T.DEEP], 5)) {
        tasksAdd({ type: "FARM", x: s.x, y: s.y, need: 9, crop: "coffee" });
        logThrottled("规划署批准开垦一片咖啡田，异域的香气将在这里生根。", 20);
      }
    }
  }
  // 2f2. 娱乐链（v0.5.0）：凉亭（era1·pop6，每城一座）→ 戏台/斗兽场（era2·pop10，每城各一座）
  //      → 游乐园（era3·pop16，全域唯一，选址陆地或海洋皆可）→ 园区逐个补建大型设施
  const sPop = new Map();
  for (const a of agents) if (!a.dead) { const os = ownerSettle(a.x, a.y); if (os) sPop.set(os, (sPop.get(os) || 0) + 1); }
  const hasPendingIn = (tp, st) => tasks.list.some(k => !k.done && k.type === tp && ownerSettle(k.x, k.y) === st);
  {
    // 单格设施：逐城查重（辖区粮仓 ±12 邻域 + 本城在办/冻结同型任务防重，无人空哨站暂不立娱乐建筑）；
    // 占位护栏：busy 集合（在办任务格）传入 expandSpot exclude——否则 THEATER/ARENA 同帧选址会撞格互相覆盖
    const busy = new Set(tasks.list.filter(k => !k.done).map(k => k.x + "," + k.y));
    for (const s of world.settlements) {
      if ((sPop.get(s) || 0) < 1) continue;
      if (world.era >= 1 && pop >= SIM.ENT_POP_MIN && !settlementFacility(s, T.PAVILION) &&
          !hasPendingIn("GAZEBO", s) && tasksPending("GAZEBO", true).length < 1) {
        const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === s) || s;
        const b = expandSpot(g, 1, 8, T.GRASS, busy) || findSpot(g.x, g.y, 1, 10, T.GRASS);
        if (b && !busy.has(b.x + "," + b.y)) { tasksAdd({ type: "GAZEBO", x: b.x, y: b.y }); busy.add(b.x + "," + b.y); }
      }
      if (world.era >= 2 && pop >= SIM.THEATER_POP_MIN && !settlementFacility(s, T.THEATER) &&
          !hasPendingIn("THEATER", s) && tasksPending("THEATER", true).length < 1) {
        const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === s) || s;
        const b = expandSpot(g, 1, 8, T.GRASS, busy) || findSpot(g.x, g.y, 1, 10, T.GRASS);
        if (b && !busy.has(b.x + "," + b.y)) { tasksAdd({ type: "THEATER", x: b.x, y: b.y }); busy.add(b.x + "," + b.y); }
      }
      if (world.era >= 2 && pop >= SIM.THEATER_POP_MIN && !settlementFacility(s, T.ARENA) &&
          !hasPendingIn("ARENA", s) && tasksPending("ARENA", true).length < 1) {
        const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === s) || s;
        const b = expandSpot(g, 2, 10, T.GRASS, busy) || findSpot(g.x, g.y, 2, 12, T.GRASS);
        if (b && !busy.has(b.x + "," + b.y)) { tasksAdd({ type: "ARENA", x: b.x, y: b.y }); busy.add(b.x + "," + b.y); }
      }
    }
    // 游乐园：全域唯一，选址「先陆后海」——城市旁 3×3 连片草地，找不到则临城 3×3 连片浅水（水上乐园）
    if (world.era >= 3 && pop >= SIM.PARK_POP_MIN && world.parks.length === 0 &&
        tasksPending("PARK").length < 1) {
      const S = SIM.PARK_SIZE;
      let site = null;
      outerPark:
      for (const s of world.settlements) {
        for (let r = 3; r <= 14 && !site; r++) {
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const x0 = s.x + dx, y0 = s.y + dy;
            let landOk = true, waterOk = true;
            const wc = [];
            for (let yy = 0; yy < S && (landOk || waterOk); yy++) for (let xx = 0; xx < S; xx++) {
              const tt = tileAt(x0 + xx, y0 + yy);
              if (tt !== T.GRASS) landOk = false;
              if (tt !== T.WATER) waterOk = false; else wc.push((x0 + xx) + "," + (y0 + yy));
            }
            if (landOk) { site = { x0, y0, x1: x0 + S - 1, y1: y0 + S - 1, gx: x0 + (S >> 1), gy: y0 + (S >> 1), water: false }; break outerPark; }
            if (waterOk) { site = { x0, y0, x1: x0 + S - 1, y1: y0 + S - 1, gx: x0 + (S >> 1), gy: y0 + (S >> 1), water: true, waterCells: wc }; break outerPark; }
          }
        }
      }
      if (site) {
        const t = tasksAdd({ type: "PARK", x: site.gx, y: site.gy, need: 30,
          x0: site.x0, y0: site.y0, x1: site.x1, y1: site.y1, gx: site.gx, gy: site.gy,
          water: site.water, waterCells: site.waterCells || [] });
        logMsg(site.water
          ? `规划署选定近海海面兴建水上乐园（${S}×${S} 浮台园区），工地已圈定。`
          : `规划署圈定了一块 ${S}×${S} 的草地，游乐园破土动工！`);
        void t;
      }
    }
    // 园区设施补建：摩天轮 → 旋转木马 → 过山车，每规划周期最多立一项（园区格：非门楼的草地/浮台空格）
    if (world.parks.length) {
      const p = world.parks[0];
      const rides = ["FERRIS", "CAROUSEL", "COASTER"];
      const rideTiles = [T.FERRIS, T.CAROUSEL, T.COASTER];
      const inPark = (x, y) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1;
      for (let i = 0; i < 3; i++) {
        const pending = tasks.list.some(k => !k.done && k.type === rides[i] && inPark(k.x, k.y));
        let built = false;
        for (let y = p.y0; y <= p.y1 && !built; y++) for (let x = p.x0; x <= p.x1; x++) {
          if (tileAt(x, y) === rideTiles[i]) { built = true; break; }
        }
        if (pending || built) continue;   // 该设施在建或已成：看下一个
        // 立项：园区内第一个非门楼的可建格（草地或浮台）
        let placed = false;
        for (let y = p.y0; y <= p.y1 && !placed; y++) for (let x = p.x0; x <= p.x1 && !placed; x++) {
          if (x === p.x && y === p.y) continue;
          const tt = tileAt(x, y);
          if ((tt === T.GRASS || tt === T.PIER) && !tasks.list.some(k => !k.done && k.x === x && k.y === y)) {
            tasksAdd({ type: rides[i], x, y });
            placed = true;
          }
        }
        break;   // 每周期最多立一项
      }
    }
  }
  // 2f2b. 地标与奇观（v0.9.0：篝火广场/风车磨坊/海岸灯塔/星象台——全确定性选址，零 rand 消耗）
  {
    const busyL = new Set(tasks.list.filter(k => !k.done).map(k => k.x + "," + k.y));
    for (const s of world.settlements) {
      if ((sPop.get(s) || 0) < 1) continue;
      const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === s) || s;
      // ① 篝火广场（era≥1·pop≥20，每城一座）：夜间暖意回心情+省精力
      if (world.era >= 1 && pop >= (SIM.BONFIRE_POP_MIN || 20) && !settlementFacility(s, T.BONFIRE) &&
          !hasPendingIn("BONFIRE", s) && tasksPending("BONFIRE", true).length < 1) {
        const b = expandSpot(g, 2, 8, T.GRASS, busyL);
        if (b) { tasksAdd({ type: "BONFIRE", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ② 风车磨坊（era≥2·pop≥16，每城有 ≥3 块农田时立一座）：周边农田成熟×1.2 且粮田收成 +1
      if (world.era >= 2 && pop >= (SIM.WINDMILL_POP_MIN || 16) && !settlementFacility(s, T.WINDMILL) &&
          !world.windmills.some(w => ownerSettle(w.x, w.y) === s) &&
          !hasPendingIn("WINDMILL", s) && tasksPending("WINDMILL", true).length < 1) {
        const lf = localFacilities(world.farms, s);
        if (lf.length >= 3) {
          const b = expandSpot(lf[0], 1, 6, T.GRASS, busyL) || expandSpot(g, 2, 9, T.GRASS, busyL);
          if (b) { tasksAdd({ type: "WINDMILL", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
        }
      }
      // ③ 海岸灯塔（era≥2·pop≥18，沿海聚落各一座）：近海 32 格船队提速 ×1.18 且远航省粮 15%
      if (world.era >= 2 && pop >= (SIM.LIGHTHOUSE_POP_MIN || 18) &&
          !world.lighthouses.some(l => Math.abs(l.x - s.x) + Math.abs(l.y - s.y) <= 24) &&
          !hasPendingIn("LIGHTHOUSE", s) &&
          !tasks.list.some(k => !k.done && k.type === "LIGHTHOUSE" && Math.abs(k.x - s.x) + Math.abs(k.y - s.y) <= 24) &&
          tasksPending("LIGHTHOUSE", true).length < 1) {
        const b = coastalLandmarkSpot(s.x, s.y, 18, busyL);
        if (b) { tasksAdd({ type: "LIGHTHOUSE", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ④ 学堂（v0.10.0：era≥2·村级以上·pop≥14，每城一座）：辖区劳作技艺成长翻倍 + 孩童闲暇耳濡目染
      if (world.era >= 2 && (s.level || 0) >= 1 && pop >= (SIM.ACADEMY_POP_MIN || 14) &&
          !settlementFacility(s, T.ACADEMY) &&
          !(world.academies || []).some(ac => ownerSettle(ac.x, ac.y) === s) &&
          !hasPendingIn("ACADEMY", s) && tasksPending("ACADEMY", true).length < 1) {
        const b = expandSpot(g, 2, 9, T.GRASS, busyL);
        if (b) { tasksAdd({ type: "ACADEMY", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ⑤ 纪功碑（v0.10.0：era≥2·镇级以上·pop≥24，每城一座）：镌刻城史铭文 + 周边居民心情衰减放缓
      if (world.era >= 2 && (s.level || 0) >= 2 && pop >= (SIM.MONUMENT_POP_MIN || 24) &&
          !settlementFacility(s, T.MONUMENT) &&
          !(world.monuments || []).some(mn => ownerSettle(mn.x, mn.y) === s) &&
          !hasPendingIn("MONUMENT", s) && tasksPending("MONUMENT", true).length < 1) {
        const b = expandSpot(g, 1, 8, T.GRASS, busyL);
        if (b) { tasksAdd({ type: "MONUMENT", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ⑤c 四海奇珍市集（v0.17.0：era≥2·镇级以上·pop≥16，每城一座）：海贸货量 +25%、定期市集红利与逛集市游乐
      if (world.era >= 2 && (s.level || 0) >= 2 && pop >= (SIM.MARKET_POP_MIN || 16) &&
          !settlementFacility(s, T.MARKET) &&
          !(world.markets || []).some(mk => ownerSettle(mk.x, mk.y) === s) &&
          !hasPendingIn("MARKET", s) && tasksPending("MARKET", true).length < 1) {
        const b = expandSpot(g, 1, 8, T.GRASS, busyL);
        if (b) { tasksAdd({ type: "MARKET", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
      // ⑤b 山麓温泉（v0.14.0：era≥2·村镇以上·pop≥16，每城依山临崖辟一座）：泡汤解乏、回甘并消解抑郁苗头
      if (world.era >= 2 && (s.level || 0) >= 1 && pop >= (SIM.HOTSPRING_POP_MIN || 16) &&
          !settlementFacility(s, T.HOTSPRING) &&
          !(world.hotsprings || []).some(hs => ownerSettle(hs.x, hs.y) === s) &&
          !hasPendingIn("HOTSPRING", s) && tasksPending("HOTSPRING", true).length < 1) {
        const b = highlandLandmarkSpot(s.x, s.y, 16, busyL);
        if (b) { tasksAdd({ type: "HOTSPRING", x: b.x, y: b.y }); busyL.add(b.x + "," + b.y); }
      }
    }
    // ⑦ 文明藏品阁（v0.16.0：era≥2·pop≥18 或已出土文物且 era≥1，首座立于第一大城，文明时代藏品≥5 可立分阁）
    const musList = world.museums || [];
    const wantMus = ((world.era >= 2 && pop >= (SIM.MUSEUM_POP_MIN || 18)) ||
                     (world.era >= 1 && (world.relics || []).length > 0 && pop >= 12))
      ? (world.era >= 3 && (world.relics || []).length >= 5 && world.settlements.length >= 2 ? 2 : 1) : 0;
    if (musList.length < wantMus && tasksPending("MUSEUM").length < 1 && world.settlements.length > 0) {
      const candCities = world.settlements.slice().sort((a, b) => ((b.level || 0) * 100 + (sPop.get(b) || 0)) - ((a.level || 0) * 100 + (sPop.get(a) || 0)));
      for (const tc of candCities) {
        if (musList.some(m => ownerSettle(m.x, m.y) === tc) || settlementFacility(tc, T.MUSEUM)) continue;
        const g = world.houses.find(h => h.granary && ownerSettle(h.x, h.y) === tc) || tc;
        const b = expandSpot(g, 2, 10, T.GRASS, busyL);
        if (b) {
          tasksAdd({ type: "MUSEUM", x: b.x, y: b.y });
          busyL.add(b.x + "," + b.y);
          logMsg(`规划署在「${tc.name}」选址兴建「文明藏品阁」，以奉藏远古遗珍、教化四方居民！`);
          break;
        }
      }
    }
    // ⑧ 上古遗迹考古勘探立项（v0.16.0：对已显现且邻接可走格的未发掘/可深层复勘遗迹自动派发 SURVEY 任务）
    if (world.ruins && world.ruins.length > 0 && tasksPending("SURVEY", true).length < 3) {
      for (let ri = 0; ri < world.ruins.length; ri++) {
        const ru = world.ruins[ri];
        if (tileAt(ru.x, ru.y) !== T.RUIN) continue;
        const canDeep = ru.surveyed && (ru.strata || 0) < (ru.maxStrata || 3) &&
                        (world.time - (ru.lastSurveyAt || -999) >= (SIM.RUIN_RESURVEY_CD || 160));
        if (ru.surveyed && !canDeep) continue;
        if (tasks.list.some(tk => !tk.done && tk.type === "SURVEY" && tk.x === ru.x && tk.y === ru.y)) continue;
        if (!(walkable(ru.x + 1, ru.y) || walkable(ru.x - 1, ru.y) || walkable(ru.x, ru.y + 1) || walkable(ru.x, ru.y - 1))) continue;
        tasksAdd({ type: "SURVEY", x: ru.x, y: ru.y });
        if (tasksPending("SURVEY", true).length >= 3) break;
      }
    }
    // ⑥ 星象台奇观（era≥3·pop≥28，全域唯一）：流星观星喜悦翻倍 + 探险点亮视野 +3 + 城市繁荣度 +8
    if (world.era >= 3 && pop >= (SIM.OBSERVATORY_POP_MIN || 28) && world.observatories.length === 0 &&
        tasksPending("OBSERVATORY").length < 1 && world.settlements.length > 0) {
      const topCity = world.settlements.slice().sort((a, b) => (b.level || 0) - (a.level || 0))[0];
      const b = highlandLandmarkSpot(topCity.x, topCity.y, 14, busyL);
      if (b) {
        tasksAdd({ type: "OBSERVATORY", x: b.x, y: b.y });
        logMsg(`规划署在「${topCity.name}」选址筹建文明奇观——星象台！`);
      }
    }
  }
  // 2f2c. 城际海上商船队（v0.9.0：多城格局下富余港自动向紧缺港派发商船，零 rand 确定性调度）
  if (world.era >= 1 && world.settlements.length >= 2 && world.time - _tradeCd >= (SIM.TRADE_CD || 45)) {
    _tradeCd = world.time;
    const activeTrades = world.ships.filter(s => s.trade && s.state === "trading").length;
    if (activeTrades < (SIM.TRADE_SHIP_CAP || 3)) {
      const items = ["food", "wood", "stone", "beer", "juice", "coffee"];
      let dispatched = false;
      for (let ii = 0; ii < items.length && !dispatched; ii++) {
        const item = items[ii];
        const surp = (SIM.TRADE_SURPLUS && SIM.TRADE_SURPLUS[item]) || 50;
        const defc = (SIM.TRADE_DEFICIT && SIM.TRADE_DEFICIT[item]) !== undefined ? SIM.TRADE_DEFICIT[item] : 10;
        const baseBatch = (SIM.TRADE_BATCH && SIM.TRADE_BATCH[item]) || 10;
        let src = null, srcAmt = -1, dst = null, dstAmt = 1e9;
        for (const s of world.settlements) {
          const v = ensureStock(s)[item] || 0;
          if (v >= surp && v > srcAmt) { srcAmt = v; src = s; }
        }
        if (!src) continue;
        for (const s of world.settlements) {
          if (s === src || Math.hypot(s.x - src.x, s.y - src.y) < 12) continue;
          const v = ensureStock(s)[item] || 0;
          const enRoute = world.ships.some(sh => sh.trade && sh.state === "trading" && sh.toName === s.name && sh.cargoItem === item);
          if (v <= defc && !enRoute && v < dstAmt) { dstAmt = v; dst = s; }
        }
        if (!dst) continue;
        const wFrom = coastalWaterNear(src.x, src.y, 22);
        const wTo = coastalWaterNear(dst.x, dst.y, 22);
        if (wFrom && wTo) {
          const hasMkt = (world.markets || []).some(mk => Math.hypot(mk.x - src.x, mk.y - src.y) <= 16 || Math.hypot(mk.x - dst.x, mk.y - dst.y) <= 16);
          const batch = hasMkt ? Math.ceil(baseBatch * 1.25) : baseBatch;
          const amt = Math.min(batch, Math.floor((ensureStock(src)[item] || 0) - defc));
          if (amt > 0) {
            ensureStock(src)[item] -= amt;
            jointStockDirty();
            world.ships.push({
              x: wFrom.x + 0.5, y: wFrom.y + 0.5,
              ang: Math.atan2(wTo.y - wFrom.y, wTo.x - wFrom.x),
              sailor: null, trade: true, state: "trading",
              fromName: src.name, toName: dst.name,
              fromX: wFrom.x, fromY: wFrom.y, toX: wTo.x, toY: wTo.y,
              cargoItem: item, cargoAmt: amt, born: world.time, dist: 0,
            });
            logMsg(`商船队满载 ${amt} 份${TRADE_ITEM_CN[item] || item}自「${src.name}」启航，驶向「${dst.name}」。`);
            dispatched = true;
          }
        }
      }
    }
  }
  // 2f3. 岛际跨海大桥（v0.10.0 四连通选线重构）：在建大桥巡检自愈 + 面向最近可达海岸锚点架设 4-连通正交跨海栈桥
  if (world.era >= 2 && world.time - _interBridgeCd > 30) {
    _interBridgeCd = world.time;
    healCrossSeaBridges();
    if (tasksPending("BRIDGE", true).length < 30) {
      const maxD = SIM.INTER_BRIDGE_MAX_D || 68;
      const named = world.islands.filter(o => o.name && o.r >= 3);
      const pairs = [];
      for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) {
        const a = named[i], b = named[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > maxD || d < 6) continue;
        const kAB = a.x + "," + a.y + "|" + b.x + "," + b.y;
        const kBA = b.x + "," + b.y + "|" + a.x + "," + a.y;
        if (world.interBridges && (world.interBridges.has(kAB) || world.interBridges.has(kBA))) continue;
        pairs.push({ a, b, kAB, d });
      }
      pairs.sort((p, q) => p.d - q.d);
      for (const { a, b, kAB } of pairs) {
        if (planCrossSeaBridge(a, b, kAB) === "planned") break;   // 每周期至多新立项一条跨海大桥
      }
    }
  }
  // 2g. 浆果可持续：丛数低于人口需求（且有丛可采种）→ 培育新丛
  const berryTotal = world.berryStock.size;
  const berryHealthy = [...world.berryStock.values()].filter(v => v >= 1).length;
  if ((berryTotal < 6 + Math.floor(pop / 4) || berryHealthy < 3) && tasksPending("PLANT_BERRY", true).length < 2) {
    const seedFrom = [...world.berryStock.entries()].find(([k, v]) => v >= 1);
    if (seedFrom) {
      for (const s of world.settlements) {
        const spot = findSpot(s.x, s.y, 4, 18, T.GRASS, [T.BERRY, T.FRUIT]);
        if (spot && !nearAny(spot.x, spot.y, [T.BERRY, T.FRUIT], 3)) {
          tasksAdd({ type: "PLANT_BERRY", x: spot.x, y: spot.y, need: 5 });
          const [sx, sy] = seedFrom[0].split(",").map(Number);
          gatherBerry(sx, sy);   // 从现有丛取一份做种（有损耗，种植是投资）
          break;
        }
      }
    }
  }
  // 2h. 捕鱼：食物压力且有近海鱼群（海岸可站立）
  if (totalFood() < 60 + pop * 3 && tasksPending("FISH", true).length < 2) {
    const a = pickAnchor();
    for (const [k, v] of world.fishStock) {
      if (v < 2) continue;
      const [fx, fy] = k.split(",").map(Number);
      if (Math.abs(fx - a.x) + Math.abs(fy - a.y) > 26) continue;
      const shore = neighborsOf(fx, fy).find(p => walkable(p.x, p.y));
      if (shore && !tasks.list.some(t => !t.done && t.type === "FISH" && t.fishX === fx && t.fishY === fy)) {
        tasksAdd({ type: "FISH", x: shore.x, y: shore.y, need: 5, fishX: fx, fishY: fy });
        break;
      }
    }
  }

  // 2h2. 渔船：有码头且海上有鱼群 → 渔民驾小渔船近海捕捞（渔获回港入粮池；渔民休整后才再出港）
  if (world.era >= 1 && world.docks.length &&
      world.ships.filter(s => s.boat).length < SIM.FISHING_BOAT_CAP &&
      world.fishStock.size > 0) {
    const fisher = agents.find(x => !x.dead && !x.task && !x.voyaging && !x.rescuing &&
      (x.hobby === "fishing" || x.job === "fisher") &&
      (!x.boatRestT || world.time > x.boatRestT));
    if (fisher) {
      const dock = world.docks.reduce((b, d) =>
        !b || Math.abs(d.x - fisher.x) + Math.abs(d.y - fisher.y) < Math.abs(b.x - fisher.x) + Math.abs(b.y - fisher.y) ? d : b, null);
      if (dock && fisher.goTo(dock.x, dock.y)) {
        fisher.state = "walk";
        fisher.onArrive = () => fisher.startFishingTrip(dock);
      }
    }
  }

  // 2h3. 探索者边疆拓殖：探索者的家随前沿迁移（每 30s 检查一次），前沿旁无房则立项建房——城市向星空生长
  if (world.time - (_frontierCd || -999) > 30) {
    _frontierCd = world.time;
    for (const e of agents.filter(a => !a.dead && a.job === "explorer" && a.home && !a.voyaging)) {
      const front = findFrontier(Math.floor(e.home.x), Math.floor(e.home.y), 60);
      if (!front) continue;
      const dHome = Math.abs(front.x - e.home.x) + Math.abs(front.y - e.home.y);
      if (dHome <= 50) continue;   // 家离前沿足够近
      // 前沿附近找已有房子迁居
      const nearHouse = world.houses.find(h => Math.abs(h.x - front.x) + Math.abs(h.y - front.y) < 15 &&
        agents.filter(a2 => !a2.dead && a2 !== e && a2.home && a2.home.x === h.x && a2.home.y === h.y).length < 3);
      if (nearHouse) {
        e.home = { x: nearHouse.x, y: nearHouse.y };
        logMsg(`探索者 ${e.name} 把家搬到了边疆，离世界边界更近了。`);
      } else if (!tasks.list.some(k => !k.done && k.type === "BUILD" &&
          Math.abs(k.x - front.x) + Math.abs(k.y - front.y) < 12)) {
        // 前沿旁无房：立项边疆新居（不与其他建房任务挤在一起）
        const spot = expandSpot(front, 2, 8, T.GRASS, new Set()) || findSpot(front.x, front.y, 2, 8, T.GRASS);
        if (spot) {
          tasksAdd({ type: "BUILD", x: spot.x, y: spot.y, need: 14 });
          logMsg(`边疆营帐：探索者的新居将立在前沿 (${spot.x},${spot.y}) 旁。`);
        }
      }
    }
  }

  // 3. 饥荒告警（一天最多提醒一次，避免刷屏）
  const days = totalFood() / Math.max(1, pop * 0.9);
  if (days < 1 && pop > 0) { logThrottled(`饥荒告警：存粮仅够 ${days.toFixed(1)} 天！`, SIM.DAY_LEN); emit("famine"); }

  // 4. 人口自然增长：由农田承载余量驱动（田先于人到位），饥荒期停止生育
  //    出生安全垫随人口放大（food > 100 + 人口×4），防止出生率超过承载力引发饿死潮
  //    BIRTH_CHECK 是每秒概率，规划器每 PLANNER_INTERVAL 秒才判一次，需换算成窗口概率
  const hasRoom = world.houses.length * 3 > pop;
  // 出生线（死锁 #4/#10 的含等号边界）：产粮田×5 >= 人口+4；coffee 田不产粮不计入，只做排除、边界语义不变
  if (pop > 0 && totalFood() > 40 && foodFarms * 5 >= pop + 4 && hasRoom && rand() < SIM.BIRTH_CHECK * SIM.PLANNER_INTERVAL) {
    // 亲子：出生序号确定性选亲（hash2 不消耗 rand 流，保证固定种子回归与旧版逐位一致）
    const seq = (world.birthSeq = (world.birthSeq || 0) + 1);
    const mothers = agents.filter(a => !a.dead && a.sex === "f" && a.age >= 20 && a.age <= 60);   // 育龄母池（v0.6.4：不分性别统一 20~60；0 岁新生儿天然不在内）
    const mother = mothers.length ? mothers[(hash2(seq, 7717) * mothers.length) | 0] : null;
    let father = null;
    const adultM = agents.filter(a => !a.dead && a.sex === "m" && a.age >= 20 && a.age <= 60);   // 父亲候选池：与母池同育龄 20~60（v0.6.4）
    if (mother && adultM.length) {
      // 父亲选取：同屋优先 → 同聚落次之 → 全体成年男兜底（home 按坐标比较：各人 home 是独立对象，引用永不相同）
      const sameHouse = mother.home ? adultM.filter(a => a.home &&
          a.home.x === mother.home.x && a.home.y === mother.home.y) : [];
      const nearHome = sameHouse.length ? sameHouse
        : mother.home ? adultM.filter(a => a.home &&
            Math.abs(a.home.x - mother.home.x) + Math.abs(a.home.y - mother.home.y) <= SIM.SETTLEMENT_RADIUS) : [];
      const pool = nearHome.length ? nearHome : adultM;
      father = pool[(hash2(seq, 8819) * pool.length) | 0];
    }
    // 姓：50/50 随父姓或母姓（直接继承姓氏字段，支持复姓）；单亲随在世一方；双缺 null → 构造函数回退随机姓
    const sn = father && mother ? (hash2(seq, 9283) < 0.5 ? father.surname : mother.surname)
      : mother ? mother.surname : father ? father.surname : null;
    // 出生点：生在母亲家旁（母亲无房或选址失败 → 走原兜底），选址计算在选亲之后
    let near = null;
    if (mother && mother.home) near = findSpot(mother.home.x, mother.home.y, 1, 4, T.GRASS);   // 生在母亲家旁
    if (!near) near = findBirthSpot();
    const birthCity = near && ownerSettle(near.x, near.y);
    if (near && birthCity && ensureStock(birthCity).food < 12) { /* 出生城市存粮不足：暂缓生育 */ }
    else if (near) {
      const babyGen = Math.max((mother && mother.gen) || 1, (father && father.gen) || 1) + ((mother || father) ? 1 : 0);
      if (babyGen > (world.maxGen || 1)) { world.maxGen = babyGen; if (babyGen >= 3 && typeof recordEpic === "function") recordEpic("gen_" + babyGen, "🏮", `文明延续至第 ${babyGen} 代`, `${sn || "先民"}氏新丁降生，群岛血脉绵延至第 ${babyGen} 代。`, near.x, near.y); }
      const baby = spawnAgent(near.x, near.y, false, {
        surname: sn,
        father: father && father.name,
        mother: mother && mother.name,
        fatherId: father && father.id,
        motherId: mother && mother.id,
        gen: babyGen,
      });
      baby.age = 0;   // 新生儿从 0 岁长大（1 游戏年 = 1 岁）
      logThrottled(`新生命降临${mother ? `（${mother.name}${father ? " 与 " + father.name + " 之家" : "家"} · 第 ${babyGen} 代）` : ""}，人口达到 ${pop + 1}。`, 8);
      emit("birth", { x: baby.x, y: baby.y });
    }
  }

  // 5. 疆土随人口生长：每增长 30 人，规划署主动开辟一片新疆土（无人口上限）
  if (pop >= (world.expansions + 1) * SIM.EXPAND_EVERY) {   // 每 30 人生长一次疆土（v0.6.18：20→EXPAND_EVERY，与聚落升级线 [12,36,90] 配套）
    expand();
  }

  // 6. 冻结任务自愈：冻结超 60 秒的**开凿**工程，自动把周围 2 格同类障碍补成立项（山地走廊保留宽度机制）。
  //    FILL/BRIDGE 不参与扩散：跨水通路由 goTo 的连续水段桥线一次成型（1 格宽细桥，不再菱形铺沙）。
  //    建造/填海类任务累计冻结 180 秒仍无法施工 → 放弃（填海恢复为水），释放名额
  for (let i = tasks.list.length - 1; i >= 0; i--) {
    const t = tasks.list[i];
    if ((t.blockedCount || 0) < 3) continue;
    t.freezeAge = (t.freezeAge || 0) + SIM.PLANNER_INTERVAL;
    t.freezeTotal = (t.freezeTotal || 0) + SIM.PLANNER_INTERVAL;   // 永不重置的冻结累计（60s 自愈会清 freezeAge——放弃判定要用它）

    // 新式饮品建筑与地标同款：累计冻结（freezeTotal，60s 自愈会清 freezeAge）达 180s 仍无法施工 → 放弃还原工地，释放名额
    if (t.freezeTotal >= 180 && (t.type === "BUILD" || t.type === "FARM" || t.type === "PASTURE" || t.type === "FILL" ||
        t.type === "WELL" || t.type === "BREWERY" || t.type === "PRESS" || t.type === "ROASTERY" ||
        t.type === "GAZEBO" || t.type === "THEATER" || t.type === "ARENA" ||
        t.type === "BONFIRE" || t.type === "LIGHTHOUSE" || t.type === "WINDMILL" || t.type === "OBSERVATORY" ||
        t.type === "ACADEMY" || t.type === "MONUMENT" || t.type === "HOTSPRING" || t.type === "MUSEUM" || t.type === "MARKET")) {
      for (const w of t.workers) { if (w.task === t) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
      if (t.type === "FILL") {
        if (tileAt(t.x, t.y) === T.SITE) setTile(t.x, t.y, T.WATER);
      } else if (tileAt(t.x, t.y) === T.SITE) {
        setTile(t.x, t.y, t._origTile !== undefined ? t._origTile : T.GRASS);
      }
      tasks.list.splice(i, 1);
      bumpTaskVer();
      logThrottled("规划署放弃了一处无法施工的地块。", 60);
      continue;
    }
    // 游乐园圈地放弃（v0.5.0）：累计冻结 300s 无法施工 → 水面格还原浅水、工地格还原草地，选址门保留
    if (t.freezeTotal >= 300 && t.type === "PARK") {
      for (const w of t.workers) { if (w.task === t) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
      for (const k of (t.waterCells || [])) {
        const [px, py] = k.split(",").map(Number);
        if (tileAt(px, py) === T.SITE) setTile(px, py, T.WATER);
      }
      for (let yy = t.y0; yy <= t.y1; yy++) for (let xx = t.x0; xx <= t.x1; xx++) {
        if (tileAt(xx, yy) === T.SITE) setTile(xx, yy, T.GRASS);
      }
      tasks.list.splice(i, 1);
      bumpTaskVer();
      logThrottled("规划署放弃了游乐园选址，等待更合适的场地。", 60);
      continue;
    }
    // 追踪/采集/基础设施类冻结放弃（v0.5.0+v0.9.1）：跨海不可达目标按累计冻结时长撤销；
    // BRIDGE 是国家工程不放弃（对岸终将接通），圈地类建筑沿用上方 revert 规则
    const giveUpAt = { HUNT: 180, CAPTURE: 180, GATHER: 180, FISH: 180, FETCH_WATER: 180, PLANT: 180, PLANT_BERRY: 180,
      EXCAV: 180, DOCK: 180, QUARRY: 180, SANDPIT: 180, FERRIS: 180, CAROUSEL: 180, COASTER: 180, SURVEY: 180, DIG: 300 }[t.type];
    if (giveUpAt && t.freezeTotal >= giveUpAt) {
      for (const w of t.workers) { if (w.task === t) { w.task = null; if (w.state === "walk" || w.state === "work") w.state = "idle"; } }
      tasks.list.splice(i, 1);
      bumpTaskVer();
      continue;
    }
    if (t.freezeAge < 60) continue;
    t.freezeAge = 0;
    t.blockedCount = 0;
    bumpTaskVer();
    if (t.type !== "DIG") continue;   // 只有开凿需要横向扩宽（凹形山壁卡死），水路已改用桥线
    if (tasksPending("DIG").length >= 40) continue;   // 自愈扩宽总量护栏：冻结 DIG 的 5×5 撒种不再无界繁衍
    for (let dy2 = -2; dy2 <= 2; dy2++) {
      for (let dx2 = -2; dx2 <= 2; dx2++) {
        const nx2 = t.x + dx2, ny2 = t.y + dy2;
        const meta2 = TILE_META[tileAt(nx2, ny2)];
        if (meta2.diggable && !tasks.list.some(k => !k.done && k.x === nx2 && k.y === ny2)) {
          tasksAdd({ type: "DIG", x: nx2, y: ny2 });
        }
      }
    }
  }

  // 7. 丰收宴席：存粮远超需求时全城共食（每 3 天最多一次），富余粮食有了出口
  if (pop > 0 && totalFood() > 60 + pop * 5 && world.time - _lastFeast > SIM.DAY_LEN * 3) {
    // 宴席消耗由存粮最多的城市承担
    const rich = world.settlements.slice().sort((a, b) => (b.stock ? b.stock.food || 0 : 0) - (a.stock ? a.stock.food || 0 : 0))[0];
    if (rich) ensureStock(rich).food = Math.max(0, ensureStock(rich).food - (40 + pop));
    _lastFeast = world.time;
    for (const a of agents) { a.hunger = 100; a.energy = Math.min(100, a.energy + 30); a.mood = Math.min(100, (a.mood || 0) + (SIM.MOOD_FEAST || 25)); }
    logMsg("丰收宴席：全城共食，欢声笑语。");
    emit("feast");
  }

  // 8. 聚落发展：繁荣度 = 辖区内房×3 + 田×2；达到分数线升级为 村庄/城镇/城市
  for (const s of world.settlements) {
    let score = 0;
    for (const h of world.houses) {
      if (Math.abs(h.x - s.x) + Math.abs(h.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 3;
    }
    for (const f of world.farms) {
      if (Math.abs(f.x - s.x) + Math.abs(f.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 2;
    }
    for (const b of (world.bonfires || [])) if (Math.abs(b.x - s.x) + Math.abs(b.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 3;
    for (const w of (world.windmills || [])) if (Math.abs(w.x - s.x) + Math.abs(w.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 4;
    for (const l of (world.lighthouses || [])) if (Math.abs(l.x - s.x) + Math.abs(l.y - s.y) <= SIM.SETTLEMENT_RADIUS + 6) score += 4;
    for (const ac of (world.academies || [])) if (Math.abs(ac.x - s.x) + Math.abs(ac.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 4;
    for (const mn of (world.monuments || [])) if (Math.abs(mn.x - s.x) + Math.abs(mn.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 5;
    for (const hs of (world.hotsprings || [])) if (Math.abs(hs.x - s.x) + Math.abs(hs.y - s.y) <= SIM.SETTLEMENT_RADIUS + 3) score += 4;
    for (const o of (world.observatories || [])) if (Math.abs(o.x - s.x) + Math.abs(o.y - s.y) <= SIM.SETTLEMENT_RADIUS + 4) score += 8;
    const musBonus = typeof hasHousedRelic === "function" && hasHousedRelic("prosper") ? 16 : 6;
    for (const mu of (world.museums || [])) if (Math.abs(mu.x - s.x) + Math.abs(mu.y - s.y) <= SIM.SETTLEMENT_RADIUS + 3) score += musBonus;
    for (const mk of (world.markets || [])) if (Math.abs(mk.x - s.x) + Math.abs(mk.y - s.y) <= SIM.SETTLEMENT_RADIUS + 2) score += 5;
    const lv = score >= SIM.SETTLEMENT_SCORE[2] ? 3
             : score >= SIM.SETTLEMENT_SCORE[1] ? 2
             : score >= SIM.SETTLEMENT_SCORE[0] ? 1 : 0;
    if (lv > s.level) {
      s.level = lv;
      const title = ["定居点", "村庄", "城镇", "城市"][lv];
      logMsg(`「${s.name}」繁荣兴盛，升级为${title}。`);
      emit("settlement-up", { x: s.x, y: s.y, level: lv });
      if (lv >= 2) {
        // 城邦时代：划定功能区（农业区/居住区/市中心），后续选址向对应分区倾斜
        const a = rand() * Math.PI * 2;
        s.zones = [
          { type: "farm", x: Math.round(s.x + Math.cos(a) * 9), y: Math.round(s.y + Math.sin(a) * 9), r: 6 },
          { type: "housing", x: Math.round(s.x + Math.cos(a + Math.PI) * 8), y: Math.round(s.y + Math.sin(a + Math.PI) * 8), r: 6 },
          { type: "market", x: s.x, y: s.y, r: 4 },
        ];
        world.zonesVersion = (world.zonesVersion || 0) + 1;
        logMsg(`「${s.name}」划定功能区：农业区、居住区与市中心。`);
        buildTownRoads(s);
      }
      if (lv >= 3) {
        // 文明时代：在居住区兴建高层住宅社区
        const z = s.zones && s.zones.find(z => z.type === "housing");
        const base = z ? findSpot(z.x, z.y, 0, z.r, T.GRASS) : null;
        if (base) {
          let built = 0;
          for (let dx = 0; dx < 3; dx++) {
            if (tileAt(base.x + dx, base.y) === T.GRASS) {
              tasksAdd({ type: "BUILD", x: base.x + dx, y: base.y, need: 12, floors: 3 });
              built++;
            }
          }
          if (built) logMsg(`「${s.name}」兴建高层住宅社区（${built} 栋高楼）。`);
        }
      }
    }
  }

  // 8b. 海洋工程：抛石筑浅（DEEP→WATER）与外港航道疏浚（WATER→DEEP + 采海沙）
  planSeaEngineering(pop);

  // 9. 时代演进：文明整体迈入新纪元
  eraCheck(pop);

  // 10. 劳动力市场：职业随需求流转（没活干会转行）
  jobMarketTick(pop);

  assignHomes();
}

function freeNeighbor(x, y) {
  const c = neighborsOf(x, y).filter(p => walkable(p.x, p.y));
  return c.length ? c[randInt(0, c.length - 1)] : null;
}

// 时代演进：按最高聚落等级与人口里程碑判定（见 config.ERAS）
function eraCheck(pop) {
  let target = 0;
  const maxLevel = world.settlements.reduce((m, s) => Math.max(m, s.level), 0);
  if (maxLevel >= 1) target = 1;
  if (maxLevel >= 2) target = 2;
  if (maxLevel >= 3) target = 3;
  if (pop >= 150 && world.settlements.filter(s => s.level >= 3).length >= 2) target = 4;
  if (target > world.era) {
    world.era = target;
    logMsg(`文明迈入新的纪元——${ERAS[target].name}！`);
    if (typeof recordEpic === "function") recordEpic("era_" + target, "👑", `迈入${ERAS[target].name}`, `群岛聚落欣欣向荣，正式跨入${ERAS[target].name}。`, world.store.x, world.store.y);
    emit("era-up", { x: world.store.x, y: world.store.y, era: target });
  }
}
// 城内筑路：聚落辖区内的房/田沿直线铺路到粮仓（每格消耗 1 石材，石材不足则停工）
function buildTownRoads(s) {
  const R = SIM.SETTLEMENT_RADIUS;
  const buildings = [...world.houses, ...world.farms];
  let laid = 0;
  const stock = ensureStock(s);
  for (const b of buildings) {
    const d = Math.abs(b.x - s.x) + Math.abs(b.y - s.y);
    if (d <= 1 || d > R) continue;
    const n = Math.max(Math.abs(b.x - s.x), Math.abs(b.y - s.y));
    for (let i = 1; i < n; i++) {
      const x = Math.round(s.x + (b.x - s.x) * (i / n));
      const y = Math.round(s.y + (b.y - s.y) * (i / n));
      if (tileAt(x, y) === T.GRASS) {
        if (stock.stone < 1) continue;
        stock.stone -= 1;
        setTile(x, y, T.PATH);
        laid++;
      }
    }
  }
  if (laid > 0) logMsg(`「${s.name}」修筑道路 ${laid} 段，城内通衢成型。`);
}

// 出生点：任选一栋房屋找邻格空地；6 成概率偏向已成型的聚落（人往城里走）
function findBirthSpot() {
  const towns = world.settlements.filter(s => s.level >= 1);
  if (towns.length && rand() < 0.6) {
    const s = towns[randInt(0, towns.length - 1)];
    const p = freeNeighbor(s.x, s.y);
    if (p) return p;
  }
  for (let i = 0; i < 8; i++) {
    const h = world.houses[randInt(0, world.houses.length - 1)];
    const p = freeNeighbor(h.x, h.y);
    if (p) return p;
  }
  return null;
}

// ---- 农田生长（需水灌溉：5 格以内有水才能成熟，缺水停滞；结果缓存 2 秒节流） ----
function farmTick(dt) {
  for (const f of world.farms) {
    f.waterCd = (f.waterCd || 0) - dt;
    if (f.waterCd <= 0) {
      f.waterCd = 2;
      const was = f.irrigated;
      f.irrigated = nearAny(f.x, f.y, [T.WATER, T.DEEP], 5);
      if (was && !f.irrigated) logThrottled("一片农田失去了灌溉水源，收成停滞了。", 60);
    }
    const raining = !!world.rain;
    const dragonBless = typeof azureDragonNear === "function" && azureDragonNear(f.x + 0.5, f.y + 0.5);
    if (!f.irrigated && !raining && !dragonBless) continue;   // 缺水且无甘霖/青龙灵雨：停止生长
    // 气候因子（v0.6.15）× 四季节令因子（v0.9.0）× 风车磨坊惠农因子（v0.9.0）× 甘霖润泽（v0.10.0）× 青龙行云布雨（v0.15.0）
    const cl = climateAt(f.x, f.y);
    const sMul = (SIM.SEASON_FARM && SIM.SEASON_FARM[seasonOf()]) || 1;
    const wm = windmillNear(f.x, f.y);
    const wMul = wm ? (SIM.WINDMILL_FARM_FAST || 1.2) : 1;
    const festSpringMul = (world.festival && world.festival.kind === "spring") ? 1.15 : 1;
    const rMul = festSpringMul * (raining ? (SIM.RAIN_FARM_FAST || 1.12) : 1) * (dragonBless ? (SIM.DRAGON_FARM_FAST || 1.25) : 1) * (typeof hasHousedRelic === "function" && hasHousedRelic("farm") ? 1.08 : 1);
    f.grow += dt * (cl === "snow" ? SIM.CLIMATE.SNOW_FARM : cl === "drought" ? SIM.CLIMATE.DROUGHT_FARM : 1) * sMul * wMul * rMul;
    // 咖啡田走独立成熟周期与产出：产咖啡豆（不产粮，不进粮食产能口径）
    if (f.grow >= (f.crop === "coffee" ? SIM.COFFEE_MATURITY : SIM.FARM_MATURITY)) {
      f.grow = 0;
      const st = ownerSettle(f.x, f.y);
      if (st) {
        if (f.crop === "coffee") ensureStock(st).beans += SIM.COFFEE_YIELD;   // 咖啡豆进所属城市库存
        else ensureStock(st).food += SIM.FARM_YIELD + (wm ? (SIM.WINDMILL_YIELD_BONUS || 1) : 0);   // 磨坊旁粮田收成 +1
      }
      f.flash = 0.6; // 成熟闪光（渲染用）
    }
    if (f.flash > 0) f.flash -= dt;
  }
}

// ---- 天象、节令与文明曲线采样（v0.6.14/15 + v0.9.0 四季轮转/月度统计）----
// 契约：world.meteor = null | { t0, dur }；world.storm = null | { x, y, dx, dy, born, life, r }
let _skySec = -1;
let _lastSeason = "spring";
let _lastHistMonth = -1;
const _SEASON_LOGS = {
  spring: "春风拂过群岛，百花初绽，万物迎来了春耕时节。",
  summer: "盛夏来临，阳光炽烈，近海鱼汛渐盛。",
  autumn: "金秋时节，层林尽染，田野飘来丰收的谷香。",
  winter: "凛冬降临，寒风掠过海岸，篝火广场愈发温暖。",
};
function weatherTick(dt) {
  // 台风：逐帧漂移（0.5 格/秒），生命到点即消散（出界/靠岸不硬检）
  if (world.storm) {
    const st = world.storm;
    if (world.time > st.born + st.life) { world.storm = null; logMsg("台风在海面上消散了。"); }
    else { st.x += st.dx * 0.5 * dt; st.y += st.dy * 0.5 * dt; }
  }
  const sec = Math.floor(world.time);
  if (sec === _skySec) return;   // 掷骰窗口：每 sim 秒一次
  _skySec = sec;
  // 四季更迭播报（零 rand 消耗）
  const curSeason = seasonOf();
  if (curSeason !== _lastSeason) {
    _lastSeason = curSeason;
    if (world.time >= SIM.DAY_LEN && _SEASON_LOGS[curSeason]) {
      logMsg(_SEASON_LOGS[curSeason]);
      emit("season-change", curSeason);
    }
  }
  // 月度文明统计采样（供世界图鉴历史趋势折线图绘制，保留最近 180 个月 = 15 游戏年）
  const curMonth = Math.floor(world.time / SIM.DAY_LEN);
  if (curMonth !== _lastHistMonth) {
    _lastHistMonth = curMonth;
    let moodSum = 0, aliveN = 0;
    for (let i = 0; i < agents.length; i++) {
      if (!agents[i].dead) { moodSum += agents[i].mood || 0; aliveN++; }
    }
    if (!world.history) world.history = [];
    if (!world.history.length || world.history[world.history.length - 1].m !== curMonth) {
      world.history.push({
        m: curMonth,
        pop: aliveN,
        food: Math.floor(totalFood()),
        mood: aliveN ? Math.round((moodSum / aliveN) * 10) / 10 : 0,
        settles: world.settlements.length,
      });
      if (world.history.length > 180) world.history.shift();
    }
  }
  // 流星：夜间偶现（上颗过期 → 清空并进入 2~4 游戏夜冷却；先到点先掷骰）
  if (world.meteor && world.time > world.meteor.t0 + world.meteor.dur) {
    world.meteor = null;
    world.meteorNext = world.time + randRange(SIM.METEOR_GAP_MIN, SIM.METEOR_GAP_MAX);
  }
  if (!world.meteor && !isDaytime() && world.time >= (world.meteorNext || 0) && rand() < 0.02) {
    world.meteor = { t0: world.time, dur: SIM.METEOR_DUR };
    // 纪事播报：三文案 hash 轮换（不耗 rand 流；约每 2~4 游戏夜一颗，一年 3~6 条不刷屏）
    const _meteorMsgs = ["一颗流星划过夜空。", "流星拖着长尾坠向海平线。", "有人对着流星许了愿。"];
    logMsg(_meteorMsgs[(hash2(world.meteor.t0, 911) * 3) | 0]);
    emit("meteor-start");
  }
  // 台风：偶起于主仓 40~90 格外的深海格（方向随机单位向量，寿命 60~120 秒）
  if (!world.storm && rand() < SIM.TYPHOON_CHANCE) {
    for (let i = 0; i < 30; i++) {
      const a = rand() * Math.PI * 2, d = randRange(40, 90);
      const x = Math.round(world.store.x + Math.cos(a) * d), y = Math.round(world.store.y + Math.sin(a) * d);
      if (tileAt(x, y) !== T.DEEP) continue;
      const ang = rand() * Math.PI * 2;
      world.storm = { x: x + 0.5, y: y + 0.5, dx: Math.cos(ang), dy: Math.sin(ang),
        born: world.time, life: randRange(SIM.TYPHOON_LIFE_MIN, SIM.TYPHOON_LIFE_MAX), r: SIM.TYPHOON_R };
      logMsg("远处海面起了台风，浪头翻滚。");
      break;
    }
  }
  // 甘霖春雨（v0.10.0：非冬季且无台风时 hash2 确定性触发，零 rand 消耗；润泽旱田并加速作物生长）
  if (world.rain && world.time > world.rain.t0 + world.rain.dur) {
    world.rain = null;
    world.rainNext = world.time + (SIM.RAIN_GAP_MIN || 150) +
      hash2(sec, 1789) * ((SIM.RAIN_GAP_MAX || 260) - (SIM.RAIN_GAP_MIN || 150));
    if (!world.storm && world.timeOfDay >= SIM.NIGHT_END && world.timeOfDay <= SIM.NIGHT_START) {
      world.rainbow = { t0: world.time, dur: SIM.RAINBOW_DUR || 24 };
      logMsg("雨霁云开，一道绚丽的双彩虹横跨群岛长空！");
      emit("rainbow-start");
    } else {
      logMsg("雨过天晴，群岛草木焕发新绿。");
    }
  } else if (!world.rain && !world.storm && curSeason !== "winter" &&
             world.time >= (world.rainNext || 0) &&
             hash2(sec, (world.seed || 1) + 1777) < (SIM.RAIN_CHANCE || 0.0045)) {
    const dur = Math.round((SIM.RAIN_DUR_MIN || 35) +
      hash2(sec, 1783) * ((SIM.RAIN_DUR_MAX || 55) - (SIM.RAIN_DUR_MIN || 35)));
    world.rain = { t0: world.time, dur };
    logMsg(curSeason === "spring"
      ? "春雨淅沥落下，甘霖滋润着群岛的每一寸田畴。"
      : "温润的阵雨掠过群岛，干渴的土地得以舒缓。");
    emit("rain-start");
  }
  // 雨后双彩虹与冬夜极光（v0.14.0：纯 hash2 确定性天象，零 rand 消耗；鼓舞清醒居民心情）
  if (world.rainbow && (world.time > world.rainbow.t0 + world.rainbow.dur || world.storm || world.rain)) {
    world.rainbow = null;
  }
  const isNightNow = world.timeOfDay > SIM.NIGHT_START || world.timeOfDay < SIM.NIGHT_END;
  if (world.aurora && (world.time > world.aurora.t0 + world.aurora.dur || !isNightNow || world.storm)) {
    world.aurora = null;
  } else if (!world.aurora && curSeason === "winter" && isNightNow && !world.storm && !world.rain &&
             world.time >= (world.auroraNext || 0) &&
             hash2(sec, (world.seed || 1) + 2903) < (SIM.AURORA_CHANCE || 0.008)) {
    const adur = Math.round((SIM.AURORA_DUR_MIN || 28) +
      hash2(sec, 2909) * ((SIM.AURORA_DUR_MAX || 42) - (SIM.AURORA_DUR_MIN || 28)));
    world.aurora = { t0: world.time, dur: adur };
    world.auroraNext = world.time + 110 + hash2(sec, 2917) * 90;
    logMsg("冬夜澄澈无云，翡翠与紫罗兰色的极光在群岛夜空静静流淌。");
    emit("aurora-start");
  }
  // 海市蜃楼（v0.17.0：晴朗白昼海天折射仙阙奇景，零 rand 确定性触发）
  if (world.mirage && (world.time > world.mirage.t0 + world.mirage.dur || isNightNow || world.storm || world.rain)) {
    world.mirage = null;
  } else if (!world.mirage && !isNightNow && curSeason !== "winter" && !world.storm && !world.rain &&
             world.timeOfDay >= 0.25 && world.timeOfDay <= 0.74 &&
             world.time >= (world.mirageNext || 0) &&
             hash2(sec, (world.seed || 1) + 4219) < (SIM.MIRAGE_CHANCE || 0.0065)) {
    const mdur = Math.round((SIM.MIRAGE_DUR_MIN || 24) +
      hash2(sec, 4223) * ((SIM.MIRAGE_DUR_MAX || 38) - (SIM.MIRAGE_DUR_MIN || 24)));
    world.mirage = { t0: world.time, dur: mdur };
    world.mirageNext = world.time + 145 + hash2(sec, 4229) * 90;
    logMsg("海天奇观！晴昼暖风在远洋海面折射出缥缈的「海市蜃楼」，琼楼仙屿隐现云波之间！");
    if (typeof recordEpic === "function") recordEpic("first_mirage", "🏯", "沧海初现海市蜃楼", "晴空海面折射出蓬莱仙阙般的缥缈蜃景，水手与居民叹为观止。", world.store.x, world.store.y);
    emit("mirage-start");
  }
  // 四时传统节俗盛景（v0.10.0 祈福灯会 → v0.17.0 升级全四季节俗：春耕花朝祭 / 夏至流光河灯节 / 金秋丰年庙会 / 冬至围炉岁宴）
  if (world.festival && world.time > world.festival.t0 + world.festival.dur) {
    world.festival = null;
  }
  {
    const yr = Math.floor(curMonth / SIM.YEAR_DAYS) + 1;
    const mo = (curMonth % SIM.YEAR_DAYS) + 1;
    const fTag = yr + "-" + mo;
    const isFestMonth = (mo === 1 && yr >= 2) || (mo === 5 && yr >= 1) || (mo === 9 && yr >= 1) || (mo === 12 && yr >= 2);
    if (!world.festival && isFestMonth &&
        world.festivalTag !== fTag && world.era >= 1 &&
        agents.length >= (SIM.FESTIVAL_POP_MIN || 14) &&
        totalFood() > 50 + agents.length * 2 && world.settlements.length > 0) {
      let host = world.settlements[0];
      for (let i = 1; i < world.settlements.length; i++) {
        if ((world.settlements[i].level || 0) > (host.level || 0)) host = world.settlements[i];
      }
      world.festivalTag = fTag;
      world.festivalCount = (world.festivalCount || 0) + 1;
      const kind = mo === 1 ? "spring" : mo === 5 ? "summer" : mo === 9 ? "autumn" : "winter";
      world.festival = { t0: world.time, dur: SIM.FESTIVAL_DUR || 25, kind, city: host.name, x: host.x, y: host.y };
      const festMsg = kind === "spring"
        ? `春耕花朝！「${host.name}」张灯结彩、祈愿春种生机勃发（第 ${yr} 年迎春盛典）。`
        : kind === "summer"
        ? `夏至河灯！「${host.name}」在河湾与港畔放流千盏莲花河灯，流光映波、祈愿舟楫平安。`
        : kind === "autumn"
        ? `金秋庙会！「${host.name}」举行丰年祈福灯会，天灯升空、市集欢腾。`
        : `冬至围炉！「${host.name}」燃起岁末暖炉、温酒共叙，全城驱寒迎新。`;
      logMsg(festMsg);
      emit("festival", world.festival);
    }
  }
}

// ---- 模拟主步进 ----
let _plannerCd = SIM.PLANNER_INTERVAL;
let _lastFeast = -999;
let _resScanTick = 0;   // 资源采集选址扫描节流计数（每 5 个规划周期扫一次，见 plannerTick 2e）
let _interBridgeCd = -999;   // 岛际大桥立项节流（30s 一查）
let _frontierCd = -999;
let _tradeCd = -999;         // 城际海贸商船调度节流（v0.9.0）
let _seaMorphCd = 6;         // 自然深浅海潮汐冲淤节流（v0.13.0）
let _seaEngCd = -999;        // 人为抛石筑浅与疏浚航道立项节流（v0.13.0）

function simResetTimers(tNow) {
  const base = (tNow || 0) - 999;
  _plannerCd = SIM.PLANNER_INTERVAL;
  _lastFeast = base;
  _resScanTick = 0;
  _interBridgeCd = base;
  _frontierCd = base;
  _tradeCd = base;
  _seaMorphCd = SIM.SEA_MORPH_INTERVAL || 6;
  _seaEngCd = base;
  _skySec = Math.floor(tNow || 0) - 1;
  _lastSeason = typeof seasonOf === "function" ? seasonOf(tNow || 0) : "spring";
  _lastHistMonth = -1;
}

function simUpdate(dt) {
  world.time += dt;
  world.timeOfDay = (world.time % SIM.DAY_LEN) / SIM.DAY_LEN;
  weatherTick(dt);

  for (const a of agents) a.update(dt);
  for (const c of creatures) c.update(dt);
  shipTick(dt);
  // 死者退场（名册/住房/任务引用同步释放）
  for (let i = agents.length - 1; i >= 0; i--) {
    if (agents[i].dead) agents.splice(i, 1);
  }
  // 生物死者退场（v0.5.0）：死尸留守会被所有全表扫描白白遍历——物种扩容后泄漏放大成性能杀手
  // （任务/驯化/救援等外部引用持有对象本身，出列不影响引用有效性）
  for (let i = creatures.length - 1; i >= 0; i--) {
    if (creatures[i].dead) creatures.splice(i, 1);
  }
  farmTick(dt);
  berryTick();
  wildBreedTick();
  spawnWhaleOccasionally();
  if (typeof mythicEcologyTick === "function") mythicEcologyTick();
  quarryTick();
  if (world.markets && world.markets.length > 0 && world.settlements.length >= 2 && (world.time % 60 <= dt)) {
    for (const mk of world.markets) {
      const ms = ownerSettle(mk.x, mk.y) || nearestSettlement(mk.x, mk.y);
      if (ms) {
        const st = ensureStock(ms);
        st.food += 3;
        const bev = (seasonOf() === "autumn" || seasonOf() === "winter") ? "beer" : "juice";
        st[bev] = (st[bev] || 0) + 1;
      }
    }
  }

  _seaMorphCd -= dt;
  if (_seaMorphCd <= 0) {
    _seaMorphCd = SIM.SEA_MORPH_INTERVAL || 6;
    seaMorphTick();
  }

  _plannerCd -= dt;
  if (_plannerCd <= 0) { _plannerCd = SIM.PLANNER_INTERVAL; plannerTick(); }
}

const _BUILDER_TASK_TYPES = new Set([
  "BUILD", "BRIDGE", "FILL", "SHOAL", "DREDGE", "EXCAV", "PASTURE", "DOCK", "QUARRY", "SANDPIT",
  "PLANT", "PLANT_BERRY", "WELL", "BREWERY", "PRESS", "ROASTERY",
  "GAZEBO", "THEATER", "ARENA", "PARK", "FERRIS", "CAROUSEL", "COASTER",
  "BONFIRE", "LIGHTHOUSE", "WINDMILL", "OBSERVATORY", "ACADEMY", "MONUMENT", "HOTSPRING", "MUSEUM", "MARKET",
]);

// 劳动力市场：职业随需求平滑流转——零待办的职业逐渐转出，最缺工的职业逐渐补入
// v0.13.0 优化：将原 29 次 tasksPending 全表重复遍历合并为单次 O(N) 扫描
function jobMarketTick(pop) {
  // 探索者名额：按人口每 20 人 1 名（世界边界推进的主力），至少 1 人
  // 缺额时从人数最多的非探索者职业中挑 adventure 最高者转职（不抽独苗职业，避免抽走唯一的渔夫/猎人）
  const explorerN = agents.filter(a => !a.dead && a.job === "explorer").length;
  const explorerWant = Math.max(1, Math.floor(agents.length / 20));
  if (explorerN < explorerWant) {
    const byJob = {};
    for (const a of agents) if (!a.dead && a.job !== "explorer") (byJob[a.job] = byJob[a.job] || []).push(a);
    let pool = null;
    for (const j of Object.keys(byJob)) {
      if (byJob[j].length < 2) continue;
      if (!pool || byJob[j].length > pool.length) pool = byJob[j];
    }
    if (pool) {
      const best = pool.sort((a, b) => b.adventure - a.adventure)[0];
      best.job = "explorer";
      logMsg(`${best.name} 放下手中活计，专职成为探索者——去把世界的边界找出来。（${explorerN + 1}/${explorerWant}）`);
    }
  }
  const demand = { farmer: 0, lumberjack: 0, miner: 0, hunter: 0, fisher: 0, builder: 0, explorer: 1 };
  const tList = tasks.list;
  for (let i = 0; i < tList.length; i++) {
    const tk = tList[i];
    if (tk.done || (tk.blockedCount || 0) >= 3) continue;
    const tp = tk.type;
    if (tp === "FARM") demand.farmer++;
    else if (tp === "DIG") { if (tk.res === "stone") demand.miner++; else demand.lumberjack++; }
    else if (tp === "HUNT" || tp === "CAPTURE") demand.hunter++;
    else if (tp === "FISH") demand.fisher++;
    else if (_BUILDER_TASK_TYPES.has(tp)) demand.builder++;
  }
  const workers = {};
  for (const a of agents) if (!a.dead) workers[a.job] = (workers[a.job] || 0) + 1;
  world.jobIdle = world.jobIdle || {};

  // 供过于求的职业：零待办持续 60 秒，或从业人数超过需求 4 倍
  const oversupply = [];
  for (const j of Object.keys(JOBS)) {
    if (j === "explorer") continue;
    const d = demand[j], w = workers[j] || 0;
    if (d === 0) {
      world.jobIdle[j] = (world.jobIdle[j] || 0) + SIM.PLANNER_INTERVAL;
      if (world.jobIdle[j] > 60) oversupply.push(j);
    } else {
      if (w > d * 4) oversupply.push(j);
      world.jobIdle[j] = 0;
    }
  }
  // 转入目标：人均需求最大且仍有待办的职业
  const target = Object.keys(JOBS).filter(j => demand[j] > 0)
    .sort((a, b) => demand[b] / Math.max(1, workers[b] || 0) - demand[a] / Math.max(1, workers[a] || 0))[0];
  if (!target || !oversupply.length || target === oversupply[0]) return;
  // 每周期最多转 2 人（平滑流动防振荡）
  let moved = 0;
  for (const j of oversupply) {
    const ws = agents.filter(a => a.job === j && !a.dead);
    if (!ws.length) continue;
    ws[0].job = target;
    moved++;
    if (moved >= 2) break;
  }
  if (moved) logThrottled(`${JOBS[oversupply[0]].name}转职为${JOBS[target].name}——劳动力随需求流动。`, 40);
}

// ---- 初始化模拟 ----
function simInit(seed) {
  genWorld(seed);
  // 初始 12 个小人：在任意房屋附近找落点（某些 seed 下粮仓邻格可能被堵死）
  let n = 0, guard = 0;
  while (n < 12 && guard++ < 400) {
    const p = findBirthSpot();
    if (p) { spawnAgent(p.x, p.y); n++; }
  }
  assignHomes();
  // 主岛：兽群、伙伴狗、河流刻蚀
  populateIslandCreatures(world.store.x, world.store.y, 14);
  carveRiver(world.islands[0]);
  for (let i = 0; i < 2; i++) {
    const p = freeNeighbor(world.store.x, world.store.y);
    if (p) spawnCreature(p.x, p.y, "dog");
  }
}

// ---- 跨海大桥四连通选线与自愈引擎（v0.10.0：零 rand 确定性海岸锚点 + 正交栈道）----
function _coastalAnchorsOf(isl, other) {
  const ix = Math.round(isl.x), iy = Math.round(isl.y);
  const ox = Math.round(other.x), oy = Math.round(other.y);
  const cTile = tileAt(ix, iy);
  if ((cTile === T.WATER || cTile === T.DEEP) && !(world.rivers && world.rivers.has(ix + "," + iy))) {
    return [{ x: ix, y: iy }];
  }
  if ((ix === ox || iy === oy) && walkable(ix, iy) && cTile !== T.BRIDGE) {
    const st = tileAt(ix + Math.sign(ox - ix), iy + Math.sign(oy - iy));
    if (st === T.WATER || st === T.DEEP) return [{ x: ix, y: iy }];
  }
  const rLim = (isl.r || 8) + 2.5, rLim2 = rLim * rLim;
  const rad = Math.ceil(rLim);
  const ownCell = (x, y) => {
    const d1 = (x - ix) * (x - ix) + (y - iy) * (y - iy);
    return d1 <= rLim2 && d1 < (x - ox) * (x - ox) + (y - oy) * (y - oy);
  };
  let hub = null, hubD2 = Infinity;
  for (const s of world.settlements) {
    if (ownCell(s.x, s.y)) {
      const cand = (walkable(s.x, s.y) && tileAt(s.x, s.y) !== T.BRIDGE) ? { x: s.x, y: s.y }
        : neighborsOf(s.x, s.y).find(p => ownCell(p.x, p.y) && walkable(p.x, p.y) && tileAt(p.x, p.y) !== T.BRIDGE);
      if (cand) { hub = cand; break; }
    }
  }
  if (!hub) {
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 >= hubD2 || !ownCell(ix + dx, iy + dy)) continue;
      const x = ix + dx, y = iy + dy;
      if (walkable(x, y) && tileAt(x, y) !== T.BRIDGE) { hubD2 = d2; hub = { x, y }; }
    }
  }
  if (!hub) return [{ x: ix, y: iy }];
  const seen = new Set([hub.x + "," + hub.y]);
  const q = [hub], out = [];
  for (let qi = 0; qi < q.length; qi++) {
    const cur = q[qi];
    let sea = false;
    for (let k = 0; k < 4; k++) {
      const nx = cur.x + _PF_DX[k], ny = cur.y + _PF_DY[k], nt = tileAt(nx, ny);
      if (nt === T.WATER || nt === T.DEEP || nt === T.VOID) { sea = true; continue; }
      if (!ownCell(nx, ny)) continue;
      const nk = nx + "," + ny;
      if (!seen.has(nk) && walkable(nx, ny) && nt !== T.BRIDGE) { seen.add(nk); q.push({ x: nx, y: ny }); }
    }
    if (sea) out.push(cur);
  }
  out.sort((p, r) => ((p.x - ox) ** 2 + (p.y - oy) ** 2) - ((r.x - ox) ** 2 + (r.y - oy) ** 2));
  return out.length ? out.slice(0, 10) : [hub];
}

function _evalCrossSeaPolyline(pts) {
  if (!pts || pts.length < 2) return null;
  const t1 = tileAt(pts[1].x, pts[1].y);
  if ((t1 !== T.WATER && t1 !== T.DEEP) || tasks.list.some(tk => !tk.done && tk.x === pts[1].x && tk.y === pts[1].y)) return null;
  let sea = 0, dig = 0, land = 0, overlap = 0;
  for (let i = 1; i < pts.length; i++) {
    const x = pts[i].x, y = pts[i].y, tt = tileAt(x, y);
    if (tt === T.WATER || tt === T.DEEP || tt === T.VOID) sea++;
    else if (walkable(x, y)) { land++; if (tt === T.BRIDGE) overlap++; }
    else if (TILE_META[tt] && TILE_META[tt].diggable) { if (++dig > 4) return null; }
    else return null;
  }
  return (sea >= 2 && sea <= 54) ? { pts, sea, score: sea * 10 + dig * 25 + overlap * 40 + land * 4 } : null;
}

function _bfsCrossSeaDetour(pA, pB) {
  const x0 = Math.min(pA.x, pB.x) - 4, x1 = Math.max(pA.x, pB.x) + 4;
  const y0 = Math.min(pA.y, pB.y) - 4, y1 = Math.max(pA.y, pB.y) + 4;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (w * h > 4900) return null;
  const dist = new Int32Array(w * h).fill(1e9), prev = new Int32Array(w * h).fill(-1);
  const sIdx = (pA.y - y0) * w + (pA.x - x0), tIdx = (pB.y - y0) * w + (pB.x - x0);
  dist[sIdx] = 0;
  const q = [sIdx];
  while (q.length) {
    let bi = 0;
    for (let i = 1; i < q.length; i++) if (dist[q[i]] < dist[q[bi]]) bi = i;
    const u = q.splice(bi, 1)[0];
    if (u === tIdx) break;
    const ux = x0 + (u % w), uy = y0 + ((u / w) | 0);
    for (let k = 0; k < 4; k++) {
      const nx = ux + _PF_DX[k], ny = uy + _PF_DY[k];
      if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
      const tt = tileAt(nx, ny);
      let sc = 0;
      if (u === sIdx) {
        if ((tt !== T.WATER && tt !== T.DEEP) || tasks.list.some(tk => !tk.done && tk.x === nx && tk.y === ny)) continue;
        sc = 2;
      } else if (tt === T.WATER || tt === T.DEEP || tt === T.VOID) sc = 2;
      else if (walkable(nx, ny)) sc = tt === T.BRIDGE ? 5 : 2;
      else if (TILE_META[tt] && TILE_META[tt].diggable) sc = 6;
      else continue;
      const v = (ny - y0) * w + (nx - x0);
      if (dist[u] + sc < dist[v]) { dist[v] = dist[u] + sc; prev[v] = u; if (!q.includes(v)) q.push(v); }
    }
  }
  if (dist[tIdx] >= 1e9) return null;
  const pts = [];
  for (let cur = tIdx; cur !== -1; cur = prev[cur]) pts.push({ x: x0 + (cur % w), y: y0 + ((cur / w) | 0) });
  pts.reverse();
  return _evalCrossSeaPolyline(pts);
}

function _routeCrossSeaPts(pA, pB) {
  const cands = [
    buildOrthoCorridorPts(pA.x, pA.y, pB.x, pB.y, 120, false),
    buildOrthoCorridorPts(pA.x, pA.y, pB.x, pB.y, 120, true),
  ];
  if (pA.x !== pB.x && pA.y !== pB.y) {
    const zPts = [{ x: pA.x, y: pA.y }];
    let cx = pA.x, cy = pA.y;
    const to = (tx, ty) => {
      while (cx !== tx) { cx += Math.sign(tx - cx); zPts.push({ x: cx, y: cy }); }
      while (cy !== ty) { cy += Math.sign(ty - cy); zPts.push({ x: cx, y: cy }); }
    };
    if (Math.abs(pB.x - pA.x) >= Math.abs(pB.y - pA.y)) {
      const mx = Math.round((pA.x + pB.x) / 2);
      to(mx, pA.y); to(mx, pB.y); to(pB.x, pB.y);
    } else {
      const my = Math.round((pA.y + pB.y) / 2);
      to(pA.x, my); to(pB.x, my); to(pB.x, pB.y);
    }
    cands.push(zPts);
  }
  let best = null;
  for (let i = 0; i < cands.length; i++) {
    const ev = _evalCrossSeaPolyline(cands[i]);
    if (ev && (!best || ev.score < best.score)) best = ev;
  }
  return best || _bfsCrossSeaDetour(pA, pB);
}

function planCrossSeaBridge(a, b, kAB) {
  const anchorsA = _coastalAnchorsOf(a, b).filter(p => walkable(p.x, p.y));
  if (!anchorsA.length) return false;
  const anchorsB = _coastalAnchorsOf(b, a);
  const candPairs = [];
  for (let i = 0; i < anchorsA.length; i++) {
    for (let j = 0; j < anchorsB.length; j++) {
      const pA = anchorsA[i], pB = anchorsB[j];
      const md = Math.abs(pA.x - pB.x) + Math.abs(pA.y - pB.y);
      if (md >= 2 && md <= 58) candPairs.push({ pA, pB, md });
    }
  }
  candPairs.sort((p, q) => p.md - q.md);
  const lim = Math.min(8, candPairs.length);
  for (let i = 0; i < lim; i++) {
    const { pA, pB, md } = candPairs[i];
    if (walkable(pB.x, pB.y)) {
      const ex = findPath(pA.x, pA.y, pB.x, pB.y);
      if (ex && ex.path && ex.path.length <= md * 2 + 14) {
        world.interBridges.add(kAB);
        return "connected";
      }
    }
    const route = _routeCrossSeaPts(pA, pB);
    if (!route) continue;
    world.interBridges.add(kAB);
    if (!world.bridges) world.bridges = [];
    world.bridges.push({
      key: kAB,
      fromName: a.name, toName: b.name,
      fromX: pA.x, fromY: pA.y, toX: pB.x, toY: pB.y,
      pts: route.pts, total: route.sea, built: 0,
      done: false, startedAt: world.time, builtAt: 0,
    });
    advanceBridgeCorridor({ pts: route.pts, idx: 1, bridgeKey: kAB, remain: route.pts.length - 1 }, pA.x, pA.y, null);
    logMsg(`工匠们着手在「${a.name}」与「${b.name}」之间修筑跨海大桥（全长 ${route.sea} 跨）。`);
    return "planned";
  }
  return false;
}

function healCrossSeaBridges() {
  const list = world.bridges;
  if (!list || !list.length) return;
  for (let i = 0; i < list.length; i++) {
    const br = list[i];
    if (!br || !br.pts || br.pts.length < 2) continue;
    syncBridgeProgress(br.key, false);
    if (br.done) continue;
    let active = null;
    for (let j = 0; j < tasks.list.length; j++) {
      const tk = tasks.list[j];
      if (!tk.done && ((tk.corridor && tk.corridor.bridgeKey === br.key) || br.pts.some(p => p.x === tk.x && p.y === tk.y))) {
        active = tk;
        break;
      }
    }
    if (active) {
      if ((active.blockedCount || 0) >= 3 &&
          (walkable(active.x + 1, active.y) || walkable(active.x - 1, active.y) ||
           walkable(active.x, active.y + 1) || walkable(active.x, active.y - 1))) {
        active.blockedCount = 0;
        bumpTaskVer();
      }
    } else {
      advanceBridgeCorridor({ pts: br.pts, idx: 1, bridgeKey: br.key, remain: br.pts.length - 1 }, br.fromX, br.fromY, null);
    }
  }
}

// ============================================================
// 深浅海双向动态演化（v0.13.0：自然潮汐淤浅/洋流台风冲深 + 人为抛石筑浅 SHOAL / 疏浚深港 DREDGE）
// ============================================================
function _seaTileProtected(x, y, allowOuterDock) {
  const lk = x + "," + y;
  if (world.ponds.has(lk) || (world.rivers && world.rivers.has(lk))) return true;
  for (let i = 0; i < world.docks.length; i++) {
    const md = Math.abs(world.docks[i].x - x) + Math.abs(world.docks[i].y - y);
    if (md <= (allowOuterDock ? 1 : 3)) return true;
  }
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nt = tileAt(x + dx, y + dy);
      if (nt === T.PIER || nt === T.PARK_GATE) return true;
    }
  }
  for (let i = 0; i < tasks.list.length; i++) {
    const tk = tasks.list[i];
    if (!tk.done && tk.x === x && tk.y === y) return true;
  }
  for (let i = 0; i < creatures.length; i++) {
    const c = creatures[i];
    if (!c.dead && c.pasture && Math.hypot(c.x - x - 0.5, c.y - y - 0.5) < 1.6) return true;
  }
  return false;
}

function _relocateWildFish(x, y) {
  const fk = x + "," + y;
  if (!world.fishStock.has(fk)) return;
  world.fishStock.delete(fk);
  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i];
    if (!c.dead && c.type === "fish" && !c.pasture && Math.hypot(c.x - x - 0.5, c.y - y - 0.5) < 1.5) {
      const refuge = findSpot(x, y, 1, 6, T.WATER);
      if (refuge) { c.x = refuge.x + 0.5; c.y = refuge.y + 0.5; }
      else creatures.splice(i, 1);
    }
  }
}

// 自然作用（零 rand 确定性 hash2）：沿岸泥沙淤积（DEEP→WATER）与外海洋流/台风冲刷加深（WATER→DEEP）
function seaMorphTick() {
  const keys = [...world.chunks.keys()];
  if (!keys.length) return;
  const slot = Math.max(1, Math.floor(world.time / (SIM.SEA_MORPH_INTERVAL || 6)));
  let morphed = 0;
  const tryCell = (x, y, salt, stormBias) => {
    if (morphed >= 6) return;
    const t = tileAt(x, y);
    if (t !== T.WATER && t !== T.DEEP) return;
    if (_seaTileProtected(x, y, false)) return;
    let landN = 0, waterN = 0, deepN = 0, voidN = 0;
    const nbs = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (let k = 0; k < 4; k++) {
      const nt = tileAt(nbs[k][0], nbs[k][1]);
      if (nt === T.VOID) voidN++;
      else if (nt === T.WATER) waterN++;
      else if (nt === T.DEEP) deepN++;
      else if (nt !== T.BRIDGE) landN++;
    }
    if (voidN > 0) return;
    const roll = hash2(x * 73 + slot * 17 + salt, y * 139 + (world.seed || 1));
    if (t === T.DEEP) {
      if ((landN >= 1 || waterN >= 3) && !stormBias && roll < (SIM.SEA_SILT_CHANCE || 0.16)) {
        setTile(x, y, T.WATER);
        world.seaSiltCount = (world.seaSiltCount || 0) + 1;
        if (hash2(x + 31, y + 67 + slot) < 0.2) world.fishStock.set(x + "," + y, 3);
        if (typeof recordSeaFlash === "function") recordSeaFlash(x, y, "shoal");
        logThrottled("潮汐挟带沿岸泥沙沉积，一处深海渊薮渐化为碧波浅滩。", 45);
        morphed++;
      }
    } else if (t === T.WATER) {
      const inStorm = stormBias || (world.storm && Math.hypot(world.storm.x - x, world.storm.y - y) < world.storm.r);
      if (inStorm && deepN >= 1 && landN <= 1 && roll < (SIM.SEA_STORM_SCOUR_CHANCE || 0.36)) {
        _relocateWildFish(x, y);
        setTile(x, y, T.DEEP);
        world.seaScourCount = (world.seaScourCount || 0) + 1;
        if (typeof recordSeaFlash === "function") recordSeaFlash(x, y, "dredge");
        logThrottled("台风巨浪掏蚀海床，一片外缘浅滩被冲刷为深海。", 45);
        morphed++;
      } else if (!inStorm && landN === 0 && (deepN >= 3 || (deepN >= 2 && waterN <= 1)) &&
                 roll < (deepN === 4 ? Math.max(0.32, SIM.SEA_SCOUR_CHANCE || 0.14) : (SIM.SEA_SCOUR_CHANCE || 0.14))) {
        _relocateWildFish(x, y);
        setTile(x, y, T.DEEP);
        world.seaScourCount = (world.seaScourCount || 0) + 1;
        if (typeof recordSeaFlash === "function") recordSeaFlash(x, y, "dredge");
        logThrottled("外海强洋流冲刷海床，一处孤悬浅滩下切为深海航槽。", 45);
        morphed++;
      }
    }
  };
  if (world.storm) {
    const sx = Math.round(world.storm.x), sy = Math.round(world.storm.y), sr = Math.max(4, Math.round(world.storm.r || 10));
    for (let k = 0; k < 12 && morphed < 3; k++) {
      const ox = Math.round((hash2(slot + k * 13, 503) * 2 - 1) * sr);
      const oy = Math.round((hash2(slot + k * 19, 607) * 2 - 1) * sr);
      if (ox * ox + oy * oy <= sr * sr) tryCell(sx + ox, sy + oy, k + 90, true);
    }
  }
  const maxM = 6;
  const nKeys = keys.length;
  const sampleChunks = Math.min(nKeys, 16);
  for (let ci = 0; ci < sampleChunks && morphed < maxM; ci++) {
    const ck = keys[(slot * 5 + ci) % nKeys];
    const ch = world.chunks.get(ck);
    if (!ch || !ch.gen) continue;
    const p = ck.indexOf(",");
    const bx = (+ck.slice(0, p)) * CHUNK, by = (+ck.slice(p + 1)) * CHUNK;
    let chunkMorphed = 0;
    for (let r = 0; r < 2 && morphed < maxM && chunkMorphed < 2; r++) {
      const ly = (slot * 2 + ((slot / nKeys) | 0) * 3 + r) & (CHUNK - 1);
      for (let c0 = 0; c0 < CHUNK && morphed < maxM && chunkMorphed < 2; c0++) {
        const lx = (c0 * 7 + slot) & (CHUNK - 1);
        const beforeM = morphed;
        tryCell(bx + lx, by + ly, ci * 64 + r * 32 + c0, false);
        if (morphed > beforeM) chunkMorphed++;
      }
    }
  }
}

// 人为海洋工程立项（零 rand 确定性扫描）：工匠疏浚码头深水航道/淘取海沙（WATER→DEEP）与抛石填渊筑浅（DEEP→WATER）
function planSeaEngineering() {
  if (world.era < 1 || world.time - _seaEngCd < 20) return;
  _seaEngCd = world.time;
  let nShoal = 0, nDredge = 0;
  for (let i = 0; i < tasks.list.length; i++) {
    const tk = tasks.list[i];
    if (tk.done || (tk.blockedCount || 0) >= 3) continue;
    if (tk.type === "SHOAL") nShoal++;
    else if (tk.type === "DREDGE") nDredge++;
  }
  const hasWalkNeighbor = (x, y) =>
    walkable(x + 1, y) || walkable(x - 1, y) || walkable(x, y + 1) || walkable(x, y - 1);

  // 1. 疏浚外港深水航道或缺沙时疏浚近岸浅海（WATER → DEEP，产沙 +3 并赋予港口出港加速）
  if (nDredge < 2) {
    for (let i = 0; i < world.docks.length && nDredge < 2; i++) {
      const dk = world.docks[i];
      if (typeof dockHasDeepChannel === "function" && dockHasDeepChannel(dk)) continue;
      let picked = null;
      for (let dy = -2; dy <= 2 && !picked; dy++) {
        for (let dx = -2; dx <= 2 && !picked; dx++) {
          if (Math.abs(dx) + Math.abs(dy) !== 2) continue;
          const wx = dk.x + dx, wy = dk.y + dy;
          if (tileAt(wx, wy) === T.WATER && !_seaTileProtected(wx, wy, true) && hasWalkNeighbor(wx, wy)) {
            picked = { x: wx, y: wy };
          }
        }
      }
      if (picked) {
        tasksAdd({ type: "DREDGE", x: picked.x, y: picked.y });
        nDredge++;
      }
    }
    if (nDredge < 1 && jointStock("sand") < 12) {
      for (let si = 0; si < world.settlements.length && nDredge < 1; si++) {
        const st = world.settlements[si];
        for (let r = 3; r <= SIM.SETTLEMENT_RADIUS + 3 && nDredge < 1; r++) {
          for (let k = 0; k < 12; k++) {
            const ang = (k / 12) * Math.PI * 2;
            const wx = Math.round(st.x + Math.cos(ang) * r), wy = Math.round(st.y + Math.sin(ang) * r);
            if (tileAt(wx, wy) !== T.WATER || _seaTileProtected(wx, wy, false) || !hasWalkNeighbor(wx, wy)) continue;
            if (tileAt(wx + 1, wy) === T.DEEP || tileAt(wx - 1, wy) === T.DEEP ||
                tileAt(wx, wy + 1) === T.DEEP || tileAt(wx, wy - 1) === T.DEEP ||
                tileAt(wx + 1, wy) === T.WATER || tileAt(wx - 1, wy) === T.WATER) {
              tasksAdd({ type: "DREDGE", x: wx, y: wy });
              nDredge++;
              break;
            }
          }
        }
      }
    }
  }

  // 2. 石材充裕时在近岸或跨海桥侧抛石筑浅（DEEP → WATER，拓展浅水渔场与造陆基底）
  if (nShoal < 2 && jointStock("stone") >= 8) {
    for (let si = 0; si < world.settlements.length && nShoal < 2; si++) {
      const st = world.settlements[si];
      let picked = null;
      for (let r = 2; r <= SIM.SETTLEMENT_RADIUS + 4 && !picked; r++) {
        for (let k = 0; k < 16; k++) {
          const ang = (k / 16) * Math.PI * 2;
          const dx = Math.round(st.x + Math.cos(ang) * r), dy = Math.round(st.y + Math.sin(ang) * r);
          if (tileAt(dx, dy) === T.DEEP && !_seaTileProtected(dx, dy, false) && hasWalkNeighbor(dx, dy)) {
            picked = { x: dx, y: dy };
            break;
          }
        }
      }
      if (picked) {
        tasksAdd({ type: "SHOAL", x: picked.x, y: picked.y });
        nShoal++;
      }
    }
  }
}


"use strict";
// ============ 存档与读档（v0.7.0）============
// 逻辑层纯函数：零 DOM、node 可测（test/save.js）。PNG 注入/提取、deflate 编解码、
// saveExport（全量状态序列化）与 saveImport（世界重建）都在这里。
//
// 载体格式（用户拍板口径）：PNG + tEXt 元数据块——
//   keyword = "XJSJ_SAVE"，值 = "Z" + base64(deflate-raw(JSON))
//   （环境缺 CompressionStream/DecompressionStream 时退化为 "P" + base64(JSON)，自描述前缀无损互认）
// 地图本体 = 已点亮全图 2px/tile 着色（main.js renderMapImage 生成），状态信息附加在图片上。
// 兼容铁律：历史只加不减——saveVersion 起步 1；hydrate 兜底按构造默认补缺失字段，只保证向后兼容
// （读未来版本存档明确拒绝）。rand 序列逐位续演：rngSnapshot/rngRestore（noise.js）。

const SAVE_VERSION = 1;
const SAVE_KEYWORD = "XJSJ_SAVE";

// ---- base64（手写表驱动，不依赖 Buffer/btoa，node 与浏览器同源可用）----
const _B64T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function u8ToB64(u8) {
  let out = "";
  const n = u8.length;
  for (let i = 0; i < n; i += 3) {
    const a = u8[i], b = i + 1 < n ? u8[i + 1] : 0, c = i + 2 < n ? u8[i + 2] : 0;
    out += _B64T[a >> 2] + _B64T[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < n ? _B64T[((b & 15) << 2) | (c >> 6)] : "=";
    out += i + 2 < n ? _B64T[c & 63] : "=";
  }
  return out;
}
function b64ToU8(s) {
  const out = [];
  let buf = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const v = _B64T.indexOf(s[i]);
    if (v < 0) continue;   // 填充符/意外字符跳过（宽容解码：6bit 累积不满一字节自然丢弃）
    buf = (buf << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 255); }
  }
  return new Uint8Array(out);
}

// ---- tile RLE 游程（Uint8Array 1024 → "v:n,v:n" 串；定长格值重复率高，串体极小）----
function rleEncode(u8) {
  let out = "", i = 0;
  while (i < u8.length) {
    const v = u8[i]; let n = 1;
    while (i + n < u8.length && u8[i + n] === v) n++;
    out += (out ? "," : "") + v + ":" + n;
    i += n;
  }
  return out;
}
function rleDecode(s) {
  const out = new Uint8Array(CHUNK * CHUNK);
  let o = 0;
  for (const seg of s.split(",")) {
    const p = seg.indexOf(":");
    out.fill(+seg.slice(0, p), o, o + +seg.slice(p + 1));
    o += +seg.slice(p + 1);
  }
  return out;
}

// ---- Float32Array ↔ base64（原始字节；小端序——全平台 JS 引擎一致）----
function f32ToB64(f32) {
  if (!f32) return null;
  return u8ToB64(new Uint8Array(f32.buffer, f32.byteOffset, f32.byteLength));
}
function b64ToF32(s) {
  if (!s) return null;
  const u8 = b64ToU8(s);
  return new Float32Array(u8.buffer, 0, Math.floor(u8.length / 4));
}

// ---- CRC32（表驱动，PNG chunk 校验用）----
const _CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(u8, start, end) {
  let c = 0xFFFFFFFF;
  for (let i = start; i < end; i++) c = _CRC_TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

// ---- PNG chunk 流操作（纯字节，无图片解码）----
const _PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
function pngChunkType(u8, off) {
  return String.fromCharCode(u8[off + 4], u8[off + 5], u8[off + 6], u8[off + 7]);
}
// 在 IEND 前插入一个 tEXt chunk（len+type+keyword\0+text+CRC32），返回新字节流；非法 PNG 返回 null
function pngInjectTExt(png, keyword, text) {
  if (!png || png.length < 16) return null;
  for (let i = 0; i < 8; i++) if (png[i] !== _PNG_SIG[i]) return null;
  let off = 8, iendStart = -1;
  while (off + 8 <= png.length) {
    const len = ((png[off] << 24) | (png[off + 1] << 16) | (png[off + 2] << 8) | png[off + 3]) >>> 0;
    if (pngChunkType(png, off) === "IEND") { iendStart = off; break; }
    off += 12 + len;
  }
  if (iendStart < 0) return null;
  const data = [];
  for (let i = 0; i < keyword.length; i++) data.push(keyword.charCodeAt(i) & 255);
  data.push(0);
  for (let i = 0; i < text.length; i++) data.push(text.charCodeAt(i) & 255);
  const dataLen = data.length;
  const out = new Uint8Array(png.length + 12 + dataLen);
  out.set(png.subarray(0, iendStart), 0);
  let o = iendStart;
  out[o++] = (dataLen >>> 24) & 255; out[o++] = (dataLen >>> 16) & 255;
  out[o++] = (dataLen >>> 8) & 255; out[o++] = dataLen & 255;
  out[o++] = 116; out[o++] = 69; out[o++] = 88; out[o++] = 116;   // "tEXt"
  for (let i = 0; i < dataLen; i++) out[o++] = data[i];
  const crc = crc32(out, iendStart + 4, o);   // CRC 覆盖 type + data
  out[o++] = (crc >>> 24) & 255; out[o++] = (crc >>> 16) & 255;
  out[o++] = (crc >>> 8) & 255; out[o++] = crc & 255;
  out.set(png.subarray(iendStart), o);
  return out;
}
// 提取指定 keyword 的 tEXt 文本；无则 null
function pngExtractTExt(png, keyword) {
  if (!png || png.length < 16) return null;
  for (let i = 0; i < 8; i++) if (png[i] !== _PNG_SIG[i]) return null;
  let off = 8;
  while (off + 8 <= png.length) {
    const len = ((png[off] << 24) | (png[off + 1] << 16) | (png[off + 2] << 8) | png[off + 3]) >>> 0;
    const type = pngChunkType(png, off);
    const d0 = off + 8, d1 = d0 + len;
    if (d1 + 4 > png.length) return null;
    if (type === "tEXt") {
      let z = -1;
      for (let i = d0; i < d1; i++) if (png[i] === 0) { z = i; break; }
      if (z > d0) {
        let kw = "";
        for (let i = d0; i < z; i++) kw += String.fromCharCode(png[i]);
        if (kw === keyword) {
          const parts = [];
          for (let i = z + 1; i < d1; i += 4096) parts.push(String.fromCharCode.apply(null, png.subarray(i, Math.min(i + 4096, d1))));
          return parts.join("");
        }
      }
    }
    if (type === "IEND") return null;
    off = d1 + 4;
  }
  return null;
}

// ---- deflate 编解码（CompressionStream 'deflate-raw'；缺失退化未压缩，前缀自描述）----
async function deflateB64(str) {
  const bytes = new TextEncoder().encode(str);
  if (typeof CompressionStream !== "function") return "P" + u8ToB64(bytes);
  const cs = new CompressionStream("deflate-raw");
  const ab = await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer();
  return "Z" + u8ToB64(new Uint8Array(ab));
}
async function inflateB64(s) {
  const flag = s[0], payload = s.slice(1);
  if (flag === "P") return new TextDecoder().decode(b64ToU8(payload));
  if (typeof DecompressionStream !== "function") return null;   // 有压缩数据但环境不支持：无法还原
  const ds = new DecompressionStream("deflate-raw");
  const ab = await new Response(new Blob([b64ToU8(payload)]).stream().pipeThrough(ds)).arrayBuffer();
  return new TextDecoder().decode(ab);
}

// ---- 存档 PNG 组装/解析 ----
async function buildSavePng(mapPngU8, data) {
  const text = await deflateB64(JSON.stringify(data));
  const out = pngInjectTExt(mapPngU8, SAVE_KEYWORD, text);
  if (!out) throw new Error("非法的 PNG 字节流");
  return out;
}
async function readSavePng(pngU8) {
  const text = pngExtractTExt(pngU8, SAVE_KEYWORD);
  if (!text) return null;
  try {
    const json = await inflateB64(text);
    const data = JSON.parse(json);
    return (data && typeof data === "object" && data.saveVersion !== undefined) ? data : null;
  } catch (e) { return null; }
}

// ---- 导出：全量状态 → 可 JSON 序列化对象 ----
// 引用图约定（导出侧）：creature 引用 → 导出序号（creatures 数组下标，导出与重建顺序一致）
//   task.creature→cr / agent.mount→mcid / agent.rescuing→rcid
//   creature.owner→owid / riddenBy→rbid / carriedBy→cbid / rescuer→rsid（agent id）
//   ship.sailor→said（agent id）/ rescue 船 target→tship（ships 下标）
function dumpPlain(o) {
  const out = {};
  if (!o) return out;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (typeof v !== "function") out[k] = v;   // onArrive 等闭包不可序列化，跳过
  }
  return out;
}

function saveExport() {
  const w = world;
  const cidx = new Map();
  creatures.forEach((c, i) => cidx.set(c, i));
  const raw = {
    saveVersion: SAVE_VERSION,
    build: BUILD_ID,
    seed: w.seed,
    rng: rngSnapshot(),
    time: w.time, timeOfDay: w.timeOfDay, era: w.era,
    expansions: w.expansions || 0, birthSeq: w.birthSeq || 0, maxGen: w.maxGen || 1,
    zonesVersion: w.zonesVersion || 0,
    active: { x0: w.active.x0, y0: w.active.y0, x1: w.active.x1, y1: w.active.y1 },
    store: { x: w.store.x, y: w.store.y },
    meteor: w.meteor, meteorNext: w.meteorNext || 0, storm: w.storm,
    rain: w.rain || null, rainNext: w.rainNext || 0,
    rainbow: w.rainbow || null, aurora: w.aurora || null, auroraNext: w.auroraNext || 0,
    mirage: w.mirage || null, mirageNext: w.mirageNext || 0,
    festival: w.festival ? dumpPlain(w.festival) : null, festivalTag: w.festivalTag || "",
    lastBridgeHead: w.lastBridgeHead, lastBridgeDir: w.lastBridgeDir,
    rivers: w.rivers ? [...w.rivers] : null,
    foundGrid: [...w.foundGrid], litCells: [...w.litCells],
    ponds: [...w.ponds], mushrooms: [...w.mushrooms], interBridges: [...w.interBridges],
    berryStock: [...w.berryStock], fishStock: [...w.fishStock],
    islands: w.islands.map(dumpPlain),
    settlements: w.settlements.map(s => { const d = dumpPlain(s); ensureStock(d); return d; }),   // 库存 9 字段规范化（缺省补 0，读档往返稳定）
    houses: w.houses.map(dumpPlain),
    farms: w.farms.map(dumpPlain),
    parks: w.parks.map(dumpPlain),
    pastures: w.pastures.map(dumpPlain),
    docks: w.docks.map(dumpPlain),
    caves: w.caves.map(dumpPlain),
    quarries: w.quarries.map(dumpPlain),
    sandpits: w.sandpits.map(dumpPlain),
    bonfires: (w.bonfires || []).map(dumpPlain),
    lighthouses: (w.lighthouses || []).map(dumpPlain),
    windmills: (w.windmills || []).map(dumpPlain),
    observatories: (w.observatories || []).map(dumpPlain),
    academies: (w.academies || []).map(dumpPlain),
    monuments: (w.monuments || []).map(dumpPlain),
    hotsprings: (w.hotsprings || []).map(dumpPlain),
    ruins: (w.ruins || []).map(dumpPlain),
    museums: (w.museums || []).map(dumpPlain),
    relics: (w.relics || []).map(dumpPlain),
    surveyCount: w.surveyCount || 0,
    markets: (w.markets || []).map(dumpPlain),
    epics: (w.epics || []).slice(-64).map(dumpPlain),
    bridges: (w.bridges || []).map(b => Object.assign(dumpPlain(b), { pts: (b.pts || []).map(p => ({ x: p.x, y: p.y })) })),
    tradeCount: w.tradeCount || 0,
    festivalCount: w.festivalCount || 0,
    seaSiltCount: w.seaSiltCount || 0,
    seaScourCount: w.seaScourCount || 0,
    humanShoalCount: w.humanShoalCount || 0,
    humanDredgeCount: w.humanDredgeCount || 0,
    history: (w.history || []).slice(-180).map(dumpPlain),
    ships: w.ships.map(s => {
      const d = dumpPlain(s);
      delete d.sailor; delete d.target;
      if (s.sailor) d.said = s.sailor.id;
      if (s.state === "rescue" && s.target) d.tship = w.ships.indexOf(s.target);
      return d;
    }),
    tasks: tasks.list.map(t => {
      const d = dumpPlain(t);
      delete d.workers; delete d.creature;
      if (t.creature) d.cr = cidx.get(t.creature);
      d.workers = [...t.workers].map(a => a.id);
      return d;
    }),
    agents: agents.map(a => {
      const d = dumpPlain(a);
      delete d.task; delete d.mount; delete d.rescuing; delete d.friend;
      if (a.task) d.tid = a.task.id;
      if (a.mount) d.mcid = cidx.get(a.mount);
      if (a.rescuing) d.rcid = cidx.get(a.rescuing);
      if (a.friend) d.frid = a.friend.id;
      else if (a.friendId) d.frid = a.friendId;
      return d;
    }),
    creatures: creatures.map(c => {
      const d = dumpPlain(c);
      delete d.owner; delete d.riddenBy; delete d.carriedBy; delete d.rescuer;
      if (c.owner) d.owid = c.owner.id;
      if (c.riddenBy) d.rbid = c.riddenBy.id;
      if (c.carriedBy) d.cbid = c.carriedBy.id;
      if (c.rescuer) d.rsid = c.rescuer.id;
      return d;
    }),
    logs: w.logs.slice(0, 100).map(l => ({ t: l.t, text: l.text })),
    logSeq: w.logSeq || 0,
    names: agentNamePoolDump(),
    camera: null,   // 相机由表现层（main.js）填充，逻辑层不感知
  };
  raw.chunks = [];
  for (const [k, c] of w.chunks) {
    if (!c.gen) continue;   // 未生成 chunk = 全零默认态，读档侧惰性重建，不入档（最少信息）
    const p = k.split(",");
    const ch = { cx: +p[0], cy: +p[1], gen: true, tiles: rleEncode(c.tiles), hp: f32ToB64(c.hp) };
    if (c.elev) ch.elev = f32ToB64(c.elev);
    raw.chunks.push(ch);
  }
  // 深拷贝出即时快照：导出返回与 PNG 组装（相机 toBlob 异步窗口）之间模拟仍在跑，
  // 共享引用会被并发改动——JSON 往返既冻结现场又顺带验证了全量状态的可序列化性
  return JSON.parse(JSON.stringify(raw));
}

// ---- 兼容兜底（hydrate）：缺失字段按构造默认补——历史只加不减 ----
// 默认表只含构造器必赋字段：完整 v1 档读入时逐项存在（零覆盖），旧档/缺字段档按默认补齐
const _AGENT_DEFAULTS = {
  dead: false, native: false, hunger: 100, energy: 100, thirst: 100, mood: 90,
  depressed: false, cheerT: 0, drunkT: 0, coffeeT: 0, mountCd: 0,
  face: "down", faceHoldT: 1, task: null, path: null, pi: 0, state: "idle",
  thinkCd: 0, phase: 0,   starving: false, speed: 1.7, adventure: 0.5, diligence: 0.5,
  age: 30, job: "farmer", hobby: "none", surname: "", father: null, mother: null,
  fatherId: null, motherId: null, gen: 1, mount: null,
  friend: null, friendId: null, bonfireNear: false, friendNear: false,
  skill: 0, academyNear: false, monumentNear: false, hotspringNear: false, museumNear: false, marketNear: false, mythicNear: null,
  mentor: null, mentorId: null, relicsFound: 0,
};
const _CREATURE_DEFAULTS = {
  dead: false, pasture: null, face: "down", faceHoldT: 1, moveCd: 0, phase: 0,
  breedCd: 120, outputCd: 0, tameness: 0, riddenBy: null, migration: null, migNext: 0,
};
function hydrateAgent(a) {
  for (const k in _AGENT_DEFAULTS) if (a[k] === undefined) a[k] = _AGENT_DEFAULTS[k];
  if (!Array.isArray(a.pack) || a.pack.length !== 10) a.pack = new Array(10).fill(null);
  else for (let i = 0; i < 10; i++) if (a.pack[i] === undefined) a.pack[i] = null;
  if (!a.joyProfile) {   // 旧档缺画像：按构造口径 hash2 确定性重建（零 rand 消耗）
    a.joyProfile = {};
    for (const k of SIM.JOY_KEYS) {
      let tier = SIM.JOY_TIERS[(hash2(a.id, SIM.JOY_SALTS[k]) * 5) | 0];
      if (k === _HOBBY_JOY[a.hobby]) tier = Math.max(tier, SIM.JOY_HOBBY_MIN);
      a.joyProfile[k] = tier;
    }
  }
  return a;
}
function hydrateCreature(c) {
  for (const k in _CREATURE_DEFAULTS) if (c[k] === undefined) c[k] = _CREATURE_DEFAULTS[k];
  return c;
}

// ---- 导入：存档对象 → 世界重建 ----
// 流程：genWorld(data.seed) 建骨架（种子/噪声，产出全部被覆写）→ 标量覆写 → chunks Map 重建
// → 集合/映射重建 → 实体重建（agents/creatures 走原型实例，ships/tasks plain assign）
// → 引用图二次回填 → id 序列/名字池/随机流恢复 → 缓存失效清扫。
// 返回 true/false（false = 版本不兼容或数据非法）。
function saveImport(data) {
  if (!data || typeof data !== "object") return false;
  const v = data.saveVersion | 0;
  if (v > SAVE_VERSION) return false;   // 未来版本存档：明确拒绝（兼容方向只有向后）

  genWorld(data.seed);   // 骨架：噪声/chunks Map/初始岛屿——下方全部覆写

  const w = world;
  w.time = data.time || 0;
  w.timeOfDay = data.timeOfDay !== undefined ? data.timeOfDay : w.timeOfDay;
  w.era = data.era || 0;
  w.expansions = data.expansions || 0;
  w.birthSeq = data.birthSeq || 0;
  w.maxGen = data.maxGen || 1;
  w.zonesVersion = data.zonesVersion || 0;
  w.active = data.active ? { x0: data.active.x0 | 0, y0: data.active.y0 | 0, x1: data.active.x1 | 0, y1: data.active.y1 | 0 } : { x0: -26, y0: -26, x1: 26, y1: 26 };
  w.store = data.store ? { x: data.store.x, y: data.store.y } : w.store;
  w.meteor = data.meteor || null;
  w.meteorNext = data.meteorNext || 0;
  w.storm = data.storm || null;
  w.rain = data.rain || null;
  w.rainNext = data.rainNext || 0;
  w.rainbow = data.rainbow || null;
  w.aurora = data.aurora || null;
  w.auroraNext = data.auroraNext || 0;
  w.mirage = data.mirage || null;
  w.mirageNext = data.mirageNext || 0;
  w.festival = data.festival ? Object.assign({}, data.festival) : null;
  w.festivalTag = data.festivalTag || "";
  w.lastBridgeHead = data.lastBridgeHead || null;
  w.lastBridgeDir = data.lastBridgeDir || null;
  w.rivers = new Set(data.rivers || []);
  w.foundGrid = new Set(data.foundGrid || []);
  w.litCells = new Set(data.litCells || []);
  w.ponds = new Set(data.ponds || []);
  w.mushrooms = new Set(data.mushrooms || []);
  w.interBridges = new Set(data.interBridges || []);
  w.berryStock = new Map(data.berryStock || []);
  w.fishStock = new Map(data.fishStock || []);

  // chunks 重建：thumbDirty 全部置真（远景缩略图缓存整体失效重建）
  w.chunks = new Map();
  for (const cd of (data.chunks || [])) {
    const c = {
      tiles: rleDecode(cd.tiles),
      hp: b64ToF32(cd.hp) || new Float32Array(CHUNK * CHUNK),
      gen: true,
      thumbDirty: true,
    };
    if (cd.elev) c.elev = b64ToF32(cd.elev);
    w.chunks.set(cd.cx + "," + cd.cy, c);
  }

  // 实体表：plain 对象直接重建（引用字段延后回填）
  w.islands = (data.islands || []).map(o => Object.assign({}, o));
  w.settlements = (data.settlements || []).map(o => {
    const s = Object.assign({}, o);
    ensureStock(s);   // 9 字段缺省补 0（旧档兼容口径与运行时一致）
    if (s.level === undefined) s.level = 0;
    if (!s.name) s.name = "无名聚落";
    return s;
  });
  w.houses = (data.houses || []).map(o => Object.assign({}, o));
  w.farms = (data.farms || []).map(o => Object.assign({}, o));
  w.parks = (data.parks || []).map(o => Object.assign({}, o));
  w.pastures = (data.pastures || []).map(o => Object.assign({}, o));
  w.docks = (data.docks || []).map(o => Object.assign({}, o));
  w.caves = (data.caves || []).map(o => Object.assign({}, o));
  w.quarries = (data.quarries || []).map(o => Object.assign({}, o));
  w.sandpits = (data.sandpits || []).map(o => Object.assign({}, o));
  w.bonfires = (data.bonfires || []).map(o => Object.assign({}, o));
  w.lighthouses = (data.lighthouses || []).map(o => Object.assign({}, o));
  w.windmills = (data.windmills || []).map(o => Object.assign({}, o));
  w.observatories = (data.observatories || []).map(o => Object.assign({}, o));
  w.academies = (data.academies || []).map(o => Object.assign({}, o));
  w.monuments = (data.monuments || []).map(o => Object.assign({}, o));
  w.hotsprings = (data.hotsprings || []).map(o => Object.assign({}, o));
  w.ruins = (data.ruins || []).map(o => Object.assign({}, o));
  w.museums = (data.museums || []).map(o => Object.assign({}, o));
  w.relics = (data.relics || []).map(o => Object.assign({}, o));
  w.surveyCount = data.surveyCount || 0;
  w.markets = (data.markets || []).map(o => Object.assign({}, o));
  w.epics = (data.epics || []).map(o => Object.assign({}, o));
  w.bridges = (data.bridges || []).map(b => Object.assign({}, b, { pts: (b.pts || []).map(p => ({ x: p.x, y: p.y })) }));
  // 旧档兼容兜底：若存档无奇观/文化建筑列表但地图已有对应地标 tile，则从已生成 chunk 扫描补齐
  if (!data.bonfires && !data.lighthouses && !data.windmills && !data.observatories && !data.academies && !data.monuments && !data.hotsprings) {
    for (const [k, c] of w.chunks) {
      if (!c.gen) continue;
      const p = k.split(",");
      const bx = (+p[0]) * CHUNK, by = (+p[1]) * CHUNK;
      for (let i = 0; i < CHUNK * CHUNK; i++) {
        const tt = c.tiles[i];
        const tx = bx + (i & 31), ty = by + (i >> 5);
        if (tt === T.BONFIRE) w.bonfires.push({ x: tx, y: ty });
        else if (tt === T.LIGHTHOUSE) w.lighthouses.push({ x: tx, y: ty });
        else if (tt === T.WINDMILL) w.windmills.push({ x: tx, y: ty });
        else if (tt === T.OBSERVATORY) w.observatories.push({ x: tx, y: ty });
        else if (tt === T.ACADEMY) w.academies.push({ x: tx, y: ty });
        else if (tt === T.MONUMENT) w.monuments.push({ x: tx, y: ty, city: "古城", title: "古城纪功碑", builtAt: 0 });
        else if (tt === T.HOTSPRING) w.hotsprings.push({ x: tx, y: ty });
      }
    }
  }
  w.tradeCount = data.tradeCount || 0;
  w.festivalCount = data.festivalCount || 0;
  w.seaSiltCount = data.seaSiltCount || 0;
  w.seaScourCount = data.seaScourCount || 0;
  w.humanShoalCount = data.humanShoalCount || 0;
  w.humanDredgeCount = data.humanDredgeCount || 0;
  w.seaFlashes = [];
  w.history = (data.history || []).map(o => Object.assign({}, o));
  w.ships = (data.ships || []).map(o => Object.assign({}, o));

  tasks.list.length = 0;
  for (const td of (data.tasks || [])) {
    const t = Object.assign({}, td);
    t.workers = new Set();
    delete t.cr;
    tasks.list.push(t);
  }

  // creatures：原型实例 + 自有属性覆盖（方法在原型上）
  creatures.length = 0;
  const cDump = data.creatures || [];
  for (const cd of cDump) {
    const c = Object.create(Creature.prototype);
    Object.assign(c, cd);
    hydrateCreature(c);
    delete c.owid; delete c.rbid; delete c.cbid; delete c.rsid;
    creatures.push(c);
  }
  // agents：原型实例 + 自有属性覆盖
  agents.length = 0;
  const aDump = data.agents || [];
  for (const ad of aDump) {
    const a = Object.create(Agent.prototype);
    Object.assign(a, ad);
    hydrateAgent(a);
    delete a.tid; delete a.mcid; delete a.rcid; delete a.frid;
    agents.push(a);
  }

  // 引用图二次回填（先建 id→实体 Map 再挂引用）
  const aMap = new Map(), cMap = new Map(), tMap = new Map();
  for (const a of agents) aMap.set(a.id, a);
  for (let i = 0; i < creatures.length; i++) cMap.set(i, creatures[i]);   // 导出序号 = 数组下标
  for (const t of tasks.list) tMap.set(t.id, t);
  for (let i = 0; i < aDump.length; i++) {
    const d = aDump[i], a = agents[i];
    if ("tid" in d) a.task = tMap.get(d.tid) || null;
    if ("mcid" in d) a.mount = cMap.get(d.mcid) || null;
    if ("rcid" in d) a.rescuing = cMap.get(d.rcid) || null;
    if ("frid" in d) {
      a.friend = aMap.get(d.frid) || null;
      a.friendId = a.friend ? a.friend.id : null;
    }
  }
  for (let i = 0; i < cDump.length; i++) {
    const d = cDump[i], c = creatures[i];
    if ("owid" in d) c.owner = aMap.get(d.owid) || null;
    if ("rbid" in d) c.riddenBy = aMap.get(d.rbid) || null;
    if ("cbid" in d) c.carriedBy = aMap.get(d.cbid) || null;
    if ("rsid" in d) c.rescuer = aMap.get(d.rsid) || null;
  }
  for (let i = 0; i < (data.tasks || []).length; i++) {
    const d = data.tasks[i], t = tasks.list[i];
    if ("cr" in d) t.creature = cMap.get(d.cr) || undefined;
    for (const aid of (d.workers || [])) { const wa = aMap.get(aid); if (wa) t.workers.add(wa); }
  }
  for (let i = 0; i < (data.ships || []).length; i++) {
    const d = data.ships[i], s = w.ships[i];
    s.sailor = ("said" in d) ? (aMap.get(d.said) || null) : null;
    if ("tship" in d) s.target = w.ships[d.tship] || null;
    delete s.said; delete s.tship;
  }

  // 纪事与单调计数（logSeq 截断安全：与 logs 内容一并恢复）
  w.logs = (data.logs || []).map(l => ({ t: l.t, text: l.text }));
  w.logSeq = data.logSeq || w.logs.length;

  // 名字唯一池 / id 序列 / 随机流（写回必须晚于 genWorld——它会消耗 rand 与名字池）
  agentNamePoolRestore(data.names);
  let maxA = 0; for (const a of agents) if (a.id > maxA) maxA = a.id;
  agentIdSeqSet(maxA + 1);
  let maxT = 0; for (const t of tasks.list) if (t.id > maxT) maxT = t.id;
  taskIdSeqSet(maxT + 1);
  if (data.rng !== undefined) rngRestore(data.rng);

  // 失效清扫：联合库存缓存 / 缩略图 / 视口探索队列 / 受困动物扫描缓存 / 规划器与日志节流时钟（防读旧档时光倒流导致节流锁死）
  jointStockDirty();
  for (const [, c] of w.chunks) c.thumbDirty = true;
  _exploreQueue.length = 0; _queued.clear();
  if (typeof simResetTimers === "function") simResetTimers(w.time);
  if (typeof agentResetCaches === "function") agentResetCaches();
  _lastPond = null;
  return true;
}
