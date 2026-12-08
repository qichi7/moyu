"use strict";
// ============ 全局配置 ============
const BUILD_ID = "v0.19.1";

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
