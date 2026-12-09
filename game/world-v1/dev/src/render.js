"use strict";
// ============ 无格连续世界混合渲染引擎（连续标量地形分块缓存 + 矢量多边形田牧/渴望路径/跨海拱桥 + 精绘像素实体） ============

const UNIT_PX = 16;            // zoom=1 时每连续世界单位（米）对应的屏幕像素
const PATCH_UNITS = 16;        // 单个连续地形缓存块的边长（世界单位）
const PATCH_PX = 192;          // 单个缓存块的离屏高清分辨率（12px/unit，平滑有机海岸与等高线阶地）
const PATCH_PREVIEW_PX = 48;   // 超单帧配额时的即时无缝预览分辨率（绝不产生黑洞断层，后续帧自动升级高清）
const MAX_PATCH_CACHE = 768;   // 真 LRU 容量（覆盖 2.5K/4K 屏 0.42x 极广角 ~380 块视口，零循环驱逐）

const camera = {
  x: 0,
  y: 0.8,
  zoom: 1.85,
  follow: null,             // 跟随 Agent / Ship / Creature
};

function worldToScreen(wx, wy, vw, vh) {
  const s = UNIT_PX * camera.zoom;
  return {
    x: (wx - camera.x) * s + vw * 0.5,
    y: (wy - camera.y) * s + vh * 0.5,
  };
}

function screenToWorld(sx, sy, vw, vh) {
  const s = UNIT_PX * camera.zoom;
  return {
    x: camera.x + (sx - vw * 0.5) / s,
    y: camera.y + (sy - vh * 0.5) / s,
  };
}

// ---- 1. 透明底山岩与矿洞景物精灵（彻底去除旧方块底色，贴合任意连续坡地） ----
function rockPropSprite(isCave, v) {
  const vv = (v || 0) & 3;
  return sprGet(`v1Rock:${isCave ? 1 : 0}:${vv}`, () => {
    const { cv, g } = sprCtx(16, 16);
    if (isCave) {
      stampArt(g, CAVE_ROWS, CAVE_PAL, 1.0);
    } else {
      let rows = vv < 2 ? MTN_SNOW : MTN_BARE;
      if (vv & 1) rows = mirrorRows(rows);
      // 去掉最底部铺满整行的草边字符 'g'，保持自然不规则岩石底缘
      const clean = rows.map((r, idx) => idx >= 13 ? r.replace(/g/g, ".") : r);
      stampArt(g, clean, MTN_PAL, V_BRIGHT[vv]);
    }
    return cv;
  });
}

// ---- 2. 连续地形标量场分块离屏光栅缓存（脏区局部渐进刷新 + 1px 外扩无缝护边 + 真 LRU 768 块） ----
const _patchCache = new Map();
let _patchEpoch = -1;
let _patchSeason = "";

function invalidateTerrainPatches() {
  _patchCache.clear();
  _patchEpoch = world.terrainEpoch || 0;
  _patchSeason = seasonOf(world.time);
  if (world.dirtyRects) world.dirtyRects.length = 0;
}

function _markAllPatchesDirty() {
  for (const entry of _patchCache.values()) {
    entry.dirty = true;
  }
}

function _consumeTerrainDirtyRects() {
  const rects = world.dirtyRects;
  if (!rects || !rects.length) return;
  const pad = PATCH_UNITS / PATCH_PREVIEW_PX + 0.5;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    const x0 = Math.floor((r.minX - pad) / PATCH_UNITS);
    const x1 = Math.floor((r.maxX + pad) / PATCH_UNITS);
    const y0 = Math.floor((r.minY - pad) / PATCH_UNITS);
    const y1 = Math.floor((r.maxY + pad) / PATCH_UNITS);
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const entry = _patchCache.get(px + "," + py);
        if (entry) entry.dirty = true;
      }
    }
  }
  rects.length = 0;
}

function _lerpByte(a, b, t) {
  return (a + (b - a) * (t < 0 ? 0 : t > 1 ? 1 : t)) | 0;
}

function _evalBaseLandSeaRGB(wx, wy, e0, e, season) {
  // 1) 深渊远洋 -> 浅海珊瑚礁湖
  if (e < ELEV.DEEP_MAX) {
    const t = Math.max(0, Math.min(1, (e - 0.10) / (ELEV.DEEP_MAX - 0.10)));
    return [_lerpByte(13, 24, t), _lerpByte(44, 84, t), _lerpByte(78, 136, t)];
  }
  if (e < ELEV.WATER_MAX) {
    const t = (e - ELEV.DEEP_MAX) / (ELEV.WATER_MAX - ELEV.DEEP_MAX);
    if (e >= ELEV.WATER_MAX - 0.0095) {
      // 若处于河流入海口河槽内，不画海岸断浪白线，令河海无缝交融
      const rfMouth = typeof riverFieldAt === "function" ? riverFieldAt(wx, wy) : null;
      if (!rfMouth || rfMouth.u > 1.08) {
        const foam = (e - (ELEV.WATER_MAX - 0.0095)) / 0.0095;
        return [_lerpByte(62, 224, foam), _lerpByte(170, 248, foam), _lerpByte(196, 252, foam)];
      }
    }
    return [_lerpByte(26, 56, t), _lerpByte(98, 168, t), _lerpByte(156, 188, t)];
  }

  // 2) 潮湿滩涂暗缘 -> 暖金弧形沙滩
  if (e < ELEV.SAND_MAX) {
    const t = (e - ELEV.WATER_MAX) / (ELEV.SAND_MAX - ELEV.WATER_MAX);
    if (t < 0.24) {
      const u = t / 0.24;
      return [_lerpByte(178, 214, u), _lerpByte(154, 188, u), _lerpByte(106, 134, u)];
    }
    const grain = ((hash2(Math.floor(wx * 36), Math.floor(wy * 36)) - 0.5) * 14) | 0;
    return [
      Math.min(255, _lerpByte(216, 236, t) + grain),
      Math.min(255, _lerpByte(192, 214, t) + grain),
      Math.min(255, _lerpByte(138, 162, t) + grain),
    ];
  }

  // 3) 吉卜力等高线阶地芳草甸
  if (e < ELEV.MEADOW_MAX) {
    const t = (e - ELEV.SAND_MAX) / (ELEV.MEADOW_MAX - ELEV.SAND_MAX);
    const m = moistureAt(wx, wy);
    const band = Math.floor(t * 4.2);
    const bandFrac = (t * 4.2) - band;
    const contourRim = bandFrac < 0.07 && band > 0 ? -7 : 0;

    let r = _lerpByte(96, 78, m) + band * 3;
    let g = _lerpByte(162, 148, m) + (2 - Math.abs(band - 1)) * 4;
    let b = _lerpByte(78, 72, m);

    if (season === "spring") { r -= 3; g += 9; b += 2; }
    else if (season === "autumn") { r += 18; g -= 4; b -= 6; }
    else if (season === "winter") { r += 14; g += 10; b += 18; }

    const fl = hash2(Math.floor(wx * 19), Math.floor(wy * 19));
    if (season === "spring" && fl > 0.986) return [246, 214, 118];
    if (season === "spring" && fl < 0.010) return [242, 152, 178];

    const tex = ((hash2(Math.floor(wx * 29), Math.floor(wy * 31)) - 0.5) * 10) | 0;
    return [
      Math.max(0, Math.min(255, r + contourRim + tex)),
      Math.max(0, Math.min(255, g + contourRim + tex)),
      Math.max(0, Math.min(255, b + contourRim + tex)),
    ];
  }

  // 4) 苍翠山麓岩坡 -> 皑皑雪峰山脊
  const eps = 0.35;
  const shadeSlope = (rawElevationAt(wx - eps, wy - eps) - rawElevationAt(wx + eps, wy + eps)) * 240;
  const lit = Math.max(-28, Math.min(30, shadeSlope | 0));

  if (e < ELEV.FOOTHILL_MAX) {
    const t = (e - ELEV.MEADOW_MAX) / (ELEV.FOOTHILL_MAX - ELEV.MEADOW_MAX);
    return [
      Math.max(0, Math.min(255, _lerpByte(96, 116, t) + lit)),
      Math.max(0, Math.min(255, _lerpByte(124, 126, t) + lit)),
      Math.max(0, Math.min(255, _lerpByte(92, 138, t) + lit)),
    ];
  }

  const t = Math.min(1, (e - ELEV.FOOTHILL_MAX + (e - e0) * 1.4) / 0.12);
  const rockR = _lerpByte(116, 154, t) + lit;
  const rockG = _lerpByte(126, 164, t) + lit;
  const rockB = _lerpByte(138, 178, t) + lit;
  const snowStart = season === "winter" ? 0.22 : 0.50;
  if (t > snowStart) {
    const sk = Math.min(1, (t - snowStart) / 0.26);
    return [
      Math.max(0, Math.min(255, _lerpByte(rockR, 236 + (lit >> 1), sk))),
      Math.max(0, Math.min(255, _lerpByte(rockG, 244 + (lit >> 1), sk))),
      Math.max(0, Math.min(255, _lerpByte(rockB, 252 + (lit >> 1), sk))),
    ];
  }
  return [
    Math.max(0, Math.min(255, rockR)),
    Math.max(0, Math.min(255, rockG)),
    Math.max(0, Math.min(255, rockB)),
  ];
}

function _evalTerrainPixelRGB(wx, wy, season) {
  const e0 = rawElevationAt(wx, wy);
  const micro = (hash2(Math.floor(wx * 22), Math.floor(wy * 22)) - 0.5) * 0.012;
  const e = e0 + micro;
  const base = _evalBaseLandSeaRGB(wx, wy, e0, e, season);

  // 5) 连续距离场自然河道像素级融合（山涧细泉 -> 翡翠深泓 -> 清浅卵石滩 -> 河海无缝交融，零圆头毛毛虫段！）
  if (e0 >= ELEV.WATER_MAX - 0.018 && typeof riverFieldAt === "function") {
    const rf = riverFieldAt(wx, wy);
    if (rf) {
      const bankJit = (hash2(Math.floor(wx * 26), Math.floor(wy * 26)) - 0.5) * 0.09;
      const u = rf.u + bankJit;
      const seaFade = e0 < ELEV.WATER_MAX + 0.022
        ? Math.max(0, Math.min(1, (ELEV.WATER_MAX + 0.022 - e0) / 0.038)) : 0;
      if (u <= 1.0) {
        const uu = Math.max(0, u);
        // 河心深碧苍青 -> 近岸清透浅碧
        let rr = _lerpByte(24, 64, uu * uu);
        let gg = _lerpByte(106, 162, uu);
        let bb = _lerpByte(136, 172, uu);
        // 极浅水缘透出河底卵石暖砂色，过渡温润自然
        if (uu > 0.74) {
          const edgeT = ((uu - 0.74) / 0.26) * 0.34;
          rr = _lerpByte(rr, base[0], edgeT);
          gg = _lerpByte(gg, base[1], edgeT);
          bb = _lerpByte(bb, base[2], edgeT);
        }
        // 入海口平滑融入浅海天青色
        if (seaFade > 0) {
          rr = _lerpByte(rr, 52, seaFade);
          gg = _lerpByte(gg, 164, seaFade);
          bb = _lerpByte(bb, 186, seaFade);
        }
        return [rr, gg, bb];
      } else if (rf.dist <= rf.width + 0.28 && e0 >= ELEV.SAND_MAX - 0.008) {
        // 河畔湿润苔草卵石微晕，不形成生硬描边外框
        const bk = Math.pow(1 - (rf.dist - rf.width) / 0.28, 1.5) * 0.34 * (1 - seaFade);
        return [
          _lerpByte(base[0], 92, bk),
          _lerpByte(base[1], 128, bk),
          _lerpByte(base[2], 84, bk),
        ];
      }
    }
  }
  return base;
}

// 带 1-texel 跨块连续外扩护边（(res+2)×(res+2)）烘焙：线性插值采样跨分块边界完全无缝
function _bakeTerrainPatch(pxIdx, pyIdx, season, res) {
  const R = res || PATCH_PX;
  const full = R + 2;
  const cv = document.createElement("canvas");
  cv.width = full;
  cv.height = full;
  const g = cv.getContext("2d");
  const wx0 = pxIdx * PATCH_UNITS;
  const wy0 = pyIdx * PATCH_UNITS;
  const step = PATCH_UNITS / R;

  if (typeof g.createImageData === "function" && typeof g.putImageData === "function") {
    const img = g.createImageData(full, full);
    const data = img.data;
    let p = 0;
    for (let py = -1; py <= R; py++) {
      const wy = wy0 + (py + 0.5) * step;
      const gy = pyIdx * R + py;
      for (let px = -1; px <= R; px++) {
        const wx = wx0 + (px + 0.5) * step;
        const rev = revealStrengthAt(wx, wy);
        if (rev <= 0.004) {
          const gx = pxIdx * R + px;
          const st = hash2(gx * 17, gy * 31);
          if (st > 0.9965) {
            data[p] = 175; data[p + 1] = 202; data[p + 2] = 240; data[p + 3] = 255;
          } else {
            data[p] = 8; data[p + 1] = 15; data[p + 2] = 28; data[p + 3] = 255;
          }
        } else {
          const rgb = _evalTerrainPixelRGB(wx, wy, season);
          if (rev >= 0.996) {
            data[p] = rgb[0]; data[p + 1] = rgb[1]; data[p + 2] = rgb[2]; data[p + 3] = 255;
          } else {
            data[p] = _lerpByte(8, rgb[0], rev);
            data[p + 1] = _lerpByte(15, rgb[1], rev);
            data[p + 2] = _lerpByte(28, rgb[2], rev);
            data[p + 3] = 255;
          }
        }
        p += 4;
      }
    }
    g.putImageData(img, 0, 0);
  } else {
    // 兼容无 ImageData 的轻量无头测试桩：采样块绘制
    const cell = 4;
    for (let py = 0; py < full; py += cell) {
      const wy = wy0 + (py - 1 + cell * 0.5) * step;
      for (let px = 0; px < full; px += cell) {
        const wx = wx0 + (px - 1 + cell * 0.5) * step;
        const rev = revealStrengthAt(wx, wy);
        if (rev <= 0.004) {
          g.fillStyle = "#080f1c";
        } else {
          const rgb = _evalTerrainPixelRGB(wx, wy, season);
          const r = _lerpByte(8, rgb[0], rev), gg = _lerpByte(15, rgb[1], rev), b = _lerpByte(28, rgb[2], rev);
          g.fillStyle = `rgb(${r},${gg},${b})`;
        }
        g.fillRect(px, py, cell, cell);
      }
    }
  }
  return cv;
}

function _getTerrainPatch(pxIdx, pyIdx, season, budgetObj) {
  const key = pxIdx + "," + pyIdx;
  let entry = _patchCache.get(key);
  if (entry) {
    // 真 LRU 续命：命中移至尾部
    _patchCache.delete(key);
    if (!entry.dirty) {
      _patchCache.set(key, entry);
      return entry;
    }
    if (!budgetObj || budgetObj.left > 0) {
      if (budgetObj) budgetObj.left--;
      entry = { cv: _bakeTerrainPatch(pxIdx, pyIdx, season, PATCH_PX), res: PATCH_PX, dirty: false };
    }
    // Stale-While-Revalidate：若本帧高清配额已满，继续保留旧块画面，绝不返回空洞
    _patchCache.set(key, entry);
    return entry;
  }

  let res = PATCH_PX;
  let dirty = false;
  if (budgetObj && budgetObj.left <= 0) {
    // 超出单帧高清烘焙配额时，即时生成 48px 轻量连续预览块（开销仅 1/16），彻底消灭水平黑带切割
    res = PATCH_PREVIEW_PX;
    dirty = true;
  } else if (budgetObj) {
    budgetObj.left--;
  }

  while (_patchCache.size >= MAX_PATCH_CACHE) {
    const oldestKey = _patchCache.keys().next().value;
    _patchCache.delete(oldestKey);
  }
  entry = { cv: _bakeTerrainPatch(pxIdx, pyIdx, season, res), res, dirty };
  _patchCache.set(key, entry);
  return entry;
}

// ---- 3. 连续水系层：海面动态波光、Catmull-Rom 蛇曲河流与椭球荷塘 ----
function _drawRiversAndPonds(ctx, vw, vh, scale, animT) {
  // 1) 海面微澜闪光与珊瑚暗礁
  const tl = screenToWorld(0, 0, vw, vh);
  const br = screenToWorld(vw, vh, vw, vh);
  const gx0 = Math.floor(tl.x / 3) * 3, gx1 = Math.ceil(br.x / 3) * 3;
  const gy0 = Math.floor(tl.y / 3) * 3, gy1 = Math.ceil(br.y / 3) * 3;

  ctx.lineWidth = Math.max(1, scale * 0.07);
  for (let gy = gy0; gy <= gy1; gy += 3) {
    for (let gx = gx0; gx <= gx1; gx += 3) {
      const h = hash2(gx * 17, gy * 31);
      const wx = gx + (h - 0.5) * 2.2;
      const wy = gy + (hash2(gx * 43, gy * 13) - 0.5) * 2.2;
      if (!isRevealed(wx, wy)) continue;
      const e = rawElevationAt(wx, wy);
      if (e >= ELEV.WATER_MAX) continue;
      const sp = worldToScreen(wx, wy, vw, vh);
      if (e >= ELEV.DEEP_MAX && h < 0.14 && scale >= 14) {
        const rf = reefSprite((gx + gy) & 3);
        ctx.drawImage(rf, sp.x - scale * 0.5, sp.y - scale * 0.5, scale, scale);
      }
      const shimmer = Math.sin(animT * 2.4 + h * 18);
      if (shimmer > 0.25) {
        ctx.strokeStyle = e < ELEV.DEEP_MAX ? "rgba(110,176,232,0.34)" : "rgba(226,250,255,0.52)";
        const wLen = scale * (0.25 + shimmer * 0.22);
        ctx.beginPath();
        ctx.moveTo(sp.x - wLen * 0.5, sp.y);
        ctx.lineTo(sp.x + wLen * 0.5, sp.y);
        ctx.stroke();
      }
    }
  }

  // 2) 连续自然河道顺流微光丝（河水本体已无缝烘焙入连续地形标量场，此处仅叠轻柔纵向流水波光，零圆头节段！）
  if (scale >= 9) {
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(222, 250, 255, 0.32)";
    ctx.lineWidth = Math.max(0.85, scale * 0.045);
    const flowShift = (animT * 2.2) % 7;
    for (let i = 0; i < world.rivers.length; i++) {
      const rv = world.rivers[i];
      if (rv.maxX < tl.x - 2 || rv.minX > br.x + 2 || rv.maxY < tl.y - 2 || rv.minY > br.y + 2) continue;
      const sp = rv.spline;
      if (!sp || sp.length < 5) continue;
      for (let j = 3; j < sp.length - 3; j += 7) {
        const idx = Math.min(sp.length - 3, Math.floor(j + flowShift));
        const a = sp[idx], b = sp[idx + 2];
        if (!isRevealed(a.x, a.y) || rawElevationAt(a.x, a.y) < ELEV.WATER_MAX + 0.012) continue;
        const pA = worldToScreen(a.x, a.y, vw, vh), pB = worldToScreen(b.x, b.y, vw, vh);
        ctx.beginPath();
        ctx.moveTo(pA.x, pA.y);
        ctx.lineTo(pA.x + (pB.x - pA.x) * 0.55, pA.y + (pB.y - pA.y) * 0.55);
        ctx.stroke();
      }
    }
  }

  // 3) 人工引水椭球荷塘
  for (let i = 0; i < world.ponds.length; i++) {
    const pd = world.ponds[i];
    if (!isRevealed(pd.x, pd.y)) continue;
    const c = worldToScreen(pd.x, pd.y, vw, vh);
    const rx = pd.rx * scale, ry = pd.ry * scale;
    if (c.x + rx < -20 || c.x - rx > vw + 20 || c.y + ry < -20 || c.y - ry > vh + 20) continue;

    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(pd.rot || 0);
    // 鹅卵石塘岸
    ctx.fillStyle = "#6e826c";
    ctx.beginPath(); ctx.ellipse(0, 0, rx + scale * 0.16, ry + scale * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    // 翡翠塘水双层渐变
    ctx.fillStyle = "#297362";
    ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#39917c";
    ctx.beginPath(); ctx.ellipse(-rx * 0.08, -ry * 0.08, rx * 0.76, ry * 0.74, 0, 0, Math.PI * 2); ctx.fill();
    // 荷叶与粉荷花
    ctx.fillStyle = "#52ad58";
    ctx.beginPath(); ctx.arc(-rx * 0.34, -ry * 0.18, Math.max(2, scale * 0.16), 0, Math.PI * 1.85); ctx.fill();
    ctx.beginPath(); ctx.arc(rx * 0.28, ry * 0.24, Math.max(1.8, scale * 0.13), 0.4, Math.PI * 2.2); ctx.fill();
    ctx.fillStyle = "#f9b4cc";
    ctx.beginPath(); ctx.arc(-rx * 0.28, -ry * 0.24, Math.max(1.3, scale * 0.08), 0, Math.PI * 2); ctx.fill();
    // 涟漪光丝
    ctx.strokeStyle = "rgba(220,252,245,0.55)";
    ctx.lineWidth = Math.max(1, scale * 0.06);
    const rip = 0.25 + 0.12 * Math.sin(animT * 2 + pd.id);
    ctx.beginPath(); ctx.ellipse(rx * 0.1, -ry * 0.05, rx * rip, ry * rip, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

// ---- 4. 不规则有机多边形农田（等高线斜向犁沟 clip 裁剪）与多边形木栏牧场 ----
function _tracePolygonScreen(ctx, poly, vw, vh) {
  ctx.beginPath();
  for (let i = 0; i < poly.length; i++) {
    const p = worldToScreen(poly[i].x, poly[i].y, vw, vh);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

function _drawPolygonFarms(ctx, vw, vh, scale, animT) {
  for (let i = 0; i < world.farms.length; i++) {
    const f = world.farms[i];
    if (!isRevealed(f.cx, f.cy)) continue;
    const center = worldToScreen(f.cx, f.cy, vw, vh);
    const maxPx = (f.maxR || 3) * scale;
    if (center.x + maxPx < -20 || center.x - maxPx > vw + 20 || center.y + maxPx < -20 || center.y - maxPx > vh + 20) continue;

    // 1) 石砌田埂护边 + 肥沃耕土底色
    _tracePolygonScreen(ctx, f.poly, vw, vh);
    ctx.fillStyle = f.irrigated ? "#68472a" : "#7d5938";
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, scale * 0.16);
    ctx.strokeStyle = "#9c9482";
    ctx.stroke();

    // 2) 多边形裁剪：沿地形等高线切向 furrowAngle 绘制平行斜向垄沟与生长作物
    ctx.save();
    _tracePolygonScreen(ctx, f.poly, vw, vh);
    ctx.clip();
    ctx.translate(center.x, center.y);
    ctx.rotate(f.furrowAngle || 0);

    const span = maxPx * 1.25;
    const rowStep = Math.max(3.5, scale * 0.42);
    const sway = Math.sin(animT * 2.1 + f.id) * scale * 0.04;
    const mat = Math.max(0, Math.min(1, f.maturity || 0));

    for (let y = -span; y <= span; y += rowStep) {
      // 深色犁沟暗影与隆起垄背
      ctx.fillStyle = "rgba(52, 32, 16, 0.45)";
      ctx.fillRect(-span, y - rowStep * 0.22, span * 2, Math.max(1, rowStep * 0.22));
      ctx.fillStyle = "rgba(156, 112, 72, 0.36)";
      ctx.fillRect(-span, y, span * 2, Math.max(1, rowStep * 0.34));

      if (f.crop === "coffee") {
        // 浓绿咖啡灌木丛 + 累累朱红咖啡樱果
        const bushStep = Math.max(4, scale * 0.46);
        for (let x = -span; x <= span; x += bushStep) {
          const br = Math.max(1.6, scale * (0.14 + mat * 0.06));
          ctx.fillStyle = "#246332";
          ctx.beginPath(); ctx.arc(x + sway * 0.4, y + rowStep * 0.14, br, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#3f944b";
          ctx.beginPath(); ctx.arc(x - br * 0.2 + sway * 0.4, y + rowStep * 0.08, br * 0.65, 0, Math.PI * 2); ctx.fill();
          if (mat > 0.35) {
            ctx.fillStyle = mat > 0.72 ? "#e23b36" : "#fff6e6";
            ctx.fillRect(x + br * 0.1, y + rowStep * 0.05, Math.max(1.2, scale * 0.08), Math.max(1.2, scale * 0.08));
          }
        }
      } else {
        // 禾苗 -> 翠绿麦浪 -> 金黄饱满麦穗连续生长
        const cropCol = mat < 0.35 ? "#66b848" : mat < 0.75 ? "#88cf52" : "#ebc44c";
        const tipCol = mat < 0.55 ? "#a2e268" : "#ffe27a";
        ctx.strokeStyle = cropCol;
        ctx.lineWidth = Math.max(1.2, scale * (0.10 + mat * 0.08));
        ctx.beginPath();
        ctx.moveTo(-span, y + rowStep * 0.14 + sway);
        ctx.lineTo(span, y + rowStep * 0.14 - sway);
        ctx.stroke();

        if (mat >= 0.4 && scale >= 12) {
          ctx.fillStyle = tipCol;
          const earStep = Math.max(4, scale * 0.36);
          for (let x = -span + ((y | 0) % 5); x <= span; x += earStep) {
            ctx.fillRect(x + sway, y + rowStep * 0.04, Math.max(1.3, scale * 0.09), Math.max(1.3, scale * 0.09));
          }
        }
      }
    }

    if (f.flash > 0) {
      ctx.fillStyle = `rgba(255, 232, 132, ${Math.min(0.45, f.flash * 0.6)})`;
      ctx.fillRect(-span, -span, span * 2, span * 2);
    }
    ctx.restore();

    // 田角界石点缀
    if (scale >= 13) {
      ctx.fillStyle = "#b8b0a0";
      for (let k = 0; k < f.poly.length; k += 2) {
        const vp = worldToScreen(f.poly[k].x, f.poly[k].y, vw, vh);
        ctx.beginPath();
        ctx.arc(vp.x, vp.y, Math.max(1.3, scale * 0.09), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function _drawPolygonPastures(ctx, vw, vh, scale) {
  for (let i = 0; i < world.pastures.length; i++) {
    const ps = world.pastures[i];
    if (!isRevealed(ps.cx, ps.cy)) continue;
    const center = worldToScreen(ps.cx, ps.cy, vw, vh);
    const maxPx = (ps.maxR || 3.5) * scale;
    if (center.x + maxPx < -25 || center.x - maxPx > vw + 25 || center.y + maxPx < -25 || center.y - maxPx > vh + 25) continue;

    // 丰茂牧草底垫
    _tracePolygonScreen(ctx, ps.poly, vw, vh);
    ctx.fillStyle = "rgba(148, 198, 86, 0.30)";
    ctx.fill();

    // 牧场内饮水木槽与金黄草垛
    const tx = center.x - scale * 0.45, ty = center.y - scale * 0.25;
    ctx.fillStyle = "#7a522c";
    ctx.fillRect(tx, ty, scale * 0.55, scale * 0.24);
    ctx.fillStyle = "#62cae6";
    ctx.fillRect(tx + scale * 0.06, ty + scale * 0.05, scale * 0.43, scale * 0.13);

    ctx.fillStyle = "#d9ad48";
    ctx.beginPath(); ctx.ellipse(center.x + scale * 0.45, center.y + scale * 0.3, scale * 0.28, scale * 0.20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f4cf6e";
    ctx.beginPath(); ctx.ellipse(center.x + scale * 0.42, center.y + scale * 0.25, scale * 0.19, scale * 0.12, 0, 0, Math.PI * 2); ctx.fill();

    // 沿多边形各边绘制双横木栅栏与立桩（gateIdx 留出敞开牧门）
    const n = ps.poly.length;
    for (let k = 0; k < n; k++) {
      const a = worldToScreen(ps.poly[k].x, ps.poly[k].y, vw, vh);
      const b = worldToScreen(ps.poly[(k + 1) % n].x, ps.poly[(k + 1) % n].y, vw, vh);

      if (k === ps.gateIdx) {
        // 半开斜撑原木牧门
        const gx = a.x + (b.x - a.x) * 0.62;
        const gy = a.y + (b.y - a.y) * 0.62 - scale * 0.18;
        ctx.strokeStyle = "#b5834c";
        ctx.lineWidth = Math.max(1.4, scale * 0.11);
        ctx.beginPath(); ctx.moveTo(a.x, a.y - scale * 0.16); ctx.lineTo(gx, gy); ctx.stroke();
      } else {
        // 栅栏草地投影
        ctx.strokeStyle = "rgba(32, 58, 28, 0.34)";
        ctx.lineWidth = Math.max(1.4, scale * 0.12);
        ctx.beginPath(); ctx.moveTo(a.x, a.y + scale * 0.05); ctx.lineTo(b.x, b.y + scale * 0.05); ctx.stroke();
        // 下横栏与上横栏
        ctx.strokeStyle = "#8c6134";
        ctx.lineWidth = Math.max(1.3, scale * 0.10);
        ctx.beginPath(); ctx.moveTo(a.x, a.y - scale * 0.10); ctx.lineTo(b.x, b.y - scale * 0.10); ctx.stroke();
        ctx.strokeStyle = "#b88750";
        ctx.beginPath(); ctx.moveTo(a.x, a.y - scale * 0.24); ctx.lineTo(b.x, b.y - scale * 0.24); ctx.stroke();
      }

      // 顶点原木立桩
      const pw = Math.max(2, scale * 0.15), ph = Math.max(3, scale * 0.34);
      ctx.fillStyle = "#664220";
      ctx.fillRect(a.x - pw * 0.5, a.y - ph + scale * 0.04, pw, ph);
      ctx.fillStyle = "#cfa068";
      ctx.fillRect(a.x - pw * 0.5, a.y - ph + scale * 0.04, pw, Math.max(1, scale * 0.07));
    }
  }
}

// ---- 5. 渴望路径（Desire Path）三级自然弯路网与任意 360° 跨海微弧木石拱桥 ----
function _drawDesirePathRoads(ctx, vw, vh, scale, isNight) {
  if (!world.roadEdges.length) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const curveCtrl = (ed, pA, pB) => {
    const dx = pB.x - pA.x, dy = pB.y - pA.y;
    const len = Math.hypot(dx, dy) || 1;
    const bow = (hash2(ed.a * 17, ed.b * 31) - 0.5) * Math.min(scale * 0.22, len * 0.10);
    return {
      cx: (pA.x + pB.x) * 0.5 - (dy / len) * bow,
      cy: (pA.y + pB.y) * 0.5 + (dx / len) * bow,
    };
  };

  // 第一遍：温润草土融合路肩（仅 Tier 2 村道与 Tier 3 青石主街）
  for (let i = 0; i < world.roadEdges.length; i++) {
    const ed = world.roadEdges[i];
    const tier = roadTierOf(ed.traffic);
    if (tier < 2 || !ed.nA || !ed.nB) continue;
    if (!isRevealed(ed.nA.x, ed.nA.y) && !isRevealed(ed.nB.x, ed.nB.y)) continue;
    const pA = worldToScreen(ed.nA.x, ed.nA.y, vw, vh);
    const pB = worldToScreen(ed.nB.x, ed.nB.y, vw, vh);
    if ((pA.x < -30 && pB.x < -30) || (pA.x > vw + 30 && pB.x > vw + 30) ||
        (pA.y < -30 && pB.y < -30) || (pA.y > vh + 30 && pB.y > vh + 30)) continue;
    const c = curveCtrl(ed, pA, pB);
    ctx.strokeStyle = tier === 3 ? "rgba(96, 92, 74, 0.70)" : "rgba(108, 102, 70, 0.42)";
    ctx.lineWidth = scale * (tier === 3 ? 0.37 : 0.26);
    ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.quadraticCurveTo(c.cx, c.cy, pB.x, pB.y); ctx.stroke();
  }

  // 第二遍：清爽层次路面主体 + 跨溪木栈小桥 + 青石街灯
  for (let i = 0; i < world.roadEdges.length; i++) {
    const ed = world.roadEdges[i];
    const tier = roadTierOf(ed.traffic);
    if (tier <= 0 || !ed.nA || !ed.nB) continue;
    if (!isRevealed(ed.nA.x, ed.nA.y) && !isRevealed(ed.nB.x, ed.nB.y)) continue;
    const pA = worldToScreen(ed.nA.x, ed.nA.y, vw, vh);
    const pB = worldToScreen(ed.nB.x, ed.nB.y, vw, vh);
    if ((pA.x < -30 && pB.x < -30) || (pA.x > vw + 30 && pB.x > vw + 30) ||
        (pA.y < -30 && pB.y < -30) || (pA.y > vh + 30 && pB.y > vh + 30)) continue;
    const c = curveCtrl(ed, pA, pB);
    ctx.strokeStyle = tier === 3 ? "#d8ccb4" : tier === 2 ? "#c5b088" : "rgba(154, 148, 102, 0.34)";
    ctx.lineWidth = scale * (tier === 3 ? 0.25 : tier === 2 ? 0.17 : 0.11);
    ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.quadraticCurveTo(c.cx, c.cy, pB.x, pB.y); ctx.stroke();

    // 道路跨山涧细流时自动绘制精致木栈小平桥（告别泥路直接悬浮压河！）
    if (ed.ford && scale >= 8) {
      const fp = worldToScreen(ed.ford.x, ed.ford.y, vw, vh);
      const blen = Math.min(1.05, Math.max(0.56, ed.ford.w * 1.95)) * scale;
      const bwid = scale * (tier === 3 ? 0.34 : 0.27);
      ctx.save();
      ctx.translate(fp.x, fp.y);
      ctx.rotate(ed.ford.ang || 0);
      ctx.fillStyle = "rgba(12, 30, 38, 0.30)";
      ctx.fillRect(-blen * 0.5, -bwid * 0.5 + scale * 0.07, blen, bwid);
      ctx.fillStyle = "#6b4724";
      ctx.fillRect(-blen * 0.5, -bwid * 0.55, blen, bwid * 1.10);
      ctx.fillStyle = "#c2925a";
      ctx.fillRect(-blen * 0.46, -bwid * 0.36, blen * 0.92, bwid * 0.72);
      ctx.restore();
    }

    if (tier === 3 && scale >= 13) {
      const mx = 0.25 * pA.x + 0.5 * c.cx + 0.25 * pB.x;
      const my = 0.25 * pA.y + 0.5 * c.cy + 0.25 * pB.y;
      ctx.fillStyle = "#ebe1cc";
      ctx.fillRect(mx - scale * 0.05, my - scale * 0.035, scale * 0.09, scale * 0.06);
      if (ed.lamp) {
        const dx = pB.x - pA.x, dy = pB.y - pA.y, dn = Math.hypot(dx, dy) || 1;
        const lx = mx - (dy / dn) * scale * 0.26;
        const ly = my + (dx / dn) * scale * 0.26;
        ctx.fillStyle = "#3f4654";
        ctx.fillRect(lx - 1, ly - scale * 0.34, Math.max(1.3, scale * 0.065), scale * 0.36);
        ctx.fillStyle = isNight ? "#ffe484" : "#8fa2b8";
        ctx.beginPath();
        ctx.arc(lx, ly - scale * 0.36, Math.max(1.5, scale * 0.085), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function _bridgeArcMid(br) {
  const mx = (br.x1 + br.x2) * 0.5, my = (br.y1 + br.y2) * 0.5;
  const dx = br.x2 - br.x1, dy = br.y2 - br.y1;
  const len = Math.hypot(dx, dy) || 1;
  // 向上微拱弧度（既有木石拱桥立体美感，又与直线行走碰撞走廊完全贴合）
  const arch = Math.min(0.55, len * 0.035);
  return { x: mx, y: my - arch };
}

function _drawFreeAngleBridges(ctx, vw, vh, scale, isNight) {
  for (let i = 0; i < world.bridges.length; i++) {
    const br = world.bridges[i];
    if (!isRevealed(br.x1, br.y1) && !isRevealed(br.x2, br.y2)) continue;
    const ratio = br.done ? 1.0 : Math.max(0.15, (br.progress || 0) / Math.max(1, br.need || 10));
    const ex = br.x1 + (br.x2 - br.x1) * ratio;
    const ey = br.y1 + (br.y2 - br.y1) * ratio;

    const p1 = worldToScreen(br.x1, br.y1, vw, vh);
    const p2 = worldToScreen(ex, ey, vw, vh);
    const midW = _bridgeArcMid({ x1: br.x1, y1: br.y1, x2: ex, y2: ey });
    const pm = worldToScreen(midW.x, midW.y, vw, vh);
    const wPx = (br.width || 1.35) * scale;

    ctx.save();
    ctx.lineCap = "butt";

    // 1) 海面桥影
    ctx.strokeStyle = "rgba(8, 24, 46, 0.36)";
    ctx.lineWidth = wPx * 0.95;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y + scale * 0.28);
    ctx.quadraticCurveTo(pm.x, pm.y + scale * 0.34, p2.x, p2.y + scale * 0.28);
    ctx.stroke();

    // 2) 水下石砌桥墩与浪花白环
    const pierCount = Math.max(2, Math.floor((br.length || 8) * ratio / 3.2));
    for (let k = 1; k < pierCount; k++) {
      const t = k / pierCount;
      const u = 1 - t;
      const qx = u * u * p1.x + 2 * u * t * pm.x + t * t * p2.x;
      const qy = u * u * p1.y + 2 * u * t * pm.y + t * t * p2.y;
      ctx.fillStyle = "rgba(220, 248, 255, 0.55)";
      ctx.beginPath(); ctx.ellipse(qx, qy + scale * 0.32, scale * 0.26, scale * 0.13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#6c7686";
      ctx.fillRect(qx - scale * 0.14, qy, scale * 0.28, scale * 0.32);
    }

    // 3) 两侧木石护栏底座 + 暖雪松拱桥桥面
    ctx.strokeStyle = "#5c3d1e";
    ctx.lineWidth = wPx;
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.quadraticCurveTo(pm.x, pm.y, p2.x, p2.y); ctx.stroke();

    ctx.strokeStyle = "#b5844e";
    ctx.lineWidth = Math.max(2, wPx * 0.72);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.quadraticCurveTo(pm.x, pm.y, p2.x, p2.y); ctx.stroke();

    // 4) 横向木栈板纹理与桥栏航标暖灯
    const steps = Math.max(4, Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y) / Math.max(4, scale * 0.28)));
    ctx.strokeStyle = "#8a6134";
    ctx.lineWidth = Math.max(1, scale * 0.06);
    for (let s = 1; s < steps; s++) {
      const t = s / steps, u = 1 - t;
      const qx = u * u * p1.x + 2 * u * t * pm.x + t * t * p2.x;
      const qy = u * u * p1.y + 2 * u * t * pm.y + t * t * p2.y;
      const tx = 2 * u * (pm.x - p1.x) + 2 * t * (p2.x - pm.x);
      const ty = 2 * u * (pm.y - p1.y) + 2 * t * (p2.y - pm.y);
      const tn = Math.hypot(tx, ty) || 1;
      const nx = -ty / tn, ny = tx / tn;
      ctx.beginPath();
      ctx.moveTo(qx - nx * wPx * 0.34, qy - ny * wPx * 0.34);
      ctx.lineTo(qx + nx * wPx * 0.34, qy + ny * wPx * 0.34);
      ctx.stroke();

      if (s % 4 === 0) {
        const lx = qx + nx * wPx * 0.46, ly = qy + ny * wPx * 0.46;
        ctx.fillStyle = isNight ? "#ffe484" : "#d8c29d";
        ctx.beginPath(); ctx.arc(lx, ly - scale * 0.08, Math.max(1.6, scale * 0.10), 0, Math.PI * 2); ctx.fill();
      }
    }

    // 施工中跨海拱桥端部木脚手架
    if (!br.done) {
      ctx.strokeStyle = "#d9a45b";
      ctx.lineWidth = Math.max(1.2, scale * 0.09);
      ctx.strokeRect(p2.x - scale * 0.35, p2.y - scale * 0.45, scale * 0.7, scale * 0.7);
    }
    ctx.restore();
  }
}

// ---- 6. 深度排序（Y-Sorted）自由实体层：林木景物、营造脚手架、地标奇观、帆船、33 种生灵与小人 ----
const _PROP_TILE_MAP = {
  tree: T.TREE,
  fruit: T.FRUIT,
  bamboo: T.BAMBOO,
  berry: T.BERRY,
  mushroom: T.MUSHROOM,
  moonbloom: T.MOONBLOOM,
};

function _drawAgentEntity(ctx, a, sx, sy, scale, animT, selectedEntity, viewW, viewH) {
  const ageScale = a.age < 15 ? (0.66 + (a.age / 15) * 0.24) : 1.0;
  const drawS = scale * ageScale;

  // 选中高亮光环与连续导航路径虚线（统一使用逻辑视口宽高 viewW/viewH，修复高分屏 DPR 偏移）
  if (selectedEntity === a) {
    if (a.waypoints && a.wpIdx < a.waypoints.length) {
      const lvw = viewW || ctx.canvas.clientWidth || ctx.canvas.width;
      const lvh = viewH || ctx.canvas.clientHeight || ctx.canvas.height;
      ctx.save();
      ctx.strokeStyle = "rgba(255, 224, 116, 0.78)";
      ctx.lineWidth = Math.max(1.4, scale * 0.10);
      ctx.setLineDash([scale * 0.24, scale * 0.18]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      for (let i = a.wpIdx; i < a.waypoints.length; i++) {
        const wp = worldToScreen(a.waypoints[i].x, a.waypoints[i].y, lvw, lvh);
        ctx.lineTo(wp.x, wp.y);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = "#ffe27a";
    ctx.lineWidth = Math.max(1.5, scale * 0.10);
    ctx.beginPath();
    ctx.ellipse(sx, sy, drawS * 0.45, drawS * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 脚底柔和椭圆落地投影
  ctx.fillStyle = "rgba(12, 24, 18, 0.28)";
  ctx.beginPath();
  ctx.ellipse(sx, sy, drawS * 0.30, drawS * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  // 骑乘骏马状态直接绘制 16×24 精绘骑手精灵
  if (a.mount) {
    const rSpr = riderSprite(((a.phase * 2) | 0) & 1);
    const flip = a.face === "left";
    ctx.save();
    ctx.translate(sx, sy);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(rSpr, -drawS * 0.5, -drawS * 1.45, drawS, drawS * 1.5);
    ctx.restore();
    return;
  }

  const look = agentLook(a.id);
  const fBit = ((a.phase * 2) | 0) & 1;
  const vw = a.face === "up" ? "back" : a.face === "down" ? "front" : "side";
  const flip = a.face === "left";

  let pose = "stand", legPose = "stand";
  if (a.state === "sleep") {
    pose = "sleep";
  } else if (a.state === "walk") {
    const fast = a.coffeeT > 0;
    pose = fast ? (fBit ? "run1" : "run2") : (fBit ? "walk1" : "walk2");
    legPose = pose;
  } else if (a.state === "eat") {
    pose = fBit ? "eat1" : "eat2";
  } else if (a.state === "drink") {
    pose = fBit ? "drink1" : "drink2";
  } else if (a.state === "work") {
    const tkType = a.task ? a.task.type : "";
    if (tkType === "CHOP") pose = fBit ? "axe1" : "axe2";
    else if (tkType === "POLY_FARM" || tkType === "FORAGE") pose = fBit ? "hoe1" : "hoe2";
    else if (tkType === "MINE" || tkType === "DIG_POND" || tkType === "EARTHWORK") pose = fBit ? "shovel1" : "shovel2";
    else if (tkType === "FISH") { pose = fBit ? "fish1" : "fish2"; legPose = "fish"; }
    else if (tkType === "CRAFT_DRINK") pose = fBit ? "brew1" : "brew2";
    else pose = fBit ? "hammer1" : "hammer2";
  }

  const stylePool = a.sex === "f" ? HAIR_STYLES_F : HAIR_STYLES_M;
  const hStyle = stylePool[look.hairStyle % stylePool.length];
  const isElder = a.age >= 58;

  ctx.save();
  ctx.translate(sx, sy);
  if (flip) ctx.scale(-1, 1);

  if (pose === "sleep") {
    const bSpr = agentBodySprite(look.shirt, "sleep", a.sex, "side");
    const hSpr = agentHeadLieSprite(look.skin, isElder ? "#dfe5ef" : look.hairC);
    ctx.drawImage(bSpr, -drawS * 0.5, -drawS * 0.92, drawS, drawS);
    ctx.drawImage(hSpr, -drawS * 0.5, -drawS * 0.92, drawS, drawS);
  } else {
    const pSpr = agentPantsSprite(look.pants, legPose, a.sex, look.skin, vw === "side" ? "side" : "vert");
    const bSpr = agentBodySprite(look.shirt, pose, a.sex, vw);
    const hSpr = agentHeadSprite(look.skin, hStyle, look.hairC, a.sex, a.native, vw, isElder);
    ctx.drawImage(pSpr, -drawS * 0.5, -drawS * 0.96, drawS, drawS);
    ctx.drawImage(bSpr, -drawS * 0.5, -drawS * 0.96, drawS, drawS);
    ctx.drawImage(hSpr, -drawS * 0.5, -drawS * 0.96, drawS, drawS);

    if (a.carry && a.carry.item) {
      const pk = agentPackSprite(a.carry.item);
      ctx.drawImage(pk, -drawS * 0.42, -drawS * 0.56, drawS * 0.45, drawS * 0.45);
    }
  }
  ctx.restore();

  // 微气泡状态点缀（垂钓渔竿 / 欢欣音符 / 安眠 Zzz）
  if (a.state === "work" && a.task && a.task.type === "FISH") {
    const dir = a.face === "left" ? -1 : 1;
    ctx.strokeStyle = "#8c6238";
    ctx.lineWidth = Math.max(1, scale * 0.06);
    ctx.beginPath();
    ctx.moveTo(sx + dir * drawS * 0.3, sy - drawS * 0.42);
    ctx.lineTo(sx + dir * drawS * 0.95, sy - drawS * 0.85);
    ctx.stroke();
  } else if (a.state === "play" && scale >= 16) {
    ctx.fillStyle = "#ffe074";
    ctx.beginPath();
    ctx.arc(sx, sy - drawS * (1.08 + 0.08 * Math.sin(animT * 5 + a.id)), Math.max(1.5, scale * 0.08), 0, Math.PI * 2);
    ctx.fill();
  }
}

function _drawBuildingEntity(ctx, b, sx, sy, scale, animT, isNight, season, selectedEntity) {
  const def = BUILDING_DEFS[b.type] || BUILDING_DEFS.house;
  if (selectedEntity === b) {
    ctx.strokeStyle = "#ffe27a";
    ctx.lineWidth = Math.max(1.6, scale * 0.11);
    ctx.beginPath();
    ctx.ellipse(sx, sy, (b.r || 0.9) * scale * 1.15, (b.r || 0.9) * scale * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 建筑脚下草坪阴影底垫 + 正门暖石踏阶坪（与门前接入的小径自然衔接，浑然一体）
  ctx.fillStyle = "rgba(38, 54, 34, 0.24)";
  ctx.beginPath();
  ctx.ellipse(sx, sy + scale * 0.05, (b.r || 0.85) * scale * 0.95, (b.r || 0.85) * scale * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  if (b.type !== "dock" && b.type !== "ruin" && b.type !== "lighthouse") {
    ctx.fillStyle = b.stone ? "rgba(204, 196, 178, 0.62)" : "rgba(194, 174, 138, 0.55)";
    ctx.beginPath();
    ctx.ellipse(sx, sy + scale * 0.20, scale * 0.34, scale * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (b.type === "house" || b.type === "granary") {
    const lit = isNight && ((b.id + ((world.time / 15) | 0)) % 5 !== 0);
    const spr = houseSprite(b.floors || 1, !!b.stone, !!b.granary, lit);
    const w = scale * 1.08;
    const h = w * (spr.height / spr.width);
    ctx.drawImage(spr, sx - w * 0.5, sy - h + scale * 0.16, w, h);
    if (season === "winter") {
      const rs = roofSnowSprite(b.id & 1);
      const roofOff = (b.floors >= 3 ? 0 : b.floors >= 2 ? 4 : 8) * (w / 16);
      ctx.drawImage(rs, sx - w * 0.5, sy - h + scale * 0.16 + roofOff, w, w * 0.25);
    }
    return;
  }

  if (b.type === "dock") {
    // 顺应海岸法线朝大海自由伸出的栈桥码头
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(b.angle || 0);
    ctx.fillStyle = "rgba(10,26,48,0.32)";
    ctx.fillRect(-scale * 0.35, -scale * 0.30, scale * 1.55, scale * 0.68);
    ctx.fillStyle = "#8c6438";
    ctx.fillRect(-scale * 0.4, -scale * 0.34, scale * 1.5, scale * 0.68);
    ctx.fillStyle = "#b88a56";
    for (let px = -0.32; px < 1.02; px += 0.22) {
      ctx.fillRect(px * scale, -scale * 0.30, scale * 0.14, scale * 0.60);
    }
    ctx.fillStyle = isNight ? "#ffe484" : "#52381e";
    ctx.beginPath(); ctx.arc(scale * 0.95, -scale * 0.28, Math.max(1.6, scale * 0.10), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }

  const spr = buildingSprite(def.spr || T.PAVILION, b.variant || 0);
  const bScale = (b.type === "museum" || b.type === "ferris" || b.type === "observatory" || b.type === "lighthouse") ? 1.28 : 1.15;
  const w = scale * bScale;
  const h = w * (spr.height / spr.width);
  ctx.drawImage(spr, sx - w * 0.5, sy - h + scale * 0.18, w, h);

  // 动态特效叠加：风车旋转帆翼、篝火跃动烈焰、摩天轮流光彩灯、温泉氤氲水汽、古迹悬浮符文
  if (b.type === "windmill") {
    const hubX = sx, hubY = sy - h * 0.62;
    const bladeR = w * 0.62;
    ctx.save();
    ctx.translate(hubX, hubY);
    ctx.rotate(animT * 1.1 + b.id);
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI * 0.5);
      ctx.strokeStyle = "#6e4926";
      ctx.lineWidth = Math.max(1.2, scale * 0.08);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(bladeR, 0); ctx.stroke();
      ctx.fillStyle = "rgba(248, 240, 222, 0.88)";
      ctx.fillRect(bladeR * 0.22, 0, bladeR * 0.72, scale * 0.20);
    }
    ctx.restore();
  } else if (b.type === "bonfire") {
    const fl = 0.8 + 0.25 * Math.sin(animT * 8 + b.id);
    ctx.fillStyle = "#ff7828";
    ctx.beginPath(); ctx.ellipse(sx, sy - scale * 0.22, scale * 0.22 * fl, scale * 0.34 * fl, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffe474";
    ctx.beginPath(); ctx.ellipse(sx, sy - scale * 0.18, scale * 0.12 * fl, scale * 0.20 * fl, 0, 0, Math.PI * 2); ctx.fill();
  } else if (b.type === "ferris") {
    const wheelY = sy - h * 0.58;
    const rad = w * 0.38;
    const cols = ["#ff6464", "#ffd85e", "#66ccff", "#78eb88", "#e28cff", "#ff9e58"];
    for (let k = 0; k < 6; k++) {
      const ang = animT * 0.7 + (k / 6) * Math.PI * 2;
      ctx.fillStyle = cols[k];
      ctx.beginPath();
      ctx.arc(sx + Math.cos(ang) * rad, wheelY + Math.sin(ang) * rad, Math.max(1.6, scale * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (b.type === "hotspring" || b.type === "roastery") {
    const puff = (animT * 0.9 + b.id) % 1;
    ctx.fillStyle = b.type === "hotspring"
      ? `rgba(226, 250, 252, ${(1 - puff) * 0.52})`
      : `rgba(235, 222, 206, ${(1 - puff) * 0.48})`;
    ctx.beginPath();
    ctx.arc(sx + Math.sin(animT * 2 + b.id) * scale * 0.12, sy - h * 0.72 - puff * scale * 0.55, scale * (0.14 + puff * 0.16), 0, Math.PI * 2);
    ctx.fill();
  } else if (b.type === "ruin" && (b.surveyed || 0) < 2) {
    const bob = Math.sin(animT * 2.6 + b.id) * scale * 0.12;
    ctx.fillStyle = "rgba(122, 248, 234, 0.82)";
    ctx.beginPath();
    ctx.arc(sx, sy - h * 0.78 + bob, Math.max(1.8, scale * 0.10), 0, Math.PI * 2);
    ctx.fill();
  }
}

function _drawTaskScaffolding(ctx, tk, sx, sy, scale) {
  if (tk.type !== "BUILD_BLDG" && tk.type !== "POLY_FARM" && tk.type !== "POLY_PASTURE" && tk.type !== "DIG_POND" && tk.type !== "SURVEY") return;
  const pct = Math.max(0, Math.min(1, (tk.progress || 0) / Math.max(1, tk.need || 10)));
  // 通透雪松木立柱脚手架 + 圆形进度环
  if (tk.type === "BUILD_BLDG") {
    const w = scale * 0.9, h = scale * (0.45 + pct * 0.45);
    ctx.strokeStyle = "#b88448";
    ctx.lineWidth = Math.max(1.2, scale * 0.08);
    ctx.strokeRect(sx - w * 0.5, sy - h, w, h);
    ctx.beginPath();
    ctx.moveTo(sx - w * 0.5, sy - h * 0.5);
    ctx.lineTo(sx + w * 0.5, sy - h * 0.5);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255, 224, 120, 0.85)";
  ctx.lineWidth = Math.max(1.5, scale * 0.09);
  ctx.beginPath();
  ctx.arc(sx, sy - scale * 0.15, scale * 0.34, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
  ctx.stroke();
}

// ---- 7. 昼夜天光、柔和灯火光晕、旋转灯塔光束与奇观天象节俗 ----
function _drawAtmosphereAndWeather(ctx, vw, vh, scale, animT) {
  const tod = world.timeOfDay;
  const isNight = tod > SIM.NIGHT_START || tod < SIM.NIGHT_END;
  const isDusk = tod > 0.70 && tod <= SIM.NIGHT_START;
  const isDawn = tod >= SIM.NIGHT_END && tod < 0.27;

  // 1) 晨曦 / 暮色琥珀珊瑚渐变或静谧深蓝夜幕
  if (isDusk || isDawn) {
    const k = isDusk ? (tod - 0.70) / (SIM.NIGHT_START - 0.70) : 1 - (tod - SIM.NIGHT_END) / (0.27 - SIM.NIGHT_END);
    const grad = ctx.createLinearGradient(0, 0, 0, vh);
    grad.addColorStop(0, `rgba(232, 124, 88, ${(0.22 * k).toFixed(3)})`);
    grad.addColorStop(1, `rgba(48, 42, 92, ${(0.26 * k).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);
  } else if (isNight) {
    ctx.fillStyle = "rgba(12, 22, 48, 0.44)";
    ctx.fillRect(0, 0, vw, vh);

    // 夜间万家灯火、篝火、市集、藏品阁与路灯暖金径向柔光
    ctx.save();
    for (let i = 0; i < world.buildings.length; i++) {
      const b = world.buildings[i];
      if (!isRevealed(b.x, b.y)) continue;
      const p = worldToScreen(b.x, b.y, vw, vh);
      if (p.x < -80 || p.x > vw + 80 || p.y < -80 || p.y > vh + 80) continue;

      if (b.type === "lighthouse") {
        // 360° 旋转海岸灯塔探照光束
        const beamAng = animT * 0.65 + b.id;
        const beamLen = scale * 11;
        ctx.fillStyle = "rgba(255, 244, 178, 0.16)";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - scale * 1.4);
        ctx.arc(p.x, p.y - scale * 1.4, beamLen, beamAng - 0.16, beamAng + 0.16);
        ctx.closePath();
        ctx.fill();
      }

      const glowR = b.type === "bonfire" || b.type === "market" || b.type === "museum" || b.type === "ferris"
        ? scale * 2.8 : scale * 1.5;
      if (typeof ctx.createRadialGradient === "function") {
        const rg = ctx.createRadialGradient(p.x, p.y - scale * 0.3, scale * 0.1, p.x, p.y - scale * 0.3, glowR);
        rg.addColorStop(0, b.type === "ruin" ? "rgba(110, 248, 232, 0.28)" : "rgba(255, 212, 118, 0.30)");
        rg.addColorStop(1, "rgba(255, 200, 96, 0)");
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(p.x, p.y - scale * 0.3, glowR, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // 2) 四时节俗：夏季流光河灯顺水漂浮 / 春秋花灯
  if (world.festival) {
    const fc = worldToScreen(world.festival.x, world.festival.y, vw, vh);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + animT * 0.35;
      const rad = scale * (2.2 + (i % 3) * 1.3);
      const lx = fc.x + Math.cos(a) * rad, ly = fc.y + Math.sin(a) * rad * 0.7;
      ctx.fillStyle = world.festival.kind === "summer" ? "#ff9ec6" : "#ffcf66";
      ctx.beginPath(); ctx.arc(lx, ly, Math.max(2, scale * 0.13), 0, Math.PI * 2); ctx.fill();
    }
  }

  // 3) 甘霖细雨、雨霁双彩虹、冬夜极光、海市蜃楼与夜空流星
  if (world.rain) {
    ctx.strokeStyle = "rgba(186, 224, 255, 0.36)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < 65; i++) {
      const rx = ((hash2(i, 91) * vw + animT * 140) % vw);
      const ry = ((hash2(i, 197) * vh + animT * 420) % vh);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 15);
    }
    ctx.stroke();
  }

  if (world.rainbow) {
    const cols = ["rgba(255,96,96,0.22)", "rgba(255,196,82,0.22)", "rgba(110,232,138,0.22)", "rgba(102,188,255,0.22)", "rgba(186,128,255,0.20)"];
    const rcx = vw * 0.5, rcy = vh * 0.92, baseR = Math.min(vw, vh) * 0.68;
    for (let c = 0; c < cols.length; c++) {
      ctx.strokeStyle = cols[c];
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(rcx, rcy, baseR - c * 6, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  }

  if (world.aurora) {
    const grad = ctx.createLinearGradient(0, 0, vw, vh * 0.36);
    grad.addColorStop(0, "rgba(72, 240, 186, 0.18)");
    grad.addColorStop(0.5, "rgba(138, 112, 248, 0.16)");
    grad.addColorStop(1, "rgba(24, 48, 96, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh * 0.38);
  }

  if (world.mirage) {
    const p = Math.max(0, Math.min(1, (world.time - world.mirage.t0) / Math.max(1, world.mirage.dur)));
    const alpha = Math.sin(p * Math.PI) * 0.24;
    const mcx = vw * 0.62 + Math.sin(animT * 0.4) * 14;
    const mcy = vh * 0.16;
    const grad = ctx.createLinearGradient(0, mcy - 34, 0, mcy + 28);
    grad.addColorStop(0, `rgba(148, 244, 248, ${(alpha * 0.55).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(255, 226, 152, ${alpha.toFixed(3)})`);
    grad.addColorStop(1, "rgba(148, 244, 248, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(mcx, mcy + 6, 118, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    // 缥缈蓬莱重檐仙阙虚像
    ctx.fillStyle = `rgba(255, 240, 196, ${(alpha * 0.92).toFixed(3)})`;
    ctx.fillRect(mcx - 28, mcy - 10, 56, 12);
    ctx.fillRect(mcx - 18, mcy - 20, 36, 10);
    ctx.beginPath();
    ctx.moveTo(mcx - 36, mcy - 10); ctx.lineTo(mcx, mcy - 28); ctx.lineTo(mcx + 36, mcy - 10);
    ctx.closePath();
    ctx.fill();
  }

  if (world.meteor) {
    const p = Math.max(0, Math.min(1, (world.time - world.meteor.t0) / Math.max(0.1, world.meteor.dur)));
    const mx = vw * (0.76 - p * 0.42), my = vh * (0.10 + p * 0.28);
    ctx.strokeStyle = `rgba(255, 248, 210, ${(1 - p).toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(mx + 42, my - 26); ctx.lineTo(mx, my); ctx.stroke();
  }
}

// ---- 8. 主场景渲染入口 renderWorld ----
function renderWorld(ctx, vw, vh, opts) {
  const o = opts || {};
  const forceSync = !!o.forceSync;
  const selected = o.selected || null;
  const animT = world.time;
  const season = seasonOf(world.time);
  const isNight = world.timeOfDay > SIM.NIGHT_START || world.timeOfDay < SIM.NIGHT_END;

  if (camera.follow && !camera.follow.dead) {
    camera.x += (camera.follow.x - camera.x) * 0.18;
    camera.y += (camera.follow.y - camera.y) * 0.18;
  }

  const curEpoch = world.terrainEpoch || 0;
  if (_patchEpoch !== curEpoch) {
    invalidateTerrainPatches();
  } else {
    if (_patchSeason !== season) {
      _patchSeason = season;
      _markAllPatchesDirty();
    }
    _consumeTerrainDirtyRects();
  }

  ctx.fillStyle = "#080f1c";
  ctx.fillRect(0, 0, vw, vh);

  const scale = UNIT_PX * camera.zoom;
  const tl = screenToWorld(0, 0, vw, vh);
  const br = screenToWorld(vw, vh, vw, vh);

  // 1) 铺绘连续无网格地形分块缓存（1px 外扩护边裁剪 + 整数像素严丝合缝对齐，零接缝零黑块）
  const px0 = Math.floor(tl.x / PATCH_UNITS), px1 = Math.floor(br.x / PATCH_UNITS);
  const py0 = Math.floor(tl.y / PATCH_UNITS), py1 = Math.floor(br.y / PATCH_UNITS);
  const budget = { left: forceSync ? 9999 : 16 };

  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  for (let py = py0; py <= py1; py++) {
    const sy0 = Math.round(worldToScreen(0, py * PATCH_UNITS, vw, vh).y);
    const sy1 = Math.round(worldToScreen(0, (py + 1) * PATCH_UNITS, vw, vh).y);
    const dh = sy1 - sy0;
    if (dh <= 0) continue;
    for (let px = px0; px <= px1; px++) {
      const sx0 = Math.round(worldToScreen(px * PATCH_UNITS, 0, vw, vh).x);
      const sx1 = Math.round(worldToScreen((px + 1) * PATCH_UNITS, 0, vw, vh).x);
      const dw = sx1 - sx0;
      if (dw <= 0) continue;
      const entry = _getTerrainPatch(px, py, season, budget);
      ctx.drawImage(entry.cv, 1, 1, entry.res, entry.res, sx0, sy0, dw, dh);
    }
  }

  // 2) 连续水系层（海面波光、样条蛇曲河流、椭球荷塘）
  _drawRiversAndPonds(ctx, vw, vh, scale, animT);

  // 3) 先绘村落路网与跨溪小木桥，再绘不规则多边形田畴与围栏牧场（田埂石边清爽完整不被路覆盖）
  _drawDesirePathRoads(ctx, vw, vh, scale, isNight);
  _drawPolygonFarms(ctx, vw, vh, scale, animT);
  _drawPolygonPastures(ctx, vw, vh, scale);

  // 4) 任意角度跨海木石拱桥与城际海贸虚线航道
  for (let i = 0; i < world.ships.length; i++) {
    const sh = world.ships[i];
    if (sh.trade && sh.toX !== undefined && isRevealed(sh.x, sh.y)) {
      const pA = worldToScreen(sh.x, sh.y, vw, vh);
      const pB = worldToScreen(sh.toX, sh.toY, vw, vh);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 214, 122, 0.35)";
      ctx.lineWidth = Math.max(1, scale * 0.07);
      ctx.setLineDash([scale * 0.3, scale * 0.25]);
      ctx.beginPath(); ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y); ctx.stroke();
      ctx.restore();
    }
  }
  _drawFreeAngleBridges(ctx, vw, vh, scale, isNight);

  // 5) 收集视野内全部自由空间实体并按 Y 轴深度精准排序（像素精灵关闭插值保持锐利点阵！）
  ctx.imageSmoothingEnabled = false;
  const drawList = [];
  const pad = 3.5;

  for (let i = 0; i < world.props.length; i++) {
    const pr = world.props[i];
    if (pr.depleted || pr.kind === "fish_spot") continue;
    if (pr.x < tl.x - pad || pr.x > br.x + pad || pr.y < tl.y - pad || pr.y > br.y + pad) continue;
    if (!isRevealed(pr.x, pr.y)) continue;
    drawList.push({ k: "prop", y: pr.y, obj: pr });
  }
  for (let i = 0; i < world.tasks.length; i++) {
    const tk = world.tasks[i];
    if (tk.done) continue;
    if (tk.x < tl.x - pad || tk.x > br.x + pad || tk.y < tl.y - pad || tk.y > br.y + pad) continue;
    if (!isRevealed(tk.x, tk.y)) continue;
    drawList.push({ k: "task", y: tk.y - 0.02, obj: tk });
  }
  for (let i = 0; i < world.buildings.length; i++) {
    const b = world.buildings[i];
    if (b.x < tl.x - pad || b.x > br.x + pad || b.y < tl.y - pad || b.y > br.y + pad) continue;
    if (!isRevealed(b.x, b.y)) continue;
    drawList.push({ k: "bldg", y: b.y, obj: b });
  }
  for (let i = 0; i < world.ships.length; i++) {
    const sh = world.ships[i];
    if (sh.x < tl.x - pad || sh.x > br.x + pad || sh.y < tl.y - pad || sh.y > br.y + pad) continue;
    if (!isRevealed(sh.x, sh.y)) continue;
    drawList.push({ k: "ship", y: sh.y, obj: sh });
  }
  for (let i = 0; i < creatures.length; i++) {
    const c = creatures[i];
    if (c.dead || c.riddenBy) continue;
    if (c.x < tl.x - pad || c.x > br.x + pad || c.y < tl.y - pad || c.y > br.y + pad) continue;
    if (!isRevealed(c.x, c.y)) continue;
    const cm = CREATURE_META[c.type];
    drawList.push({ k: "creature", y: c.y + (cm && cm.flier ? 2.5 : 0), obj: c });
  }
  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    if (a.dead || a.state === "voyage") continue;
    if (a.x < tl.x - pad || a.x > br.x + pad || a.y < tl.y - pad || a.y > br.y + pad) continue;
    if (!isRevealed(a.x, a.y)) continue;
    drawList.push({ k: "agent", y: a.y, obj: a });
  }

  drawList.sort((a, b) => a.y - b.y);

  for (let i = 0; i < drawList.length; i++) {
    const it = drawList[i];
    const obj = it.obj;
    const sp = worldToScreen(obj.x, obj.y, vw, vh);

    if (it.k === "prop") {
      const sc = scale * (obj.scale || 1.0);
      ctx.fillStyle = "rgba(14, 28, 18, 0.24)";
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, sc * 0.34, sc * 0.16, 0, 0, Math.PI * 2); ctx.fill();
      if (obj.kind === "rock" || obj.kind === "cave") {
        const rs = rockPropSprite(obj.kind === "cave", obj.variant);
        ctx.drawImage(rs, sp.x - sc * 0.5, sp.y - sc * 0.88, sc, sc);
      } else {
        const te = _PROP_TILE_MAP[obj.kind] || T.TREE;
        const fs = floraPropSprite(te, obj.variant, obj.stock);
        const h = sc * (18 / 16);
        ctx.drawImage(fs, sp.x - sc * 0.5, sp.y - h + sc * 0.12, sc, h);
        if (season === "autumn" && (obj.kind === "tree" || obj.kind === "fruit") && (obj.variant & 1) === 0) {
          ctx.drawImage(autumnCapSprite(obj.variant), sp.x - sc * 0.5, sp.y - h + sc * 0.10, sc, sc);
        } else if (season === "winter" && obj.kind === "tree") {
          ctx.drawImage(snowCapSprite(obj.variant), sp.x - sc * 0.5, sp.y - h - sc * 0.08, sc, sc);
        }
      }
    } else if (it.k === "task") {
      _drawTaskScaffolding(ctx, obj, sp.x, sp.y, scale);
    } else if (it.k === "bldg") {
      _drawBuildingEntity(ctx, obj, sp.x, sp.y, scale, animT, isNight, season, selected);
    } else if (it.k === "ship") {
      // 船尾 V 形破浪白沫航迹
      const wx = Math.cos(obj.ang || 0), wy = Math.sin(obj.ang || 0);
      ctx.strokeStyle = "rgba(224, 250, 255, 0.55)";
      ctx.lineWidth = Math.max(1, scale * 0.08);
      ctx.beginPath();
      ctx.moveTo(sp.x - wx * scale * 0.5, sp.y - wy * scale * 0.5);
      ctx.lineTo(sp.x - wx * scale * 1.4 - wy * scale * 0.4, sp.y - wy * scale * 1.4 + wx * scale * 0.4);
      ctx.moveTo(sp.x - wx * scale * 0.5, sp.y - wy * scale * 0.5);
      ctx.lineTo(sp.x - wx * scale * 1.4 + wy * scale * 0.4, sp.y - wy * scale * 1.4 - wx * scale * 0.4);
      ctx.stroke();

      const spr = shipSprite(obj.kind || "ship");
      const flip = Math.cos(obj.ang || 0) < 0;
      const w = scale * (obj.kind === "merchant" ? 1.65 : 1.5);
      const h = w * (spr.height / spr.width);
      const bob = Math.sin(animT * 2.8 + obj.id) * scale * 0.06;
      ctx.save();
      ctx.translate(sp.x, sp.y + bob);
      if (flip) ctx.scale(-1, 1);
      ctx.drawImage(spr, -w * 0.5, -h * 0.72, w, h);
      ctx.restore();
    } else if (it.k === "creature") {
      const meta = CREATURE_META[obj.type] || CREATURE_META.deer;
      const vwC = obj.face === "up" ? "back" : obj.face === "down" ? "front" : "side";
      const frame = ((obj.phase * 2) | 0) & 1;
      const spr = creatureSprite(obj.type, frame, vwC);
      // 高像素密度神兽（28~44px）世界尺寸温和归一：让多出的像素转化为细腻鳞羽细节而非过度膨胀体型
      const wNorm = spr.width > 24 ? (24 + (spr.width - 24) * 0.42) / 16 : (spr.width / 16);
      const cScale = scale * wNorm * (meta.mythic ? 1.04 : 0.92);
      const cH = cScale * (spr.height / spr.width);
      const flyOff = meta.flier ? scale * (0.85 + 0.12 * Math.sin(animT * 3.5 + obj.id)) : 0;

      if (selected === obj) {
        ctx.strokeStyle = meta.mythic ? "#7ef8e4" : "#ffe27a";
        ctx.lineWidth = Math.max(1.4, scale * 0.09);
        ctx.beginPath(); ctx.ellipse(sp.x, sp.y, scale * 0.55, scale * 0.28, 0, 0, Math.PI * 2); ctx.stroke();
      }

      // 落地/掠海投影
      ctx.fillStyle = "rgba(10, 22, 18, 0.24)";
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, cScale * 0.34, cScale * 0.14, 0, 0, Math.PI * 2); ctx.fill();

      // 山海神兽祥瑞灵韵星尘光环
      if (meta.mythic) {
        ctx.fillStyle = obj.type === "phoenix" || obj.type === "nine_tailed_fox"
          ? "rgba(255, 186, 112, 0.28)" : "rgba(116, 246, 226, 0.26)";
        ctx.beginPath();
        ctx.arc(sp.x, sp.y - flyOff - cH * 0.4, cScale * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(sp.x, sp.y - flyOff);
      if (vwC === "side" && obj.face === "left") ctx.scale(-1, 1);
      ctx.drawImage(spr, -cScale * 0.5, -cH * 0.92, cScale, cH);
      ctx.restore();
    } else if (it.k === "agent") {
      _drawAgentEntity(ctx, obj, sp.x, sp.y, scale, animT, selected, vw, vh);
    }
  }

  // 6) 聚落悬浮铭牌（适度缩放时优雅展示城邦名与等级徽标）
  if (camera.zoom >= 0.75) {
    ctx.font = "600 12px 'PingFang SC', 'Hiragino Sans GB', system-ui, sans-serif";
    ctx.textAlign = "center";
    for (let i = 0; i < world.settlements.length; i++) {
      const s = world.settlements[i];
      if (!isRevealed(s.x, s.y)) continue;
      const p = worldToScreen(s.x, s.y, vw, vh);
      if (p.x < -60 || p.x > vw + 60 || p.y < -40 || p.y > vh + 40) continue;
      const badge = ["营", "村", "镇", "城"][s.level || 0];
      const label = `${s.name} · ${badge}`;
      const tw = Math.max(58, label.length * 12 + 14);
      const ly = p.y - scale * 1.95;
      ctx.fillStyle = "rgba(13, 22, 36, 0.72)";
      ctx.fillRect(p.x - tw * 0.5, ly - 13, tw, 18);
      ctx.strokeStyle = "rgba(232, 198, 118, 0.55)";
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x - tw * 0.5, ly - 13, tw, 18);
      ctx.fillStyle = "#f7ebd0";
      ctx.fillText(label, p.x, ly);
    }
  }

  // 7) 天光暮色、夜间万家灯火与天气节俗特效层
  _drawAtmosphereAndWeather(ctx, vw, vh, scale, animT);
  ctx.imageSmoothingEnabled = prevSmooth;
}

// ---- 9. 连续全景小地图渲染（支持自由缩放视野框、样条河流、渴望路径弯路、跨海拱桥与地标定位） ----
function getWorldBounds() {
  let maxSpan = 34;
  for (let i = 0; i < world.lenses.length; i++) {
    const ln = world.lenses[i];
    const d = Math.max(Math.abs(ln.x), Math.abs(ln.y)) + ln.r;
    if (d > maxSpan) maxSpan = d;
  }
  return maxSpan;
}

function renderMinimap(mcv, vw, vh) {
  if (!mcv) return;
  const g = mcv.getContext("2d");
  const W = mcv.width, H = mcv.height;
  const span = getWorldBounds();
  const season = seasonOf(world.time);

  g.fillStyle = "#070e1b";
  g.fillRect(0, 0, W, H);

  const cell = 2;
  for (let py = 0; py < H; py += cell) {
    const wy = ((py + cell * 0.5) / H * 2 - 1) * span;
    for (let px = 0; px < W; px += cell) {
      const wx = ((px + cell * 0.5) / W * 2 - 1) * span;
      if (!isRevealed(wx, wy)) continue;
      const rgb = _evalTerrainPixelRGB(wx, wy, season);
      g.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      g.fillRect(px, py, cell, cell);
    }
  }

  const toMini = (wx, wy) => ({
    x: ((wx / span) * 0.5 + 0.5) * W,
    y: ((wy / span) * 0.5 + 0.5) * H,
  });

  // 样条河流
  g.strokeStyle = "#3ba3b2";
  g.lineWidth = 1.3;
  for (const rv of world.rivers) {
    g.beginPath();
    for (let j = 0; j < rv.pts.length; j++) {
      const p = toMini(rv.pts[j].x, rv.pts[j].y);
      if (j === 0) g.moveTo(p.x, p.y); else g.lineTo(p.x, p.y);
    }
    g.stroke();
  }

  // 多边形农田
  g.fillStyle = "#cfa252";
  for (const f of world.farms) {
    if (!isRevealed(f.cx, f.cy)) continue;
    const p = toMini(f.cx, f.cy);
    g.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }

  // 渴望路径道路网
  g.strokeStyle = "#e0d2b4";
  g.lineWidth = 1;
  for (const ed of world.roadEdges) {
    if (roadTierOf(ed.traffic) < 2 || !ed.nA || !ed.nB) continue;
    const a = toMini(ed.nA.x, ed.nA.y), b = toMini(ed.nB.x, ed.nB.y);
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }

  // 跨海拱桥
  g.strokeStyle = "#ffb85c";
  g.lineWidth = 2;
  for (const br of world.bridges) {
    const a = toMini(br.x1, br.y1), b = toMini(br.x2, br.y2);
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }

  // 奇观地标、聚落中心与小人光点
  for (const b of world.buildings) {
    if (!isRevealed(b.x, b.y)) continue;
    const p = toMini(b.x, b.y);
    g.fillStyle = b.type === "museum" || b.type === "market" || b.type === "observatory" ? "#ffd866"
      : b.type === "ruin" ? "#74f7e4" : "#e2684b";
    g.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  g.fillStyle = "#ffffff";
  for (const a of agents) {
    if (a.dead || !isRevealed(a.x, a.y)) continue;
    const p = toMini(a.x, a.y);
    g.fillRect(p.x, p.y, 1.5, 1.5);
  }

  // 当前相机视口框
  const tl = screenToWorld(0, 0, vw, vh);
  const br = screenToWorld(vw, vh, vw, vh);
  const mTL = toMini(tl.x, tl.y), mBR = toMini(br.x, br.y);
  g.strokeStyle = "rgba(255, 232, 138, 0.9)";
  g.lineWidth = 1.2;
  g.strokeRect(mTL.x, mTL.y, Math.max(6, mBR.x - mTL.x), Math.max(5, mBR.y - mTL.y));
}
