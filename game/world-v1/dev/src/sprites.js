"use strict";
// ============ 像素 Sprite 图集：程序化点阵烘焙（16×16/tile，零资源文件）============
// 画风：细像素点阵。所有 sprite 在运行时惰性烘焙到离屏 canvas，渲染帧只做 drawImage。
// 铁律：
//   1. 缓存键必须包含全部视觉输入（tile/海拔档/hash 变体/动画帧/亮窗/姿态/果量）——漏键 = 复用错图
//   2. 同作用域（与 render.js 拼接）禁止重名标识符；本文件先于 render.js 拼接
//   3. 逻辑层零 DOM——本文件属表现层（document.createElement），禁止被逻辑层引用

const SPR = 16;   // sprite 基准边长（= TILE_PX，zoom 1 时 1:1 像素对齐）

// ---- 色彩基建（自 render.js 迁入：远景缩略图与 sprite 共用同一色源）----
function shade(hex, f) {
  const r = Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * f));
  const g = Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * f));
  const b = Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * f));
  return `rgb(${r},${g},${b})`;
}
// 十六进制版 shade：产出的 hex 可再进 shade()/调色板（rgb(...) 字符串不可二次解析）
function shadeHex(hex, f) {
  const r = Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * f));
  const g = Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * f));
  const b = Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * f));
  return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
const ELEV_TIERS = [0.76, 0.88, 1.0, 1.12, 1.24];  // 各海拔档的亮度系数
const POND_VARIANTS = ["#2a6e5c", "#2e7562", "#317c68", "#35836e"];  // 人工池塘青绿色（区别海蓝）
const TILE_ELEV_VARIANTS = {};  // 纯色海拔档位表：远景缩略图（1 格 = 1 像素）仍用它
(function initElevVariants() {
  for (const k in TILE_META) {
    const base = TILE_META[k].color;
    TILE_ELEV_VARIANTS[k] = ELEV_TIERS.map(f =>
      [0.92, 0.97, 1.0, 1.05].map(g => shade(base, f * g)));
  }
})();
function elevTierOf(e) {
  if (!(e >= 0.28)) return 2;
  return Math.max(0, Math.min(4, Math.floor((e - 0.28) / (0.92 - 0.28) * 5)));
}

// ---- 烘焙基建 ----
const _sprCache = new Map();
function sprGet(key, bake) {
  let cv = _sprCache.get(key);
  if (!cv) { cv = bake(); _sprCache.set(key, cv); }
  return cv;
}
function sprCanvas(w, h) {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  return cv;
}
function sprCtx(w, h) {
  const cv = sprCanvas(w, h);
  return { cv, g: cv.getContext("2d") };
}
function pxF(g, x, y, color) { g.fillStyle = color; g.fillRect(x, y, 1, 1); }
function rectF(g, x, y, w, h, color) { g.fillStyle = color; g.fillRect(x, y, w, h); }
function fillEllipseF(g, cx, cy, rx, ry, color) {
  g.fillStyle = color;
  for (let y = Math.floor(-ry); y <= Math.ceil(ry); y++)
    for (let x = Math.floor(-rx); x <= Math.ceil(rx); x++)
      if ((x * x) / (rx * rx + 0.01) + (y * y) / (ry * ry + 0.01) <= 1.02)
        g.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
}

// 点阵模板绘制：rows 字符串数组，字符→调色板色（'.' 与未定义字符跳过），run-length 解码
function stampArt(g, rows, pal, bright, ox, oy) {
  ox = ox || 0; oy = oy || 0;
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run++;
      const col = pal[ch];
      if (col) { g.fillStyle = shade(col, bright); g.fillRect(ox + x, oy + y, run, 1); }
      x += run;
    }
  }
}
function bakeArt(w, h, rows, pal, bright) {
  const { cv, g } = sprCtx(w, h);
  stampArt(g, rows, pal, bright);
  return cv;
}
function mirrorRows(rows) { return rows.map(r => r.split("").reverse().join("")); }

// 给透明底 sprite 描 1px 深色轮廓（4 邻域扫描）——小人/动物在任意底色上一眼可辨
function outlineSprite(cv, color) {
  const g = cv.getContext("2d");
  const w = cv.width, h = cv.height;
  const img = g.getImageData(0, 0, w, h);
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = img.data[i * 4 + 3] > 40 ? 1 : 0;
  g.fillStyle = color;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (solid[i]) continue;
    if ((x > 0 && solid[i - 1]) || (x < w - 1 && solid[i + 1]) ||
        (y > 0 && solid[i - w]) || (y < h - 1 && solid[i + w]))
      g.fillRect(x, y, 1, 1);
  }
  return cv;
}

// ---- 程序化地面纹理：暖绘色阶 + 自然簇状草叶/砂砾微肌理（4 个 hash 变体天然错开）----
function bakeGround(v, bright, base, dark, light) {
  return sprGet(`g${base}_${v}_${bright}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    rectF(g, 0, 0, SPR, SPR, shade(base, bright));
    for (let y = 0; y < SPR; y++) for (let x = 0; x < SPR; x++) {
      const hh = hash2(x * 7 + v * 131, y * 13 + v * 57);
      if (hh < 0.085) {
        pxF(g, x, y, shade(dark, bright));
        if (hh < 0.035 && y > 0) pxF(g, x, y - 1, shade(dark, bright * 1.03));
      } else if (hh > 0.915) {
        pxF(g, x, y, shade(light, bright));
        if (hh > 0.965 && x < 15) pxF(g, x + 1, y, shade(light, bright * 1.04));
      }
    }
    return cv;
  });
}
// 在缓存的地面 sprite 之上叠加：必须复制，禁止改写缓存
function groundCopy(v, bright, base, dark, light) {
  const src = bakeGround(v, bright, base, dark, light);
  const { cv, g } = sprCtx(SPR, SPR);
  g.drawImage(src, 0, 0);
  return { cv, g };
}

// ---- 水面：通透海蓝底色 + 双层波光涟漪 + 四帧连续碎金闪烁（frame 0..3，暂停即冻结）----
function bakeWater(v, frame, baseCol, waveCol, glintCol, dashN) {
  const { cv, g } = sprCtx(SPR, SPR);
  rectF(g, 0, 0, SPR, SPR, baseCol);
  for (let i = 0; i < dashN; i++) {
    const wy = (i * 5 + v * 3 + frame * 2) % 15;
    const wx = (i * 9 + v * 5 + frame * 3) % 10;
    const wLen = 5 - (i % 2);
    rectF(g, wx, wy, wLen, 1, waveCol);
    if (glintCol && ((i + frame + v) & 1) === 0 && wy + 1 < 16) {
      pxF(g, wx + 1, wy, glintCol);
    }
  }
  if (glintCol) {
    const gx = (v * 5 + frame * 4 + 2) % 14 + 1;
    const gy = (v * 7 + frame * 3 + 3) % 14 + 1;
    pxF(g, gx, gy, glintCol);
  }
  return cv;
}

// ============================================================
// 地表点阵模板（'.' 透明；v0.11.0 升级吉卜力球感五阶受光树冠与立体山脊）
// ============================================================
const TREE_ROWS = [
  ".....dddddd.....",
  "...ddeehhhbdd...",
  "..deehhhbbbbad..",
  ".dehhhbbbbbaaad.",
  ".dhhbbbbbbaaaad.",
  "ddhbbbbaabbaaadd",
  "dhbbbbaaaaaaaaad",
  "dbbaaaaaaaaaaaad",
  ".dbaaaaaaaaaaad.",
  "..dddaaaaaaadd..",
  "...ddddtkddddd..",
  "......ttkk......",
  "......ttkk......",
  ".....ttttkk.....",
  "....tt..tkkk....",
  "................",
];
const TREE_PAL = { d: "#163b1b", e: "#94e068", h: "#6cc752", b: "#449a3b", a: "#286b2b", t: "#7d4f2b", k: "#4a2c15" };

const MTN_SNOW = [
  "......sss.......",
  ".....ssssi......",
  "....sssiidd.....",
  "...sshiilldd..s.",
  "..shhhlllldd.ssi",
  "..hhhhlllllddshl",
  ".hhhhllllllldhld",
  ".hhhllllldddhhld",
  "hhhhllllldddllld",
  "hhhllllllddddlld",
  "mhhllllllddddddk",
  "mmhllllldddddddk",
  "gmmlllllddddddkg",
  "ggmmmllldddddkgg",
  "gggmmmmdddddkggg",
  "................",
];
const MTN_BARE = [
  "................",
  "......hhl.......",
  ".....hhhld......",
  "....hhhllld...h.",
  "...hhhhlllld.hld",
  "..hhhhllllldhhld",
  "..hhhlllllldhlld",
  ".hhhhlllllddllld",
  ".hhhlllllldddlld",
  "hhhhlllllldddddk",
  "mhhllllllddddddk",
  "mmhllllldddddddk",
  "gmmlllllddddddkg",
  "ggmmmllldddddkgg",
  "gggmmmmdddddkggg",
  "................",
];
const MTN_PAL = { s: "#f5f9ff", i: "#cde0f5", h: "#b6c2d4", l: "#8693a6", d: "#535e72", k: "#363e4f", m: "#487a44", g: "#355e36" };

const CAVE_ROWS = [
  "................",
  ".....mmmmmm.....",
  "...mmrrrrrrmm...",
  "..mrrrooorrrrm..",
  "..rroo0000oorr..",
  ".rro00000000orr.",
  ".ro0000c00000or.",
  ".ro0000000000or.",
  ".ro0000000c00or.",
  ".ro0000000000or.",
  ".roo00000000oor.",
  "..rroo000000orr.",
  "..rrrrrrrrrrrrr.",
  "...kkkkkkkkkkk..",
  "................",
  "................",
];
const CAVE_PAL = { m: "#467542", r: "#687282", o: "#343946", "0": "#0b0e17", c: "#76d6e8", k: "#464d5c" };

const BUSH_ROWS = [
  "................",
  "................",
  "................",
  ".....mmmmm......",
  "...mmHHHMMmm....",
  "..mmHHMMMMMmm...",
  "..mHMMMMMMMMm...",
  "..mMMMMMMMMMm...",
  "..mmMMMMMMmm....",
  "...mmmmmmmm.....",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
];
const BUSH_PAL = { m: "#1f4d22", M: "#387c35", H: "#5fb44d" };

const FRUIT_ROWS = [
  "................",
  "....dddddd......",
  "..ddhhhgggdd....",
  ".dhhhhggggggd...",
  ".dhhgggggggggd..",
  ".dhggggggggggd..",
  ".dgggggggggggd..",
  "..dgggggggggd...",
  "...dddgggddd....",
  ".....dddt.......",
  "......ttk.......",
  "......ttk.......",
  ".....ttttk......",
  "................",
  "................",
  "................",
];
const FRUIT_PAL = { d: "#1c451e", h: "#74c85a", g: "#428e3a", t: "#734827", k: "#4b2d16" };

// ============================================================
// tile sprite 入口
// ============================================================
const V_BRIGHT = [1.0, 0.965, 1.035, 0.99];   // hash 变体的微调亮度

function tileSprite(tile, eTier, v) {
  const bright = ELEV_TIERS[eTier] * V_BRIGHT[v];
  return sprGet(`t${tile}_${eTier}_${v}`, () => bakeTileArt(tile, v, bright));
}

function bakeTileArt(tile, v, bright) {
  switch (tile) {
    case T.GRASS: {
      const { cv, g } = groundCopy(v, bright, "#589c4e", "#45823e", "#76bc62");
      const bx = (v * 5 + 2) % 12 + 1, by = (v * 7 + 3) % 11 + 2;
      pxF(g, bx, by, shade("#88cf6e", bright));
      pxF(g, bx + 1, by - 1, shade("#88cf6e", bright));
      pxF(g, (bx + 6) % 14 + 1, (by + 5) % 13 + 1, shade("#3d7537", bright));
      if (v === 1) pxF(g, 11, 5, shade("#e8e296", bright));
      return cv;
    }
    case T.SAND: {
      const { cv, g } = groundCopy(v, bright, "#dec992", "#c4ad74", "#f2e4b8");
      const ry = 4 + (v * 3) % 7;
      rectF(g, 2 + (v % 3), ry, 6, 1, shade("#cfb87e", bright));
      rectF(g, 7 - (v % 2), (ry + 5) % 14 + 1, 5, 1, shade("#eddca8", bright));
      return cv;
    }
    case T.RUIN: {
      const { cv, g } = groundCopy(v, bright, "#4e8448", "#3d6d39", "#659e58");
      rectF(g, 2, 3, 12, 10, shade("#7d8782", bright));
      rectF(g, 3, 4, 10, 8, shade("#969f98", bright));
      pxF(g, 4, 5, shade("#58964e", bright)); pxF(g, 11, 10, shade("#58964e", bright));
      pxF(g, 7, 7, shade("#6ee8d8", bright));
      return cv;
    }
    case T.MUSEUM: {
      const { cv, g } = groundCopy(v, bright, "#589c4e", "#45823e", "#76bc62");
      rectF(g, 1, 2, 14, 13, shade("#cfc6b4", bright));
      rectF(g, 2, 3, 12, 11, shade("#e3dac8", bright));
      rectF(g, 7, 10, 2, 5, shade("#b84332", bright));
      return cv;
    }
    case T.MARKET: {
      const { cv, g } = groundCopy(v, bright, "#589c4e", "#45823e", "#76bc62");
      rectF(g, 1, 2, 14, 13, shade("#c4b293", bright));
      rectF(g, 2, 3, 12, 11, shade("#dfd0b4", bright));
      rectF(g, 6, 4, 4, 10, shade("#c94c38", bright));
      pxF(g, 7, 6, shade("#f2ca68", bright)); pxF(g, 8, 11, shade("#f2ca68", bright));
      return cv;
    }
    case T.PATH: {
      const { cv, g } = sprCtx(SPR, SPR);
      rectF(g, 0, 0, 16, 16, shade("#9f8e73", bright));
      const stones = [
        [1, 1, 6, 4, "#d2c3a6"], [8, 1, 7, 4, "#c7b799"],
        [0, 6, 4, 4, "#c5b597"], [5, 6, 6, 4, "#d6c8ac"], [12, 6, 4, 4, "#ccbda0"],
        [1, 11, 7, 4, "#cec0a3"], [9, 11, 6, 4, "#d4c6a9"],
      ];
      for (let i = 0; i < stones.length; i++) {
        const s0 = stones[(i + v) % stones.length];
        const [sx, sy, sw, sh, col] = stones[i];
        rectF(g, sx, sy, sw, sh, shade(s0[4] || col, bright));
        rectF(g, sx, sy, sw, 1, shade("#e6dac1", bright));
        rectF(g, sx, sy + sh - 1, sw, 1, shade("#87775e", bright));
      }
      return cv;
    }
    case T.SITE: {
      const { cv, g } = groundCopy(v, bright, "#cfb98a", "#b39b6b", "#e3d1a6");
      rectF(g, 3, 3, 10, 10, shade("#b89f6f", bright));
      rectF(g, 4, 4, 8, 8, shade("#c7b080", bright));
      rectF(g, 3, 2, 10, 1, shade("#d9c79e", bright));
      rectF(g, 3, 13, 10, 1, shade("#9c8356", bright));
      for (const [sx, sy] of [[1, 1], [13, 1], [1, 13], [13, 13]]) {
        rectF(g, sx, sy, 2, 2, shade("#7a5229", bright));
        pxF(g, sx, sy, shade("#b8874e", bright));
      }
      rectF(g, 4, 5, 5, 2, shade("#b58046", bright));
      rectF(g, 4, 5, 5, 1, shade("#d49f62", bright));
      rectF(g, 9, 9, 3, 3, shade("#9da5b0", bright));
      rectF(g, 9, 9, 3, 1, shade("#c5cdd8", bright));
      return cv;
    }
    case T.TREE: {
      const { cv, g } = groundCopy(v, bright, "#468342", "#376d35", "#57984e");
      stampArt(g, (v & 1) ? mirrorRows(TREE_ROWS) : TREE_ROWS, TREE_PAL, bright);
      return cv;
    }
    case T.MOUNTAIN: {
      const { cv, g } = groundCopy(v, bright, "#6e7888", "#5c6575", "#838d9e");
      let rows = v < 2 ? MTN_SNOW : MTN_BARE;
      if (v & 1) rows = mirrorRows(rows);
      stampArt(g, rows, MTN_PAL, bright);
      return cv;
    }
    case T.CAVE: {
      const { cv, g } = groundCopy(v, bright, "#434856", "#363a47", "#535969");
      stampArt(g, CAVE_ROWS, CAVE_PAL, bright);
      return cv;
    }
    case T.CLIFF: {
      const { cv, g } = sprCtx(SPR, SPR);
      rectF(g, 0, 0, 16, 16, shade("#5f697a", bright));
      rectF(g, 0, 0, 16, 2, shade("#568a4b", bright));       // 崖顶草甸覆缘
      rectF(g, 0, 2, 16, 2, shade("#9da8ba", bright));       // 受光岩肩亮棱
      rectF(g, 0, 4, 16, 3, shade("#788396", bright));
      rectF(g, 0, 11, 16, 3, shade("#485060", bright));
      rectF(g, 0, 14, 16, 2, shade("#333946", bright));      // 崖底深凹暗影
      for (let i = 0; i < 4; i++) {
        const cx2 = (v * 3 + i * 4 + 1) % 14 + 1;
        const y0 = 3 + ((v * 5 + i * 3) % 4);
        rectF(g, cx2, y0, 1, 6 + ((i + v) % 4), shade("#363d4b", bright));
        rectF(g, Math.max(0, cx2 - 1), y0 + 1, 1, 4, shade("#8a96a8", bright));
      }
      return cv;
    }
    case T.FARM: {
      const { cv, g } = sprCtx(SPR, SPR);
      rectF(g, 0, 0, 16, 16, shade("#855c36", bright));
      rectF(g, 0, 0, 16, 1, shade("#a89d88", bright));       // 田埂碎石护边
      for (let r = 0; r < 3; r++) {
        const y = 1 + r * 5;
        rectF(g, 1, y, 14, 3, shade("#a6774a", bright));
        rectF(g, 1, y + 1, 14, 2, shade("#5ba63e", bright));
        rectF(g, 2, y + 1, 12, 1, shade("#8cd45e", bright));
        for (let x = 2 + (r & 1); x < 14; x += 3) {
          pxF(g, x, y, shade("#d6e874", bright));
          if ((x + v) & 1) pxF(g, x + 1, y, shade("#f0cf68", bright)); // 金黄麦穗
        }
        rectF(g, 0, y + 4, 16, 1, shade("#684526", bright));
      }
      return cv;
    }
    case T.BRIDGE: {
      const { cv, g } = sprCtx(SPR, SPR);
      rectF(g, 0, 0, 16, 16, shade("#235d96", bright));    // 桥下水
      rectF(g, 3, 8, 4, 1, shade("#3172ae", bright));      // 水面波纹
      rectF(g, 10, 12, 4, 1, shade("#3172ae", bright));
      for (const [y, hh] of [[3, 4], [9, 4]]) {            // 两段木板
        rectF(g, 0, y, 16, hh, shade("#a97b48", bright));
        rectF(g, 0, y + hh - 1, 16, 1, shade("#8a6236", bright));
        for (let x = 2; x < 16; x += 4) rectF(g, x, y, 1, hh, shade("#8a6236", bright));
      }
      rectF(g, 0, 0, 16, 2, shade("#5c3d1e", bright));     // 两侧栏杆
      rectF(g, 0, 14, 16, 2, shade("#5c3d1e", bright));
      return cv;
    }
    case T.FENCE: {
      const { cv, g } = groundCopy(v, bright, "#58964c", "#447c3c", "#72b65e");
      rectF(g, 0, 13, 16, 2, shade("#3b6934", bright));    // 栅栏脚底草影
      rectF(g, 0, 4, 16, 2, shade("#9c6f3e", bright));     // 上横圆木栏
      rectF(g, 0, 4, 16, 1, shade("#be8d56", bright));
      rectF(g, 0, 9, 16, 2, shade("#8c6235", bright));     // 下横圆木栏
      rectF(g, 0, 9, 16, 1, shade("#ad7e49", bright));
      for (const px2 of [2, 11]) {
        rectF(g, px2, 2, 3, 12, shade("#6b4724", bright));
        rectF(g, px2, 2, 2, 11, shade("#855a30", bright));
        rectF(g, px2, 1, 3, 1, shade("#c4955e", bright));
        pxF(g, px2 + 1, 5, shade("#3b2816", bright));
        pxF(g, px2 + 1, 10, shade("#3b2816", bright));
      }
      return cv;
    }
    case T.GATE: {
      const { cv, g } = groundCopy(v, bright, "#58964c", "#447c3c", "#72b65e");
      rectF(g, 5, 3, 7, 11, shade("#b8a682", bright));
      rectF(g, 6, 5, 5, 7, shade("#cfc09e", bright));
      rectF(g, 1, 2, 3, 12, shade("#664321", bright));
      rectF(g, 1, 1, 3, 1, shade("#c2935c", bright));
      rectF(g, 13, 2, 2, 12, shade("#664321", bright));
      rectF(g, 13, 1, 2, 1, shade("#c2935c", bright));
      rectF(g, 4, 4, 6, 2, shade("#a87946", bright));
      rectF(g, 4, 9, 5, 2, shade("#96693a", bright));
      rectF(g, 8, 4, 1, 8, shade("#5c3d1e", bright));
      pxF(g, 5, 6, shade("#bc8c56", bright)); pxF(g, 6, 7, shade("#bc8c56", bright));
      pxF(g, 8, 7, shade("#d6dce6", bright));
      return cv;
    }
    case T.PASTURE: {
      const { cv, g } = groundCopy(v, bright, "#82a854", "#6c9142", "#9cc268");
      rectF(g, 0, 0, 16, 1, shade("#6e8c44", bright));
      rectF(g, 0, 15, 16, 1, shade("#5c7838", bright));
      rectF(g, 2, 3, 6, 3, shade("#7a522c", bright));
      rectF(g, 3, 4, 4, 1, shade("#5bc2e0", bright));
      pxF(g, 4, 4, shade("#baf2ff", bright));
      fillEllipseF(g, 11.5, 11, 2.8, 2.1, shade("#d9ad48", bright));
      fillEllipseF(g, 11.2, 10.4, 2.0, 1.3, shade("#f2cc6b", bright));
      pxF(g, 12, 11, shade("#a87e2c", bright));
      pxF(g, 4, 11, shade("#fff6d6", bright)); pxF(g, 8, 7, shade("#e4f28c", bright));
      return cv;
    }
    case T.QUARRY: {
      const { cv, g } = sprCtx(SPR, SPR);
      rectF(g, 0, 0, 16, 16, shade("#948e82", bright));
      rectF(g, 1, 4, 9, 9, shade("#736d63", bright));      // 阶梯采石矿阶
      rectF(g, 3, 6, 6, 6, shade("#544f47", bright));
      rectF(g, 10, 2, 4, 3, shade("#d4cec2", bright));     // 精琢条石堆
      rectF(g, 10, 4, 4, 1, shade("#a8a195", bright));
      rectF(g, 11, 9, 3, 3, shade("#cbc4b6", bright));
      rectF(g, 2, 1, 1, 5, shade("#7d5634", bright));      // 起吊木架
      rectF(g, 2, 1, 5, 1, shade("#9c6e44", bright));
      return cv;
    }
    case T.SANDPIT: {
      const { cv, g } = sprCtx(SPR, SPR);
      rectF(g, 0, 0, 16, 16, shade("#dcc890", bright));
      rectF(g, 1, 7, 8, 7, shade("#c2ab72", bright));
      rectF(g, 2, 8, 6, 5, shade("#ad955c", bright));
      fillEllipseF(g, 11.5, 11, 3.6, 2.4, shade("#cca862", bright));
      fillEllipseF(g, 11.5, 10.4, 2.6, 1.6, shade("#f7eab8", bright));
      rectF(g, 2, 2, 5, 4, shade("#82582e", bright));
      rectF(g, 3, 3, 3, 2, shade("#bfa980", bright));
      pxF(g, 4, 4, shade("#6e4a24", bright));
      rectF(g, 10, 3, 3, 3, shade("#946638", bright));
      rectF(g, 10, 3, 3, 1, shade("#f2df9e", bright));
      rectF(g, 7, 3, 1, 4, shade("#6e4a26", bright));
      pxF(g, 7, 7, shade("#9aa4b2", bright));
      return cv;
    }
    case T.DOCK: {
      const { cv, g } = sprCtx(SPR, SPR);
      rectF(g, 0, 0, 16, 16, shade("#9c784c", bright));
      for (const y of [1, 5, 9, 13]) {
        rectF(g, 0, y, 16, 2, shade("#7a5b37", bright));
        rectF(g, 0, y, 16, 1, shade("#b28b5c", bright));
      }
      rectF(g, 2, 2, 2, 4, shade("#4a331d", bright));      // 双系船桩与缆绳
      rectF(g, 12, 10, 2, 4, shade("#4a331d", bright));
      pxF(g, 2, 2, shade("#ffe07a", bright));              // 港口铜帽航灯
      rectF(g, 5, 3, 3, 2, shade("#d6c39c", bright));      // 盘绳
      return cv;
    }
    case T.BAMBOO: {
      const { cv, g } = groundCopy(v, bright, "#4e8846", "#3c7036", "#629e56");
      fillEllipseF(g, 8, 14, 6, 1.6, shade("#2e5929", bright));
      for (const [cx2, hh, col, hi] of [[2, 11, "#4c9442", "#7ed068"], [6, 14, "#5eb04e", "#9be87e"], [10, 12, "#468a3d", "#76c462"], [13, 9, "#58a648", "#8ee074"]]) {
        rectF(g, cx2, 15 - hh, 2, hh, shade(col, bright));
        rectF(g, cx2, 15 - hh, 1, hh, shade(hi, bright));
        for (let ny = 15 - hh + 3; ny < 14; ny += 4) rectF(g, cx2, ny, 2, 1, shade("#2b5c28", bright));
        rectF(g, Math.max(0, cx2 - 1), Math.max(0, 15 - hh), 4, 2, shade("#76cc62", bright));
        pxF(g, Math.min(15, cx2 + 2), Math.max(1, 16 - hh), shade("#a4f088", bright));
      }
      rectF(g, 4, 12, 2, 3, shade("#c49a52", bright));
      pxF(g, 4, 11, shade("#e6c478", bright));
      return cv;
    }
    case T.MUSHROOM: {
      const { cv, g } = groundCopy(v, bright, "#528a48", "#407238", "#66a258");
      rectF(g, 2, 12, 12, 2, shade("#634326", bright));
      rectF(g, 3, 12, 5, 1, shade("#569c48", bright));
      rectF(g, 6, 8, 3, 5, shade("#f4ece0", bright));
      rectF(g, 8, 8, 1, 5, shade("#d2c6b4", bright));
      fillEllipseF(g, 7.5, 7, 4.2, 2.4, shade("#d64535", bright));
      fillEllipseF(g, 7.0, 6.3, 2.8, 1.4, shade("#ed5f4c", bright));
      pxF(g, 5, 7, shade("#fff9f0", bright)); pxF(g, 8, 6, shade("#fff9f0", bright)); pxF(g, 10, 7, shade("#fff9f0", bright));
      rectF(g, 3, 10, 1, 3, shade("#efe6d6", bright));
      fillEllipseF(g, 3.5, 9.5, 2.1, 1.3, shade("#e0583e", bright));
      pxF(g, 3, 9, shade("#ffffff", bright));
      rectF(g, 12, 10, 1, 3, shade("#e8c468", bright));
      fillEllipseF(g, 12.5, 9.5, 2.0, 1.2, shade("#f5b83d", bright));
      return cv;
    }
    case T.MOONBLOOM: {
      const { cv, g } = groundCopy(v, bright, "#488246", "#386b37", "#5c9856");
      fillEllipseF(g, 8, 10, 5.2, 3.6, shade("#3d784c", bright));
      rectF(g, 7, 9, 2, 5, shade("#3f8c4a", bright));
      rectF(g, 4, 11, 3, 2, shade("#54ad5c", bright));
      rectF(g, 9, 11, 3, 2, shade("#489950", bright));
      for (const [dx, dy, c] of [[0, -2.4, "#c8dcff"], [2.4, -0.4, "#9ec0f8"], [-2.4, -0.4, "#b4d0fc"], [1.6, 1.8, "#88aee8"], [-1.6, 1.8, "#96baef"]]) {
        fillEllipseF(g, 7.8 + dx, 7.2 + dy, 1.9, 1.7, shade(c, bright));
      }
      fillEllipseF(g, 7.8, 7.2, 1.6, 1.5, shade("#fff29c", bright));
      pxF(g, 8, 7, "#ffffff");
      pxF(g, 3, 4, shade("#d6ecff", bright)); pxF(g, 12, 3, shade("#fff4b2", bright)); pxF(g, 13, 8, shade("#c4e2ff", bright));
      return cv;
    }
    case T.PIER: {
      // 水上浮台：木平台 + 桩脚透水 + 波纹（可走的园区地面）
      const { cv, g } = sprCtx(SPR, SPR);
      rectF(g, 0, 0, 16, 16, shade("#235d96", bright));
      rectF(g, 2, 12, 4, 1, shade("#3172ae", bright)); rectF(g, 10, 13, 4, 1, shade("#3172ae", bright));
      rectF(g, 0, 0, 16, 12, shade("#a08454", bright));          // 平台
      for (const x of [0, 5, 10, 15]) rectF(g, x, 0, 1, 12, shade("#85693e", bright));   // 板缝
      rectF(g, 0, 0, 16, 1, shade("#b89968", bright));           // 亮缘
      rectF(g, 0, 11, 16, 1, shade("#6e5232", bright));          // 平台暗缘
      for (const [px2, py2] of [[2, 12], [12, 12]]) {            // 桩脚入水
        rectF(g, px2, 12, 2, 4, shade("#5c4426", bright));
      }
      return cv;
    }
  }
  return bakeGround(v, bright, "#58994e", "#44803e", "#74b861");   // 兜底：未覆盖 tile 用草地
}

// ---- 水面动画 sprite 入口（v0.11.0 琉璃海蓝与碧玉池塘）----
function waterSprite(tile, eTier, v, frame) {
  const bright = ELEV_TIERS[eTier] * V_BRIGHT[v];
  return sprGet(`w${tile}_${eTier}_${v}_${frame}`, () => {
    if (tile === T.DEEP)
      return bakeWater(v, frame, shade("#0f3760", bright), shade("#1a5085", bright), shade("#4f8bc2", bright), 2);
    return bakeWater(v, frame, shade("#1e6aa8", bright), shade("#3589c8", bright), shade("#e2f6ff", bright), 3);
  });
}
function pondSprite(v, frame) {
  const base = POND_VARIANTS[v];
  return sprGet(`p${v}_${frame}`, () => {
    const cv = bakeWater(v, frame, base, shade(base, 1.24), "#dff7f0", 2);
    if ((v & 1) === 0) {
      const g = cv.getContext("2d");
      const lx = v === 0 ? 4 : 10, ly = v === 0 ? 5 : 10;
      rectF(g, lx, ly, 2, 2, "#4ea356");
      pxF(g, lx, ly, "#7ed078");
      if (v === 0) pxF(g, lx + 1, ly - 1, "#f7b6cc");
    }
    return cv;
  });
}

// ---- 浆果丛 / 果树：果量分档（world.berryStock）----
function propSprite(kind, eTier, v, stock) {
  const bright = ELEV_TIERS[eTier] * V_BRIGHT[v];
  return sprGet(`${kind}_${eTier}_${v}_${stock}`, () =>
    kind === "berry" ? bakeBerry(v, bright, stock) : bakeFruit(v, bright, stock));
}
function bakeBerry(v, bright, stock) {
  const { cv, g } = groundCopy(v, bright, "#4c8a44", "#3c7236", "#5fa254");
  stampArt(g, (v & 1) ? mirrorRows(BUSH_ROWS) : BUSH_ROWS, BUSH_PAL, bright);
  const spots = (v & 1) ? [[6, 5], [9, 7], [7, 9]] : [[6, 5], [10, 6], [7, 8]];
  for (let i = 0; i < Math.min(3, stock); i++) {
    pxF(g, spots[i][0], spots[i][1], shade("#d13b47", bright));
    pxF(g, spots[i][0] + 1, spots[i][1], shade("#ff7882", bright));
  }
  return cv;
}
function bakeFruit(v, bright, stock) {
  const { cv, g } = groundCopy(v, bright, "#508e46", "#3f7537", "#64a657");
  stampArt(g, (v & 1) ? mirrorRows(FRUIT_ROWS) : FRUIT_ROWS, FRUIT_PAL, bright);
  const spots = (v & 1) ? [[5, 5], [9, 4], [7, 8]] : [[5, 4], [10, 6], [7, 8]];
  for (let i = 0; i < Math.min(3, stock); i++) {
    pxF(g, spots[i][0], spots[i][1], shade("#ea922e", bright));
    pxF(g, spots[i][0], spots[i][1] - 1, shade("#ffd278", bright));
  }
  return cv;
}

// ---- 房屋（v1.1.0 24×38 高精重绘）：飞檐筒瓦、雕花格栅窗、檐角红灯笼、窗台花圃、柴垛水桶与重檐鎏金主粮仓 ----
function houseSprite(floors, stone, granary, lit, variant) {
  const vv = (variant || 0) % 3;
  return sprGet(`h24_${floors}_${stone ? 1 : 0}${granary ? 1 : 0}${lit ? 1 : 0}_${vv}`, () => {
    const W = 24, H = 38;
    const { cv, g } = sprCtx(W, H);
    const wallCol = stone ? "#d9e0ea" : (vv === 1 ? "#f7efe0" : "#f4ead2");
    const wallMid = stone ? "#c2ccd9" : "#e5d6b8";
    const wallDark = stone ? "#a5b2c2" : "#cbb894";
    const frameCol = stone ? "#6d7a8c" : "#744b2a";
    const roofPal = stone
      ? ["#445d78", "#3c626e", "#515a75"][vv]
      : ["#c85236", "#b56534", "#9e483c"][vv];
    const roofCol = granary ? "#df9e2e" : roofPal;
    const roofLit = shadeHex(roofCol, 1.18);
    const roofDark = shadeHex(roofCol, 0.74);
    const wallTop = floors >= 3 ? 9 : floors >= 2 ? 14 : 19;
    const roofBot = wallTop + 2;
    const roofTop = Math.max(1, wallTop - 8);

    // 1) 青石须弥阶基与门前散水踏石
    rectF(g, 2, 35, 20, 3, stone ? "#6f7b8c" : "#877a68");
    rectF(g, 3, 35, 18, 1, stone ? "#9aa6b6" : "#aba08e");
    rectF(g, 9, 36, 6, 2, "#c8c0b2");

    // 2) 主体粉墙 / 错缝青石墙与木筋立柱
    rectF(g, 3, wallTop, 18, 35 - wallTop, wallCol);
    rectF(g, 16, wallTop, 5, 35 - wallTop, wallMid);
    rectF(g, 19, wallTop, 2, 35 - wallTop, wallDark);
    rectF(g, 3, wallTop, 1, 35 - wallTop, frameCol);
    rectF(g, 20, wallTop, 1, 35 - wallTop, shadeHex(frameCol, 0.78));
    if (stone) {
      for (let y = wallTop + 3; y < 34; y += 3) {
        rectF(g, 4, y, 16, 1, "#b4bfd0");
        for (let sx = 6 + ((y >> 1) & 1) * 2; sx < 19; sx += 4) pxF(g, sx, y - 1, "#bac5d4");
      }
    } else {
      rectF(g, 11, wallTop + 2, 1, 33 - wallTop, shadeHex(frameCol, 1.06));
      for (let fl = 1; fl < floors; fl++) {
        const by = 35 - fl * 5 - 1;
        rectF(g, 3, by, 18, 1, frameCol);
        pxF(g, 4, by + 1, shadeHex(frameCol, 0.85)); pxF(g, 19, by + 1, shadeHex(frameCol, 0.85));
      }
      if (vv === 2) { // 常春藤攀墙绿意
        pxF(g, 4, 32, "#4a8c42"); pxF(g, 4, 33, "#3a7234"); pxF(g, 5, 33, "#5ca44e"); pxF(g, 4, 30, "#5ca44e");
      }
    }
    rectF(g, 3, roofBot, 18, 1, shadeHex(wallDark, 0.76)); // 挑檐浓影

    // 3) 砖石烟囱（非粮仓）
    if (!granary) {
      const cy = Math.max(0, roofTop - 1);
      rectF(g, 16, cy, 3, 6, stone ? "#646e7d" : "#9c5a49");
      rectF(g, 15, cy, 5, 1, stone ? "#8590a0" : "#bd735e");
      rectF(g, 18, cy + 1, 1, 5, stone ? "#4a525e" : "#733e31");
    }

    // 4) 飞檐弧坡筒瓦屋顶（阴阳瓦垄肌理 + 起翘翼角 + 鸱吻正脊）
    for (let y = roofTop; y <= roofBot; y++) {
      const k = (y - roofTop) / Math.max(1, roofBot - roofTop);
      const curve = Math.pow(k, 0.88);
      const half = 4 + Math.round(curve * 7.5);
      const x0 = 12 - half, w = half * 2;
      for (let rx = 0; rx < w; rx++) {
        const gx = x0 + rx;
        if (gx < 0 || gx >= W) continue;
        const isRight = gx >= 14;
        const rib = (rx % 2) === 0;
        const col = isRight ? (rib ? roofCol : roofDark) : (rib ? roofLit : roofCol);
        pxF(g, gx, y, col);
      }
      if (y >= roofBot - 1) {
        if (x0 - 1 >= 0) pxF(g, x0 - 1, y - 1, roofLit);      // 左飞檐起翘
        if (x0 + w < W) pxF(g, x0 + w, y - 1, roofDark);      // 右飞檐起翘
      }
    }
    rectF(g, 7, roofTop, 10, 1, roofLit);
    pxF(g, 6, Math.max(0, roofTop - 1), granary ? "#ffe680" : roofLit);
    pxF(g, 17, Math.max(0, roofTop - 1), granary ? "#f0be4e" : roofDark);

    // 5) 门窗、灯笼与生活陈设
    if (granary) {
      // 重檐鎏金宝顶 + 朱漆双扇丰谷大门 + 饱满粮囤麻袋与金麦束
      rectF(g, 11, Math.max(0, roofTop - 2), 2, 2, "#ffe885");
      rectF(g, 4, roofBot, 16, 1, "#f5c85c");
      for (const px2 of [4, 8, 15, 19]) rectF(g, px2, roofBot + 1, 1, 34 - roofBot, "#a63a2e");
      rectF(g, 8, 26, 8, 9, "#593418");
      rectF(g, 8, 25, 8, 1, "#875329");
      rectF(g, 11, 26, 2, 9, "#3d220e");
      pxF(g, 10, 30, "#f5cc64"); pxF(g, 13, 30, "#f5cc64"); // 铺首铜环
      rectF(g, 9, roofBot + 2, 6, 2, "#3a2416"); rectF(g, 10, roofBot + 2, 4, 1, "#ffd86b"); // 「丰」字金匾
      // 门外丰收粮袋与麦穗捆
      fillEllipseF(g, 4.5, 33.5, 2.2, 1.8, "#dfc082"); pxF(g, 4, 32, "#c84638");
      fillEllipseF(g, 19.2, 33.5, 2.2, 1.8, "#d4b272");
      rectF(g, 17, 31, 2, 3, "#ebc44c"); pxF(g, 17, 30, "#ffe47a");
    } else {
      // 雕眉木门 + 檐下暖红小灯笼 + 十字格栅花窗 + 窗台天竺葵花箱 + 墙根柴垛/木桶
      rectF(g, 12, 28, 4, 7, "#4f3018");
      rectF(g, 12, 27, 4, 1, "#784c28");
      rectF(g, 13, 28, 2, 6, "#5e3a1e");
      pxF(g, 15, 31, "#ecc468");
      // 檐下小灯笼
      pxF(g, 17, roofBot + 1, "#5c3c20");
      rectF(g, 17, roofBot + 2, 2, 2, lit ? "#ff6a3c" : "#cf4638");
      if (lit) pxF(g, 17, roofBot + 2, "#ffe88a");

      const drawWin = (wx, wy, hasFlower) => {
        rectF(g, wx - 1, wy, 5, 4, frameCol);
        const glass = lit ? "#ffe47a" : "#4b6c94";
        rectF(g, wx, wy + 1, 3, 2, glass);
        if (lit) pxF(g, wx, wy + 1, "#fffbe0");
        else pxF(g, wx, wy + 1, "#769ac2");
        pxF(g, wx + 1, wy + 1, frameCol); // 窗棂格心
        if (hasFlower) {
          rectF(g, wx - 1, wy + 4, 5, 1, "#488a3e");
          pxF(g, wx, wy + 3, "#ee585c"); pxF(g, wx + 2, wy + 3, "#ffd458");
        }
      };
      drawWin(5, 28, true);
      // 墙角生活小景（柴火垛或雨水木桶）
      if (vv === 0) {
        rectF(g, 1, 32, 2, 3, "#78502c"); pxF(g, 1, 32, "#b88852"); pxF(g, 2, 33, "#cfa068");
      } else {
        rectF(g, 21, 32, 2, 3, "#8f6238"); rectF(g, 21, 33, 2, 1, "#4e3a28");
      }
    }

    if (floors >= 2) {
      for (let fl = 0; fl < floors - 1; fl++) {
        const wy = 23 - fl * 5;
        const glass = lit ? "#ffe47a" : "#4b6c94";
        for (const wx of [5, 14]) {
          rectF(g, wx, wy, 4, 3, frameCol);
          rectF(g, wx + 1, wy + 1, 2, 1, glass);
          if (lit) pxF(g, wx + 1, wy + 1, "#fffbe0");
        }
      }
    }
    return outlineSprite(cv, "#1c1815");
  });
}

// ============================================================
// 小人：分层像素系统（head rows2-7 / body rows8-12 / pants rows13-15，脚底锚定 row15）
// ============================================================
const AGENT_SKINS  = ["#f6e0c2", "#eac79e", "#cfa074"];
const AGENT_SHIRTS = [
  "#f0e7d5", "#d96444", "#4276b0", "#5c9a4a", "#dca844", "#885996", "#378f90",
  "#bc505c", "#546d86", "#8c6c48", "#cf7e42", "#4c8c6e", "#6c5b9e", "#b8894e"
];
const AGENT_PANTS  = ["#394b6e", "#5c4733", "#6e3b3b", "#3c5c47", "#484a54", "#6c5b3b"]; // 裤色 6 档
const AGENT_HAIRS  = ["#261d16", "#4c3320", "#6e4c2b", "#cca258", "#8c3a2a"];            // 发色 5 档
const HAIR_STYLES_F = ["long", "bun", "short", "hat"];   // 女：长发/发髻+金簪花钿/短发/缎带草帽
const HAIR_STYLES_M = ["short", "bald", "hat", "kasa"];  // 男：层叠短发/束发冠带/草帽/竹编斗笠

// 外观随机：id 确定性 hash 五路取档（同 id 永远同款，与存档/位置无关）
function agentLook(id) {
  return {
    skin: AGENT_SKINS[(hash2(id, 11) * AGENT_SKINS.length) | 0],
    shirt: AGENT_SHIRTS[(hash2(id, 23) * AGENT_SHIRTS.length) | 0],
    pants: AGENT_PANTS[(hash2(id, 37) * AGENT_PANTS.length) | 0],
    hairC: AGENT_HAIRS[(hash2(id, 41) * AGENT_HAIRS.length) | 0],
    hairStyle: (hash2(id, 53) * 4) | 0,
  };
}

// ---- body 层：20+5 姿态 × 2 性别 × 三视图（v0.15.0 精绘衣领、束腰革带、褶裙暗纹与衣袖层次）----
function agentBodySprite(top, pose, sex, view) {
  const vw = view === "front" || view === "back" ? "vert" : "side";
  return sprGet(`b${top}_${pose}_${sex}_${vw}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    const f = sex === "f";
    const dark = shadeHex(top, 0.76);
    const lite = shadeHex(top, 1.24);
    const hand = "#f4dcb8";
    const H = "#7a5a30";
    const armSide = (x, y0, y1) => {
      for (let y = y0; y < y1; y++) pxF(g, x, y, y === y0 ? lite : top);
      pxF(g, x, y1, hand);
    };
    // f 束腰褶摆长裙：浅色花领 + 束腰丝带 + 立体裙褶下摆
    const dress = (hx, lw) => {
      rectF(g, 6, 8, 4, 1, top);
      pxF(g, 7, 8, "#f7efe0"); pxF(g, 8, 8, "#f7efe0");            // 领口白衬
      rectF(g, 5, 9, 6, 2, top);
      rectF(g, 5, 10, 6, 1, dark); pxF(g, 7, 10, "#e8c266");       // 束腰丝带与金扣
      rectF(g, hx, 11, lw, 3, top);
      rectF(g, hx + lw - 2, 11, 2, 2, dark);                       // 裙侧背光褶
      rectF(g, hx, 13, lw, 1, dark);
      pxF(g, hx + 1, 12, lite);
    };
    // m 对襟束带短褐：立领亮边 + 皮革腰带铜扣 + 背光立体面
    const torso = (lean) => {
      const x0 = lean ? 6 : 5;
      rectF(g, x0, 8, 6, 1, top);
      pxF(g, x0 + 2, 8, lite); pxF(g, x0 + 3, 8, "#efe5d0");       // 对襟衣领
      rectF(g, 5, 9, 6, 3, top);
      rectF(g, 9, 9, 2, 2, dark);                                  // 侧肋暗面
      rectF(g, 5, 11, 6, 1, "#4e331c"); pxF(g, 8, 11, "#e6be62");  // 革带与铜扣
      rectF(g, 5, 12, 6, 1, dark);
    };
    const fArms = () => { pxF(g, 4, 9, top); pxF(g, 4, 10, hand); pxF(g, 11, 9, top); pxF(g, 11, 10, hand); };
    const drawSide = () => {
      switch (pose) {
      case "stand":
        if (f) { dress(4, 8); fArms(); }
        else { torso(false); armSide(4, 9, 12); armSide(11, 9, 12); }
        break;
      case "walk0": case "walk1": case "walk2": case "walk3":
      case "run0": case "run1": case "run2": case "run3": {
        const run = pose.startsWith("run");
        const ph = pose.endsWith("0") ? 0 : pose.endsWith("1") ? 1 : pose.endsWith("2") ? 2 : 3;
        const hx = ph === 1 ? 3 : ph === 3 ? 5 : 4;
        if (f) {
          dress(hx, 8);
          if (run) rectF(g, 7, 8, 4, 1, top);
          if (ph === 1) { pxF(g, 3, 9, top); pxF(g, 3, 10, hand); pxF(g, 12, 10, top); pxF(g, 12, 11, hand); }
          else if (ph === 3) { pxF(g, 4, 10, top); pxF(g, 4, 11, hand); pxF(g, 12, 8, top); pxF(g, 12, 9, hand); }
          else fArms();
        } else {
          torso(run);
          if (!run) {
            if (ph === 1) { pxF(g, 4, 9, top); armSide(3, 9, 12); armSide(11, 9, 12); }
            else if (ph === 3) { armSide(4, 9, 12); pxF(g, 11, 9, top); armSide(12, 9, 12); }
            else { armSide(4, 9, 12); armSide(11, 9, 12); }
          } else {
            if (ph === 0 || ph === 1) {
              pxF(g, 3, 8, top); pxF(g, 3, 9, top); pxF(g, 4, 9, top); pxF(g, 3, 10, hand);
              pxF(g, 11, 10, top); pxF(g, 12, 11, top); pxF(g, 12, 12, hand);
            } else {
              pxF(g, 12, 8, top); pxF(g, 12, 9, top); pxF(g, 11, 9, top); pxF(g, 12, 10, hand);
              pxF(g, 4, 10, top); pxF(g, 3, 11, top); pxF(g, 3, 12, hand);
            }
          }
        }
        break;
      }
      case "sleep":   // 躺睡：身体横躺 rows9-13 宽8（f 裙摆平铺更宽）
        if (f) {
          rectF(g, 5, 9, 6, 2, top);
          rectF(g, 4, 11, 8, 1, top);
          rectF(g, 3, 12, 10, 2, top);
          rectF(g, 3, 13, 10, 1, dark);
        } else {
          rectF(g, 4, 9, 8, 5, top);
          rectF(g, 5, 13, 6, 1, dark);
        }
        break;
      case "hammer1": case "hammer2": case "axe1": case "axe2":
      case "hoe1": case "hoe2": case "shovel1": case "shovel2": {
        const up = pose.endsWith("1");
        if (f) {
          dress(4, 8);
          pxF(g, 4, 9, top); pxF(g, 4, 10, hand);
          if (up) { pxF(g, 11, 9, top); pxF(g, 12, 8, top); pxF(g, 12, 7, hand); }
          else { pxF(g, 11, 9, top); pxF(g, 11, 10, top); pxF(g, 11, 11, hand); }
        } else {
          torso(false);
          armSide(4, 9, 12);
          if (up) { pxF(g, 11, 9, top); pxF(g, 12, 8, top); pxF(g, 12, 7, hand); }
          else armSide(11, 9, 12);
        }
        // 工具：抡起（上举）/砸下（近地）两帧；柄棕、锤灰/斧白/锄青/锹土黄
        if (up) {
          if (pose === "hammer1") { rectF(g, 12, 2, 1, 5, H); rectF(g, 11, 1, 3, 2, "#9aa0a8"); }
          else if (pose === "axe1") { rectF(g, 12, 2, 1, 5, H); rectF(g, 12, 1, 2, 2, "#c9cdd4"); pxF(g, 11, 2, "#c9cdd4"); }
          else if (pose === "hoe1") { rectF(g, 12, 3, 1, 4, H); rectF(g, 11, 2, 3, 1, "#8a8a92"); }
          else { rectF(g, 12, 3, 1, 4, H); rectF(g, 12, 0, 2, 3, "#b8a266"); }
        } else {
          if (pose === "hammer2") { rectF(g, 12, 10, 1, 3, H); rectF(g, 11, 13, 3, 1, "#9aa0a8"); }
          else if (pose === "axe2") { rectF(g, 12, 10, 1, 3, H); rectF(g, 12, 13, 2, 2, "#c9cdd4"); }
          else if (pose === "hoe2") { rectF(g, 12, 9, 1, 4, H); rectF(g, 11, 13, 3, 1, "#8a8a92"); }
          else { rectF(g, 12, 10, 1, 3, H); rectF(g, 11, 13, 3, 2, "#b8a266"); }
        }
        break;
      }
      case "eat1": case "eat2":   // 进食：手弯到嘴边（脸 row7 下方 1px）/放下
        if (f) {
          dress(4, 8);
          pxF(g, 4, 9, top); pxF(g, 4, 10, hand); pxF(g, 11, 9, top); pxF(g, 11, 10, hand);
          if (pose === "eat1") { pxF(g, 10, 9, top); pxF(g, 8, 8, hand); }
        } else {
          torso(false);
          armSide(4, 9, 12); armSide(11, 9, 12);
          if (pose === "eat1") { pxF(g, 11, 10, top); pxF(g, 10, 9, top); pxF(g, 9, 8, top); pxF(g, 8, 8, hand); }
        }
        break;
      case "fish1": case "fish2": {   // 持竿：双臂前伸握竿（竿体由渲染层画），两帧微摆
        const yA = pose === "fish1" ? 9 : 10, yB = pose === "fish1" ? 11 : 12;
        if (f) dress(4, 8); else torso(false);
        pxF(g, 11, yA, top); pxF(g, 12, yA, top); pxF(g, 13, yA, hand);
        pxF(g, 11, yB, top); pxF(g, 12, yB, top); pxF(g, 13, yB, hand);
        break;
      }
      case "row1": case "row2": {   // 划船坐姿：身体矮 rows9-13、坐姿展宽，双臂前伸抓握（桨由渲染层画）
        if (f) {   // 裙摆覆盖坐姿
          rectF(g, 6, 8, 4, 1, top);
          rectF(g, 5, 9, 6, 2, top);
          rectF(g, 4, 11, 8, 1, top);
          rectF(g, 3, 12, 10, 2, top);
          rectF(g, 3, 13, 10, 1, dark);
        } else {
          rectF(g, 5, 9, 6, 2, top);
          rectF(g, 4, 11, 8, 3, top);
          rectF(g, 4, 13, 8, 1, dark);
        }
        if (pose === "row1") {
          pxF(g, 11, 10, top); pxF(g, 12, 10, top); pxF(g, 13, 10, hand);
          pxF(g, 11, 11, top); pxF(g, 12, 11, top); pxF(g, 13, 11, hand);
        } else {
          pxF(g, 11, 10, top); pxF(g, 12, 10, hand);
          pxF(g, 11, 11, top); pxF(g, 12, 11, hand);
        }
        break;
      }
      case "drink1": case "drink2": {   // 饮用：举杯到嘴 / 放下（杯 #c9a86a）
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12);
        if (pose === "drink1") {
          pxF(g, 11, 9, top); pxF(g, 11, 8, top); pxF(g, 10, 7, top);
          rectF(g, 8, 6, 2, 2, "#c9a86a");
        } else {
          pxF(g, 11, 9, top); pxF(g, 11, 10, top);
          rectF(g, 11, 11, 2, 2, "#c9a86a");
        }
        break;
      }
      case "brew1": case "brew2": {   // 酿造搅拌：持棒搅身前桶，两帧棒位摆动
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12);
        rectF(g, 10, 11, 4, 3, "#8a6236");   // 身前桶
        rectF(g, 10, 11, 4, 1, "#a87c4a");
        if (pose === "brew1") { rectF(g, 8, 8, 1, 4, H); pxF(g, 8, 7, "#9aa0a8"); }
        else { rectF(g, 9, 9, 1, 4, H); pxF(g, 9, 13, "#9aa0a8"); }
        break;
      }
      case "cheer1": case "cheer2": {   // 欢庆起舞：双臂高举挥袖喝彩
        const p1 = pose === "cheer1";
        if (f) dress(p1 ? 3 : 5, 8); else torso(false);
        pxF(g, 4, 8, top); pxF(g, 3, p1 ? 6 : 7, top); pxF(g, 3, p1 ? 5 : 6, hand);
        pxF(g, 11, 8, top); pxF(g, 12, p1 ? 7 : 6, top); pxF(g, 12, p1 ? 6 : 5, hand);
        if (p1) { pxF(g, 2, 5, "#ffe07a"); pxF(g, 13, 5, "#ff8aa2"); } // 彩绸袖花
        break;
      }
      case "chat1": case "chat2": {   // 邻里拱手寒暄 / 挥手致意
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12);
        if (pose === "chat1") {
          pxF(g, 11, 8, top); pxF(g, 12, 7, top); pxF(g, 13, 6, hand);
        } else {
          pxF(g, 10, 9, top); rectF(g, 9, 9, 2, 2, hand); // 拱手礼
        }
        break;
      }
      case "read1": case "read2": {   // 执卷研读：双手展开竹简书卷
        if (f) dress(4, 8); else torso(false);
        pxF(g, 4, 9, top); pxF(g, 5, 10, hand);
        pxF(g, 11, 9, top); pxF(g, 11, 10, hand);
        const sy = pose === "read1" ? 8 : 9;
        rectF(g, 9, sy, 4, 3, "#f5ebd2");
        rectF(g, 9, sy, 1, 3, "#4e8a78"); rectF(g, 12, sy, 1, 3, "#d4a24c"); // 翠玉轴头与书页墨迹
        pxF(g, 10, sy + 1, "#5c5248"); pxF(g, 11, sy + 1, "#5c5248");
        break;
      }
      case "bathe1": case "bathe2": { // 温泉沐浴：半身浸入碧汤暖波
        rectF(g, 5, 8, 6, 3, skinOfBody());
        rectF(g, 4, 11, 8, 2, "#58ced0");
        rectF(g, 3, 12, 10, 2, "#36a8ad");
        if (pose === "bathe1") { pxF(g, 4, 11, "#dffcfb"); pxF(g, 10, 11, "#dffcfb"); }
        else { pxF(g, 6, 11, "#dffcfb"); pxF(g, 11, 12, "#dffcfb"); }
        break;
      }
      case "pet1": case "pet2": {     // 俯身轻抚灵宠
        if (f) { rectF(g, 5, 9, 6, 3, top); rectF(g, 4, 12, 8, 2, dark); }
        else { rectF(g, 5, 9, 6, 4, top); rectF(g, 5, 12, 6, 1, dark); }
        const py = pose === "pet1" ? 10 : 11;
        pxF(g, 11, 10, top); pxF(g, 12, py, top); pxF(g, 13, py, hand);
        break;
      }
      case "survey1": case "survey2": { // 执黄铜单筒望远镜眺望勘古
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12);
        pxF(g, 11, 8, top); pxF(g, 11, 7, top); pxF(g, 11, 6, hand);
        const ty = pose === "survey1" ? 5 : 6;
        rectF(g, 11, ty, 3, 1, "#d9a648"); pxF(g, 14, ty, "#9ee4ff"); // 铜镜筒与蓝晶物镜
        break;
      }
      case "forage1": case "forage2": { // 挎竹篮挥弯镰采收
        if (f) dress(4, 8); else torso(false);
        rectF(g, 2, 10, 3, 3, "#b88848"); rectF(g, 2, 10, 3, 1, "#dfc07a"); // 臂挎编织竹篮
        if (pose === "forage1") {
          pxF(g, 11, 8, top); pxF(g, 12, 7, hand);
          pxF(g, 13, 6, "#dce4ee"); pxF(g, 14, 7, "#dce4ee"); pxF(g, 13, 8, "#aeb8c6"); // 银亮弯镰弧刃
        } else {
          pxF(g, 11, 10, top); pxF(g, 12, 11, hand);
          rectF(g, 13, 12, 2, 1, "#dce4ee"); pxF(g, 3, 9, "#e84a5f"); // 采果入篮
        }
        break;
      }
      case "stumble": {   // 跌倒：侧倾倒地（醉酒踉跄帧）
        if (f) {
          rectF(g, 4, 10, 8, 2, top);
          rectF(g, 3, 12, 9, 2, top);
        } else {
          rectF(g, 3, 10, 9, 4, top);
        }
        pxF(g, 12, 12, hand); pxF(g, 2, 11, top); pxF(g, 2, 12, hand);
        break;
      }
      }
    };
    function skinOfBody() { return hand; }
    const drawVert = () => {   // 正/背视：左右对称 + 对襟中缝细节
      const seam = () => { pxF(g, 8, 9, dark); pxF(g, 8, 10, dark); };
      switch (pose) {
      case "stand": case "walk0": case "walk1": case "walk2": case "walk3": {
        const bob = pose === "walk1" ? -1 : pose === "walk3" ? 1 : 0;
        if (f) { dress(4, 8); fArms(); seam(); }
        else {
          torso(false);
          armSide(4, 9 + (bob < 0 ? 0 : 0), 12 + (bob < 0 ? -1 : 0));
          armSide(11, 9, 12 + (bob > 0 ? -1 : 0));
          seam();
        }
        break;
      }
      case "run0": case "run1": case "run2": case "run3":
        if (f) { dress(4, 8); pxF(g, 4, 9, top); pxF(g, 4, 10, hand); pxF(g, 11, 9, top); pxF(g, 11, 10, hand); seam(); }
        else { torso(true); pxF(g, 3, 10, top); pxF(g, 3, 11, hand); pxF(g, 12, 9, top); pxF(g, 12, 10, hand); seam(); }
        break;
      case "cheer1": case "cheer2": {
        const p1 = pose === "cheer1";
        if (f) dress(4, 8); else torso(false);
        pxF(g, 4, 8, top); pxF(g, 3, p1 ? 6 : 7, hand);
        pxF(g, 11, 8, top); pxF(g, 12, p1 ? 7 : 6, hand);
        seam();
        break;
      }
      case "chat1": case "chat2":
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12);
        if (pose === "chat1") { pxF(g, 11, 8, top); pxF(g, 12, 6, hand); }
        else { rectF(g, 7, 9, 2, 2, hand); }
        break;
      case "read1": case "read2":
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 11); armSide(11, 9, 11);
        rectF(g, 6, 9, 4, 3, "#f5ebd2"); pxF(g, 6, 9, "#4e8a78"); pxF(g, 9, 9, "#d4a24c");
        break;
      case "hammer1": case "hammer2": case "axe1": case "axe2":
      case "hoe1": case "hoe2": case "shovel1": case "shovel2": {
        const up = pose.endsWith("1");
        if (f) dress(4, 8); else torso(false);
        if (up) {
          pxF(g, 4, 8, top); pxF(g, 5, 7, top); pxF(g, 6, 6, top);
          pxF(g, 11, 8, top); pxF(g, 10, 7, top); pxF(g, 9, 6, top);
          rectF(g, 8, 0, 1, 6, H);
          if (pose === "hammer1") rectF(g, 7, 0, 3, 1, "#9aa0a8");
          else if (pose === "axe1") rectF(g, 9, 0, 2, 1, "#c9cdd4");
          else if (pose === "hoe1") rectF(g, 7, 0, 3, 1, "#8a8a92");
          else rectF(g, 7, 0, 3, 2, "#b8a266");
        } else {
          armSide(4, 9, 12); armSide(11, 9, 12);
          rectF(g, 8, 10, 1, 3, H);
          if (pose === "hammer2") rectF(g, 7, 13, 3, 1, "#9aa0a8");
          else if (pose === "axe2") rectF(g, 9, 13, 2, 1, "#c9cdd4");
          else if (pose === "hoe2") rectF(g, 7, 13, 3, 1, "#8a8a92");
          else rectF(g, 7, 12, 3, 2, "#b8a266");
        }
        break;
      }
      case "eat1": case "eat2":
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12); armSide(11, 9, 12);
        if (pose === "eat1") { pxF(g, 6, 8, top); pxF(g, 9, 8, top); rectF(g, 7, 8, 2, 1, hand); }
        break;
      case "fish1": case "fish2":
        if (f) dress(4, 8); else torso(false);
        pxF(g, 4, 9, top); pxF(g, 4, 10, hand); pxF(g, 11, 9, top); pxF(g, 11, 10, hand);
        pxF(g, 4, 8, top); pxF(g, 11, 8, top); pxF(g, 3, 10, hand); pxF(g, 12, 10, hand);
        break;
      case "drink1": case "drink2": {
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12); armSide(11, 9, 12);
        if (pose === "drink1") { pxF(g, 6, 8, top); pxF(g, 9, 8, top); rectF(g, 7, 7, 2, 2, "#c9a86a"); }
        else { rectF(g, 7, 10, 2, 2, "#c9a86a"); }
        break;
      }
      case "brew1": case "brew2":
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12); armSide(11, 9, 12);
        if (pose === "brew1") rectF(g, 7, 9, 1, 4, H);
        else rectF(g, 8, 10, 1, 4, H);
        break;
      default: drawSide(); break;
      }
    };
    if (vw === "side") drawSide(); else drawVert();
    return outlineSprite(cv, "#1a1a26");
  });
}

// ---- pants 层：双腿 rows13-15 各 2px（x5-6 / x9-10）；sleep 无腿层 ----
// f 传 skin：裙下露腿用肤色（pants 参数不用于 f）；缓存键对 f 追加 skin（缓存键=全部视觉输入）
// view："side"（侧面行走）|"vert"（正/背面共用：双腿并立正对镜头）
function agentPantsSprite(pants, poseKey, sex, skin, view) {
  const vw = view === "vert" ? "vert" : "side";
  return sprGet(`p${pants}_${poseKey}_${sex}_${vw}${sex === "f" ? "_" + skin : ""}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    const base = sex === "f" ? skin : pants;
    const boot = sex === "f" ? "#6b442a" : "#4a321f";
    const sole = "#291a10";
    const leg = (x, y0, y1) => {
      if (y1 - y0 >= 2) rectF(g, x, y0, 2, y1 - y0 - 1, base);
      rectF(g, x, y1 - 1, 3, 1, boot);
      rectF(g, x, y1, 3, 1, sole);
    };
    if (vw === "side") {
      switch (poseKey) {
        case "stand": leg(5, 13, 15); leg(9, 13, 15); break;
        case "walk0": leg(5, 13, 15); leg(8, 13, 14); break;
        case "walk1": leg(3, 13, 15); leg(10, 13, 15); break;
        case "walk2": leg(6, 13, 14); leg(9, 13, 15); break;
        case "walk3": leg(4, 13, 15); leg(11, 13, 15); break;
        case "run0":  leg(4, 13, 14); leg(10, 13, 15); break;
        case "run1":  leg(2, 13, 15); leg(11, 12, 14); break;
        case "run2":  leg(5, 13, 15); leg(8, 13, 14); break;
        case "run3":  leg(3, 12, 14); leg(11, 13, 15); break;
        case "dance1": leg(4, 12, 14); leg(10, 13, 15); break;
        case "dance2": leg(4, 13, 15); leg(10, 12, 14); break;
        case "kneel": leg(5, 13, 14); leg(9, 14, 15); break;
        case "fish":  leg(4, 13, 15); leg(10, 13, 15); break;
        case "row":   leg(4, 12, 14); leg(10, 12, 14); break;
        default:      leg(5, 13, 15); leg(9, 13, 15); break;
      }
    } else {
      switch (poseKey) {
        case "stand": case "fish": leg(4, 13, 15); leg(10, 13, 15); break;
        case "walk0": leg(4, 13, 15); leg(10, 13, 15); break;
        case "walk1": leg(4, 12, 14); leg(10, 13, 15); break;
        case "walk2": leg(4, 13, 15); leg(10, 13, 15); break;
        case "walk3": leg(4, 13, 15); leg(10, 12, 14); break;
        case "run0": case "run1": leg(3, 13, 15); leg(11, 12, 14); break;
        case "run2": case "run3": leg(3, 12, 14); leg(11, 13, 15); break;
        case "dance1": leg(3, 12, 14); leg(10, 13, 15); break;
        case "dance2": leg(4, 13, 15); leg(11, 12, 14); break;
        case "kneel": leg(5, 14, 15); leg(9, 14, 15); break;
        case "row":   leg(5, 13, 15); leg(9, 13, 15); break;
        default:      leg(4, 13, 15); leg(10, 13, 15); break;
      }
    }
    return outlineSprite(cv, "#1a1a26");
  });
}

// ---- head 层（v1.1.0 精绘：自然眨眼/欢笑弯眸/温泉浴巾顶帕 + 三阶高光秀发、步摇花钿、草帽竹笠与银髯）----
function agentHeadSprite(skin, style, hairC, sex, native, view, elder, expr) {
  const vw = view === "front" || view === "back" || view === "side" ? view : "front";
  const isElder = !!elder;
  const ex = expr || "";
  const hc = isElder ? "#dfe5ef" : hairC;
  const hHi = isElder ? "#f5f8fc" : shadeHex(hc, 1.25);
  const hDk = isElder ? "#aeb8c8" : shadeHex(hc, 0.74);
  const skDk = shadeHex(skin, 0.88);
  return sprGet(`h${skin}_${style}_${hc}_${sex}_${vw}_${native ? 1 : 0}_${isElder ? 1 : 0}_${ex}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    rectF(g, 6, 2, 4, 1, skin);
    rectF(g, 5, 3, 6, 5, skin);
    rectF(g, 5, 7, 6, 1, skDk);
    rectF(g, 7, 8, 2, 1, skDk);
    const eyeCol = (ex === "blink" || ex === "happy") ? shadeHex(skin, 0.58) : "#181a28";
    if (vw === "front") {
      pxF(g, 4, 5, skDk); pxF(g, 11, 5, skDk);
      pxF(g, 6, 5, eyeCol); pxF(g, 9, 5, eyeCol);
      if (ex === "happy") { pxF(g, 7, 6, "#c85a52"); pxF(g, 8, 6, "#c85a52"); }
      pxF(g, 5, 6, "#eb9890"); pxF(g, 10, 6, "#eb9890");
      pxF(g, 7, 7, shadeHex(skin, 0.76)); pxF(g, 8, 7, shadeHex(skin, 0.78));
      if (isElder && sex !== "f") { rectF(g, 6, 7, 4, 2, "#eef2f8"); pxF(g, 7, 9, "#dce2ec"); }
    } else if (vw === "side") {
      pxF(g, 4, 5, skDk);
      pxF(g, 11, 5, skin); pxF(g, 11, 6, skDk);
      pxF(g, 9, 5, eyeCol);
      pxF(g, 8, 6, "#eb9890");
      if (ex === "happy") pxF(g, 10, 6, "#c85a52");
      if (isElder && sex !== "f") { rectF(g, 9, 7, 3, 2, "#eef2f8"); }
    } else {
      pxF(g, 4, 5, skDk); pxF(g, 11, 5, skDk);
    }
    switch (style) {
      case "long":
        rectF(g, 6, 1, 4, 1, hc); pxF(g, 7, 1, hHi);
        rectF(g, 5, 2, 6, 1, hc); pxF(g, 6, 2, hHi);
        pxF(g, 4, 3, hc); pxF(g, 5, 3, hc); pxF(g, 10, 3, hc); pxF(g, 11, 3, hDk);
        if (vw === "back") {
          rectF(g, 4, 3, 8, 6, hc);
          rectF(g, 6, 3, 3, 2, hHi);
          rectF(g, 5, 8, 6, 2, hDk);
        } else {
          rectF(g, 4, 4, 1, 6, hc); rectF(g, 11, 4, 1, 6, hDk);
          pxF(g, 5, 8, hc); pxF(g, 10, 8, hDk);
        }
        break;
      case "bun":
        rectF(g, 6, 0, 4, 2, hc); pxF(g, 7, 0, hHi);
        rectF(g, 5, 2, 6, 1, hc); pxF(g, 5, 3, hc); pxF(g, 10, 3, hDk);
        if (vw === "back") { rectF(g, 5, 3, 6, 4, hc); pxF(g, 8, 1, "#f0c85a"); }
        else { pxF(g, 9, 1, "#e86a88"); pxF(g, 5, 1, "#f0c85a"); } // 桃花钿与金步摇
        break;
      case "short":
        rectF(g, 6, 1, 4, 1, hc);
        rectF(g, 5, 2, 6, 1, hc); pxF(g, 6, 2, hHi);
        pxF(g, 5, 3, hc); pxF(g, 7, 3, hc); pxF(g, 10, 3, hDk);
        if (vw === "back") rectF(g, 5, 3, 6, 3, hc);
        break;
      case "hat":
        rectF(g, 3, 2, 10, 1, "#e2c158");
        rectF(g, 5, 0, 6, 2, "#d4b046");
        rectF(g, 5, 1, 6, 1, "#c84b3e");                           // 朱红帽带
        pxF(g, 6, 0, "#f2da7e");
        break;
      case "kasa":
        rectF(g, 7, 0, 2, 1, "#cfa86e");
        rectF(g, 5, 1, 6, 1, "#b58f58");
        rectF(g, 3, 2, 10, 1, "#967342");
        pxF(g, 6, 1, "#e4c38a");
        break;
      default: // bald / 束发抹额
        rectF(g, 5, 2, 6, 1, "#46648c");
        pxF(g, 8, 2, "#e8c266");                                   // 武士/匠人额带铜饰
        if (vw === "back") rectF(g, 5, 3, 6, 2, hDk);
        break;
    }
    if (ex === "towel") {
      rectF(g, 5, 0, 6, 2, "#faf6ee");
      rectF(g, 6, 1, 4, 1, "#dce6f2");
    } else if (native) {
      rectF(g, 8, 0, 1, 3, "#f7f3e6"); pxF(g, 8, 0, "#e25b45");
    }
    return outlineSprite(cv, "#1a1a26");
  });
}

// 躺睡侧头：4×4 侧脸 + 后脑发色 2px（与 sleep 横躺身体对位 x0-3 rows9-12）
function agentHeadLieSprite(skin, hairC) {
  return sprGet(`hl${skin}_${hairC}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    rectF(g, 0, 9, 4, 4, skin);
    rectF(g, 0, 9, 2, 4, hairC);
    pxF(g, 2, 10, "#1a1a26");
    return outlineSprite(cv, "#1a1a26");
  });
}

// ---- 背包：8×8 高辨识度立体点阵（v0.18.0 精绘：粮袋/原木捆/精琢石块/铁箍水桶/鲜果篮/红封酒坛/咖啡醇袋/豆袋/海沙袋）----
function agentPackSprite(res) {
  return sprGet(`k${res}`, () => {
    const { cv, g } = sprCtx(8, 8);
    if (res === "food") {
      rectF(g, 1, 2, 6, 5, "#dfc478");
      rectF(g, 1, 2, 2, 4, "#f2dc98");
      rectF(g, 2, 1, 4, 1, "#c24638");
      pxF(g, 3, 0, "#f5d478"); pxF(g, 4, 0, "#e6be58");
      rectF(g, 1, 6, 6, 1, "#b5984e");
    } else if (res === "wood") {
      rectF(g, 1, 2, 6, 5, "#8c5e32");
      rectF(g, 1, 2, 6, 1, "#b27d48");
      rectF(g, 1, 4, 6, 1, "#6e4723");
      rectF(g, 2, 2, 1, 5, "#d6b47c"); rectF(g, 5, 2, 1, 5, "#d6b47c");
      pxF(g, 1, 3, "#e4c28e"); pxF(g, 6, 5, "#e4c28e");
    } else if (res === "stone") {
      rectF(g, 2, 2, 4, 2, "#b8c0cc");
      rectF(g, 1, 3, 6, 4, "#949da8");
      rectF(g, 2, 3, 3, 2, "#d4dce6");
      rectF(g, 1, 6, 6, 1, "#6a727d");
    } else if (res === "water") {
      rectF(g, 1, 2, 6, 5, "#96683a");
      rectF(g, 2, 2, 4, 1, "#6cd8f2"); pxF(g, 3, 2, "#d8f8ff");
      rectF(g, 1, 4, 6, 1, "#56606e"); rectF(g, 1, 6, 6, 1, "#56606e");
      rectF(g, 2, 0, 4, 1, "#6e4c28");
    } else if (res === "juice") {
      rectF(g, 1, 3, 6, 4, "#c49444");
      rectF(g, 1, 5, 6, 1, "#946c2c");
      rectF(g, 2, 1, 2, 2, "#e64848"); pxF(g, 2, 1, "#ff8c8c");
      rectF(g, 4, 1, 2, 2, "#f2a638"); pxF(g, 5, 1, "#ffe078");
      pxF(g, 3, 2, "#58b84c");
    } else if (res === "beer") {
      rectF(g, 2, 2, 4, 5, "#b87c3e");
      rectF(g, 1, 3, 6, 3, "#c88c4a");
      rectF(g, 2, 1, 4, 1, "#d93e30");
      rectF(g, 2, 4, 4, 2, "#f5ebd6"); pxF(g, 3, 4, "#d93e30");
    } else if (res === "coffee") {
      rectF(g, 1, 2, 6, 5, "#5e3d28");
      rectF(g, 2, 1, 4, 1, "#8c5e3c");
      rectF(g, 2, 3, 4, 3, "#e8d6b8");
      pxF(g, 3, 4, "#4a2c18"); pxF(g, 4, 4, "#4a2c18");
    } else if (res === "beans") {
      rectF(g, 1, 2, 6, 5, "#cfa878");
      rectF(g, 2, 1, 4, 1, "#9c3a32");
      pxF(g, 2, 3, "#783622"); pxF(g, 4, 4, "#a6382e"); pxF(g, 5, 3, "#783622"); pxF(g, 3, 5, "#a6382e");
    } else {
      rectF(g, 1, 2, 6, 5, "#e6d496");
      rectF(g, 2, 2, 3, 3, "#f7eab8");
      rectF(g, 2, 1, 4, 1, "#b59e5e");
      rectF(g, 1, 6, 6, 1, "#b59e5e");
    }
    return outlineSprite(cv, "#1a1a26");
  });
}

// ============================================================
// 动物：程序化点阵（透明底 + 深色轮廓），脸朝右
// ============================================================
function bakeCow() {   // 田园花斑耕牛（v0.18.0 精绘）：暖栗缎毛 + 奶油云斑 + 粉红鼻吻 + 弯白牛角 + 颈悬铜铃
  const { cv, g } = sprCtx(24, 16);
  fillEllipseF(g, 10, 7.5, 7.8, 4.1, "#9c623c");
  fillEllipseF(g, 10, 6.2, 6.2, 2.2, "#b8794e");          // 背脊受光亮面
  fillEllipseF(g, 6.5, 6.5, 3.0, 2.1, "#f5eee2");         // 奶白花斑
  fillEllipseF(g, 12.8, 8.2, 2.6, 1.8, "#f5eee2");
  fillEllipseF(g, 10, 10.6, 3.4, 1.3, "#e8b8aa");         // 粉润腹乳
  fillEllipseF(g, 18.5, 6.2, 3.4, 3.0, "#9c623c");        // 圆润牛首
  pxF(g, 18, 4, "#f5eee2");                               // 额心白星
  fillEllipseF(g, 20.6, 7.8, 2.0, 1.6, "#ebafa2");        // 湿润粉鼻吻
  pxF(g, 21, 8, "#8c4a3e");
  pxF(g, 19, 5, "#181412");                               // 温顺黑眸
  rectF(g, 16, 2, 1, 2, "#f7f0dc"); pxF(g, 15, 2, "#e0d2b4"); // 弯角
  rectF(g, 20, 2, 1, 2, "#f7f0dc");
  pxF(g, 16, 9, "#f2c44e");                               // 牧牛金铜铃
  for (const lx of [4, 8, 12, 15]) {
    rectF(g, lx, 11, 2, 3, "#825030");
    rectF(g, lx, 14, 2, 1, "#f0e8dc");
    rectF(g, lx, 15, 2, 1, "#362417");
  }
  rectF(g, 1, 6, 1, 4, "#78482a"); pxF(g, 1, 10, "#f5eee2"); // 尾穗
  return outlineSprite(cv, "#261810");
}
function bakeGoat() {  // 云绒山羊（v0.18.0 精绘）：蓬松奶白绒毛 + 琥珀弯月角 + 山羊白髯 + 四蹄补齐
  const { cv, g } = sprCtx(22, 14);
  fillEllipseF(g, 9.2, 6.6, 6.8, 3.7, "#ede7dc");
  fillEllipseF(g, 8.8, 5.6, 5.4, 2.3, "#fcf9f2");         // 蓬松云朵背绒
  fillEllipseF(g, 16.5, 4.8, 3.0, 2.5, "#dfd7c8");        // 山羊头
  fillEllipseF(g, 19.2, 5.6, 1.6, 1.2, "#c8beb0");        // 鼻吻
  pxF(g, 17.5, 4.2, "#1c1814");
  rectF(g, 14, 1, 2, 2, "#c9a66b"); pxF(g, 13, 2, "#a8844c"); // 后弯盘角
  rectF(g, 17, 1, 1, 2, "#dec088");
  rectF(g, 18, 7, 1, 2, "#f7f3eb");                       // 飘逸山羊胡
  fillEllipseF(g, 2, 5, 1.5, 1.2, "#fcf9f2");             // 翘短尾
  for (const lx of [4, 7, 11, 14]) {
    rectF(g, lx, 9, 1.6, 3.5, "#d4cbbd");
    rectF(g, lx, 12.5, 1.6, 1, "#3d3730");
  }
  return outlineSprite(cv, "#423b34");
}
function bakeDeer() {  // 呦呦梅花鹿（v0.18.0 精绘）：琥珀枣红缎毛 + 背部梅花白斑 + 雪白胸腹 + 分叉珊瑚鹿角
  const { cv, g } = sprCtx(22, 16);
  fillEllipseF(g, 9, 8.4, 6.8, 3.3, "#c27838");
  fillEllipseF(g, 9.5, 9.8, 5.2, 1.4, "#f6ecdc");         // 雪白胸腹
  pxF(g, 6, 7, "#fff7eb"); pxF(g, 8, 8, "#fff7eb"); pxF(g, 10, 7, "#fff7eb"); pxF(g, 12, 8, "#fff7eb"); // 梅花白斑
  rectF(g, 13.5, 4.2, 2.8, 5, "#c27838");
  rectF(g, 15.2, 5, 1, 4.5, "#f6ecdc");                   // 白颈前线
  fillEllipseF(g, 16.5, 3.6, 2.8, 2.1, "#cf8442");
  pxF(g, 17, 3, "#181210"); pxF(g, 19, 4, "#4a2c18");     // 灵眸与黑鼻尖
  rectF(g, 14, 0, 1, 3, "#784c26"); pxF(g, 13, 0, "#966234"); pxF(g, 15, 1, "#966234"); // 分叉鹿角
  rectF(g, 17, 0, 1, 2, "#784c26"); pxF(g, 18, 0, "#966234");
  fillEllipseF(g, 2, 7, 1.4, 1.3, "#fff8ee");             // 绒白短尾
  for (const lx of [4, 7, 11, 14]) {
    rectF(g, lx, 11, 1.3, 4, "#9e5e28");
    pxF(g, lx, 15, "#3b2412");
  }
  return outlineSprite(cv, "#3b2210");
}
function bakeBoar() {  // 林莽野猪（v0.18.0 精绘）：深褐刚毛背鬃 + 暖棕肩腹 + 上挑象牙白獠牙 + 粉褐拱鼻
  const { cv, g } = sprCtx(22, 14);
  fillEllipseF(g, 9.5, 7.4, 7.6, 4.3, "#664830");
  fillEllipseF(g, 9, 5.4, 6.2, 2.0, "#4a3220");           // 深色硬鬃背脊
  for (let sx = 4; sx <= 13; sx += 2) pxF(g, sx, 3, "#382416"); // 竖立背鬃刺
  fillEllipseF(g, 16.2, 7.4, 3.8, 3.2, "#5c402a");
  fillEllipseF(g, 19.8, 8.2, 1.6, 1.5, "#b87c6a");        // 粉褐圆拱鼻
  pxF(g, 18.5, 9.2, "#faf4e6"); pxF(g, 19.2, 8.5, "#fffdf7"); // 弯弯白獠牙
  pxF(g, 17, 6, "#14100c");
  for (const lx of [4, 8, 12, 15]) {
    rectF(g, lx, 11, 2, 2, "#47301e");
    pxF(g, lx, 13, "#24160c");
  }
  pxF(g, 1, 6, "#4a3220");
  return outlineSprite(cv, "#22160c");
}
function bakeWolf() {  // 银背苍狼（v0.18.0 精绘）：苍青深灰披肩 + 霜白颌胸 + 凛冽琥珀金瞳 + 双色蓬松狼尾
  const { cv, g } = sprCtx(24, 14);
  fillEllipseF(g, 10.5, 7.2, 7.8, 3.4, "#6d7585");
  fillEllipseF(g, 10, 5.6, 6.6, 1.8, "#4e5564");          // 苍黑狼背披毛
  fillEllipseF(g, 12.5, 8.6, 5.2, 1.6, "#cfd6e2");        // 霜白胸腹
  fillEllipseF(g, 18, 5.2, 3.2, 2.6, "#6d7585");
  rectF(g, 20, 5.2, 3, 1.8, "#565e6e");
  rectF(g, 20, 6.4, 2.5, 1, "#dce2ec");                   // 霜白下颌
  rectF(g, 16, 1.5, 1.4, 2.5, "#474e5c"); rectF(g, 19, 1.5, 1.4, 2.5, "#474e5c"); // 警觉尖耳
  pxF(g, 19, 4.5, "#ffcf48");                             // 琥珀狼瞳
  fillEllipseF(g, 2.4, 6.4, 2.8, 1.8, "#586070");
  pxF(g, 1, 7, "#dce2ec");
  for (const lx of [5, 8.5, 13, 16.5]) {
    rectF(g, lx, 10, 1.6, 3, "#8992a2");
    pxF(g, lx, 13, "#353b47");
  }
  return outlineSprite(cv, "#242833");
}
function bakeDog() {   // 忠犬阿黄（v0.18.0 精绘）：暖金柴犬毛色 + 奶油白胸颊 + 卷翘金钱尾 + 朱红金铃项圈 + 四爪补齐
  const { cv, g } = sprCtx(18, 13);
  fillEllipseF(g, 8.2, 7.2, 5.6, 2.9, "#d98c3e");
  fillEllipseF(g, 8.8, 8.4, 4.2, 1.4, "#faf0dc");         // 奶油白肚皮
  fillEllipseF(g, 13.2, 4.6, 2.9, 2.6, "#e29646");        // 圆头
  fillEllipseF(g, 14.8, 5.4, 1.8, 1.4, "#fff6e6");        // 白脸颊与吻部
  rectF(g, 11.5, 1.5, 1.3, 2, "#b86e28"); rectF(g, 14, 1.5, 1.3, 2, "#b86e28"); // 立耳
  pxF(g, 14, 4, "#181412"); pxF(g, 16, 5, "#241c18");     // 黑亮眼鼻
  fillEllipseF(g, 3, 4.6, 1.8, 1.8, "#e29646"); pxF(g, 3, 4, "#faf0dc"); // 卷翘柴犬尾
  rectF(g, 11, 6, 1.6, 2, "#d63830"); pxF(g, 12, 7.5, "#ffd858"); // 朱红项圈与金铃铛
  for (const lx of [4.5, 7, 10, 12.5]) {
    rectF(g, lx, 9.5, 1.4, 2.5, "#c97d32");
    pxF(g, lx, 12, "#faf0dc");
  }
  return outlineSprite(cv, "#3d2412");
}
function bakeTurtle() { // 碧甲灵龟（v0.18.0 精绘）：六角翡翠背甲纹 + 金色甲缘 + 斑纹四鳍
  const { cv, g } = sprCtx(14, 11);
  fillEllipseF(g, 6.2, 5.8, 5.0, 3.6, "#356e4c");
  fillEllipseF(g, 6.2, 5.2, 3.6, 2.3, "#4e9468");
  pxF(g, 5, 5, "#82cca0"); pxF(g, 7, 5, "#82cca0"); pxF(g, 6, 4, "#275238"); // 六角龟甲纹
  rectF(g, 1.5, 8.2, 9.5, 1.2, "#c8a85c");                // 金色腹甲缘
  fillEllipseF(g, 11.5, 5.6, 1.9, 1.6, "#68ab7e");
  pxF(g, 12, 5, "#121a14");
  rectF(g, 2.5, 9.2, 2.2, 1.4, "#4e9468"); rectF(g, 8.8, 9.2, 2.4, 1.4, "#4e9468");
  return outlineSprite(cv, "#193624");
}
function bakeWhale() { // 沧海蓝鲸（v0.18.0 精绘）：深海靛蓝穹背 + 银蓝腹褶长纹 + 水光星斑 + 修长胸鳍尾叶
  const { cv, g } = sprCtx(36, 18);
  fillEllipseF(g, 20, 8.8, 13.2, 5.8, "#24496e");
  fillEllipseF(g, 20, 6.2, 10.5, 2.4, "#366899");         // 背脊海天受光带
  fillEllipseF(g, 21.5, 12.2, 10.2, 2.8, "#8ab8d8");      // 银白腹褶区
  for (let vy = 11; vy <= 13; vy += 2) rectF(g, 15, vy, 13, 1, "#5c8cb2"); // 须鲸腹褶纹
  pxF(g, 15, 7, "#6ea4cf"); pxF(g, 19, 8, "#7eb6e0"); pxF(g, 24, 7, "#6ea4cf");
  rectF(g, 5.5, 8, 4.5, 3, "#24496e");
  fillEllipseF(g, 2.8, 5.8, 3.4, 2.3, "#2e5a85");
  fillEllipseF(g, 2.8, 12.2, 3.4, 2.3, "#1d3b59");
  fillEllipseF(g, 23.5, 13.5, 3.4, 1.5, "#1c3957");
  pxF(g, 29, 7.5, "#eaf6ff"); pxF(g, 28, 7.5, "#102030");
  rectF(g, 27, 10.5, 6, 1, "#18324c");
  return outlineSprite(cv, "#0f2033");
}
function bakeFish() {  // 银鳞游鱼（v0.18.0 精绘）：宝蓝背脊 + 银白鱼腹 + 分叉小尾
  const { cv, g } = sprCtx(7, 5);
  rectF(g, 2, 1, 4, 3, "#5da6d8");
  rectF(g, 2, 3, 4, 1, "#cbe8fa");
  pxF(g, 0, 1, "#4688b8"); pxF(g, 1, 2, "#4688b8"); pxF(g, 0, 3, "#4688b8");
  pxF(g, 5, 1, "#0c2236");
  return cv;
}
function bakeBird(frame, view) { // 掠海飞燕/海鸥（v0.18.0 精绘）：洁白羽腹 + 苍青翼尖两帧扑翼
  if (view === "front" || view === "back") {
    const rows = frame
      ? ["..........", "...h..h...", "....bb....", ".tww..wwt.", "..t....t.."]
      : ["..........", "..t....t..", ".tww..wwt.", "....bb....", "...h..h..."];
    return bakeArt(10, 5, rows, { w: "#dce6f2", t: "#43536b", b: "#eef4fc", h: "#60728c" }, 1);
  }
  const rows = frame
    ? ["..........", "....bh....", "...wbbk...", "..ww..ww..", ".t......t."]
    : ["..........", ".t......t.", "..ww..ww..", "...wbbk...", "....bh...."];
  return bakeArt(10, 5, rows, { w: "#dce6f2", t: "#43536b", b: "#f4f8ff", h: "#60728c", k: "#e6a23c" }, 1);
}

// ---- 野生珍兽侧视图（v0.18.0 全套立体精绘，头朝右与全游戏约定一致）----
function bakeRabbit() { // 雪绒玉兔：奶白绒毛 + 粉嫩长耳内廓 + 绒球尾
  const { cv, g } = sprCtx(11, 11);
  fillEllipseF(g, 4.6, 7.2, 3.5, 2.5, "#f5efe6");
  fillEllipseF(g, 4.4, 6.4, 2.4, 1.4, "#ffffff");
  fillEllipseF(g, 7.8, 5.2, 2.3, 2.0, "#f7f2ea");
  rectF(g, 6.2, 1, 1.2, 3.2, "#f0e6da"); pxF(g, 6.5, 2, "#f29cb0"); // 粉嫩兔耳
  rectF(g, 8.2, 1, 1.2, 3.2, "#f5efe6"); pxF(g, 8.5, 2, "#f29cb0");
  pxF(g, 8.6, 4.8, "#c9384e");                            // 红宝石兔眸
  fillEllipseF(g, 1.3, 6.8, 1.5, 1.4, "#ffffff");
  rectF(g, 3.2, 9.2, 1.5, 1.5, "#dfd4c6"); rectF(g, 6.5, 9.2, 1.5, 1.5, "#dfd4c6");
  return outlineSprite(cv, "#5c4c40");
}
function bakeFox() {    // 林间赤狐：火红皮毛 + 雪白胸领与白尖蓬尾 + 乌黑小靴
  const { cv, g } = sprCtx(20, 12);
  fillEllipseF(g, 3.0, 5.4, 3.4, 1.8, "#e26824");
  fillEllipseF(g, 1.2, 5.2, 1.5, 1.3, "#fcf8f0");         // 雪白狐尾尖
  fillEllipseF(g, 9.5, 7.0, 6.0, 2.9, "#e87228");
  fillEllipseF(g, 9.5, 6.0, 4.6, 1.5, "#fa9242");
  fillEllipseF(g, 12.5, 8.0, 3.2, 1.3, "#faf4ea");        // 雪白胸领
  fillEllipseF(g, 15.2, 4.8, 2.9, 2.3, "#ea762c");
  fillEllipseF(g, 18.0, 5.6, 1.8, 1.1, "#fcf6ec");
  pxF(g, 19.2, 5.2, "#1c1614"); pxF(g, 16.2, 4.2, "#1c1614");
  rectF(g, 13.5, 1.2, 1.2, 2.2, "#362016"); rectF(g, 16, 1.2, 1.2, 2.2, "#362016");
  for (const lx of [5.5, 8, 12, 14.2]) {
    rectF(g, lx, 9, 1.2, 2, "#2b1d16");                   // 乌黑狐足小靴
  }
  return outlineSprite(cv, "#4d220e");
}
function bakeBear() {   // 苍山棕熊：厚实肩峰 + 深浅双层棕毛 + 浅褐鼻吻与利爪
  const { cv, g } = sprCtx(26, 17);
  fillEllipseF(g, 11, 9.2, 8.8, 5.0, "#6e472b");
  fillEllipseF(g, 13.5, 6.4, 4.8, 2.8, "#875a38");        // 隆起肩峰受光面
  fillEllipseF(g, 10, 11.2, 6.5, 2.2, "#52331e");
  fillEllipseF(g, 19.4, 7.0, 3.8, 3.4, "#784e30");
  fillEllipseF(g, 22.4, 8.2, 2.0, 1.6, "#cfa882");        // 浅褐熊吻
  pxF(g, 23.5, 7.6, "#1c1410"); pxF(g, 20.5, 6.0, "#14100c");
  fillEllipseF(g, 17, 3.6, 1.4, 1.4, "#52331e"); fillEllipseF(g, 20.5, 3.6, 1.4, 1.4, "#52331e");
  for (const lx of [4.5, 8.5, 13.5, 17]) {
    rectF(g, lx, 12.5, 2.4, 3.5, "#543520");
    pxF(g, lx + 2, 15.5, "#d8cbb8");                      // 熊爪
  }
  return outlineSprite(cv, "#26170d");
}
function bakeHorse() {  // 追风枣红骏马：油亮枣红肌理 + 乌黑飘鬃长尾 + 额心白星与踏雪四蹄
  const { cv, g } = sprCtx(24, 17);
  fillEllipseF(g, 2.2, 7.8, 2.2, 3.0, "#2e1d14");         // 飘逸黑马尾
  fillEllipseF(g, 10.2, 8.2, 7.6, 3.6, "#9e582f");
  fillEllipseF(g, 10.2, 6.8, 5.8, 1.8, "#bf7140");        // 马背油亮高光
  rectF(g, 15.5, 3.5, 3.0, 5.2, "#9e582f");
  rectF(g, 14.2, 2.2, 1.8, 5.2, "#2e1d14");               // 乌黑颈鬃
  fillEllipseF(g, 19.0, 3.4, 3.2, 2.1, "#a86034");
  rectF(g, 20.8, 3.6, 2.2, 1.6, "#784120");
  pxF(g, 21.5, 3.2, "#f5eee4");                           // 额鼻白流星纹
  pxF(g, 19.2, 2.8, "#14100e");
  rectF(g, 17, 0.8, 1, 2, "#784120"); rectF(g, 18.8, 0.8, 1, 2, "#9e582f");
  for (const lx of [4.5, 8, 13, 16.5]) {
    rectF(g, lx, 11, 1.6, 4.2, "#824623");
    rectF(g, lx, 15, 1.6, 1, "#f2ece2");                  // 踏雪白袜
    pxF(g, lx, 16, "#241710");
  }
  return outlineSprite(cv, "#29170d");
}
function bakeUnicorn() {   // 圣洁独角兽（v1.0.1 / v0.19.1 高精重绘）：流线骏马解剖 + 螺旋鎏金圣角 + 幻彩流云鬃尾
  const { cv, g } = sprCtx(28, 22);
  // 幻彩流云长尾（三色渐变飘带）
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const tx = 6.2 - t * 4.6;
    const ty = 10.2 + Math.sin(t * 3.4) * 1.6 + t * 2.2;
    const r = 1.65 * (1 - t * 0.55);
    fillEllipseF(g, tx, ty, r, r * 0.9, t < 0.42 ? "#e5beff" : t < 0.76 ? "#9edbff" : "#ffd6ef");
  }
  // 后侧远端双腿（深一阶珠光紫灰立体层次）
  rectF(g, 8.2, 14, 1.6, 5.5, "#d9d0ec"); rectF(g, 8, 19.5, 1.8, 1.2, "#d8b448");
  rectF(g, 16.4, 14, 1.6, 5.5, "#d9d0ec"); rectF(g, 16.2, 19.5, 1.8, 1.2, "#d8b448");
  // 流线骏马躯干（胸腔饱满、腰腹微收、臀线圆润）
  fillEllipseF(g, 11.2, 11.6, 4.6, 3.3, "#f7f4ff");
  fillEllipseF(g, 15.8, 11.2, 4.2, 3.5, "#fcfbff");
  fillEllipseF(g, 13.5, 12.8, 5.8, 1.7, "#e8e0f8");        // 腹部柔影
  fillEllipseF(g, 13.8, 9.6, 5.2, 1.3, "#ffffff");         // 背脊圣洁高光
  // 修长天鹅弧度马颈与彩虹流鬃
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const nx = 17.8 + t * 2.6;
    const ny = 10.2 - t * 5.0;
    fillEllipseF(g, nx, ny, 2.2 - t * 0.45, 1.8, "#faf8ff");
    // 颈后飘逸虹彩鬃毛
    fillEllipseF(g, nx - 2.1 - Math.sin(t * 4) * 0.6, ny + 0.3, 1.4, 1.1, (i % 3 === 0) ? "#9ad8ff" : (i % 2 === 0) ? "#e2b8ff" : "#ffc8ea");
  }
  // 精致马首与修长吻部
  fillEllipseF(g, 21.2, 4.8, 2.5, 2.0, "#ffffff");
  fillEllipseF(g, 23.8, 5.5, 2.0, 1.35, "#f3edfc");
  pxF(g, 25.0, 5.4, "#c9bce6");                            // 鼻翼
  rectF(g, 19.5, 2.2, 1.1, 2.0, "#faf8ff"); pxF(g, 20.8, 2.4, "#ebd8ff"); // 竖立双耳
  pxF(g, 21.8, 4.4, "#2f6fd6"); pxF(g, 21.5, 4.1, "#b8e6ff");             // 琉璃蓝眸与高光
  // 螺旋鎏金圣角（斜向前上方熠熠生辉）
  for (let k = 0; k < 5; k++) {
    pxF(g, 22.4 + k * 0.85, 3.1 - k * 0.72, k % 2 === 0 ? "#ffe066" : "#fff9c8");
  }
  pxF(g, 26.2, 0.2, "#ffffff");
  // 前侧近端修长四肢与鎏金圣蹄
  rectF(g, 6.4, 14, 1.8, 5.6, "#f5f0ff"); rectF(g, 6.2, 19.5, 2.0, 1.3, "#f4d45e");
  rectF(g, 18.2, 13.8, 1.8, 5.8, "#f5f0ff"); rectF(g, 18.0, 19.5, 2.0, 1.3, "#f4d45e");
  return outlineSprite(cv, "#6a5d8a");
}

// v1.1.0 四相奔腾骑手精灵（20×26 高精枣红骏马 + 飞扬朱红披风骑手 + 四帧交替驰骋马蹄）
function bakeRiderSide(frame) {
  const f = (frame || 0) & 3;
  const { cv, g } = sprCtx(20, 26);
  const bob = (f === 1 || f === 2) ? -1 : 0;
  fillEllipseF(g, 2.2, 16.5 + (f & 1 ? -0.6 : 0.4), 2.2, 2.8, "#2b1a11"); // 随风飞扬长马尾
  const legSets = [
    [[14, 25], [16, 23], [6, 25], [3, 24]],
    [[15, 23], [17, 22], [5, 24], [2, 22]],
    [[12, 25], [14, 24], [7, 25], [5, 23]],
    [[11, 24], [13, 25], [6, 23], [4, 25]],
  ];
  for (const [lx, hy] of legSets[f]) {
    rectF(g, lx, 19 + bob, 2, Math.max(2, hy - (19 + bob)), "#824623");
    rectF(g, lx, hy - 1, 2, 1, "#f2ece2");
    rectF(g, lx, hy, 2, 1, "#241710");
  }
  fillEllipseF(g, 9.5, 17.5 + bob, 6.4, 3.3, "#9e582f");
  fillEllipseF(g, 9.5, 16.0 + bob, 4.8, 1.6, "#c47644");
  rectF(g, 7, 14.5 + bob, 5, 2.2, "#5c361c"); pxF(g, 9, 15 + bob, "#f0c65e");
  rectF(g, 13, 12 + bob, 2.6, 5.5, "#9e582f");
  rectF(g, 12.2, 10.5 + bob, 1.5, 4.8, "#2b1a11");
  fillEllipseF(g, 16.2, 10.8 + bob, 2.8, 1.9, "#aa6236");
  rectF(g, 17, 11 + bob, 2, 1.5, "#784120"); pxF(g, 18, 10.5 + bob, "#f5eee4");
  pxF(g, 16, 10.2 + bob, "#14100e");
  // 飞扬朱红披风 + 立领劲装骑手
  rectF(g, 4 - (f & 1), 8 + bob, 4, 3, "#cf4236"); pxF(g, 3 - (f & 1), 9 + bob, "#eb5e4e");
  rectF(g, 8, 12.5 + bob, 4, 2, "#394b6e");
  rectF(g, 10.5, 14 + bob, 2, 3.5, "#394b6e"); pxF(g, 11, 17 + bob, "#f5ce66");
  rectF(g, 8, 7 + bob, 3.5, 5.5, "#d96444");
  pxF(g, 9.5, 7 + bob, "#f7efe0");
  rectF(g, 8, 11 + bob, 3.5, 1, "#4e331c");
  rectF(g, 11.5, 8.5 + bob, 2, 1.4, "#f4dcb8");
  rectF(g, 13, 9.5 + bob, 3, 1, "#5c3a1e");
  rectF(g, 8.5, 3.5 + bob, 3, 3.2, "#f4dcb8");
  rectF(g, 8, 2.5 + bob, 3.8, 1.5, "#261d16"); pxF(g, 10.5, 4.5 + bob, "#181a28");
  return outlineSprite(cv, "#24160c");
}
function riderSprite(frame) {
  const f = (frame || 0) & 3;
  return sprGet(`riderV11_${f}`, () => bakeRiderSide(f));
}
function bakePenguin() { // 帝企鹅（v0.18.0 精绘）：墨蓝燕尾羽背 + 雪白圆腹 + 鹅黄金领斑与橙喙
  const { cv, g } = sprCtx(11, 13);
  fillEllipseF(g, 5, 7.6, 3.7, 4.7, "#253042");
  fillEllipseF(g, 5.8, 8.5, 2.3, 3.3, "#f5f9fc");
  fillEllipseF(g, 5.5, 2.8, 2.4, 2.1, "#1d2636");
  pxF(g, 5.5, 4.4, "#ffb838"); pxF(g, 6.5, 4.4, "#ffe066"); // 帝企鹅金黄颈斑
  pxF(g, 6.5, 2.3, "#ffffff"); pxF(g, 6.8, 2.3, "#10141c");
  rectF(g, 7.6, 2.8, 2.2, 1.1, "#f29c2b");
  rectF(g, 2.0, 5.8, 1.3, 3.4, "#1a2230"); rectF(g, 7.4, 5.8, 1.2, 3.2, "#324056");
  rectF(g, 3.4, 12, 1.6, 1, "#f29c2b"); rectF(g, 6.0, 12, 1.6, 1, "#f29c2b");
  return outlineSprite(cv, "#111722");
}
function bakeCrab() {    // 金螯红蟹（v0.18.0 精绘）：朱红凹凸蟹壳 + 亮橙金尖巨螯 + 分节步足
  const { cv, g } = sprCtx(13, 9);
  fillEllipseF(g, 6.5, 4.6, 4.1, 2.7, "#d94e34");
  fillEllipseF(g, 6.2, 4.0, 2.6, 1.4, "#f2744e");
  pxF(g, 8.6, 2.6, "#111111"); pxF(g, 10.0, 3.2, "#111111");
  fillEllipseF(g, 1.6, 2.0, 1.7, 1.2, "#c23b26"); fillEllipseF(g, 1.6, 7.0, 1.7, 1.2, "#c23b26");
  fillEllipseF(g, 11.4, 1.8, 1.8, 1.3, "#e8623c"); pxF(g, 12, 1.5, "#ffd278");
  fillEllipseF(g, 11.4, 7.2, 1.8, 1.3, "#e8623c"); pxF(g, 12, 7.2, "#ffd278");
  for (const lx of [4, 6.5, 9]) { pxF(g, lx, 8, "#b83a24"); pxF(g, lx, 1, "#b83a24"); }
  return outlineSprite(cv, "#661e12");
}
function bakeDolphin() { // 碧海宽吻海豚（v0.18.0 精绘）：天青流线弧背 + 珍珠白腹 + 高光水纹
  const { cv, g } = sprCtx(24, 12);
  fillEllipseF(g, 12, 6, 8.8, 3.3, "#568eb8");
  fillEllipseF(g, 12, 4.6, 6.8, 1.5, "#7cb6de");
  fillEllipseF(g, 13.2, 7.6, 6.4, 1.5, "#e4f2fa");        // 珍珠白腹
  fillEllipseF(g, 19, 5.6, 3.5, 2.5, "#669ec8");
  rectF(g, 21.8, 5.4, 2.2, 1.3, "#7cb6de");
  pxF(g, 20, 4.6, "#101a26");
  fillEllipseF(g, 10.2, 2.4, 2.8, 1.6, "#43769e");
  fillEllipseF(g, 13, 9.4, 2.4, 1.3, "#43769e");
  rectF(g, 2.2, 4.8, 3, 2.6, "#568eb8");
  fillEllipseF(g, 1.5, 3.8, 1.6, 2.0, "#43769e");
  fillEllipseF(g, 1.5, 8.4, 1.6, 2.0, "#43769e");
  return outlineSprite(cv, "#244663");
}
function bakeShark() {   // 远洋大白鲨（v0.18.0 精绘）：钢青背甲 + 雪白下腹反荫蔽 + 三道鳃裂 + 镰刀高背鳍
  const { cv, g } = sprCtx(30, 14);
  fillEllipseF(g, 15, 7, 11.8, 3.9, "#526478");
  fillEllipseF(g, 15, 5.4, 9.2, 1.6, "#6b8096");
  fillEllipseF(g, 16.5, 9.2, 9.2, 1.8, "#e2eaf2");        // 鲨腹亮白反荫蔽
  fillEllipseF(g, 24.2, 6.8, 4.4, 3.0, "#5a6d82");
  rectF(g, 26.8, 6.0, 3.0, 1.6, "#75899e");
  rectF(g, 23, 8.6, 4.5, 1.4, "#eef4fa");
  pxF(g, 25.5, 5.6, "#0e141c");
  pxF(g, 20, 6.5, "#33404f"); pxF(g, 21.2, 6.5, "#33404f"); pxF(g, 22.4, 6.5, "#33404f"); // 三道鳃裂
  fillEllipseF(g, 14, 2.1, 3.2, 2.2, "#3f4f61");
  fillEllipseF(g, 14.5, 11.5, 2.8, 1.4, "#3f4f61");
  rectF(g, 3, 5.2, 4, 3.6, "#526478");
  fillEllipseF(g, 2, 3.4, 2.0, 2.5, "#3f4f61");
  fillEllipseF(g, 2, 10.6, 2.0, 2.3, "#3f4f61");
  return outlineSprite(cv, "#202b38");
}
function bakeMermaid() {   // 沧海鲛人（v1.0.1 / v0.19.1 高精重绘）：海星珠冠 + 绯金流波秀发 + S形翡翠幻彩鳞尾与轻纱尾鳍
  const { cv, g } = sprCtx(26, 20);
  // 绯金波浪长发垂落腰际
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    fillEllipseF(g, 15.2 - t * 4.5, 4.4 + t * 4.2 + Math.sin(t * 4) * 0.6, 2.4 - t * 0.6, 1.6, t < 0.5 ? "#ee7844" : "#ff9e5e");
  }
  // S 形蜿蜒翡翠鱼尾（连续渐变鳞片，绝无球节断层）
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const tx = 15.2 - t * 9.8;
    const ty = 11.4 + Math.sin(t * 3.5) * 2.2 + t * 1.4;
    const r = 2.5 * (1 - t * 0.58) + 0.45;
    fillEllipseF(g, tx, ty + 0.4, r, r * 0.78, "#1c8c76");
    fillEllipseF(g, tx, ty - 0.25, r * 0.85, r * 0.58, "#38cca8");
    if (i % 4 === 2 && t < 0.82) pxF(g, Math.round(tx), Math.round(ty - 0.3), "#a8fff0"); // 幻彩珠鳞闪光
  }
  // 轻纱分叉燕尾蝶鳍（上下双叶飘逸半透质感）
  for (let k = 0; k <= 8; k++) {
    const u = k / 8;
    fillEllipseF(g, 5.2 - u * 3.4, 12.6 - u * 3.2, 1.5 - u * 0.5, 1.1, u > 0.55 ? "#aefcf0" : "#54e2c6");
    fillEllipseF(g, 5.2 - u * 3.6, 13.4 + u * 3.4, 1.5 - u * 0.5, 1.1, u > 0.55 ? "#aefcf0" : "#40c9ae");
  }
  // 鲛人纤细腰身与贝壳宝衣
  fillEllipseF(g, 16.4, 9.2, 2.3, 2.8, "#f7dac0");
  rectF(g, 15.2, 7.6, 3.2, 1.6, "#6edcf2"); pxF(g, 16.8, 8.0, "#ffffff"); // 碧蓝贝衣与珍珠扣
  pxF(g, 15.0, 10.8, "#ffd86b"); pxF(g, 16.4, 11.0, "#7ef8e4");           // 腰间鲛珠佩带
  // 鲛人面庞、海星宝冠与捧珠双臂
  fillEllipseF(g, 17.0, 4.4, 2.5, 2.4, "#fae0c8");
  fillEllipseF(g, 16.2, 2.4, 2.6, 1.2, "#f07e48");
  pxF(g, 17.2, 1.8, "#ffe678"); pxF(g, 16.2, 2.1, "#fff8c8");             // 鎏金海星珍珠冠
  pxF(g, 18.2, 4.2, "#1c324e"); pxF(g, 17.8, 5.2, "#f2948c");             // 明眸与浅绯腮红
  // 前伸纤手捧沧海夜明珠
  rectF(g, 18.4, 7.6, 3.0, 1.2, "#f7dac0");
  fillEllipseF(g, 22.4, 7.4, 1.5, 1.5, "#8ef6ff");
  pxF(g, 22.2, 7.1, "#ffffff");
  return outlineSprite(cv, "#14473e");
}
function bakeKoi() {      // 大正三色锦鲤（v0.18.0 精绘）：羊脂白玉身 + 绯红丹顶云斑 + 墨点金鳍
  const { cv, g } = sprCtx(13, 7);
  fillEllipseF(g, 7.4, 3.5, 4.4, 2.3, "#faf6ee");
  fillEllipseF(g, 6.2, 2.6, 1.8, 1.2, "#e63e30");
  fillEllipseF(g, 9.5, 3.2, 1.3, 1.0, "#e63e30");
  pxF(g, 7.6, 4.0, "#24262e");                            // 大正墨斑
  fillEllipseF(g, 1.6, 2.5, 1.8, 1.1, "#ff9f38");
  fillEllipseF(g, 1.6, 4.5, 1.8, 1.1, "#ffd066");
  pxF(g, 10.6, 2.6, "#101820");
  rectF(g, 8, 5.2, 1.6, 1, "#ff9f38");
  return outlineSprite(cv, "#7d3e1c");
}
function bakeMoonfish() { // 沧溟月光鱼（v0.18.0 精绘）：琉璃冰蓝鳞 + 新月荧光金鳍 + 星芒亮斑
  const { cv, g } = sprCtx(13, 7);
  fillEllipseF(g, 7.4, 3.5, 4.4, 2.3, "#66a8eb");
  fillEllipseF(g, 7.4, 3.5, 2.7, 1.3, "#dcf6ff");
  fillEllipseF(g, 1.6, 2.3, 1.8, 1.2, "#8ce8ff");
  fillEllipseF(g, 1.6, 4.7, 1.8, 1.2, "#5282cf");
  pxF(g, 10.6, 2.6, "#0d1a33");
  pxF(g, 5, 1, "#fff6b8"); pxF(g, 8, 5.4, "#9ef6ff"); pxF(g, 7, 3, "#ffffff");
  return outlineSprite(cv, "#284678");
}

// ---- v0.15.0 新增野生珍兽与山海神兽侧视烘焙 ----
function bakePanda() {   // 食铁兽（大熊猫）：圆滚白躯 + 黑肩鞍黑耳黑眼圈
  const { cv, g } = sprCtx(22, 15);
  fillEllipseF(g, 10, 8, 7.2, 4.6, "#f4f2ee");
  rectF(g, 11, 4, 4, 7, "#24262e");                        // 黑色肩带
  fillEllipseF(g, 17, 6.5, 3.8, 3.4, "#f6f4f0");           // 圆头
  fillEllipseF(g, 15.5, 3, 1.4, 1.4, "#20222a"); fillEllipseF(g, 19, 3, 1.4, 1.4, "#20222a"); // 圆黑耳
  rectF(g, 18, 5, 2, 2, "#20222a"); pxF(g, 19, 5, "#ffffff"); // 黑眼圈与亮瞳
  pxF(g, 20.5, 7, "#20222a");
  fillEllipseF(g, 2.5, 8, 1.4, 1.4, "#f0ede8");
  for (const lx of [5, 8, 12, 15]) rectF(g, lx, 11, 2.4, 3, "#20222a");
  return outlineSprite(cv, "#181a22");
}
function bakeAlpaca() {  // 羊驼：蓬松云绒 + 修长脖颈 + 呆萌竖耳
  const { cv, g } = sprCtx(20, 18);
  fillEllipseF(g, 9, 10, 6.6, 3.8, "#f5ead6");
  fillEllipseF(g, 8, 9, 5.2, 2.6, "#fff8eb");
  rectF(g, 13, 4, 3.4, 7, "#f5ead6");
  fillEllipseF(g, 15.5, 4, 2.8, 2.2, "#ebd8bc");
  rectF(g, 14, 1, 1, 2, "#d6be9c"); rectF(g, 16, 1, 1, 2, "#d6be9c");
  pxF(g, 16.5, 3.5, "#1c1816"); pxF(g, 15.5, 4.5, "#e89c94");
  fillEllipseF(g, 2.5, 9, 1.6, 1.8, "#fff8eb");
  for (const lx of [5, 8, 11, 14]) { rectF(g, lx, 13, 1.6, 4, "#dec8a8"); pxF(g, lx, 17, "#5c4832"); }
  return outlineSprite(cv, "#5c4832");
}
function bakeOtter() {   // 水獭：流线栗色身躯 + 奶白胡须胸腹 + 扁尾
  const { cv, g } = sprCtx(18, 10);
  fillEllipseF(g, 9, 6, 5.8, 2.4, "#7d5236");
  fillEllipseF(g, 10, 7, 4.2, 1.3, "#d8c0a2");
  fillEllipseF(g, 14.5, 4.8, 2.5, 2.1, "#8a5c3e");
  fillEllipseF(g, 15.8, 5.4, 1.4, 1.0, "#efe2ce");
  pxF(g, 15, 4, "#141210");
  fillEllipseF(g, 2.5, 6.5, 2.8, 1.1, "#664028");
  rectF(g, 6, 8, 2, 1.5, "#5a3822"); rectF(g, 12, 8, 2, 1.5, "#5a3822");
  return outlineSprite(cv, "#362012");
}
function bakeQilin() {   // 瑞兽麒麟（v1.0.1 / v0.19.1 高精重绘）：龙头鹿角 + 翠玉金鳞 + 肩臀祥云瑞焰 + 四踏金蹄
  const { cv, g } = sprCtx(30, 24);
  // 蓬松卷云火焰祥尾
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    fillEllipseF(g, 6.2 - t * 3.8, 12.2 - t * 3.8 + Math.sin(t * 4) * 0.9, 2.1 - t * 0.7, 1.7 - t * 0.5, t < 0.45 ? "#ff6828" : t < 0.8 ? "#ffa834" : "#fff08a");
  }
  // 远端双腿与分趾金蹄
  rectF(g, 9.6, 15.2, 1.8, 5.4, "#237a68"); rectF(g, 9.4, 20.4, 2.2, 1.3, "#e5b946");
  rectF(g, 17.6, 15.0, 1.8, 5.6, "#237a68"); rectF(g, 17.4, 20.4, 2.2, 1.3, "#e5b946");
  // 矫健翠玉麟躯（三层翡翠玉泽 + 点阵金鳞）
  fillEllipseF(g, 12.2, 12.8, 5.2, 3.6, "#248f78");
  fillEllipseF(g, 16.4, 12.2, 4.6, 3.8, "#2fb094");
  fillEllipseF(g, 14.4, 10.8, 5.8, 1.8, "#66e3c4");
  fillEllipseF(g, 14.5, 14.4, 5.4, 1.3, "#f2cf74");        // 鎏金麟腹甲
  for (const [sx, sy] of [[10, 11.5], [12.5, 10.8], [15, 11.6], [12, 12.8], [14.6, 13.0], [17, 11.2]]) {
    pxF(g, sx, sy, "#ffe47a");                             // 闪烁金鳞
  }
  // 昂首龙颈与烈焰披肩鬃毛
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const nx = 18.4 + t * 2.4, ny = 11.2 - t * 4.8;
    fillEllipseF(g, nx, ny, 2.4 - t * 0.4, 2.0, "#32b89a");
    fillEllipseF(g, nx - 2.3, ny + 0.3, 1.6, 1.2, i % 2 === 0 ? "#ff6e2c" : "#ffd858");
  }
  // 威严东方龙首 + 分叉珊瑚金鹿角 + 飘逸龙须
  fillEllipseF(g, 21.8, 5.8, 2.8, 2.3, "#3ac4a5");
  fillEllipseF(g, 24.8, 6.2, 2.4, 1.6, "#58dab8");
  rectF(g, 22.8, 7.6, 3.6, 1.0, "#248f78");                // 龙颔
  // 分叉鎏金灵角
  for (let k = 0; k < 5; k++) pxF(g, 20.2 - k * 0.7, 3.8 - k * 0.65, k < 3 ? "#f5be48" : "#fff4a8");
  pxF(g, 18.8, 1.5, "#fff4a8"); pxF(g, 20.2, 2.0, "#ffd866");
  // 龙睛与飘须
  pxF(g, 22.8, 5.2, "#fff89e"); pxF(g, 23.4, 5.2, "#ff7828");
  rectF(g, 25.8, 6.8, 2.8, 0.9, "#ffd866"); pxF(g, 28.0, 6.2, "#fff4a8");
  // 近端四肢 + 肩肘臀侧瑞焰祥云卷纹
  rectF(g, 7.8, 15.2, 2.0, 5.4, "#32b598"); rectF(g, 7.6, 20.4, 2.4, 1.4, "#ffd85e");
  rectF(g, 19.4, 14.8, 2.0, 5.8, "#32b598"); rectF(g, 19.2, 20.4, 2.4, 1.4, "#ffd85e");
  fillEllipseF(g, 18.2, 13.8, 2.2, 1.2, "#ff762e"); pxF(g, 17.0, 13.4, "#ffe46c");
  fillEllipseF(g, 8.8, 13.8, 2.0, 1.1, "#ff762e"); pxF(g, 7.6, 13.4, "#ffe46c");
  return outlineSprite(cv, "#12423a");
}

function bakeNineTailedFox() {   // 青丘九尾灵狐（v1.0.1 / v0.19.1 高精重绘）：九束独立扇展灵尾 + 狐火绯尖 + 金铃仙绶
  const { cv, g } = sprCtx(30, 22);
  // 9 束独立辐射状弧形灵尾（奇偶白玉/月紫交错分明，每尾独立绯红狐火尖端）
  const tailAngles = [-1.18, -0.90, -0.62, -0.35, -0.08, 0.18, 0.44, 0.70, 0.96];
  for (let idx = 0; idx < 9; idx++) {
    const ang = tailAngles[idx];
    const baseCol = (idx & 1) === 0 ? "#ffffff" : "#e8dcff";
    const len = (idx % 2 === 0) ? 11.4 : 10.2;
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      const dist = 2.0 + t * len;
      const bend = Math.sin(t * Math.PI) * 0.9 * (ang < 0 ? -1 : 1);
      const tx = 14.2 - Math.cos(ang * 0.78) * dist;
      const ty = 12.6 + Math.sin(ang) * dist * 0.78 + bend * 0.35;
      const r = (t < 0.72 ? (0.75 + t * 0.85) : (1.55 * (1 - (t - 0.72) / 0.34)));
      const col = t > 0.86 ? "#ffb8d4" : t > 0.70 ? "#ff4e84" : baseCol;
      fillEllipseF(g, tx, ty, Math.max(0.65, r), Math.max(0.6, r * 0.82), col);
    }
  }
  // 远端纤足
  rectF(g, 15.8, 15.5, 1.4, 4.2, "#dcd2f0");
  rectF(g, 21.2, 15.5, 1.4, 4.2, "#dcd2f0");
  // 灵狐修长雪白身躯与蓬松胸毛
  fillEllipseF(g, 18.2, 13.2, 4.6, 2.7, "#faf7ff");
  fillEllipseF(g, 21.4, 11.6, 2.8, 2.6, "#ffffff");        // 蓬松雪白胸领
  // 金铃朱绶项圈
  rectF(g, 20.2, 10.2, 3.2, 1.1, "#e03858");
  fillEllipseF(g, 22.8, 11.0, 1.1, 1.1, "#ffd858");
  // 精致尖吻狐首、修长绯尖双耳与妖娆赤瞳
  fillEllipseF(g, 22.8, 7.6, 2.8, 2.3, "#ffffff");
  fillEllipseF(g, 25.6, 8.2, 2.0, 1.2, "#fff2f8");
  pxF(g, 27.2, 8.0, "#cf3c68");                            // 嫣红鼻尖
  // 双耳斜立
  for (let k = 0; k < 4; k++) {
    pxF(g, 21.0 - k * 0.3, 5.4 - k * 0.85, k >= 2 ? "#ff4e84" : "#f5ecff");
    pxF(g, 23.2 + k * 0.2, 5.2 - k * 0.85, k >= 2 ? "#ff4e84" : "#ffffff");
  }
  pxF(g, 23.8, 7.2, "#d92b62"); pxF(g, 23.2, 6.4, "#ff5c8a"); // 赤玉灵瞳与额间妖纹
  // 近端玉足
  rectF(g, 14.4, 15.5, 1.5, 4.4, "#f7f2ff"); pxF(g, 14.4, 19.5, "#ff6b98");
  rectF(g, 22.6, 15.5, 1.5, 4.4, "#f7f2ff"); pxF(g, 22.6, 19.5, "#ff6b98");
  return outlineSprite(cv, "#5c4578");
}

function bakeKunpeng() {   // 北冥巨鲲（v1.0.1 / v0.19.1 高精重绘）：化鹏垂天羽翼长鳍 + 鎏金北斗星纹 + 分叉流光燕尾
  const { cv, g } = sprCtx(44, 24);
  // 远端上扬垂天翼鳍（深海靛蓝 -> 天青羽翎 -> 金辉翼尖）
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    fillEllipseF(g, 24.5 - t * 6.5, 7.2 - t * 5.2, 3.6 - t * 2.2, 1.5, t < 0.5 ? "#1c4680" : t < 0.82 ? "#469cd6" : "#ffe27a");
  }
  // 燕尾分叉巨型流光尾鳍 + 飘带灵须
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    fillEllipseF(g, 9.5 - t * 6.8, 11.5 - t * 4.8, 2.4 - t * 1.2, 1.5, t < 0.6 ? "#23589c" : "#6ee2f5");
    fillEllipseF(g, 9.5 - t * 7.2, 12.2 + t * 5.0, 2.4 - t * 1.2, 1.5, t < 0.6 ? "#1b4680" : "#58cce8");
  }
  pxF(g, 1.5, 6.2, "#ffe484"); pxF(g, 1.2, 17.5, "#ffe484");
  // 流线巨鲲主体（前阔后收流体力学鲸鲲身，绝非呆板椭圆）
  for (let i = 0; i <= 24; i++) {
    const t = i / 24; // 0=尾柄(x=9) -> 1=巨首(x=38)
    const bx = 9.0 + t * 29.0;
    const profile = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const ry = 1.4 + profile * 4.9;
    const cy = 11.8 - Math.sin(t * Math.PI) * 0.6;
    fillEllipseF(g, bx, cy + ry * 0.36, 1.8, ry * 0.62, "#54c6e8"); // 荧光碧海腹褶
    fillEllipseF(g, bx, cy - ry * 0.12, 1.9, ry * 0.78, "#183766"); // 北冥玄青背穹
    fillEllipseF(g, bx, cy - ry * 0.42, 1.6, ry * 0.36, "#2c64ab"); // 天青受光脊背
  }
  // 鲲腹流光琴弦腹纹与鲲首威严骨冠灵眸
  for (let gx = 20; gx <= 35; gx += 2.5) pxF(g, gx, 15.2, "#a8f8ff");
  fillEllipseF(g, 36.8, 9.8, 3.6, 1.8, "#387cc4");
  pxF(g, 37.5, 9.2, "#ffd85e"); pxF(g, 39.2, 9.4, "#fff6b0");       // 额骨金纹
  fillEllipseF(g, 35.8, 11.4, 1.3, 1.0, "#ffe878"); pxF(g, 36.0, 11.2, "#ffffff"); // 沧海金眸
  // 背脊北斗七星鎏金灵纹
  for (const [sx, sy, sc] of [
    [15, 10.5, "#8ef6ff"], [18.5, 9.6, "#ffe484"], [22, 9.2, "#ffffff"],
    [25.5, 9.6, "#ffe484"], [28.5, 8.8, "#8ef6ff"], [31.5, 9.0, "#ffe484"], [34, 9.8, "#ffffff"]
  ]) {
    pxF(g, sx, sy, sc);
  }
  // 近端垂天大鹏羽翼胸鳍（多层飞羽展开）
  for (let f = 0; f < 4; f++) {
    const ang = 0.58 + f * 0.20;
    const len = 10.2 - f * 1.4;
    for (let s = 0; s <= 8; s++) {
      const u = s / 8;
      const fx = 26.5 - Math.cos(ang) * u * len;
      const fy = 13.5 + Math.sin(ang) * u * len;
      fillEllipseF(g, fx, fy, 1.6 - u * 0.7, 1.1, u < 0.55 ? "#245ea3" : u < 0.85 ? "#5ed4f2" : "#ffe680");
    }
  }
  return outlineSprite(cv, "#0b1930");
}

function bakeXuanwu() {   // 灵岳玄武（v1.0.1 / v0.19.1 高精重绘）：八卦金纹墨玉龙龟 + 独立腾跃盘绕青冥灵蛇（龟蛇合体）
  const { cv, g } = sprCtx(30, 22);
  // 粗壮龙龟四足与利爪 + 龟尾
  fillEllipseF(g, 4.2, 14.6, 2.2, 1.0, "#29544c");
  for (const lx of [7.2, 16.8]) {
    rectF(g, lx, 15.2, 3.4, 3.8, "#265248");
    pxF(g, lx + 0.4, 19.0, "#f2cb68"); pxF(g, lx + 2.2, 19.0, "#f2cb68");
  }
  // 墨玉山岳巨甲（底缘甲裙 + 六边形八卦金纹穹顶）
  fillEllipseF(g, 13.0, 12.4, 8.6, 5.2, "#1c3f38");
  fillEllipseF(g, 12.8, 10.6, 7.2, 4.2, "#2d6356");
  fillEllipseF(g, 12.5, 8.8, 4.8, 2.6, "#438776");
  rectF(g, 5.2, 14.2, 15.8, 1.4, "#387364");               // 厚重甲缘护裙
  // 龟甲八卦鎏金甲缝
  for (const [gx, gy] of [[9.5, 10.5], [12.5, 9.2], [15.5, 10.5], [11.0, 12.4], [14.2, 12.4], [12.5, 11.0]]) {
    pxF(g, gx, gy, "#f2c864");
  }
  // 威严龙龟首（伸出甲前，带龙角、金睛与颔须）
  rectF(g, 19.8, 11.4, 3.5, 3.0, "#356e60");
  fillEllipseF(g, 24.4, 11.8, 3.0, 2.3, "#468a78");
  rectF(g, 24.8, 13.0, 2.6, 1.0, "#29544c");
  pxF(g, 22.8, 9.2, "#f2c864"); pxF(g, 21.8, 8.8, "#fff2a6"); // 龙龟短角
  pxF(g, 25.4, 11.0, "#ffe878");                              // 龟首金眸
  // —— 盘绕龟甲并昂首吐信的青冥灵蛇（龟蛇同啸核心特征！）——
  for (let i = 0; i <= 22; i++) {
    const t = i / 22;
    // 从龟甲左下斜绕过甲面中腰，再腾空昂首至龟背上方朝右前与龟首呼应
    const sx = t < 0.55
      ? (6.5 + (t / 0.55) * 10.5)
      : (17.0 - Math.sin(((t - 0.55) / 0.45) * Math.PI * 0.8) * 3.2 + (t - 0.55) * 6.0);
    const sy = t < 0.55
      ? (13.6 - Math.sin((t / 0.55) * Math.PI * 0.5) * 5.2)
      : (8.4 - ((t - 0.55) / 0.45) * 4.8);
    const sr = 1.35 - Math.abs(t - 0.4) * 0.35;
    fillEllipseF(g, sx, sy, sr, sr * 0.88, "#34b8a0");
    pxF(g, Math.round(sx), Math.round(sy - 0.4), "#9efce8");
  }
  // 灵蛇昂首（位于 x=19.8, y=3.6）、金睛与绯红分叉蛇信
  fillEllipseF(g, 20.2, 3.6, 2.2, 1.5, "#5ce0c8");
  pxF(g, 18.6, 2.2, "#ffe878");                               // 灵蛇小金冠
  pxF(g, 21.0, 3.2, "#fff69e");                               // 蛇眸
  pxF(g, 22.6, 3.6, "#ff5470"); pxF(g, 23.4, 3.1, "#ff5470"); pxF(g, 23.4, 4.1, "#ff5470"); // 分叉赤信
  return outlineSprite(cv, "#102622");
}

// ---- 飞行生灵与空中神兽两帧扑翼 + 正/背视全向高精烘焙（v1.0.1 / v0.19.1 全面重绘：彻底告别圆球毛毛虫，雕塑级东方神兽像素）----
function bakeFlier(type, frame, vw) {
  if (type === "bird") return bakeBird(frame, vw);
  const isVert = vw === "front" || vw === "back";
  const front = vw === "front";

  if (type === "crane") {   // 丹顶仙鹤：修长S颈 + 朱砂丹顶 + 雪羽墨端飞翼 + 曳后修足
    if (isVert) {
      const { cv, g } = sprCtx(24, 18);
      const wy = frame ? 4.5 : 8.5;
      // 左右对称展翅白羽与墨色初级飞羽尖
      for (let s = 0; s <= 7; s++) {
        const u = s / 7;
        fillEllipseF(g, 9.5 - u * 7.2, 8.5 + (wy - 6.5) * u, 2.2 - u * 0.8, 1.6, u > 0.72 ? "#1e222e" : "#ffffff");
        fillEllipseF(g, 14.5 + u * 7.2, 8.5 + (wy - 6.5) * u, 2.2 - u * 0.8, 1.6, u > 0.72 ? "#1e222e" : "#ffffff");
      }
      fillEllipseF(g, 12, 9.2, 3.0, 3.4, "#f7f9fc");
      if (front) {
        rectF(g, 11.2, 3.8, 1.6, 4.5, "#222634");
        fillEllipseF(g, 12, 3.2, 1.8, 1.7, "#ffffff");
        rectF(g, 11.2, 1.6, 1.6, 1.1, "#e63232");             // 朱砂丹顶
        pxF(g, 10.8, 3.2, "#141820"); pxF(g, 13.0, 3.2, "#141820");
        rectF(g, 11.5, 4.2, 1.0, 2.0, "#e0ae4e");             // 琥珀鹤喙
      } else {
        fillEllipseF(g, 12, 11.5, 2.4, 1.6, "#1e222e");       // 墨色尾羽束
        rectF(g, 11.2, 3.2, 1.6, 4.5, "#ffffff");
        rectF(g, 11.3, 2.0, 1.4, 1.0, "#e63232");
      }
      rectF(g, 10.6, 12.6, 0.9, 3.5, "#384050"); rectF(g, 12.5, 12.6, 0.9, 3.5, "#384050");
      return outlineSprite(cv, "#2c3444");
    }
    const { cv, g } = sprCtx(24, 18);
    // 曳后修长鹤足
    rectF(g, 2.0, 10.2, 5.2, 0.9, "#3a4252");
    // 墨羽尾束与雪白流线鹤躯
    fillEllipseF(g, 6.2, 9.4, 2.4, 1.4, "#1e222e");
    fillEllipseF(g, 10.6, 9.2, 4.4, 2.3, "#f6f9fc");
    fillEllipseF(g, 11.0, 8.5, 3.4, 1.3, "#ffffff");
    // 优雅 S 形鹤颈、墨色颊颈线、朱砂冠与修长金喙
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const nx = 14.2 + t * 3.8 + Math.sin(t * Math.PI) * 0.6;
      const ny = 8.6 - t * 3.6;
      fillEllipseF(g, nx, ny, 1.25, 1.1, "#ffffff");
      if (t > 0.25 && t < 0.85) pxF(g, Math.round(nx - 0.4), Math.round(ny + 0.6), "#202430");
    }
    fillEllipseF(g, 18.5, 4.8, 1.7, 1.5, "#ffffff");
    rectF(g, 17.6, 3.2, 1.7, 1.1, "#e63030");                 // 鲜明丹顶
    pxF(g, 19.0, 4.6, "#141820");
    rectF(g, 20.0, 4.8, 2.8, 0.95, "#dfb052");                // 修长鹤喙
    // 宽阔仙鹤飞翼（两帧上下舒展扑翼 + 黑色飞羽端）
    const wingUp = frame === 0;
    for (let f = 0; f < 4; f++) {
      const tipX = 7.4 + f * 1.6;
      const tipY = wingUp ? (2.0 + f * 0.55) : (15.4 - f * 0.5);
      for (let s = 0; s <= 6; s++) {
        const u = s / 6;
        const wx = 11.4 + (tipX - 11.4) * u;
        const wy = 8.8 + (tipY - 8.8) * u;
        fillEllipseF(g, wx, wy, 1.5 - u * 0.45, 1.1, u > 0.74 ? "#1c202c" : "#ffffff");
      }
    }
    return outlineSprite(cv, "#2e3646");
  }

  if (type === "phoenix") {   // 浴火凤凰（34×24 高精重绘）：三缕孔雀火眼飘带长翎 + 双层流火飞羽巨翼 + 鎏金三羽凤冠
    if (isVert) {
      const { cv, g } = sprCtx(32, 24);
      const wy = frame ? 4.0 : 11.0;
      // 华丽展翅火羽（左右各 4 支渐层赤金飞羽）
      for (let side of [-1, 1]) {
        for (let f = 0; f < 4; f++) {
          const tx = 16 + side * (13.5 - f * 1.4);
          const ty = wy + f * 2.1;
          for (let s = 0; s <= 7; s++) {
            const u = s / 7;
            const px = 16 + (tx - 16) * u, py = 10.5 + (ty - 10.5) * u;
            const col = u < 0.38 ? "#cc281e" : u < 0.72 ? "#ff6e26" : "#ffe264";
            fillEllipseF(g, px, py, 1.7 - u * 0.5, 1.3, col);
          }
        }
      }
      // 曳地三道流火孔雀眼尾翎
      for (const ox of [-3.6, 0, 3.6]) {
        for (let s = 0; s <= 7; s++) {
          const u = s / 7;
          fillEllipseF(g, 16 + ox * (0.5 + u * 0.8), 13.5 + u * 7.5, 1.2, 1.1, u < 0.6 ? "#f24c26" : "#ffb834");
        }
        fillEllipseF(g, 16 + ox * 1.3, 21.0, 1.5, 1.3, "#ffd856");
        pxF(g, Math.round(16 + ox * 1.3), 21, "#38e0c0");
      }
      fillEllipseF(g, 16, 11.0, 3.6, 4.0, "#e63c24");
      fillEllipseF(g, 16, 11.4, 2.2, 2.6, "#ffae34");
      fillEllipseF(g, 16, 5.6, 2.4, 2.2, "#f5502e");
      // 三羽鎏金凤冠
      rectF(g, 15.5, 1.5, 1.0, 2.8, "#ffe46c"); pxF(g, 13.8, 2.4, "#ffd24c"); pxF(g, 17.6, 2.4, "#ffd24c");
      if (front) {
        pxF(g, 14.6, 5.2, "#fff8b8"); pxF(g, 17.2, 5.2, "#fff8b8");
        rectF(g, 15.4, 6.4, 1.2, 1.4, "#ffd858");
      }
      return outlineSprite(cv, "#5e140e");
    }

    const { cv, g } = sprCtx(34, 24);
    const wingUp = frame === 0;
    // 1) 三道蜿蜒流火长尾翎 + 尾端孔雀翠金火眼翎斑
    const plumes = [
      { y0: 11.2, amp: -2.4, len: 14.5, ph: 0.2 },
      { y0: 12.6, amp: 1.8,  len: 15.6, ph: 1.8 },
      { y0: 13.8, amp: 2.8,  len: 12.8, ph: 3.1 },
    ];
    for (let p = 0; p < plumes.length; p++) {
      const pl = plumes[p];
      let ex = 3, ey = 12;
      for (let s = 0; s <= 16; s++) {
        const u = s / 16;
        const tx = 16.5 - u * pl.len;
        const ty = pl.y0 + Math.sin(u * Math.PI * 1.7 + pl.ph + (frame ? 0.9 : 0)) * pl.amp + u * (p - 1) * 2.2;
        ex = tx; ey = ty;
        fillEllipseF(g, tx, ty, 1.15, 0.9, u < 0.45 ? "#e63b22" : u < 0.8 ? "#ff8628" : "#ffd858");
      }
      fillEllipseF(g, ex, ey, 1.8, 1.4, "#ff7828");
      fillEllipseF(g, ex, ey, 1.2, 0.95, "#ffe66c");
      pxF(g, Math.round(ex), Math.round(ey), "#36e2c4");      // 翠玉凤翎眼
    }
    // 2) 远端副翼（营造双翼立体景深）
    for (let f = 0; f < 4; f++) {
      const tx = 14.5 - f * 1.8, ty = wingUp ? (2.2 + f * 0.9) : (19.5 - f * 0.8);
      for (let s = 0; s <= 6; s++) {
        const u = s / 6;
        fillEllipseF(g, 19.5 + (tx - 19.5) * u, 10.6 + (ty - 10.6) * u, 1.4, 1.1, u < 0.55 ? "#b5221a" : "#ff9428");
      }
    }
    // 3) 凤凰丹朱金胸流线身躯与修长凤颈
    fillEllipseF(g, 19.6, 12.2, 5.2, 2.8, "#d93220");
    fillEllipseF(g, 21.2, 12.6, 3.6, 1.9, "#ffa42e");
    pxF(g, 18.5, 15.4, "#ffd85e"); pxF(g, 20.2, 15.4, "#ffd85e"); // 收拢金爪
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      fillEllipseF(g, 23.4 + t * 2.6, 11.0 - t * 4.2, 1.8 - t * 0.3, 1.5, t < 0.5 ? "#e84226" : "#ff682c");
    }
    // 4) 威仪凤首、三羽鎏金凤冠与弯钩金喙
    fillEllipseF(g, 26.8, 6.4, 2.3, 2.0, "#f5502c");
    pxF(g, 27.6, 5.8, "#fff8b8");                             // 凤眸
    rectF(g, 28.8, 6.2, 2.4, 1.1, "#ffd858"); pxF(g, 30.8, 6.8, "#ffb834"); // 弯金喙
    // 华丽后掠三羽金冠
    for (let c = 0; c < 3; c++) {
      for (let k = 0; k < 4; k++) {
        pxF(g, 25.8 - k * 0.9 - c * 0.4, 4.6 - k * (0.85 - c * 0.22), k >= 2 ? "#fff6a8" : "#ffd24c");
      }
    }
    // 5) 近端主火翼（5 支分明赤->橙->金初级飞羽，彻底告别单块椭圆！）
    for (let f = 0; f < 5; f++) {
      const tipX = 11.2 + f * 2.1;
      const tipY = wingUp ? (1.8 + f * 0.85) : (21.2 - f * 0.85);
      for (let s = 0; s <= 8; s++) {
        const u = s / 8;
        const wx = 19.2 + (tipX - 19.2) * u;
        const wy = 11.4 + (tipY - 11.4) * u;
        const col = u < 0.36 ? "#d92b1e" : u < 0.72 ? "#ff7626" : "#ffe86e";
        fillEllipseF(g, wx, wy, 1.65 - u * 0.55, 1.25 - u * 0.3, col);
      }
    }
    return outlineSprite(cv, "#5c140e");
  }

  if (type === "azure_dragon") {   // 东海青龙（40×24 殿堂级重绘）：纤长矫健双S盘云游龙 + 鎏金腹鳞与赤金背鬣 + 四足三爪踏云 + 鹿角长须龙首 + 悬空雷电宝珠
    if (isVert) {
      const { cv, g } = sprCtx(28, 24);
      const wave = frame ? -1 : 1;
      for (let i = 0; i <= 38; i++) {
        const t = i / 38;
        const sx = 14 + Math.sin(t * Math.PI * 2.5 + wave * 0.45) * (7.4 * (1 - t * 0.32));
        const sy = 2.6 + t * 14.2;
        const r = 0.72 + Math.sin(Math.pow(t, 0.7) * Math.PI * 0.88) * 1.15;
        fillEllipseF(g, sx, sy + r * 0.45, r * 0.85, r * 0.65, "#f3cb68");
        fillEllipseF(g, sx, sy, r, r * 0.85, "#1b8c73");
        fillEllipseF(g, sx, sy - r * 0.35, r * 0.72, r * 0.5, "#68ebd0");
      }
      rectF(g, 5.2, 12.6, 2.2, 1.2, "#24a085"); pxF(g, 4.4, 13.8, "#ffe478"); pxF(g, 5.8, 14.0, "#ffe478");
      rectF(g, 20.6, 12.6, 2.2, 1.2, "#24a085"); pxF(g, 22.2, 13.8, "#ffe478"); pxF(g, 23.6, 14.0, "#ffe478");
      if (front) {
        fillEllipseF(g, 14, 15.2, 3.2, 2.7, "#2ab595");
        fillEllipseF(g, 14, 16.6, 2.2, 1.4, "#62e3c4");
        for (let k = 0; k < 4; k++) {
          pxF(g, 11.4 - k * 0.75, 12.4 - k * 0.9, k >= 2 ? "#fff6a8" : "#f5c452");
          pxF(g, 16.6 + k * 0.75, 12.4 - k * 0.9, k >= 2 ? "#fff6a8" : "#f5c452");
        }
        pxF(g, 9.6, 10.8, "#ffe478"); pxF(g, 18.4, 10.8, "#ffe478");
        pxF(g, 12.2, 14.8, "#fff89c"); pxF(g, 15.8, 14.8, "#fff89c");
        rectF(g, 7.2, 16.2, 3.8, 0.85, "#8efcf0"); rectF(g, 17.0, 16.2, 3.8, 0.85, "#8efcf0");
        fillEllipseF(g, 14, 21.2, 1.6, 1.6, "#5cd8ff");
        pxF(g, 14, 21.0, "#ffffff");
      } else {
        fillEllipseF(g, 14, 15.6, 3.0, 2.5, "#21947a");
        fillEllipseF(g, 14, 14.8, 1.7, 2.0, "#ff7e44");
        for (let k = 0; k < 4; k++) {
          pxF(g, 11.4 - k * 0.75, 12.8 - k * 0.9, "#f5c452");
          pxF(g, 16.6 + k * 0.75, 12.8 - k * 0.9, "#f5c452");
        }
      }
      return outlineSprite(cv, "#0d382f");
    }

    // 侧视 40×24：纤长双S腾云游龙（半径 0.65~1.55px，双波峰大曲率蜿蜒，彻底告别粗短直筒与圆球！）
    const { cv, g } = sprCtx(40, 24);
    const ph = frame ? 0.65 : 0.0;
    const spinePt = (t) => {
      const x = 4.2 + t * 23.0;
      const waveY = Math.sin(t * Math.PI * 2.55 - 0.55 + ph) * (3.7 * (0.62 + 0.38 * Math.sin(t * Math.PI)));
      const neckLift = t > 0.78 ? -Math.pow((t - 0.78) / 0.22, 1.3) * 3.8 : (1 - t) * 1.4;
      const y = 12.0 + waveY + neckLift;
      const r = 0.62 + Math.sin(Math.pow(t, 0.65) * Math.PI * 0.90) * 0.94;
      return { x, y, r };
    };

    // 1) 龙尾三缕苍青赤金流火尾翎
    const p0 = spinePt(0);
    for (let f = -1; f <= 1; f++) {
      for (let k = 0; k <= 4; k++) {
        const u = k / 4;
        pxF(g, p0.x - u * 3.0, p0.y + f * u * 1.6, u > 0.65 ? "#ffd866" : (f === 0 ? "#7efcf0" : "#ff7e46"));
      }
    }

    // 2) 背脊锯齿鎏金龙鳍鬣
    for (let i = 4; i <= 62; i += 4) {
      const t = i / 68;
      const p = spinePt(t);
      pxF(g, p.x - 0.5, p.y - p.r - 0.75, (i % 8 === 0) ? "#ff7e46" : "#ffd862");
    }

    // 3) 68 步微采样连续纤长龙躯（金腹 + 碧鳞 + 苍青脊光，丝滑连续零球感）
    for (let i = 0; i <= 68; i++) {
      const p = spinePt(i / 68);
      fillEllipseF(g, p.x, p.y + p.r * 0.62, p.r * 0.88, p.r * 0.55, (i % 6 === 0) ? "#d89c38" : "#f5cf6e");
    }
    for (let i = 0; i <= 68; i++) {
      const p = spinePt(i / 68);
      fillEllipseF(g, p.x, p.y, p.r * 1.02, p.r * 0.88, "#17826b");
      fillEllipseF(g, p.x, p.y - p.r * 0.25, p.r * 0.86, p.r * 0.58, "#2db897");
    }
    for (let i = 0; i <= 68; i++) {
      const p = spinePt(i / 68);
      pxF(g, Math.round(p.x), Math.round(p.y - p.r * 0.55), "#7ef0d4");
      if (i % 7 === 3 && i > 10 && i < 60) {
        pxF(g, Math.round(p.x), Math.round(p.y), "#bafff2");
      }
    }

    // 4) 前后四足（远端暗翠副足 + 近端明翠主足 + 黄金三趾鹰爪 + 肘际祥云）
    const pRear = spinePt(0.28);
    const pFore = spinePt(0.74);
    rectF(g, pRear.x + 1.4, pRear.y + 0.8, 1.1, 2.6, "#146654"); pxF(g, pRear.x + 2.0, pRear.y + 3.4, "#d9a842");
    rectF(g, pFore.x + 1.8, pFore.y + 0.6, 1.1, 2.6, "#146654"); pxF(g, pFore.x + 2.6, pFore.y + 3.2, "#d9a842");
    for (const [lp, dx1, dy1, dx2, dy2] of [
      [pRear, -1.6, 2.0, -0.4, 4.2],
      [pFore,  1.2, 2.2,  2.8, 4.0]
    ]) {
      pxF(g, lp.x - 1.6, lp.y + 1.4, "#9efcf2");
      for (let s = 0; s <= 4; s++) {
        const u = s / 4;
        const lx = u < 0.5 ? (lp.x + dx1 * (u * 2)) : (lp.x + dx1 + (dx2 - dx1) * ((u - 0.5) * 2));
        const ly = u < 0.5 ? (lp.y + dy1 * (u * 2)) : (lp.y + dy1 + (dy2 - dy1) * ((u - 0.5) * 2));
        fillEllipseF(g, lx, ly, 0.95, 0.85, "#25a386");
      }
      const cx = lp.x + dx2, cy = lp.y + dy2;
      pxF(g, cx + 1.1, cy - 0.4, "#ffe474");
      pxF(g, cx + 1.2, cy + 0.7, "#ffe474");
      pxF(g, cx,       cy + 1.1, "#f2b946");
    }

    // 5) 精雕东方苍龙首（长鹿角后掠 + 赤金脑后飞鬃 + 翘鼻长上颚 + 微张怒口 + 向前上方飘举的龙须）
    const hp = spinePt(1.0);
    const hx = hp.x + 0.8, hy = hp.y - 0.4;
    for (let m = 0; m < 3; m++) {
      pxF(g, hx - 1.6 - m * 0.8, hy + 0.2 + m * 0.4, "#ff7840");
      pxF(g, hx - 1.8 - m * 0.8, hy - 0.7 + m * 0.3, "#ffd862");
    }
    for (let k = 0; k <= 5; k++) {
      pxF(g, hx - 0.4 - k * 0.95, hy - 1.6 - k * 0.68, k >= 4 ? "#fff9c4" : "#f4c24c");
    }
    pxF(g, hx - 2.6, hy - 4.5, "#ffe680"); pxF(g, hx - 2.6, hy - 5.4, "#fff9c4");
    pxF(g, hx - 4.2, hy - 3.0, "#f4c24c");
    fillEllipseF(g, hx + 0.8, hy - 0.3, 2.2, 1.8, "#2ab595");
    rectF(g, hx + 1.8, hy - 1.2, 3.8, 1.6, "#3ccca8");
    pxF(g, hx + 5.6, hy - 1.6, "#7cf2d6"); pxF(g, hx + 5.6, hy - 0.8, "#4ad6b4");
    pxF(g, hx + 2.8, hy + 0.5, "#d63c3c"); pxF(g, hx + 3.8, hy + 0.5, "#ffffff");
    for (let j = 0; j <= 3; j++) pxF(g, hx + 1.6 + j * 0.9, hy + 1.3 + j * 0.15, "#21947a");
    pxF(g, hx + 1.2, hy - 1.5, "#ffd862");
    pxF(g, hx + 1.8, hy - 0.7, "#fff9a8");
    for (let w = 1; w <= 4; w++) {
      pxF(g, hx + 4.8 + w * 0.8, hy - 1.8 - Math.sin(w * 0.8 + ph) * 1.1, "#94fcf2");
    }

    // 6) 独立悬浮于龙首右前方的雷电龙珠（与龙口相隔清晰空气，晶莹剔透不粘连）
    const orbX = 36.2, orbY = frame ? 12.2 : 11.2;
    fillEllipseF(g, orbX, orbY, 1.8, 1.8, "#4cd4ff");
    fillEllipseF(g, orbX, orbY, 1.1, 1.1, "#e0fdff");
    pxF(g, orbX - 0.3, orbY - 0.3, "#ffffff");
    pxF(g, orbX - 2.4, orbY + 1.6, "#9ef8ff"); pxF(g, orbX + 1.8, orbY - 2.2, "#9ef8ff");
    return outlineSprite(cv, "#0c362d");
  }

  // fairy 幻彩蝶翼小仙龙（22×18 高精重绘）：四片幻彩眼斑蝴蝶翼 + 灵动卷尾小青龙 + 小金角与晶莹大眼
  if (isVert) {
    const { cv, g } = sprCtx(22, 18);
    const spread = frame ? 0.82 : 1.0;
    for (const side of [-1, 1]) {
      fillEllipseF(g, 11 + side * 5.6 * spread, 6.4, 3.8 * spread, 2.6, "#b874f8");
      fillEllipseF(g, 11 + side * 6.2 * spread, 6.2, 2.0 * spread, 1.4, "#f4d4ff");
      pxF(g, Math.round(11 + side * 6.8 * spread), 6, "#7ef8f0");
      fillEllipseF(g, 11 + side * 4.4 * spread, 10.6, 2.6 * spread, 2.0, "#9664e8");
      pxF(g, Math.round(11 + side * 4.6 * spread), 10.6, "#ffd878");
    }
    fillEllipseF(g, 11, 9.5, 2.3, 3.4, "#5cdbb8");
    fillEllipseF(g, 11, 5.4, 2.4, 2.1, "#7ceecc");
    pxF(g, 9.4, 3.2, "#ffe066"); pxF(g, 12.6, 3.2, "#ffe066");
    if (front) {
      pxF(g, 9.8, 5.2, "#182032"); pxF(g, 12.2, 5.2, "#182032");
      fillEllipseF(g, 11, 9.8, 1.3, 2.0, "#d8fff2");
    }
    fillEllipseF(g, 11, 14.4, 1.3, 1.3, "#e59eff");
    return outlineSprite(cv, "#253e52");
  }
  const { cv, g } = sprCtx(22, 18);
  const wingUp = frame === 0;
  // 远端蝶翼
  fillEllipseF(g, 10.2, wingUp ? 4.2 : 12.2, 2.8, 2.2, "#9a5ee2");
  // 灵动卷曲小龙尾与尾端紫晶灵珠
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const tx = 10.0 - t * 6.6;
    const ty = 10.6 + Math.sin(t * 3.8) * 1.6;
    fillEllipseF(g, tx, ty, 1.5 - t * 0.8, 1.2 - t * 0.6, "#4ec9a8");
  }
  fillEllipseF(g, 3.0, 10.2, 1.4, 1.3, "#e89cff"); pxF(g, 2.8, 9.9, "#ffffff");
  // 娇小圆润小龙身与奶白肚皮
  fillEllipseF(g, 12.4, 10.2, 3.6, 2.2, "#5ad6b4");
  fillEllipseF(g, 13.0, 11.0, 2.4, 1.1, "#d8fff0");
  // 大眼萌龙首与微弯小金角
  fillEllipseF(g, 16.4, 7.8, 2.6, 2.3, "#78eccb");
  fillEllipseF(g, 18.4, 8.3, 1.4, 1.1, "#96f7dc");
  pxF(g, 15.0, 5.2, "#ffe066"); pxF(g, 14.3, 4.6, "#fff6b0"); // 小金角
  rectF(g, 16.8, 7.0, 1.4, 1.5, "#182034"); pxF(g, 17.2, 7.0, "#ffffff"); // 水灵大眼高光
  pxF(g, 17.6, 8.8, "#ff94b8");                               // 腮红
  // 近端前后双蝶翼（上大前翅 + 下圆后翅 + 幻彩眼斑）
  const fy = wingUp ? 4.4 : 13.0;
  const hy = wingUp ? 6.8 : 11.2;
  fillEllipseF(g, 11.4, fy, 3.8, 2.6, "#bd78ff");
  fillEllipseF(g, 11.2, fy - (wingUp ? 0.4 : -0.4), 2.2, 1.4, "#f4d4ff");
  pxF(g, 10.8, Math.round(fy), "#7efaf0");
  fillEllipseF(g, 8.4, hy, 2.4, 1.8, "#9c62eb");
  pxF(g, 8.2, Math.round(hy), "#ffe47a");
  return outlineSprite(cv, "#253e52");
}

const BAKE_CREATURES = {
  cow: bakeCow, goat: bakeGoat, deer: bakeDeer, boar: bakeBoar, wolf: bakeWolf,
  dog: bakeDog, turtle: bakeTurtle, whale: bakeWhale, fish: bakeFish,
  rabbit: bakeRabbit, fox: bakeFox, bear: bakeBear, horse: bakeHorse,
  penguin: bakePenguin, crab: bakeCrab, dolphin: bakeDolphin, shark: bakeShark,
  unicorn: bakeUnicorn, mermaid: bakeMermaid, koi: bakeKoi, moonfish: bakeMoonfish,
  panda: bakePanda, alpaca: bakeAlpaca, otter: bakeOtter,
  qilin: bakeQilin, kunpeng: bakeKunpeng, nine_tailed_fox: bakeNineTailedFox, xuanwu: bakeXuanwu,
};

// v1.1.0 全生灵多帧生物力学像素动画合成器：
// frame 0..3 为四相行进（四足对角小跑 / 玉兔腾跃 / 游鱼海兽正弦 S 波推进 / 金蟹横行开螯 / 企鹅摇摆）；
// frame 4..5 为驻足生态微动作（牛羊鹿马羊驼低头啮草 / 食铁兽捧竹咀嚼 / 犬狐摇尾 / 巨鲸喷涌水柱 / 瑞兽灵焰流转）
function _animateCreatureFrame(baseCv, type, meta, frame, vw) {
  const fr = (frame || 0) | 0;
  if (fr === 0) return baseCv;
  const W = baseCv.width, H = baseCv.height;
  const bctx = baseCv.getContext("2d");
  if (typeof bctx.getImageData !== "function") return baseCv;
  const src = bctx.getImageData(0, 0, W, H).data;
  const { cv, g } = sprCtx(W, H);
  const outImg = g.createImageData(W, H);
  const dst = outImg.data;

  const putPx = (x, y, r, gg, b, a) => {
    if (x < 0 || x >= W || y < 0 || y >= H) return;
    const di = (y * W + x) * 4;
    dst[di] = r; dst[di + 1] = gg; dst[di + 2] = b; dst[di + 3] = a;
  };
  const hexRgb = hex => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const dot = (x, y, hex) => { const c = hexRgb(hex); putPx(x | 0, y | 0, c[0], c[1], c[2], 255); };

  const hab = (meta && meta.habitat) || "land";
  const isAqua = hab === "water" || hab === "deep";
  const isGrazer = type === "cow" || type === "goat" || type === "deer" || type === "horse" || type === "unicorn" || type === "alpaca";

  if (vw !== "side") {
    // 正/背视图：左右四肢交替迈步 + 呼吸起伏 + 摇尾/振耳
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const si = (y * W + x) * 4;
        if (src[si + 3] === 0) continue;
        let dx = 0, dy = 0;
        if (isAqua) {
          if (fr <= 3) dx = Math.round(Math.sin((y / H) * 3.2 - fr * Math.PI * 0.5) * (y > H * 0.45 ? 1 : 0));
        } else if (fr <= 3) {
          const isLeft = x < (W >> 1);
          const legZone = y >= Math.floor(H * 0.72);
          if (legZone) {
            if (fr === 1 && isLeft) dy = -1;
            else if (fr === 3 && !isLeft) dy = -1;
          } else if (fr === 2) {
            dy = -1;
          }
        } else {
          if (y < Math.floor(H * 0.35) && fr === 4) dy = 1;
          if (Math.abs(x - (W >> 1)) > W * 0.32) dy += (fr === 4 ? -1 : 1) * (x < (W >> 1) ? 1 : -1);
        }
        putPx(x + dx, y + dy, src[si], src[si + 1], src[si + 2], src[si + 3]);
      }
    }
    g.putImageData(outImg, 0, 0);
    return cv;
  }

  // 侧视图（头朝右）分物种生物力学变形
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 4;
      if (src[si + 3] === 0) continue;
      let dx = 0, dy = 0;

      if (isAqua) {
        // 水生游鱼/海豚/巨鲸/鲛人/鲲鹏/玄武：头稳尾摆行波 S 曲线推进
        const tailRatio = Math.max(0, (W * 0.68 - x) / (W * 0.68));
        const phase = fr <= 3 ? (fr * Math.PI * 0.5) : ((fr - 4) * Math.PI);
        const amp = fr <= 3 ? 1.45 : 0.85;
        dy = Math.round(Math.sin(tailRatio * 3.1 - phase) * tailRatio * amp);
      } else if (type === "crab") {
        if (y >= H - 4) dx = (fr & 1) ? 1 : -1;
        else if (y <= 6) dy = (fr & 1) ? -1 : 0;
      } else if (type === "penguin") {
        if (fr <= 3) {
          dy = (fr === 1 || fr === 3) ? -1 : 0;
          if (y >= H - 3) dx = (fr === 1) ? 1 : (fr === 3) ? -1 : 0;
        } else if (x <= 5 && y >= 6 && y <= 11) {
          dx = fr === 4 ? -1 : 0;
        }
      } else if (type === "rabbit") {
        if (fr === 1) { if (x >= W * 0.5) dy = -1; }
        else if (fr === 2) { dy = -2; if (y >= H - 3) dx = x < W * 0.5 ? -1 : 1; }
        else if (fr === 3) { if (x < W * 0.5) dy = -1; }
        else if (fr === 5 && x >= W * 0.65 && y <= 6) { dy = -1; } // 竖耳微动
      } else {
        // 四足陆兽与祥瑞神兽（牛/羊/鹿/猪/狼/犬/狐/熊/马/独角兽/熊猫/羊驼/麒麟/九尾狐）
        const legY = Math.floor(H * 0.69);
        const tailX = Math.floor(W * (type === "nine_tailed_fox" ? 0.36 : 0.24));
        const headX = Math.floor(W * 0.64);
        if (fr <= 3) {
          if (y >= legY) {
            const isFront = x >= W * 0.5;
            if (fr === 1) { dx = isFront ? 1 : -1; if (!isFront) dy = -1; }
            else if (fr === 3) { dx = isFront ? -1 : 1; if (isFront) dy = -1; }
          } else {
            if (fr === 2) dy = -1;
            if (x <= tailX) dy += (fr === 1 ? -1 : fr === 3 ? 1 : 0);
          }
        } else {
          // 驻足微动作：食草兽低头啮草，犬狐灵尾轻摇
          if (isGrazer && x >= headX && y < legY) {
            dy = fr === 4 ? 2 : 1;
          } else if (x <= tailX && y < legY) {
            dy = fr === 4 ? -1 : 1;
          }
        }
      }
      putPx(x + dx, y + dy, src[si], src[si + 1], src[si + 2], src[si + 3]);
    }
  }

  // 物种专属动态点睛道具（食铁兽青竹、食草兽嫩草芽、巨鲸喷泉水柱、九尾狐与麒麟流光瑞星）
  if (type === "panda" && fr >= 4) {
    const by = fr === 4 ? 8 : 9;
    dot(13, by, "#58b84c"); dot(14, by - 1, "#58b84c"); dot(15, by - 2, "#8ee07a"); dot(14, by, "#3a8834");
  } else if (isGrazer && fr === 4) {
    dot(W - 2, H - 3, "#64c652"); dot(W - 1, H - 4, "#8ce272");
  } else if (type === "whale" && (fr === 2 || fr === 5)) {
    dot(14, 1, "#dff8ff"); dot(13, 0, "#ffffff"); dot(15, 0, "#bfefff");
  } else if (type === "qilin" && (fr & 1)) {
    dot(7, 4, "#fff2a6"); dot(18, 5, "#7efce8");
  } else if (type === "nine_tailed_fox" && (fr & 1)) {
    dot(3, 4, "#ff9ec4"); dot(6, 2, "#fff0a8");
  } else if (type === "xuanwu" && (fr & 1)) {
    dot(15, 4, "#ffe884"); dot(10, 3, "#7cf6e8");
  }

  g.putImageData(outImg, 0, 0);
  return cv;
}

function creatureSprite(type, frame, view) {
  const vw = view === "front" || view === "back" ? view : "side";
  const fr = (frame || 0) % 6;
  return sprGet(`c${type}_${fr}_${vw}`, () => {
    const meta = CREATURE_META[type];
    if (meta && meta.flier) return bakeFlier(type, fr & 1, vw);
    const base = vw !== "side"
      ? bakeCreatureVert(type, vw)
      : (BAKE_CREATURES[type] ? BAKE_CREATURES[type]() : bakeCow());
    return _animateCreatureFrame(base, type, meta, fr, vw);
  });
}

// ---- 动物正/背视图：四足兽通用点阵 + 水生/神兽特例（view 已归一为 front|back）----
const QUAD_VIEW = {
  cow:  { body: "#9c623c", patch: "#f5eee2", dk: "#261810", w: 14, hh: 4, head: 7 },
  goat: { body: "#ede7dc", patch: "#fcf9f2", dk: "#423b34", w: 12, hh: 4, head: 6 },
  deer: { body: "#c27838", patch: "#f6ecdc", dk: "#3b2210", w: 12, hh: 4, head: 6 },
  boar: { body: "#664830", patch: null,      dk: "#22160c", w: 13, hh: 5, head: 7 },
  wolf: { body: "#6d7585", patch: "#cfd6e2", dk: "#242833", w: 13, hh: 4, head: 6 },
  dog:  { body: "#d98c3e", patch: "#faf0dc", dk: "#3d2412", w: 11, hh: 3, head: 5 },
  rabbit:  { body: "#f5efe6", patch: "#ffffff", dk: "#5c4c40", w: 9,  hh: 3, head: 5 },
  fox:     { body: "#e87228", patch: "#faf4ea", dk: "#4d220e", w: 10, hh: 3, head: 5 },
  bear:    { body: "#6e472b", patch: "#cfa882", dk: "#26170d", w: 14, hh: 5, head: 7 },
  horse:   { body: "#9e582f", patch: "#bf7140", dk: "#29170d", w: 13, hh: 4, head: 6 },
  unicorn: { body: "#faf8ff", patch: "#e8c85a", dk: "#7a6e98", w: 13, hh: 4, head: 6 },
  panda:   { body: "#f4f2ee", patch: "#22242c", dk: "#181a22", w: 14, hh: 5, head: 7 },
  alpaca:  { body: "#f5ead6", patch: "#fff8eb", dk: "#5c4832", w: 12, hh: 4, head: 6 },
  qilin:   { body: "#3eb89c", patch: "#ffd866", dk: "#194d44", w: 14, hh: 4, head: 7 },
  nine_tailed_fox: { body: "#fcfaff", patch: "#ff6b96", dk: "#6e568c", w: 13, hh: 4, head: 6 },
};
function bakeCreatureVert(type, view) {
  const front = view === "front";
  if (QUAD_VIEW[type]) {
    const q = QUAD_VIEW[type];
    const { cv, g } = sprCtx(24, 16);
    const cx = 12;
    if (front) {
      if (type === "nine_tailed_fox") {
        for (const [ox, oy] of [[-9.2, 10.5], [-8.6, 7.6], [-7.4, 5.0], [-5.5, 3.0], [0, 1.2], [5.5, 3.0], [7.4, 5.0], [8.6, 7.6], [9.2, 10.5]]) {
          fillEllipseF(g, cx + ox * 0.72, oy + 1.2, 1.15, 1.35, "#f4ecff");
          pxF(g, Math.round(cx + ox), Math.round(oy), "#ff4e84");
        }
      }
      fillEllipseF(g, cx, 9, q.w / 2, q.hh, q.body);
      if (q.patch) fillEllipseF(g, cx, 9.5, 3.2, 2, q.patch);
      fillEllipseF(g, cx, 4.4, q.head / 2, 3.2, q.body);
      const eyeC = type === "wolf" ? "#ffcf48" : type === "unicorn" ? "#4286e0" : type === "qilin" ? "#fff6b0" : type === "nine_tailed_fox" ? "#d9386a" : "#1a1a1a";
      if (type === "panda") {
        fillEllipseF(g, cx - 3.5, 1.5, 1.3, 1.3, "#20222a"); fillEllipseF(g, cx + 3.5, 1.5, 1.3, 1.3, "#20222a");
        rectF(g, cx - 2.5, 3, 2, 2, "#20222a"); rectF(g, cx + 0.5, 3, 2, 2, "#20222a");
        pxF(g, cx - 2, 3, "#ffffff"); pxF(g, cx + 1, 3, "#ffffff");
      } else {
        pxF(g, cx - 2, 3.5, eyeC); pxF(g, cx + 1, 3.5, eyeC);
        const earC = type === "fox" ? "#362016" : type === "nine_tailed_fox" ? "#ff6b96" : q.body;
        pxF(g, cx - q.head / 2 - 1, 2, earC); pxF(g, cx + q.head / 2, 2, earC);
      }
      if (type === "cow") { rectF(g, cx - 5, 1, 1, 2, "#f7f0dc"); rectF(g, cx + 4, 1, 1, 2, "#f7f0dc"); rectF(g, cx - 1, 6.5, 2, 1.5, "#ebafa2"); }
      else if (type === "goat") { rectF(g, cx - 4, 0.5, 1, 2, "#c9a66b"); rectF(g, cx + 3, 0.5, 1, 2, "#c9a66b"); }
      else if (type === "deer") { rectF(g, cx - 4, 0, 1, 2.5, "#784c26"); pxF(g, cx - 5, 0, "#966234"); rectF(g, cx + 3, 0, 1, 2.5, "#784c26"); pxF(g, cx + 4, 0, "#966234"); }
      else if (type === "unicorn") { rectF(g, cx, 0, 1, 2.5, "#ffe066"); }
      else if (type === "qilin") { rectF(g, cx - 2, 0, 1, 2.5, "#ffd866"); rectF(g, cx + 2, 0, 1, 2.5, "#ffd866"); pxF(g, cx - 5, 8, "#ff8838"); pxF(g, cx + 4, 8, "#ff8838"); }
      else if (type === "rabbit") { rectF(g, cx - 2, 0, 1, 3, "#f5efe6"); rectF(g, cx + 1, 0, 1, 3, "#f5efe6"); }
      else if (type === "boar") { pxF(g, cx - 3, 6.5, "#faf4e6"); pxF(g, cx + 2, 6.5, "#faf4e6"); rectF(g, cx - 1, 6.5, 2, 1.2, "#b87c6a"); }
      else if (type === "dog") { rectF(g, cx - 2, 7.2, 4, 1, "#d63830"); pxF(g, cx, 8, "#ffd858"); }
      else rectF(g, cx - 1, 6.8, 2, 1, shadeHex(q.body, 0.8));
      const legC = type === "panda" ? "#20222a" : type === "fox" ? "#2b1d16" : shadeHex(q.body, 0.85);
      for (const lx of [cx - 5, cx - 2, cx + 1, cx + 4]) {
        rectF(g, lx, 12, 2, 3, legC);
        pxF(g, lx, 15, q.dk); pxF(g, lx + 1, 15, q.dk);
      }
    } else {
      fillEllipseF(g, cx, 8, q.w / 2, q.hh + 1, q.body);
      if (type === "nine_tailed_fox") {
        for (let ti = -4; ti <= 4; ti++) {
          const ox = ti * 2.1, oy = 4.2 + Math.abs(ti) * 0.75;
          fillEllipseF(g, cx + ox, oy + 3.2, 1.35, 3.0, (ti & 1) ? "#eadcff" : "#ffffff");
          pxF(g, Math.round(cx + ox), Math.round(oy), "#ff4e84");
        }
      } else {
        const tailC = (type === "horse") ? "#2e1d14" : (type === "qilin") ? "#ff8838" : (type === "unicorn") ? "#d8b4f8" : q.body;
        fillEllipseF(g, cx, 9, 2, 2.4, tailC);
      }
      fillEllipseF(g, cx, 3.4, 2.4, 2, q.body);
      const legC = type === "panda" ? "#20222a" : type === "fox" ? "#2b1d16" : shadeHex(q.body, 0.85);
      for (const lx of [cx - 5, cx - 2, cx + 1, cx + 4]) {
        rectF(g, lx, 11, 2, 4, legC);
        pxF(g, lx, 15, q.dk); pxF(g, lx + 1, 15, q.dk);
      }
      if (type === "deer") { rectF(g, cx - 4, 0, 1, 2, "#784c26"); rectF(g, cx + 3, 0, 1, 2, "#784c26"); }
      else if (type === "qilin") { rectF(g, cx - 2, 0.5, 1, 2, "#ffd866"); rectF(g, cx + 2, 0.5, 1, 2, "#ffd866"); }
      else { pxF(g, cx - 5, 3, q.body); pxF(g, cx + 4, 3, q.body); }
    }
    return outlineSprite(cv, q.dk);
  }
  if (type === "turtle") {
    const { cv, g } = sprCtx(14, 11);
    fillEllipseF(g, 7, 5.5, 5, 3.6, "#3b7850");
    fillEllipseF(g, 7, 5.2, 3.4, 2.2, "#529864");
    rectF(g, 3, 7, 8, 1, "#c8a862");
    pxF(g, 5, 5, "#2c5e3e"); pxF(g, 9, 5, "#2c5e3e");
    if (front) {
      rectF(g, 5, 1, 4, 3, "#74ab78");
      pxF(g, 5, 2, "#141814"); pxF(g, 8, 2, "#141814");
    } else {
      rectF(g, 6, 8, 2, 2, "#74ab78");
    }
    return outlineSprite(cv, "#1b3b26");
  }
  if (type === "whale") {
    const { cv, g } = sprCtx(36, 18);
    if (front) {
      fillEllipseF(g, 18, 9, 12, 7, "#2b5478");
      fillEllipseF(g, 18, 6.5, 9, 3.5, "#43749e");
      fillEllipseF(g, 18, 13, 9, 3, "#9ec0d8");
      for (let gx = 12; gx <= 24; gx += 3) rectF(g, gx, 12, 1, 3, "#7399b8");
      pxF(g, 13, 7, "#e8f4fc"); pxF(g, 23, 7, "#e8f4fc");
      fillEllipseF(g, 5, 12, 3.2, 1.7, "#224360"); fillEllipseF(g, 31, 12, 3.2, 1.7, "#224360");
    } else {
      fillEllipseF(g, 18, 9, 6, 4.5, "#2b5478");
      fillEllipseF(g, 18, 7.2, 4.2, 2.4, "#4a7ea8");
      fillEllipseF(g, 18, 11.8, 4.2, 1.8, "#8eb2cc");
      fillEllipseF(g, 10, 6, 6, 3.6, "#36648c"); fillEllipseF(g, 26, 6, 6, 3.6, "#36648c");
      fillEllipseF(g, 10, 12, 6, 3.6, "#224360"); fillEllipseF(g, 26, 12, 6, 3.6, "#224360");
      pxF(g, 14, 7, "#7ea8ca"); pxF(g, 22, 7, "#7ea8ca");
    }
    return outlineSprite(cv, "#102236");
  }
  if (type === "penguin") {
    const { cv, g } = sprCtx(12, 13);
    if (front) {
      fillEllipseF(g, 6, 7.5, 4, 5, "#273242");
      fillEllipseF(g, 6, 8.6, 2.5, 3.4, "#f4f7fb");
      rectF(g, 4.5, 4.8, 3, 1.2, "#ffbe44");
      fillEllipseF(g, 6, 2.8, 2.4, 2, "#1e2633");
      pxF(g, 4.5, 2.4, "#ffffff"); pxF(g, 7.5, 2.4, "#ffffff");
      rectF(g, 5, 3.6, 2, 1, "#f29b2e");
      rectF(g, 1.5, 6, 1.2, 3.4, "#1c2430"); rectF(g, 9.3, 6, 1.2, 3.4, "#1c2430");
      rectF(g, 3.5, 12, 1.6, 1, "#f29b2e"); rectF(g, 7, 12, 1.6, 1, "#f29b2e");
    } else {
      fillEllipseF(g, 6, 7.5, 4, 5, "#273242");
      fillEllipseF(g, 6, 6.8, 2.4, 3.2, "#3a485e");
      fillEllipseF(g, 6, 2.8, 2.4, 2, "#1e2633");
      pxF(g, 4, 4.4, "#ffbe44"); pxF(g, 7.5, 4.4, "#ffbe44");
      rectF(g, 1.5, 6, 1.2, 3.4, "#1c2430"); rectF(g, 9.3, 6, 1.2, 3.4, "#1c2430");
      rectF(g, 3.5, 12, 1.6, 1, "#f29b2e"); rectF(g, 7, 12, 1.6, 1, "#f29b2e");
    }
    return outlineSprite(cv, "#121822");
  }
  if (type === "crab") {
    const { cv, g } = sprCtx(14, 10);
    fillEllipseF(g, 7, 5, 4.4, 2.8, "#d94e32");
    fillEllipseF(g, 7, 4.5, 2.8, 1.6, "#f2744e");
    fillEllipseF(g, 2, 3, 1.8, 1.4, "#b83822"); fillEllipseF(g, 12, 3, 1.8, 1.4, "#b83822");
    pxF(g, 2, 2, "#ffd27a"); pxF(g, 12, 2, "#ffd27a");
    for (const lx of [4.5, 7, 9.5]) { pxF(g, lx, 8.5, "#b83822"); pxF(g, lx, 1.5, "#b83822"); }
    if (front) { pxF(g, 5.5, 2.8, "#111111"); pxF(g, 8.5, 2.8, "#111111"); }
    return outlineSprite(cv, "#6e2012");
  }
  if (type === "dolphin") {
    const { cv, g } = sprCtx(20, 12);
    if (front) {
      fillEllipseF(g, 10, 6, 7, 4.4, "#4e8ec0");
      fillEllipseF(g, 10, 4.5, 5, 2, "#6eb0e2");
      fillEllipseF(g, 10, 9, 5, 2, "#e8f4fc");
      pxF(g, 7, 5, "#101822"); pxF(g, 13, 5, "#101822");
      fillEllipseF(g, 2.5, 9, 2, 1.2, "#3a72a0"); fillEllipseF(g, 17.5, 9, 2, 1.2, "#3a72a0");
    } else {
      fillEllipseF(g, 10, 6, 4.2, 3, "#4e8ec0");
      fillEllipseF(g, 10, 4.8, 2.8, 1.6, "#6eb0e2");
      fillEllipseF(g, 4.5, 5, 4.5, 2.8, "#3a72a0"); fillEllipseF(g, 15.5, 5, 4.5, 2.8, "#3a72a0");
      fillEllipseF(g, 4.5, 9, 4.5, 2.2, "#cfe6f8"); fillEllipseF(g, 15.5, 9, 4.5, 2.2, "#cfe6f8");
      fillEllipseF(g, 10, 2.4, 1.4, 1.2, "#3a72a0");
    }
    return outlineSprite(cv, "#204466");
  }
  if (type === "shark") {
    const { cv, g } = sprCtx(28, 16);
    if (front) {
      fillEllipseF(g, 14, 8, 10, 6, "#566b80");
      fillEllipseF(g, 14, 5.5, 7, 2.5, "#72899e");
      fillEllipseF(g, 14, 11.5, 7, 2.4, "#eef4f8");
      pxF(g, 10, 6, "#101820"); pxF(g, 18, 6, "#101820");
      fillEllipseF(g, 3, 12, 2.6, 1.6, "#3f5266"); fillEllipseF(g, 25, 12, 2.6, 1.6, "#3f5266");
    } else {
      fillEllipseF(g, 14, 8, 5, 4, "#566b80");
      fillEllipseF(g, 14, 6.4, 3.4, 2, "#72899e");
      fillEllipseF(g, 14, 10.6, 3.6, 1.6, "#dce6ee");
      fillEllipseF(g, 5.5, 6, 6, 3.6, "#3f5266"); fillEllipseF(g, 22.5, 6, 6, 3.6, "#3f5266");
      fillEllipseF(g, 5.5, 11, 6, 3, "#566b80"); fillEllipseF(g, 22.5, 11, 6, 3, "#566b80");
      fillEllipseF(g, 14, 2.4, 2, 1.8, "#3f5266");
    }
    return outlineSprite(cv, "#223040");
  }
  if (type === "mermaid") {   // 沧海鲛人正/背视（v1.0.1 / v0.19.1 高精版）
    const { cv, g } = sprCtx(20, 18);
    if (front) {
      fillEllipseF(g, 10, 5.0, 3.6, 3.0, "#ee7844");
      fillEllipseF(g, 10, 4.4, 2.6, 2.4, "#fae0c8");
      pxF(g, 10, 1.8, "#ffe678");
      pxF(g, 8.8, 4.2, "#1c324e"); pxF(g, 11.2, 4.2, "#1c324e");
      rectF(g, 7.6, 6.8, 4.8, 3.2, "#f7dac0");
      rectF(g, 8.0, 7.4, 4.0, 1.4, "#6edcf2");
      fillEllipseF(g, 10, 11.8, 2.6, 2.8, "#2cb898");
      pxF(g, 10, 11.2, "#a8fff0");
      fillEllipseF(g, 7.0, 15.0, 2.2, 1.4, "#54e2c6"); fillEllipseF(g, 13.0, 15.0, 2.2, 1.4, "#54e2c6");
    } else {
      fillEllipseF(g, 10, 5.6, 3.8, 3.8, "#ee7844");
      pxF(g, 10, 1.8, "#ffe678");
      fillEllipseF(g, 10, 11.6, 2.6, 3.0, "#1e967e");
      pxF(g, 10, 11.4, "#7ef8e4");
      fillEllipseF(g, 7.0, 15.0, 2.2, 1.4, "#40c9ae"); fillEllipseF(g, 13.0, 15.0, 2.2, 1.4, "#40c9ae");
    }
    return outlineSprite(cv, "#14473e");
  }
  if (type === "koi" || type === "moonfish") {
    const isKoi = type === "koi";
    const body = isKoi ? "#f8f4ec" : "#7fd4f8";
    const acc = isKoi ? "#e84828" : "#d8f6ff";
    const fin = isKoi ? "#f29b30" : "#4a98d8";
    const dk = isKoi ? "#7a2616" : "#1c4b78";
    const { cv, g } = sprCtx(8, 8);
    if (front) {
      fillEllipseF(g, 4, 4, 2.6, 2.6, body);
      rectF(g, 3, 2, 2, 2, acc);
      pxF(g, 2.4, 3.4, "#101820"); pxF(g, 5.4, 3.4, "#101820");
      fillEllipseF(g, 4, 6.5, 1.5, 1, fin);
    } else {
      fillEllipseF(g, 4, 4, 2.2, 2.2, body);
      rectF(g, 3, 3, 2, 2, acc);
      fillEllipseF(g, 1.6, 2.6, 1.4, 1.4, fin); fillEllipseF(g, 6.4, 2.6, 1.4, 1.4, fin);
      fillEllipseF(g, 1.6, 5.6, 1.4, 1.4, fin); fillEllipseF(g, 6.4, 5.6, 1.4, 1.4, fin);
    }
    return outlineSprite(cv, dk);
  }
  if (type === "otter") {
    const { cv, g } = sprCtx(12, 11);
    fillEllipseF(g, 6, 6, 3.8, 3.4, "#7d5236");
    if (front) {
      fillEllipseF(g, 6, 3.5, 2.6, 2.2, "#8a5c3e");
      pxF(g, 4.8, 3, "#141210"); pxF(g, 7.2, 3, "#141210");
      rectF(g, 5, 4.5, 2, 1, "#efe2ce");
    } else {
      fillEllipseF(g, 6, 9, 1.8, 1.6, "#664028");
    }
    return outlineSprite(cv, "#362012");
  }
  if (type === "xuanwu") {
    const { cv, g } = sprCtx(24, 20);
    fillEllipseF(g, 12, 11.4, 7.8, 5.2, "#1e423b");
    fillEllipseF(g, 12, 9.6, 5.8, 3.6, "#326e5f");
    pxF(g, 9.5, 9.5, "#f2c864"); pxF(g, 14.5, 9.5, "#f2c864"); pxF(g, 12, 8.2, "#f2c864");
    // 盘绕龟背并昂首的青灵蛇
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      fillEllipseF(g, 7.5 + t * 8.5, 11.5 - t * 6.5, 1.2, 1.1, "#48d4bc");
    }
    fillEllipseF(g, 15.8, 4.2, 1.9, 1.4, "#6ef0d8");
    pxF(g, 15.2, 3.8, "#fff69e"); pxF(g, 17.6, 4.2, "#ff5470");
    rectF(g, 5.5, 15.0, 2.6, 2.4, "#29594e"); rectF(g, 15.9, 15.0, 2.6, 2.4, "#29594e");
    if (front) {
      fillEllipseF(g, 12, 14.6, 2.8, 2.2, "#468a78");
      pxF(g, 10.6, 14.2, "#ffe878"); pxF(g, 13.4, 14.2, "#ffe878");
    } else {
      rectF(g, 11, 16.2, 2, 2.2, "#356e60");
    }
    return outlineSprite(cv, "#102622");
  }
  if (type === "kunpeng") {
    const { cv, g } = sprCtx(40, 22);
    // 左右垂天羽翼长鳍
    for (const side of [-1, 1]) {
      for (let s = 0; s <= 8; s++) {
        const u = s / 8;
        fillEllipseF(g, 20 + side * (7 + u * 11.5), 11.5 + u * 2.4, 2.6 - u * 1.2, 1.5, u < 0.55 ? "#245ea3" : u < 0.85 ? "#58cce8" : "#ffe480");
      }
    }
    if (front) {
      fillEllipseF(g, 20, 11.0, 9.2, 5.8, "#183766");
      fillEllipseF(g, 20, 8.4, 6.8, 2.8, "#2c64ab");
      fillEllipseF(g, 20, 14.2, 7.2, 2.4, "#58cce8");
      pxF(g, 15.2, 10.4, "#ffe878"); pxF(g, 24.8, 10.4, "#ffe878");
      pxF(g, 20, 7.6, "#ffe484"); pxF(g, 17.5, 8.4, "#8ef6ff"); pxF(g, 22.5, 8.4, "#8ef6ff");
    } else {
      fillEllipseF(g, 20, 11.0, 7.4, 4.8, "#183766");
      fillEllipseF(g, 20, 8.8, 5.2, 2.4, "#2c64ab");
      fillEllipseF(g, 15.5, 7.2, 3.8, 2.0, "#4cb8e8"); fillEllipseF(g, 24.5, 7.2, 3.8, 2.0, "#4cb8e8");
      pxF(g, 20, 8.6, "#ffe484");
    }
    return outlineSprite(cv, "#0b1930");
  }
  // fish（鱼群）：正/背视三阶银蓝小圆身 + 对称尾
  const { cv, g } = sprCtx(6, 6);
  if (front) {
    fillEllipseF(g, 3, 3, 2.2, 2.2, "#4e98c8");
    rectF(g, 2, 3, 2, 2, "#d8f0fc");
    pxF(g, 1, 2, "#0e2438"); pxF(g, 4, 2, "#0e2438");
    rectF(g, 2, 5, 2, 1, "#2f6b9a");
  } else {
    fillEllipseF(g, 3, 2.5, 2.2, 1.8, "#4e98c8");
    rectF(g, 2, 2, 2, 1, "#a8dcf8");
    rectF(g, 1, 4, 4, 2, "#2f6b9a");
  }
  return cv;
}

// ============================================================
// 河流 / 新工坊建筑 / 咖啡田（v0.3.0 契约 API，S7 渲染消费）
// ============================================================
const RIVER_VARIANTS = ["#2f7a8a", "#33808f", "#378795", "#3b8e9b"];   // 比海亮、偏青绿
function riverSprite(v, frame) {
  return sprGet(`r${v}_${frame}`, () =>
    bakeWater(v, frame, RIVER_VARIANTS[v], shade(RIVER_VARIANTS[v], 1.25), "#dff2fc", 3));
}

// 工坊/娱乐/奇观地标建筑：16×24~28 画布，底部 16 行锚定 tile、上部向上探出；v=hash 变体（0-3）
function buildingSprite(tile, v) {
  return sprGet(`bd${tile}_${v}`, () => {
    const H = (tile === T.LIGHTHOUSE || tile === T.MUSEUM || tile === T.FERRIS) ? 28 : (tile === T.WINDMILL || tile === T.OBSERVATORY || tile === T.ACADEMY || tile === T.MONUMENT || tile === T.RUIN || tile === T.MARKET || tile === T.PARK_GATE || tile === T.CAROUSEL || tile === T.COASTER) ? 26 : 24;
    const { cv, g } = sprCtx(SPR, H);
    const y0 = H - 16;   // tile 顶对应画布 y=y0
    if (tile === T.WELL) {   // 青瓦井亭 + 苔石圆井 + 辘轳木桶
      fillEllipseF(g, 8, y0 + 11, 6.4, 4.2, "#7d8894");
      fillEllipseF(g, 8, y0 + 10.5, 5.4, 3.4, "#a2aebc");
      fillEllipseF(g, 8, y0 + 10.5, 3.6, 2.2, "#24627a");
      pxF(g, 7, y0 + 10, "#7cd4e8"); pxF(g, 3, y0 + 12, "#58944c"); // 碧水波光与井苔
      rectF(g, 3, y0, 1, 11, "#7a5430"); rectF(g, 12, y0, 1, 11, "#7a5430");
      rectF(g, 1, y0 - 1, 14, 1, "#3a5266"); rectF(g, 2, y0 - 2, 12, 1, "#4c6a82");
      rectF(g, 4, y0 - 3, 8, 1, "#62849e");                        // 青瓦遮雨小井亭
      rectF(g, 4, y0 + 2, 8, 1, "#9c6e42");
      rectF(g, 8, y0 + 2, 1, 5, "#dfd0b2");
      rectF(g, 6, y0 + 6, 4, 3, "#9e6e3e"); rectF(g, 6, y0 + 7, 4, 1, "#5c3e20");
    } else if (tile === T.BREWERY) {   // 酒坊：木筋粉墙 + 朱瓦挑檐 + 金边酒幌 + 双橡木酒桶
      rectF(g, 2, y0 + 7, 12, 9, "#f0e4cc");
      rectF(g, 11, y0 + 7, 3, 9, "#d4c4a4");
      rectF(g, 2, y0 + 7, 1, 9, "#784e2c"); rectF(g, 13, y0 + 7, 1, 9, "#5e3c20");
      rectF(g, 2, y0 + 15, 12, 1, "#7c7062");
      for (let y = y0 + 1; y < y0 + 7; y++) {
        const k = (y - y0 - 1) / 6;
        const hw = 2 + Math.round(k * 6);
        rectF(g, 8 - hw, y, hw * 2, 1, (y & 1) ? "#9e4234" : "#b85242");
      }
      rectF(g, 6, y0 + 10, 4, 6, "#4d2e18"); pxF(g, 4, y0 + 10, "#ffe27a");
      rectF(g, 13, y0 - 4, 1, 8, "#5c3d20");
      rectF(g, 14, y0 - 4, 2, 4, "#d94638"); pxF(g, 14, y0 - 3, "#ffe28a"); // 鎏金红酒幌
      rectF(g, 1, y0 + 11, 3, 4, "#b88244"); rectF(g, 1, y0 + 12, 3, 1, "#5c4024"); // 箍铁橡木桶
      rectF(g, 11, y0 + 12, 3, 3, "#a67238");
    } else if (tile === T.PRESS) {   // 压榨坊：飞檐木棚 + 螺旋木榨机 + 鲜果满槽 + 果汁陶瓮
      rectF(g, 2, y0 + 4, 1, 12, "#7a5430"); rectF(g, 13, y0 + 4, 1, 12, "#7a5430");
      rectF(g, 1, y0 + 3, 14, 1, "#7c5230"); rectF(g, 2, y0 + 1, 12, 2, "#a66e3e");
      rectF(g, 4, y0, 8, 1, "#c2844c");
      rectF(g, 3, y0 + 10, 9, 5, "#8f6338"); rectF(g, 3, y0 + 10, 9, 1, "#b5824e");
      rectF(g, 4, y0 + 8, 7, 2, "#d64242");
      pxF(g, 5, y0 + 7, "#f4b43a"); pxF(g, 7, y0 + 7, "#e85858"); pxF(g, 9, y0 + 8, "#88c84e");
      rectF(g, 7, y0 + 4, 2, 6, "#5c4022"); rectF(g, 5, y0 + 5, 6, 1, "#8c6238"); // 螺旋横杠
      rectF(g, 12, y0 + 12, 3, 3, "#c97a4b"); pxF(g, 13, y0 + 11, "#ffe28a");     // 果汁陶瓮
    } else if (tile === T.PAVILION) {   // 飞檐朱柱六角凉亭 + 琉璃宝顶 + 石桌对弈
      rectF(g, 1, y0 + 14, 14, 2, "#9aa2ae");
      rectF(g, 3, y0 + 6, 1, 8, "#a83e32"); rectF(g, 12, y0 + 6, 1, 8, "#a83e32");
      rectF(g, 5, y0 + 7, 1, 7, "#872f25"); rectF(g, 10, y0 + 7, 1, 7, "#872f25");
      for (let y = 0; y < 6; y++) {
        const w = 4 + y * 2;
        rectF(g, 8 - w / 2, y0 + y, w, 1, y % 2 === 0 ? "#c45242" : "#a33f32");
      }
      pxF(g, 0, y0 + 4, "#d96854"); pxF(g, 15, y0 + 4, "#d96854"); // 飞檐翘角
      rectF(g, 7, y0 - 2, 2, 2, "#f0c45a");                        // 鎏金攒尖宝顶
      rectF(g, 7, y0 + 11, 2, 3, "#c2cad6");                       // 亭心石桌
      rectF(g, 4, y0 + 12, 2, 2, "#86909e"); rectF(g, 10, y0 + 12, 2, 2, "#86909e");
    } else if (tile === T.THEATER) {   // 雕梁画栋古戏台：须弥石座 + 飞檐藻井 + 锦绣帷幕与红灯笼
      rectF(g, 1, y0 + 11, 14, 5, "#988a78"); rectF(g, 1, y0 + 15, 14, 1, "#665c4e");
      rectF(g, 2, y0 + 10, 12, 1, "#c89c62");
      rectF(g, 2, y0 + 3, 1, 7, "#a83c30"); rectF(g, 13, y0 + 3, 1, 7, "#a83c30");
      rectF(g, 0, y0 + 2, 16, 1, "#2f4658"); rectF(g, 2, y0 + 1, 12, 1, "#3f5d75");
      rectF(g, 4, y0, 8, 1, "#537894"); pxF(g, 7, y0 - 1, "#e8be58"); pxF(g, 8, y0 - 1, "#e8be58");
      pxF(g, 1, y0 + 4, "#ff5a3c"); pxF(g, 14, y0 + 4, "#ff5a3c"); // 檐角宫灯
      rectF(g, 3, y0 + 3, 10, 7, "#3d2518");
      rectF(g, 3, y0 + 3, 2, 6, "#cf3e36"); rectF(g, 11, y0 + 3, 2, 6, "#cf3e36");
      rectF(g, 5, y0 + 3, 6, 1, "#f0be52");                        // 金绣额幔
      fillEllipseF(g, 8, y0 + 7, 1.6, 1.6, "#ecc05a");
    } else if (tile === T.ARENA) {   // 古罗马拱券斗兽场：双层石拱外墙 + 金沙决斗场 + 双旌旗
      fillEllipseF(g, 8, y0 + 10, 7.2, 5.2, "#c4b59b");
      fillEllipseF(g, 8, y0 + 9.5, 6.2, 4.2, "#9c8d74");
      fillEllipseF(g, 8, y0 + 10, 4.2, 2.6, "#e4cf9c");
      for (const ax of [3, 6, 9, 12]) {
        rectF(g, ax, y0 + 12, 1, 2, "#574d3f");                    // 外圈石拱门洞
      }
      rectF(g, 3, y0 + 2, 1, 4, "#7a5a30"); rectF(g, 4, y0 + 2, 2, 2, "#d94638");
      rectF(g, 12, y0 + 2, 1, 4, "#7a5a30"); rectF(g, 13, y0 + 2, 2, 2, "#3b78c2");
    } else if (tile === T.PARK_GATE) {   // 游乐园迎宾门楼（v0.18.0 精绘）：16×26 童话红蓝尖顶双塔 + 鎏金星徽拱廊 + 红毯彩旗
      rectF(g, 1, y0 + 13, 14, 3, "#c7bfb0");
      rectF(g, 6, y0 + 12, 4, 4, "#cf3e36");                         // 迎宾红毯台阶
      // 左右奶油石砌圆塔与彩瓦尖顶
      rectF(g, 1, y0 + 1, 4, 13, "#f4ead8"); rectF(g, 4, y0 + 1, 1, 13, "#d4c4aa");
      rectF(g, 11, y0 + 1, 4, 13, "#f4ead8"); rectF(g, 14, y0 + 1, 1, 13, "#d4c4aa");
      for (let r = 0; r < 5; r++) {
        const w = 6 - r;
        rectF(g, 3 - (w >> 1), y0 - r, w, 1, r & 1 ? "#e25244" : "#c93b2e");
        rectF(g, 13 - (w >> 1), y0 - r, w, 1, r & 1 ? "#4a86d4" : "#366cb5");
      }
      pxF(g, 3, y0 - 5, "#ffd866"); pxF(g, 13, y0 - 5, "#ffd866");   // 双塔金风标
      pxF(g, 2, y0 + 5, "#46648c"); pxF(g, 12, y0 + 5, "#46648c");   // 塔楼小拱窗
      // 中央鎏金拱桥门楣与暖光球灯
      rectF(g, 5, y0 + 2, 6, 3, "#e8b246");
      rectF(g, 5, y0 + 2, 6, 1, "#ffe28a");
      rectF(g, 7, y0 + 1, 2, 2, "#cf3e36"); pxF(g, 7, y0 + 1, "#fff2a6"); // 星徽门额
      rectF(g, 5, y0 + 5, 6, 8, "#2d2236");
      rectF(g, 6, y0 + 5, 4, 1, "#4a3a58");
      pxF(g, 5, y0 + 6, "#ffe898"); pxF(g, 10, y0 + 6, "#ffe898");  // 门廊迎宾球灯
      // 跨塔缤纷三角彩旗串
      for (const [fx, fc] of [[5, "#ff5c5c"], [7, "#58b8ff"], [9, "#ffd24c"], [10, "#68d876"]]) {
        pxF(g, fx, y0 - 2, fc); pxF(g, fx, y0 - 1, fc);
      }
    } else if (tile === T.FERRIS) {   // 琉璃彩舱大摩天轮（v0.18.0 精绘）：16×28 双桁架底座 + 双层鎏金钢圈 + 八座亮窗彩舱
      rectF(g, 2, y0 + 14, 12, 2, "#8c857b");
      rectF(g, 3, y0 + 13, 10, 1, "#dfd4c0");                        // 登舱月台
      // A 字斜撑钢桁架
      for (let i = 0; i < 10; i++) {
        const dy = y0 + 4 + i;
        rectF(g, 7 - (i >> 1), dy, 2, 1, "#5d6b7d");
        rectF(g, 8 + (i >> 1), dy, 2, 1, "#475363");
      }
      const cx2 = 8, cy2 = y0 + 2, R2 = 6.6;
      // 外层白金观景大轮圈与内层副圈
      for (let a = 0; a < 24; a++) {
        const ang = (a / 24) * Math.PI * 2;
        pxF(g, Math.round(cx2 + Math.cos(ang) * R2), Math.round(cy2 + Math.sin(ang) * R2), a & 1 ? "#eef4fc" : "#9cb2cc");
        pxF(g, Math.round(cx2 + Math.cos(ang) * 3.8), Math.round(cy2 + Math.sin(ang) * 3.8), "#e6bd62");
      }
      const cabCols = ["#e04842", "#f0a438", "#3e8ede", "#56b862", "#b266d8", "#42bfc4", "#e8688c", "#d9b43c"];
      for (let a = 0; a < 8; a++) {
        const ang = a * Math.PI / 4;
        for (let rr = 1.6; rr < R2; rr += 1.3) {
          pxF(g, Math.round(cx2 + Math.cos(ang) * rr), Math.round(cy2 + Math.sin(ang) * rr), "#b4c4d8");
        }
        const gx = Math.round(cx2 + Math.cos(ang) * R2) - 1;
        const gy = Math.round(cy2 + Math.sin(ang) * R2);
        rectF(g, Math.max(0, Math.min(13, gx)), Math.max(0, Math.min(25, gy)), 3, 2, cabCols[a]);
        pxF(g, Math.max(0, Math.min(14, gx + 1)), Math.max(0, Math.min(25, gy)), "#fff6c4"); // 吊舱玻璃暖窗
      }
      fillEllipseF(g, cx2, cy2, 1.8, 1.8, "#f0be4e");
      pxF(g, cx2, cy2, "#fff8cc");
    } else if (tile === T.CAROUSEL) {   // 鎏金华盖旋转木马（v0.18.0 精绘）：16×26 红白金扇贝尖顶 + 雕花金柱 + 三匹彩鞍骏马
      rectF(g, 1, y0 + 13, 14, 3, "#8f5830");
      rectF(g, 2, y0 + 12, 12, 2, "#e8c472");                        // 鎏金旋转圆台
      // 红白金条纹圆锥华盖（y = y0-3 .. y0+3）
      for (let ry = 0; ry < 7; ry++) {
        const yy = y0 + 3 - ry;
        const half = Math.max(1, 7 - ry);
        for (let sx = 8 - half; sx < 8 + half; sx++) {
          const st = ((sx + ry) >> 1) % 3;
          pxF(g, sx, yy, st === 0 ? "#d94662" : st === 1 ? "#fff7ea" : "#f0be52");
        }
      }
      rectF(g, 1, y0 + 4, 14, 1, "#f5cc64");                         // 扇贝金流苏垂边
      rectF(g, 7, y0 - 5, 2, 2, "#ffd866"); pxF(g, 7, y0 - 6, "#ffffff"); // 宝珠顶冠
      rectF(g, 7, y0 + 5, 2, 8, "#d49b42"); rectF(g, 7, y0 + 5, 1, 8, "#ffe496"); // 雕花金中柱
      for (const px2 of [3, 12]) rectF(g, px2, y0 + 5, 1, 8, "#e6d4b2");
      // 左白马（红金鞍）+ 右粉紫飞马（蓝金鞍）
      fillEllipseF(g, 4.2, y0 + 9.5, 2.3, 1.3, "#faf6ee");
      rectF(g, 5, y0 + 8, 2, 2, "#faf6ee"); pxF(g, 4, y0 + 9, "#d94638"); pxF(g, 6, y0 + 8, "#1c1c24");
      fillEllipseF(g, 11.8, y0 + 10.2, 2.3, 1.3, "#e6ccf8");
      rectF(g, 12.5, y0 + 8.5, 2, 2, "#e6ccf8"); pxF(g, 11.5, y0 + 10, "#3e86d4"); pxF(g, 13.5, y0 + 9, "#1c1c24");
    } else if (tile === T.COASTER) {   // 飞龙木架过山车（v0.18.0 精绘）：16×26 密排木桁架高桥 + 双层银钢轨 + 红金双节列车
      // 交叉木桁架立柱群
      for (let x = 1; x < 15; x += 3) {
        const topY = y0 + 6 - Math.round(Math.sin((x / 15) * Math.PI * 1.6) * 4);
        rectF(g, x, topY + 1, 1, y0 + 15 - topY, "#7d5530");
        if (x + 2 < 15) {
          for (let yy = topY + 3; yy < y0 + 14; yy += 3) rectF(g, x, yy, 3, 1, "#9c6d40");
        }
      }
      rectF(g, 1, y0 + 14, 14, 2, "#634325");
      // 高低回环银色双钢轨与枕木
      for (let x = 0; x < 16; x++) {
        const ty = y0 + 6 - Math.round(Math.sin((x / 15) * Math.PI * 1.6) * 4);
        pxF(g, x, ty + 2, "#8f5d32");
        pxF(g, x, ty + 1, "#728296");
        pxF(g, x, ty, "#dce6f2");
      }
      // 爬坡飞驰的红金双节飞车（坡顶偏右）
      rectF(g, 4, y0, 4, 2, "#d93e34"); rectF(g, 4, y0, 3, 1, "#ff7868"); pxF(g, 7, y0 + 1, "#ffd866");
      rectF(g, 0, y0 + 2, 3, 2, "#e68a32"); pxF(g, 1, y0 + 2, "#ffe07a");
    } else if (tile === T.BONFIRE) {   // 篝火广场（v0.9.0）：鹅卵石火塘 + 原木围坐长凳 + 柴火堆与炭火（跃动火舌由渲染层绘制）
      fillEllipseF(g, 8, y0 + 9, 6.8, 5.2, "#8f8678");                // 广场石坪
      fillEllipseF(g, 8, y0 + 9, 5.2, 3.8, "#6e665a");
      rectF(g, 1, y0 + 7, 2, 5, "#7a5430"); rectF(g, 13, y0 + 7, 2, 5, "#7a5430");   // 左右木长凳
      rectF(g, 4, y0 + 14, 8, 2, "#7a5430"); rectF(g, 4, y0 + 2, 8, 2, "#8a6236");   // 前后木长凳
      fillEllipseF(g, 8, y0 + 9, 3.5, 2.4, "#45423e");                // 灰烬石圈
      for (let a = 0; a < 8; a++) {
        const sx = Math.round(8 + Math.cos(a * Math.PI / 4) * 3.6);
        const sy = Math.round(y0 + 9 + Math.sin(a * Math.PI / 4) * 2.5);
        pxF(g, sx, sy, "#aeb2ba");
      }
      rectF(g, 5, y0 + 8, 6, 2, "#6b4423");                           // 交叉柴堆
      rectF(g, 6, y0 + 7, 4, 2, "#8a5a2e");
      rectF(g, 6, y0 + 8, 4, 2, "#e05a28");                           // 底火红炭
      rectF(g, 7, y0 + 7, 2, 2, "#ffae42");
    } else if (tile === T.LIGHTHOUSE) {   // 海岸灯塔（v0.9.0）：16×28 礁石基座 + 红白条纹锥塔 + 玻璃灯室与铜顶
      fillEllipseF(g, 8, y0 + 13, 6.5, 3, "#686e78");                 // 礁石台基
      rectF(g, 3, y0 + 10, 10, 4, "#7c828d");
      for (let row = 0; row < 15; row++) {                            // 塔身向上收分（y = y0-5 .. y0+9）
        const yy = y0 + 9 - row;
        const half = row < 4 ? 4 : row < 10 ? 3 : 2;
        const redBand = ((row >> 2) & 1) === 1;
        const col = redBand ? "#c94638" : "#efe8d8";
        const dark = redBand ? "#9e3226" : "#cfc6b2";
        rectF(g, 8 - half, yy, half * 2, 1, col);
        rectF(g, 8 + half - 1, yy, 1, 1, dark);                       // 背光侧立体暗边
      }
      rectF(g, 7, y0 + 9, 2, 4, "#3e2a1c");                           // 塔门
      pxF(g, 7, y0 + 2, "#3a4658"); pxF(g, 7, y0 - 2, "#3a4658");     // 瞭望窄窗
      rectF(g, 4, y0 - 6, 8, 1, "#3d434d");                           // 铁栏挑台
      rectF(g, 5, y0 - 9, 6, 3, "#9ad8f8");                           // 玻璃灯室
      rectF(g, 6, y0 - 9, 4, 3, "#fff09c");                           // 灯芯暖光
      rectF(g, 5, y0 - 10, 6, 1, "#486b64");                          // 铜绿穹顶
      rectF(g, 6, y0 - 11, 4, 1, "#588078");
      rectF(g, 7, y0 - 12, 2, 1, "#e8be58");                          // 避雷金针
    } else if (tile === T.WINDMILL) {   // 风车磨坊（v0.9.0）：16×26 八角石基 + 木筋磨坊楼 + 茅草圆顶（四翼风帆由渲染层动态旋转）
      fillEllipseF(g, 8, y0 + 13, 6.4, 2.8, "#80848c");               // 石砌基盘
      rectF(g, 3, y0 + 8, 10, 6, "#989ca6");
      rectF(g, 11, y0 + 8, 2, 6, "#7a7e88");                          // 右侧暗部
      for (let row = 0; row < 8; row++) {                             // 木筋泥墙塔身（y = y0 .. y0+7）
        const yy = y0 + 7 - row;
        const half = row < 4 ? 4 : 3;
        rectF(g, 8 - half, yy, half * 2, 1, "#dfd2b4");
        rectF(g, 8 + half - 1, yy, 1, 1, "#c2b393");
      }
      rectF(g, 5, y0 + 3, 6, 1, "#7a5632");                           // 木筋横梁
      rectF(g, 7, y0 + 10, 2, 4, "#4a2e18");                          // 磨坊木门
      rectF(g, 2, y0 + 11, 2, 3, "#d9c27a");                          // 门前麦袋
      for (let row = 0; row < 4; row++) {                             // 锥形木瓦顶（y = y0-4 .. y0-1）
        const w = 8 - row * 2;
        rectF(g, 8 - w / 2, y0 - 1 - row, w, 1, row < 2 ? "#8c6236" : "#a47644");
      }
      rectF(g, 7, y0 - 1, 2, 2, "#4a3520");                           // 风翼中心轴毂
    } else if (tile === T.OBSERVATORY) {   // 星象台奇观（v0.9.0）：16×26 大理石高台 + 群青星宫 + 银蓝观测穹顶与黄铜望远镜
      rectF(g, 1, y0 + 12, 14, 4, "#b8c0ce");                         // 大理石基座
      rectF(g, 1, y0 + 15, 14, 1, "#8d96a6");
      rectF(g, 6, y0 + 12, 4, 4, "#d8dfec");                          // 台阶
      rectF(g, 2, y0 + 5, 12, 7, "#dce3f0");                          // 洁白圆厅
      rectF(g, 12, y0 + 5, 2, 7, "#b4bed0");                          // 圆厅暗部
      rectF(g, 2, y0 + 5, 12, 1, "#d9a84e");                          // 金色星盘腰线
      rectF(g, 4, y0 + 7, 2, 4, "#466296"); rectF(g, 10, y0 + 7, 2, 4, "#466296"); // 拱窗
      rectF(g, 7, y0 + 8, 2, 4, "#2c3a58");                           // 星宫大门
      for (let row = 0; row < 6; row++) {                             // 银蓝半球穹顶（y = y0-1 .. y0+4）
        const w = 12 - (row >= 4 ? (row - 3) * 4 : row >= 2 ? 2 : 0);
        rectF(g, 8 - w / 2, y0 + 4 - row, w, 1, row < 3 ? "#6286c2" : "#82a6de");
      }
      rectF(g, 7, y0 - 1, 2, 5, "#1b2438");                           // 穹顶天窗狭缝
      rectF(g, 8, y0 - 3, 2, 3, "#d9a84e");                           // 探出的黄铜望远镜筒
      pxF(g, 9, y0 - 4, "#ffe28a"); pxF(g, 10, y0 - 4, "#9ad8f8");    // 镜口星芒反光
      pxF(g, 5, y0 - 3, "#e8c468"); pxF(g, 4, y0 - 2, "#e8c468");     // 浑天仪金环侧影
    } else if (tile === T.ACADEMY) {   // 学堂（v0.10.0）：16×26 青石台基 + 朱柱粉墙 + 黛青重檐飞角 + 匾额书卷
      rectF(g, 1, y0 + 13, 14, 3, "#9aa2ad");                         // 青石台基
      rectF(g, 1, y0 + 15, 14, 1, "#727a86");
      rectF(g, 6, y0 + 13, 4, 3, "#c4ccd6");                          // 御路石阶
      rectF(g, 2, y0 + 6, 12, 7, "#efe7d6");                          // 白粉书斋墙
      rectF(g, 12, y0 + 6, 2, 7, "#d4cab6");
      for (const cx2 of [2, 5, 10, 13]) rectF(g, cx2, y0 + 6, 1, 7, "#a84232"); // 朱漆廊柱
      rectF(g, 3, y0 + 8, 2, 3, "#d9b466"); rectF(g, 11, y0 + 8, 2, 3, "#d9b466"); // 暖光书格窗
      rectF(g, 6, y0 + 8, 4, 5, "#4a2e1c");                           // 讲堂木门
      rectF(g, 6, y0 + 6, 4, 1, "#d9a84e");                           // 金字匾额
      // 下层飞檐（y = y0+3 .. y0+5）
      rectF(g, 0, y0 + 5, 16, 1, "#2d4252");
      pxF(g, 0, y0 + 4, "#3e586c"); pxF(g, 15, y0 + 4, "#3e586c");    // 翼角起翘
      rectF(g, 1, y0 + 4, 14, 1, "#364f63");
      rectF(g, 2, y0 + 3, 12, 1, "#436078");
      // 上层歇山重檐（y = y0-2 .. y0+2）
      rectF(g, 4, y0 + 2, 8, 1, "#a84232");                           // 斗拱额枋
      rectF(g, 2, y0 + 1, 12, 1, "#2d4252");
      pxF(g, 1, y0, "#3e586c"); pxF(g, 14, y0, "#3e586c");            // 上檐飞角
      rectF(g, 3, y0, 10, 1, "#364f63");
      rectF(g, 4, y0 - 1, 8, 1, "#436078");
      rectF(g, 5, y0 - 2, 6, 1, "#587994");                           // 正脊
      pxF(g, 4, y0 - 3, "#d9a84e"); pxF(g, 11, y0 - 3, "#d9a84e");    // 鸱吻金饰
      rectF(g, 2, y0 + 13, 3, 2, "#f5eedc"); pxF(g, 3, y0 + 13, "#436078"); // 阶前竹简书卷
    } else if (tile === T.MONUMENT) {   // 纪功碑（v0.10.0）：16×26 汉白玉三重台基 + 青石方碑 + 鎏金铭文与宝顶
      rectF(g, 1, y0 + 13, 14, 3, "#c2c8d4");                         // 下层汉白玉台基
      rectF(g, 1, y0 + 15, 14, 1, "#929aa8");
      rectF(g, 3, y0 + 11, 10, 2, "#dce2ec");                         // 中层须弥座
      rectF(g, 4, y0 + 10, 8, 1, "#eef2f8");                          // 上层莲瓣托座
      rectF(g, 5, y0 - 1, 6, 11, "#566270");                          // 青灰花岗碑身
      rectF(g, 10, y0 - 1, 1, 11, "#3f4854");                         // 碑侧立体暗边
      rectF(g, 5, y0 - 1, 1, 11, "#6e7c8d");                          // 碑左亮棱
      // 碑面竖排鎏金铭文点刻
      for (let ry = y0 + 1; ry <= y0 + 8; ry += 2) {
        pxF(g, 7, ry, "#e8c266");
        if (ry <= y0 + 7) pxF(g, 8, ry + 1, "#d9a84e");
      }
      rectF(g, 4, y0 - 3, 8, 2, "#6a7788");                           // 碑额横冠
      rectF(g, 5, y0 - 4, 6, 1, "#8391a3");
      rectF(g, 7, y0 - 6, 2, 2, "#e8be58");                           // 鎏金宝顶
      pxF(g, 7, y0 - 7, "#fff2a6"); pxF(g, 8, y0 - 7, "#fff2a6");
      pxF(g, 2, y0 + 12, "#d9483b"); pxF(g, 13, y0 + 12, "#d9483b");  // 台角祈福红绸
    } else if (tile === T.RUIN) {   // 上古遗迹秘境（v0.16.0）：16×26 三类古迹变体（星陨祭坛/沧海神龛/山海石窟）
      const kind = v % 3;
      rectF(g, 1, y0 + 12, 14, 3, "#646e6a");
      rectF(g, 2, y0 + 10, 12, 3, "#7f8a84");
      rectF(g, 3, y0 + 9, 10, 2, "#9ca69e");
      rectF(g, 2, y0 + 12, 3, 2, "#4f8a4c"); rectF(g, 11, y0 + 11, 3, 2, "#5ca054");
      if (kind === 0) {
        rectF(g, 2, y0 + 1, 2, 10, "#b8c0ba"); rectF(g, 2, y0 + 1, 1, 10, "#dce4de");
        rectF(g, 12, y0 + 4, 2, 7, "#adb6b0"); rectF(g, 12, y0 + 4, 1, 7, "#d2dad4");
        pxF(g, 2, y0 + 1, "#5ca054"); pxF(g, 13, y0 + 4, "#4f8a4c");
        fillEllipseF(g, 8, y0 + 9.5, 4.2, 2.0, "#4c756e");
        fillEllipseF(g, 8, y0 + 9.5, 2.8, 1.3, "#7cebe0");
        rectF(g, 7, y0 - 1, 2, 5, "#4fd4c8");
        rectF(g, 6, y0, 4, 3, "#7af5e8");
        pxF(g, 7, y0 + 1, "#e8ffff"); pxF(g, 8, y0, "#ffffff");
        pxF(g, 5, y0 - 2, "#ffe68a"); pxF(g, 10, y0 + 2, "#ffe68a");
      } else if (kind === 1) {
        rectF(g, 3, y0, 2, 10, "#9aa6a8"); rectF(g, 11, y0 + 2, 2, 8, "#8c989a");
        rectF(g, 3, y0 - 2, 7, 2, "#b4c0c2"); rectF(g, 4, y0 - 3, 5, 1, "#d2dede");
        pxF(g, 9, y0 - 2, "#5ca054"); pxF(g, 3, y0 + 4, "#4f8a4c");
        fillEllipseF(g, 8, y0 + 6.5, 2.6, 2.4, "#38b8cc");
        fillEllipseF(g, 7.6, y0 + 6.2, 1.6, 1.4, "#92f4ff");
        pxF(g, 7, y0 + 6, "#ffffff");
        rectF(g, 6, y0 + 9, 4, 1, "#e0b458");
      } else {
        fillEllipseF(g, 8, y0 + 4, 5.5, 6.2, "#5e6868");
        fillEllipseF(g, 7.5, y0 + 3.5, 4.4, 5.0, "#758080");
        rectF(g, 5, y0 - 1, 6, 10, "#3a6b5c");
        rectF(g, 6, y0, 4, 8, "#4e8c78");
        pxF(g, 7, y0 + 1, "#ffd878"); pxF(g, 8, y0 + 2, "#ffd878");
        pxF(g, 7, y0 + 4, "#7af5e8"); pxF(g, 8, y0 + 5, "#ffd878");
        rectF(g, 4, y0 - 2, 3, 2, "#589c50"); rectF(g, 10, y0 + 1, 3, 2, "#4b8444");
      }
    } else if (tile === T.MUSEUM) {   // 文明藏品阁（v0.16.0）：16×28 汉白玉丹陛 + 朱漆雕柱 + 琉璃金瓦重檐楼阁 + 宝物展窗
      rectF(g, 1, y0 + 12, 14, 4, "#c5bdb0");
      rectF(g, 1, y0 + 11, 14, 2, "#ebe5d8");
      rectF(g, 6, y0 + 11, 4, 5, "#a83228");
      rectF(g, 7, y0 + 11, 2, 5, "#d94e3b");
      pxF(g, 6, y0 + 11, "#f0c868"); pxF(g, 9, y0 + 11, "#f0c868");
      rectF(g, 2, y0 + 4, 12, 7, "#8c2b22");
      rectF(g, 2, y0 + 4, 1, 7, "#b83c30"); rectF(g, 13, y0 + 4, 1, 7, "#b83c30");
      rectF(g, 6, y0 + 5, 1, 6, "#b83c30"); rectF(g, 9, y0 + 5, 1, 6, "#b83c30");
      rectF(g, 3, y0 + 6, 3, 3, "#26364a");
      pxF(g, 4, y0 + 7, "#74f2e2"); pxF(g, 4, y0 + 8, "#e6bd6a");
      rectF(g, 10, y0 + 6, 3, 3, "#26364a");
      pxF(g, 11, y0 + 7, "#ffd86e"); pxF(g, 11, y0 + 8, "#f0a04b");
      rectF(g, 7, y0 + 6, 2, 5, "#5c1a14");
      pxF(g, 7, y0 + 8, "#ffd86e"); pxF(g, 8, y0 + 8, "#ffd86e");
      rectF(g, 0, y0 + 3, 16, 1, "#c8861e");
      rectF(g, 1, y0 + 2, 14, 1, "#e6a832");
      rectF(g, 2, y0 + 1, 12, 1, "#f5c654");
      pxF(g, 0, y0 + 2, "#ffe28a"); pxF(g, 15, y0 + 2, "#ffe28a");
      rectF(g, 3, y0 - 3, 10, 4, "#963026");
      rectF(g, 5, y0 - 2, 6, 2, "#1f2d46");
      rectF(g, 6, y0 - 2, 4, 1, "#ffe48f");
      pxF(g, 4, y0 - 1, "#ffcf6e"); pxF(g, 11, y0 - 1, "#ffcf6e");
      rectF(g, 1, y0 - 4, 14, 1, "#c8861e");
      rectF(g, 2, y0 - 5, 12, 1, "#e6a832");
      rectF(g, 3, y0 - 6, 10, 1, "#f5c654");
      rectF(g, 5, y0 - 7, 6, 1, "#ffd970");
      rectF(g, 6, y0 - 8, 4, 1, "#e6a832");
      pxF(g, 1, y0 - 5, "#ffe28a"); pxF(g, 14, y0 - 5, "#ffe28a");
      rectF(g, 7, y0 - 10, 2, 2, "#fff2a8");
      pxF(g, 7, y0 - 11, "#ffffff");
    } else if (tile === T.MARKET) {   // 四海奇珍市集（v0.17.0）：16×26 朱栏锦棚商肆 + 红金条纹天幕 + 青花瓷/香料箱/宫灯幌子
      rectF(g, 1, y0 + 12, 14, 4, "#baa88c");
      rectF(g, 1, y0 + 15, 14, 1, "#8c7c63");
      rectF(g, 6, y0 + 11, 4, 5, "#c84636");
      pxF(g, 7, y0 + 13, "#f4cc6a"); pxF(g, 8, y0 + 14, "#f4cc6a");
      // 左右雕木货台与奇珍陈列
      rectF(g, 2, y0 + 8, 4, 5, "#8c5a32"); rectF(g, 2, y0 + 8, 4, 1, "#b67b48");
      rectF(g, 10, y0 + 8, 4, 5, "#8c5a32"); rectF(g, 10, y0 + 8, 4, 1, "#b67b48");
      // 青花瓷瓶、翡翠玉匣与异域香料坛
      rectF(g, 3, y0 + 6, 2, 2, "#edf4fc"); pxF(g, 3, y0 + 7, "#3a72b8"); pxF(g, 4, y0 + 6, "#3a72b8");
      pxF(g, 5, y0 + 7, "#4cd4b0");
      rectF(g, 11, y0 + 6, 2, 2, "#e49b3c"); pxF(g, 11, y0 + 6, "#ffe27a");
      pxF(g, 13, y0 + 7, "#d94e6a");
      // 四根朱漆立柱
      for (const px2 of [2, 6, 9, 13]) rectF(g, px2, y0 + 1, 1, 8, "#a63429");
      // 双层红白金锦缎遮阳天幕（y = y0-5 .. y0+1）
      for (let ry = 0; ry < 6; ry++) {
        const yy = y0 + 1 - ry;
        const half = 8 - (ry >= 4 ? (ry - 3) * 2 : ry >= 2 ? 1 : 0);
        for (let sx = 8 - half; sx < 8 + half; sx++) {
          const stripe = ((sx + ry) >> 1) % 3;
          const col = stripe === 0 ? "#d64535" : stripe === 1 ? "#fbf2df" : "#e8b246";
          pxF(g, sx, yy, col);
        }
      }
      rectF(g, 1, y0 + 2, 14, 1, "#f2c55c");
      // 檐下双红宫灯与招财金幌
      rectF(g, 1, y0 + 3, 2, 2, "#ee4b38"); pxF(g, 1, y0 + 4, "#ffe888");
      rectF(g, 13, y0 + 3, 2, 2, "#ee4b38"); pxF(g, 14, y0 + 4, "#ffe888");
      rectF(g, 14, y0 - 7, 1, 8, "#6e4826");
      rectF(g, 12, y0 - 7, 2, 3, "#f0be4e"); pxF(g, 12, y0 - 6, "#c83e30");
      rectF(g, 7, y0 - 6, 2, 2, "#ffd86b");
    } else if (tile === T.HOTSPRING) {   // 山麓温泉（v0.14.0）：16×24 苔岩山石 + 竹笕引泉 + 翡翠暖汤池 + 桧木汤桶与红枫石灯
      // 后景山麓叠石与青苔（探出 tile 顶部 y0-3 .. y0+6）
      fillEllipseF(g, 6, y0 + 3, 5, 4.5, "#636c75");
      fillEllipseF(g, 11, y0 + 4, 4, 3.5, "#78828c");
      fillEllipseF(g, 5, y0 + 2, 3.5, 2.5, "#87929c");
      rectF(g, 3, y0, 4, 2, "#5e9650"); pxF(g, 4, y0 - 1, "#7ab864"); // 岩顶翠苔
      // 右上山枫红叶点缀
      rectF(g, 11, y0 - 2, 3, 2, "#d9583b");
      pxF(g, 13, y0 - 3, "#f0804a"); pxF(g, 10, y0 - 1, "#e66b46");
      // 左畔石灯笼（暖黄烛火）
      rectF(g, 1, y0 + 2, 3, 1, "#9aa2ab");
      rectF(g, 2, y0 + 3, 1, 3, "#7d858f");
      pxF(g, 2, y0 + 3, "#ffcf6e");                                   // 灯笼暖光芯
      // 围池鹅卵石岸与前缘桧木汤台（y0+6 .. y0+15）
      fillEllipseF(g, 8, y0 + 10, 7.2, 5.2, "#6a727b");
      fillEllipseF(g, 8, y0 + 9.5, 6.6, 4.6, "#8d96a0");
      // 翡翠矿物质温泉水面（三层柔光渐变）
      fillEllipseF(g, 8, y0 + 10, 5.4, 3.6, "#2f9ca3");
      fillEllipseF(g, 8, y0 + 10, 4.3, 2.8, "#4fc4c7");
      fillEllipseF(g, 7.5, y0 + 9.8, 2.6, 1.6, "#86ece8");
      // 竹笕引泉（kakehi）与落水白沫
      rectF(g, 6, y0 + 4, 4, 1, "#7fa653");
      pxF(g, 6, y0 + 3, "#a3c96e"); pxF(g, 7, y0 + 4, "#a3c96e");
      rectF(g, 9, y0 + 5, 1, 4, "#c8faf6");                           // 汤泉注水柱
      pxF(g, 9, y0 + 9, "#ffffff"); pxF(g, 8, y0 + 9, "#dffcfb");     // 落水涟漪
      pxF(g, 5, y0 + 11, "#dffcfb"); pxF(g, 10, y0 + 11, "#c8faf6");
      // 前缘桧木踏台与小木汤桶
      rectF(g, 9, y0 + 13, 5, 2, "#b88856");
      rectF(g, 9, y0 + 14, 5, 1, "#8c6239");
      rectF(g, 12, y0 + 11, 2, 2, "#deb47c");                         // 桧木汤桶
      rectF(g, 12, y0 + 12, 2, 1, "#9e7144");
    } else {   // ROASTERY 咖啡烘焙坊（v0.18.0 精绘）：红砖拱炉木筋工坊 + 黄铜滚筒烘豆釜 + 砖石高烟囱 + 咖啡杯招牌
      rectF(g, 1, y0 + 14, 14, 2, "#787068");
      rectF(g, 2, y0 + 6, 12, 9, "#e8dcc8");                         // 暖奶油粉墙
      rectF(g, 11, y0 + 6, 3, 9, "#cbbba2");
      rectF(g, 2, y0 + 6, 1, 9, "#664024"); rectF(g, 13, y0 + 6, 1, 9, "#4e301a");
      // 右上红砖高烟囱
      rectF(g, 11, y0 - 4, 3, 7, "#9e4838");
      rectF(g, 11, y0 - 4, 3, 1, "#c4624e");
      rectF(g, 13, y0 - 3, 1, 6, "#753226");
      // 深褐木瓦斜顶与挑檐
      for (let y = y0 + 1; y < y0 + 6; y++) {
        const k = (y - y0 - 1) / 5;
        const hw = 3 + Math.round(k * 5);
        rectF(g, 8 - hw, y, hw * 2, 1, (y & 1) ? "#5c3d28" : "#755036");
      }
      rectF(g, 1, y0 + 6, 14, 1, "#452c1c");
      // 红砖拱形烘炉与跃动炭火、黄铜转鼓釜
      rectF(g, 4, y0 + 9, 6, 6, "#8f3e2e");
      rectF(g, 5, y0 + 10, 4, 5, "#2e1c14");
      rectF(g, 5, y0 + 10, 4, 2, "#c98c3e"); pxF(g, 6, y0 + 10, "#ffe28a"); // 黄铜滚筒烘豆釜
      rectF(g, 6, y0 + 13, 2, 2, "#ff7828"); pxF(g, 6, y0 + 12, "#ffd866"); // 炉膛烈火
      // 左侧热咖啡木招牌与门前醇香麻袋
      rectF(g, 0, y0 + 7, 2, 3, "#d49b4b"); pxF(g, 0, y0 + 8, "#4a2c18");
      rectF(g, 1, y0 + 11, 3, 4, "#6e4a30"); pxF(g, 2, y0 + 11, "#b58458");
      rectF(g, 11, y0 + 11, 3, 4, "#82583a"); pxF(g, 12, y0 + 12, "#4a2c18");
    }
    return outlineSprite(cv, "#1c1814");
  });
}

// 咖啡田（v0.18.0 精绘）：碎石护埂梯田 + 浓绿油亮咖啡灌木垄 + 累累朱红咖啡果簇与小白花
function coffeeFarmSprite(eTier, v) {
  const bright = ELEV_TIERS[eTier] * (V_BRIGHT[v] || 1);
  return sprGet(`cf${eTier}_${v}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    rectF(g, 0, 0, 16, 16, shade("#6e4d32", bright));
    rectF(g, 0, 0, 16, 1, shade("#a89c88", bright));               // 石砌护埂
    for (let r = 0; r < 3; r++) {
      const y = 2 + r * 5;
      rectF(g, 0, y + 3, 16, 1, shade("#4f3622", bright));         // 深沃垄沟
      rectF(g, 1, y, 14, 3, shade("#855e3c", bright));
      for (const px2 of [3, 8, 13]) {
        fillEllipseF(g, px2, y + 1.2, 2.2, 1.7, shade("#1f5c2e", bright));
        fillEllipseF(g, px2 - 0.4, y + 0.8, 1.4, 1.1, shade("#3d8f46", bright));
        pxF(g, px2 - 1, y + 1, shade("#d63636", bright));          // 饱满咖啡红樱果
        pxF(g, px2 + 1, y + 2, shade("#f25c4c", bright));
        if (((px2 + r + v) & 1) === 0) pxF(g, px2, y, shade("#fff9eb", bright)); // 咖啡白花
      }
    }
    return cv;
  });
}

// ============================================================
// 四季与海洋生态贴花（v0.9.0：春日繁花 / 秋林红叶冠 / 浅海珊瑚礁）
// ============================================================
function springFlowerSprite(v) {
  return sprGet(`spfl${v}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    const cols = ["#f28ca8", "#ffd666", "#8cc8f4", "#f4a4c0"];
    for (let i = 0; i < 3 + (v % 2); i++) {
      const fx = 3 + Math.round(hash2(v * 19 + i * 13, 307) * 9);
      const fy = 3 + Math.round(hash2(311, v * 23 + i * 17) * 9);
      const c = cols[(v + i) % cols.length];
      pxF(g, fx, fy + 1, "#62a844");                               // 嫩绿花茎
      pxF(g, fx, fy, c);
      pxF(g, Math.min(15, fx + 1), fy, "#fff4d8");                 // 花蕊亮斑
      if (i % 2 === 0) pxF(g, Math.max(0, fx - 1), fy, c);
    }
    return cv;
  });
}

const AUTUMN_CAP_ROWS = [
  ["....rrrrrr....", "..rrrooooorr..", ".rrooooooooor.", ".rooyyyyyyoor.", "..rooooooooor.", "...rrroooorr.."],
  ["...oooooorr...", "..ooyyyyyoor..", ".rooyyyyyyyor.", ".roooooooooor.", "..rroooooorr..", "....rrrrrr...."],
  ["....ooooo.....", "..oorrrrrooo..", ".oorrrrrrrroo.", ".ooyyyyyyyroo.", "..oorrrrrroo..", "...oooooooo..."],
];
function autumnCapSprite(v) {
  return sprGet(`acap${v}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    const pals = [
      { r: "#c44528", o: "#dc762e", y: "#eba83c" },
      { r: "#b83a24", o: "#d46828", y: "#e49b34" },
      { r: "#cc542c", o: "#e28432", y: "#f0b646" },
    ];
    stampArt(g, AUTUMN_CAP_ROWS[v % 3], pals[v % 3], 1, 1, 2);
    return cv;
  });
}

function reefSprite(v) {
  return sprGet(`reef${v}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    const c1 = v % 2 === 0 ? "#cf6e64" : "#d48a4e";
    const c2 = v % 2 === 0 ? "#58a89c" : "#8872b8";
    fillEllipseF(g, 7 + (v % 3), 9, 3.2, 2.0, "#1d5284");          // 水下暗礁影
    pxF(g, 6, 8, c1); pxF(g, 7, 7, c1); pxF(g, 8, 8, c1);
    pxF(g, 9, 9, c2); pxF(g, 10, 8, c2); pxF(g, 5, 9, "#e6b86a");
    return cv;
  });
}

// ============================================================
// 船：远航帆船 / 城际商船（红金条纹大帆+货箱）/ 渔船，画布透明底、船头朝右
// ============================================================
function shipSprite(kind, frame) {
  const fr = (frame || 0) & 1;
  return sprGet(`sV11_${kind}_${fr}`, () => {
    if (kind === "boat") {
      const { cv, g } = sprCtx(18, 12);
      rectF(g, 2, 7, 13, 2, "#8c5a32");
      rectF(g, 1, 7, 1, 1, "#a46d3e"); rectF(g, 15, 6, 2, 2, "#a46d3e");
      rectF(g, 2, 6, 13, 1, "#c48d56");
      rectF(g, 3, 9, 11, 1, "#5c391e");
      rectF(g, 4 + fr, 10, 9, 1, "#c9eef8");
      rectF(g, 6, 7, 2, 1, "#dfad63");
      rectF(g, 9, 1, 1, 5, "#4a331d");
      rectF(g, 10, 2, 3 + fr, 3, "#faf3e3");
      rectF(g, 10, 2, 2, 1, "#ffffff");
      rectF(g, 7 - fr, 1, 2 + fr, 1, "#5ba4cf");
      return outlineSprite(cv, "#24180d");
    }
    if (kind === "merchant" || kind === "merchantH") {
      const { cv, g } = sprCtx(32, 24);
      // 高耸雕花尾楼 + 尾灯 + 宽腹宝船船体
      rectF(g, 2, 14, 5, 3, "#9c6e3a");
      rectF(g, 2, 13, 4, 1, "#e8bc5e");
      pxF(g, 1, 13, fr ? "#fff2a6" : "#ffd468");
      rectF(g, 4, 15, 22, 4, "#845a2e");
      rectF(g, 26, 14, 3, 3, "#9c6e3a");
      rectF(g, 29, 12, 2, 2, "#6b4924");
      rectF(g, 5, 19, 20, 1, "#57391b");
      rectF(g, 6 + fr, 20, 18, 1, "#d4f4ff"); pxF(g, 25, 19, "#ffffff");
      rectF(g, 4, 14, 22, 1, "#e6b656");
      for (const px2 of [8, 13, 18, 22]) pxF(g, px2, 16, "#ffe084");
      // 甲板满载货箱、青花瓷坛与掌舵船长剪影
      rectF(g, 7, 12, 4, 2, "#bf8a49"); rectF(g, 12, 12, 3, 2, "#cf4c38"); pxF(g, 16, 13, "#82c4e8");
      rectF(g, 5, 11, 2, 3, "#364a6e"); pxF(g, 5, 10, "#f2d6b2");
      // 双桅鼓风红白硬帆与缆索
      rectF(g, 14, 2, 1, 13, "#4a331c");
      rectF(g, 22, 5, 1, 9, "#4a331c");
      if (kind === "merchant") {
        for (let y = 3; y < 13; y++) {
          const w = 3 + Math.round(Math.sin(((y - 3) / 9) * Math.PI) * (3.6 + fr * 0.6) + (y - 3) * 0.45);
          const isCream = ((y - 3) >> 1) % 2 === 0;
          rectF(g, 15, y, w, 1, isCream ? "#f7efe0" : "#d44b38");
          rectF(g, 15 + Math.max(0, w - 2), y, Math.min(2, w), 1, isCream ? "#ffffff" : "#ee6a56");
        }
        for (let y = 6; y < 12; y++) {
          const w = 2 + Math.round(Math.sin(((y - 6) / 5) * Math.PI) * 2.2);
          rectF(g, 23, y, w, 1, (y & 1) ? "#f7efe0" : "#e05842");
        }
        rectF(g, 10 - fr, 2, 4 + fr, 2, "#f4c850"); pxF(g, 10 - fr, 3, "#cf4236");
      }
      return outlineSprite(cv, "#26180b");
    }
    // 远洋探索双桅卡拉维尔帆船（30×22：主帆星盘徽记 + 前三角帆 + 瞭望斗 + 掌舵航海家）
    const { cv, g } = sprCtx(30, 22);
    rectF(g, 2, 13, 4, 2, "#8f6938");
    rectF(g, 3, 14, 21, 4, "#7a572e");
    rectF(g, 1, 14, 2, 2, "#664723"); rectF(g, 24, 13, 3, 3, "#946d3b");
    rectF(g, 27, 11, 2, 2, "#5c4020");
    rectF(g, 4, 18, 19, 1, "#52391c");
    rectF(g, 5 + fr, 19, 17, 1, "#d2f4ff"); pxF(g, 23, 18, "#ffffff");
    rectF(g, 3, 14, 21, 1, "#d4a458");
    for (const px2 of [8, 14, 19]) pxF(g, px2, 16, "#f5d680");
    // 船头瞭望水手与船尾舵手
    rectF(g, 4, 11, 2, 2, "#d96444"); pxF(g, 4, 10, "#f4dcb8");
    rectF(g, 13, 2, 1, 12, "#47311b"); rectF(g, 12, 4, 3, 1, "#6b4826"); // 主桅与瞭望鸦巢
    rectF(g, 21, 5, 1, 9, "#47311b");                                   // 前桅
    if (kind === "ship" || kind === "rescue") {
      const isRescue = kind === "rescue";
      const sailShade = isRescue ? "#c43a2d" : "#dfd2b6";
      const sailMain = isRescue ? "#e35344" : "#f8f2e4";
      const sailHi = isRescue ? "#f77668" : "#ffffff";
      for (let y = 4; y < 13; y++) {
        const w = 3 + Math.round(Math.sin(((y - 4) / 8) * Math.PI) * (3.0 + fr * 0.5) + (y - 4) * 0.4);
        rectF(g, 14, y, w, 1, sailMain);
        rectF(g, 14, y, 1, 1, sailShade);
        rectF(g, 14 + Math.max(1, w - 2), y, 1, 1, sailHi);
      }
      // 帆心朱红星芒十字纹 + 前三角风帆
      pxF(g, 17, 8, "#cf4236"); pxF(g, 16, 8, "#cf4236"); pxF(g, 18, 8, "#cf4236"); pxF(g, 17, 7, "#cf4236"); pxF(g, 17, 9, "#cf4236");
      for (let y = 6; y < 12; y++) {
        rectF(g, 22, y, 2 + ((y - 6) >> 1), 1, sailMain);
      }
      rectF(g, 9 - fr, 2, 4 + fr, 1, isRescue ? "#ffd966" : "#4ac6d8");
    }
    return outlineSprite(cv, "#261a0d");
  });
}

// ============================================================
// 细节叠加：海岸浪花（水格靠陆 4 向）与 草地→沙滩 抖动过渡
// ============================================================
function foamSprite(dir) {   // dir 0上 1下 2左 3右
  return sprGet(`foam${dir}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    for (let t = 0; t < SPR; t++) {
      const d1 = ((t * 5 + dir * 7) % 6) < 4;
      const d2 = ((t * 3 + dir * 5) % 7) < 2;
      const p1 = dir === 0 ? [t, 1] : dir === 1 ? [t, 14] : dir === 2 ? [1, t] : [14, t];
      const p2 = dir === 0 ? [t, 3] : dir === 1 ? [t, 12] : dir === 2 ? [3, t] : [12, t];
      if (d1) pxF(g, p1[0], p1[1], "#d8eef8");
      if (d2) pxF(g, p2[0], p2[1], "#a8d0e8");
    }
    return cv;
  });
}
function ditherSprite(dir) { // 沙滩格靠草一侧撒上草色碎点（dir = 草所在方向）
  return sprGet(`dith${dir}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    for (let t = 0; t < SPR; t++) for (let r = 0; r < 3; r++) {
      if (((t + r * 2) % 4) >= 2) continue;
      const off = 1 + r;
      const x = dir === 2 ? off : dir === 3 ? 15 - off : t;
      const y = dir === 0 ? off : dir === 1 ? 15 - off : t;
      pxF(g, x, y, "#5e8c4f");
    }
    return cv;
  });
}

// ============================================================
// 气候要素贴花（v0.6.16 引入；v0.6.19 痕迹化重绘）：取代整格 tint——冰痕/雪迹/枯迹三类
// 细碎点缀 + 雪帽/房顶雪盖。设计原则：稍微能看出来即可——低对比、小占格、透明底、
// 像素点阵；render.js 按强度场概率撒点（门槛 0.35、深处封顶，交界带干净）。
// 固定调色板参照 foam/dither 先例，shade 只喂 hex。
// ============================================================
function iceSprite(v) {   // 冰痕（v0.6.19 痕迹化重绘，删大冰盘）：水面细碎薄冰纹——1~3 条 1px 细白短线 + 2~3 个 1px 小白点，低饱和淡蓝白，透明底
  return sprGet(`ice${v}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    const nLine = 1 + ((hash2(v * 31 + 7, 101) * 3) | 0);            // 1~3 条
    for (let i = 0; i < nLine; i++) {
      const diag = hash2(v * 23 + i * 11, 71) < 0.5;                 // 变体差异：横线 / 斜线锯齿
      const dir = hash2(i * 3, v + 7) < 0.5 ? 1 : -1;                // 斜线走向 ±1
      const lx = 3 + Math.round(hash2(v * 7 + i * 3, 13) * 6);       // 居中偏随机（占格 ≤40%）
      const ly = 4 + Math.round(hash2(19, v * 9 + i * 5) * 8);
      const len = 3 + ((hash2(v + i * 7, 23) * 3) | 0);              // 3~5px 细短线
      for (let k = 0; k < len; k++) {
        pxF(g, Math.min(15, lx + k), Math.min(15, Math.max(0, ly + (diag ? (k % 2) * dir : 0))),
            k === len - 1 ? "#dceef8" : "#a9c9de");                  // 线尾更淡
      }
    }
    for (let i = 0; i < 2 + (v % 2); i++) {                          // 2~3 个 1px 小白点
      pxF(g, 4 + Math.round(hash2(v * 13 + i * 41, 31) * 8),
             4 + Math.round(hash2(37, v * 11 + i * 17) * 8),
          i % 2 ? "#dceef8" : "#a9c9de");
    }
    return cv;
  });
}

function snowPatchSprite(v) {   // 雪迹（v0.6.19 痕迹化重绘，删大白斑）：3~5 个 1~2px 细小霜点 + 极淡白晕低覆盖小块，占格 ≤45%，透明底
  return sprGet(`sp${v}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    // 极淡白晕：2~3 个 2px 低覆盖小块（#f4f9fd 比霜点更淡，垫底）
    for (let i = 0; i < 2 + (v % 2); i++) {
      rectF(g, 4 + Math.round(hash2(v * 17 + i * 31, 91) * 6),
               4 + Math.round(hash2(83, v * 19 + i * 13) * 6), 2, 2, "#f4f9fd");
    }
    for (let i = 0; i < 3 + (v % 3); i++) {                          // 3~5 个 1~2px 霜点
      const two = hash2(v * 7 + i * 5, 47) < 0.4;
      pxF(g, 4 + Math.round(hash2(v * 29 + i * 3, 61) * 8),
             4 + Math.round(hash2(53, v * 23 + i * 9) * 8), "#eef5fb");
      if (two) pxF(g, 5 + Math.round(hash2(v * 29 + i * 3, 61) * 8),
                      4 + Math.round(hash2(53, v * 23 + i * 9) * 8), "#eef5fb");
    }
    return cv;
  });
}

function dryPatchSprite(v) {    // 枯迹（v0.6.19 痕迹化重绘，删大枯斑）：2~3 根 1px 小枯茎 + 3~4 个枯黄细点，低饱和，占格 ≤40%，透明底
  return sprGet(`dp${v}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    for (let i = 0; i < 2 + (v % 2); i++) {                          // 2~3 根 1px 小枯茎（高 2~3px）
      const sx = 4 + Math.round(hash2(v * 13 + i * 37, 71) * 8);
      const sy = 5 + Math.round(hash2(43, v * 17 + i * 11) * 6);
      rectF(g, sx, sy, 1, 2 + (i % 2), i === 1 ? "#96814a" : "#a08a4a");
    }
    for (let i = 0; i < 3 + (v % 2); i++) {                          // 3~4 个枯黄细点
      pxF(g, 4 + Math.round(hash2(v * 11 + i * 23, 67) * 8),
             4 + Math.round(hash2(59, v * 7 + i * 29) * 8),
          i % 2 ? "#c8ae55" : "#b89c4e");
    }
    return cv;
  });
}

const CAP_SHAPES = [
  ["...WWWWWW...", ".WWWWWWWWWW.", "WWWWWWWWWWWW", "BBBWWBBBWWBB"],
  ["..WWWWWWWW..", ".WWWWWWWWWW.", "WWWWWWWWWWWW", "BWWBBWWBBWWB"],
  [".WWWWWWWWW..", "WWWWWWWWWWWW", "WWWWWWWWWWWW", "WWBBBWWBBBWW"],
];
function snowCapSprite(v) {     // 雪帽：山脊/树顶白帽（上白下沿淡蓝锯齿雪线）
  return sprGet(`cap${v}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    stampArt(g, CAP_SHAPES[v % 3], { W: "#f4f9fd", B: "#c9dcea" }, 1, 2, 5);
    return cv;
  });
}

function roofSnowSprite(v) {    // 24×6 弧形飞檐覆雪与晶莹冰凌（适配 v1.1.0 24×38 高精民居）
  return sprGet(`rsnow24_${v}`, () => {
    const { cv, g } = sprCtx(24, 6);
    rectF(g, 4, 0, 16, 2, "#f6fbff");
    rectF(g, 2, 1, 20, 2, "#eef6fc");
    rectF(g, 3, 3, 18, 1, "#c4daea");
    const drips = v === 0 ? [4, 9, 15, 19] : [3, 7, 13, 18];
    for (let i = 0; i < drips.length; i++) {
      pxF(g, drips[i], 4, "#d4e6f4");
      if (i % 2 === 0) pxF(g, drips[i], 5, "#eef7fd");
    }
    return cv;
  });
}

// 四向自动拼接跨海大桥精灵（v0.10.0：透明底叠加于动态海面之上；mask: N=1,S=2,W=4,E=8）
function bridgeSprite(mask, deep, lamp, lit) {
  const m = mask & 15, dp = deep ? 1 : 0, lp = lamp ? (lit ? 2 : 1) : 0;
  return sprGet(`brg_${m}_${dp}_${lp}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    const n = !!(m & 1), s = !!(m & 2), w = !!(m & 4), e = !!(m & 8);
    const vert = (n || s) && !w && !e;
    const turn = (n || s) && (w || e);
    // ① 桥底水面投影与深海石砌桥墩 / 浅海木桩
    g.fillStyle = "rgba(8,22,42,0.34)";
    g.fillRect(w ? 0 : 2, n ? 0 : 2, (w ? 2 : 0) + 12 + (e ? 2 : 0), (n ? 2 : 0) + 12 + (s ? 2 : 0));
    if (!s) {
      const pDark = dp ? "#5b6573" : "#4a3219", pLit = dp ? "#8893a2" : "#6e4c2a";
      for (const px of [3, 11]) {
        rectF(g, px, 13, 2, 3, pDark);
        rectF(g, px, 13, 1, 2, pLit);
        if (dp) pxF(g, px, 15, "#d8eef8");
      }
    } else if (vert) {
      const pCol = dp ? "#5b6573" : "#4a3219";
      rectF(g, 0, 10, 2, 3, pCol);
      rectF(g, 14, 10, 2, 3, pCol);
      if (dp) { pxF(g, 0, 12, "#d8eef8"); pxF(g, 15, 12, "#d8eef8"); }
    }
    // ② 连通木栈桥面与横纵木纹
    const x0 = w ? 0 : 2, x1 = e ? 16 : 14, y0 = n ? 0 : 2, y1 = s ? 16 : 13;
    rectF(g, x0, y0, x1 - x0, y1 - y0, "#a97b48");
    if (vert) {
      for (let y = y0; y < y1; y += 3) {
        rectF(g, 2, y, 12, 1, "#8a6236");
        if (y + 1 < y1) rectF(g, 3, y + 1, 10, 1, "#bc8e58");
      }
      rectF(g, 4, y0, 1, y1 - y0, "#966b3b");
      rectF(g, 11, y0, 1, y1 - y0, "#966b3b");
    } else if (!turn) {
      for (let x = x0; x < x1; x += 3) {
        rectF(g, x, 2, 1, y1 - 2, "#8a6236");
        if (x + 1 < x1) rectF(g, x + 1, 3, 1, y1 - 4, "#bc8e58");
      }
      rectF(g, x0, 7, x1 - x0, 1, "#8a6236");
    } else {
      rectF(g, 3, 3, 10, 9, "#b68854");
      rectF(g, 4, 4, 8, 7, "#9d703f");
      rectF(g, 5, 5, 6, 5, "#bc8e58");
      rectF(g, 7, 7, 2, 2, dp ? "#7d8794" : "#6e4b26");
    }
    // ③ 临海护栏与四角望柱（连通侧自动敞开通行，转角无缝闭合）
    if (!n) { rectF(g, x0, 0, x1 - x0, 2, "#5c3d1e"); rectF(g, x0, 0, x1 - x0, 1, "#8f6538"); }
    if (!s) { rectF(g, x0, 13, x1 - x0, 2, "#5c3d1e"); rectF(g, x0, 13, x1 - x0, 1, "#8f6538"); }
    if (!w) { rectF(g, 0, y0, 2, y1 - y0, "#5c3d1e"); rectF(g, 1, y0, 1, y1 - y0, "#8f6538"); }
    if (!e) { rectF(g, 14, y0, 2, y1 - y0, "#5c3d1e"); rectF(g, 14, y0, 1, y1 - y0, "#8f6538"); }
    const post = (px, py) => { rectF(g, px, py, 2, 2, "#4a3016"); rectF(g, px, py, 2, 1, dp ? "#b8c2ce" : "#c4965e"); };
    if (!n || !w || (n && w)) post(0, 0);
    if (!n || !e || (n && e)) post(14, 0);
    if (!s || !w || (s && w)) post(0, 13);
    if (!s || !e || (s && e)) post(14, 13);
    // ④ 桥栏航标灯（夜间暖黄点亮，白昼铁艺灯罩）
    if (lp > 0) {
      const lx = !n ? 7 : (!w ? 0 : 14);
      const ly = !n ? 0 : 6;
      rectF(g, lx, ly, 2, 2, lp === 2 ? "#ffe382" : "#586270");
      pxF(g, lx, ly, lp === 2 ? "#fff8d2" : "#9fb3c8");
    }
    return cv;
  });
}

// ============ v0.19.0 方案 A：Marching-Squares 有机圆弧海岸/河湾、八向蜿蜒石板路与透明植被树冠 ============

// 点到线段最短欧氏距离（供八向有机弯道胶囊体光栅化使用）
function _distToSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay;
  const len2 = vx * vx + vy * vy;
  if (len2 < 1e-6) return Math.hypot(px - ax, py - ay);
  let t = ((px - ax) * vx + (py - ay) * vy) / len2;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

// 有机地形转角圆弧贴片（cornerIdx: 0=NW, 1=NE, 2=SW, 3=SE）
// 内凹湾（cove_*）填补水格/沙格的 90° 死角为圆润海湾/河湾；外凸岬角（head_*）削圆伸入水域的方块陆角
function organicCornerSprite(kind, cornerIdx, eTier, v, wFrame) {
  const wf = (wFrame || 0) & 3;
  const et = eTier | 0, vv = (v || 0) & 3, ci = cornerIdx & 3;
  return sprGet(`orgC:${kind}:${ci}:${et}:${vv}:${wf}`, () => {
    const { cv, g } = sprCtx(16, 16);
    const ef = (ELEV_TIERS[et] || 1.0) * [0.95, 0.98, 1.0, 1.03][vv];
    const sandHex = TILE_META[T.SAND].color;
    const sandBase = shadeHex(sandHex, ef);
    const sandHi = shadeHex(sandHex, ef * 1.06);
    const sandWet = shadeHex(sandHex, ef * 0.84);
    const grassHex = TILE_META[T.GRASS].color;
    const grassBase = shadeHex(grassHex, ef);
    const grassHi = shadeHex(grassHex, ef * 1.08);
    const grassDk = shadeHex(grassHex, ef * 0.85);
    const seaCols = ["#1e6aa8", "#2373b4", "#1b629d", "#2679bc"];
    const seaBase = seaCols[(wf + vv) & 3];

    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const dx = (ci & 1) ? (15 - x) : x;
        const dy = (ci & 2) ? (15 - y) : y;
        if (dx > 9 || dy > 9) continue;
        const wob = Math.sin((dx - dy) * 0.65 + vv * 1.5) * 0.45;

        if (kind === "cove_sand") {
          const r = Math.hypot(dx, dy) + wob;
          if (r <= 5.8) pxF(g, x, y, ((x + y) & 3) === 0 ? sandHi : sandBase);
          else if (r <= 6.9) pxF(g, x, y, sandWet);
          else if (r <= 8.1) pxF(g, x, y, ((dx + dy + wf) & 1) === 0 ? "#e8fbff" : "#4cc8c6");
        } else if (kind === "cove_grass") {
          const r = Math.hypot(dx, dy) + wob;
          if (r <= 5.2) pxF(g, x, y, ((x * 3 + y) & 3) === 0 ? grassHi : grassBase);
          else if (r <= 6.5) pxF(g, x, y, sandWet);
          else if (r <= 7.7) pxF(g, x, y, ((dx + dy + wf) & 1) === 0 ? "#e2f9ff" : "#48c2c0");
        } else if (kind === "cove_pond") {
          const r = Math.hypot(dx, dy) + wob;
          if (r <= 5.5) pxF(g, x, y, ((x + y) & 1) ? grassBase : grassHi);
          else if (r <= 6.7) pxF(g, x, y, "#6e8b66");
        } else if (kind === "cove_shoal") {
          const r = Math.hypot(dx, dy) + wob;
          if (r <= 6.6) pxF(g, x, y, ((x + y + wf) & 3) === 0 ? "#2e88c8" : seaBase);
        } else if (kind === "dune_grass") {
          const r = Math.hypot(dx, dy) + wob;
          if (r <= 6.0) pxF(g, x, y, ((x * 5 + y) & 3) === 0 ? grassHi : ((x + y) & 3) === 1 ? grassDk : grassBase);
          else if (r <= 7.0 && ((x + y) & 1) === 0) pxF(g, x, y, grassDk);
        } else if (dx < 8 && dy < 8) {
          // 外凸岬角削圆：以 (7.5, 7.5) 为圆心向角点 (0,0) 裁切圆弧
          const cx = 7.5 - dx, cy = 7.5 - dy;
          const dOut = Math.hypot(cx, cy) - wob * 0.8;
          if (kind === "head_water") {
            if (dOut > 8.3) pxF(g, x, y, ((x + y + wf) & 3) === 0 ? "#3088c8" : seaBase);
            else if (dOut > 7.2) pxF(g, x, y, ((dx + dy + wf) & 1) === 0 ? "#eefcff" : "#4cc8c6");
            else if (dOut > 6.3) pxF(g, x, y, sandWet);
          } else if (kind === "head_pond") {
            if (dOut > 7.9) pxF(g, x, y, ((x + y + wf) & 1) ? "#278386" : "#2f9496");
            else if (dOut > 6.9) pxF(g, x, y, "#6e8b66");
          } else if (kind === "head_sand") {
            if (dOut > 7.2) pxF(g, x, y, ((x + y) & 3) === 0 ? sandHi : sandBase);
          }
        }
      }
    }
    return cv;
  });
}

// 八向自动曲率衔接的有机蜿蜒石板路（orthoMask: N=1,S=2,W=4,E=8; diagMask: NW=1,NE=2,SW=4,SE=8）
function roadOrganicSprite(orthoMask, diagMask, eTier, v) {
  const om = orthoMask & 15, dm = diagMask & 15, et = eTier | 0, vv = (v || 0) & 3;
  return sprGet(`orgRd:${om}:${dm}:${et}:${vv}`, () => {
    const { cv, g } = sprCtx(16, 16);
    // 底层铺自然草甸，使路面两侧自然露出圆润草肩而非填满 16×16 方块
    g.drawImage(tileSprite(T.GRASS, et, vv), 0, 0);

    const n = (om & 1) !== 0, s = (om & 2) !== 0, w = (om & 4) !== 0, e = (om & 8) !== 0;
    const nw = (dm & 1) !== 0, ne = (dm & 2) !== 0, sw = (dm & 4) !== 0, se = (dm & 8) !== 0;
    const segs = [];
    if (n) segs.push([7.5, 7.5, 7.5, -1.5]);
    if (s) segs.push([7.5, 7.5, 7.5, 16.5]);
    if (w) segs.push([7.5, 7.5, -1.5, 7.5]);
    if (e) segs.push([7.5, 7.5, 16.5, 7.5]);
    if (nw) segs.push([7.5, 7.5, -1.0, -1.0]);
    if (ne) segs.push([7.5, 7.5, 16.0, -1.0]);
    if (sw) segs.push([7.5, 7.5, -1.0, 16.0]);
    if (se) segs.push([7.5, 7.5, 16.0, 16.0]);

    // 90° 单弯道用圆弧切线柔化拐角（告别直角折棍）
    const isElbow = segs.length === 2 && ((n && e) || (n && w) || (s && e) || (s && w));
    let arcCx = 0, arcCy = 0;
    if (isElbow) {
      arcCx = e ? 15.5 : -0.5;
      arcCy = s ? 15.5 : -0.5;
    }

    const deg = segs.length;
    const baseHalfW = deg >= 3 ? 5.1 : deg === 0 ? 4.8 : 4.3;

    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        let d = Math.hypot(x - 7.5, y - 7.5);
        if (isElbow) {
          const rArc = Math.hypot(x - arcCx, y - arcCy);
          d = Math.abs(rArc - 8.0);
        } else {
          for (let i = 0; i < segs.length; i++) {
            const sg = segs[i];
            const ds = _distToSeg(x, y, sg[0], sg[1], sg[2], sg[3]);
            if (ds < d) d = ds;
          }
        }
        const edgeJitter = ((((x * 13 + y * 29 + vv * 7) & 7) - 3.5) * 0.09);
        const hw = baseHalfW + edgeJitter;
        if (d <= hw) {
          const cob = ((x + ((y >> 1) * 3) + vv) % 5);
          const mortar = (y % 3 === 0 && (x + y + vv) % 4 === 0) || (x % 4 === 1 && y % 3 === 2);
          const col = mortar ? "#968468"
            : cob === 0 ? "#dfd2b7"
            : cob === 1 ? "#c6b596"
            : cob === 2 ? "#d4c5a8"
            : "#cbbba0";
          pxF(g, x, y, col);
        } else if (d <= hw + 1.15) {
          pxF(g, x, y, (x + y < 15) ? "#ece0c6" : "#6f634c");
        }
      }
    }
    return cv;
  });
}

// ---- v1.1.0 24×28 高精多树种四季随风摇曳自然植被精灵（樟榕古木 / 云岭苍松 / 烟波垂柳 / 春樱秋枫 + 潇湘竹林 / 硕果树 / 繁花莓丛 / 灵芝苔木 / 八瓣月光宝莲）----
function floraPropSprite(tile, v, stock, swayFrame, season) {
  const vv = (v || 0) & 3, st = (stock || 0) | 0;
  const sw = ((swayFrame || 0) % 3) - 1; // -1, 0, +1 微风拂冠位移
  const sn = season || "summer";
  return sprGet(`floraV11:${tile}:${vv}:${st}:${sw + 1}:${sn}`, () => {
    const W = 24, H = 28;
    const { cv, g } = sprCtx(W, H);

    if (tile === T.TREE) {
      if (vv === 1) {
        // 树种 1：云岭迎客苍松（曲干鳞皮 + 四叠水平松针云片 + 冬雪覆松）
        rectF(g, 11, 14, 3, 12, "#6e4326");
        rectF(g, 13, 15, 1, 11, "#472a16");
        rectF(g, 9, 25, 2, 2, "#5c361e"); rectF(g, 14, 25, 2, 2, "#472a16");
        rectF(g, 8, 16, 4, 2, "#5c361e"); rectF(g, 13, 12, 4, 2, "#5c361e");
        const pads = [[12 + sw, 6, 5.8, 2.8], [8 + sw, 11, 5.2, 2.6], [16 + sw, 10, 5.4, 2.5], [12, 14, 6.8, 2.8]];
        for (const [cx, cy, rx, ry] of pads) {
          fillEllipseF(g, cx, cy + 0.8, rx, ry, "#1c482c");
          fillEllipseF(g, cx - 0.3, cy, rx * 0.9, ry * 0.85, "#2a683c");
          fillEllipseF(g, cx - 0.8, cy - 0.6, rx * 0.65, ry * 0.6, "#3f8c4c");
          pxF(g, Math.round(cx - rx * 0.4), Math.round(cy - 1), "#68b864");
          if (sn === "winter") fillEllipseF(g, cx, cy - 1.0, rx * 0.72, 1.1, "#f2f8fd");
        }
      } else if (vv === 2) {
        // 树种 2：烟波垂柳（微倾苍干 + 七束柔美随风飘拂柳丝绦）
        rectF(g, 10, 14, 3, 12, "#66482c");
        rectF(g, 12, 14, 1, 12, "#452f1b");
        rectF(g, 9, 25, 2, 2, "#553b22"); rectF(g, 13, 25, 2, 2, "#452f1b");
        fillEllipseF(g, 12 + sw * 0.5, 9.5, 7.6, 5.0, "#2f6c36");
        fillEllipseF(g, 11.4 + sw * 0.6, 8.2, 6.4, 4.0, "#489244");
        fillEllipseF(g, 10.6 + sw * 0.6, 7.0, 4.6, 2.8, "#72bc58");
        const frondCol = sn === "autumn" ? "#d4b84a" : sn === "spring" ? "#82d462" : "#62b050";
        const frondDk = sn === "autumn" ? "#a88c32" : "#3c8038";
        for (let fx = 5; fx <= 19; fx += 2) {
          const len = (fx === 5 || fx === 19) ? 8 : (fx === 11 ? 5 : 9);
          for (let s = 0; s < len; s++) {
            const wx = fx + Math.round((s / len) * sw * 1.6);
            pxF(g, wx, 11 + s, (s & 1) ? frondCol : frondDk);
          }
        }
      } else if (vv === 3 && (sn === "spring" || sn === "autumn")) {
        // 树种 3（春秋盛景）：春绽绯粉桃樱花海 + 落英缤纷；秋染丹枫金杏 + 红叶满阶
        rectF(g, 10, 15, 4, 11, "#634028"); rectF(g, 12, 15, 2, 11, "#452b19");
        rectF(g, 8, 13, 3, 2, "#634028"); rectF(g, 13, 12, 3, 2, "#452b19");
        rectF(g, 9, 25, 2, 2, "#52341f"); rectF(g, 14, 25, 2, 2, "#452b19");
        const pal = sn === "spring"
          ? ["#c8567c", "#ea7ea2", "#ffb2cc", "#ffe6f0"]
          : ["#9e3222", "#d6542c", "#f28c32", "#ffd04c"];
        const lobes = [[8 + sw, 11, 5.2, 4.4], [16 + sw, 11, 5.2, 4.4], [12 + sw, 7.5, 6.2, 4.8], [12 + sw * 0.5, 12, 6.8, 4.2]];
        for (const [lx, ly, rx, ry] of lobes) fillEllipseF(g, lx, ly, rx, ry, pal[0]);
        for (const [lx, ly, rx, ry] of lobes) fillEllipseF(g, lx - 0.4, ly - 0.5, rx * 0.84, ry * 0.82, pal[1]);
        fillEllipseF(g, 11 + sw, 6.8, 4.6, 3.2, pal[2]);
        fillEllipseF(g, 7.5 + sw, 9.8, 3.2, 2.4, pal[2]);
        fillEllipseF(g, 15.2 + sw, 9.8, 3.0, 2.2, pal[2]);
        pxF(g, 10 + sw, 5, pal[3]); pxF(g, 12 + sw, 6, pal[3]); pxF(g, 7 + sw, 9, pal[3]); pxF(g, 15 + sw, 9, pal[3]);
        // 树根落花/落叶与随风飘瓣
        pxF(g, 7, 26, pal[2]); pxF(g, 15, 26, pal[1]); pxF(g, 18 + sw, 19, pal[2]);
      } else {
        // 树种 0（及夏冬阔叶乔木）：板根虬干樟榕古木 + 五团簇吉卜力立体叶冠
        rectF(g, 10, 15, 4, 11, "#6e492a");
        rectF(g, 12, 15, 2, 11, "#4b301a");
        pxF(g, 11, 18, "#875c37"); pxF(g, 11, 21, "#875c37");
        rectF(g, 8, 25, 3, 2, "#5c3c22"); rectF(g, 13, 25, 3, 2, "#4b301a");
        rectF(g, 8, 13, 3, 2, "#5c3c22"); rectF(g, 13, 13, 3, 2, "#4b301a");
        const c0 = sn === "autumn" ? "#4e5e28" : "#23522a";
        const c1 = sn === "autumn" ? "#768232" : "#337236";
        const c2 = sn === "autumn" ? "#a49e3c" : "#4b9444";
        const c3 = sn === "autumn" ? "#cfa844" : "#6ebb58";
        const lobes = [[7.5 + sw, 11.5, 5.0, 4.3], [16.5 + sw, 11.5, 5.0, 4.3], [12 + sw, 7.6, 6.3, 5.0], [12 + sw * 0.5, 12.2, 6.8, 4.4]];
        for (const [lx, ly, rx, ry] of lobes) fillEllipseF(g, lx, ly, rx, ry, c0);
        for (const [lx, ly, rx, ry] of lobes) fillEllipseF(g, lx - 0.4, ly - 0.5, rx * 0.84, ry * 0.82, c1);
        fillEllipseF(g, 11 + sw, 6.8, 4.8, 3.4, c2);
        fillEllipseF(g, 7.2 + sw, 10.2, 3.3, 2.5, c2);
        fillEllipseF(g, 15.5 + sw, 10.4, 3.0, 2.2, c2);
        fillEllipseF(g, 10.2 + sw, 5.6, 2.8, 1.9, c3);
        pxF(g, 9 + sw, 5, "#96dc76"); pxF(g, 11 + sw, 5, "#96dc76"); pxF(g, 6 + sw, 9, c3);
        if (sn === "winter") {
          fillEllipseF(g, 11.5 + sw, 4.6, 4.6, 1.4, "#f4f9fd");
          fillEllipseF(g, 7.5 + sw, 8.2, 2.8, 1.0, "#e8f2fa");
          fillEllipseF(g, 16 + sw, 8.4, 2.8, 1.0, "#ddeaf5");
        }
      }
      return outlineSprite(cv, "#182218");
    }

    if (tile === T.FRUIT) {
      // 24×28 丰茂果木：春花白蕊 / 累累红苹果与金柑双变体
      rectF(g, 10, 15, 4, 11, "#6e4828"); rectF(g, 12, 15, 2, 11, "#4c3019");
      rectF(g, 9, 25, 2, 2, "#5c3c20"); rectF(g, 13, 25, 2, 2, "#4c3019");
      const lobes = [[8 + sw, 11.2, 5.0, 4.2], [16 + sw, 11.2, 5.0, 4.2], [12 + sw, 7.6, 6.0, 4.8], [12, 12.2, 6.4, 4.2]];
      for (const [lx, ly, rx, ry] of lobes) fillEllipseF(g, lx, ly, rx, ry, "#275c2c");
      for (const [lx, ly, rx, ry] of lobes) fillEllipseF(g, lx - 0.4, ly - 0.5, rx * 0.84, ry * 0.82, "#3c803a");
      fillEllipseF(g, 11 + sw, 6.8, 4.4, 3.0, "#56a44a");
      fillEllipseF(g, 9.8 + sw, 5.8, 2.5, 1.7, "#78c65e");
      const pts = [[7 + sw, 10], [11 + sw, 7], [15 + sw, 9], [9 + sw, 13], [14 + sw, 13], [6 + sw, 13]];
      if (st > 0) {
        const isCitrus = (vv & 1) === 1;
        const mainC = isCitrus ? "#f09828" : "#dc382e";
        const hiC = isCitrus ? "#ffe278" : "#ff927e";
        const cnt = Math.min(pts.length, st + 2);
        for (let i = 0; i < cnt; i++) {
          rectF(g, pts[i][0], pts[i][1], 2, 2, mainC);
          pxF(g, pts[i][0], pts[i][1], hiC);
          pxF(g, pts[i][0] + 1, pts[i][1] - 1, "#82d462");
        }
      } else {
        for (let i = 0; i < 5; i++) {
          pxF(g, pts[i][0], pts[i][1], "#fff8ee"); pxF(g, pts[i][0] + 1, pts[i][1], "#ffd2dc");
        }
      }
      return outlineSprite(cv, "#182218");
    }

    if (tile === T.BAMBOO) {
      // 24×28 潇湘翠竹丛：五竿错落修竹随风微弯 + 白粉竹节 + 个字羽叶簇 + 双春笋
      const culms = [[5, 5], [8, 3], [12, 2], [15, 4], [18, 6]];
      for (let i = 0; i < culms.length; i++) {
        const [bx0, topY] = culms[i];
        for (let y = topY; y < 26; y++) {
          const bend = y < 14 ? Math.round(((14 - y) / 12) * sw) : 0;
          const bx = bx0 + bend;
          const isNode = ((y - topY) % 5) === 3;
          if (isNode) {
            rectF(g, bx, y, 2, 1, "#a6e28e");
          } else {
            pxF(g, bx, y, (i & 1) ? "#54a04e" : "#68b85c");
            pxF(g, bx + 1, y, "#367035");
          }
        }
      }
      const sprays = [[4 + sw, 5], [9 + sw, 2], [13 + sw, 4], [17 + sw, 6], [6 + sw, 10], [15 + sw, 11]];
      for (const [sx, sy] of sprays) {
        rectF(g, sx - 1, sy, 4, 1, "#78c866");
        pxF(g, sx - 2, sy + 1, "#56a24c"); pxF(g, sx + 2, sy + 1, "#8ee07a");
        pxF(g, sx, sy + 2, "#458a3e");
      }
      // 苔石与鲜嫩竹笋
      rectF(g, 10, 23, 2, 3, "#c89c52"); pxF(g, 10, 22, "#e8cc82");
      rectF(g, 16, 24, 2, 2, "#b88c46"); pxF(g, 16, 23, "#dfc076");
      return outlineSprite(cv, "#162216");
    }

    if (tile === T.BERRY) {
      // 繁花硕果浆果灌丛
      fillEllipseF(g, 12 + sw * 0.4, 20.5, 7.6, 5.2, "#25582c");
      fillEllipseF(g, 11.5 + sw * 0.5, 19.2, 6.4, 4.3, "#3b7c3c");
      fillEllipseF(g, 9.5 + sw * 0.5, 17.8, 4.0, 2.8, "#56a24e");
      fillEllipseF(g, 14.5 + sw * 0.5, 18.2, 3.6, 2.5, "#4e9848");
      const bpts = [[8, 18], [11, 16], [15, 18], [10, 21], [14, 21], [17, 20], [7, 20]];
      if (st > 0) {
        const isBlue = (vv & 1) === 1;
        for (let i = 0; i < Math.min(bpts.length, st + 3); i++) {
          const bx = bpts[i][0] + (bpts[i][1] < 19 ? sw : 0), by = bpts[i][1];
          rectF(g, bx, by, 2, 2, isBlue ? "#4e68d8" : "#e63e58");
          pxF(g, bx, by, isBlue ? "#9eb8ff" : "#ff98a8");
        }
      } else {
        for (let i = 0; i < 4; i++) {
          pxF(g, bpts[i][0], bpts[i][1], "#fff8dc"); pxF(g, bpts[i][0] + 1, bpts[i][1], "#ffd0dc");
        }
      }
      return outlineSprite(cv, "#182218");
    }

    if (tile === T.MUSHROOM) {
      // 苔木灵芝仙菌丛 + 浮动荧光孢子
      rectF(g, 4, 22, 16, 4, "#664529"); rectF(g, 4, 24, 16, 2, "#48301b");
      rectF(g, 5, 22, 7, 1, "#529244"); pxF(g, 14, 22, "#6ab256");
      // 主红伞白斑菌
      rectF(g, 8, 17, 3, 6, "#f4ead8"); rectF(g, 10, 17, 1, 6, "#d4c6ae");
      fillEllipseF(g, 9.5, 16.5, 4.8, 2.8, "#cf352a");
      fillEllipseF(g, 9.0, 15.8, 3.6, 1.8, "#ea4e3e");
      pxF(g, 7, 16, "#fffaf0"); pxF(g, 10, 15, "#fffaf0"); pxF(g, 12, 16, "#fffaf0");
      // 副金黄鸡油菌簇
      rectF(g, 15, 19, 2, 4, "#f0dca8");
      fillEllipseF(g, 16, 18.6, 3.0, 1.8, "#e89e2c");
      fillEllipseF(g, 15.6, 18.1, 2.0, 1.1, "#ffd04e");
      pxF(g, 6 + sw, 12, "#9ef8ee"); pxF(g, 17 - sw, 14, "#ffe888");
      return outlineSprite(cv, "#1c1814");
    }

    // T.MOONBLOOM：八瓣重台星蕊月光宝莲
    fillEllipseF(g, 12, 23, 7.2, 3.2, "#215c4e");
    fillEllipseF(g, 11.5, 22.5, 5.8, 2.4, "#32826e");
    fillEllipseF(g, 12 + sw * 0.4, 19.5, 5.4, 3.2, "#5cc8f2");
    fillEllipseF(g, 12 + sw * 0.5, 18.2, 4.2, 2.8, "#98ebff");
    fillEllipseF(g, 12 + sw * 0.5, 17.0, 2.8, 2.2, "#e6fbff");
    pxF(g, 7 + sw, 18, "#84e4ff"); pxF(g, 17 + sw, 18, "#84e4ff");
    pxF(g, 12 + sw, 14, "#ffffff");
    rectF(g, 11 + sw, 17, 2, 2, "#ffe478");
    pxF(g, 6 - sw, 13, "#b8f8ff"); pxF(g, 18 + sw, 14, "#ffe88e");
    return outlineSprite(cv, "#12242c");
  });
}
