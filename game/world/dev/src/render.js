"use strict";
// ============ 渲染：像素 sprite 贴图 / 昼夜光影 / 视口裁剪 / 工程进度 ============
// 画风：全部 tile 与实体走 sprites.js 预烘焙点阵图集，本文件只做场景编排与动态叠加层。
// zoom 语义：≥1 关闭平滑（锐利方块感）、0.4~1 开启平滑（缩小防闪烁）、<0.4 走像素缩略图。

const TILE_PX = 16;
const camera = { x: 0, y: 0, zoom: 1.6 };

// 房屋信息缓存（granary/floors；houses 变化或换世界时按引用+长度重建）
let _hCache = null, _hCacheRef = null, _hCacheLen = -1;
function houseInfo(x, y) {
  if (!_hCache || world.houses !== _hCacheRef || world.houses.length !== _hCacheLen) {
    _hCache = new Map();
    for (let i = 0; i < world.houses.length; i++) {
      const h = world.houses[i];
      _hCache.set(h.x + "," + h.y, h);
    }
    _hCacheRef = world.houses;
    _hCacheLen = world.houses.length;
  }
  return _hCache.get(x + "," + y);
}
// 农田信息缓存（crop 作物变体 / flash 成熟闪光）
let _fCache = null, _fCacheRef = null, _fCacheLen = -1;
function farmInfo(x, y) {
  if (!_fCache || world.farms !== _fCacheRef || world.farms.length !== _fCacheLen) {
    _fCache = new Map();
    for (let i = 0; i < world.farms.length; i++) {
      const f = world.farms[i];
      _fCache.set(f.x + "," + f.y, f);
    }
    _fCacheRef = world.farms;
    _fCacheLen = world.farms.length;
  }
  return _fCache.get(x + "," + y);
}
// 该格属于哪个聚落（粮仓即聚落中心）
function settlementAt(x, y) {
  const list = world.settlements;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (s.x === x && s.y === y) return s;
  }
  return null;
}

// 功能分区底纹缓存（zones 变化不频繁，按 zonesVersion + chunks 引用重建）
let _zCache = null, _zCacheVer = -1, _zCacheChunks = null;
const ZONE_COLOR = { farm: "rgba(222,200,80,0.20)", housing: "rgba(230,150,90,0.18)", market: "rgba(120,180,220,0.18)" };
function zoneAt(x, y) {
  if (!_zCache || world.zonesVersion !== _zCacheVer || world.chunks !== _zCacheChunks) {
    _zCache = new Map();
    for (const s of world.settlements) {
      if (!s.zones) continue;
      for (const z of s.zones) {
        for (let dy = -z.r; dy <= z.r; dy++) {
          for (let dx = -z.r; dx <= z.r; dx++) {
            if (dx * dx + dy * dy > z.r * z.r) continue;
            const k = (z.x + dx) + "," + (z.y + dy);
            if (!_zCache.has(k)) _zCache.set(k, z.type);
          }
        }
      }
    }
    _zCacheVer = world.zonesVersion;
    _zCacheChunks = world.chunks;
  }
  return _zCache.get(x + "," + y);
}

// 气候强度查询（v0.6.16）：优先 A1 的 climateIntensity（0~1 连续强度场；雪线/旱线随 x 噪声摆动
// → x,y 二元依赖，逐候选格直调）。未落地时退化 climateAt：带内满强度 1、带外 0
function climateItOf(x, y) {
  if (typeof climateIntensity === "function") return climateIntensity(x, y) || 0;
  if (typeof climateAt === "function") {
    const c = climateAt(x, y);
    return c === "snow" || c === "drought" ? 1 : 0;
  }
  return 0;
}

// 远景 chunk 缩略图缓存：zoom<0.4 及小地图共用整块 drawImage，避免逐格绘制百万 tile 卡死
// thumbDirty 失效机制：tile 被点亮/施工改写后 chunk 标脏，渲染帧内限流重建——换世界时自动清空旧缓存
const _chunkThumbs = new Map();
let _thumbMapRef = null;
let _thumbBudget = 6;   // 每帧最多重建 6 块（防点亮风暴时的重建尖峰）
function chunkThumb(cx, cy, c) {
  if (world.chunks !== _thumbMapRef) { _chunkThumbs.clear(); _thumbMapRef = world.chunks; }
  const k = cx + "," + cy;
  let cv = _chunkThumbs.get(k);
  if (cv && !c.thumbDirty) return cv;
  if (_thumbBudget <= 0 && cv) return cv;   // 预算耗尽：先用旧图（下一帧补上）
  _thumbBudget--;
  cv = cv || document.createElement("canvas");
  cv.width = CHUNK; cv.height = CHUNK;
  const c2 = cv.getContext("2d");
  const hasPonds = world.ponds && world.ponds.size > 0;
  for (let y = 0; y < CHUNK; y++) {
    for (let x = 0; x < CHUNK; x++) {
      const t = c.tiles[y * CHUNK + x];
      const wx = cx * CHUNK + x, wy = cy * CHUNK + y;
      const eT = c.elev ? elevTierOf(c.elev[y * CHUNK + x]) : 2;
      const isPond = hasPonds && t === T.WATER && world.ponds.has(wx + "," + wy);
      c2.fillStyle = t === T.VOID ? "#05070c"
        : isPond ? POND_VARIANTS[(hash2(wx, wy) * 4) | 0]
        : TILE_ELEV_VARIANTS[t][eT][(hash2(wx, wy) * 4) | 0];
      c2.fillRect(x, y, 1, 1);
    }
  }
  c.thumbDirty = false;
  _chunkThumbs.set(k, cv);
  return cv;
}

// 相邻格查询（4 向，d: 0上 1下 2左 3右）
function neighborTile(x, y, d) {
  return tileAt(x + (d === 2 ? -1 : d === 3 ? 1 : 0), y + (d === 0 ? -1 : d === 1 ? 1 : 0));
}

// 小人姿态分发（纯函数，全部读现有字段）：key=body 层姿态，legs=pants 层姿态，fishing=叠加钓竿
// a.sex 未定义（旧存档/测试）自动落男款
function agentPoseOf(a) {
  if (a.state === "sleep") return { key: "sleep", legs: null };
  if (a.state === "eat") return { key: Math.floor(a.phase * 2) % 2 ? "eat2" : "eat1", legs: "stand" };
  if (a.state === "drink") return { key: Math.floor(a.phase * 2) % 2 ? "drink2" : "drink1", legs: "stand" };
  if (a.state === "play") {
    // 游玩（v0.5.0 娱乐链）：举臂欢呼两帧（复用 drink 举杯帧，观感即「玩得开心」）
    return { key: Math.floor(a.phase * 2) % 2 ? "drink2" : "drink1", legs: "stand" };
  }
  if (a.state === "work") {
    const tt = a.task && a.task.type;
    if (tt === "FISH") {
      const f = Math.floor(a.phase * 1.5) % 2;
      return { key: f ? "fish2" : "fish1", legs: "fish", fishing: true };
    }
    if (tt === "BREW_BEER" || tt === "PRESS_JUICE" || tt === "BREW_COFFEE") {
      // 酿酒/榨汁/烘焙咖啡：搅棒两帧
      return { key: Math.floor(a.phase * 2) % 2 ? "brew2" : "brew1", legs: "stand" };
    }
    const f = Math.floor(a.phase * 3) % 2;
    let tool = "hammer";   // 兜底抡锤（BUILD/QUARRY/SANDPIT/GATHER/PASTURE/HUNT 站桩等）
    if (tt === "FARM") tool = "hoe";
    else if (tt === "DIG" && tileAt(a.task.x, a.task.y) === T.TREE) tool = "axe";
    else if (tt === "FILL" || tt === "BRIDGE" || tt === "EXCAV" || tt === "PLANT" || tt === "PLANT_BERRY") tool = "shovel";
    return { key: tool + (f ? "2" : "1"), legs: "stand" };
  }
  if (a.state === "walk") {
    const running = a.exploring || a.speed > 1.85 ||
      (a.task && (a.task.type === "HUNT" || a.task.type === "CAPTURE"));
    const n = Math.floor(a.phase * (running ? 4 : 3)) % 2 ? "2" : "1";
    const wk = (running ? "run" : "walk") + n;
    if ((a.drunkT || 0) > 0) {
      // 醉酒：绘制层水平 wobble（sin(world.time*7)*1.5px，影子/光环不随动），偶发踉跄帧
      return { key: Math.floor(a.phase) % 8 === 0 ? "stumble" : wk, legs: wk, wobble: Math.sin(world.time * 7) * 1.5 };
    }
    return running ? { key: "run" + n, legs: "run" + n } : { key: "walk" + n, legs: "walk" + n };
  }
  return { key: "stand", legs: "stand" };
}

// 复用夜间光源与灯塔光束收集列表（零每帧数组分配）
const _nightGlows = [];
const _lighthouseBeams = [];

function drawScene(ctx, cw, ch, selected, selectedCreature, visualTod, waveT) {
  // 宇宙深渊底幕（v0.11.0 群岛微缩星盘：深靛星空 + 双团柔和星云微光，已探索海陆随后自然覆盖其上）
  ctx.fillStyle = "#060913";
  ctx.fillRect(0, 0, cw, ch);

  const s = TILE_PX * camera.zoom;
  const ox = cw / 2 - camera.x * s;
  const oy = ch / 2 - camera.y * s;
  const x0 = Math.floor(-ox / s);
  const y0 = Math.floor(-oy / s);
  const x1 = Math.ceil((cw - ox) / s);
  const y1 = Math.ceil((ch - oy) / s);
  const t = world.time;
  const curSeason = typeof seasonOf === "function" ? seasonOf(t) : "spring";

  const tod = visualTod;
  let night = 0;
  if (tod < SIM.NIGHT_END) night = 1 - tod / SIM.NIGHT_END;
  else if (tod > SIM.NIGHT_START) night = (tod - SIM.NIGHT_START) / (1 - SIM.NIGHT_START);
  // 晨曦与暮色暖金余晖（扩大至 ±0.072，并区分东曦/西霞方向）
  let twilight = 0;
  const dDawn = Math.abs(tod - SIM.NIGHT_END), dDusk = Math.abs(tod - SIM.NIGHT_START);
  const isDawn = dDawn <= dDusk;
  if (dDawn < 0.072) twilight = 1 - dDawn / 0.072;
  else if (dDusk < 0.072) twilight = 1 - dDusk / 0.072;

  // 虚空星云晕染与视差星群（白昼隐约星芒、夜晚璀璨银河）
  {
    const nebK = 0.35 + 0.65 * night;
    const n1x = cw * 0.25 + Math.sin(waveT * 0.08) * 30, n1y = ch * 0.28;
    const ng1 = ctx.createRadialGradient && ctx.createRadialGradient(n1x, n1y, 10, n1x, n1y, Math.max(cw, ch) * 0.55);
    if (ng1) {
      ng1.addColorStop(0, `rgba(38,62,124,${(0.18 * nebK).toFixed(3)})`);
      ng1.addColorStop(1, "rgba(12,18,40,0)");
      ctx.fillStyle = ng1;
      ctx.fillRect(0, 0, cw, ch);
    }
    const n2x = cw * 0.78 - Math.cos(waveT * 0.07) * 28, n2y = ch * 0.72;
    const ng2 = ctx.createRadialGradient && ctx.createRadialGradient(n2x, n2y, 10, n2x, n2y, Math.max(cw, ch) * 0.48);
    if (ng2) {
      ng2.addColorStop(0, `rgba(74,48,118,${(0.15 * nebK).toFixed(3)})`);
      ng2.addColorStop(1, "rgba(18,12,38,0)");
      ctx.fillStyle = ng2;
      ctx.fillRect(0, 0, cw, ch);
    }

    const starK = 0.22 + 0.78 * Math.min(1, Math.max(0, night / 0.6));
    for (let i = 0; i < 60; i++) {
      const hX = hash2(i + 11, 811), hY = hash2(i + 11, 812), hP = hash2(i + 11, 813);
      const sx2 = ((hX * cw - camera.x * (0.9 + hP * 0.8)) % cw + cw) % cw;
      const sy2 = ((hY * ch - camera.y * (0.9 + hP * 0.8)) % ch + ch) % ch;
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(waveT * (1.1 + hP * 2.3) + hP * 12));
      const al = starK * tw * (0.26 + hP * 0.5);
      if (al < 0.04) continue;
      const sz = hP > 0.84 ? 2.1 : 1.2;
      ctx.fillStyle = i % 4 === 0 ? `rgba(255,236,192,${al.toFixed(3)})`
        : i % 5 === 0 ? `rgba(182,224,255,${al.toFixed(3)})`
        : `rgba(216,230,255,${al.toFixed(3)})`;
      ctx.fillRect(sx2, sy2, sz, sz);
    }
  }

  // ---- 天象叠加层（v0.6.14 流星 / v0.6.15 台风）：昼夜暗化之后绘制（夜空事件保持可见）----
  const drawSkyEvents = () => {
    const st = world.storm;
    if (st) {
      const sx = ox + (st.x || 0) * s, sy = oy + (st.y || 0) * s;
      const R = Math.max(s * 1.5, (st.r || 8) * s);
      if (sx + R >= 0 && sx - R <= cw && sy + R >= 0 && sy - R <= ch) {
        let m = 1;
        if (st.life > 0) {
          const kk = (t - (st.born || 0)) / st.life;
          if (kk >= 1) m = 0;
          else if (kk > 0.85) m = (1 - kk) / 0.15;
          else if (kk > 0 && kk < 0.12) m = kk / 0.12;
        }
        if (m > 0) {
          const wdx = st.dx || 0.55, wdy = st.dy || 0.85;
          const wn = Math.hypot(wdx, wdy) || 1, wux = wdx / wn, wuy = wdy / wn;
          const g = ctx.createRadialGradient(sx, sy, R * 0.2, sx, sy, R);
          g.addColorStop(0, `rgba(20,30,50,${(0.25 * m).toFixed(3)})`);
          g.addColorStop(1, "rgba(20,30,50,0)");
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(sx, sy, R, 0, 7); ctx.fill();
          for (let L = 0; L < 3; L++) {
            const rr = R * (0.22 + L * 0.16);
            const a0 = t * (0.55 + L * 0.14) * (L === 1 ? -1 : 1) + L * 2.1;
            ctx.strokeStyle = `rgba(226,233,244,${((0.30 - L * 0.06) * m).toFixed(3)})`;
            ctx.lineWidth = Math.max(3, R * 0.09);
            ctx.beginPath(); ctx.arc(sx, sy, rr, a0, a0 + 2.7); ctx.stroke();
          }
          ctx.lineWidth = 1;
          for (let i = 0; i < 26; i++) {
            const hA = hash2(i + 5, 941), hB = hash2(i + 5, 942), hC = hash2(i + 5, 943);
            const cyc = (t * (0.22 + hC * 0.3) + hC * 7.3) % 1;
            const al = 0.38 * m * Math.sin(cyc * Math.PI);
            if (al < 0.03) continue;
            const slide = (cyc - 0.5) * R * 1.6;
            const rad = Math.sqrt(hB) * R * 0.85;
            const rx = sx + Math.cos(hA * 6.2832) * rad + wux * slide;
            const ry = sy + Math.sin(hA * 6.2832) * rad * 0.85 + wuy * slide;
            const ddx = rx - sx, ddy = ry - sy;
            if (ddx * ddx + ddy * ddy > R * R * 0.92) continue;
            const ln = 5 + hA * 9;
            ctx.strokeStyle = `rgba(210,225,240,${al.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(rx - wux * ln / 2, ry - wuy * ln / 2);
            ctx.lineTo(rx + wux * ln / 2, ry + wuy * ln / 2);
            ctx.stroke();
          }
        }
      }
    }
    const me = world.meteor;
    if (me && night > 0.15) {
      const k = (t - (me.t0 || 0)) / (me.dur || 6);
      if (k > 0 && k < 1) {
        const hA = hash2(me.t0 || 0, 911), hB = hash2(me.t0 || 0, 912), hC = hash2(me.t0 || 0, 913);
        const dir = Math.PI * (0.18 + hA * 0.24);
        const dsign = hB < 0.5 ? -1 : 1;
        const dxm = Math.cos(dir) * dsign, dym = Math.sin(dir);
        const startX = dsign > 0 ? cw * (0.08 + hC * 0.3) : cw * (0.62 + hC * 0.3);
        const travel = Math.min(cw, ch) * (0.6 + hA * 0.3);
        const hx = startX + dxm * travel * k, hy = -20 + hC * 30 + dym * travel * k;
        const fade = k > 0.8 ? Math.max(0, (1 - k) / 0.2) : 1;
        for (let i = 0; i < 4; i++) {
          const a0 = (0.9 - i * 0.24) * fade;
          if (a0 <= 0.01) continue;
          ctx.strokeStyle = i === 0 ? `rgba(255,255,252,${a0.toFixed(3)})` : `rgba(255,238,196,${a0.toFixed(3)})`;
          ctx.lineWidth = 2.6 - i * 0.5;
          ctx.beginPath();
          ctx.moveTo(hx - dxm * 90 * (i / 4), hy - dym * 90 * (i / 4));
          ctx.lineTo(hx - dxm * 90 * ((i + 1) / 4), hy - dym * 90 * ((i + 1) / 4));
          ctx.stroke();
        }
        ctx.fillStyle = `rgba(255,255,255,${(0.95 * fade).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(hx, hy, 2.3, 0, 7); ctx.fill();
        ctx.fillStyle = `rgba(255,236,180,${(0.32 * fade).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(hx, hy, 5.6, 0, 7); ctx.fill();
      }
    }
    // 甘霖春雨（v0.10.0）：微润天幕薄雾 + 斜织雨丝 + 地面水纹涟漪圈（waveT 驱动零 rand）
    const rn = world.rain;
    if (rn) {
      const rk = rn.dur > 0 ? (t - (rn.t0 || 0)) / rn.dur : 0.5;
      const rFade = rk < 0.12 ? Math.max(0, rk / 0.12) : rk > 0.86 ? Math.max(0, (1 - rk) / 0.14) : 1;
      if (rFade > 0.02) {
        ctx.fillStyle = `rgba(116,154,196,${(0.065 * rFade).toFixed(3)})`;
        ctx.fillRect(0, 0, cw, ch);
        ctx.lineWidth = 1;
        for (let i = 0; i < 42; i++) {
          const hA = hash2(i + 301, 951), hB = hash2(i + 301, 952), hC = hash2(i + 301, 953);
          const speed = 210 + hB * 130;
          const rx2 = ((hA * (cw + 80) - waveT * speed * 0.24) % (cw + 80) + (cw + 80)) % (cw + 80) - 40;
          const ry2 = ((hC * (ch + 60) + waveT * speed) % (ch + 60)) - 30;
          const rLen = 9 + hB * 8;
          ctx.strokeStyle = `rgba(202,228,255,${((0.22 + hA * 0.22) * rFade).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(rx2, ry2);
          ctx.lineTo(rx2 - rLen * 0.24, ry2 + rLen);
          ctx.stroke();
        }
        if (s >= 6) {
          for (let i = 0; i < 16; i++) {
            const hA = hash2(i + 351, 961), hB = hash2(i + 351, 962), hC = hash2(i + 351, 963);
            const cyc = (waveT * (0.9 + hC * 0.7) + hA * 5) % 1;
            const rpx = hA * cw, rpy = hB * ch;
            const ripAl = (1 - cyc) * 0.34 * rFade;
            if (ripAl < 0.03) continue;
            ctx.strokeStyle = `rgba(218,238,255,${ripAl.toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(rpx, rpy, 2 + cyc * Math.min(10, s * 0.45), 1 + cyc * Math.min(5, s * 0.22), 0, 0, 7);
            ctx.stroke();
          }
        }
      }
    }
    // 雨后双彩虹（v0.14.0）：白昼雨霁横跨天穹的主虹与副霓，折线分段绘制零 ctx.arc
    const rb = world.rainbow;
    if (rb) {
      const rbk = rb.dur > 0 ? (t - (rb.t0 || 0)) / rb.dur : 0.5;
      const rbFade = rbk < 0.16 ? Math.max(0, rbk / 0.16) : rbk > 0.78 ? Math.max(0, (1 - rbk) / 0.22) : 1;
      if (rbFade > 0.02) {
        const rcx = cw * 0.5, rcy = ch * 0.76;
        const baseR = Math.max(cw * 0.44, ch * 0.58);
        const bw = Math.max(2.2, Math.min(5.5, cw * 0.0052));
        const bands = [
          [255, 112, 118], [255, 176, 96], [255, 232, 120],
          [124, 232, 162], [110, 202, 255], [182, 142, 255]
        ];
        const segs = 24, a0 = Math.PI * 1.13, aSpan = Math.PI * 0.74;
        for (let pass = 0; pass < 2; pass++) {
          const al = (pass === 0 ? 0.20 : 0.095) * rbFade;
          if (al < 0.01) continue;
          ctx.lineWidth = bw * (pass === 0 ? 1.28 : 1.1);
          for (let bi = 0; bi < bands.length; bi++) {
            const c = bands[pass === 0 ? bi : (bands.length - 1 - bi)];
            const rad = pass === 0 ? (baseR - bi * bw) : (baseR + bw * (6.5 + bi * 1.05));
            ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${al.toFixed(3)})`;
            ctx.beginPath();
            for (let si = 0; si <= segs; si++) {
              const ang = a0 + aSpan * (si / segs);
              const sx = rcx + Math.cos(ang) * rad;
              const sy = rcy + Math.sin(ang) * rad * 0.78;
              if (si === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            }
            ctx.stroke();
          }
        }
      }
    }
    // 冬夜极光天幕（v0.14.0）：翡翠/冰青/紫罗兰三层流光帷幕，纯 fillRect 零 ctx.arc 零径向渐变
    const au = world.aurora;
    if (au && night > 0.12) {
      const auk = au.dur > 0 ? (t - (au.t0 || 0)) / au.dur : 0.5;
      const auFade = (auk < 0.15 ? Math.max(0, auk / 0.15) : auk > 0.82 ? Math.max(0, (1 - auk) / 0.18) : 1) * Math.min(1, night * 1.35);
      if (auFade > 0.02) {
        ctx.fillStyle = `rgba(48,208,172,${(0.055 * auFade).toFixed(3)})`;
        ctx.fillRect(0, 0, cw, ch * 0.36);
        const cols = 34;
        const colW = cw / cols + 1.5;
        for (let ci = 0; ci < cols; ci++) {
          const phA = Math.sin(ci * 0.28 + waveT * 0.65) * 0.5 + Math.cos(ci * 0.47 - waveT * 0.42) * 0.5;
          const curtainAl = (0.065 + 0.085 * (0.5 + 0.5 * Math.sin(ci * 0.41 + waveT * 0.9))) * auFade;
          if (curtainAl < 0.012) continue;
          const ax0 = ci * (cw / cols);
          const ay0 = ch * (0.02 + 0.065 * (0.5 + 0.5 * phA));
          const ah = ch * (0.14 + 0.11 * (0.5 + 0.5 * Math.cos(ci * 0.33 - waveT * 0.55)));
          ctx.fillStyle = `rgba(172,122,248,${(curtainAl * 0.72).toFixed(3)})`;
          ctx.fillRect(ax0, ay0, colW, ah * 0.36);
          ctx.fillStyle = `rgba(74,238,184,${curtainAl.toFixed(3)})`;
          ctx.fillRect(ax0, ay0 + ah * 0.28, colW, ah * 0.48);
          ctx.fillStyle = `rgba(94,218,248,${(curtainAl * 0.78).toFixed(3)})`;
          ctx.fillRect(ax0, ay0 + ah * 0.68, colW, ah * 0.32);
        }
      }
    }
    // 海市蜃楼（v0.17.0）：白昼晴朗海天之际浮现蓬莱仙阙与倒影折光，纯 fillRect 零 ctx.arc
    const mg = world.mirage;
    if (mg && night < 0.35) {
      const mgk = mg.dur > 0 ? (t - (mg.t0 || 0)) / mg.dur : 0.5;
      const mgFade = (mgk < 0.15 ? Math.max(0, mgk / 0.15) : mgk > 0.80 ? Math.max(0, (1 - mgk) / 0.20) : 1) * Math.max(0, 1 - night * 2.5);
      if (mgFade > 0.02) {
        const hSeed = hash2(((mg.t0 || 1) * 7) | 0, 991);
        const mcx = cw * (0.46 + hSeed * 0.24);
        const mcy = ch * 0.185;
        const u = Math.max(2.4, Math.min(5.2, cw * 0.0036));
        for (let mi = -3; mi <= 3; mi++) {
          const mw = u * (76 - Math.abs(mi) * 9);
          const shf = Math.sin(waveT * 1.6 + mi * 0.9) * u * 1.4;
          ctx.fillStyle = mi <= 0
            ? `rgba(176,246,255,${(0.16 * mgFade).toFixed(3)})`
            : `rgba(255,236,182,${(0.13 * mgFade).toFixed(3)})`;
          ctx.fillRect(mcx - mw * 0.5 + shf, mcy + mi * u * 1.3, mw, u * 1.35);
        }
        const towers = [
          { dx: 0, w: 18, h: 12, roof: true },
          { dx: -20, w: 10, h: 9, roof: true },
          { dx: 21, w: 10, h: 8, roof: true },
          { dx: -10, w: 8, h: 4, roof: false },
          { dx: 11, w: 8, h: 4, roof: false }
        ];
        for (let ti = 0; ti < towers.length; ti++) {
          const tw = towers[ti];
          for (let ry = 0; ry < tw.h; ry++) {
            const refr = Math.sin(waveT * 2.3 + ry * 0.65 + ti) * u * 0.65;
            const isEave = tw.roof && (ry === tw.h - 1 || ry === Math.floor(tw.h * 0.55));
            const rw = (tw.w - Math.floor(ry * 0.55) + (isEave ? 4 : 0)) * u;
            const rx = mcx + tw.dx * u - rw * 0.5 + refr;
            const ryUp = mcy - (ry + 1) * u * 1.05;
            const al = (0.30 + (isEave ? 0.18 : 0.06)) * mgFade;
            ctx.fillStyle = isEave
              ? `rgba(255,228,152,${al.toFixed(3)})`
              : `rgba(132,226,242,${al.toFixed(3)})`;
            ctx.fillRect(rx, ryUp, rw, u * 1.02);
            if (ry < 7) {
              const ryDn = mcy + (ry + 1.5) * u * 0.85;
              ctx.fillStyle = `rgba(148,234,248,${(al * 0.48 * (1 - ry / 8)).toFixed(3)})`;
              ctx.fillRect(rx - refr * 1.4, ryDn, rw * 0.94, u * 0.72);
            }
          }
        }
      }
    }
    // 四时节俗盛景（v0.10.0 孔明灯 → v0.17.0 扩展春花朝/夏河灯流萤/秋庙会天灯/冬围炉暖焰）
    const fv = world.festival;
    if (fv) {
      const fk = fv.dur > 0 ? (t - (fv.t0 || 0)) / fv.dur : 0.5;
      const fFade = fk < 0.1 ? Math.max(0, fk / 0.1) : fk > 0.85 ? Math.max(0, (1 - fk) / 0.15) : 1;
      const fcx = ox + ((fv.x || 0) + 0.5) * s, fcy = oy + ((fv.y || 0) + 0.5) * s;
      const spanR = Math.max(48, s * 9);
      if (fFade > 0.02 && fcx + spanR * 1.6 >= 0 && fcx - spanR * 1.6 <= cw && fcy + spanR * 1.2 >= 0 && fcy - spanR * 2.2 <= ch) {
        if (fv.kind === "spring" || fv.kind === "autumn") {
          for (let i = 0; i < 14; i++) {
            const hA = hash2(i + 401, 971), hB = hash2(i + 401, 972), hC = hash2(i + 401, 973);
            const cyc = (waveT * (0.14 + hB * 0.1) + hC) % 1;
            const lx2 = fcx + (hA - 0.5) * spanR * 1.5 + Math.sin(waveT * 1.1 + i * 1.7) * Math.max(4, s * 0.35);
            const ly2 = fcy + (hB - 0.35) * spanR * 0.6 - cyc * spanR * 1.45;
            const lAl = Math.sin(cyc * Math.PI) * fFade;
            if (lAl < 0.05) continue;
            const lw = Math.max(3.2, Math.min(8.5, s * 0.32)), lh = lw * 1.25;
            ctx.fillStyle = `rgba(255,198,92,${(0.24 * lAl).toFixed(3)})`;
            ctx.fillRect(lx2 - lw * 0.9, ly2 - lh * 0.85, lw * 1.8, lh * 1.7);
            ctx.fillStyle = fv.kind === "spring" ? `rgba(236,96,118,${(0.92 * lAl).toFixed(3)})` : `rgba(242,158,56,${(0.92 * lAl).toFixed(3)})`;
            ctx.fillRect(lx2 - lw * 0.5, ly2 - lh * 0.5, lw, lh);
            ctx.fillStyle = `rgba(255,244,186,${(0.96 * lAl).toFixed(3)})`;
            ctx.fillRect(lx2 - lw * 0.24, ly2 - lh * 0.1, lw * 0.48, lh * 0.46);
          }
          if (fv.kind === "spring") {
            for (let pi = 0; pi < 18; pi++) {
              const hA = hash2(pi + 431, 974), hB = hash2(pi + 431, 975);
              const cyc = (waveT * (0.22 + hB * 0.15) + hA) % 1;
              const px2 = fcx + (hA - 0.5) * spanR * 1.8 + Math.sin(waveT * 2.1 + pi) * s * 0.5;
              const py2 = fcy - spanR * 0.7 + cyc * spanR * 1.5;
              const pAl = Math.sin(cyc * Math.PI) * 0.78 * fFade;
              if (pAl < 0.05) continue;
              const psz = Math.max(2, Math.min(4.2, s * 0.16));
              ctx.fillStyle = pi % 2 === 0 ? `rgba(255,168,198,${pAl.toFixed(3)})` : `rgba(255,226,236,${pAl.toFixed(3)})`;
              ctx.fillRect(px2, py2, psz, psz * 0.8);
            }
          }
        } else if (fv.kind === "winter") {
          for (let i = 0; i < 18; i++) {
            const hA = hash2(i + 461, 976), hB = hash2(i + 461, 977), hC = hash2(i + 461, 978);
            const cyc = (waveT * (0.28 + hB * 0.16) + hC) % 1;
            const ex = fcx + (hA - 0.5) * spanR * 1.35 + Math.sin(waveT * 2.4 + i * 1.3) * Math.max(3, s * 0.22);
            const ey = fcy + (hB - 0.3) * spanR * 0.8 - cyc * spanR * 0.95;
            const eAl = Math.sin(cyc * Math.PI) * 0.88 * fFade;
            if (eAl < 0.05) continue;
            const esz = Math.max(2.0, Math.min(4.8, s * 0.18));
            ctx.fillStyle = i % 3 === 0 ? `rgba(255,238,164,${eAl.toFixed(3)})` : `rgba(255,156,68,${eAl.toFixed(3)})`;
            ctx.fillRect(ex, ey, esz, esz);
          }
        }
      }
    }
  };

  // ---- 远景路径（zoom<0.4）：chunk 缩略图（1 格 = 1 像素，关平滑 = 硬边像素风）----
  if (camera.zoom < 0.4) {
    ctx.imageSmoothingEnabled = false;
    _thumbBudget = 6;
    const R = 40;
    ensureChunksFor(Math.floor(camera.x - R), Math.floor(camera.y - R), Math.ceil(camera.x + R), Math.ceil(camera.y + R));
    const cs = CHUNK * s;
    const cx0 = Math.floor(-ox / cs), cy0 = Math.floor(-oy / cs);
    const cx1 = Math.ceil((cw - ox) / cs), cy1 = Math.ceil((ch - oy) / cs);
    const fastChunk = typeof chunkAtFast === "function";
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const c = fastChunk ? chunkAtFast(cx, cy) : world.chunks.get(chunkKey(cx, cy));
        if (!c || !c.gen) continue;
        ctx.drawImage(chunkThumb(cx, cy, c), ox + cx * cs, oy + cy * cs, cs + 0.5, cs + 0.5);
      }
    }
    if (twilight > 0) {
      ctx.fillStyle = `rgba(235,140,72,${(twilight * 0.08).toFixed(3)})`;
      ctx.fillRect(0, 0, cw, ch);
    }
    if (night > 0) {
      ctx.fillStyle = `rgba(12,18,48,${(night * 0.45).toFixed(3)})`;
      ctx.fillRect(0, 0, cw, ch);
    }
    drawSkyEvents();
    return;
  }

  // 中近景：放大锐利（方块感）、缩小平滑（防闪烁）
  ctx.imageSmoothingEnabled = camera.zoom < 1;

  // 视口内 chunk 懒生成（外扩 8 格，拖拽时边缘更稳），未生成 = 虚空
  ensureChunksFor(x0 - 8, y0 - 8, x1 + 8, y1 + 8);

  const wFrameBase = waveT * 3;
  const collectGlow = night > 0.25 && s >= 8;
  _nightGlows.length = 0;
  _lighthouseBeams.length = 0;
  const hasPonds = world.ponds && world.ponds.size > 0;
  const hasRivers = !!(world.rivers && world.rivers.size > 0 && typeof riverSprite === "function");
  const parks = world.parks;
  const hasWaterPark = !!(parks && parks.length && parks.some(p => p.water));
  const fastChunk = typeof chunkAtFast === "function";

  // 昼间太阳方位斜影参数（v0.9.0）：晨曦影朝西、正午影短居中、暮色影朝东，赋予群岛立体浮雕层次
  const castSunShadow = night < 0.72 && s >= 8;
  const sunShiftX = castSunShadow ? (tod - 0.5) * 0.42 * s : 0;
  const sunShadowCol = castSunShadow ? `rgba(12,18,28,${((0.72 - night) * 0.24).toFixed(3)})` : "";

  for (let y = y0; y <= y1; y++) {
    const cy = y >> 5, yLocal = (y & 31) * 32;
    let curCx = 1e9, cHere = null;
    for (let x = x0; x <= x1; x++) {
      const cx = x >> 5;
      if (cx !== curCx) {
        curCx = cx;
        cHere = fastChunk ? chunkAtFast(cx, cy) : world.chunks.get(chunkKey(cx, cy));
      }
      if (!cHere || !cHere.gen) continue;
      const cellIdx = yLocal + (x & 31);
      const tile = cHere.tiles[cellIdx];
      if (tile === T.VOID) continue;
      const h = hash2(x, y);
      const eTier = cHere.elev ? elevTierOf(cHere.elev[cellIdx]) : 2;
      const v = (h * 4) | 0;
      const px = ox + x * s, py = oy + y * s;

      if (tile === T.HOUSE) {
        const hInfo = houseInfo(x, y);
        const granary = !!(hInfo && hInfo.granary);
        const floors = hInfo ? (hInfo.floors || 1) : 1;
        let stone = false;
        if (!granary) {
          const stList = world.settlements;
          for (let si = 0; si < stList.length; si++) {
            const st = stList[si];
            if (st.level >= 2 && Math.abs(st.x - x) + Math.abs(st.y - y) <= SIM.SETTLEMENT_RADIUS) { stone = true; break; }
          }
        }
        // 房屋底层草坪打底 + 太阳斜影（防透明檐角透黑并增加立体落影）
        ctx.drawImage(tileSprite(T.GRASS, eTier, v), px, py, s + 0.5, s + 0.5);
        if (castSunShadow) {
          ctx.fillStyle = sunShadowCol;
          ctx.fillRect(px + s * 0.14 + sunShiftX, py + s * 0.68, s * 0.74, s * 0.28);
        }
        const litWin = night > 0.3;
        const hspr = houseSprite(floors, stone, granary, litWin);
        const scale = s / SPR;
        ctx.drawImage(hspr, px, py + s - hspr.height * scale, s + 0.5, hspr.height * scale);
        if (collectGlow && litWin && _nightGlows.length < 220) {
          _nightGlows.push(px + s * 0.5, py + s * 0.42, s * (granary ? 1.45 : 1.15), 0);
        }
        const hCit = climateItOf(x, y);
        const hCl = typeof climateAt === "function" ? climateAt(x, y) : null;
        if (hCit > 0 && hCl === "snow" && hash2(x * 73 + 53, y * 151) < hCit * (SIM.CLIMATE.SNOW_P || 0.28)) {
          const roofTop = floors >= 3 ? 0 : floors >= 2 ? 4 : 8;
          ctx.drawImage(roofSnowSprite((hash2(x * 73 + 59, y * 151) * 2) | 0),
                        px + s * 0.05, py + s - 28 * scale + (roofTop - 1) * scale,
                        s * 0.9, s * 0.25);
        }
        const sett = granary ? settlementAt(x, y) : null;
        if (sett && sett.level >= 2) {
          ctx.fillStyle = "#3a2a18";
          ctx.fillRect(px + s * 0.5 - s * 0.03, py - s * 0.55, s * 0.06, s * 0.62);
          ctx.fillStyle = sett.level >= 3 ? "#c23b3b" : "#3b6ac2";
          ctx.beginPath();
          ctx.moveTo(px + s * 0.53, py - s * 0.55);
          ctx.lineTo(px + s * 0.95, py - s * 0.42);
          ctx.lineTo(px + s * 0.53, py - s * 0.28);
          ctx.closePath(); ctx.fill();
        }
      } else if (tile === T.WELL || tile === T.BREWERY || tile === T.PRESS || tile === T.ROASTERY ||
                 tile === T.PAVILION || tile === T.THEATER || tile === T.ARENA ||
                 tile === T.PARK_GATE || tile === T.FERRIS || tile === T.CAROUSEL || tile === T.COASTER ||
                 tile === T.BONFIRE || tile === T.LIGHTHOUSE || tile === T.WINDMILL || tile === T.OBSERVATORY ||
                 tile === T.ACADEMY || tile === T.MONUMENT || tile === T.HOTSPRING || tile === T.RUIN || tile === T.MUSEUM || tile === T.MARKET) {
        let onWater = false;
        if (hasWaterPark) {
          for (let pi = 0; pi < parks.length; pi++) {
            const p = parks[pi];
            if (p.water && x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1) { onWater = true; break; }
          }
        }
        const groundSpr = onWater
          ? waterSprite(tile, eTier, v, ((wFrameBase + h * 4) | 0) % 4)
          : tileSprite(tile, eTier, v);
        ctx.drawImage(groundSpr, px, py, s + 0.5, s + 0.5);
        if (castSunShadow && !onWater && tile !== T.BONFIRE) {
          ctx.fillStyle = sunShadowCol;
          ctx.fillRect(px + s * 0.16 + sunShiftX, py + s * 0.66, s * 0.68, s * 0.26);
        }
        if (typeof buildingSprite === "function") {
          const bspr = buildingSprite(tile, v);
          const scale = s / SPR;
          ctx.drawImage(bspr, px, py + s - bspr.height * scale, s + 0.5, bspr.height * scale);
        }
        // 风车磨坊动态四翼木帆旋转（v0.9.0：精确锚定中心轴毂 px+0.5s, py）
        if (tile === T.WINDMILL && s >= 7) {
          const hubX = px + s * 0.5, hubY = py;
          const bladeL = s * 0.62, bladeW = Math.max(1.4, s * 0.13);
          const wAng = waveT * 1.15 + h * 6.2832;
          ctx.save();
          ctx.translate(hubX, hubY);
          ctx.rotate(wAng);
          for (let bi = 0; bi < 4; bi++) {
            ctx.fillStyle = "#5c3e20";
            ctx.fillRect(-bladeW * 0.2, 0, Math.max(1, bladeW * 0.4), bladeL);
            ctx.fillStyle = bi % 2 === 0 ? "#efe4ca" : "#e2d4b4";
            ctx.fillRect(bladeW * 0.18, bladeL * 0.18, bladeW, bladeL * 0.78);
            ctx.rotate(Math.PI * 0.5);
          }
          ctx.fillStyle = "#d9a84e";
          ctx.fillRect(-bladeW * 0.35, -bladeW * 0.35, bladeW * 0.7, bladeW * 0.7);
          ctx.restore();
        }
        // 篝火广场跃动火焰与上升火星（v0.9.0）
        if (tile === T.BONFIRE && s >= 7) {
          const flk = 0.8 + 0.28 * Math.sin(waveT * 8.5 + h * 15);
          const fw = Math.max(2, s * 0.24), fh = Math.max(2.5, s * 0.34 * flk);
          ctx.fillStyle = "#e24e1b";
          ctx.fillRect(px + s * 0.5 - fw * 0.55, py + s * 0.54 - fh, fw * 1.1, fh);
          ctx.fillStyle = "#ff9f38";
          ctx.fillRect(px + s * 0.5 - fw * 0.36, py + s * 0.54 - fh * 0.78, fw * 0.72, fh * 0.75);
          ctx.fillStyle = "#fff2a6";
          ctx.fillRect(px + s * 0.5 - fw * 0.18, py + s * 0.52 - fh * 0.45, fw * 0.36, fh * 0.42);
          if (s >= 10) {
            for (let sp = 0; sp < 2; sp++) {
              const cyc = (waveT * 1.35 + h * 4 + sp * 0.5) % 1;
              const spAl = (1 - cyc) * 0.85;
              ctx.fillStyle = `rgba(255,204,96,${spAl.toFixed(2)})`;
              const spSz = Math.max(1.2, s * 0.08);
              ctx.fillRect(px + s * 0.48 + Math.sin(waveT * 4 + sp * 2 + h * 9) * s * 0.14,
                           py + s * 0.32 - cyc * s * 0.65, spSz, spSz);
            }
          }
        }
        // 海岸灯塔灯芯辉芒与夜间 360° 探照灯登记（v0.9.0）
        if (tile === T.LIGHTHOUSE) {
          const lx = px + s * 0.5, ly = py - s * 0.47;
          const pulse = 0.75 + 0.25 * Math.sin(waveT * 3.2 + h * 8);
          if (s >= 7) {
            const bSz = Math.max(2, s * 0.18 * pulse);
            ctx.fillStyle = "rgba(255,246,180,0.92)";
            ctx.fillRect(lx - bSz * 0.5, ly - bSz * 0.5, bSz, bSz);
          }
          if (night > 0.18 && _lighthouseBeams.length < 48) {
            _lighthouseBeams.push(lx, ly, s, h);
          }
        }
        // 星象台环绕星轨微粒（v0.9.0）
        if (tile === T.OBSERVATORY && s >= 10) {
          const ocx = px + s * 0.5, ocy = py - s * 0.1;
          for (let oi = 0; oi < 3; oi++) {
            const oa = waveT * 1.3 + oi * 2.094 + h * 6;
            const ox2 = ocx + Math.cos(oa) * s * 0.44;
            const oy2 = ocy + Math.sin(oa) * s * 0.17;
            const oSz = Math.max(1.3, s * 0.08);
            ctx.fillStyle = oi === 0 ? "rgba(255,232,148,0.85)" : "rgba(170,214,255,0.78)";
            ctx.fillRect(ox2 - oSz * 0.5, oy2 - oSz * 0.5, oSz, oSz);
          }
        }
        // 学堂书香灯火微芒与纪功碑宝顶金辉（v0.10.0）
        if (tile === T.ACADEMY && s >= 10) {
          const cyc = (waveT * 0.65 + h * 3) % 1;
          const aAl = 0.55 * Math.sin(cyc * Math.PI);
          if (aAl > 0.05) {
            const aSz = Math.max(1.3, s * 0.08);
            ctx.fillStyle = `rgba(255,226,142,${aAl.toFixed(2)})`;
            ctx.fillRect(px + s * 0.34 + Math.sin(waveT * 1.8 + h * 5) * s * 0.12, py + s * 0.25 - cyc * s * 0.42, aSz, aSz);
          }
        } else if (tile === T.MONUMENT && s >= 8) {
          const gl = 0.5 + 0.5 * Math.sin(waveT * 2.4 + h * 9);
          if (gl > 0.45) {
            const mSz = Math.max(1.4, s * 0.09);
            ctx.fillStyle = `rgba(255,244,176,${(gl * 0.85).toFixed(2)})`;
            ctx.fillRect(px + s * 0.5 - mSz * 0.5, py - s * 0.38 - mSz * 0.5, mSz, mSz);
          }
        } else if (tile === T.RUIN && s >= 8) {
          // 上古遗迹秘境悬浮符文灵光（v0.16.0：未发掘时青金灵韵更盛，仅用 fillRect 保光栅测试契约）
          for (let rp = 0; rp < 3; rp++) {
            const cyc = (waveT * 0.65 + h * 5 + rp * 0.33) % 1;
            const al = 0.25 + 0.45 * Math.sin(cyc * Math.PI);
            const rSz = Math.max(1.4, s * 0.09);
            ctx.fillStyle = rp === 2 ? `rgba(255,232,142,${al.toFixed(2)})` : `rgba(116,245,232,${al.toFixed(2)})`;
            ctx.fillRect(
              px + s * (0.28 + rp * 0.22) + Math.sin(waveT * 1.9 + rp * 2.1 + h * 9) * s * 0.08,
              py + s * 0.22 - cyc * s * 0.56, rSz, rSz
            );
          }
        } else if (tile === T.MUSEUM && s >= 9) {
          // 文明藏品阁鎏金宝顶瑞光与檐下宫灯暖辉（v0.16.0）
          const gl = 0.38 + 0.34 * Math.sin(waveT * 2.1 + h * 11);
          const mSz = Math.max(1.5, s * 0.10);
          ctx.fillStyle = `rgba(255,242,168,${gl.toFixed(2)})`;
          ctx.fillRect(px + s * 0.5 - mSz * 0.5, py - s * 0.62 - mSz * 0.5, mSz, mSz);
        } else if (tile === T.MARKET && s >= 8) {
          // 四海奇珍市集檐角双宫灯暖辉与金幌流光（v0.17.0：纯 fillRect 零 arc）
          const gl = 0.44 + 0.36 * Math.sin(waveT * 2.6 + h * 13);
          const mSz = Math.max(1.4, s * 0.095);
          ctx.fillStyle = `rgba(255,224,132,${gl.toFixed(2)})`;
          ctx.fillRect(px + s * 0.10, py - s * 0.22, mSz, mSz);
          ctx.fillRect(px + s * 0.84, py - s * 0.22, mSz, mSz);
        } else if (tile === T.HOTSPRING && s >= 8) {
          // 山麓温泉氤氲水汽与碧波微光（v0.14.0：冬季蒸汽更浓）
          const steamMul = curSeason === "winter" ? 1.45 : 1;
          for (let sp = 0; sp < 3; sp++) {
            const cyc = (waveT * 0.72 + h * 3 + sp * 0.33) % 1;
            const al = Math.min(0.58, 0.30 * steamMul * Math.sin(cyc * Math.PI));
            if (al > 0.025) {
              const sz = Math.max(1.5, s * (0.10 + cyc * 0.11));
              ctx.fillStyle = `rgba(236,252,252,${al.toFixed(2)})`;
              ctx.fillRect(
                px + s * (0.34 + sp * 0.14) + Math.sin(waveT * 1.7 + sp * 2 + h * 7) * s * 0.08,
                py + s * 0.36 - cyc * s * 0.62, sz, sz * 0.85
              );
            }
          }
        } else if (tile === T.FERRIS && s >= 8) {
          // 摩天轮动态旋转彩灯吊舱与轮毂星芒（v0.18.0：纯 fillRect 零 arc）
          const fcx = px + s * 0.5, fcy = py;
          const fr = s * 0.375;
          const lSz = Math.max(1.4, s * 0.095);
          const fCols = ["#ff6b6b", "#ffd966", "#6bcbff", "#8ce99a"];
          for (let gi = 0; gi < 8; gi++) {
            const ga = waveT * 0.62 + gi * 0.7854 + h * 6.28;
            const gx2 = fcx + Math.cos(ga) * fr;
            const gy2 = fcy + Math.sin(ga) * fr;
            ctx.fillStyle = fCols[gi & 3];
            ctx.fillRect(gx2 - lSz * 0.5, gy2 - lSz * 0.5, lSz, lSz);
          }
          const hubPulse = 0.65 + 0.35 * Math.sin(waveT * 3.4 + h * 9);
          ctx.fillStyle = `rgba(255,244,178,${hubPulse.toFixed(2)})`;
          ctx.fillRect(fcx - lSz * 0.55, fcy - lSz * 0.55, lSz * 1.1, lSz * 1.1);
        } else if (tile === T.CAROUSEL && s >= 8) {
          // 旋转木马华盖跑马彩灯串与宝顶微光（v0.18.0：纯 fillRect 零 arc）
          const lSz = Math.max(1.3, s * 0.085);
          const eaveY = py + s * 0.06;
          const stepPhase = Math.floor(waveT * 4.2 + h * 8);
          for (let li = 0; li < 5; li++) {
            const on = ((li + stepPhase) & 1) === 0;
            ctx.fillStyle = on ? "#fff0a6" : "#ff7a8a";
            ctx.fillRect(px + s * (0.16 + li * 0.17) - lSz * 0.5, eaveY, lSz, lSz);
          }
          const finGl = 0.55 + 0.40 * Math.sin(waveT * 2.8 + h * 11);
          ctx.fillStyle = `rgba(255,242,168,${finGl.toFixed(2)})`;
          ctx.fillRect(px + s * 0.5 - lSz * 0.5, py - s * 0.56 - lSz * 0.5, lSz, lSz);
        }
        // 酒坊/烘焙坊炊烟微粒（随 waveT 轻飘上浮，暂停冻结，零 rand；冬季烟雾更浓）
        if ((tile === T.ROASTERY || tile === T.BREWERY) && s >= 12) {
          const smokeMul = curSeason === "winter" ? 1.35 : 1;
          const smokeX = tile === T.ROASTERY ? 0.78 : 0.62;
          const smokeY = tile === T.ROASTERY ? 0.42 : 0.18;
          for (let sp = 0; sp < 2; sp++) {
            const cyc = (waveT * 0.9 + h * 3 + sp * 0.5) % 1;
            const al = Math.min(0.5, 0.28 * smokeMul * Math.sin(cyc * Math.PI));
            if (al > 0.02) {
              const sz = Math.max(1.5, s * (0.09 + cyc * 0.08));
              ctx.fillStyle = tile === T.ROASTERY ? `rgba(225,212,196,${al.toFixed(2)})` : `rgba(235,232,226,${al.toFixed(2)})`;
              ctx.fillRect(px + s * smokeX + Math.sin(waveT * 2 + sp + h * 6) * s * 0.08, py - s * (smokeY + cyc * 0.48), sz, sz);
            }
          }
        }
        if (collectGlow && tile !== T.WELL && _nightGlows.length < 220) {
          if (tile === T.BONFIRE) _nightGlows.push(px + s * 0.5, py + s * 0.48, s * 2.45, 2);
          else if (tile === T.OBSERVATORY) _nightGlows.push(px + s * 0.5, py - s * 0.05, s * 1.95, 1);
          else if (tile === T.LIGHTHOUSE) _nightGlows.push(px + s * 0.5, py - s * 0.45, s * 2.1, 0);
          else if (tile === T.ACADEMY) _nightGlows.push(px + s * 0.5, py + s * 0.38, s * 1.65, 0);
          else if (tile === T.MONUMENT) _nightGlows.push(px + s * 0.5, py + s * 0.24, s * 1.45, 0);
          else if (tile === T.HOTSPRING) _nightGlows.push(px + s * 0.5, py + s * 0.42, s * 1.6, 0);
          else if (tile === T.RUIN) _nightGlows.push(px + s * 0.5, py + s * 0.25, s * 1.75, 1);
          else if (tile === T.MUSEUM) _nightGlows.push(px + s * 0.5, py + s * 0.22, s * 2.05, 0);
          else if (tile === T.MARKET) _nightGlows.push(px + s * 0.5, py + s * 0.28, s * 1.95, 0);
          else if (tile === T.FERRIS) _nightGlows.push(px + s * 0.5, py, s * 1.95, 0);
          else if (tile === T.CAROUSEL || tile === T.PARK_GATE) _nightGlows.push(px + s * 0.5, py + s * 0.22, s * 1.65, 0);
          else _nightGlows.push(px + s * 0.5, py + s * 0.4, s * 1.3, 0);
        }
      } else {
        let spr = null;
        let fi = null;
        let isPlainSea = false;
        let inPond = false, inRiver = false;
        const wFrame = ((wFrameBase + h * 4) | 0) % 4;
        const isFlora = (tile === T.TREE || tile === T.FRUIT || tile === T.BAMBOO ||
                         tile === T.BERRY || tile === T.MUSHROOM || tile === T.MOONBLOOM) &&
                        typeof floraPropSprite === "function";
        let floraJx = 0, floraJy = 0, floraSc = 1;
        const tN = tileAt(x, y - 1), tS = tileAt(x, y + 1), tW = tileAt(x - 1, y), tE = tileAt(x + 1, y);

        if (tile === T.WATER || tile === T.DEEP) {
          const wk = (hasPonds || hasRivers) && tile === T.WATER ? (x + "," + y) : null;
          inPond = !!(wk && hasPonds && world.ponds.has(wk));
          inRiver = !!(wk && !inPond && hasRivers && world.rivers.has(wk));
          isPlainSea = tile === T.WATER && !inPond && !inRiver;
          spr = inPond ? pondSprite(v, wFrame)
            : inRiver ? riverSprite(v, wFrame)
            : waterSprite(tile, eTier, v, wFrame);
        } else if (tile === T.BRIDGE && typeof bridgeSprite === "function") {
          const deepSea = eTier <= 1;
          ctx.drawImage(waterSprite(deepSea ? T.DEEP : T.WATER, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
          const bc = nt => nt !== T.VOID && nt !== T.WATER && nt !== T.DEEP && nt !== T.CLIFF;
          const bm = (bc(tN) ? 1 : 0) | (bc(tS) ? 2 : 0) | (bc(tW) ? 4 : 0) | (bc(tE) ? 8 : 0);
          const hasLamp = ((x + y) & 3) === 0 && bm > 0;
          spr = bridgeSprite(bm, deepSea, hasLamp, night > 0.25);
          if (collectGlow && hasLamp && _nightGlows.length < 220) {
            _nightGlows.push(px + s * 0.5, py + s * 0.35, s * 1.15, 0);
          }
        } else if (tile === T.PATH) {
          // v0.19.1 经典像素补丁：小块地形（石板路/农田/河流/池塘）保留干净利落的方块像素样式
          spr = tileSprite(T.PATH, eTier, v);
        } else if (isFlora) {
          spr = tileSprite(T.GRASS, eTier, v);
          const nearCrispTile = (nt, wx2, wy2) => {
            if (nt === T.FARM || nt === T.PATH || nt === T.HOUSE || nt === T.FENCE || nt === T.PASTURE) return true;
            if (nt === T.WATER && (hasPonds || hasRivers)) {
              const k2 = wx2 + "," + wy2;
              return (hasPonds && world.ponds.has(k2)) || (hasRivers && world.rivers.has(k2));
            }
            return false;
          };
          if (!nearCrispTile(tN, x, y - 1) && !nearCrispTile(tS, x, y + 1) &&
              !nearCrispTile(tW, x - 1, y) && !nearCrispTile(tE, x + 1, y)) {
            floraJx = (hash2(x * 31 + 7, y * 17 + 3) - 0.5) * 0.14 * s;
            floraJy = (hash2(x * 19 + 11, y * 41 + 5) - 0.5) * 0.12 * s;
            floraSc = 0.96 + hash2(x * 23 + 13, y * 29 + 9) * 0.08;
          }
        } else if (tile === T.BERRY || tile === T.FRUIT) {
          spr = propSprite(tile === T.BERRY ? "berry" : "fruit", eTier, v, world.berryStock.get(x + "," + y) || 0);
        } else if (tile === T.FARM) {
          fi = farmInfo(x, y);
          spr = (fi && fi.crop === "coffee" && typeof coffeeFarmSprite === "function")
            ? coffeeFarmSprite(eTier, v) : tileSprite(tile, eTier, v);
        } else {
          spr = tileSprite(tile, eTier, v);
        }
        ctx.drawImage(spr, px, py, s + 0.5, s + 0.5);

        // v0.19.1 仅对 >=2×2 大块陆地面向外海的宏观海岸岬角做圆弧过渡；河流、池塘、农田、沙草小块与 1 格小礁石全部保留经典方块像素棱角
        if (s >= 7 && typeof organicCornerSprite === "function" &&
            (tile === T.SAND || tile === T.GRASS || isFlora)) {
          const isOpenSeaAt = (wx2, wy2) => {
            const nt = tileAt(wx2, wy2);
            if (nt === T.DEEP) return true;
            if (nt !== T.WATER) return false;
            const k2 = wx2 + "," + wy2;
            return !((hasPonds && world.ponds.has(k2)) || (hasRivers && world.rivers.has(k2)));
          };
          const isSolidLandAt = (wx2, wy2) => {
            const nt = tileAt(wx2, wy2);
            return nt !== T.VOID && nt !== T.WATER && nt !== T.DEEP && nt !== T.BRIDGE;
          };
          const sN = isOpenSeaAt(x, y - 1), sS = isOpenSeaAt(x, y + 1);
          const sW = isOpenSeaAt(x - 1, y), sE = isOpenSeaAt(x + 1, y);
          if ((sN || sS) && (sW || sE)) {
            if (sN && sW && isSolidLandAt(x + 1, y) && isSolidLandAt(x, y + 1) && isSolidLandAt(x + 1, y + 1)) {
              ctx.drawImage(organicCornerSprite("head_water", 0, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
            }
            if (sN && sE && isSolidLandAt(x - 1, y) && isSolidLandAt(x, y + 1) && isSolidLandAt(x - 1, y + 1)) {
              ctx.drawImage(organicCornerSprite("head_water", 1, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
            }
            if (sS && sW && isSolidLandAt(x + 1, y) && isSolidLandAt(x, y - 1) && isSolidLandAt(x + 1, y - 1)) {
              ctx.drawImage(organicCornerSprite("head_water", 2, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
            }
            if (sS && sE && isSolidLandAt(x - 1, y) && isSolidLandAt(x, y - 1) && isSolidLandAt(x - 1, y - 1)) {
              ctx.drawImage(organicCornerSprite("head_water", 3, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
            }
          }
        }

        // 树木与山峰昼间斜影（v0.9.0；v0.19.0 随林木亚格偏移同步移动）
        if (castSunShadow && (tile === T.TREE || tile === T.FRUIT || tile === T.MOUNTAIN)) {
          ctx.fillStyle = sunShadowCol;
          const syOff = tile === T.MOUNTAIN ? 0.76 : 0.72;
          ctx.fillRect(px + floraJx + s * 0.2 + sunShiftX, py + floraJy + s * syOff, s * 0.62, s * 0.2);
        }
        // v0.19.0 叠加透明底错落植被精灵（16×18 树冠/果树/竹林/浆果/双菌/月光莲）
        if (isFlora) {
          const st = (tile === T.BERRY || tile === T.FRUIT) ? (world.berryStock.get(x + "," + y) || 0) : 0;
          const fspr = floraPropSprite(tile, v, st);
          const fw = (s + 0.5) * floraSc;
          const fh = fw * (18 / 16);
          ctx.drawImage(fspr, px + (s - fw) * 0.5 + floraJx, py + s - fh + floraJy, fw, fh);
        }

        // 跨海木桥水下桥影与倒影（v0.9.0）
        if (tile === T.BRIDGE && s >= 8) {
          ctx.fillStyle = "rgba(10,26,46,0.28)";
          ctx.fillRect(px, py + s * 0.44, s + 0.5, s * 0.14);
          ctx.fillRect(px, py + s * 0.82, s + 0.5, s * 0.14);
        }
        // 浅海珊瑚礁与昼夜海面碎金/银月波光（v0.9.0）
        if (isPlainSea && s >= 10 && typeof reefSprite === "function" && hash2(x * 37 + 11, y * 59 + 7) < 0.045) {
          ctx.drawImage(reefSprite(v), px, py, s + 0.5, s + 0.5);
        }
        if ((tile === T.WATER || tile === T.DEEP) && s >= 8 && hash2(x * 19 + 5, y * 43 + 9) < 0.072) {
          const gl = 0.5 + 0.5 * Math.sin(waveT * 2.8 + h * 18);
          if (gl > 0.52) {
            const gAl = (gl - 0.52) * (night > 0.35 ? 0.95 : 1.15);
            const gSz = Math.max(1.3, s * 0.1);
            ctx.fillStyle = night > 0.35
              ? `rgba(206,228,255,${Math.min(0.65, gAl).toFixed(2)})`
              : `rgba(255,244,192,${Math.min(0.7, gAl).toFixed(2)})`;
            ctx.fillRect(px + s * (0.22 + (h * 5 % 0.55)), py + s * (0.25 + ((h * 11) % 0.5)), gSz, gSz * 0.75);
          }
        }
        // 夏至流光莲花河灯（v0.17.0）：河灯节期间在聚落周畔河湾、池塘与浅海港湾顺流漂浮，纯 fillRect 零 arc
        if (tile === T.WATER && s >= 7 && world.festival && world.festival.kind === "summer") {
          const fvx = world.festival.x || 0, fvy = world.festival.y || 0;
          if (Math.abs(x - fvx) <= 24 && Math.abs(y - fvy) <= 20 && hash2(x * 31 + 9, y * 53 + 17) < 0.34) {
            const fk2 = world.festival.dur > 0 ? (t - (world.festival.t0 || 0)) / world.festival.dur : 0.5;
            const lFade = fk2 < 0.1 ? Math.max(0, fk2 / 0.1) : fk2 > 0.86 ? Math.max(0, (1 - fk2) / 0.14) : 1;
            if (lFade > 0.04) {
              const driftX = Math.sin(waveT * 1.15 + h * 12.5) * s * 0.18;
              const driftY = Math.cos(waveT * 0.95 + h * 9.3) * s * 0.12;
              const lx = px + s * (0.30 + (h * 7 % 0.40)) + driftX;
              const ly = py + s * (0.34 + (h * 13 % 0.34)) + driftY;
              const u = Math.max(1.2, s * 0.09);
              ctx.fillStyle = `rgba(255,196,124,${(0.38 * lFade).toFixed(2)})`;
              ctx.fillRect(lx - u * 1.5, ly + u * 1.15, u * 3.0, u * 0.75);
              ctx.fillStyle = `rgba(74,168,102,${(0.86 * lFade).toFixed(2)})`;
              ctx.fillRect(lx - u * 1.6, ly + u * 0.55, u * 3.2, u * 0.65);
              ctx.fillStyle = `rgba(244,112,148,${(0.92 * lFade).toFixed(2)})`;
              ctx.fillRect(lx - u * 1.3, ly - u * 0.25, u * 2.6, u * 0.95);
              ctx.fillStyle = `rgba(255,166,192,${(0.95 * lFade).toFixed(2)})`;
              ctx.fillRect(lx - u * 0.85, ly - u * 0.65, u * 1.7, u * 0.85);
              ctx.fillStyle = `rgba(255,244,172,${(0.98 * lFade).toFixed(2)})`;
              ctx.fillRect(lx - u * 0.45, ly - u * 0.55, u * 0.9, u * 0.9);
            }
          }
        }

        // 四季节令地表生态变化（v0.9.0：春花漫野 / 秋林染金 / 冬晨薄霜）
        if (curSeason === "spring" && tile === T.GRASS && s >= 8 &&
            typeof springFlowerSprite === "function" && hash2(x * 43 + 17, y * 89 + 3) < 0.16) {
          ctx.drawImage(springFlowerSprite(v), px, py, s + 0.5, s + 0.5);
        } else if (curSeason === "autumn") {
          if ((tile === T.TREE || tile === T.FRUIT) && s >= 6 &&
              typeof autumnCapSprite === "function" && hash2(x * 53 + 19, y * 97 + 5) < 0.68) {
            ctx.drawImage(autumnCapSprite((v + ((x + y) & 1)) % 3), px + floraJx, py + floraJy, s + 0.5, s + 0.5);
          } else if (tile === T.FARM && (!fi || fi.crop !== "coffee")) {
            ctx.fillStyle = "rgba(236,178,62,0.18)";
            ctx.fillRect(px + s * 0.06, py + s * 0.06, s * 0.88, s * 0.88);
          }
        } else if (curSeason === "winter" && (tile === T.GRASS || tile === T.TREE) &&
                   s >= 8 && hash2(x * 61 + 23, y * 103 + 7) < 0.12) {
          const fSz = Math.max(1.2, s * 0.1);
          ctx.fillStyle = "rgba(232,244,255,0.42)";
          ctx.fillRect(px + s * (0.25 + (h * 3 % 0.45)), py + s * (0.24 + (h * 7 % 0.45)), fSz, fSz);
        }

        // 农田丰收成熟闪光（接线 sim.js 既有的 farm.flash = 0.6 标记）
        if (tile === T.FARM && fi && fi.flash > 0) {
          const fk = Math.min(1, fi.flash / 0.6);
          ctx.fillStyle = `rgba(255,232,128,${(0.32 * fk).toFixed(2)})`;
          ctx.fillRect(px + s * 0.06, py + s * 0.06, s * 0.88, s * 0.88);
          if (s >= 10) {
            const lift = (1 - fk) * s * 0.35;
            const pSz = Math.max(1.5, s * 0.11);
            ctx.fillStyle = `rgba(255,248,190,${(0.85 * fk).toFixed(2)})`;
            ctx.fillRect(px + s * 0.28, py + s * 0.38 - lift, pSz, pSz);
            ctx.fillRect(px + s * 0.64, py + s * 0.52 - lift * 1.15, pSz, pSz);
          }
        }
        // 月光花夜间幽蓝荧光与码头港湾夜航灯火登记（v0.18.0）
        if (collectGlow && _nightGlows.length < 220) {
          if (tile === T.MOONBLOOM) _nightGlows.push(px + floraJx + s * 0.5, py + floraJy + s * 0.5, s * 1.25, 1);
          else if (tile === T.DOCK) _nightGlows.push(px + s * 0.5, py + s * 0.42, s * 1.35, 0);
        }

        // 2.5D 立体沙盘海岸浅滩礁架、拍岸浪沫与 Marching-Squares 有机圆弧内湾（v0.11.0 → v0.19.0）
        if ((tile === T.WATER || tile === T.DEEP) && s >= 6) {
          const nbs4 = [tN, tS, tW, tE];
          let landMask = 0;
          for (let d = 0; d < 4; d++) {
            const nb = nbs4[d];
            if (nb !== T.VOID && nb !== T.WATER && nb !== T.DEEP && nb !== T.BRIDGE) {
              landMask |= (1 << d);
            }
          }
          if (landMask) {
            if (tile === T.WATER) {
              ctx.fillStyle = "rgba(68,214,210,0.13)";
              ctx.fillRect(px, py, s + 0.5, s + 0.5);
            }
            if (landMask & 1) {
              ctx.fillStyle = "rgba(10,30,56,0.28)";
              ctx.fillRect(px, py, s + 0.5, Math.max(1.5, s * 0.17));
            }
            for (let d = 0; d < 4; d++) {
              if (landMask & (1 << d)) ctx.drawImage(foamSprite(d), px, py, s + 0.5, s + 0.5);
            }
            // v0.19.1 仅对 >=2×2 开阔外海格（非河流/非池塘/不贴农田与房屋）填充宏观海湾圆角
            if (isPlainSea && s >= 7 && typeof organicCornerSprite === "function") {
              const isCrispBlock = nt => nt === T.FARM || nt === T.HOUSE || nt === T.FENCE || nt === T.PASTURE || nt === T.PATH || nt === T.DOCK;
              const isOpenSeaAt = (wx2, wy2) => {
                const nt = tileAt(wx2, wy2);
                if (nt === T.DEEP) return true;
                if (nt !== T.WATER) return false;
                const k2 = wx2 + "," + wy2;
                return !((hasPonds && world.ponds.has(k2)) || (hasRivers && world.rivers.has(k2)));
              };
              const coveKind = (a, b) => (a === T.SAND || b === T.SAND) ? "cove_sand" : "cove_grass";
              if ((landMask & 1) && (landMask & 4) && !isCrispBlock(tN) && !isCrispBlock(tW) &&
                  isOpenSeaAt(x + 1, y) && isOpenSeaAt(x, y + 1) && isOpenSeaAt(x + 1, y + 1)) {
                ctx.drawImage(organicCornerSprite(coveKind(tN, tW), 0, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
              }
              if ((landMask & 1) && (landMask & 8) && !isCrispBlock(tN) && !isCrispBlock(tE) &&
                  isOpenSeaAt(x - 1, y) && isOpenSeaAt(x, y + 1) && isOpenSeaAt(x - 1, y + 1)) {
                ctx.drawImage(organicCornerSprite(coveKind(tN, tE), 1, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
              }
              if ((landMask & 2) && (landMask & 4) && !isCrispBlock(tS) && !isCrispBlock(tW) &&
                  isOpenSeaAt(x + 1, y) && isOpenSeaAt(x, y - 1) && isOpenSeaAt(x + 1, y - 1)) {
                ctx.drawImage(organicCornerSprite(coveKind(tS, tW), 2, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
              }
              if ((landMask & 2) && (landMask & 8) && !isCrispBlock(tS) && !isCrispBlock(tE) &&
                  isOpenSeaAt(x - 1, y) && isOpenSeaAt(x, y - 1) && isOpenSeaAt(x - 1, y - 1)) {
                ctx.drawImage(organicCornerSprite(coveKind(tS, tE), 3, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
              }
            }
          } else if (tile === T.DEEP && s >= 7 && typeof organicCornerSprite === "function") {
            if (tN === T.WATER && tW === T.WATER && tileAt(x + 1, y) === T.DEEP && tileAt(x, y + 1) === T.DEEP) ctx.drawImage(organicCornerSprite("cove_shoal", 0, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
            if (tN === T.WATER && tE === T.WATER && tileAt(x - 1, y) === T.DEEP && tileAt(x, y + 1) === T.DEEP) ctx.drawImage(organicCornerSprite("cove_shoal", 1, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
            if (tS === T.WATER && tW === T.WATER && tileAt(x + 1, y) === T.DEEP && tileAt(x, y - 1) === T.DEEP) ctx.drawImage(organicCornerSprite("cove_shoal", 2, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
            if (tS === T.WATER && tE === T.WATER && tileAt(x - 1, y) === T.DEEP && tileAt(x, y - 1) === T.DEEP) ctx.drawImage(organicCornerSprite("cove_shoal", 3, eTier, v, wFrame), px, py, s + 0.5, s + 0.5);
          }
        }
        // 悬崖山脚环境光遮蔽（AO 投影）
        if (s >= 8 && tile !== T.CLIFF && tile !== T.MOUNTAIN && tN === T.CLIFF) {
          ctx.fillStyle = "rgba(14,20,34,0.24)";
          ctx.fillRect(px, py, s + 0.5, Math.max(1.5, s * 0.2));
        }
        // 草地→沙滩抖动过渡
        if (tile === T.SAND && s >= 8) {
          const nbs4 = [tN, tS, tW, tE];
          for (let d = 0; d < 4; d++) {
            if (nbs4[d] === T.GRASS) ctx.drawImage(ditherSprite(d), px, py, s + 0.5, s + 0.5);
          }
        }
        // 瀑布：水域紧邻悬崖时画流动水帘
        if ((tile === T.WATER || tile === T.DEEP) && s >= 8) {
          if (tN === T.CLIFF || tS === T.CLIFF || tW === T.CLIFF || tE === T.CLIFF) {
            const ph2 = (t * 2.2 + h * 5) % 1;
            ctx.fillStyle = `rgba(240,248,255,${0.58 - ph2 * 0.3})`;
            for (let i = 0; i < 3; i++) {
              ctx.fillRect(px + s * (0.15 + i * 0.28), py + s * ((ph2 + i * 0.3) % 0.7), s * 0.14, s * 0.3);
            }
          }
        }
      }

      // 功能分区底纹（城邦时代后划定）
      const zn = zoneAt(x, y);
      if (zn) {
        ctx.fillStyle = ZONE_COLOR[zn];
        ctx.fillRect(px, py, s + 0.5, s + 0.5);
      }

      // 气候要素贴花（v0.6.16 定位；v0.6.19 痕迹化精修）
      if (s >= 6 && (tile === T.WATER || tile === T.DEEP || tile === T.GRASS ||
                     tile === T.MOUNTAIN || tile === T.TREE || tile === T.SAND)) {
        const cit = climateItOf(x, y);
        if (cit > 0) {
          const cl = typeof climateAt === "function" ? climateAt(x, y) : null;
          const gate = Math.min(1, Math.max(0, (cit - 0.35) / 0.65));
          const roll = hash2(x * 73 + 41, y * 151);
          if (cl === "snow") {
            const dv = (hash2(x * 73 + 47, y * 151) * 3) | 0;
            if ((tile === T.WATER || tile === T.DEEP) && roll < gate * (SIM.CLIMATE.ICE_P || 0.3))
              ctx.drawImage(iceSprite(dv), px + s * 0.3, py + s * 0.3, s * 0.4, s * 0.4);
            else if (tile === T.GRASS && roll < gate * (SIM.CLIMATE.SNOW_P || 0.28))
              ctx.drawImage(snowPatchSprite(dv), px + s * 0.28, py + s * 0.28, s * 0.44, s * 0.44);
            else if ((tile === T.MOUNTAIN || tile === T.TREE) && roll < gate * (SIM.CLIMATE.SNOW_P || 0.28)) {
              const sjx = tile === T.TREE ? (hash2(x * 31 + 7, y * 17 + 3) - 0.5) * 0.30 * s : 0;
              const sjy = tile === T.TREE ? (hash2(x * 19 + 11, y * 41 + 5) - 0.5) * 0.24 * s : 0;
              ctx.drawImage(snowCapSprite(dv), px + sjx + s * 0.2, py + sjy + s * 0.04, s * 0.6, s * 0.42);
            }
          } else if (cl === "drought" && (tile === T.GRASS || tile === T.SAND) &&
                     roll < gate * (SIM.CLIMATE.DRY_P || 0.3) * (tile === T.SAND ? 0.5 : 1)) {
            const dv = (hash2(x * 73 + 47, y * 151) * 3) | 0;
            ctx.drawImage(dryPatchSprite(dv), px + s * 0.3, py + s * 0.3, s * 0.4, s * 0.4);
          }
        }
      }
    }
  }

  // 洋流流纹（v0.6.15）
  if (camera.zoom >= 0.8 && typeof currentAt === "function") {
    const B = 6;
    for (let by = Math.floor(y0 / B); by <= Math.floor(y1 / B); by++) {
      for (let bx = Math.floor(x0 / B); bx <= Math.floor(x1 / B); bx++) {
        const hA = hash2(bx * 13 + 3, by * 13 + 5), hB = hash2(bx * 13 + 7, by * 13 + 11), hC = hash2(bx * 13 + 17, by * 13 + 19);
        const wx = bx * B + ((hA * B) | 0), wy = by * B + ((hB * B) | 0);
        const tl = tileAt(wx, wy);
        if (tl !== T.WATER && tl !== T.DEEP) continue;
        const cur = currentAt(wx, wy);
        if (!cur || (!cur.dx && !cur.dy)) continue;
        const mag = Math.hypot(cur.dx, cur.dy) || 1;
        const ux = cur.dx / mag, uy = cur.dy / mag;
        const cyc = (waveT * 0.4 + hC) % 1;
        const al = 0.35 * Math.sin(cyc * Math.PI);
        if (al < 0.03) continue;
        const tipX = ox + (wx + 0.5) * s + ux * (cyc - 0.5) * s * 0.7;
        const tipY = oy + (wy + 0.5) * s + uy * (cyc - 0.5) * s * 0.7;
        const L = s * 0.6, wing = L * 0.3;
        ctx.strokeStyle = `rgba(235,245,255,${al.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tipX - ux * L, tipY - uy * L);
        ctx.lineTo(tipX, tipY);
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - (ux * 0.82 - uy * 0.57) * wing, tipY - (uy * 0.82 + ux * 0.57) * wing);
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - (ux * 0.82 + uy * 0.57) * wing, tipY - (uy * 0.82 - ux * 0.57) * wing);
        ctx.stroke();
      }
    }
  }

  // 深浅海转化涟漪特效（v0.13.0：自然淤浅/冲深与人为筑浅/疏浚完工时海面泛起渐隐水纹圈，零 arc 调用）
  if (world.seaFlashes && world.seaFlashes.length && s >= 6) {
    for (let fi = world.seaFlashes.length - 1; fi >= 0; fi--) {
      const sf = world.seaFlashes[fi];
      const age = t - (sf.t0 || 0);
      if (age < 0 || age > 3.2) {
        if (age > 3.2) world.seaFlashes.splice(fi, 1);
        continue;
      }
      const px = ox + sf.x * s, py = oy + sf.y * s;
      if (px < -s * 2 || px > cw + s * 2 || py < -s * 2 || py > ch + s * 2) continue;
      const k = age / 3.2;
      const padR = s * (0.08 - k * 0.24);
      const span = s - padR * 2;
      ctx.strokeStyle = sf.kind === "shoal"
        ? `rgba(116,238,224,${((1 - k) * 0.68).toFixed(2)})`
        : `rgba(148,196,255,${((1 - k) * 0.65).toFixed(2)})`;
      ctx.lineWidth = Math.max(1, s * 0.08);
      ctx.strokeRect(px + padR, py + padR, span, span);
    }
  }

  // 工程任务进度（视口裁剪）
  for (let ti = 0; ti < tasks.list.length; ti++) {
    const task = tasks.list[ti];
    if (task.done) continue;
    const px = ox + task.x * s, py = oy + task.y * s;
    if (px < -s * 2 || px > cw + s || py < -s * 2 || py > ch + s) continue;
    if (task.type === "BRIDGE") {
      const p = Math.min(1, task.progress / (task.need || 1));
      ctx.strokeStyle = "rgba(232,217,160,0.72)"; ctx.lineWidth = 1;
      ctx.strokeRect(px + s * 0.14, py + s * 0.14, s * 0.72, s * 0.72);
      if (p > 0) {
        ctx.fillStyle = "rgba(169,123,72,0.75)";
        ctx.fillRect(px + s * 0.18, py + s * 0.22, s * 0.64 * p, s * 0.5);
        ctx.fillStyle = "#e8d9a0";
        ctx.fillRect(px + s * 0.15, py + s * 0.84, s * 0.7 * p, s * 0.1);
      }
    } else if (task.type === "SHOAL" || task.type === "DREDGE") {
      const p = Math.min(1, task.progress / (task.need || 1));
      const isShoal = task.type === "SHOAL";
      ctx.strokeStyle = isShoal ? "rgba(112,232,218,0.78)" : "rgba(138,188,255,0.78)";
      ctx.lineWidth = 1;
      ctx.strokeRect(px + s * 0.15, py + s * 0.15, s * 0.7, s * 0.7);
      if (p > 0) {
        ctx.fillStyle = isShoal ? "rgba(86,204,196,0.52)" : "rgba(32,78,138,0.62)";
        ctx.fillRect(px + s * 0.2, py + s * 0.22, s * 0.6 * p, s * 0.48);
        ctx.fillStyle = isShoal ? "#8ef2e4" : "#9ec8ff";
        ctx.fillRect(px + s * 0.15, py + s * 0.84, s * 0.7 * p, s * 0.1);
      }
    } else if (task.type === "BUILD" || task.type === "FARM" || tileAt(task.x, task.y) === T.SITE) {
      const p = Math.min(1, task.progress / (task.need || 1));
      const postW = Math.max(1.2, s * 0.085);
      const beamH = Math.max(1.1, s * 0.075);
      // 开放式杉木脚手架（v0.18.0：透出底层夯土地基与石木建材，横梁随施工进度 p 逐层攀升）
      ctx.fillStyle = "rgba(116,78,42,0.88)";
      ctx.fillRect(px + s * 0.10, py + s * 0.14, postW, s * 0.68);
      ctx.fillRect(px + s * 0.90 - postW, py + s * 0.14, postW, s * 0.68);
      ctx.fillStyle = "rgba(182,136,78,0.86)";
      ctx.fillRect(px + s * 0.08, py + s * 0.66, s * 0.84, beamH);
      const midY = py + s * (0.64 - 0.44 * p);
      ctx.fillRect(px + s * 0.08, midY, s * 0.84, beamH);
      if (p > 0.32) {
        ctx.fillStyle = "rgba(212,168,104,0.82)";
        ctx.fillRect(px + s * 0.20, midY + beamH, postW * 0.8, py + s * 0.66 - midY);
        ctx.fillRect(px + s * 0.80 - postW, midY + beamH, postW * 0.8, py + s * 0.66 - midY);
      }
      ctx.fillStyle = "rgba(20,16,10,0.72)";
      ctx.fillRect(px + s * 0.13, py + s * 0.83, s * 0.74, Math.max(2, s * 0.12));
      ctx.fillStyle = "#f2d675";
      ctx.fillRect(px + s * 0.15, py + s * 0.85, s * 0.70 * p, Math.max(1.4, s * 0.08));
    } else {
      const meta = TILE_META[tileAt(task.x, task.y)];
      const hpMax = task.type === "BRIDGE" ? SIM.BRIDGE_HP : (meta.hp || 1);
      const ch2 = fastChunk ? chunkAtFast(task.x >> 5, task.y >> 5) : world.chunks.get(chunkKey(task.x >> 5, task.y >> 5));
      const hp = ch2 && ch2.gen ? ch2.hp[cIdx(task.x, task.y)] : 0;
      if (hp > 0 && hp < hpMax) {
        ctx.fillStyle = `rgba(255,255,240,${0.12 + 0.2 * (1 - hp / hpMax)})`;
        ctx.fillRect(px, py, s + 0.5, s + 0.5);
      }
    }
  }

  // 选中居民纯视觉观察辅助层：行走路径足迹点、目的地准星与居所菱标（零世界干预）
  if (selected && !selected.dead && s >= 8) {
    if (selected.home) {
      const hx = ox + (selected.home.x + 0.5) * s, hy = oy + (selected.home.y + 0.5) * s;
      if (hx >= -s && hx <= cw + s && hy >= -s && hy <= ch + s) {
        ctx.strokeStyle = "rgba(232,217,160,0.55)";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(hx - s * 0.46, hy - s * 0.46, s * 0.92, s * 0.92);
      }
    }
    if (selected.state === "walk" && selected.path && selected.pi < selected.path.length) {
      const rem = selected.path.length - selected.pi;
      const stride = rem > 48 ? 2 : 1;
      const dotSz = Math.max(2, Math.min(4, s * 0.14));
      ctx.fillStyle = "rgba(232,217,160,0.62)";
      for (let i = selected.pi; i < selected.path.length; i += stride) {
        const wp = selected.path[i];
        const wx = ox + (wp.x + 0.5) * s, wy = oy + (wp.y + 0.5) * s;
        if (wx < -s || wx > cw + s || wy < -s || wy > ch + s) continue;
        ctx.fillRect(wx - dotSz / 2, wy - dotSz / 2, dotSz, dotSz);
      }
      const dst = selected.path[selected.path.length - 1];
      const dxp = ox + (dst.x + 0.5) * s, dyp = oy + (dst.y + 0.5) * s;
      if (dxp >= -s && dxp <= cw + s && dyp >= -s && dyp <= ch + s) {
        ctx.strokeStyle = "rgba(232,217,160,0.85)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(dxp, dyp, Math.max(3, s * 0.24), 0, 7);
        ctx.stroke();
      }
    }
  }

  // 动物（远景 zoom<0.4 时跳过；屏幕外裁剪）
  if (s >= 5.6) {
    const padC = s * 3;
    for (let ci = 0; ci < creatures.length; ci++) {
      const c = creatures[ci];
      if (c.dead || c.carriedBy || c.riddenBy) continue;   // 被抱起或正被骑乘时由人类侧绘制或隐藏原位残影
      const px = ox + c.x * s, py = oy + c.y * s;
      if (px < -padC || px > cw + padC || py < -padC || py > ch + padC) continue;
      const meta = CREATURE_META[c.type];

      const cface = c.face || "right";
      const cview = cface === "down" ? "front" : cface === "up" ? "back" : "side";
      const cflip = cface === "left";
      const drawC = (spr, dx, dy, dw, dh) => {
        if (cflip) {
          ctx.save(); ctx.translate(2 * px, 0); ctx.scale(-1, 1);
          ctx.drawImage(spr, 2 * px - dx - dw, dy, dw, dh);
          ctx.restore();
        } else ctx.drawImage(spr, dx, dy, dw, dh);
      };

      if (c.type === "fish") {
        for (let i = 0; i < 3; i++) {
          const ang = t * 0.8 + i * 2.1;
          const fx = px + Math.cos(ang) * s * 0.32, fy = py + Math.sin(ang) * s * 0.19;
          const fs = Math.max(3, s * 0.22);
          const vx = Math.cos(ang), vy = Math.sin(ang);
          const mface = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? "right" : "left") : (vy > 0 ? "down" : "up");
          const mview = mface === "down" ? "front" : mface === "up" ? "back" : "side";
          const mflip = mface === "left";
          const mspr = creatureSprite("fish", 0, mview);
          if (mflip) {
            ctx.save(); ctx.translate(2 * fx, 0); ctx.scale(-1, 1);
            ctx.drawImage(mspr, 2 * fx - (fx - fs / 2) - fs, fy - fs / 3, fs, fs * 0.6);
            ctx.restore();
          } else ctx.drawImage(mspr, fx - fs / 2, fy - fs / 3, fs, fs * 0.6);
        }
      } else if (meta.flier) {
        const fw = Math.floor(t * (c.type === "azure_dragon" ? 4.5 : 6) + (c.phase || 0)) % 2;
        const fSpr = creatureSprite(c.type, fw, cview);
        const fNorm = fSpr.width >= 22
          ? ((fSpr.width > 24 ? (24 + (fSpr.width - 24) * 0.42) : fSpr.width) / 16) * (meta.mythic ? 1.04 : 0.90)
          : (0.34 * (meta.size / 0.3));
        const bw = Math.max(5, s * fNorm);
        const bh = bw * (fSpr.height / Math.max(1, fSpr.width));
        const hoverY = py - s * (meta.mythic ? 0.55 : 0.4) + Math.sin(waveT * 2.2 + (c.phase || 0)) * s * 0.08;
        ctx.fillStyle = meta.mythic ? "rgba(12,24,36,0.22)" : "rgba(0,0,0,0.18)";
        ctx.beginPath(); ctx.ellipse(px, py + s * 0.14, bw * 0.3, bw * 0.1, 0, 0, 7); ctx.fill();
        drawC(fSpr, px - bw / 2, hoverY - bh * 0.5, bw, bh);
        if (meta.mythic && s >= 7) {
          const mCol = c.type === "azure_dragon" ? "rgba(126,248,224,0.78)" : "rgba(255,196,84,0.82)";
          ctx.fillStyle = mCol;
          const mSz = Math.max(1.4, s * 0.09);
          for (let mi = 0; mi < 3; mi++) {
            const ma = waveT * 2.1 + mi * 2.09 + (c.phase || 0);
            ctx.fillRect(px + Math.cos(ma) * bw * 0.46 - mSz * 0.5, hoverY + Math.sin(ma) * bh * 0.45 - mSz * 0.5, mSz, mSz);
          }
          if (collectGlow && _nightGlows.length < 220) _nightGlows.push(px, hoverY, s * 1.85, 1);
        }
      } else {
        const spr = creatureSprite(c.type, 0, cview);
        const wNorm = spr.width >= 22
          ? ((spr.width > 24 ? (24 + (spr.width - 24) * 0.42) : spr.width) / 16) * (meta.mythic ? 1.02 : 0.88)
          : (0.66 * meta.size);
        const w = Math.max(6, s * wNorm);
        const hh = w * spr.height / spr.width;
        ctx.fillStyle = "rgba(0,0,0,0.3)";
        ctx.beginPath(); ctx.ellipse(px, py + hh * 0.3, w * 0.4, w * 0.12, 0, 0, 7); ctx.fill();
        if ((c.strandT || 0) > 3) {
          ctx.fillStyle = "#e74c3c";
          ctx.font = `bold ${Math.max(8, s * 0.5)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText("!", px, py - hh * 0.9);
        }
        drawC(spr, px - w / 2, py - hh * 0.62, w, hh);
        if (c.type === "whale" || c.type === "kunpeng") {
          const sp2 = (t * 0.5 + (c.phase || 0)) % 2;
          if (sp2 < 1) {
            ctx.fillStyle = c.type === "kunpeng"
              ? `rgba(164,244,255,${(0.72 - sp2 * 0.65).toFixed(2)})`
              : `rgba(240,248,255,${(0.6 - sp2 * 0.6).toFixed(2)})`;
            ctx.fillRect(px + w * 0.08, py - hh * 0.8 - sp2 * hh * 0.5, w * 0.06, hh * 0.45);
          }
        }
        if (meta.mythic && s >= 7) {
          const mCol = c.type === "qilin" ? "rgba(255,226,116,0.82)"
            : c.type === "nine_tailed_fox" ? "rgba(255,180,222,0.82)"
            : c.type === "kunpeng" ? "rgba(130,234,255,0.78)"
            : "rgba(124,240,212,0.78)";
          ctx.fillStyle = mCol;
          const mSz = Math.max(1.4, s * 0.085);
          for (let mi = 0; mi < 3; mi++) {
            const ma = waveT * 1.8 + mi * 2.09 + (c.phase || 0);
            ctx.fillRect(px + Math.cos(ma) * w * 0.48 - mSz * 0.5, py - hh * 0.25 + Math.sin(ma) * hh * 0.36 - mSz * 0.5, mSz, mSz);
          }
          if (collectGlow && _nightGlows.length < 220) _nightGlows.push(px, py - hh * 0.15, s * 1.75, 1);
        }
      }
      if (c.pasture) {
        ctx.strokeStyle = "rgba(200,170,80,0.8)"; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.arc(px, py, s * 0.3, 0, 7); ctx.stroke();
      }
      if (c === selectedCreature) {
        ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(px, py + s * 0.1, s * 0.4, s * 0.24, 0, 0, 7); ctx.stroke();
      }
    }
  }

  // 远景：显示各地区名字
  if (camera.zoom < 0.8) {
    ctx.textAlign = "center";
    ctx.font = "bold 13px 'PingFang SC', sans-serif";
    const SETTLE_L = ["定居点", "村庄", "城镇", "城市"];
    const label = (x, y, text) => {
      const px = ox + x * s, py = oy + y * s - s * 0.6;
      if (px < -120 || px > cw + 120 || py < -40 || py > ch + 40) return;
      const w = ctx.measureText(text).width + 10;
      ctx.fillStyle = "rgba(8,10,16,0.72)";
      ctx.fillRect(px - w / 2, py - 14, w, 18);
      ctx.fillStyle = "#e8d9a0";
      ctx.fillText(text, px, py);
    };
    for (const o of world.islands) {
      if (!o.name) continue;
      if (world.settlements.some(st => Math.hypot(st.x - o.x, st.y - o.y) < o.r + 5)) continue;
      label(o.x, o.y, o.name);
    }
    for (const st of world.settlements) {
      label(st.x, st.y, `${st.name} · ${SETTLE_L[st.level]}`);
    }
    ctx.textAlign = "left";
  }

  // 船（远航帆船 / 城际商船 / 渔船）：航线虚点 + 像素 sprite 旋转贴图 + 航行尾迹白沫 + 视口裁剪
  const padS = s * 4;
  for (let si = 0; si < world.ships.length; si++) {
    const sh = world.ships[si];
    const px = ox + sh.x * s, py = oy + sh.y * s;
    // 在航城际商船离散航线引导点（v0.9.0：不依赖 setLineDash，兼容软件光栅化与任意缩放）
    if (sh.trade && sh.state === "trading" && s >= 6 && sh.toX !== undefined) {
      const rdx = sh.toX - sh.x, rdy = sh.toY - sh.y;
      const rDist = Math.hypot(rdx, rdy);
      if (rDist > 2) {
        const stepG = 3.2;
        const nDots = Math.min(18, Math.floor(rDist / stepG));
        const ux = rdx / rDist, uy = rdy / rDist;
        const drift = (waveT * 1.4) % 1;
        const dSz = Math.max(1.8, Math.min(3.5, s * 0.13));
        for (let di = 1; di <= nDots; di++) {
          const dd = (di + drift) * stepG;
          if (dd >= rDist - 1) break;
          const dxp = ox + (sh.x + ux * dd) * s, dyp = oy + (sh.y + uy * dd) * s;
          if (dxp < -s || dxp > cw + s || dyp < -s || dyp > ch + s) continue;
          const fade = Math.max(0.14, 0.52 * (1 - di / (nDots + 2)));
          ctx.fillStyle = `rgba(240,204,112,${fade.toFixed(2)})`;
          ctx.fillRect(dxp - dSz * 0.5, dyp - dSz * 0.5, dSz, dSz);
        }
      }
    }
    if (px < -padS || px > cw + padS || py < -padS || py > ch + padS) continue;
    const sailing = sh.state === "sailing" || sh.state === "rescue";
    const moving = sh.trade ? sh.state === "trading"
      : (sailing || sh.state === "return" || sh.state === "fishingReturn" ||
         (sh.state === "fishing" && sh.target && Math.hypot(sh.target.x - sh.x, sh.target.y - sh.y) > 1.25));
    const kind = sh.trade ? (sh.state === "trading" ? "merchant" : "merchantH")
      : sh.boat ? "boat" : (sailing ? (sh.state === "rescue" ? "rescue" : "ship") : "shipH");
    const spr = shipSprite(kind);
    const L = Math.max(10, s * (sh.trade ? 1.26 : 1.15)) * (sh.boat ? 0.7 : 1);
    const W2 = L * spr.height / spr.width;
    // 船首破浪白沫与船尾双层碧青 V 字航迹波纹（v0.11.0）
    if (moving && s >= 8) {
      const ca = Math.cos(sh.ang), sa = Math.sin(sh.ang);
      const bowSz = Math.max(1.6, s * 0.11);
      ctx.fillStyle = "rgba(235,250,255,0.62)";
      ctx.fillRect(px + ca * L * 0.44 - bowSz * 0.5, py + sa * L * 0.44 - bowSz * 0.5, bowSz, bowSz);
      for (let wi = 1; wi <= 4; wi++) {
        const phW = ((waveT * 2.4 + wi * 0.25) % 1);
        const back = L * (0.42 + phW * 1.05);
        const spread = W2 * (0.16 + phW * 0.52);
        const al = (1 - phW) * 0.44;
        const wx = px - ca * back, wy = py - sa * back;
        const sz = Math.max(1.6, s * 0.11);
        ctx.fillStyle = `rgba(96,218,224,${(al * 0.65).toFixed(2)})`;
        ctx.fillRect(wx - sz * 0.6, wy - sz * 0.6, sz * 1.2, sz * 1.2);
        ctx.fillStyle = `rgba(236,248,255,${al.toFixed(2)})`;
        ctx.fillRect(wx - sa * spread - sz / 2, wy + ca * spread - sz / 2, sz, sz);
        ctx.fillRect(wx + sa * spread - sz / 2, wy - ca * spread - sz / 2, sz, sz);
      }
    }
    // 船体水下柔和投影
    ctx.fillStyle = "rgba(8,26,48,0.32)";
    ctx.beginPath(); ctx.ellipse(px + s * 0.04, py + W2 * 0.36, L * 0.44, W2 * 0.33, 0, 0, 7); ctx.fill();
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(sh.ang);
    ctx.drawImage(spr, -L / 2, -W2 / 2, L, W2);
    if (sh.sailor && !sh.sailor.dead && sh.sailor.state === "voyage") {
      const k2 = (s / SPR) * 0.8;
      const look2 = agentLook(sh.sailor.id);
      const rf = Math.floor(world.time * 2) % 2;
      const ax2 = -8 * k2, ay2 = -0.7 * s * 0.8;
      ctx.drawImage(agentPantsSprite(look2.pants, "row", sh.sailor.sex, look2.skin, "side"), ax2, ay2, 16 * k2, 16 * k2);
      ctx.drawImage(agentBodySprite(look2.shirt, rf ? "row2" : "row1", sh.sailor.sex, "side"), ax2, ay2, 16 * k2, 16 * k2);
      ctx.drawImage(agentHeadSprite(look2.skin,
        (sh.sailor.sex === "f" ? HAIR_STYLES_F : HAIR_STYLES_M)[look2.hairStyle] || "short",
        look2.hairC, sh.sailor.sex, sh.sailor.native, "side"), ax2, ay2, 16 * k2, 16 * k2);
      const oarY = rf ? 5 : -5;
      ctx.strokeStyle = "#7a5a30";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-3 * k2, 2 * k2); ctx.lineTo(-13 * k2, oarY * k2);
      ctx.moveTo(3 * k2, 2 * k2); ctx.lineTo(13 * k2, oarY * k2);
      ctx.stroke();
    }
    ctx.restore();
    // 商船夜间航灯与高倍货徽（v0.9.0）
    if (sh.trade && sh.state === "trading") {
      if (collectGlow && _nightGlows.length < 220) _nightGlows.push(px, py, s * 1.35, 0);
      if (s >= 14 && sh.cargoItem) {
        const bSz = Math.max(2.5, s * 0.14);
        ctx.fillStyle = "#f0c24c";
        ctx.fillRect(px - bSz * 0.5, py - W2 * 0.72, bSz, bSz);
      }
    }
    if (sh.state === "stranded") {
      ctx.fillStyle = "#e74c3c";
      ctx.font = `bold ${Math.max(9, s * 1.4)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText("!", px, py - W2);
    }
    if (sh.state === "fishing") {
      ctx.strokeStyle = "rgba(240,240,220,0.6)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, L * (0.65 + Math.sin(sh.x * 7 + sh.y * 3 + waveT * 3) * 0.15), 0, 7);
      ctx.stroke();
    }
  }

  // 小人：分层像素小人（视口裁剪）
  const padA = s * 2.5;
  for (let ai = 0; ai < agents.length; ai++) {
    const a = agents[ai];
    if (a.state === "voyage") continue;
    const px = ox + a.x * s, py = oy + a.y * s;
    if (px < -padA || px > cw + padA || py < -padA || py > ch + padA) continue;
    const r = Math.max(1.8, s * 0.15);

    const face = a.face || "right";
    const view = face === "down" ? "front" : face === "up" ? "back" : "side";
    const flip = face === "left";

    // 2.5D 双层柔和脚底接触影（v0.11.0）
    ctx.fillStyle = "rgba(18,24,16,0.22)";
    ctx.beginPath(); ctx.ellipse(px + r * 0.12, py + s * 0.23, r * 1.28, r * 0.52, 0, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(12,16,12,0.34)";
    ctx.beginPath(); ctx.ellipse(px, py + s * 0.22, r * 0.86, r * 0.34, 0, 0, 7); ctx.fill();

    if (a === selected && s >= 6) {
      const pulse = 0.85 + 0.15 * Math.sin(waveT * 4.2);
      ctx.strokeStyle = "rgba(246,216,126,0.45)";
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.14, r * 2.35 * pulse, r * 1.55 * pulse, 0, 0, 7); ctx.stroke();
      ctx.strokeStyle = "rgba(255,248,214,0.92)";
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(px, py + s * 0.14, r * 2.15 * pulse, r * 1.42 * pulse, 0, 0, 7); ctx.stroke();
    }

    const look = agentLook(a.id);
    const pose = agentPoseOf(a);
    const top = a.state === "sleep" ? "#8fa3e8" : look.shirt;
    const aAge = a.age === undefined ? 25 : a.age;
    const isElder = aAge >= 60;
    const ageScale = aAge < 6 ? 0.68 : aAge < 15 ? 0.80 : isElder ? 0.94 : 1.0;

    if (s < 6) {
      ctx.fillStyle = top;
      ctx.beginPath(); ctx.arc(px, py, Math.max(1.4, r * ageScale), 0, 7); ctx.fill();
      continue;
    }

    const k = (s / SPR) * ageScale;
    const drawSz = (s + 0.5) * ageScale;
    const bob = (pose.key === "walk1" || pose.key === "walk2" || pose.key === "run1" || pose.key === "run2")
      ? Math.abs(Math.sin(a.phase * 9)) * r * 0.3 : 0;
    const wob = pose.wobble || 0;
    const ax = px - 8 * k + wob, ay = (py + 0.3 * s) - 16 * k - bob;

    if (a.mount && typeof riderSprite === "function") {
      const rspr = riderSprite(Math.floor(t * 5) % 2);
      const rk = s / SPR;
      const rx = px - (s + 0.5) / 2;
      const ry = py + 0.3 * s - rspr.height * rk;
      if (face === "left") {
        ctx.save(); ctx.translate(px, 0); ctx.scale(-1, 1);
        ctx.drawImage(rspr, rx - px, ry, s + 0.5, rspr.height * rk);
        ctx.restore();
      } else {
        ctx.drawImage(rspr, rx, ry, s + 0.5, rspr.height * rk);
      }
    } else {
      const putLayer = (spr, lx, ly, lw, lh) =>
        ctx.drawImage(spr, flip ? lx - px : lx, ly, lw, lh);
      if (flip) { ctx.save(); ctx.translate(px, 0); ctx.scale(-1, 1); }

      if (pose.legs)
        putLayer(agentPantsSprite(look.pants, pose.legs, a.sex, look.skin, view === "side" ? "side" : "vert"),
          ax, ay, drawSz, drawSz);
      if (a.pack) {
        for (const sl of a.pack) {
          if (sl && sl.haul) { putLayer(agentPackSprite(sl.item), ax, ay + 3 * k, 8 * k, 8 * k); break; }
        }
      }
      putLayer(agentBodySprite(top, pose.key, a.sex, view), ax, ay, drawSz, drawSz);
      const headSpr = pose.key === "sleep"
        ? agentHeadLieSprite(look.skin, isElder ? "#dfe5ef" : look.hairC)
        : agentHeadSprite(look.skin,
            (a.sex === "f" ? HAIR_STYLES_F : HAIR_STYLES_M)[look.hairStyle] || "short",
            look.hairC, a.sex, a.native, view, isElder);
      putLayer(headSpr, ax, ay, drawSz, drawSz);
      if (flip) ctx.restore();
    }

    if (pose.fishing && s >= 8 && a.task && a.task.fishX !== undefined) {
      const hx = view === "side" ? px + wob + (flip ? -4 : 4) * k : px + wob;
      const wx = ox + (a.task.fishX + 0.5) * s, wy = oy + (a.task.fishY + 0.5) * s;
      const by = wy - 2 + Math.sin(world.time * 2.5) * 1.5;
      ctx.strokeStyle = "#5c4426";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, py - 0.3 * s); ctx.lineTo(wx, by); ctx.stroke();
      ctx.fillStyle = "#d9483b"; ctx.fillRect(wx - 1, by - 2, 2, 2);
      ctx.fillStyle = "#f0ead8"; ctx.fillRect(wx - 1, by, 2, 1);
    }

    if (a.state === "work") {
      const k2 = (a.phase * 2.2) % 1;
      ctx.fillStyle = `rgba(255,255,255,${(0.9 - k2 * 0.9).toFixed(2)})`;
      ctx.fillRect(px - r * 0.4, py - s * 0.5 - k2 * r * 1.2, r * 0.8, r * 0.5);
    } else if (a.state === "eat") {
      ctx.fillStyle = "#fff3b0";
      ctx.beginPath(); ctx.arc(px + r * 1.5, py - s * 0.25, r * 0.42, 0, 7); ctx.fill();
    } else if (a.state === "sleep" && s >= 10) {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.font = `${Math.max(7, s * 0.45)}px sans-serif`;
      ctx.fillText("z", px + r * 0.8, py - 0.7 * s);
    }
    if (a.depressed && s >= 8) {
      ctx.fillStyle = "rgba(118,128,148,0.9)";
      ctx.font = `${Math.max(7, s * 0.42)}px sans-serif`;
      ctx.fillText("☁", px + r * 1.1, py - 0.85 * s);
    } else if (s >= 14 && a.state !== "sleep") {
      // 居民生活微表情气泡（v0.9.0：挚友同行心形 / 游乐余韵金星 / 篝火夜话暖光，克制像素点阵）
      const mBob = Math.sin(waveT * 3 + (a.id || 0)) * s * 0.04;
      const mx = px + r * 1.05, my = py - 0.78 * s + mBob;
      const u = Math.max(1.2, s * 0.065);
      if (a.friendNear) {
        ctx.fillStyle = "rgba(255,124,146,0.88)";
        ctx.fillRect(mx - u, my, u, u);
        ctx.fillRect(mx + u * 0.4, my, u, u);
        ctx.fillRect(mx - u * 0.5, my + u * 0.9, u * 1.4, u);
      } else if ((a.cheerT || 0) > 0) {
        ctx.fillStyle = "rgba(255,220,108,0.86)";
        ctx.fillRect(mx, my, u * 1.2, u * 1.2);
        ctx.fillRect(mx + u * 1.1, my - u * 0.9, u, u);
      } else if (a.bonfireNear && night > 0.25) {
        ctx.fillStyle = "rgba(255,176,84,0.85)";
        ctx.fillRect(mx, my, u * 1.2, u * 1.2);
      } else if ((a.skill || 0) >= 0.75 && a.state === "work") {
        ctx.fillStyle = "rgba(255,224,112,0.92)";
        ctx.fillRect(mx, my, u * 1.3, u * 1.3);
        ctx.fillRect(mx + u * 0.3, my - u, u * 0.7, u);
      } else if (a.academyNear && (a.age < 20 || a.state === "idle")) {
        ctx.fillStyle = "rgba(156,220,255,0.86)";
        ctx.fillRect(mx, my, u * 1.4, u * 1.1);
      } else if (a.hotspringNear) {
        ctx.fillStyle = "rgba(134,236,232,0.88)";
        ctx.fillRect(mx, my, u * 1.2, u * 1.2);
        ctx.fillRect(mx + u * 0.8, my - u * 0.9, u * 0.9, u * 0.9);
      } else if (a.marketNear) {
        ctx.fillStyle = "rgba(255,206,104,0.88)";
        ctx.fillRect(mx, my, u * 1.2, u * 1.2);
        ctx.fillRect(mx + u * 0.85, my - u * 0.75, u * 0.9, u * 0.9);
      }
    }
  }

  // 四季环境氛围微粒（v0.9.0：春花瓣 / 夏夜萤火虫 / 秋枫叶 / 冬微霜，waveT 驱动零 rand）
  if (s >= 8) {
    if (curSeason === "spring") {
      for (let i = 0; i < 16; i++) {
        const hA = hash2(i + 101, 841), hB = hash2(i + 101, 842), hC = hash2(i + 101, 843);
        const ppx = ((hA * (cw + 40) + waveT * (9 + hB * 10)) % (cw + 40)) - 20;
        const ppy = ((hC * (ch + 40) + waveT * (11 + hA * 9) + Math.sin(waveT * 1.4 + i) * 14) % (ch + 40)) - 20;
        const al = 0.28 + 0.22 * Math.sin(waveT * 1.8 + i * 1.7);
        ctx.fillStyle = i % 2 === 0 ? `rgba(255,192,212,${al.toFixed(2)})` : `rgba(255,240,246,${al.toFixed(2)})`;
        ctx.fillRect(ppx, ppy, 2.2, 1.8);
      }
    } else if (curSeason === "autumn") {
      for (let i = 0; i < 16; i++) {
        const hA = hash2(i + 151, 851), hB = hash2(i + 151, 852), hC = hash2(i + 151, 853);
        const ppx = ((hA * (cw + 40) + waveT * (12 + hB * 14)) % (cw + 40)) - 20;
        const ppy = ((hC * (ch + 40) + waveT * (14 + hA * 12) + Math.sin(waveT * 1.6 + i * 2) * 16) % (ch + 40)) - 20;
        const al = 0.32 + 0.24 * Math.sin(waveT * 1.5 + i * 1.3);
        ctx.fillStyle = i % 2 === 0 ? `rgba(232,126,48,${al.toFixed(2)})` : `rgba(204,76,44,${al.toFixed(2)})`;
        ctx.fillRect(ppx, ppy, 2.4, 2.0);
      }
    } else if (curSeason === "winter") {
      for (let i = 0; i < 14; i++) {
        const hA = hash2(i + 191, 861), hB = hash2(i + 191, 862), hC = hash2(i + 191, 863);
        const ppx = ((hA * (cw + 40) + Math.sin(waveT * 0.8 + i * 1.9) * 16) % (cw + 40) + (cw + 40)) % (cw + 40) - 20;
        const ppy = ((hC * (ch + 40) + waveT * (10 + hB * 12)) % (ch + 40)) - 20;
        ctx.fillStyle = `rgba(234,244,255,${(0.24 + hA * 0.22).toFixed(2)})`;
        ctx.fillRect(ppx, ppy, 1.6, 1.6);
      }
    }
  }

  // 气候粒子（v0.6.15 带内飘雪/浮尘；v0.6.16 带范围跟随噪声边界）
  if (typeof climateAt === "function") {
    const hasIt = typeof climateIntensity === "function";
    let sn0 = Infinity, sn1 = -Infinity, dr0 = Infinity, dr1 = -Infinity;
    const stepY = hasIt ? 4 : Math.max(1, ((y1 - y0) / 40) | 0);
    for (let yy = y0; yy <= y1; yy += stepY) {
      if (hasIt && !(climateIntensity(x0, yy) > 0)) continue;
      const cl = climateAt(x0, yy);
      if (cl === "snow") { if (yy < sn0) sn0 = yy; if (yy > sn1) sn1 = yy; }
      else if (cl === "drought") { if (yy < dr0) dr0 = yy; if (yy > dr1) dr1 = yy; }
    }
    const bandOf = (a0, b0) => {
      if (a0 > b0) return null;
      const sy0 = oy + a0 * s, span = s * (b0 + 1 - a0);
      return span > 6 ? [sy0, span] : null;
    };
    const snowBand = bandOf(sn0, sn1), dustBand = bandOf(dr0, dr1);
    if (snowBand) {
      for (let i = 0; i < 30; i++) {
        const hA = hash2(i + 31, 921), hB = hash2(i + 31, 922), hC = hash2(i + 31, 923);
        const span = snowBand[1];
        const ppy = snowBand[0] + ((hC * span + waveT * (14 + hB * 22)) % span);
        const ppx = hA * (cw + 40) - 20 + Math.sin(waveT * (0.5 + hB) + i * 2.4) * 12;
        ctx.fillStyle = `rgba(246,250,255,${(0.4 + hA * 0.4).toFixed(2)})`;
        const sz = 1 + hB * 1.4;
        ctx.fillRect(ppx, ppy, sz, sz);
      }
    }
    if (dustBand) {
      for (let i = 0; i < 15; i++) {
        const hA = hash2(i + 67, 931), hB = hash2(i + 67, 932), hC = hash2(i + 67, 933);
        const ppx = ((hA * (cw + 40) + waveT * (5 + hB * 9)) % (cw + 40)) - 20;
        const ppy = dustBand[0] + Math.min(dustBand[1] - 2,
          hC * dustBand[1] + Math.sin(waveT * 0.7 + i * 1.7) * 8);
        const al = 0.16 + 0.14 * (0.5 + 0.5 * Math.sin(waveT * 1.2 + i * 1.3));
        ctx.fillStyle = `rgba(226,190,122,${al.toFixed(2)})`;
        ctx.fillRect(ppx, ppy, 1.6, 1.6);
      }
    }
  }

  // 昼间暖阳天光、流云投影与远景云絮（v0.11.0：全部走渐变 fillRect，零 rand、零额外 arc）
  if (night < 0.55) {
    const dayK = (1 - night / 0.55) * (world.storm ? 0.25 : world.rain ? 0.35 : 1);
    const sunX = cw * (0.12 + Math.min(1, Math.max(0, (tod - 0.18) / 0.64)) * 0.76);
    const sg = ctx.createRadialGradient && ctx.createRadialGradient(sunX, ch * 0.06, 10, sunX, ch * 0.06, Math.max(cw, ch) * 0.62);
    if (sg) {
      sg.addColorStop(0, `rgba(255,238,186,${(0.11 * dayK).toFixed(3)})`);
      sg.addColorStop(0.5, `rgba(255,220,152,${(0.04 * dayK).toFixed(3)})`);
      sg.addColorStop(1, "rgba(255,210,140,0)");
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, cw, ch);
    }
    for (let ci = 0; ci < 3; ci++) {
      const hA = hash2(ci + 311, 981), hB = hash2(ci + 311, 982);
      const cr = Math.max(cw, ch) * (0.16 + hB * 0.1);
      const cx2 = ((hA * (cw + cr * 2) + waveT * (7 + ci * 2.5) - camera.x * s * 0.12) % (cw + cr * 2) + (cw + cr * 2)) % (cw + cr * 2) - cr;
      const cy2 = ((hB * (ch + cr * 1.4) + waveT * (2.2 + ci) - camera.y * s * 0.12) % (ch + cr * 1.4) + (ch + cr * 1.4)) % (ch + cr * 1.4) - cr * 0.7;
      const cg = ctx.createRadialGradient && ctx.createRadialGradient(cx2 + cr * 0.18, cy2 + cr * 0.22, cr * 0.1, cx2 + cr * 0.18, cy2 + cr * 0.22, cr);
      if (cg) {
        cg.addColorStop(0, `rgba(10,24,46,${(0.075 * dayK).toFixed(3)})`);
        cg.addColorStop(1, "rgba(10,24,46,0)");
        ctx.fillStyle = cg;
        ctx.fillRect(cx2 - cr, cy2 - cr, cr * 2.2, cr * 2.2);
      }
      if (s <= 22 && !world.rain) {
        const wg = ctx.createRadialGradient && ctx.createRadialGradient(cx2, cy2, cr * 0.06, cx2, cy2, cr * 0.78);
        if (wg) {
          wg.addColorStop(0, `rgba(255,253,246,${(0.13 * dayK).toFixed(3)})`);
          wg.addColorStop(0.55, `rgba(244,248,255,${(0.055 * dayK).toFixed(3)})`);
          wg.addColorStop(1, "rgba(244,248,255,0)");
          ctx.fillStyle = wg;
          ctx.fillRect(cx2 - cr, cy2 - cr, cr * 2, cr * 2);
        }
      }
    }
  }

  // 新海诚式方向性晨昏霞光 + 深海蓝夜幕 + 灯火水面倒影 + 灯塔探照光锥 + 夏夜萤火虫
  if (twilight > 0) {
    ctx.fillStyle = `rgba(238,138,76,${(twilight * 0.045).toFixed(3)})`;
    ctx.fillRect(0, 0, cw, ch);
    const tg = ctx.createLinearGradient ? ctx.createLinearGradient(isDawn ? cw : 0, ch * 0.85, isDawn ? 0 : cw, ch * 0.12) : null;
    if (tg) {
      tg.addColorStop(0, `rgba(255,142,78,${(twilight * 0.14).toFixed(3)})`);
      tg.addColorStop(0.5, `rgba(226,118,116,${(twilight * 0.075).toFixed(3)})`);
      tg.addColorStop(1, `rgba(82,74,158,${(twilight * 0.095).toFixed(3)})`);
      ctx.fillStyle = tg;
      ctx.fillRect(0, 0, cw, ch);
    }
  }
  if (night > 0) {
    ctx.fillStyle = `rgba(10,17,46,${(night * 0.44).toFixed(3)})`;
    ctx.fillRect(0, 0, cw, ch);
    if (_nightGlows.length > 0) {
      const kGlow = Math.min(1, Math.max(0, (night - 0.22) / 0.5));
      for (let gi = 0; gi < _nightGlows.length; gi += 4) {
        const gx = _nightGlows[gi], gy = _nightGlows[gi + 1], gr = _nightGlows[gi + 2], gKind = _nightGlows[gi + 3];
        const g = ctx.createRadialGradient(gx, gy, gr * 0.07, gx, gy, gr);
        if (gKind === 1) {
          g.addColorStop(0, `rgba(165,212,255,${(0.30 * kGlow).toFixed(3)})`);
          g.addColorStop(1, "rgba(165,212,255,0)");
        } else if (gKind === 2) {
          const fl = 0.9 + 0.12 * Math.sin(waveT * 7.5 + gx * 0.1);
          g.addColorStop(0, `rgba(255,174,82,${(0.40 * kGlow * fl).toFixed(3)})`);
          g.addColorStop(0.5, `rgba(244,124,52,${(0.16 * kGlow * fl).toFixed(3)})`);
          g.addColorStop(1, "rgba(240,110,40,0)");
        } else {
          g.addColorStop(0, `rgba(255,214,128,${(0.27 * kGlow).toFixed(3)})`);
          g.addColorStop(1, "rgba(255,184,84,0)");
        }
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(gx, gy, gr, 0, 7); ctx.fill();
        // 临海灯火与跨海桥灯的水面波光倒影（v0.11.0）
        if (s >= 10) {
          const wx = Math.floor((gx - ox) / s), wy = Math.floor((gy - oy) / s) + 1;
          const wt = tileAt(wx, wy);
          if (wt === T.WATER || wt === T.DEEP) {
            for (let ri = 0; ri < 3; ri++) {
              const rw = Math.max(2, s * (0.28 - ri * 0.06));
              const rx = gx - rw * 0.5 + Math.sin(waveT * 3.4 + ri * 1.9 + wx) * s * 0.08;
              const ry = oy + wy * s + s * (0.14 + ri * 0.24);
              ctx.fillStyle = gKind === 1
                ? `rgba(165,216,255,${((0.22 - ri * 0.05) * kGlow).toFixed(3)})`
                : `rgba(255,212,122,${((0.26 - ri * 0.06) * kGlow).toFixed(3)})`;
              ctx.fillRect(rx, ry, rw, Math.max(1.2, s * 0.07));
            }
          }
        }
      }
    }
    if (_lighthouseBeams.length > 0) {
      const bK = Math.min(1, (night - 0.18) / 0.5);
      for (let li = 0; li < _lighthouseBeams.length; li += 4) {
        const lx = _lighthouseBeams[li], ly = _lighthouseBeams[li + 1];
        const ls = _lighthouseBeams[li + 2], lh = _lighthouseBeams[li + 3];
        const bAng = waveT * 0.82 + lh * 6.2832;
        const bLen = ls * 7.8;
        const lg = ctx.createRadialGradient(lx, ly, ls * 0.15, lx, ly, bLen);
        lg.addColorStop(0, `rgba(255,246,192,${(0.36 * bK).toFixed(3)})`);
        lg.addColorStop(0.45, `rgba(255,232,152,${(0.15 * bK).toFixed(3)})`);
        lg.addColorStop(1, "rgba(255,224,130,0)");
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.arc(lx, ly, bLen, bAng - 0.22, bAng + 0.22);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (curSeason === "summer" && night > 0.22 && s >= 8) {
      const fK = Math.min(1, (night - 0.22) / 0.45);
      for (let i = 0; i < 20; i++) {
        const hA = hash2(i + 221, 871), hB = hash2(i + 221, 872), hC = hash2(i + 221, 873);
        const ppx = ((hA * cw + Math.sin(waveT * (0.7 + hB * 0.6) + i * 2.1) * 28) % cw + cw) % cw;
        const ppy = ((hC * ch + Math.cos(waveT * (0.6 + hA * 0.5) + i * 1.7) * 22) % ch + ch) % ch;
        const glow = 0.5 + 0.5 * Math.sin(waveT * (2.6 + hB * 2.2) + hC * 12);
        const al = fK * glow * 0.82;
        if (al < 0.08) continue;
        ctx.fillStyle = `rgba(212,255,122,${al.toFixed(2)})`;
        ctx.fillRect(ppx, ppy, 2.1, 2.1);
      }
    }
  }

  // 沙盘微缩镜头柔焦暗角（v0.11.0：聚焦视口中央岛群）
  {
    const vg = ctx.createRadialGradient && ctx.createRadialGradient(cw * 0.5, ch * 0.5, Math.min(cw, ch) * 0.36, cw * 0.5, ch * 0.5, Math.hypot(cw, ch) * 0.56);
    if (vg) {
      vg.addColorStop(0, "rgba(5,9,20,0)");
      vg.addColorStop(1, `rgba(4,8,18,${(0.18 + night * 0.14).toFixed(3)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, cw, ch);
    }
  }

  // 天象叠加层（v0.6.14/15 + v0.10.0）：台风 + 流星 + 甘霖 + 祈福孔明灯
  drawSkyEvents();
}
