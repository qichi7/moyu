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

// ---- 房屋：楼层(1-3) × 石砌 × 粮仓 × 夜间亮窗（16×28，暖绘木筋粉墙与陶瓦斜顶，v0.11.0）----
function houseSprite(floors, stone, granary, lit) {
  return sprGet(`h${floors}_${stone ? 1 : 0}${granary ? 1 : 0}${lit ? 1 : 0}`, () => {
    const H = 28;
    const { cv, g } = sprCtx(SPR, H);
    const wallCol = stone ? "#d6dde6" : "#f5ebd6";
    const wallDark = stone ? "#aeb8c6" : "#dac9a8";
    const frameCol = stone ? "#7b8798" : "#7a502e";
    const roofCol = granary ? "#dfa234" : (stone ? "#48607c" : "#c95436");
    const roofLit = shade(roofCol, 1.18);
    const roofDark = shade(roofCol, 0.76);
    const wallTop = floors >= 3 ? 6 : floors >= 2 ? 10 : 14;
    const roofBot = wallTop + 2;
    const roofTop = Math.max(0, wallTop - 6); // 契约保持 0/4/8 供屋脊雪帽对齐
    rectF(g, 2, wallTop, 12, 28 - wallTop, wallCol);
    rectF(g, 11, wallTop, 3, 28 - wallTop, wallDark);
    rectF(g, 2, wallTop, 1, 28 - wallTop, frameCol);
    rectF(g, 13, wallTop, 1, 28 - wallTop, shade(frameCol, 0.8));
    if (!stone && !granary) rectF(g, 7, wallTop + 2, 1, 26 - wallTop, shade(frameCol, 1.1)); // 中轴木筋立柱
    rectF(g, 2, roofBot, 12, 1, shade(wallCol, 0.70));          // 挑檐深影
    rectF(g, 1, 26, 14, 2, stone ? "#747f90" : "#8c7d6b");      // 青石阶基
    rectF(g, 5, 27, 6, 1, "#b8afa2");                           // 门前踏石
    if (stone) {
      for (let y = wallTop + 3; y < 26; y += 3) rectF(g, 3, y, 10, 1, "#b6c0ce");
    } else if (floors >= 2) {
      for (let fl = 1; fl < floors; fl++) rectF(g, 2, 26 - fl * 4 - 1, 12, 1, "#875b36");
    }
    if (!granary) rectF(g, 11, Math.max(0, roofTop - 1), 2, 4, stone ? "#6b7482" : "#967562"); // 砖砌烟囱
    for (let y = roofTop; y < roofBot; y++) {
      const k = (y - roofTop) / (roofBot - roofTop);
      const half = 2 + Math.round(k * 6);
      rectF(g, 8 - half, y, half * 2, 1, (y & 1) ? roofCol : roofLit);
      rectF(g, 9, y, Math.max(0, half - 1), 1, roofDark);
      if (y === roofBot - 1) { pxF(g, Math.max(0, 8 - half), y, roofLit); pxF(g, Math.min(15, 7 + half), y, roofDark); }
    }
    rectF(g, 5, Math.max(0, roofTop), 6, 1, roofLit);           // 陶瓦屋脊亮线
    if (granary) {
      pxF(g, 7, Math.max(0, roofTop - 1), "#ffe680"); pxF(g, 8, Math.max(0, roofTop - 1), "#ffe680"); // 鎏金宝顶
      rectF(g, 4, 20, 8, 6, "#543319"); rectF(g, 4, 19, 8, 1, "#784b27");
      rectF(g, 7, 20, 2, 6, "#3d2410");
      pxF(g, 6, 23, "#f0c668"); pxF(g, 9, 23, "#f0c668");
      rectF(g, 2, 24, 2, 2, "#d8b878"); rectF(g, 12, 24, 2, 2, "#cca866"); // 门外粮袋
      rectF(g, 3, roofBot, 10, 1, "#f6cc66");
    } else {
      rectF(g, 8, 21, 3, 5, "#4d2f18"); rectF(g, 8, 20, 3, 1, "#6e4524"); // 拱眉木门
      pxF(g, 10, 23, "#e8c16a");
      const win1 = lit ? "#ffe680" : "#4a688e";
      rectF(g, 3, 21, 3, 2, win1);
      if (lit) pxF(g, 3, 21, "#fff9d2");
      rectF(g, 3, 23, 3, 1, "#4e8f42"); pxF(g, 4, 23, "#ea6266"); // 窗台花箱
    }
    if (floors >= 2) {
      const win = lit ? "#ffe680" : "#4a688e";
      for (let fl = 0; fl < floors - 1; fl++) {
        const wy = 21 - (fl + 1) * 4;
        rectF(g, 3, wy, 3, 2, win); rectF(g, 10, wy, 3, 2, win);
        if (lit) { pxF(g, 3, wy, "#fff9d2"); pxF(g, 10, wy, "#fff9d2"); }
      }
    }
    return cv;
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
      case "walk1": case "walk2": case "run1": case "run2": {
        const run = pose === "run1" || pose === "run2";
        const swayL = pose === "walk1" || pose === "run1";   // 裙摆左右 1px 摆动
        if (f) {
          dress(swayL ? 3 : 5, 8);
          if (run) rectF(g, 7, 8, 4, 1, top);   // 跑：肩部前倾错位
          fArms();
        } else {
          torso(run);
          if (pose === "walk1") { pxF(g, 4, 9, top); armSide(3, 9, 12); armSide(11, 9, 12); }
          else if (pose === "walk2") { armSide(4, 9, 12); pxF(g, 11, 9, top); armSide(12, 9, 12); }
          else if (pose === "run1") {   // 大幅摆：一臂前上、一臂后下
            pxF(g, 3, 8, top); pxF(g, 3, 9, top); pxF(g, 4, 9, top); pxF(g, 3, 10, hand);
            pxF(g, 11, 10, top); pxF(g, 12, 11, top); pxF(g, 12, 12, hand);
          } else {
            pxF(g, 12, 8, top); pxF(g, 12, 9, top); pxF(g, 11, 9, top); pxF(g, 12, 10, hand);
            pxF(g, 4, 10, top); pxF(g, 3, 11, top); pxF(g, 3, 12, hand);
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
    const drawVert = () => {   // 正/背视：左右对称 + 中缝细节（与侧面像区分；脸/后脑由 head 层区分）
      const seam = () => { pxF(g, 8, 9, dark); pxF(g, 8, 10, dark); };
      switch (pose) {
      case "stand": case "walk1": case "walk2":
        if (f) { dress(4, 8); fArms(); seam(); } else { torso(false); armSide(4, 9, 12); armSide(11, 9, 12); seam(); }
        break;
      case "run1": case "run2":   // 跑：双臂前后错位 1px
        if (f) { dress(4, 8); pxF(g, 4, 9, top); pxF(g, 4, 10, hand); pxF(g, 11, 9, top); pxF(g, 11, 10, hand); seam(); }
        else { torso(true); pxF(g, 3, 10, top); pxF(g, 3, 11, hand); pxF(g, 12, 9, top); pxF(g, 12, 10, hand); seam(); }
        break;
      case "hammer1": case "hammer2": case "axe1": case "axe2":
      case "hoe1": case "hoe2": case "shovel1": case "shovel2": {
        const up = pose.endsWith("1");
        if (f) dress(4, 8); else torso(false);
        if (up) {   // 双臂高举过顶，工具居中上举
          pxF(g, 4, 8, top); pxF(g, 5, 7, top); pxF(g, 6, 6, top);
          pxF(g, 11, 8, top); pxF(g, 10, 7, top); pxF(g, 9, 6, top);
          rectF(g, 8, 0, 1, 6, H);
          if (pose === "hammer1") rectF(g, 7, 0, 3, 1, "#9aa0a8");
          else if (pose === "axe1") rectF(g, 9, 0, 2, 1, "#c9cdd4");
          else if (pose === "hoe1") rectF(g, 7, 0, 3, 1, "#8a8a92");
          else rectF(g, 7, 0, 3, 2, "#b8a266");
        } else {    // 工具落在身前地面
          armSide(4, 9, 12); armSide(11, 9, 12);
          rectF(g, 8, 10, 1, 3, H);
          if (pose === "hammer2") rectF(g, 7, 13, 3, 1, "#9aa0a8");
          else if (pose === "axe2") rectF(g, 9, 13, 2, 1, "#c9cdd4");
          else if (pose === "hoe2") rectF(g, 7, 13, 3, 1, "#8a8a92");
          else rectF(g, 7, 12, 3, 2, "#b8a266");
        }
        break;
      }
      case "eat1": case "eat2":   // 进食：双手捧碗于胸前/放下
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12); armSide(11, 9, 12);
        if (pose === "eat1") { pxF(g, 6, 8, top); pxF(g, 9, 8, top); rectF(g, 7, 8, 2, 1, hand); }
        break;
      case "fish1": case "fish2":   // 持竿正/背视：双手并拢于身前中线（竿指镜头）
        if (f) dress(4, 8); else torso(false);
        pxF(g, 4, 9, top); pxF(g, 4, 10, hand); pxF(g, 11, 9, top); pxF(g, 11, 10, hand);
        pxF(g, 4, 8, top); pxF(g, 11, 8, top); pxF(g, 3, 10, hand); pxF(g, 12, 10, hand);
        break;
      case "drink1": case "drink2": {   // 饮用正/背视：杯举面前中央（背面只见手臂）
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12); armSide(11, 9, 12);
        if (pose === "drink1") { pxF(g, 6, 8, top); pxF(g, 9, 8, top); rectF(g, 7, 7, 2, 2, "#c9a86a"); }
        else { rectF(g, 7, 10, 2, 2, "#c9a86a"); }
        break;
      }
      case "brew1": case "brew2":   // 酿造正/背视：桶在身前中央（背面被身体遮挡只露棒头）
        if (f) dress(4, 8); else torso(false);
        armSide(4, 9, 12); armSide(11, 9, 12);
        if (pose === "brew1") rectF(g, 7, 9, 1, 4, H);
        else rectF(g, 8, 10, 1, 4, H);
        break;
      default: drawSide(); break;   // sleep/row/stumble 仅 side：回退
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
        case "walk1": leg(4, 13, 15); leg(9, 13, 15); break;
        case "walk2": leg(5, 13, 15); leg(10, 13, 15); break;
        case "run1":  leg(3, 13, 15); leg(10, 13, 15); break;
        case "run2":  leg(5, 13, 14); leg(9, 13, 15); break;
        case "fish":  leg(4, 13, 15); leg(10, 13, 15); break;
        case "row":   leg(4, 12, 14); leg(10, 12, 14); break;
      }
    } else {
      switch (poseKey) {
        case "stand": case "fish": leg(4, 13, 15); leg(10, 13, 15); break;
        case "walk1": leg(4, 12, 15); leg(10, 13, 15); break;
        case "walk2": leg(4, 13, 15); leg(10, 12, 15); break;
        case "run1":  leg(3, 13, 15); leg(11, 13, 15); break;
        case "run2":  leg(4, 12, 15); leg(10, 12, 15); break;
        case "row":   leg(5, 13, 15); leg(9, 13, 15); break;
      }
    }
    return outlineSprite(cv, "#1a1a26");
  });
}

// ---- head 层（v0.15.0 精绘：圆润脸部暗廓、红润腮红、三阶高光秀发、绸带草帽/竹笠与银发长者胡须）----
function agentHeadSprite(skin, style, hairC, sex, native, view, elder) {
  const vw = view === "front" || view === "back" || view === "side" ? view : "front";
  const isElder = !!elder;
  const hc = isElder ? "#dfe5ef" : hairC;
  const hHi = isElder ? "#f5f8fc" : shadeHex(hc, 1.25);
  const hDk = isElder ? "#aeb8c8" : shadeHex(hc, 0.74);
  const skDk = shadeHex(skin, 0.88);
  return sprGet(`h${skin}_${style}_${hc}_${sex}_${vw}_${native ? 1 : 0}_${isElder ? 1 : 0}`, () => {
    const { cv, g } = sprCtx(SPR, SPR);
    rectF(g, 6, 2, 4, 1, skin);
    rectF(g, 5, 3, 6, 5, skin);
    rectF(g, 5, 7, 6, 1, skDk);       // 下颌柔影
    rectF(g, 7, 8, 2, 1, skDk);       // 脖颈
    if (vw === "front") {
      pxF(g, 4, 5, skDk); pxF(g, 11, 5, skDk);
      pxF(g, 6, 5, "#181a28"); pxF(g, 9, 5, "#181a28");            // 灵动双眼
      pxF(g, 5, 6, "#e89c94"); pxF(g, 10, 6, "#e89c94");           // 暖色腮红
      pxF(g, 7, 7, shadeHex(skin, 0.76)); pxF(g, 8, 7, shadeHex(skin, 0.78));
      if (isElder && sex !== "f") { rectF(g, 6, 7, 4, 2, "#eef2f8"); pxF(g, 7, 9, "#dce2ec"); } // 老者银髯
    } else if (vw === "side") {
      pxF(g, 4, 5, skDk);
      pxF(g, 11, 5, skin); pxF(g, 11, 6, skDk);
      pxF(g, 9, 5, "#181a28");
      pxF(g, 8, 6, "#e89c94");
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
    if (native) { rectF(g, 8, 0, 1, 3, "#f7f3e6"); pxF(g, 8, 0, "#e25b45"); } // 彩冠白羽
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
function bakeUnicorn() {
  const { cv, g } = sprCtx(24, 18);
  fillEllipseF(g, 10, 9, 8, 3.8, "#faf8ff");             // 雪白圣躯
  fillEllipseF(g, 10, 10, 6.5, 2, "#eae4f8");
  rectF(g, 16, 4, 3, 5, "#faf8ff");                      // 修长马颈
  rectF(g, 17, 2, 5, 4, "#faf8ff");
  rectF(g, 21, 3, 2, 2, "#e8def8");
  pxF(g, 19, 3, "#4286e0");                              // 琉璃蓝眸
  rectF(g, 14, 3, 2, 4, "#d8b4f8"); pxF(g, 15, 2, "#9ad8ff"); // 虹彩流鬃
  rectF(g, 21, 0, 1, 2, "#ffe066"); pxF(g, 22, 0, "#fff7b8"); // 螺旋鎏金圣角
  fillEllipseF(g, 2, 7, 2.4, 3.2, "#d8b4f8"); pxF(g, 1, 8, "#9ad8ff");
  for (const lx of [4, 8, 13, 17]) {
    rectF(g, lx, 12, 2, 4, "#ebe5f6");
    pxF(g, lx, 16, "#e8c85a");                           // 金蹄
  }
  return outlineSprite(cv, "#7a6e98");
}

// v0.6.10 / v0.18.0 精绘：骑手 sprite（枣红鞍马 + 锦衣披风骑手，侧视 16×24 底行锚定）
function bakeRiderSide(frame) {
  const { cv, g } = sprCtx(16, 24);
  const bob = frame === 1 ? 1 : 0;
  fillEllipseF(g, 1.5, 15.5, 1.8, 2.6, "#2e1d14");       // 乌黑飞扬马尾
  const legs = frame === 0
    ? [[12, 23], [14, 22], [4, 23], [2, 22]]
    : [[10, 23], [12, 22], [5, 23], [3, 22]];
  for (const [lx, hy] of legs) {
    rectF(g, lx, 18, 1.4, hy - 18, "#824623");
    pxF(g, lx, hy - 1, "#f0e8dc");                       // 踏雪白袜
    pxF(g, lx, hy, "#241710");
  }
  fillEllipseF(g, 7, 16.5, 5.5, 3.1, "#9e582f");         // 枣红骏马躯干
  fillEllipseF(g, 7, 15.2, 4.2, 1.5, "#bf7140");
  rectF(g, 5, 14, 4, 2, "#5c361c"); pxF(g, 7, 14, "#e8be58"); // 雕花皮鞍与鎏金鞍扣
  rectF(g, 10, 12, 2.2, 5, "#9e582f");
  rectF(g, 9.5, 10.5, 1.2, 4, "#2e1d14");                // 颈鬃
  rectF(g, 11, 9, 4, 3, "#a86034");
  rectF(g, 14, 10, 2, 1.4, "#784120"); pxF(g, 14, 9.5, "#f5eee4");
  pxF(g, 12.5, 9.5, "#14100e");
  // —— 精绘骑手（立领锦衣 + 随风短披肩 + 金马镫）——
  rectF(g, 4.5 - bob * 0.5, 7 + bob, 2, 3.5, "#c94638"); // 随风扬起的朱红披肩
  rectF(g, 6, 11.5 + bob, 4, 1.6, "#394b6e");
  rectF(g, 8.8, 13 + bob, 1.6, 3.5, "#394b6e");
  pxF(g, 9, 16 + bob, "#f0c65e");                        // 鎏金马镫
  rectF(g, 6.5, 6.5 + bob, 2.8, 5.2, "#d96444");
  pxF(g, 7.5, 6.5 + bob, "#f7efe0");                     // 白衬衣领
  rectF(g, 6.5, 10.5 + bob, 2.8, 1, "#4e331c");          // 束腰革带
  pxF(g, 9.5, 7.5 + bob, "#d96444");
  pxF(g, 10.5, 8.2 + bob, "#f4dcb8");
  rectF(g, 11, 8.5 + bob, 2, 0.8, "#5c3a1e");            // 缰绳
  rectF(g, 7.5, 3.5 + bob, 2.6, 2.8, "#f4dcb8");
  rectF(g, 7.2, 2.5 + bob, 3, 1.4, "#261d16");
  pxF(g, 9.5, 4.5 + bob, "#181a28");
  return outlineSprite(cv, "#24160c");
}
// 契约 API（S5 → 渲染层消费）：frame∈{0,1} 马步腿两帧；缓存键 rider{frame}
function riderSprite(frame) {
  const f = frame === 1 ? 1 : 0;
  return sprGet(`rider${f}`, () => bakeRiderSide(f));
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
function bakeMermaid() {   // 鲛人人鱼（v0.15.0 精绘）：珊瑚珠冠 + 绯金长发 + 翡翠幻彩鱼尾
  const { cv, g } = sprCtx(20, 15);
  fillEllipseF(g, 13, 4.5, 2.8, 2.8, "#f6d8bc");
  pxF(g, 14, 4, "#1a2436"); pxF(g, 13, 2, "#ffe47a");      // 明眸与珍珠宝冠
  fillEllipseF(g, 10, 4, 3.2, 2.2, "#e87846");             // 绯金长发
  rectF(g, 10, 6.5, 5, 3, "#f6d8bc");
  rectF(g, 11, 7, 3, 1.5, "#78d8e8");                      // 贝壳胸衣
  fillEllipseF(g, 7, 9.5, 4.8, 2.2, "#32b89a");            // 翡翠鳞尾
  fillEllipseF(g, 2.2, 9.5, 2.2, 3.6, "#4ee0c4");          // 纱状分叉尾鳍
  pxF(g, 8, 9, "#a6fff0"); pxF(g, 6, 10, "#a6fff0");
  return outlineSprite(cv, "#174d42");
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
function bakeQilin() {   // 瑞兽麒麟：翡翠金鳞 + 珊瑚玉角 + 肩绕祥焰 + 金蹄
  const { cv, g } = sprCtx(24, 19);
  fillEllipseF(g, 10, 10, 7.6, 3.8, "#3eb89c");            // 翠玉麟躯
  fillEllipseF(g, 10, 9.2, 5.6, 2.2, "#6ce0c4");
  pxF(g, 8, 9, "#ffd866"); pxF(g, 11, 10, "#ffd866");      // 金鳞闪烁
  rectF(g, 15, 5, 3, 6, "#3eb89c");
  fillEllipseF(g, 18.5, 4.8, 3.4, 2.6, "#4cc9ac");
  rectF(g, 16, 1, 1, 3, "#ffd866"); pxF(g, 15, 1, "#fff3a8"); // 鎏金龙角
  rectF(g, 18, 1, 1, 2, "#ffd866");
  rectF(g, 13, 4, 2, 4, "#ff8838"); pxF(g, 12, 6, "#ffd25a"); // 瑞焰披肩
  pxF(g, 19.5, 4.2, "#fff6b0");                            // 金眸
  fillEllipseF(g, 2.5, 8.5, 2.8, 2.4, "#ff8838"); pxF(g, 1.5, 8, "#ffd866"); // 火焰祥尾
  for (const lx of [5, 8, 13, 16]) {
    rectF(g, lx, 13, 1.8, 4, "#369e86");
    rectF(g, lx, 17, 2, 1, "#ffd866");
  }
  return outlineSprite(cv, "#194d44");
}
function bakeNineTailedFox() {   // 青丘九尾灵狐：雪白灵躯 + 绯金双耳 + 扇展流苏九尾
  const { cv, g } = sprCtx(24, 16);
  // 扇形舒展多束灵尾（x=1..9）
  for (const [tx, ty, rx, ry, col] of [
    [4.5, 4.5, 3.8, 1.4, "#f4ecff"], [3.8, 7.0, 3.8, 1.5, "#fff6ff"],
    [4.5, 9.6, 3.6, 1.4, "#f4ecff"], [5.8, 3.0, 3.0, 1.2, "#eadcff"],
    [5.8, 11.2, 3.0, 1.2, "#eadcff"]
  ]) {
    fillEllipseF(g, tx, ty, rx, ry, col);
    pxF(g, Math.max(1, Math.round(tx - rx + 0.6)), Math.round(ty), "#ff6b96"); // 绯红灵焰尾尖
  }
  fillEllipseF(g, 13, 9.5, 5.4, 2.8, "#fcfaff");
  fillEllipseF(g, 18.5, 6.8, 3.0, 2.4, "#fcfaff");
  fillEllipseF(g, 21.2, 7.4, 1.6, 1.1, "#fff0f6");
  rectF(g, 17, 3, 1, 3, "#ff6b96"); rectF(g, 19.5, 3, 1, 3, "#ff6b96"); // 绯金尖耳
  pxF(g, 19.5, 6.2, "#d9386a");                            // 赤玉灵瞳
  pxF(g, 15, 8.5, "#ffd668");                              // 金铃仙绶
  for (const lx of [10, 12.5, 16, 18]) rectF(g, lx, 12, 1.4, 3, "#ebe4f8");
  return outlineSprite(cv, "#6e568c");
}
function bakeKunpeng() {   // 北冥巨鲲：星海靛蓝巨躯 + 垂天流光翼鳍 + 金青星纹
  const { cv, g } = sprCtx(40, 20);
  fillEllipseF(g, 22, 10, 14.5, 6.2, "#1c3d6e");
  fillEllipseF(g, 23, 12.8, 11.5, 3.0, "#4ca6d8");         // 碧青荧光腹
  fillEllipseF(g, 22, 7.8, 10.5, 2.6, "#2a5b9c");
  // 垂天翼状长胸鳍
  fillEllipseF(g, 21, 15.8, 6.5, 2.4, "#2d74b8");
  fillEllipseF(g, 19, 4.2, 4.8, 1.8, "#2d74b8");
  rectF(g, 5, 9, 5, 3, "#1c3d6e");
  fillEllipseF(g, 3, 6.2, 3.6, 2.6, "#3688c8");
  fillEllipseF(g, 3, 13.8, 3.6, 2.6, "#3688c8");
  // 星宿灵纹
  for (const [sx, sy, sc] of [[14, 9, "#8ef6ff"], [18, 8, "#ffe484"], [23, 9, "#8ef6ff"], [27, 8, "#ffe484"], [32, 8, "#ffffff"]]) {
    pxF(g, sx, sy, sc);
  }
  rectF(g, 30, 12, 6, 1, "#142a4c");
  return outlineSprite(cv, "#0d1e38");
}
function bakeXuanwu() {   // 灵岳玄武：墨玉山岳巨甲 + 古篆金纹 + 苍松灵蛇护背
  const { cv, g } = sprCtx(24, 17);
  fillEllipseF(g, 10.5, 9.5, 7.6, 5.2, "#29544c");         // 墨玉灵甲
  fillEllipseF(g, 10, 7.2, 5.2, 3.4, "#3d786a");           // 背负灵岳峰峦
  fillEllipseF(g, 9.5, 5.2, 3.0, 2.0, "#529e88");
  pxF(g, 8, 8, "#f2c864"); pxF(g, 11, 7, "#f2c864"); pxF(g, 13, 9, "#7ef2d4"); // 古篆星纹
  // 盘绕青灵蛇影
  rectF(g, 6, 4, 1, 4, "#7ce8c8"); rectF(g, 7, 3, 3, 1, "#7ce8c8"); pxF(g, 10, 3, "#ffe878");
  rectF(g, 2, 12, 16, 1.5, "#1f403a");
  fillEllipseF(g, 19.5, 9.5, 2.8, 2.2, "#468272");         // 龙头龟首
  pxF(g, 20.5, 8.8, "#ffe878"); pxF(g, 19, 7, "#f2c864");
  rectF(g, 4, 13, 3, 2.5, "#35665b"); rectF(g, 14, 13, 3, 2.5, "#35665b");
  return outlineSprite(cv, "#122924");
}

// ---- 飞行生灵与空中神兽两帧扑翼烘焙（v0.15.0：凤凰/青龙/丹顶鹤/小仙龙专属高精像素）----
function bakeFlier(type, frame, vw) {
  if (type === "bird") return bakeBird(frame, vw);
  if (type === "crane") {   // 丹顶鹤：雪羽墨翼朱砂冠
    const { cv, g } = sprCtx(18, 13);
    const wy = frame ? 2 : 8;
    fillEllipseF(g, 9, 6.5, 4.2, 1.8, "#f7f9fc");
    rectF(g, 12, 5, 4, 1.4, "#f7f9fc"); pxF(g, 15, 4.5, "#e03c3c"); // 修颈朱顶
    pxF(g, 16.5, 5.2, "#d9a84e");                                   // 长喙
    rectF(g, 2, 6, 3, 1, "#242834");                                // 墨尾羽
    fillEllipseF(g, 8.5, wy, 3.4, 2.2, "#ffffff");
    rectF(g, 6, frame ? 0.5 : 9.5, 4, 1.2, "#242834");              // 墨色羽尖
    return outlineSprite(cv, "#3a4252");
  }
  if (type === "phoenix") {   // 浴火凤凰：丹朱金羽 + 华丽凤冠 + 三缕流火长翎
    const { cv, g } = sprCtx(24, 16);
    const wy = frame ? 3 : 11;
    // 三道曳地金红尾翎
    rectF(g, 1, 6, 8, 1.2, "#ff5a36"); pxF(g, 1, 6, "#ffe46b");
    rectF(g, 2, 8.5, 7, 1.2, "#f59c2a"); pxF(g, 2, 8.5, "#fff29c");
    rectF(g, 3, 4, 6, 1, "#f59c2a");
    fillEllipseF(g, 13, 7.5, 4.8, 2.4, "#e8442c");
    fillEllipseF(g, 14, 7.5, 3.0, 1.5, "#ffb838");
    fillEllipseF(g, 18.5, 5.5, 2.2, 2.0, "#f25438");
    rectF(g, 17, 2.5, 2, 2, "#ffd858"); pxF(g, 21, 5.5, "#ffe478"); // 金凤冠与金喙
    pxF(g, 19, 5, "#fff8c8");
    fillEllipseF(g, 12.5, wy, 4.6, 2.8, "#ff7830");
    fillEllipseF(g, 12.5, frame ? 2 : 12, 3.2, 1.4, "#ffe066");
    return outlineSprite(cv, "#6e1d14");
  }
  if (type === "azure_dragon") {   // 东海青龙：蜿蜒苍翠龙躯 + 金角金鬃 + 雷电龙珠
    const { cv, g } = sprCtx(28, 16);
    const wave = frame ? -1.2 : 1.2;
    for (let seg = 0; seg < 7; seg++) {
      const sx = 4 + seg * 2.8;
      const sy = 8.5 + Math.sin(seg * 0.95 + (frame ? 1.4 : 0)) * 2.4;
      fillEllipseF(g, sx, sy, 2.3, 2.0, seg % 2 === 0 ? "#2eb894" : "#4cd9b4");
      pxF(g, Math.round(sx), Math.round(sy - 2), "#f4c858");        // 金色背鳍龙鬃
    }
    pxF(g, 2, Math.round(8.5 + wave), "#7ef6e0");                   // 龙尾灵焰
    fillEllipseF(g, 23, 6.8, 3.2, 2.4, "#36c49e");                  // 威严龙首
    rectF(g, 20, 3, 1.5, 3, "#f6cf62"); pxF(g, 19, 3, "#fff4a8");   // 分叉金龙角
    rectF(g, 24, 7.5, 3, 1.2, "#7ef6e0");                           // 飘逸龙须
    pxF(g, 24, 6, "#fff7a8");                                       // 金睛
    fillEllipseF(g, 26, 10.5, 1.4, 1.4, "#aef8ff");                 // 掌中雷电宝珠
    return outlineSprite(cv, "#13473c");
  }
  // fairy 小仙龙：翠紫蝶翼微龙
  const { cv, g } = sprCtx(16, 12);
  const wy = frame ? 2.5 : 8.5;
  fillEllipseF(g, 8, 6.5, 3.8, 1.8, "#68d8b8");
  fillEllipseF(g, 12, 5.2, 2.0, 1.8, "#7ce8c8");
  pxF(g, 12.8, 4.8, "#1c2030");
  rectF(g, 2, 6, 3, 1.2, "#b884f0");
  fillEllipseF(g, 7.5, wy, 3.0, 2.2, "#c996f8");
  pxF(g, 7.5, wy, "#f2e6ff");
  return outlineSprite(cv, "#2d4a58");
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
function creatureSprite(type, frame, view) {
  const vw = view === "front" || view === "back" ? view : "side";
  return sprGet(`c${type}_${frame || 0}_${vw}`, () => {
    const meta = CREATURE_META[type];
    if (meta && meta.flier) return bakeFlier(type, frame || 0, vw);
    if (vw !== "side") return bakeCreatureVert(type, vw);
    return BAKE_CREATURES[type] ? BAKE_CREATURES[type]() : bakeCow();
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
        fillEllipseF(g, cx - 5, 7, 2.5, 2.2, "#f4ecff"); pxF(g, cx - 7, 6, "#ff6b96");
        fillEllipseF(g, cx + 5, 7, 2.5, 2.2, "#f4ecff"); pxF(g, cx + 7, 6, "#ff6b96");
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
        for (const ox of [-5, -2.5, 0, 2.5, 5]) {
          fillEllipseF(g, cx + ox, 8.5, 1.8, 3.2, "#fff6ff");
          pxF(g, Math.round(cx + ox), 5, "#ff6b96");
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
  if (type === "mermaid") {   // v0.5.0：人鱼正/背视（头肩 + 鳞尾分叉）
    const { cv, g } = sprCtx(14, 14);
    if (front) {
      fillEllipseF(g, 7, 3.5, 2.6, 2.6, "#f0d0b0");
      pxF(g, 5.5, 3, "#111111"); pxF(g, 8.5, 3, "#111111");
      fillEllipseF(g, 7, 1.6, 2.6, 1.4, "#e88a4a");       // 发
      rectF(g, 4.5, 6, 5, 4, "#3aa88a");                   // 身
      fillEllipseF(g, 7, 11, 2.4, 2.4, "#3aa88a");         // 尾根
      fillEllipseF(g, 4.5, 12.5, 1.6, 1.6, "#2a8870"); fillEllipseF(g, 9.5, 12.5, 1.6, 1.6, "#2a8870");   // 尾鳍分叉
    } else {
      fillEllipseF(g, 7, 3.5, 2.8, 2.6, "#e88a4a");        // 背视满头橙发
      rectF(g, 4.5, 6, 5, 4, "#2f9078");
      fillEllipseF(g, 7, 11, 2.4, 2.4, "#2f9078");
      fillEllipseF(g, 4.5, 12.5, 1.6, 1.6, "#20705c"); fillEllipseF(g, 9.5, 12.5, 1.6, 1.6, "#20705c");
    }
    return outlineSprite(cv, "#1a5a48");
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
    const { cv, g } = sprCtx(20, 16);
    fillEllipseF(g, 10, 9, 7, 5, "#29544c");
    fillEllipseF(g, 10, 6.8, 4.6, 3, "#3d786a");
    pxF(g, 8, 7, "#f2c864"); pxF(g, 12, 7, "#7ef2d4");
    if (front) {
      fillEllipseF(g, 10, 2.6, 2.6, 2, "#468272");
      pxF(g, 8.8, 2.2, "#ffe878"); pxF(g, 11.2, 2.2, "#ffe878");
    } else {
      rectF(g, 9, 13, 2, 2, "#468272");
    }
    return outlineSprite(cv, "#122924");
  }
  if (type === "kunpeng") {
    const { cv, g } = sprCtx(38, 18);
    if (front) {
      fillEllipseF(g, 19, 9, 12, 6.8, "#1c3d6e");
      fillEllipseF(g, 19, 13, 9, 2.8, "#4ca6d8");
      fillEllipseF(g, 5, 11, 4.5, 1.8, "#3688c8"); fillEllipseF(g, 33, 11, 4.5, 1.8, "#3688c8");
      pxF(g, 14, 7, "#8ef6ff"); pxF(g, 24, 7, "#8ef6ff"); pxF(g, 19, 6, "#ffe484");
    } else {
      fillEllipseF(g, 19, 9, 6, 4.5, "#1c3d6e");
      fillEllipseF(g, 10, 6, 6.5, 3.8, "#3688c8"); fillEllipseF(g, 28, 6, 6.5, 3.8, "#3688c8");
      fillEllipseF(g, 10, 12, 6.5, 3.5, "#2a5b9c"); fillEllipseF(g, 28, 12, 6.5, 3.5, "#2a5b9c");
    }
    return outlineSprite(cv, "#0d1e38");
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
    return cv;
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
function shipSprite(kind) {
  return sprGet(`s${kind}`, () => {
    if (kind === "boat") {
      const { cv, g } = sprCtx(18, 12);
      rectF(g, 2, 7, 13, 2, "#8c5a32");               // 暖雪松木渔舟船身
      rectF(g, 1, 7, 1, 1, "#a46d3e"); rectF(g, 15, 6, 2, 2, "#a46d3e");
      rectF(g, 2, 6, 13, 1, "#c48d56");               // 阳光舷缘亮木线
      rectF(g, 3, 9, 11, 1, "#5c391e");               // 吃水暗线
      rectF(g, 4, 10, 9, 1, "#c9eef8");               // 水线碎浪白边
      rectF(g, 6, 7, 2, 1, "#dfad63");                // 小桨座与渔篓高光
      rectF(g, 9, 1, 1, 5, "#4a331d");                // 轻木桅杆
      rectF(g, 10, 2, 3, 3, "#faf3e3");               // 三角小风帆
      rectF(g, 10, 2, 2, 1, "#ffffff");
      rectF(g, 7, 1, 2, 1, "#5ba4cf");                // 蔚蓝风向小旗
      return outlineSprite(cv, "#24180d");
    }
    if (kind === "merchant" || kind === "merchantH") {
      const { cv, g } = sprCtx(28, 19);
      rectF(g, 2, 11, 4, 2, "#9c6e3a");               // 高耸船尾楼
      rectF(g, 2, 10, 3, 1, "#e3b55a");               // 船尾鎏金栏杆与尾灯
      rectF(g, 1, 10, 1, 1, "#ffe588");
      rectF(g, 3, 12, 21, 3, "#845a2e");              // 宽腹商船桃花心木船体
      rectF(g, 24, 11, 2, 3, "#9c6e3a");              // 昂扬船首
      rectF(g, 26, 10, 2, 1, "#6b4924");              // 斜伸船首斜桅
      rectF(g, 4, 15, 19, 1, "#57391b");              // 龙骨水线阴影
      rectF(g, 5, 16, 17, 1, "#bfe9f7");              // 碧浪水线高光
      rectF(g, 3, 11, 21, 1, "#e0b054");              // 鎏金舷线
      rectF(g, 8, 13, 1, 1, "#f5d378"); rectF(g, 13, 13, 1, 1, "#f5d378"); rectF(g, 18, 13, 1, 1, "#f5d378"); // 黄铜舷窗
      rectF(g, 6, 9, 4, 2, "#bf8a49"); rectF(g, 10, 10, 3, 1, "#c94e3a"); // 甲板货箱与红布包裹
      rectF(g, 14, 1, 1, 10, "#4a331c");              // 主桅
      if (kind === "merchant") {
        for (let y = 2; y < 11; y++) {
          const w = 2 + Math.round(Math.sin(((y - 2) / 8) * Math.PI) * 3.2 + (y - 2) * 0.55);
          const isCream = ((y - 2) >> 1) % 2 === 0;
          const base = isCream ? "#f7efe0" : "#d44b38";
          const hi = isCream ? "#fffdf7" : "#e8634f";
          rectF(g, 15, y, w, 1, base);                // 鼓风弧面红白条纹大商帆
          rectF(g, 15 + Math.max(0, w - 2), y, Math.min(2, w), 1, hi);
        }
        rectF(g, 11, 1, 3, 2, "#f2c54e");             // 金色燕尾商旗
      }
      return outlineSprite(cv, "#26180b");
    }
    const { cv, g } = sprCtx(26, 18);
    rectF(g, 2, 10, 3, 2, "#8f6938");                 // 轻快船尾甲板
    rectF(g, 3, 11, 19, 3, "#7a572e");                // 远航卡拉维尔帆船船体
    rectF(g, 1, 11, 2, 2, "#664723"); rectF(g, 22, 10, 2, 3, "#946d3b");
    rectF(g, 24, 9, 2, 1, "#5c4020");                 // 船首斜桅
    rectF(g, 3, 14, 19, 1, "#52391c");
    rectF(g, 4, 15, 17, 1, "#c4ecf8");                // 破浪水线白沫
    rectF(g, 3, 11, 20, 1, "#c99a52");                // 暖金木舷缘
    rectF(g, 8, 12, 1, 1, "#f0cf7b"); rectF(g, 16, 12, 1, 1, "#f0cf7b"); // 铜舷窗
    rectF(g, 13, 2, 1, 9, "#47311b");                 // 主桅
    if (kind === "ship" || kind === "rescue") {
      const isRescue = kind === "rescue";
      const sailShade = isRescue ? "#c43a2d" : "#e3d7be";
      const sailMain = isRescue ? "#e35344" : "#f7f1e1";
      const sailHi = isRescue ? "#f77668" : "#fffdf7";
      for (let y = 3; y < 10; y++) {
        const w = 2 + Math.round(Math.sin(((y - 3) / 6) * Math.PI) * 2.2 + (y - 3) * 0.5);
        rectF(g, 14, y, w, 1, sailMain);              // 饱满弧形鼓风帆面
        rectF(g, 14, y, 1, 1, sailShade);
        rectF(g, 14 + Math.max(1, w - 2), y, 1, 1, sailHi);
      }
      rectF(g, 10, 2, 3, 1, isRescue ? "#ffd966" : "#e8c872"); // 飘扬桅顶长旗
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

function roofSnowSprite(v) {    // 房顶薄雪盖（v0.6.19 新增）：白雪线沿屋脊扁条 + 檐口 1~2 处小垂雪，低对比，透明底（2 变体）
  return sprGet(`rsnow${v}`, () => {
    const { cv, g } = sprCtx(SPR, 4);                              // 16×4 扁条，画在屋顶上沿
    rectF(g, 2, 0, 12, 2, "#f4f9fd");                              // 主雪线（上 2 行）
    rectF(g, 1, 1, 14, 1, "#f4f9fd");                              // 次行略宽，压住屋脊两肩
    rectF(g, 2, 2, 12, 1, "#c9dcea");                              // 底沿淡蓝雪棱
    if (v === 0) {
      rectF(g, 3, 3, 1, 1, "#c9dcea");                             // 檐口垂雪 ①
      pxF(g, 4, 3, "#eef5fb");
      rectF(g, 10, 3, 2, 1, "#c9dcea");                            // 檐口垂雪 ②（2px）
    } else {
      rectF(g, 4, 3, 2, 1, "#c9dcea");                             // 垂雪错位（2px）
      pxF(g, 11, 3, "#c9dcea");                                    // 檐口垂雪 ②（1px）
      pxF(g, 1, 2, "#eef5fb");                                     // 左端雪粒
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

// 透明底独立自然植被/林木精灵（v0.19.0：脱离整格草底，供亚格随机微偏移自由错落造景，彻底打破树林行列网格感）
function floraPropSprite(tile, v, stock) {
  const vv = (v || 0) & 3, st = (stock || 0) | 0;
  return sprGet(`floraP:${tile}:${vv}:${st}`, () => {
    const { cv, g } = sprCtx(16, 18);
    const y0 = 2;
    if (tile === T.TREE || tile === T.FRUIT) {
      rectF(g, 6, y0 + 10, 4, 5, "#6b4829");
      rectF(g, 8, y0 + 10, 2, 5, "#4c311a");
      pxF(g, 5, y0 + 14, "#593b20"); pxF(g, 10, y0 + 14, "#4c311a");
      fillEllipseF(g, 8, y0 + 7.2, 6.2, 5.4, "#2c5e2e");
      fillEllipseF(g, 7.6, y0 + 6.3, 5.4, 4.6, "#3b7a3a");
      fillEllipseF(g, 6.8, y0 + 5.2, 4.1, 3.5, "#4e9646");
      fillEllipseF(g, 5.8, y0 + 4.0, 2.7, 2.2, "#6ab358");
      pxF(g, 5, y0 + 3, "#8ad06e"); pxF(g, 6, y0 + 3, "#8ad06e");
      if (tile === T.FRUIT && st > 0) {
        const pts = [[5, y0 + 6], [10, y0 + 5], [7, y0 + 8], [11, y0 + 8], [4, y0 + 8]];
        const cnt = Math.min(pts.length, st + 1);
        for (let i = 0; i < cnt; i++) {
          rectF(g, pts[i][0], pts[i][1], 2, 2, "#df3e32");
          pxF(g, pts[i][0], pts[i][1], "#ff8870");
        }
      }
    } else if (tile === T.BAMBOO) {
      const xs = [3, 6, 9, 12];
      for (let i = 0; i < 4; i++) {
        const bx = xs[i], top = y0 + (i % 2 === 0 ? 1 : 2);
        rectF(g, bx, top, 2, 14 - (top - y0), i % 2 ? "#478c44" : "#5ca653");
        rectF(g, bx + 1, top, 1, 14 - (top - y0), "#356e34");
        for (let ny = top + 3; ny < y0 + 13; ny += 4) rectF(g, bx, ny, 2, 1, "#8ed07c");
      }
      rectF(g, 2, y0 + 2, 3, 1, "#7cc46b"); rectF(g, 7, y0, 4, 1, "#8ed07c");
      rectF(g, 11, y0 + 3, 3, 1, "#7cc46b");
      rectF(g, 8, y0 + 12, 2, 3, "#c49a52"); pxF(g, 8, y0 + 11, "#dfc078");
    } else if (tile === T.BERRY) {
      fillEllipseF(g, 8, y0 + 9.5, 5.4, 4.0, "#2f6834");
      fillEllipseF(g, 7.5, y0 + 8.6, 4.4, 3.2, "#438844");
      fillEllipseF(g, 6.8, y0 + 7.6, 2.8, 2.0, "#5ea856");
      if (st > 0) {
        const bpts = [[5, y0 + 8], [9, y0 + 7], [7, y0 + 10], [11, y0 + 9], [4, y0 + 10]];
        for (let i = 0; i < Math.min(bpts.length, st + 1); i++) {
          pxF(g, bpts[i][0], bpts[i][1], i % 2 ? "#e84a5f" : "#ff6b81");
        }
      } else {
        pxF(g, 6, y0 + 8, "#fff2c6"); pxF(g, 10, y0 + 9, "#fff2c6");
      }
    } else if (tile === T.MUSHROOM) {
      rectF(g, 3, y0 + 11, 10, 3, "#6b4a2e"); rectF(g, 4, y0 + 11, 5, 1, "#558c46");
      rectF(g, 5, y0 + 8, 2, 4, "#efe6d4");
      fillEllipseF(g, 6, y0 + 7.5, 3.4, 2.0, "#d63b2f");
      pxF(g, 5, y0 + 7, "#fff8ec"); pxF(g, 7, y0 + 7, "#fff8ec");
      rectF(g, 10, y0 + 9, 2, 3, "#e8c266");
      fillEllipseF(g, 11, y0 + 8.8, 2.2, 1.3, "#f4b43a");
    } else if (tile === T.MOONBLOOM) {
      fillEllipseF(g, 8, y0 + 11, 4.6, 2.4, "#2d6e5e");
      pxF(g, 8, y0 + 6, "#b8f2ff");
      rectF(g, 6, y0 + 7, 4, 3, "#7ce2ff");
      pxF(g, 5, y0 + 8, "#a6eeff"); pxF(g, 10, y0 + 8, "#a6eeff");
      pxF(g, 7, y0 + 9, "#a6eeff"); pxF(g, 8, y0 + 5, "#e4fbff");
      rectF(g, 7, y0 + 7, 2, 2, "#ffe884");
      pxF(g, 4, y0 + 5, "#bff6ff"); pxF(g, 11, y0 + 6, "#ffe884");
    }
    return cv;
  });
}
