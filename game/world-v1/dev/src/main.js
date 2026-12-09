"use strict";
// ============ 主入口与星盘观察者交互控制器（小世界 v1.2.0 · 无格生境） ============

(function bootTinyWorldV1() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const cv = document.getElementById("world-cv");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const mcv = document.getElementById("minimap-cv");

  let vw = window.innerWidth, vh = window.innerHeight;
  let simSpeed = 1;
  let prevSpeed = 1;
  let selected = null;       // { kind, ref, x, y }
  let rosterTab = "agents";
  let logFilter = "all";
  let atlasTab = "overview";
  let lastHudT = 0;
  let lastMiniT = 0;
  let rateSimAcc = 0, rateWallAcc = 0, rateFirstSample = true, measuredRate = 1;
  let renderFlip = false;
  let obituaryTimer = 0;

  // 自动镜头巡礼状态
  const tour = { active: false, timer: 0, idx: 0, spots: [] };

  function resize() {
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    vw = window.innerWidth;
    vh = window.innerHeight;
    cv.width = Math.round(vw * dpr);
    cv.height = Math.round(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  // 初始化连续无网格群岛世界
  simInit();
  if (world.settlements[0]) {
    camera.x = world.settlements[0].x;
    camera.y = world.settlements[0].y;
  }

  function unlockAudio() {
    sfx.init();
    sfx.resume();
  }

  // 关注/检视对象寿终追思讣告提示与伴侣平稳移交镜头
  const obitToast = document.getElementById("obituary-toast");
  const obitText = document.getElementById("obituary-text");
  const btnObitClose = document.getElementById("btn-obituary-close");
  if (btnObitClose && obitToast) {
    btnObitClose.addEventListener("click", () => {
      obitToast.style.display = "none";
      obituaryTimer = 0;
    });
  }
  if (typeof onEvent === "function") {
    onEvent("death", ent => {
      if (!ent) return;
      const isFocus = (selected && selected.ref === ent) || camera.follow === ent;
      if (!isFocus) return;
      const spouse = ent.partnerId ? agents.find(a => a.id === ent.partnerId && !a.dead) : null;
      if (obitToast && obitText) {
        obitText.textContent = `🕯 岁月流转：${ent.name}（享年 ${Math.floor(ent.age)} 岁）${ent.deathReason || "寿终正寝"}${spouse ? `，镜头已移交伴侣 ${spouse.name}` : ""}。`;
        obitToast.style.display = "inline-flex";
        obituaryTimer = 6.5;
      }
      if (camera.follow === ent) {
        camera.follow = spouse || null;
        if (spouse) selected = { kind: "agent", ref: spouse };
        const btnF = document.getElementById("btn-follow");
        if (btnF) btnF.textContent = camera.follow ? "🎯 已跟随" : "🎯 跟随";
      }
    });
  }

  // ---- 1. 连续空间拾取检视（零网格：圆域 / 多边形包含 / 线段胶囊距离 / 标量地形采样） ----
  function pickWorldAt(wx, wy) {
    if (!isRevealed(wx, wy)) {
      return { kind: "fog", x: wx, y: wy };
    }
    // 1) 居民
    let bestA = null, bestAD = 0.9;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.dead || a.state === "voyage") continue;
      const d = Math.hypot(a.x - wx, a.y - wy);
      if (d < bestAD) { bestAD = d; bestA = a; }
    }
    if (bestA) return { kind: "agent", ref: bestA };

    // 2) 四类远航/海贸/近海渔舟/赤帆救援船
    for (let i = 0; i < world.ships.length; i++) {
      const sh = world.ships[i];
      if (Math.hypot(sh.x - wx, sh.y - wy) < 1.45) return { kind: "ship", ref: sh };
    }

    // 3) 山海神兽与野生生灵
    let bestC = null, bestCD = 1.05;
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      if (c.dead || c.riddenBy) continue;
      const d = Math.hypot(c.x - wx, c.y - wy);
      if (d < bestCD) { bestCD = d; bestC = c; }
    }
    if (bestC) return { kind: "creature", ref: bestC };

    // 4) 自由坐标建筑与地标
    let bestB = null, bestBD = Infinity;
    for (let i = 0; i < world.buildings.length; i++) {
      const b = world.buildings[i];
      const d = Math.hypot(b.x - wx, b.y - wy);
      if (d <= (b.r || 0.85) + 0.4 && d < bestBD) { bestBD = d; bestB = b; }
    }
    if (bestB) return { kind: "bldg", ref: bestB };

    // 5) 自由角度跨海拱桥
    const br = bridgeDeckAt(wx, wy);
    if (br) return { kind: "bridge", ref: br };

    // 6) 不规则多边形农田与木栏牧场
    const fm = farmAtPoint(wx, wy);
    if (fm) return { kind: "farm", ref: fm };
    const ps = pastureAtPoint(wx, wy);
    if (ps) return { kind: "pasture", ref: ps };

    // 7) 渴望路径自然弯路
    for (let i = 0; i < world.roadEdges.length; i++) {
      const ed = world.roadEdges[i];
      if (!ed.nA || !ed.nB || roadTierOf(ed.traffic) === 0) continue;
      if (distToSegment(wx, wy, ed.nA.x, ed.nA.y, ed.nB.x, ed.nB.y) <= 0.55) {
        return { kind: "road", ref: ed };
      }
    }

    // 8) 连续地形地貌点
    return { kind: "terrain", x: wx, y: wy };
  }

  function selectTarget(pick, panTo) {
    selected = pick;
    const btnF = document.getElementById("btn-follow");
    if (pick && (pick.kind === "agent" || pick.kind === "ship" || pick.kind === "creature")) {
      btnF.style.display = "inline-block";
      if (panTo) {
        camera.follow = pick.ref;
        camera.x = pick.ref.x;
        camera.y = pick.ref.y;
      }
    } else {
      btnF.style.display = "none";
      camera.follow = null;
      if (panTo && pick) {
        const tx = pick.ref ? (pick.ref.x !== undefined ? pick.ref.x : pick.ref.cx !== undefined ? pick.ref.cx : (pick.ref.x1 + pick.ref.x2) * 0.5) : pick.x;
        const ty = pick.ref ? (pick.ref.y !== undefined ? pick.ref.y : pick.ref.cy !== undefined ? pick.ref.cy : (pick.ref.y1 + pick.ref.y2) * 0.5) : pick.y;
        if (tx !== undefined && ty !== undefined) { camera.x = tx; camera.y = ty; }
      }
    }
    btnF.textContent = camera.follow ? "🎯 已跟随" : "🎯 跟随";
    updateInspector();
  }

  // 检视面板内伴侣/挚友点击直跳事件委托
  const inspBodyEl = document.getElementById("insp-body");
  if (inspBodyEl) {
    inspBodyEl.addEventListener("click", e => {
      const link = e.target.closest("[data-agent-jump]");
      if (!link) return;
      const aid = Number(link.dataset.agentJump);
      const target = agents.find(a => a.id === aid);
      if (target) {
        sfx.play("select", target);
        selectTarget({ kind: "agent", ref: target }, true);
      }
    });
  }

  // ---- 2. 鼠标 / 触控 / 键盘自由平移与无级光标缩放 ----
  let dragging = false, dragMoved = false, downX = 0, downY = 0, camStartX = 0, camStartY = 0;
  const activeTouches = new Map();
  let pinchDist0 = 0, pinchZoom0 = 1;

  cv.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    unlockAudio();
    activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeTouches.size === 2) {
      const pts = Array.from(activeTouches.values());
      pinchDist0 = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchZoom0 = camera.zoom;
      dragging = false;
      return;
    }
    dragging = true;
    dragMoved = false;
    downX = e.clientX;
    downY = e.clientY;
    camStartX = camera.x;
    camStartY = camera.y;
    cv.setPointerCapture(e.pointerId);
  });

  cv.addEventListener("pointermove", e => {
    const wpt = screenToWorld(e.clientX, e.clientY, vw, vh);
    const mc = document.getElementById("mini-coord");
    if (mc) mc.textContent = `(${wpt.x.toFixed(1)}, ${wpt.y.toFixed(1)})`;

    if (activeTouches.has(e.pointerId)) {
      activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activeTouches.size === 2) {
      const pts = Array.from(activeTouches.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDist0 > 10) {
        camera.zoom = Math.max(0.42, Math.min(4.5, pinchZoom0 * (dist / pinchDist0)));
      }
      dragMoved = true;
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - downX, dy = e.clientY - downY;
    if (Math.hypot(dx, dy) > 4) {
      dragMoved = true;
      camera.follow = null;
      if (tour.active) stopTour();
    }
    const s = UNIT_PX * camera.zoom;
    camera.x = camStartX - dx / s;
    camera.y = camStartY - dy / s;
  });

  function endPointer(e) {
    activeTouches.delete(e.pointerId);
    if (dragging && !dragMoved) {
      const wpt = screenToWorld(e.clientX, e.clientY, vw, vh);
      const pick = pickWorldAt(wpt.x, wpt.y);
      if (pick && pick.ref) sfx.play("select", pick.ref);
      else sfx.play("click");
      selectTarget(pick, false);
    }
    dragging = false;
  }
  cv.addEventListener("pointerup", endPointer);
  cv.addEventListener("pointercancel", endPointer);

  cv.addEventListener("wheel", e => {
    e.preventDefault();
    const before = screenToWorld(e.clientX, e.clientY, vw, vh);
    const factor = e.deltaY < 0 ? 1.13 : 0.885;
    camera.zoom = Math.max(0.42, Math.min(4.5, camera.zoom * factor));
    const after = screenToWorld(e.clientX, e.clientY, vw, vh);
    camera.x += before.x - after.x;
    camera.y += before.y - after.y;
  }, { passive: false });

  // 小地图点击瞬移镜头
  if (mcv) {
    mcv.addEventListener("pointerdown", e => {
      unlockAudio();
      const rect = mcv.getBoundingClientRect();
      const ux = (e.clientX - rect.left) / rect.width;
      const uy = (e.clientY - rect.top) / rect.height;
      const span = getWorldBounds();
      camera.follow = null;
      if (tour.active) stopTour();
      camera.x = (ux * 2 - 1) * span;
      camera.y = (uy * 2 - 1) * span;
    });
  }

  function syncRateDom() {
    const elRate = document.getElementById("st-rate");
    if (!elRate) return;
    if (simSpeed === 0) {
      elRate.textContent = "0×";
      elRate.style.color = "var(--text-muted)";
      return;
    }
    const r = Math.max(0, measuredRate);
    elRate.textContent = (r < 10 ? r.toFixed(1) : Math.round(r)) + "×";
    elRate.style.color = (simSpeed >= 100 && r < simSpeed * 0.85) ? "var(--accent-cyan)" : "var(--gold-bright)";
  }

  // 键盘快捷键
  const keys = new Set();
  function toggleMuteUi() {
    unlockAudio();
    const muted = sfx.toggle();
    document.getElementById("btn-sfx").textContent = muted ? "🔇" : "🔊";
    if (!muted) sfx.play("select");
  }

  window.addEventListener("keydown", e => {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    unlockAudio();
    if (e.key === " ") {
      e.preventDefault();
      setSpeed(simSpeed === 0 ? (prevSpeed || 1) : 0);
    } else if (e.key === "1") { setSpeed(1);
    } else if (e.key === "2") { setSpeed(2);
    } else if (e.key === "3") { setSpeed(10);
    } else if (e.key === "4") { setSpeed(100);
    } else if (e.key === "5") { setSpeed(1000);
    } else if (e.key === "m" || e.key === "M") {
      toggleMuteUi();
    } else if (e.key === "z" || e.key === "Z") {
      document.body.classList.toggle("zen-mode");
    } else if (e.key === "Escape") {
      document.querySelectorAll(".modal-mask.open").forEach(m => m.classList.remove("open"));
      document.body.classList.remove("zen-mode");
      camera.follow = null;
    } else {
      keys.add(e.key.toLowerCase());
    }
  });
  window.addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => { keys.clear(); activeTouches.clear(); dragging = false; });

  // ---- 3. 顶栏按钮、速度档位、自动巡礼与图鉴弹窗绑定 ----
  function setSpeed(spd) {
    if (spd > 0) prevSpeed = spd;
    simSpeed = spd;
    sfx.setSimSpeed(spd);
    rateSimAcc = 0;
    rateWallAcc = 0;
    rateFirstSample = true;
    measuredRate = spd;
    document.querySelectorAll(".spd-btn").forEach(b => {
      b.classList.toggle("active", Number(b.dataset.spd) === spd);
    });
    syncRateDom();
  }
  document.querySelectorAll(".spd-btn").forEach(btn => {
    btn.addEventListener("click", () => { unlockAudio(); sfx.play("click"); setSpeed(Number(btn.dataset.spd)); });
  });

  document.getElementById("btn-follow").addEventListener("click", () => {
    if (!selected || !selected.ref) return;
    unlockAudio(); sfx.play("click");
    camera.follow = camera.follow === selected.ref ? null : selected.ref;
    document.getElementById("btn-follow").textContent = camera.follow ? "🎯 已跟随" : "🎯 跟随";
  });

  document.getElementById("btn-zen").addEventListener("click", () => { unlockAudio(); sfx.play("click"); document.body.classList.add("zen-mode"); });
  document.getElementById("zen-exit").addEventListener("click", () => { unlockAudio(); sfx.play("click"); document.body.classList.remove("zen-mode"); });

  document.getElementById("btn-sfx").addEventListener("click", toggleMuteUi);

  document.getElementById("btn-seed").addEventListener("click", () => {
    unlockAudio(); sfx.play("click");
    selected = null;
    camera.follow = null;
    if (obitToast) obitToast.style.display = "none";
    simInit();
    invalidateTerrainPatches();
    if (world.settlements[0]) {
      camera.x = world.settlements[0].x;
      camera.y = world.settlements[0].y;
    }
    updateHud(true);
  });

  function _shipDisplayName(sh) {
    if (sh.kind === "rescue") return "赤帆沧海救援船";
    if (sh.kind === "boat") return "近海撒网捕鱼轻舟";
    if (sh.trade || sh.kind === "merchant") return "红白海贸商船";
    return sh.state === "stranded" ? "受困待援探索帆船" : "远洋探索帆船";
  }

  // 自动镜头巡礼（聚落 -> 奇观地标 -> 跨海拱桥 -> 不规则农田 -> 山海神兽 -> 四海船队 -> 远洋台风）
  function buildTourSpots() {
    const list = [];
    for (const s of world.settlements) {
      list.push({ title: `城邦 · ${s.name}`, x: s.x, y: s.y, pick: { kind: "terrain", x: s.x, y: s.y } });
    }
    for (const b of world.buildings) {
      if (b.type !== "house" && b.type !== "granary" && isRevealed(b.x, b.y)) {
        const nm = (BUILDING_DEFS[b.type] && BUILDING_DEFS[b.type].name) || b.type;
        list.push({ title: `自由地标 · ${nm}`, x: b.x, y: b.y, pick: { kind: "bldg", ref: b } });
      }
    }
    for (const br of world.bridges) {
      list.push({
        title: `自由跨海拱桥 · ${br.fromName}↔${br.toName}`,
        x: (br.x1 + br.x2) * 0.5, y: (br.y1 + br.y2) * 0.5,
        pick: { kind: "bridge", ref: br },
      });
    }
    for (const f of world.farms.slice(0, 3)) {
      list.push({ title: `等高线多边形${f.crop === "coffee" ? "咖啡园" : "田畴"}`, x: f.cx, y: f.cy, pick: { kind: "farm", ref: f } });
    }
    for (const c of creatures) {
      const cm = CREATURE_META[c.type];
      if (!c.dead && cm && cm.mythic && isRevealed(c.x, c.y)) {
        list.push({ title: `山海瑞兽 · ${cm.name}`, x: c.x, y: c.y, pick: { kind: "creature", ref: c } });
      }
    }
    for (const sh of world.ships) {
      list.push({ title: _shipDisplayName(sh), x: sh.x, y: sh.y, pick: { kind: "ship", ref: sh } });
    }
    if (world.storm) {
      list.push({ title: "🌀 远洋热带台风气旋", x: world.storm.x, y: world.storm.y, pick: { kind: "terrain", x: world.storm.x, y: world.storm.y } });
    }
    return list;
  }

  function stepTour() {
    tour.spots = buildTourSpots();
    if (!tour.spots.length) return;
    tour.idx = tour.idx % tour.spots.length;
    const sp = tour.spots[tour.idx];
    document.getElementById("tour-text").textContent = `🎬 正在巡礼：${sp.title}`;
    selectTarget(sp.pick, true);
    tour.idx = (tour.idx + 1) % tour.spots.length;
    tour.timer = 6.5;
  }

  function stopTour() {
    tour.active = false;
    document.getElementById("btn-tour").classList.remove("active");
    document.getElementById("tour-banner").style.display = "none";
  }

  function toggleTour() {
    if (tour.active) { stopTour(); return; }
    tour.active = true;
    tour.idx = 0;
    document.getElementById("btn-tour").classList.add("active");
    document.getElementById("tour-banner").style.display = "inline-flex";
    stepTour();
  }
  document.getElementById("btn-tour").addEventListener("click", toggleTour);
  document.getElementById("btn-tour-next").addEventListener("click", stepTour);
  document.getElementById("btn-tour-stop").addEventListener("click", stopTour);

  // 弹窗开关
  function openModal(id) { unlockAudio(); sfx.play("modal"); document.getElementById(id).classList.add("open"); }
  document.getElementById("btn-help").addEventListener("click", () => openModal("help-modal"));
  document.getElementById("btn-ver").addEventListener("click", () => openModal("ver-modal"));
  document.getElementById("btn-atlas").addEventListener("click", () => { renderAtlasModal(); openModal("atlas-modal"); });
  document.querySelectorAll("[data-close]").forEach(b => {
    b.addEventListener("click", () => document.getElementById(b.dataset.close).classList.remove("open"));
  });
  document.querySelectorAll(".modal-mask").forEach(m => {
    m.addEventListener("click", e => { if (e.target === m) m.classList.remove("open"); });
  });

  // 移动端底部 Dock
  document.querySelectorAll("[data-mdock]").forEach(b => {
    b.addEventListener("click", () => {
      const k = b.dataset.mdock;
      if (k === "left") {
        document.getElementById("left-col").classList.toggle("mob-open");
        document.getElementById("right-col").classList.remove("mob-open");
      } else if (k === "right") {
        document.getElementById("right-col").classList.toggle("mob-open");
        document.getElementById("left-col").classList.remove("mob-open");
      } else if (k === "atlas") {
        renderAtlasModal(); openModal("atlas-modal");
      } else if (k === "tour") {
        toggleTour();
      }
    });
  });

  // ---- 4. PNG 实景图片存档导出与拖拽/文件读档 ----
  document.getElementById("btn-save").addEventListener("click", () => {
    try {
      renderWorld(ctx, vw, vh, { forceSync: true, selected: selected && selected.ref });
      const dataUrl = cv.toDataURL("image/png");
      const bin = atob(dataUrl.split(",")[1]);
      const pngBytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) pngBytes[i] = bin.charCodeAt(i);

      const jsonStr = saveSerialize();
      const outPng = embedSaveIntoPngBytes(pngBytes, jsonStr);
      const blob = new Blob([outPng], { type: "image/png" });
      const url = URL.createObjectURL(blob);
      const yr = Math.floor(world.time / (SIM.DAY_LEN * SIM.YEAR_DAYS)) + 1;
      const a = document.createElement("a");
      a.href = url;
      a.download = `tiny-world-${BUILD_ID}-year${yr}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      logMsg("已导出内嵌完整连续世界存档的实景 PNG 留影！", "city");
      updateHud(true);
    } catch (err) {
      alert("存档导出失败：" + err.message);
    }
  });

  const fileInput = document.getElementById("file-load");
  document.getElementById("btn-load").addEventListener("click", () => fileInput.click());

  function loadFromFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const bytes = new Uint8Array(reader.result);
        let jsonStr;
        if (bytes[0] === 137 && bytes[1] === 80) {
          jsonStr = extractSaveFromPngBytes(bytes);
        } else {
          jsonStr = new TextDecoder("utf-8").decode(bytes);
        }
        saveDeserialize(jsonStr);
        invalidateTerrainPatches();
        selected = null;
        camera.follow = null;
        if (obitToast) obitToast.style.display = "none";
        if (world.settlements[0]) {
          camera.x = world.settlements[0].x;
          camera.y = world.settlements[0].y;
        }
        logMsg("已从存档完美恢复无格连续群岛时空！", "city");
        updateHud(true);
      } catch (err) {
        alert("读档失败：" + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  }
  fileInput.addEventListener("change", e => {
    loadFromFile(e.target.files[0]);
    fileInput.value = "";
  });
  window.addEventListener("dragover", e => e.preventDefault());
  window.addEventListener("drop", e => {
    e.preventDefault();
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      loadFromFile(e.dataTransfer.files[0]);
    }
  });

  // ---- 5. 名录、编年史、检视面板与文明图鉴更新 ----
  document.querySelectorAll("#roster-tabs .tab-chip").forEach(ch => {
    ch.addEventListener("click", () => {
      rosterTab = ch.dataset.rtab;
      document.querySelectorAll("#roster-tabs .tab-chip").forEach(x => x.classList.toggle("active", x === ch));
      updateRoster();
    });
  });
  document.getElementById("roster-search").addEventListener("input", updateRoster);

  document.querySelectorAll("#log-tabs .tab-chip").forEach(ch => {
    ch.addEventListener("click", () => {
      logFilter = ch.dataset.lcat;
      document.querySelectorAll("#log-tabs .tab-chip").forEach(x => x.classList.toggle("active", x === ch));
      updateLogs();
    });
  });

  document.querySelectorAll("#atlas-tabs .tab-chip").forEach(ch => {
    ch.addEventListener("click", () => {
      atlasTab = ch.dataset.atab;
      document.querySelectorAll("#atlas-tabs .tab-chip").forEach(x => x.classList.toggle("active", x === ch));
      renderAtlasModal();
    });
  });

  const STATE_LABELS = {
    idle: "闲暇信步", walk: "自由行进", work: "辛勤劳作", sleep: "酣然安眠",
    eat: "享用美食", drink: "畅饮甘泉", play: "游园赏景", voyage: "扬帆远航",
  };
  const TERRAIN_NAMES = {
    deep: "远洋深渊", water: "碧波浅海", sand: "弧形暖金沙滩", meadow: "等高线芳草甸",
    foothill: "苍翠山麓", mountain: "皑皑高山岩脊", river: "蜿蜒样条溪流", pond: "人工引水荷塘",
  };

  function _barHtml(label, val, col) {
    const pct = Math.max(0, Math.min(100, Math.round(val)));
    return `<div class="insp-row"><span>${label}</span><b>${pct}%</b></div>
            <div class="insp-bar"><i style="width:${pct}%;background:${col}"></i></div>`;
  }

  function updateInspector() {
    const titleEl = document.getElementById("insp-title");
    const bodyEl = document.getElementById("insp-body");
    if (!selected) return;

    // 若正在跟随或检视的船只已靠岸登岛，无缝切换至登陆船长或释放跟随
    if (selected.kind === "ship" && selected.ref && selected.ref.dead) {
      const wasFollowing = camera.follow === selected.ref;
      if (selected.ref.sailor && !selected.ref.sailor.dead) {
        selected = { kind: "agent", ref: selected.ref.sailor };
        if (wasFollowing) camera.follow = selected.ref;
      } else {
        if (wasFollowing) camera.follow = null;
      }
      document.getElementById("btn-follow").textContent = camera.follow ? "🎯 已跟随" : "🎯 跟随";
    }

    if (selected.kind === "fog") {
      titleEl.textContent = "🌌 未知星渊海雾";
      bodyEl.innerHTML = `坐标 <code>(${selected.x.toFixed(1)}, ${selected.y.toFixed(1)})</code><br/>尚待探险家或远洋帆船点亮极坐标有机视野透镜。`;
      return;
    }

    if (selected.kind === "agent") {
      const a = selected.ref;
      const st = a.mySettlement();
      const jobNm = JOB_NAMES[a.job] || a.job;
      const hobNm = HOBBY_NAMES[a.hobby] || a.hobby;
      const partner = a.partnerId ? agents.find(x => x.id === a.partnerId) : null;
      const friend = a.friendId ? agents.find(x => x.id === a.friendId) : null;
      const carryNm = a.carry ? ((typeof ITEM_NAMES !== "undefined" && ITEM_NAMES[a.carry.item]) || a.carry.item) : "";
      const toolStr = (a.tools && a.tools.length)
        ? a.tools.map(t => (typeof TOOL_NAMES !== "undefined" && TOOL_NAMES[t]) || t).join("、")
        : "";
      const rations = (a.pack || []).filter(p => !p.haul && p.n > 0)
        .map(p => `${(typeof ITEM_NAMES !== "undefined" && ITEM_NAMES[p.item]) || p.item}×${p.n}`).join(" ");
      titleEl.textContent = `${a.sex === "f" ? "👩" : "👨"} ${a.name}（${Math.floor(a.age)}岁）`;
      bodyEl.innerHTML = `
        <div class="insp-row"><span>所属城邦 / 世代</span><b>${st ? st.name : "流民"} · 第 ${a.gen} 代</b></div>
        <div class="insp-row"><span>天职 / 雅好</span><b>${jobNm} · ${hobNm}</b></div>
        <div class="insp-row"><span>当前状态</span><b>${a.dead ? ("已故 · " + a.deathReason) : (STATE_LABELS[a.state] || a.state)}${a.mount ? " 🐎骑乘" : ""}</b></div>
        <div class="insp-row"><span>连续坐标</span><b>(${a.x.toFixed(2)}, ${a.y.toFixed(2)})</b></div>
        <div class="insp-row"><span>百工造诣</span><b>Lv.${Math.floor(a.skill * 10) + 1} (${Math.round(a.skill * 100)}%)</b></div>
        ${toolStr ? `<div class="insp-row"><span>百工器具</span><b style="color:var(--gold-bright)">⚒ ${toolStr}</b></div>` : ""}
        ${partner ? `<div class="insp-row"><span>终身伴侣</span><b>💞 <span class="insp-link" data-agent-jump="${partner.id}">${partner.name}</span>${partner.dead ? " (已故)" : ""}</b></div>` : ""}
        ${friend ? `<div class="insp-row"><span>莫逆挚友</span><b><span class="insp-link" data-agent-jump="${friend.id}">${friend.name}</span></b></div>` : ""}
        ${a.mentor ? `<div class="insp-row"><span>授业恩师</span><b>${a.mentor}</b></div>` : ""}
        ${a.carry ? `<div class="insp-row"><span>肩挑背扛</span><b>${carryNm} ×${a.carry.count}</b></div>` : ""}
        ${rations ? `<div class="insp-row"><span>行囊补给</span><b>🎒 ${rations}</b></div>` : ""}
        ${_barHtml("饱食", a.hunger, "#f0b84e")}
        ${_barHtml("甘润", a.thirst, "#5ec8f2")}
        ${_barHtml("精力", a.energy, "#7dd87d")}
        ${_barHtml("心境", a.mood, "#f48fb1")}
      `;
      return;
    }

    if (selected.kind === "bldg") {
      const b = selected.ref;
      const def = BUILDING_DEFS[b.type] || { name: b.type };
      const st = world.settlements.find(s => s.id === b.settlementId);
      const qPct = ((b.prodT || 0) / (SIM.QUARRY_INTERVAL || 46)) * 100;
      titleEl.textContent = `🏛 ${b.granary ? "中心粮仓" : def.name}`;
      bodyEl.innerHTML = `
        <div class="insp-row"><span>所属聚落</span><b>${st ? st.name : "野外秘境"}</b></div>
        <div class="insp-row"><span>自由坐标 / 占地半径</span><b>(${b.x.toFixed(1)}, ${b.y.toFixed(1)}) · r=${(b.r || 0.85).toFixed(2)}m</b></div>
        ${b.type === "house" ? `<div class="insp-row"><span>营造规制</span><b>${b.stone ? "青石瓦舍" : "暖绘木舍"} · ${b.floors || 1} 层</b></div>` : ""}
        ${b.type === "quarry" ? `<div class="insp-row"><span>石场产出</span><b>青石 +3/周期 · 累计 ${b.totalYield || 0}</b></div>${_barHtml("开采进度", qPct, "#a8b4c4")}` : ""}
        ${b.type === "sandpit" ? `<div class="insp-row"><span>沙场产出</span><b>细沙 +3/周期 · 累计 ${b.totalYield || 0}</b></div>${_barHtml("筛沙进度", qPct, "#e6cf8c")}` : ""}
        ${b.type === "arena" ? `<div class="insp-row"><span>竞技演武加成</span><b>欢聚心境 +26 · 精力 +8</b></div>` : ""}
        ${b.type === "ruin" ? `<div class="insp-row"><span>考古发掘进度</span><b>已勘探 ${b.surveyed || 0} / 2 次</b></div>` : ""}
      `;
      return;
    }

    if (selected.kind === "farm") {
      const f = selected.ref;
      const deg = Math.round(((f.furrowAngle || 0) * 180) / Math.PI);
      titleEl.textContent = `🌾 不规则多边形${f.crop === "coffee" ? "咖啡庄园" : "有机田畴"}`;
      bodyEl.innerHTML = `
        <div class="insp-row"><span>多边形顶点数 / 面积</span><b>${f.poly.length} 边形 · ${(f.area || 12).toFixed(1)} m²</b></div>
        <div class="insp-row"><span>等高线犁沟走向</span><b>${deg}° 顺坡切线垄作</b></div>
        <div class="insp-row"><span>水源润泽</span><b>${f.irrigated ? "💧 活水润泽" : "⏳ 待引泉雨"}</b></div>
        ${_barHtml("作物成熟度", (f.maturity || 0) * 100, "#e6c152")}
      `;
      return;
    }

    if (selected.kind === "pasture") {
      const p = selected.ref;
      const herd = creatures.filter(c => !c.dead && c.pastureId === p.id).length;
      titleEl.textContent = `🐄 多边形木栏牧场`;
      bodyEl.innerHTML = `
        <div class="insp-row"><span>围栏边数 / 牧门</span><b>${p.poly.length} 段原木栏 · 敞开散养牧门</b></div>
        <div class="insp-row"><span>在栏畜群</span><b>${herd} 头牛羊/羊驼</b></div>
        <div class="insp-row"><span>中心坐标</span><b>(${p.cx.toFixed(1)}, ${p.cy.toFixed(1)})</b></div>
      `;
      return;
    }

    if (selected.kind === "bridge") {
      const br = selected.ref;
      const ang = Math.round((Math.atan2(br.y2 - br.y1, br.x2 - br.x1) * 180) / Math.PI);
      titleEl.textContent = `🌉 自由角度跨海木石拱桥`;
      bodyEl.innerHTML = `
        <div class="insp-row"><span>连通两岸</span><b>${br.fromName} ↔ ${br.toName}</b></div>
        <div class="insp-row"><span>跨海净跨 / 走向方位角</span><b>${(br.length || 0).toFixed(1)} m · ${ang}°</b></div>
        <div class="insp-row"><span>工程状态</span><b>${br.done ? "✅ 已合龙通车 (行速 ×1.18)" : `🔨 架设中 ${Math.round((br.progress / br.need) * 100)}%`}</b></div>
      `;
      return;
    }

    if (selected.kind === "road") {
      const ed = selected.ref;
      const tier = roadTierOf(ed.traffic);
      const tName = ["荒草", "草间踏痕 (×1.06)", "蜿蜒砂土径 (×1.13)", "青石路灯长街 (×1.22)"][tier];
      titleEl.textContent = `🛤 渴望路径自然弯道`;
      bodyEl.innerHTML = `
        <div class="insp-row"><span>演化等级</span><b>${tName}</b></div>
        <div class="insp-row"><span>累计行人踩踏流量</span><b>${ed.traffic.toFixed(1)} 人次</b></div>
        <div class="insp-row"><span>街灯配置</span><b>${tier === 3 && ed.lamp ? "🏮 铁艺暖光夜灯" : "自然路肩"}</b></div>
      `;
      return;
    }

    if (selected.kind === "ship") {
      const sh = selected.ref;
      const cur = typeof oceanCurrentAt === "function" ? oceanCurrentAt(sh.x, sh.y) : { speed: 0, deg: 0 };
      const cargoNm = sh.trade ? ((typeof ITEM_NAMES !== "undefined" && ITEM_NAMES[sh.cargoItem]) || sh.cargoItem) : "";
      const dstCity = sh.toSettleId ? world.settlements.find(s => s.id === sh.toSettleId) : null;
      let shipIcon = "⛵", holdInfo = `淡水干粮 ${Math.round(sh.prov || 0)}`, stateInfo = "破浪远航";
      if (sh.kind === "rescue") {
        shipIcon = "🛟";
        stateInfo = sh.state === "outbound" ? "火速驰援受困帆船" : "完成救援返港";
        holdInfo = `救援补给 ${Math.round(sh.prov || 28)}`;
      } else if (sh.kind === "boat") {
        shipIcon = "🛶";
        stateInfo = sh.state === "fishing" ? "撒网捕捞中" : sh.state === "return" ? "满载归航" : "驶往渔场";
        holdInfo = `鲜鱼舱载 ${sh.hold || 0}`;
      } else if (sh.trade) {
        stateInfo = dstCity ? `驶往「${dstCity.name}」` : "海上通商";
        holdInfo = `${cargoNm} ×${sh.cargoAmt}`;
      } else if (sh.state === "stranded") {
        stateInfo = "🆘 淡水耗尽抛锚待援";
      } else if (sh.state === "return") {
        stateInfo = "顺流返航母港";
      }
      titleEl.textContent = `${shipIcon} ${_shipDisplayName(sh)}`;
      bodyEl.innerHTML = `
        <div class="insp-row"><span>掌舵船长</span><b>${sh.sailor ? `<span class="insp-link" data-agent-jump="${sh.sailor.id}">${sh.sailor.name}</span>` : (sh.kind === "rescue" ? "港务救援队" : "海贸船队")}</b></div>
        <div class="insp-row"><span>航行状态</span><b>${stateInfo}</b></div>
        <div class="insp-row"><span>航向 / 位置</span><b>${Math.round(((sh.ang || 0) * 180) / Math.PI)}° · (${sh.x.toFixed(1)}, ${sh.y.toFixed(1)})</b></div>
        <div class="insp-row"><span>舱载 / 补给</span><b>${holdInfo}</b></div>
        <div class="insp-row"><span>海域洋流</span><b>🌊 ${cur.speed.toFixed(2)} m/s (${cur.deg}°)</b></div>
      `;
      return;
    }

    if (selected.kind === "creature") {
      const c = selected.ref;
      const cm = CREATURE_META[c.type] || { name: c.type };
      const bless = cm.blessing || cm.aura || "";
      const owner = c.ownerId ? agents.find(a => a.id === c.ownerId) : null;
      titleEl.textContent = `${cm.mythic ? "✨ 山海瑞兽 · " : "🐾 "}${cm.name}`;
      bodyEl.innerHTML = `
        <div class="insp-row"><span>生态分类</span><b>${cm.mythic ? "《山海经》祥瑞神兽" : cm.tamable ? "可结缘伙伴生灵" : "群岛原生生灵"}</b></div>
        <div class="insp-row"><span>羁绊状态</span><b>${c.tamed ? `💛 已结缘${owner ? ` (<span class="insp-link" data-agent-jump="${owner.id}">${owner.name}</span>)` : ""}` : "自由栖息"}</b></div>
        <div class="insp-row"><span>连续坐标</span><b>(${c.x.toFixed(1)}, ${c.y.toFixed(1)})</b></div>
        ${bless ? `<div style="margin-top:4px;color:var(--accent-cyan)">✨ ${bless}</div>` : ""}
        ${cm.lore ? `<div style="margin-top:3px;font-size:11.5px;color:var(--text-muted)">${cm.lore}</div>` : ""}
      `;
      return;
    }

    if (selected.kind === "terrain") {
      const tk = terrainKindAt(selected.x, selected.y);
      const elev = rawElevationAt(selected.x, selected.y);
      const moist = moistureAt(selected.x, selected.y);
      const sl = slopeAt(selected.x, selected.y);
      const isSea = tk === "deep" || tk === "water";
      const cur = (isSea && typeof oceanCurrentAt === "function") ? oceanCurrentAt(selected.x, selected.y) : null;
      const inStorm = world.storm && Math.hypot(selected.x - world.storm.x, selected.y - world.storm.y) <= world.storm.r;
      titleEl.textContent = `🗺 ${TERRAIN_NAMES[tk] || tk}`;
      bodyEl.innerHTML = `
        <div class="insp-row"><span>连续世界坐标</span><b>(${selected.x.toFixed(2)}, ${selected.y.toFixed(2)})</b></div>
        <div class="insp-row"><span>标量高程 / 坡度梯度</span><b>${elev.toFixed(3)} · ∇=${sl.mag.toFixed(3)}</b></div>
        <div class="insp-row"><span>生态湿度场</span><b>${Math.round(moist * 100)}%</b></div>
        ${cur ? `<div class="insp-row"><span>远洋环流流速</span><b>🌊 ${cur.speed.toFixed(2)} m/s · 流向 ${cur.deg}°</b></div>` : ""}
        ${inStorm ? `<div class="insp-row"><span>海况气象</span><b style="color:#8cd4ff">🌀 热带台风圈过境</b></div>` : ""}
        <div class="insp-row"><span>通行性</span><b>${isWalkablePoint(selected.x, selected.y) ? "✅ 360° 自由可通行" : "🌊 水域或陡峭岩峰"}</b></div>
      `;
    }
  }

  function updateRoster() {
    const listEl = document.getElementById("roster-list");
    const cntEl = document.getElementById("roster-count");
    const q = (document.getElementById("roster-search").value || "").trim().toLowerCase();
    const items = [];

    if (rosterTab === "agents") {
      const live = agents.filter(a => !a.dead);
      cntEl.textContent = live.length + " 人";
      for (const a of live) {
        const jn = JOB_NAMES[a.job] || a.job;
        if (q && !a.name.toLowerCase().includes(q) && !jn.includes(q)) continue;
        const heart = a.partnerId ? " 💞" : "";
        items.push({
          title: `${a.name}${heart} <span class="roster-sub">· ${Math.floor(a.age)}岁</span>`,
          sub: `${jn} · ${STATE_LABELS[a.state] || a.state}`,
          sel: selected && selected.ref === a,
          onClick: () => selectTarget({ kind: "agent", ref: a }, true),
        });
      }
    } else if (rosterTab === "cities") {
      cntEl.textContent = world.settlements.length + " 邦";
      for (const s of world.settlements) {
        if (q && !s.name.toLowerCase().includes(q)) continue;
        const lvNm = ["定居点", "村庄", "城镇", "城市"][s.level || 0];
        const sk = ensureStock(s);
        items.push({
          title: `🏛 ${s.name} <span class="roster-sub">· ${lvNm}</span>`,
          sub: `粮${Math.round(sk.food)} 木${Math.round(sk.wood)} 石${Math.round(sk.stone)} 沙${Math.round(sk.sand || 0)} 饮${(sk.beer || 0) + (sk.juice || 0) + (sk.coffee || 0)}`,
          sel: false,
          onClick: () => selectTarget({ kind: "terrain", x: s.x, y: s.y }, true),
        });
      }
    } else if (rosterTab === "wonders") {
      const specials = world.buildings.filter(b => b.type !== "house" && b.type !== "granary" && isRevealed(b.x, b.y));
      cntEl.textContent = (specials.length + world.bridges.length + world.farms.length) + " 处";
      for (const br of world.bridges) {
        items.push({
          title: `🌉 跨海拱桥 · ${br.fromName}↔${br.toName}`,
          sub: br.done ? `净跨 ${br.length.toFixed(1)}m · 已贯通` : "施工架设中",
          sel: selected && selected.ref === br,
          onClick: () => selectTarget({ kind: "bridge", ref: br }, true),
        });
      }
      for (const b of specials) {
        const nm = (BUILDING_DEFS[b.type] && BUILDING_DEFS[b.type].name) || b.type;
        if (q && !nm.includes(q)) continue;
        items.push({
          title: `🏛 ${nm}`,
          sub: `(${b.x.toFixed(1)}, ${b.y.toFixed(1)})`,
          sel: selected && selected.ref === b,
          onClick: () => selectTarget({ kind: "bldg", ref: b }, true),
        });
      }
      for (const f of world.farms) {
        const nm = f.crop === "coffee" ? "多边形咖啡园" : "多边形有机田畴";
        if (q && !nm.includes(q)) continue;
        items.push({
          title: `🌾 ${nm} (${f.poly.length}边形)`,
          sub: `成熟 ${Math.round((f.maturity || 0) * 100)}%`,
          sel: selected && selected.ref === f,
          onClick: () => selectTarget({ kind: "farm", ref: f }, true),
        });
      }
    } else if (rosterTab === "creatures") {
      const vis = creatures.filter(c => !c.dead && isRevealed(c.x, c.y));
      cntEl.textContent = vis.length + " 只";
      vis.sort((a, b) => ((CREATURE_META[b.type] && CREATURE_META[b.type].mythic) ? 1 : 0) - ((CREATURE_META[a.type] && CREATURE_META[a.type].mythic) ? 1 : 0));
      for (const c of vis.slice(0, 80)) {
        const cm = CREATURE_META[c.type] || { name: c.type };
        if (q && !cm.name.includes(q)) continue;
        items.push({
          title: `${cm.mythic ? "✨ " : "🐾 "}${cm.name}`,
          sub: c.tamed ? "已结缘伙伴" : `(${c.x.toFixed(0)}, ${c.y.toFixed(0)})`,
          sel: selected && selected.ref === c,
          onClick: () => selectTarget({ kind: "creature", ref: c }, true),
        });
      }
    }

    listEl.innerHTML = "";
    for (let i = 0; i < Math.min(90, items.length); i++) {
      const it = items[i];
      const div = document.createElement("div");
      div.className = "roster-item" + (it.sel ? " sel" : "");
      div.innerHTML = `<div>${it.title}</div><div class="roster-sub">${it.sub}</div>`;
      div.addEventListener("click", () => { sfx.play("click"); it.onClick(); });
      listEl.appendChild(div);
    }
  }

  function updateLogs() {
    const listEl = document.getElementById("log-list");
    const rows = [];
    for (let i = world.logs.length - 1; i >= 0 && rows.length < 45; i--) {
      const lg = world.logs[i];
      if (logFilter !== "all" && lg.cat !== logFilter) continue;
      const yr = Math.floor(lg.t / (SIM.DAY_LEN * SIM.YEAR_DAYS)) + 1;
      rows.push(`<div class="log-entry cat-${lg.cat || "life"}"><span class="log-time">[${yr}年]</span>${lg.text}</div>`);
    }
    listEl.innerHTML = rows.join("");
  }

  function renderAtlasModal() {
    const chart = document.getElementById("atlas-chart");
    const jobsEl = document.getElementById("atlas-jobs");
    const body = document.getElementById("atlas-body");
    const g = chart.getContext("2d");
    const W = chart.width, H = chart.height;
    g.clearRect(0, 0, W, H);

    // 1. 绘制人口（暖金线）、总存粮（翡翠线）与平均心境（柔粉线）历史曲线
    const hist = world.history;
    if (hist.length >= 2) {
      let maxPop = 20, maxFood = 60;
      for (const h of hist) { if (h.pop > maxPop) maxPop = h.pop; if (h.food > maxFood) maxFood = h.food; }
      const drawCurve = (key, maxV, col) => {
        g.strokeStyle = col; g.lineWidth = 2; g.beginPath();
        for (let i = 0; i < hist.length; i++) {
          const x = 16 + (i / (hist.length - 1)) * (W - 32);
          const y = H - 18 - ((hist[i][key] || 0) / maxV) * (H - 36);
          if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
        }
        g.stroke();
      };
      drawCurve("food", maxFood, "#6be6a8");
      drawCurve("mood", 100, "#f49ac0");
      drawCurve("pop", maxPop, "#f2cf78");
      g.font = "12px sans-serif";
      g.fillStyle = "#f2cf78"; g.fillText(`● 人口峰值 ${maxPop}`, 18, 18);
      g.fillStyle = "#6be6a8"; g.fillText(`● 存粮峰值 ${maxFood}`, 132, 18);
      const lastMood = hist[hist.length - 1].mood || 85;
      g.fillStyle = "#f49ac0"; g.fillText(`● 心境均值 ${lastMood}%`, 254, 18);
    }

    // 2. 百业职司分布条与良缘植林概览
    if (jobsEl) {
      const live = agents.filter(a => !a.dead);
      const jColors = {
        farmer: "#98cf58", woodcutter: "#52a868", miner: "#9aa8be",
        builder: "#e8a852", fisher: "#5cc4e8", hunter: "#d67258", explorer: "#b984f0",
      };
      const counts = {};
      for (const k in JOB_NAMES) counts[k] = 0;
      for (const a of live) counts[a.job] = (counts[a.job] || 0) + 1;
      const tot = Math.max(1, live.length);
      const segs = [], legends = [];
      for (const k in JOB_NAMES) {
        const c = counts[k] || 0;
        if (c <= 0) continue;
        segs.push(`<i style="width:${((c / tot) * 100).toFixed(1)}%;background:${jColors[k] || "#ccc"};display:block;height:100%" title="${JOB_NAMES[k]} ${c}人"></i>`);
        legends.push(`<span style="display:inline-flex;align-items:center;gap:4px"><i style="width:8px;height:8px;border-radius:50%;background:${jColors[k]};display:inline-block"></i>${JOB_NAMES[k]} ${c}</span>`);
      }
      jobsEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-muted);margin-bottom:4px">
          <span>百业职司自治分布（在世 ${live.length} 人）</span>
          <span>💞 良缘 ${world.marriageCount || 0} 对 · 🌱 植林 ${world.replantCount || 0} 株</span>
        </div>
        <div style="display:flex;height:7px;border-radius:4px;overflow:hidden;background:rgba(255,255,255,0.08)">${segs.join("")}</div>
        <div style="display:flex;flex-wrap:wrap;gap:9px;margin-top:5px;font-size:11px;color:var(--text-muted)">${legends.join("")}</div>
      `;
    }

    const cards = [];
    if (atlasTab === "overview" || atlasTab === "epics") {
      for (const ep of world.epics.slice().reverse()) {
        const yr = Math.floor(ep.t / (SIM.DAY_LEN * SIM.YEAR_DAYS)) + 1;
        cards.push(`<div class="atlas-tile" data-jump="${ep.x},${ep.y}">
          <div style="font-weight:600;color:var(--gold-bright)">${ep.icon} ${ep.title}</div>
          <div class="roster-sub" style="margin-top:4px">第 ${yr} 年 · ${ep.desc}</div>
        </div>`);
      }
    } else if (atlasTab === "fleet") {
      cards.push(`<div class="atlas-tile">
        <div style="font-weight:600;color:var(--gold-bright)">📦 城际双向海贸</div>
        <div class="roster-sub" style="margin-top:4px">累计完成 ${world.tradeCount || 0} 航次六品类互通</div>
      </div>`);
      cards.push(`<div class="atlas-tile">
        <div style="font-weight:600;color:var(--accent-cyan)">🛶 近海渔舟归舱</div>
        <div class="roster-sub" style="margin-top:4px">累计满载归港 ${world.fishCatchCount || 0} 船次</div>
      </div>`);
      cards.push(`<div class="atlas-tile">
        <div style="font-weight:600;color:#ff8b98">🛟 沧海孤帆驰援</div>
        <div class="roster-sub" style="margin-top:4px">赤帆救援船累计接应 ${world.rescueCount || 0} 次</div>
      </div>`);
      cards.push(`<div class="atlas-tile">
        <div style="font-weight:600;color:#98cf58">🏝 疏浚与填海造陆</div>
        <div class="roster-sub" style="margin-top:4px">累计完成连续海床工程 ${world.earthworkCount || 0} 处</div>
      </div>`);
      for (const sh of world.ships) {
        const sub = sh.trade
          ? `运载 ${(ITEM_NAMES[sh.cargoItem] || sh.cargoItem)} ×${sh.cargoAmt}`
          : sh.kind === "boat"
          ? `${sh.state === "fishing" ? "撒网中" : "航行中"} · 渔获 ${sh.hold || 0}`
          : sh.kind === "rescue"
          ? `驰援航向 (${sh.x.toFixed(0)}, ${sh.y.toFixed(0)})`
          : `${sh.state === "stranded" ? "🆘 抛锚待援" : `补给 ${Math.round(sh.prov || 0)}`} · ${sh.sailor ? sh.sailor.name : "水手"}`;
        cards.push(`<div class="atlas-tile" data-jump="${sh.x},${sh.y}">
          <div style="font-weight:600;color:var(--accent-cyan)">⛵ ${_shipDisplayName(sh)}</div>
          <div class="roster-sub" style="margin-top:4px">${sub}（点击跳转）</div>
        </div>`);
      }
    } else if (atlasTab === "relics") {
      for (const rc of RELIC_CATALOG) {
        const found = world.relics.find(r => r.catId === rc.id);
        cards.push(`<div class="atlas-tile">
          <div style="font-weight:600;color:${found ? "var(--gold-bright)" : "var(--text-muted)"}">${rc.icon} ${rc.name}</div>
          <div class="roster-sub" style="margin-top:4px">${found ? (found.housed ? "🏛 已供奉于藏品阁 · " + rc.blessing : "🎒 已出土待建阁供奉") : "🔒 深藏于远岛上古遗迹"}</div>
        </div>`);
      }
    } else if (atlasTab === "clans") {
      const clanCount = new Map();
      const clanPairs = new Map();
      for (const a of agents) {
        if (!a.dead) {
          clanCount.set(a.surname, (clanCount.get(a.surname) || 0) + 1);
          if (a.partnerId) clanPairs.set(a.surname, (clanPairs.get(a.surname) || 0) + 1);
        }
      }
      const sorted = Array.from(clanCount.entries()).sort((a, b) => b[1] - a[1]);
      for (const [sur, cnt] of sorted) {
        const wed = clanPairs.get(sur) || 0;
        cards.push(`<div class="atlas-tile">
          <div style="font-weight:600;color:var(--gold-bright)">🏮 ${sur}氏宗族</div>
          <div class="roster-sub" style="margin-top:4px">现存族人 ${cnt} 人 · 已婚 ${wed} 人 · 绵延至第 ${world.maxGen} 代</div>
        </div>`);
      }
    } else if (atlasTab === "mythic") {
      for (const k in CREATURE_META) {
        const cm = CREATURE_META[k];
        if (!cm.mythic) continue;
        const inst = creatures.find(c => !c.dead && c.type === k);
        const bless = cm.blessing || cm.aura || "祥瑞护佑";
        cards.push(`<div class="atlas-tile" ${inst ? `data-jump="${inst.x},${inst.y}"` : ""}>
          <div style="font-weight:600;color:${inst ? "var(--accent-cyan)" : "var(--text-muted)"}">✨ ${cm.name}</div>
          <div class="roster-sub" style="margin-top:4px">${inst ? "已降临群岛 · " + bless : "待文明繁荣感召降临 · " + bless}</div>
        </div>`);
      }
    }
    body.innerHTML = cards.join("") || `<div class="roster-sub">随着无格文明演进，此处将铭刻更多史诗与奇珍。</div>`;
    body.querySelectorAll("[data-jump]").forEach(el => {
      el.addEventListener("click", () => {
        const [jx, jy] = el.dataset.jump.split(",").map(Number);
        camera.follow = null;
        camera.x = jx; camera.y = jy;
        document.getElementById("atlas-modal").classList.remove("open");
      });
    });
  }

  function updateHud(force) {
    const now = performance.now();
    if (!force && now - lastHudT < 380) return;
    lastHudT = now;

    const yr = Math.floor(world.time / (SIM.DAY_LEN * SIM.YEAR_DAYS)) + 1;
    const snMap = { spring: "春", summer: "夏", autumn: "秋", winter: "冬" };
    document.getElementById("st-year").textContent = `第 ${yr} 年 · ${snMap[seasonOf(world.time)]}`;
    document.getElementById("st-era").textContent = ERAS[world.era] ? ERAS[world.era].name : "石器时代";
    document.getElementById("st-pop").textContent = agents.filter(a => !a.dead).length;
    document.getElementById("st-food").textContent = totalFood();
    document.getElementById("st-cities").textContent = world.settlements.length;
    document.getElementById("st-roads").textContent = world.roadEdges.filter(e => roadTierOf(e.traffic) >= 2).length;

    const isNight = world.timeOfDay > SIM.NIGHT_START || world.timeOfDay < SIM.NIGHT_END;
    let skyTxt = isNight ? "🌙 星夜" : "☀️ 晴朗";
    if (world.storm) skyTxt = "🌀 台风过境";
    else if (world.festival) skyTxt = "🏮 " + world.festival.name;
    else if (world.aurora) skyTxt = "🌌 极光";
    else if (world.rainbow) skyTxt = "🌈 双彩虹";
    else if (world.mirage) skyTxt = "🏯 蜃楼";
    else if (world.rain) skyTxt = "🌧 甘霖";
    document.getElementById("st-sky").textContent = skyTxt;
    syncRateDom();

    updateInspector();
    updateRoster();
    updateLogs();

    if (force || now - lastMiniT > 950) {
      lastMiniT = now;
      renderMinimap(mcv, vw, vh);
    }
  }

  // ---- 6. 主帧循环（含实测加速倍率计量与 12ms 帧模拟时间预算） ----
  let lastFrame = performance.now();
  function frame(now) {
    const rawWallDt = (now - lastFrame) / 1000;
    lastFrame = now;
    const realDt = Math.min(0.08, Math.max(0.001, rawWallDt));

    if (obituaryTimer > 0) {
      obituaryTimer -= realDt;
      if (obituaryTimer <= 0 && obitToast) obitToast.style.display = "none";
    }

    // 键盘平滑移镜
    const panSpd = (14 / camera.zoom) * realDt;
    if (keys.has("w") || keys.has("arrowup")) { camera.y -= panSpd; camera.follow = null; }
    if (keys.has("s") || keys.has("arrowdown")) { camera.y += panSpd; camera.follow = null; }
    if (keys.has("a") || keys.has("arrowleft")) { camera.x -= panSpd; camera.follow = null; }
    if (keys.has("d") || keys.has("arrowright")) { camera.x += panSpd; camera.follow = null; }

    if (tour.active) {
      tour.timer -= realDt;
      if (tour.timer <= 0) stepTour();
    }

    const tSimBefore = world.time;
    if (simSpeed > 0) {
      const totalSimDt = realDt * simSpeed;
      if (simSpeed <= 10) {
        const steps = Math.max(1, Math.ceil(totalSimDt / 0.085));
        const subDt = totalSimDt / steps;
        for (let s = 0; s < steps; s++) simUpdate(subDt);
      } else {
        const steps = Math.max(1, Math.min(1200, Math.ceil(totalSimDt / 0.12)));
        const subDt = totalSimDt / steps;
        const tStep0 = performance.now();
        for (let s = 0; s < steps; s++) {
          simUpdate(subDt);
          if ((s & 15) === 15 && performance.now() - tStep0 > 12) break;
        }
      }
    }

    // 统计真实物理秒内的有效模拟推进倍率（切后台 >0.5s 的异常长帧跳过采样）
    if (rawWallDt > 0 && rawWallDt <= 0.5) {
      rateSimAcc += Math.max(0, world.time - tSimBefore);
      rateWallAcc += rawWallDt;
      const win = rateFirstSample ? 0.12 : 0.42;
      if (rateWallAcc >= win) {
        measuredRate = simSpeed === 0 ? 0 : (rateSimAcc / rateWallAcc);
        rateSimAcc = 0;
        rateWallAcc = 0;
        rateFirstSample = false;
        syncRateDom();
      }
    } else if (rawWallDt > 0.5) {
      rateSimAcc = 0;
      rateWallAcc = 0;
    }

    sfx.tick(realDt);
    renderFlip = !renderFlip;
    if (simSpeed < 100 || renderFlip) {
      renderWorld(ctx, vw, vh, { selected: selected && selected.ref });
    }
    updateHud(false);
    requestAnimationFrame(frame);
  }

  updateHud(true);
  requestAnimationFrame(frame);
})();
