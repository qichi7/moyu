"use strict";
// ============ 主入口：主循环 / 相机输入 / 纯观察者 UI / 微缩图导航 ============

(function main() {
  const el = id => document.getElementById(id);   // DOM 快捷查找，全文件唯一定义（必须先于所有使用，防 TDZ）
  const canvas = el("cv");
  const ctx = canvas.getContext("2d");
  let CW = 0, CH = 0;

  function resize() {
    // DPR 适配：canvas 按设备像素烘焙，CSS 尺寸保持逻辑像素——retina 上像素画更细腻
    const dpr = window.devicePixelRatio || 1;
    CW = window.innerWidth;
    CH = window.innerHeight;
    canvas.width = Math.max(1, Math.round(CW * dpr));
    canvas.height = Math.max(1, Math.round(CH * dpr));
    canvas.style.width = CW + "px";
    canvas.style.height = CH + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);
  resize();

  // ---- HTML 转义（防特殊字符破坏面板结构） ----
  const escHtml = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // ---- 相机输入（Pointer Events：统一鼠标与触摸；单指拖拽/点按拾取，双指捏合+平移缩放，触屏双击快捷缩放） ----
  const isMobileUI = () => CW > 0 && CW <= 768;
  let setMobileDrawer = () => {};
  let dragging = false, lastMX = 0, lastMY = 0;
  let downX = 0, downY = 0, downT = 0;   // 用于区分拖拽与点按
  let lastTapT = 0, lastTapX = 0, lastTapY = 0;
  let camTween = null;        // 平滑飞行插值状态
  const pointers = new Map(); // 活动指针表（多指捏合）
  let pinchDist = 0, pinchMidX = 0, pinchMidY = 0;

  canvas.addEventListener("pointerdown", e => {
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    camTween = null;
    followMode = false; syncFollowBtn();   // 用户拖动视角即退出跟随
    if (pointers.size === 1) {
      dragging = true; lastMX = e.clientX; lastMY = e.clientY;
      downX = e.clientX; downY = e.clientY; downT = performance.now();
    } else if (pointers.size >= 2) {
      dragging = false;
      downT = 0;   // 双指手势结束后禁止误触发单指点选
      const pts = [...pointers.values()];
      pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchMidX = (pts[0].x + pts[1].x) / 2;
      pinchMidY = (pts[0].y + pts[1].y) / 2;
    }
  });
  canvas.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      // 双指捏合缩放 + 双指中点同步平移
      const pts = [...pointers.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
      const s = TILE_PX * camera.zoom;
      if (s > 0) {
        camera.x -= (mx - pinchMidX) / s;
        camera.y -= (my - pinchMidY) / s;
      }
      if (pinchDist > 4 && d > 4) applyZoom(camera.zoom * (d / pinchDist), mx, my);
      pinchDist = d; pinchMidX = mx; pinchMidY = my;
      return;
    }
    if (dragging) {
      const s = TILE_PX * camera.zoom;
      camera.x -= (e.clientX - lastMX) / s;
      camera.y -= (e.clientY - lastMY) / s;
      lastMX = e.clientX; lastMY = e.clientY;
      clampCam();
    }
  });
  window.addEventListener("pointerup", e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size === 0 && dragging) {
      dragging = false;
      const isTouch = e.pointerType === "touch";
      const slop = isTouch ? 14 : 8;
      const nowT = performance.now();
      // 点按拾取：位移小 + 时间短（触屏放宽 14px 手指滚动容差）
      if (downT > 0 && Math.hypot(e.clientX - downX, e.clientY - downY) < slop && nowT - downT < 600) {
        if (isMobileUI()) setMobileDrawer(null);
        const hitEntity = handlePick(e);
        if (isTouch && !hitEntity) {
          if (nowT - lastTapT < 320 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 28) {
            const targetZ = camera.zoom < 3.4 ? Math.min(4.2, camera.zoom * 1.65) : 1.6;
            applyZoom(targetZ, e.clientX, e.clientY);
            if (infoPanel) infoPanel.classList.add("hidden");
            lastTapT = 0;
          } else {
            lastTapT = nowT; lastTapX = e.clientX; lastTapY = e.clientY;
          }
        } else {
          lastTapT = 0;
        }
      }
    }
    if (pointers.size === 1) {   // 双指抬起一指 → 回到单指拖拽（不触发点选）
      const p = [...pointers.values()][0];
      dragging = true; lastMX = p.x; lastMY = p.y; downT = 0;
    }
  });
  canvas.addEventListener("pointercancel", e => {
    pointers.delete(e.pointerId);
    dragging = false; downT = 0;
  });
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    camTween = null;
    const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;   // 缓速缩放
    applyZoom(camera.zoom * factor, e.clientX, e.clientY);
  }, { passive: false });

  // 统一缩放入口：nz 新倍率，(ax,ay) 屏幕锚点
  function applyZoom(nz, ax, ay) {
    nz = Math.min(6, Math.max(0.1, nz));
    const s0 = TILE_PX * camera.zoom, s1 = TILE_PX * nz;
    camera.x += (ax - CW / 2) * (1 / s0 - 1 / s1);
    camera.y += (ay - CH / 2) * (1 / s0 - 1 / s1);
    camera.zoom = nz;
    clampCam();
    syncZoomUI();
  }

  // 滑动轴与滚轮双向同步
  function syncZoomUI() {
    const sl = el("zoom-slider");
    if (sl && +sl.value !== camera.zoom) sl.value = camera.zoom.toFixed(2);
    const zl = el("zoom-label");
    if (zl) zl.textContent = camera.zoom.toFixed(1) + "×";
  }
  const zoomSlider = el("zoom-slider");
  if (zoomSlider) {
    zoomSlider.addEventListener("input", () => applyZoom(+zoomSlider.value, CW / 2, CH / 2));
  }

  // 无限地图：相机不做边界限制（迷路可用「回原点」或微缩图点击归位）
  function clampCam() {}

  // ---- 速度控制 ----
  let speed = 1;
  const speedBtns = {};
  function setSpeed(v) {
    speed = v;
    if (typeof sfx.setSimSpeed === "function") sfx.setSimSpeed(v);
    for (const k in speedBtns) speedBtns[k].classList.toggle("active", +k === v);
  }
  ["pause", "s1", "s2", "s10", "s100", "s1000"].forEach(id => {
    const b = el(id);
    if (!b) return;
    speedBtns[b.dataset.v] = b;
    b.addEventListener("click", () => { sfx.play("click"); setSpeed(+b.dataset.v); });
  });

  // ---- 音效：首次手势解锁 AudioContext（浏览器自动播放策略） ----
  function ensureAudio() { sfx.init(); sfx.resume(); }
  window.addEventListener("pointerdown", ensureAudio);
  window.addEventListener("keydown", ensureAudio);

  // ---- 回原点：平滑飞行（easeInOutCubic，zoom 同步缓动） ----
  function flyHome() {
    followMode = false; syncFollowBtn();
    const tx = world.store ? world.store.x : 0;
    const ty = world.store ? world.store.y : 0;
    const dist = Math.hypot(camera.x - tx, camera.y - ty);
    camTween = {
      x0: camera.x, y0: camera.y, x1: tx, y1: ty,
      z0: camera.zoom, z1: Math.max(camera.zoom, 1.2), t: 0,
      dur: Math.min(2.6, 0.5 + dist / 300),
    };
    sfx.play("click");
  }
  const goHomeBtn = el("go-home");
  if (goHomeBtn) goHomeBtn.addEventListener("click", flyHome);

  const sfxBtn = el("sfx-toggle");
  function toggleSfxUi() {
    ensureAudio();
    const m = sfx.toggle();
    if (sfxBtn) sfxBtn.textContent = m ? "音效:关" : "音效:开";
    if (!m) sfx.play("select");
  }
  if (sfxBtn) {
    sfxBtn.addEventListener("click", toggleSfxUi);
  }

  // ---- 启动模拟（每次开局随机生成一张新地图；测试用固定种子）----
  simInit(Math.floor(Math.random() * 1e9));
  camera.x = world.store.x; camera.y = world.store.y;
  syncZoomUI();

  // ---- 主循环：固定步长模拟 ----
  const STEP = 1 / 30;
  let acc = 0, lastT = performance.now();
  let simStepsAcc = 0, rateCd = 0, rateVal = 0;   // 实际速率统计（sim 秒/真实秒，0.5s 刷新）
  let renderFlip = false;                         // 高倍速隔帧渲染标记
  let lastPhase = "day";
  // 视觉昼夜时钟：与模拟逻辑分离——速度 ≤10× 时与模拟时间一致，超过后封顶 10×（明暗不随加速飙升）
  let visualTod = 0.3;
  // 波光时钟：暂停时海面停止流动，播放时匀速（与倍速无关）
  let waveT = 0;
  function frame(now) {
    const realDt = Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    acc += realDt * speed;
    const maxSteps = speed > 100 ? 1200 : speed > 10 ? 240 : 12;
    let n = 0;
    if (speed > 0) {
      const t0 = performance.now();
      while (acc >= STEP && n < maxSteps) {
        simUpdate(STEP);
        acc -= STEP; n++;
        if ((n & 15) === 0 && performance.now() - t0 > 6) break;
      }
    }
    if (n === 0 && acc >= STEP) { simUpdate(STEP); acc -= STEP; }   // 保底：stub 时钟环境也要推进时间
    if (acc > STEP * maxSteps) acc = STEP * maxSteps;
    simStepsAcc += n;
    SCHED.decideBudget = speed > 10 ? 24 : Infinity;   // 高倍速下决策轮询（见 agent.thinkCd）

    // 视觉昼夜：增速封顶 10×
    visualTod = (visualTod + realDt * Math.min(speed, 10) / SIM.DAY_LEN) % 1;
    // 波光：暂停即静止
    if (speed > 0) waveT += realDt * 0.35;

    // 昼夜切换提示音
    const phase = isDaytime() ? "day" : "night";
    if (phase !== lastPhase) { lastPhase = phase; sfx.play(phase === "night" ? "dusk" : "dawn"); }

    // 相机飞行：easeInOutCubic
    if (camTween) {
      camTween.t += realDt / camTween.dur;
      const u = Math.min(1, camTween.t);
      const k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      camera.x = camTween.x0 + (camTween.x1 - camTween.x0) * k;
      camera.y = camTween.y0 + (camTween.y1 - camTween.y0) * k;
      camera.zoom = camTween.z0 + (camTween.z1 - camTween.z0) * k;
      syncZoomUI();
      if (camTween.t >= 1) camTween = null;
    }

    // 跟随视角：相机平滑锁定选中对象（camTween 飞行期间让位，落地后接管）
    if (followMode && !camTween) {
      const t = selectedAgent || selectedCreature || selectedShip;
      if (t) {
        const k = 1 - Math.exp(-6 * realDt);
        camera.x += (t.x - camera.x) * k;
        camera.y += (t.y - camera.y) * k;
      }
    }

    if (typeof sfx.tick === "function") sfx.tick(realDt);
    // 高倍速下渲染隔帧（模拟照跑）
    renderFlip = !renderFlip;
    if (speed <= 100 || renderFlip) drawScene(ctx, CW, CH, selectedAgent, selectedCreature, visualTod, waveT);
    updateHud(realDt);
    updateInfoPanel(realDt);
    updateRoster(realDt);
    updateActivity(realDt);
    updateMinimap(realDt);
    updateAtlas(realDt);
    updateTour(realDt);
    // 死亡广播 8 秒自动收起（真实秒，与倍速无关）
    if (deathBcd > 0) {
      deathBcd -= realDt;
      if (deathBcd <= 0) { const b = el("death-broadcast"); if (b) b.classList.add("hidden"); }
    }
    // 机制演示播放（弹窗开着时逐帧驱动；主世界此时处于暂停态）
    if (demoState && !el("demo-modal").classList.contains("hidden")) demoTick(realDt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---- HUD 与世界纪事（支持五分类筛选 + 坐标/地名一键飞达 + 季节徽记） ----
  const hud = {
    pop: el("stat-pop"), food: el("stat-food"), houses: el("stat-houses"),
    date: el("stat-date"), season: el("stat-season"), weather: el("stat-weather"),
    clock: el("stat-clock"), logs: el("logs"),
    build: el("build-id"), era: el("stat-era"),
    rate: el("stat-rate"), rateBox: el("rate-box"),
  };
  const SEASON_COLOR = { spring: "#9be07a", summer: "#6fd8c8", autumn: "#f0a858", winter: "#a8ccf8" };
  let lastLogSeq = -1, hudCd = 0;
  let logCategory = "all";

  // 纪事分类判定（纯观察层派生，不触碰 world.logs 数据结构）
  const _LOG_CAT_RE = {
    city: /粮仓|新居|农田|咖啡田|木桥|大桥|合龙|道路|水井|酒坊|压榨坊|烘焙坊|凉亭|戏台|斗兽场|游乐园|摩天轮|旋转木马|过山车|采石场|沙场|码头|牧场|水塘|鱼塘|篝火广场|海岸灯塔|风车磨坊|星象台|学堂|纪功碑|纪念碑|丰碑|温泉|山麓温泉|藏品阁|奇珍市集|花朝|河灯|庙会|围炉|岁宴|灯会|天灯|商船|红利|卸下|繁荣兴盛|功能区|纪元|规划署|通路受阻|国土工程|丰收宴席|抛石|筑浅|疏浚|航槽/,
    explore: /探险|探索|未知|命名|渡海|航海|扬帆|靠岸|救援船|渔船|商船|边疆|原住民|河流|新地|远洋深处|遗迹|秘境|出土|考古/,
    eco: /搁浅|被困|狼嚎|迁徙|候鸟|鲸群|独角兽|青龙|麒麟|鲲鹏|九尾灵狐|玄武|食铁兽|丹顶鹤|羊驼|水獭|瑞气|紫气东来|祥云缭绕|北冥|钓到了珍稀|驯服|鱼苗|渔场|牲畜|树苗|浆果|流星|台风|春雨|甘霖|阵雨|雨过天晴|雨霁云开|双彩虹|极光|蜃楼|海市蜃楼|蓬莱|灌溉|一只年迈的|春风拂过|盛夏来临|金秋时节|凛冬降临|潮汐|泥沙沉积|冲刷海床/,
    life: /新生命|享年|病倒|痊愈|抑郁|振作|饥民迁居|畅饮|玩了个痛快|玩得很开心|逛了奇珍市集|泡了山麓温泉|转职|挨饿|饥荒|挚友|启蒙|百工技艺|师徒/,
  };
  function matchLogCat(text, cat) {
    if (cat === "all" || !_LOG_CAT_RE[cat]) return true;
    return _LOG_CAT_RE[cat].test(text);
  }

  // 将纪事中的 (x,y) 坐标与「聚落/岛屿名」渲染为可点击飞达锚点
  function formatLogHtml(text) {
    const placeMap = new Map();
    for (let i = 0; i < world.settlements.length; i++) {
      const s = world.settlements[i];
      if (s.name) placeMap.set(s.name, { x: s.x, y: s.y });
    }
    for (let i = 0; i < world.islands.length; i++) {
      const o = world.islands[i];
      if (o.name && !placeMap.has(o.name)) placeMap.set(o.name, { x: o.x, y: o.y });
    }
    let safe = escHtml(text);
    safe = safe.replace(/\((-?\d+),\s*(-?\d+)\)/g, (_, sx, sy) =>
      `<span class="log-loc" data-fx="${sx}" data-fy="${sy}" title="点击飞往 (${sx}, ${sy})">(${sx},${sy})</span>`);
    safe = safe.replace(/「([^」]+)」/g, (full, name) => {
      const pos = placeMap.get(name);
      if (!pos) return full;
      return `「<span class="log-loc" data-fx="${pos.x}" data-fy="${pos.y}" title="点击飞往 ${name}">${name}</span>」`;
    });
    return safe;
  }

  function formatSimDate(simT) {
    const d = Math.floor((simT || 0) / SIM.DAY_LEN);
    return `${Math.floor(d / SIM.YEAR_DAYS) + 1}年${d % SIM.YEAR_DAYS + 1}月`;
  }

  function renderLogs() {
    if (!hud.logs) return;
    const filtered = logCategory === "all"
      ? world.logs
      : world.logs.filter(l => matchLogCat(l.text, logCategory));
    if (!filtered.length) {
      hud.logs.innerHTML = `<div class="log-empty">暂无该分类纪事</div>`;
      return;
    }
    hud.logs.innerHTML = filtered
      .map(l => {
        const dNum = Math.floor(l.t / SIM.DAY_LEN) + 1;
        return `<div class="log-line"><span class="log-t" title="第 ${dNum} 天">${formatSimDate(l.t)}</span>${formatLogHtml(l.text)}</div>`;
      })
      .join("");
  }

  const logFiltersEl = el("log-filters");
  if (logFiltersEl) {
    logFiltersEl.addEventListener("click", e => {
      const tab = e.target.closest ? e.target.closest(".log-tab") : null;
      if (!tab || !tab.dataset.cat) return;
      sfx.play("click");
      logCategory = tab.dataset.cat;
      if (logFiltersEl.querySelectorAll) {
        logFiltersEl.querySelectorAll(".log-tab").forEach(n => n.classList.toggle("active", n === tab));
      }
      renderLogs();
    });
  }
  if (hud.logs) {
    hud.logs.addEventListener("click", e => {
      const loc = e.target.closest ? e.target.closest(".log-loc") : null;
      if (!loc) return;
      flyTo(+loc.dataset.fx, +loc.dataset.fy);
    });
  }

  function updateHud(dt) {
    hudCd -= dt;
    if (hudCd > 0) return;
    hudCd = 0.25;

    rateCd -= 0.25;
    if (rateCd <= 0) {
      rateCd = 0.5;
      rateVal = Math.round(simStepsAcc * STEP / 0.5);
      simStepsAcc = 0;
    }
    if (hud.rate && hud.rateBox) {
      hud.rateBox.style.display = speed > 10 ? "" : "none";
      hud.rate.textContent = rateVal + "×";
    }

    hud.pop.textContent = agents.length;
    hud.food.textContent = Math.floor(totalFood());
    hud.houses.textContent = world.houses.length;
    const totalDays = Math.floor(world.time / SIM.DAY_LEN);
    hud.date.textContent = (Math.floor(totalDays / SIM.YEAR_DAYS) + 1) + "年" + (totalDays % SIM.YEAR_DAYS + 1) + "月";
    if (hud.season && typeof seasonOf === "function") {
      const sk = seasonOf(world.time);
      hud.season.textContent = (typeof SEASON_NAMES !== "undefined" && SEASON_NAMES[sk]) || "春";
      hud.season.style.color = SEASON_COLOR[sk] || "#9be07a";
    }
    if (hud.weather) {
      if (world.storm) { hud.weather.textContent = "🌀 台风"; hud.weather.style.color = "#8fb4ff"; }
      else if (world.festival) {
        const fk = world.festival.kind;
        hud.weather.textContent = fk === "spring" ? "🌸 花朝" : fk === "summer" ? "🪷 河灯" : fk === "winter" ? "🔥 围炉" : "🏮 庙会";
        hud.weather.style.color = fk === "spring" ? "#ffb6cf" : fk === "summer" ? "#ffcf86" : fk === "winter" ? "#ffa86a" : "#ffc868";
      }
      else if (world.rain) { hud.weather.textContent = "🌧 甘霖"; hud.weather.style.color = "#7fd2f5"; }
      else if (world.aurora && !isDaytime()) { hud.weather.textContent = "🌌 极光"; hud.weather.style.color = "#6ef0c8"; }
      else if (world.rainbow && isDaytime()) { hud.weather.textContent = "🌈 双虹"; hud.weather.style.color = "#f6c89f"; }
      else if (world.mirage && isDaytime()) { hud.weather.textContent = "🏯 蜃楼"; hud.weather.style.color = "#9cf0fc"; }
      else if (world.meteor) { hud.weather.textContent = "🌠 流星"; hud.weather.style.color = "#ffe898"; }
      else if (isDaytime()) { hud.weather.textContent = "☀ 晴朗"; hud.weather.style.color = "#e8d9a0"; }
      else { hud.weather.textContent = "☾ 晴夜"; hud.weather.style.color = "#a8b8d8"; }
    }
    hud.era.textContent = ERAS[world.era].name;
    const tod = world.timeOfDay;
    const hh = String(Math.floor(tod * 24)).padStart(2, "0");
    const mm = String(Math.floor((tod * 24 % 1) * 60)).padStart(2, "0");
    hud.clock.textContent = `${isDaytime() ? "☀" : "☾"} ${hh}:${mm}`;

    const logSeq = world.logSeq || world.logs.length;
    if (logSeq !== lastLogSeq) {
      lastLogSeq = logSeq;
      renderLogs();
    }
  }
  hud.build.textContent = BUILD_ID;

  // ---- 死亡广播（v0.6.3） ----
  let deathBcd = 0;
  function showDeathBroadcast(a) {
    const box = el("death-broadcast");
    if (!box) return;
    const totalDays = Math.floor(world.time / SIM.DAY_LEN);
    const tod = world.timeOfDay;
    const hh = String(Math.floor(tod * 24)).padStart(2, "0");
    const mm = String(Math.floor((tod * 24 % 1) * 60)).padStart(2, "0");
    let place = "荒野";
    for (const o of world.islands) {
      if (o.name && Math.hypot(o.x - a.x, o.y - a.y) <= o.r + 1) { place = o.name + "岛"; break; }
    }
    const s = settleOf(a.x, a.y);
    if (s) place = s.name;
    box.innerHTML = `<div class="db-title">讣 告</div>` +
      `<div class="db-name">${escHtml(a.name || ("一只" + (CREATURE_META[a.type] ? CREATURE_META[a.type].name : "生物")))}</div>` +
      `<div class="db-line">${escHtml(a.deathReason || "与世长辞")}（享年 ${Math.floor(a.age)} 岁）</div>` +
      `<div class="db-line">卒于 ${escHtml(place)} · 第${Math.floor(totalDays / SIM.YEAR_DAYS) + 1}年第${totalDays % SIM.YEAR_DAYS + 1}月 ${hh}:${mm}</div>` +
      `<div class="db-hint">—— 点击任意处致哀 ——</div>`;
    box.classList.remove("hidden");
    deathBcd = 8;
  }
  const deathBox = el("death-broadcast");
  if (deathBox) deathBox.addEventListener("click", () => { deathBox.classList.add("hidden"); deathBcd = 0; });

  // ---- 点击拾取与信息面板 ----
  const infoPanel = el("info-panel"), infoBody = el("info-body"), infoClose = el("info-close");
  let selectedAgent = null;
  let selectedCreature = null;
  let selectedShip = null;
  let followMode = false;   // 视角跟随：相机平滑锁定选中目标
  let infoCd = 0;

  function clearSelection() {
    selectedAgent = null;
    selectedCreature = null;
    selectedShip = null;
    followMode = false;
    infoPanel.classList.add("hidden");
    syncFollowBtn();
  }
  infoClose.addEventListener("click", clearSelection);
  if (infoBody) {
    infoBody.addEventListener("click", e => {
      const fl = e.target.closest ? e.target.closest("[data-fid]") : null;
      if (!fl) return;
      const target = agents.find(x => !x.dead && x.id === +fl.dataset.fid);
      if (target) focusAgent(target);
    });
  }

  const followBtn = el("follow-btn");
  function syncFollowBtn() {
    if (!followBtn) return;
    const hasTarget = !!(selectedAgent || selectedCreature || selectedShip);
    followBtn.textContent = followMode ? "停止跟随" : "跟随视角";
    followBtn.classList.toggle("active", followMode);
    followBtn.style.display = hasTarget ? "" : "none";
  }
  if (followBtn) {
    followBtn.addEventListener("click", () => {
      followMode = !followMode && !!(selectedAgent || selectedCreature || selectedShip);
      sfx.play("click");
      syncFollowBtn();
    });
  }

  const screenToTile = (cx, cy) => {
    const s = TILE_PX * camera.zoom;
    return {
      x: Math.floor((cx - (CW / 2 - camera.x * s)) / s),
      y: Math.floor((cy - (CH / 2 - camera.y * s)) / s),
    };
  };

  const TASK_CN = { BUILD: "建造房屋", FARM: "开垦农田", DIG: "开山伐林", FILL: "填海造陆", SHOAL: "抛石筑浅", DREDGE: "疏浚航道", BRIDGE: "架桥", GATHER: "采集", FISH: "捕鱼", HUNT: "狩猎", CAPTURE: "捕获", PASTURE: "建造牧场", PLANT: "植树", PLANT_BERRY: "培育浆果", QUARRY: "建采石场", SANDPIT: "建沙场", DOCK: "建造码头", EXCAV: "挖塘", WELL: "打水井", BREWERY: "建造酒坊", PRESS: "建造压榨坊", ROASTERY: "建造烘焙坊", FETCH_WATER: "打水", BREW_BEER: "酿酒", PRESS_JUICE: "榨汁", BREW_COFFEE: "烘焙咖啡", GAZEBO: "建凉亭", THEATER: "搭戏台", ARENA: "建斗兽场", PARK: "兴建游乐园", FERRIS: "造摩天轮", CAROUSEL: "造旋转木马", COASTER: "修过山车", BONFIRE: "修筑篝火广场", LIGHTHOUSE: "建造海岸灯塔", WINDMILL: "建造风车磨坊", OBSERVATORY: "兴建星象台", ACADEMY: "兴建学堂", MONUMENT: "树立纪功碑", HOTSPRING: "开辟山麓温泉", SURVEY: "考古勘探", MUSEUM: "兴建文明藏品阁", MARKET: "兴建奇珍市集" };
  const STATE_CN = { walk: "赶路中", eat: "进食", sleep: "酣睡", work: "干活", idle: "闲逛", voyage: "航海中", drink: "喝水", play: "游玩中" };
  const SETTLE_CN = ["定居点", "村庄", "城镇", "城市"];
  const SHIP_STATE_CN = { sailing: "远航开拓中", return: "调头返航中", stranded: "补给耗尽 · 待援", rescue: "驰援送粮中", fishing: "近海捕捞中", fishingReturn: "满舱归港中", trading: "跨海商贸航行中", docked: "停泊休整" };
  const CLIMATE_CN = { snow: "北境寒带", drought: "南境旱带", temperate: "温带" };

  function settleOf(x, y) {
    for (const s of world.settlements) {
      if (Math.abs(s.x - x) + Math.abs(s.y - y) <= SIM.SETTLEMENT_RADIUS) return s;
    }
    return null;
  }
  function settlementScoreOf(s) {
    let score = 0;
    for (let i = 0; i < world.houses.length; i++) {
      const h = world.houses[i];
      if (Math.abs(h.x - s.x) + Math.abs(h.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 3;
    }
    for (let i = 0; i < world.farms.length; i++) {
      const f = world.farms[i];
      if (Math.abs(f.x - s.x) + Math.abs(f.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 2;
    }
    if (world.bonfires) for (const b of world.bonfires) if (Math.abs(b.x - s.x) + Math.abs(b.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 3;
    if (world.windmills) for (const w of world.windmills) if (Math.abs(w.x - s.x) + Math.abs(w.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 4;
    if (world.lighthouses) for (const l of world.lighthouses) if (Math.abs(l.x - s.x) + Math.abs(l.y - s.y) <= SIM.SETTLEMENT_RADIUS + 6) score += 4;
    if (world.academies) for (const ac of world.academies) if (Math.abs(ac.x - s.x) + Math.abs(ac.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 4;
    if (world.monuments) for (const mn of world.monuments) if (Math.abs(mn.x - s.x) + Math.abs(mn.y - s.y) <= SIM.SETTLEMENT_RADIUS) score += 5;
    if (world.hotsprings) for (const hs of world.hotsprings) if (Math.abs(hs.x - s.x) + Math.abs(hs.y - s.y) <= SIM.SETTLEMENT_RADIUS + 3) score += 4;
    if (world.observatories) for (const ob of world.observatories) if (Math.abs(ob.x - s.x) + Math.abs(ob.y - s.y) <= SIM.SETTLEMENT_RADIUS + 4) score += 8;
    if (world.museums) for (const mu of world.museums) if (Math.abs(mu.x - s.x) + Math.abs(mu.y - s.y) <= SIM.SETTLEMENT_RADIUS + 3) score += (typeof hasHousedRelic === "function" && hasHousedRelic("prosper") ? 16 : 6);
    if (world.markets) for (const mk of world.markets) if (Math.abs(mk.x - s.x) + Math.abs(mk.y - s.y) <= SIM.SETTLEMENT_RADIUS + 2) score += 5;
    return score;
  }

  function showPanel(title, html, px, py) {
    if (isMobileUI()) setMobileDrawer(null);
    infoBody.innerHTML = `<div class="ip-title">${title}</div>${html}`;
    infoPanel.classList.remove("hidden");
    if (!isMobileUI()) {
      infoPanel.style.left = Math.min(CW - 245, Math.max(8, px + 14)) + "px";
      infoPanel.style.top = Math.max(70, Math.min(CH - 170, py - 20)) + "px";
    }
    syncFollowBtn();
  }

  function handlePick(e) {
    const s = TILE_PX * camera.zoom;
    const wx = (e.clientX - CW / 2) / s + camera.x;
    const wy = (e.clientY - CH / 2) / s + camera.y;
    const tx = Math.floor(wx), ty = Math.floor(wy);
    if (!inWorld(tx, ty)) return false;
    const isTouch = e.pointerType === "touch" || isMobileUI();
    // 拾取优先级：小人 > 海上船只 > 动物 > 地块（触屏自动按 22px/26px 屏幕级拇指热区补偿）
    let best = null, bestD = isTouch && s > 0 ? Math.max(0.85, Math.min(2.4, 22 / s)) : 0.85;
    for (const a of agents) {
      if (a.dead) continue;
      const d = Math.hypot(a.x - wx, a.y - wy);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (best) {
      selectedCreature = null; selectedShip = null;
      selectedAgent = best;
      infoCd = 0;
      sfx.play("select", best);
      showAgentPanel(best, e.clientX, e.clientY);
      return true;
    }
    let bestS = null, bestSD = isTouch && s > 0 ? Math.max(1.05, Math.min(2.8, 26 / s)) : 1.05;
    for (const sh of world.ships) {
      const d = Math.hypot(sh.x - wx, sh.y - wy);
      if (d < bestSD) { bestSD = d; bestS = sh; }
    }
    if (bestS) {
      selectedAgent = null; selectedCreature = null;
      selectedShip = bestS;
      infoCd = 0;
      sfx.play("select", bestS);
      showShipPanel(bestS);
      return true;
    }
    let bestC = null, bestCD = isTouch && s > 0 ? Math.max(0.85, Math.min(2.4, 22 / s)) : 0.85;
    for (const c of creatures) {
      if (c.dead || c.carriedBy) continue;
      const d = Math.hypot(c.x - wx, c.y - wy);
      if (d < bestCD) { bestCD = d; bestC = c; }
    }
    if (bestC) {
      selectedAgent = null; selectedShip = null;
      selectedCreature = bestC;
      infoCd = 0;
      sfx.play("select", bestC);
      showCreaturePanel(bestC);
      return true;
    }
    selectedAgent = null; selectedCreature = null; selectedShip = null;
    followMode = false;
    sfx.play("click");
    showTilePanel(tx, ty, e.clientX, e.clientY);
    return false;
  }

  function shipKindName(sh) {
    if (sh.trade) return "城际商船";
    if (sh.boat) return "近海渔船";
    if (sh.state === "rescue") return "海上救援船";
    return "远航帆船";
  }

  function shipPanelHtml(sh) {
    const stText = SHIP_STATE_CN[sh.state] || sh.state;
    let envTag = "正常海况";
    if (typeof shipEnvMul === "function") {
      const m = shipEnvMul(sh, Math.cos(sh.ang || 0), Math.sin(sh.ang || 0));
      if (m > 1.03) envTag = `顺流助航 ×${m.toFixed(2)}`;
      else if (m < 0.97) envTag = `逆流/风浪/浮冰 ×${m.toFixed(2)}`;
    }
    if (typeof lighthouseNear === "function" && lighthouseNear(sh.x, sh.y)) {
      envTag += ` · 灯塔领航 ×${SIM.LIGHTHOUSE_SHIP_FAST}`;
    }
    if (sh.trade) {
      const itemCn = (typeof TRADE_ITEM_CN !== "undefined" && TRADE_ITEM_CN[sh.cargoItem]) || sh.cargoItem || "物资";
      const rem = sh.toX !== undefined ? Math.ceil(Math.hypot(sh.toX - sh.x, sh.toY - sh.y)) : 0;
      return `<div class="ip-line">状态：<b>${stText}</b></div>` +
        `<div class="ip-line">航线：<b>${escHtml(sh.fromName || "出发港")} → ${escHtml(sh.toName || "目的港")}</b></div>` +
        `<div class="ip-line">货舱：<b>${itemCn} ×${sh.cargoAmt || 0}</b>${sh.state === "trading" ? `（余 ${rem} 格）` : ""}</div>` +
        `<div class="ip-line">海况：${envTag}</div>`;
    }
    const sailorLine = sh.sailor && !sh.sailor.dead
      ? `掌舵：<b>${escHtml(sh.sailor.name)}</b>（${JOBS_CN[sh.sailor.job] || sh.sailor.job}）`
      : "掌舵：无人值守 / 补给船队";
    const cargoLine = sh.boat
      ? `渔舱：<b>${Math.floor(sh.hold || 0)} / ${SIM.BOAT_HOLD_CAP}</b> 粮`
      : `粮草补给：<b>${Math.max(0, sh.prov || 0).toFixed(1)}</b>（航程 ${Math.floor(sh.dist || 0)} 格）`;
    return `<div class="ip-line">状态：<b>${stText}</b></div>` +
      `<div class="ip-line">${sailorLine}</div>` +
      `<div class="ip-line">${cargoLine}</div>` +
      `<div class="ip-line">海况：${envTag}</div>`;
  }

  function showShipPanel(sh) {
    const s = TILE_PX * camera.zoom;
    const px = CW / 2 + (sh.x - camera.x) * s;
    const py = CH / 2 + (sh.y - camera.y) * s;
    showPanel(shipKindName(sh), shipPanelHtml(sh), px, py);
  }

  function showTilePanel(tx, ty, cx, cy) {
    const t = tileAt(tx, ty);
    const meta = TILE_META[t];
    const farm = t === T.FARM ? world.farms.find(k => k.x === tx && k.y === ty) : null;
    const isCoffee = !!(farm && farm.crop === "coffee");
    let name;
    if (t === T.WATER && world.ponds.has(tx + "," + ty)) name = "池塘 · 水源";
    else if (t === T.WATER && world.rivers && world.rivers.has(tx + "," + ty)) name = "河流 · 水源";
    else if (isCoffee) name = "咖啡田";
    else name = meta ? meta.name : "建筑";

    const lines = [];
    for (const o of world.islands) {
      if (o.name && Math.hypot(o.x - tx, o.y - ty) <= o.r + 1) { lines.push("岛屿：" + escHtml(o.name)); break; }
    }
    const sett = settleOf(tx, ty);
    if (sett) lines.push("辖区：" + escHtml(sett.name) + "（" + SETTLE_CN[sett.level] + "）");
    if (t !== T.VOID && typeof climateAt === "function") {
      const cl = climateAt(tx, ty);
      if (cl && cl !== "temperate") lines.push("气候：" + (CLIMATE_CN[cl] || cl));
    }

    if (t === T.HOUSE) {
      const h = world.houses.find(k => k.x === tx && k.y === ty);
      if (h && h.granary) {
        const city = world.settlements.find(s => s.x === tx && s.y === ty) || sett;
        lines.push("粮仓 · 聚落中心");
        if (city) {
          const score = settlementScoreOf(city);
          const nextTh = SIM.SETTLEMENT_SCORE[city.level];
          const nextName = SETTLE_CN[city.level + 1];
          lines.push(nextTh
            ? `繁荣度：${score} / ${nextTh}（→ ${nextName}）`
            : `繁荣度：${score}（最高等级城市）`);
          const popN = agents.filter(a => !a.dead && a.home && settleOf(a.home.x, a.home.y) === city).length;
          lines.push(`定居人口：${popN} 人`);
          const stk = ensureStock(city);
          lines.push(`储备：粮 ${Math.floor(stk.food)} · 水 ${stk.water} · 木 ${stk.wood} · 石 ${stk.stone} · 沙 ${stk.sand}`);
          if (stk.juice || stk.beer || stk.coffee || stk.beans) {
            lines.push(`工坊：汁 ${stk.juice} · 酒 ${stk.beer} · 咖 ${stk.coffee} · 豆 ${stk.beans}`);
          }
        }
      } else if (h) {
        const occ = agents.filter(a => !a.dead && a.home && a.home.x === tx && a.home.y === ty);
        lines.push(`居所（${h.floors || 1} 层）· 住户 ${occ.length}/3${occ.length ? "：" + occ.map(a => escHtml(a.name)).join("、") : ""}`);
      }
    } else if (t === T.FARM && farm) {
      const mat = isCoffee ? SIM.COFFEE_MATURITY : SIM.FARM_MATURITY;
      const pct = Math.min(100, Math.max(0, Math.floor(farm.grow / mat * 100)));
      lines.push(`作物：${isCoffee ? "咖啡豆" : "谷物"} · 成熟 ${pct}%`);
      lines.push(`灌溉：${farm.irrigated ? "水源充足" : (world.rain ? "甘霖润泽中（免水源停滞 · ×1.12）" : "缺水停滞（5 格内需水）")}`);
      if (typeof seasonOf === "function" && SIM.SEASON_FARM) {
        const sk = seasonOf(world.time);
        const sm = SIM.SEASON_FARM[sk] || 1;
        const wm = typeof windmillNear === "function" && windmillNear(tx, ty);
        lines.push(`节令：${(SEASON_NAMES && SEASON_NAMES[sk]) || "春"}季 ×${sm}${wm ? ` · 风车惠农 ×${SIM.WINDMILL_FARM_FAST}${!isCoffee ? " (+1粮)" : ""}` : ""}`);
      }
    } else if (t === T.BRIDGE) {
      const br = typeof bridgeInfoAt === "function" ? bridgeInfoAt(tx, ty) : null;
      if (br) {
        lines.push(`跨海大桥：「${escHtml(br.fromName || "此岸")}」↔「${escHtml(br.toName || "彼岸")}」`);
        lines.push(br.done
          ? `工程状态：全线已合龙贯通（共 ${br.total || br.built} 跨）`
          : `架设进度：已铺 ${br.built || 0} / ${br.total || "?"} 跨`);
      } else {
        lines.push("水上木栈桥 · 船只可从桥下穿行");
      }
      lines.push("桥面畅行：居民步行过桥移速 +12%");
    } else if (t === T.BONFIRE) {
      lines.push(`地标 · 聚落繁荣 +3`);
      lines.push(`暖意光环：${SIM.BONFIRE_R} 格内夜间心情 +${SIM.BONFIRE_MOOD}/s · 精力消耗 ×${SIM.BONFIRE_ENERGY_FACTOR}`);
    } else if (t === T.LIGHTHOUSE) {
      lines.push(`海防地标 · 聚落繁荣 +4`);
      lines.push(`领航光束：${SIM.LIGHTHOUSE_R} 格海域船速 ×${SIM.LIGHTHOUSE_SHIP_FAST} · 远航补给消耗 ×${SIM.LIGHTHOUSE_PROV_FACTOR}`);
    } else if (t === T.WINDMILL) {
      lines.push(`农业地标 · 聚落繁荣 +4`);
      lines.push(`磨坊风翼：${SIM.WINDMILL_R} 格内农田成熟 ×${SIM.WINDMILL_FARM_FAST} · 谷物收成 +${SIM.WINDMILL_YIELD_BONUS}`);
    } else if (t === T.ACADEMY) {
      lines.push(`文化地标 · 聚落繁荣 +4`);
      lines.push(`传道授业：${SIM.ACADEMY_R} 格内百工技艺成长 ×${SIM.SKILL_ACADEMY_MUL} · 孩童与闲暇居民研习启蒙`);
    } else if (t === T.MONUMENT) {
      const mn = (world.monuments || []).find(m => m.x === tx && m.y === ty);
      lines.push(mn && mn.title ? `铭文：${escHtml(mn.title)}` : "文明纪功碑 · 聚落繁荣 +5");
      lines.push(`先民荣光：${SIM.MONUMENT_R} 格内居民心情衰减 ×${SIM.MONUMENT_DECAY_FACTOR}`);
    } else if (t === T.RUIN) {
      const ru = (typeof ruinAt === "function" && ruinAt(tx, ty)) || null;
      const themeCN = { altar: "星陨观星祭坛", shrine: "沧海古石神龛", tablet: "山海摩崖石窟" };
      if (ru) {
        lines.push(`秘境名号：${escHtml(ru.name)}（${themeCN[ru.theme] || "太古遗迹"}）`);
        lines.push(`地貌归属：${escHtml(ru.origin || "远方秘境")}${ru.discoverer ? " · 首见者：" + escHtml(ru.discoverer) : ""}`);
        lines.push(ru.surveyed
          ? `考古进度：已勘探 ${ru.strata || 1} / ${ru.maxStrata || 2} 文化层${(ru.strata || 1) < (ru.maxStrata || 2) ? "（后续可深层复勘奇遇）" : "（已探明全部古层）"}`
          : "考古进度：尚未发掘 · 静候探险家勘探触发考古奇遇");
        if (ru.relicId && typeof RELIC_CATALOG !== "undefined") {
          const rm = RELIC_CATALOG.find(k => k.id === ru.relicId);
          if (rm) lines.push(`出土至宝：${rm.icon}${escHtml(rm.name)}（${escHtml(rm.eraTag)}）`);
        }
      } else {
        lines.push("太古先民遗留的秘境石阵，探险家勘探可发掘传世奇珍。");
      }
    } else if (t === T.MUSEUM) {
      const housed = (world.relics || []).filter(r => r.housed);
      const totalCat = typeof RELIC_CATALOG !== "undefined" ? RELIC_CATALOG.length : 12;
      lines.push(`人文奇观 · 聚落繁荣 +${typeof hasHousedRelic === "function" && hasHousedRelic("prosper") ? 16 : 6}`);
      lines.push(`馆藏奇珍：已奉藏 ${housed.length} / ${totalCat} 件上古传世藏品`);
      lines.push(`教化光环：${SIM.MUSEUM_R || 10} 格内心情 +${SIM.MUSEUM_MOOD || 0.36}/s · 百工技艺进修 ×1.15`);
      if (housed.length) {
        lines.push("镇馆之宝：" + housed.slice(0, 4).map(r => r.icon + escHtml(r.name)).join("、") + (housed.length > 4 ? ` 等${housed.length}件` : ""));
      }
    } else if (t === T.MARKET) {
      lines.push(`商贸地标 · 聚落繁荣 +5`);
      lines.push(`四海通商：跨海商船单次载货量 +25% · 多城互通时每分钟结出商贸红利（粮 +3 · 佳酿 +1）`);
      lines.push(`市井烟火：${SIM.MARKET_R || 7} 格内心情 +0.20/s · 居民赶集采买点心欢愉 +${PLAY_MOOD.market || 22}`);
    } else if (t === T.HOTSPRING) {
      lines.push(`疗愈地标 · 聚落繁荣 +4`);
      lines.push(`氤氲暖汤：${SIM.HOTSPRING_R} 格内精力 +${SIM.HOTSPRING_ENERGY}/s · 心情 +${SIM.HOTSPRING_MOOD}/s（凛冬 ×1.35）· 消融抑郁`);
    } else if (t === T.OBSERVATORY) {
      lines.push(`文明奇观 · 聚落繁荣 +8（全域唯一）`);
      lines.push(`观星穹顶：探险视野 +${SIM.OBSERVATORY_REVEAL_BONUS} 格 · 流星夜观星回甘 ×${SIM.OBSERVATORY_METEOR_MUL}`);
    } else if (t === T.DOCK) {
      const deepOk = typeof dockHasDeepChannel === "function" && dockHasDeepChannel({ x: tx, y: ty });
      lines.push(deepOk
        ? `深水良港：外港航槽已通深海（进出港船速 ×${SIM.DOCK_CHANNEL_FAST || 1.12}）`
        : "近海泊位：外缘尚处浅滩（工匠疏浚后可晋深水良港）");
    } else if (t === T.BERRY || t === T.FRUIT) {
      lines.push(`当前果量：${world.berryStock.get(tx + "," + ty) || 0} / ${SIM.BERRY_STOCK}`);
    } else if (t === T.WATER || t === T.DEEP) {
      if (t === T.WATER && world.fishStock.has(tx + "," + ty)) {
        lines.push(`野生鱼群资源：${world.fishStock.get(tx + "," + ty)} 份`);
      }
      const isPond = t === T.WATER && world.ponds.has(tx + "," + ty);
      const isRiver = t === T.WATER && world.rivers && world.rivers.has(tx + "," + ty);
      if (!isPond && !isRiver) {
        let landN = 0, deepN = 0, waterN = 0;
        for (const [nx, ny] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
          const nt = tileAt(nx, ny);
          if (nt === T.DEEP) deepN++;
          else if (nt === T.WATER) waterN++;
          else if (nt !== T.VOID && nt !== T.BRIDGE) landN++;
        }
        if (t === T.DEEP) {
          lines.push(landN > 0 || waterN >= 3
            ? "水文态势：沿岸泥沙淤积带（潮汐或抛石筑浅可化为浅海）"
            : "水文态势：远洋深海航槽（可架设深海石墩桥）");
        } else {
          const inStorm = world.storm && Math.hypot(world.storm.x - tx, world.storm.y - ty) < world.storm.r;
          lines.push(inStorm
            ? "水文态势：台风浪涌掏蚀中（易冲刷加深为深海）"
            : (landN === 0 && deepN >= 2
              ? "水文态势：外海孤悬浅滩（洋流冲刷或人工疏浚可化为深海）"
              : "水文态势：近岸琉璃浅海（可架桥、填海或疏浚航槽）"));
        }
        const totSilt = (world.seaSiltCount || 0) + (world.humanShoalCount || 0);
        const totScour = (world.seaScourCount || 0) + (world.humanDredgeCount || 0);
        if (totSilt || totScour) {
          lines.push(`群岛沧海桑田：成浅 ${totSilt} 处（潮淤 ${world.seaSiltCount || 0} / 筑浅 ${world.humanShoalCount || 0}）· 成深 ${totScour} 处（冲刷 ${world.seaScourCount || 0} / 疏浚 ${world.humanDredgeCount || 0}）`);
        }
      }
    } else if (meta && meta.diggable) lines.push("可开凿 · 工时 " + meta.hp);
    else if (meta && meta.fillable) lines.push("可" + (meta.bridgeable ? "架桥/填埋" : "填埋") + " · 工时 " + meta.hp);

    const task = tasks.list.find(k => !k.done && k.x === tx && k.y === ty);
    if (task) {
      const p = task.need ? " " + Math.floor(Math.min(1, task.progress / task.need) * 100) + "%" : " 施工中";
      lines.push("工程：" + (TASK_CN[task.type] || task.type) + p + (task.workers && task.workers.size ? `（${task.workers.size} 人在岗）` : ""));
    }
    if (t === T.VOID) lines.push("未知的虚空 · 尚未探索");
    showPanel(name + ` (${tx}, ${ty})`, lines.map(l => "· " + l).join("<br>") || "寻常土地", cx, cy);
  }

  const JOBS_CN = { farmer: "农夫", lumberjack: "伐木工", miner: "采石工", hunter: "猎人", fisher: "渔民", builder: "工匠", explorer: "探险家" };
  const HOBBY_CN = { explore: "向往远方", homebody: "恋家", animal: "喜爱牲畜", fishing: "垂钓爱好者", none: "随遇而安" };
  const diligenceTier = v => v > 0.8 ? "工作狂" : v > 0.55 ? "勤快" : v > 0.3 ? "随大流" : "偷奸耍滑";
  const ageTier = (age, species) => {
    const sp = SPECIES_AGE[species || "human"];
    if (!sp) return "成年";
    if (age < sp.stages[0]) return "幼年";
    if (age < sp.stages[1]) return "青年";
    if (age < sp.stages[2]) return "中年";
    return "老年";
  };

  const ITEM_VIEW = {
    food: ["🍞", "口粮"], water: ["💧", "水袋"], juice: ["🧃", "果汁"], beer: ["🍺", "麦酒"], coffee: ["☕", "咖啡"],
    rod: ["🎣", "鱼竿"], axe: ["🪓", "斧头"], pick: ["⛏️", "镐"], hoe: ["🔨", "锄头"], hammer: ["🥄", "锤子"],
    wood: ["🪵", "木材"], stone: ["🪨", "石材"], sand: ["🟡", "沙土"]
  };

  function packGridHtml(a) {
    const pack = Array.isArray(a.pack) ? a.pack : [];
    let html = `<div class="pack-grid">`;
    for (let i = 0; i < 10; i++) {
      const slot = pack[i];
      if (!slot) { html += `<span class="pack-cell empty"></span>`; continue; }
      const view = ITEM_VIEW[slot.item] || ["❔", "物品"];
      const n = Math.floor(slot.n) || 0;
      const haulTag = slot.haul ? "（回仓入库中）" : "";
      html += `<span class="pack-cell" title="${view[1]}×${n}${haulTag}">${view[0]}${n > 0 ? `<i>${n}</i>` : ""}</span>`;
    }
    return html + `</div>`;
  }

  function agentPanelHtml(a) {
    const foodC = a.hunger > 40 ? "#6fae4e" : a.hunger > 15 ? "#e0b64a" : "#c23b3b";
    const enC = a.energy > 35 ? "#5a8fd0" : "#c2623b";
    const thirstC = a.thirst > 40 ? "#4aa0c2" : a.thirst > 15 ? "#7ab8cc" : "#8ba0ac";
    const moodC = a.mood > 60 ? "#e8c15a" : a.mood > 30 ? "#d9915a" : "#9a8ba8";
    const home = a.home ? (() => {
      const s = settleOf(a.home.x, a.home.y);
      return s ? escHtml(s.name) : `自宅 (${a.home.x},${a.home.y})`;
    })() : "无家可归";
    const hauling = [];
    if (Array.isArray(a.pack)) {
      for (const slot of a.pack) {
        if (!slot || !slot.haul) continue;
        const n = Math.floor(slot.n) || 0;
        if (n <= 0) continue;
        const same = hauling.find(h => h.item === slot.item);
        if (same) same.n += n; else hauling.push({ item: slot.item, n });
      }
    }
    const carry = hauling.length
      ? `<div class="ip-line">背着：${hauling.map(h => (ITEM_VIEW[h.item] || ["", "物品"])[1] + "×" + h.n).join("、")}<span class="ip-tag">（回仓入库中）</span></div>`
      : "";
    let voyageShip = null;
    if (a.state === "voyage") voyageShip = world.ships.find(sh => sh.sailor === a) || null;
    const tags = [
      a.sick ? "生病了" : (STATE_CN[a.state] || a.state),
      voyageShip ? (voyageShip.boat ? `渔获 ${Math.floor(voyageShip.hold || 0)}/${SIM.BOAT_HOLD_CAP}` : `补给 ${Math.max(0, voyageShip.prov || 0).toFixed(0)}`) : "",
      a.task ? (TASK_CN[a.task.type] || a.task.type) : "",
      a.drunkT > 0 ? "醉醺醺" : "",
      a.coffeeT > 0 ? "咖啡提神" : "",
      a.depressed ? "抑郁" : "",
      (a.cheerT || 0) > 0 ? "尽兴而归" : "",
      a.friendNear ? "挚友同行" : "",
      a.bonfireNear && !isDaytime() ? "篝火夜话" : "",
      a.academyNear ? "学堂耳濡" : "",
      a.monumentNear ? "丰碑荣光" : "",
      a.hotspringNear ? "温泉氤氲" : "",
      a.museumNear ? "藏品阁熏陶" : "",
      a.marketNear ? "市集烟火" : "",
      (a.mythicNear && CREATURE_META[a.mythicNear]) ? (CREATURE_META[a.mythicNear].name + "祥瑞") : "",
      a.rescuing && a.rescuing.carriedBy === a ? (CREATURE_META[a.rescuing.type] ? "搬运" + CREATURE_META[a.rescuing.type].name : "搬运动物") : "",
      a.mount ? "骑乘中" : "",
    ].filter(Boolean);
    const bar = (label, val, color) =>
      `<div class="ip-b"><i>${label}</i><div class="ip-bar"><div style="width:${Math.max(0, Math.min(100, val))}%;background:${color}"></div></div></div>`;
    const bars = `<div class="ip-bars">` +
      bar("饱食", a.hunger, foodC) +
      (a.thirst == null ? "" : bar("渴值", a.thirst, thirstC)) +
      bar("精力", a.energy, enC) +
      (a.mood == null ? "" : bar("心情", a.mood, moodC)) +
      `</div>`;
    const skv = a.skill || 0;
    const skTier = skv >= 0.85 ? "★宗师" : skv >= 0.55 ? "★巧匠" : skv >= 0.25 ? "熟手" : "学徒";
    const skBonus = skv >= 0.03 ? ` (+${Math.round(skv * (SIM.SKILL_MAX_BONUS || 0.35) * 100)}%工效)` : "";
    const traits = [diligenceTier(a.diligence), HOBBY_CN[a.hobby] || "随遇而安", `技艺·${skTier}${skBonus}`].join(" · ");
    let favK = null, favT = -1, favH = false;
    if (a.joyProfile && SIM.JOY_KEYS) {
      const hobbyJoy = { explore: "explore", homebody: "home", animal: "animal", fishing: "fish" };
      for (const k of SIM.JOY_KEYS) {
        const t = a.joyProfile[k] || 0, isH = hobbyJoy[a.hobby] === k;
        if (t > favT || (t === favT && isH && !favH)) { favT = t; favK = k; favH = isH; }
      }
    }
    const favJoy = favK && SIM.JOY_NAMES ? ` · 最爱：${SIM.JOY_NAMES[favK]}` : "";
    const snLabel = a.surname || (a.native ? "原住" : "先民");
    let kinCount = 0;
    const kids = [];
    let liveFather = null, liveMother = null;
    for (let ki = 0; ki < agents.length; ki++) {
      const x = agents[ki];
      if (x.dead) continue;
      if ((x.surname || (x.native ? "原住" : "先民")) === snLabel) kinCount++;
      if (a.father && ((a.fatherId && x.id === a.fatherId) || (!a.fatherId && x.name === a.father))) liveFather = x;
      if (a.mother && ((a.motherId && x.id === a.motherId) || (!a.motherId && x.name === a.mother))) liveMother = x;
      if (x !== a && ((a.id && (x.fatherId === a.id || x.motherId === a.id)) ||
          (!x.fatherId && x.father === a.name) || (!x.motherId && x.mother === a.name))) {
        kids.push(x);
      }
    }
    const fmtParent = (pname, pRef) => !pname ? "" : pRef
      ? `<span class="ip-link" data-fid="${pRef.id}" title="点击查看亲属">${escHtml(pname)}</span>`
      : `<span class="ip-tag">${escHtml(pname)}（故）</span>`;
    const clanLine = `<div class="ip-sec">宗族谱系</div>` +
      `<div class="ip-line">${escHtml(snLabel)}氏 · <b>第 ${a.gen || 1} 代</b>${kinCount > 1 ? ` <span class="ip-tag">（同宗 ${kinCount} 人）</span>` : ""}</div>`;
    const parents = (a.father || a.mother)
      ? `<div class="ip-line">父母：${[fmtParent(a.father, liveFather), fmtParent(a.mother, liveMother)].filter(Boolean).join(" · ")}</div>` : "";
    const kidsLine = kids.length
      ? `<div class="ip-line">子女：${kids.slice(0, 5).map(k => `<span class="ip-link" data-fid="${k.id}" title="点击查看子女">${escHtml(k.name)}</span>`).join(" · ")}${kids.length > 5 ? ` <span class="ip-tag">等${kids.length}人</span>` : ""}</div>` : "";
    const friendLine = (a.friend && !a.friend.dead)
      ? `<div class="ip-line">挚友：<span class="ip-link" data-fid="${a.friend.id}" title="点击查看挚友">${escHtml(a.friend.name)}</span>${a.friendNear ? " <span class=\"ip-tag\">(同行中 ♥)</span>" : ""}</div>`
      : "";
    return `<div class="ip-title">${escHtml(a.name)}<span class="ip-sub">${a.sex === "f" ? "女" : "男"} · ${Math.floor(a.age)} 岁 · ${JOBS_CN[a.job] || a.job}</span></div>` +
      `<div class="ip-line">状态：<b>${tags.join(" · ")}</b></div>` +
      bars +
      `<div class="ip-sec">个 性</div>` +
      `<div class="ip-line">${traits}${favJoy}</div>` +
      `<div class="ip-line">住所：<b>${home}</b></div>` +
      friendLine +
      (a.mentor ? (() => {
        const lm = agents.find(x => !x.dead && ((a.mentorId && x.id === a.mentorId) || x.name === a.mentor));
        return `<div class="ip-line">师承：${lm ? `<span class="ip-link" data-fid="${lm.id}" title="点击查看恩师">${escHtml(a.mentor)} ★</span>` : `<span class="ip-tag">${escHtml(a.mentor)}（故）</span>`}</div>`;
      })() : "") +
      ((a.relicsFound || 0) > 0 ? `<div class="ip-line">考古功勋：<b>发掘上古奇珍 ${a.relicsFound} 件</b></div>` : "") +
      clanLine +
      parents +
      kidsLine +
      carry +
      packGridHtml(a);
  }

  function showAgentPanel(a, cx, cy) {
    const s = TILE_PX * camera.zoom;
    const px = CW / 2 + (a.x - camera.x) * s;
    const py = CH / 2 + (a.y - camera.y) * s;
    infoBody.innerHTML = agentPanelHtml(a);
    infoPanel.classList.remove("hidden");
    infoPanel.style.left = Math.min(CW - 245, Math.max(8, px + 16)) + "px";
    infoPanel.style.top = Math.max(70, Math.min(CH - 170, py - 150)) + "px";
    syncFollowBtn();
    void cx; void cy;
  }

  function creaturePanelHtml(c) {
    const meta = CREATURE_META[c.type];
    let status;
    if (c.riddenBy && !c.riddenBy.dead) status = "正载着 " + escHtml(c.riddenBy.name) + " 赶路";
    else if (meta.tamable) {
      if (c.tamed && c.owner) status = "陪伴着 " + escHtml(c.owner.name);
      else if ((c.tameness || 0) > 0) status = `野生 · 驯化中 ${Math.min(99, Math.floor(c.tameness / 3 * 100))}%`;
      else status = (meta.mythic ? "上古瑞兽 · 有缘可认主" : "野生 · 靠近可驯化");
    } else if (c.pasture) status = "圈养于牧场";
    else if (c.migration) status = "远行迁徙中";
    else if (meta.mythic) status = "山海神兽 · 巡游天地";
    else if (meta.rare) status = "珍稀灵物 · 在野";
    else status = "在野";
    const strandWarn = (c.strandT || 0) > 3
      ? `<br><span style="color:#e07a6a">· 受困求救中（剩余 ${Math.max(0, Math.ceil(SIM.ANIMAL_STRAND_DEATH - c.strandT))}s）</span>` : "";
    const loreLine = meta.lore ? `<div class="ip-sec">山 海 图 志</div><div class="ip-line ip-tag">${escHtml(meta.lore)}</div>` : "";
    const blessLine = meta.blessing ? `<div class="ip-line" style="color:#8ef2d4">祥瑞：${escHtml(meta.blessing)}</div>` : "";
    return `物种：<b>${meta.name}</b>${meta.mythic ? " <span class=\"ip-tag\" style=\"color:#ffd86b\">[山海神兽]</span>" : ""}<br>` +
      `年龄：${Math.floor(c.age)} 岁 · ${ageTier(c.age, c.type)}<br>` +
      `状态：${status}${c.isWild() && !c.dead && meta.hunt ? "<br>· 可狩猎/可捕获" : ""}${strandWarn}${loreLine}${blessLine}`;
  }

  function showCreaturePanel(c) {
    const s = TILE_PX * camera.zoom;
    const px = CW / 2 + (c.x - camera.x) * s;
    const py = CH / 2 + (c.y - camera.y) * s;
    const meta = CREATURE_META[c.type];
    const title = meta.tamable
      ? meta.name + " · " + (c.tamed ? "家养" : "野生")
      : meta2name(c.type) + " · " + (c.pasture ? "圈养" : "野生");
    showPanel(title, creaturePanelHtml(c), px, py);
  }

  function meta2name(type) { return CREATURE_META[type].name; }

  function updateInfoPanel(realDt) {
    const mob = isMobileUI();
    if (selectedAgent) {
      const a = selectedAgent;
      if (a.dead) {
        showDeathBroadcast(a);
        infoPanel.classList.add("hidden"); selectedAgent = null; followMode = false; syncFollowBtn(); return;
      }
      if (!mob) {
        const s = TILE_PX * camera.zoom;
        const px = CW / 2 + (a.x - camera.x) * s;
        const py = CH / 2 + (a.y - camera.y) * s;
        infoPanel.style.left = Math.min(CW - 245, Math.max(8, px + 16)) + "px";
        infoPanel.style.top = Math.max(70, Math.min(CH - 170, py - 150)) + "px";
      }
      infoCd -= realDt;
      if (infoCd <= 0) { infoCd = 0.25; infoBody.innerHTML = agentPanelHtml(a); }
      return;
    }
    if (selectedShip) {
      const sh = selectedShip;
      if (world.ships.indexOf(sh) < 0) {
        infoPanel.classList.add("hidden"); selectedShip = null; followMode = false; syncFollowBtn(); return;
      }
      if (!mob) {
        const s = TILE_PX * camera.zoom;
        const px = CW / 2 + (sh.x - camera.x) * s;
        const py = CH / 2 + (sh.y - camera.y) * s;
        infoPanel.style.left = Math.min(CW - 245, Math.max(8, px + 16)) + "px";
        infoPanel.style.top = Math.max(70, Math.min(CH - 170, py - 120)) + "px";
      }
      infoCd -= realDt;
      if (infoCd <= 0) { infoCd = 0.25; infoBody.innerHTML = `<div class="ip-title">${shipKindName(sh)}</div>` + shipPanelHtml(sh); }
      return;
    }
    if (selectedCreature) {
      const c = selectedCreature;
      if (c.dead) {
        showDeathBroadcast(c);
        infoPanel.classList.add("hidden"); selectedCreature = null; followMode = false; syncFollowBtn(); return;
      }
      if (!mob) {
        const s = TILE_PX * camera.zoom;
        const px = CW / 2 + (c.x - camera.x) * s;
        const py = CH / 2 + (c.y - camera.y) * s;
        infoPanel.style.left = Math.min(CW - 245, Math.max(8, px + 16)) + "px";
        infoPanel.style.top = Math.max(70, Math.min(CH - 170, py - 130)) + "px";
      }
      infoCd -= realDt;
      if (infoCd <= 0) {
        infoCd = 0.3;
        const meta = CREATURE_META[c.type];
        const title = meta.tamable ? meta.name + " · " + (c.tamed ? "家养" : "野生") : meta.name + " · " + (c.pasture ? "圈养" : "野生");
        infoBody.innerHTML = `<div class="ip-title">${title}</div>` + creaturePanelHtml(c);
      }
    }
  }

  // ---- 居民名册（稳定 a.id 索引 + 实时搜索筛选 + 地区人口与完整畜牧统计） ----
  const rosterBody = el("roster-body");
  const rosterSearch = el("roster-search");
  const rosterSearchClear = el("roster-search-clear");
  const expandedGroups = new Set();
  let rosterCd = 0;
  let rosterQuery = "";

  if (rosterSearch) {
    rosterSearch.value = "";
    rosterSearch.addEventListener("input", () => {
      rosterQuery = String(rosterSearch.value || "").trim().toLowerCase();
      if (rosterSearchClear) rosterSearchClear.style.display = rosterQuery ? "block" : "none";
      rosterCd = 0;
      updateRoster(0);
    });
  }
  if (rosterSearchClear && rosterSearch) {
    rosterSearchClear.addEventListener("click", () => {
      rosterSearch.value = "";
      rosterQuery = "";
      rosterSearchClear.style.display = "none";
      rosterCd = 0;
      updateRoster(0);
    });
  }

  rosterBody.addEventListener("click", e => {
    const flyEl = e.target.closest(".fly-btn");
    if (flyEl) { flyTo(+flyEl.dataset.fx, +flyEl.dataset.fy); return; }
    const isleEl = e.target.closest("[data-fly]");
    if (isleEl) { flyTo(+isleEl.dataset.fx, +isleEl.dataset.fy); return; }
    const nameEl = e.target.closest(".roster-name");
    if (nameEl && nameEl.dataset.id !== undefined) {
      const targetId = +nameEl.dataset.id;
      const a = agents.find(x => !x.dead && x.id === targetId);
      if (a) focusAgent(a);
      return;
    }
    const headEl = e.target.closest(".roster-group-head");
    if (headEl) {
      const g = headEl.dataset.g;
      if (expandedGroups.has(g)) expandedGroups.delete(g);
      else expandedGroups.add(g);
      rosterCd = 0;
      updateRoster(0);
    }
  });

  function flyTo(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (isMobileUI()) setMobileDrawer(null);
    followMode = false; syncFollowBtn();
    sfx.play("click");
    const dist = Math.hypot(camera.x - x, camera.y - y);
    camTween = {
      x0: camera.x, y0: camera.y, x1: x, y1: y,
      z0: camera.zoom, z1: camera.zoom < 0.8 ? 1.2 : camera.zoom,
      t: 0, dur: Math.min(2.2, 0.4 + dist / 350),
    };
  }

  function focusAgent(a) {
    selectedCreature = null; selectedShip = null;
    selectedAgent = a;
    sfx.play("click");
    const dist = Math.hypot(camera.x - a.x, camera.y - a.y);
    if (dist > 6) {
      camTween = {
        x0: camera.x, y0: camera.y, x1: a.x, y1: a.y,
        z0: camera.zoom, z1: Math.max(camera.zoom, 1.4), t: 0,
        dur: Math.min(1.6, 0.3 + dist / 400),
      };
    }
    showAgentPanel(a, 0, 0);
    infoCd = 0;
    rosterCd = 0;
  }

  function islandVisible(o) {
    const c = typeof chunkAtFast === "function" ? chunkAtFast(o.x >> 5, o.y >> 5) : world.chunks.get(chunkKey(o.x >> 5, o.y >> 5));
    return !!(c && c.gen);
  }

  function agentPlaceLabel(a) {
    if (a.home) {
      const s = settleOf(a.home.x, a.home.y);
      if (s) return s.name;
    }
    for (let i = 0; i < world.islands.length; i++) {
      const o = world.islands[i];
      if (o.name && Math.hypot(a.x - o.x, a.y - o.y) <= o.r + 2) return o.name;
    }
    return a.native ? "原住民部落" : "无家可归";
  }

  function updateRoster(dt) {
    rosterCd -= dt;
    if (rosterCd > 0) return;
    rosterCd = 0.6;

    const nameLine = (a, extra) =>
      `<div class="roster-name${a === selectedAgent ? " selected" : ""}" data-id="${a.id}">${escHtml(a.name)}<span class="nat">·${JOBS_CN[a.job] || ""} ${a.sex === "f" ? "♀" : "♂"}${extra ? " · " + escHtml(extra) : ""}</span></div>`;
    const flyBtn = (x, y) => `<span class="fly-btn" data-fx="${x}" data-fy="${y}" title="飞往此地">⌖</span>`;

    // 搜索激活态：跨聚落直搜姓名 / 职业 / 喜好 / 所属地，免去逐层点开折叠组
    if (rosterQuery) {
      const hits = [];
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (a.dead) continue;
        const place = agentPlaceLabel(a);
        const hay = `${a.name} ${JOBS_CN[a.job] || ""} ${HOBBY_CN[a.hobby] || ""} ${place}`.toLowerCase();
        if (hay.includes(rosterQuery)) hits.push({ a, place });
      }
      rosterBody.innerHTML = `<div class="roster-sec">搜索结果（${hits.length}）</div>` +
        (hits.length
          ? `<div class="roster-names">` + hits.map(h => nameLine(h.a, h.place)).join("") + `</div>`
          : `<div class="roster-res">未找到匹配的居民</div>`);
      return;
    }

    let html = `<div class="roster-sec">地区</div>`;
    for (const s of world.settlements) {
      const stock = ensureStock(s);
      const residents = agents.filter(a => !a.dead && a.home && settleOf(a.home.x, a.home.y) === s);
      const open = expandedGroups.has(s.name);
      html += `<div class="roster-group-head" data-g="${escHtml(s.name)}">` +
        `<span>${open ? "▾" : "▸"} ${escHtml(s.name)} <span class="lv">L${s.level}·${residents.length}人</span></span>${flyBtn(s.x, s.y)}</div>`;
      if (open) {
        const livestock = creatures.filter(c => !c.dead && c.pasture && c.type !== "dog" &&
          nearestSettlement(Math.round(c.x), Math.round(c.y)) === s);
        let cows = 0, goats = 0, fishes = 0, others = 0;
        for (const c of livestock) {
          if (c.type === "cow") cows++;
          else if (c.type === "goat") goats++;
          else if (c.type === "fish") fishes++;
          else others++;
        }
        const lsParts = [];
        if (cows) lsParts.push("牛 " + cows);
        if (goats) lsParts.push("羊 " + goats);
        if (fishes) lsParts.push("鱼 " + fishes);
        if (others) lsParts.push("其他 " + others);
        const beansPart = stock.beans ? ` 豆<b>${stock.beans}</b>` : "";
        html += `<div class="roster-names">` +
          `<div class="roster-res">木<b>${stock.wood}</b> 石<b>${stock.stone}</b> 沙<b>${stock.sand}</b> 粮<b>${Math.floor(stock.food || 0)}</b> 水<b>${stock.water || 0}</b> 饮<b>${stock.juice || 0}</b> 酒<b>${stock.beer || 0}</b> 咖<b>${stock.coffee || 0}</b>${beansPart}</div>` +
          `<div class="roster-res">圈养畜牧<b>${livestock.length}</b>${lsParts.length ? "（" + lsParts.join(" · ") + "）" : ""}</div>` +
          (residents.length ? residents.map(a => nameLine(a)).join("") : `<div class="roster-res">（尚无居民定居）</div>`) +
          `</div>`;
      }
    }
    const namedIsles = world.islands.filter(o => !o.claimed && o.name && islandVisible(o));
    for (const o of namedIsles) {
      const gk = "isle:" + o.name;
      const open = expandedGroups.has(gk);
      html += `<div class="roster-group-head" data-g="${escHtml(gk)}">` +
        `<span>${open ? "▾" : "▸"} ${escHtml(o.name)} <span class="lv">岛屿</span></span>${flyBtn(o.x, o.y)}</div>`;
      if (open) {
        const residents = agents.filter(a => !a.dead && Math.hypot(a.x - o.x, a.y - o.y) <= o.r + 2);
        html += `<div class="roster-names">` +
          `<div class="roster-res">待定居的疆土（范围 ${Math.ceil(o.r)} 格）</div>` +
          (residents.length ? residents.map(a => nameLine(a)).join("") : `<div class="roster-res">（岛上暂无居民驻留）</div>`) +
          `</div>`;
      }
    }
    const wild = world.islands.filter(o => !o.claimed && !o.name && islandVisible(o));
    if (wild.length) {
      html += `<div class="roster-group-head" data-g="__wild"><span>${expandedGroups.has("__wild") ? "▾" : "▸"} 未知岛屿</span><span class="cnt">×${wild.length}</span></div>`;
      if (expandedGroups.has("__wild")) {
        html += `<div class="roster-names">` + wild.map(o =>
          `<div class="roster-name" data-fly="1" data-fx="${o.x}" data-fy="${o.y}">无名岛 (${o.x},${o.y}) ${flyBtn(o.x, o.y)}</div>`
        ).join("") + `</div>`;
      }
    }
    for (const key of ["无家可归", "原住民部落"]) {
      const list = agents.filter(a => {
        if (a.dead || a.home) return false;
        return key === "原住民部落" ? a.native : !a.native;
      });
      if (!list.length) continue;
      const open = expandedGroups.has(key);
      html += `<div class="roster-group-head" data-g="${key}"><span>${open ? "▾" : "▸"} ${key}</span><span class="cnt">×${list.length}</span></div>`;
      if (open) html += `<div class="roster-names">` + list.map(a => nameLine(a)).join("") + `</div>`;
    }
    rosterBody.innerHTML = html;
  }

  // ---- 世界动态面板：活动目录纯派生，0.6s 节流 ----
  const activityBody = el("activity-body");
  let actCd = 0;
  const ACT_CN = { voyage: "航海", drunk: "喝酒", coffee: "喝咖啡", water: "喝水", fish: "垂钓", rescue: "搬运动物", shepherd: "牧羊", brew: "酿造", explore: "探索", play: "游玩", sad: "抑郁" };
  const actRot = {};
  function collectActivities() {
    const map = {};
    for (const k in ACT_CN) map[k] = [];
    for (const a of agents) {
      if (a.dead) continue;
      if (a.state === "voyage") map.voyage.push(a);
      if ((a.drunkT || 0) > 0) map.drunk.push(a);
      if ((a.coffeeT || 0) > 0) map.coffee.push(a);
      if (a.state === "drink") map.water.push(a);
      if (a.state === "work" && a.task && a.task.type === "FISH") map.fish.push(a);
      if (a.rescuing && a.rescuing.carriedBy === a) map.rescue.push(a);
      if (a.hobby === "animal" && a.pastureNear) map.shepherd.push(a);
      if (a.state === "work" && a.task && (a.task.type === "BREW_BEER" || a.task.type === "PRESS_JUICE" || a.task.type === "BREW_COFFEE")) map.brew.push(a);
      if (a.exploring) map.explore.push(a);
      if (a.state === "play") map.play.push(a);
      if (a.depressed) map.sad.push(a);
    }
    return map;
  }
  function updateActivity(dt) {
    if (!activityBody) return;
    actCd -= dt;
    if (actCd > 0) return;
    actCd = 0.6;
    const map = collectActivities();
    let html = "";
    for (const k in ACT_CN) {
      const list = map[k];
      const n = list.length;
      let who = "";
      if (n) {
        actRot[k] = ((actRot[k] || 0) + 1) % n;
        who = "·" + escHtml(list[actRot[k]].name);
      }
      html += `<div class="act-row${n ? "" : " zero"}" data-act="${k}">${ACT_CN[k]}<span class="cnt"> ×${n}</span>${who}</div>`;
    }
    activityBody.innerHTML = html;
  }
  if (activityBody) {
    activityBody.addEventListener("click", e => {
      const row = e.target.closest(".act-row");
      if (!row) return;
      const list = collectActivities()[row.dataset.act];
      if (!list || !list.length) return;
      focusAgent(list[Math.floor(Math.random() * list.length)]);
    });
  }

  // ---- 交互式世界微缩图（v0.8.0：复用 chunkThumb 渲染已探索海陆，支持点击与拖拽移镜，0.25s 节流） ----
  const minimapPanel = el("minimap-panel");
  const minimapCv = el("minimap-cv");
  const minimapCoords = el("minimap-coords");
  const minimapCtx = minimapCv ? minimapCv.getContext("2d") : null;
  let minimapCd = 0;
  let minimapDragging = false;
  let mmTransform = { minX: -64, minY: -64, scale: 1, ox: 0, oy: 0, mw: 156, mh: 112 };

  function renderMinimapNow() {
    if (!minimapCv || !minimapCtx) return;
    if (minimapCoords) minimapCoords.textContent = `${Math.round(camera.x)}, ${Math.round(camera.y)}`;
    if (minimapPanel && minimapPanel.classList.contains("collapsed")) return;

    const mw = minimapCv.width || 156, mh = minimapCv.height || 112;
    minimapCtx.fillStyle = "#05070c";
    minimapCtx.fillRect(0, 0, mw, mh);

    let minCx = Infinity, maxCx = -Infinity, minCy = Infinity, maxCy = -Infinity;
    for (const [k, c] of world.chunks) {
      if (!c.gen) continue;
      const p = k.indexOf(",");
      if (p < 0) continue;
      const cx = +k.slice(0, p), cy = +k.slice(p + 1);
      if (cx < minCx) minCx = cx;
      if (cx > maxCx) maxCx = cx;
      if (cy < minCy) minCy = cy;
      if (cy > maxCy) maxCy = cy;
    }
    if (maxCx < minCx) { minCx = -2; maxCx = 1; minCy = -2; maxCy = 1; }
    const minX = minCx * CHUNK, maxX = (maxCx + 1) * CHUNK;
    const minY = minCy * CHUNK, maxY = (maxCy + 1) * CHUNK;
    const spanX = Math.max(64, maxX - minX), spanY = Math.max(64, maxY - minY);
    const scale = Math.min(mw / spanX, mh / spanY);
    const ox = (mw - (maxX - minX) * scale) / 2;
    const oy = (mh - (maxY - minY) * scale) / 2;
    mmTransform = { minX, minY, scale, ox, oy, mw, mh };

    minimapCtx.imageSmoothingEnabled = false;
    const cs = CHUNK * scale;
    for (const [k, c] of world.chunks) {
      if (!c.gen) continue;
      const p = k.indexOf(",");
      if (p < 0) continue;
      const cx = +k.slice(0, p), cy = +k.slice(p + 1);
      const dx = ox + (cx * CHUNK - minX) * scale;
      const dy = oy + (cy * CHUNK - minY) * scale;
      minimapCtx.drawImage(chunkThumb(cx, cy, c), dx, dy, cs + 0.4, cs + 0.4);
    }

    // 跨海大桥金线标绘（v0.10.0：已合龙亮金实线，架设中柔金轨迹）
    if (world.bridges && world.bridges.length) {
      for (let bi = 0; bi < world.bridges.length; bi++) {
        const br = world.bridges[bi];
        if (!br.pts || br.pts.length < 2) continue;
        minimapCtx.strokeStyle = br.done ? "#e6bd6a" : "rgba(230,189,106,0.48)";
        minimapCtx.lineWidth = Math.max(1, Math.min(2, scale * 1.1));
        minimapCtx.beginPath();
        minimapCtx.moveTo(ox + (br.pts[0].x + 0.5 - minX) * scale, oy + (br.pts[0].y + 0.5 - minY) * scale);
        for (let pi = 1; pi < br.pts.length; pi++) {
          minimapCtx.lineTo(ox + (br.pts[pi].x + 0.5 - minX) * scale, oy + (br.pts[pi].y + 0.5 - minY) * scale);
        }
        minimapCtx.stroke();
      }
    }

    // 岁时庆典灯火光圈（v0.10.0）
    if (world.festival) {
      const fx = ox + (world.festival.x - minX) * scale;
      const fy = oy + (world.festival.y - minY) * scale;
      minimapCtx.strokeStyle = "rgba(255,204,96,0.85)";
      minimapCtx.lineWidth = 1.2;
      minimapCtx.beginPath();
      minimapCtx.arc(fx, fy, Math.max(3.5, 14 * scale), 0, 7);
      minimapCtx.stroke();
    }

    // 台风警示圈
    if (world.storm) {
      const sx = ox + (world.storm.x - minX) * scale;
      const sy = oy + (world.storm.y - minY) * scale;
      const sr = Math.max(3, (world.storm.r || SIM.TYPHOON_R) * scale);
      minimapCtx.strokeStyle = "rgba(210,228,255,0.65)";
      minimapCtx.lineWidth = 1;
      minimapCtx.beginPath();
      minimapCtx.arc(sx, sy, sr, 0, 7);
      minimapCtx.stroke();
    }

    // 远航船、城际商船（金标+微弱航线）与渔船点位
    for (let i = 0; i < world.ships.length; i++) {
      const sh = world.ships[i];
      if (sh.state === "docked") continue;
      const sx = ox + (sh.x - minX) * scale, sy = oy + (sh.y - minY) * scale;
      if (sh.trade && sh.state === "trading" && sh.toX !== undefined) {
        const tx2 = ox + (sh.toX - minX) * scale, ty2 = oy + (sh.toY - minY) * scale;
        minimapCtx.strokeStyle = "rgba(240,194,76,0.38)";
        minimapCtx.lineWidth = 0.9;
        minimapCtx.beginPath(); minimapCtx.moveTo(sx, sy); minimapCtx.lineTo(tx2, ty2); minimapCtx.stroke();
        minimapCtx.fillStyle = "#f0c24c";
        minimapCtx.fillRect(sx - 1.4, sy - 1.4, 2.8, 2.8);
      } else {
        minimapCtx.fillStyle = sh.state === "stranded" ? "#e74c3c" : "#7fd6ff";
        minimapCtx.fillRect(sx - 1, sy - 1, 2.2, 2.2);
      }
    }

    // 奇观、藏品阁、奇珍市集、上古遗迹、灯塔与山海神兽微缩星标（v0.9.0 → v0.18.0）
    if (world.ruins) {
      for (const ru of world.ruins) {
        const ch = world.chunks.get(chunkKey(ru.x >> 5, ru.y >> 5));
        if (!ch || !ch.gen || ch.tiles[cIdx(ru.x, ru.y)] === T.VOID) continue;
        minimapCtx.fillStyle = ru.excavated ? "#5aa89e" : "#74f2e2";
        minimapCtx.fillRect(ox + (ru.x - minX) * scale - 1.3, oy + (ru.y - minY) * scale - 1.3, 2.6, 2.6);
      }
    }
    if (world.museums) {
      for (const mu of world.museums) {
        minimapCtx.fillStyle = "#ffd86b";
        minimapCtx.fillRect(ox + (mu.x - minX) * scale - 1.7, oy + (mu.y - minY) * scale - 1.7, 3.4, 3.4);
      }
    }
    if (world.markets) {
      for (const mk of world.markets) {
        minimapCtx.fillStyle = "#f2785c";
        minimapCtx.fillRect(ox + (mk.x - minX) * scale - 1.4, oy + (mk.y - minY) * scale - 1.4, 2.8, 2.8);
      }
    }
    if (world.observatories) {
      for (const ob of world.observatories) {
        minimapCtx.fillStyle = "#8cc8ff";
        minimapCtx.fillRect(ox + (ob.x - minX) * scale - 1.8, oy + (ob.y - minY) * scale - 1.8, 3.6, 3.6);
      }
    }
    if (world.lighthouses) {
      for (const lh of world.lighthouses) {
        minimapCtx.fillStyle = "#fff09c";
        minimapCtx.fillRect(ox + (lh.x - minX) * scale - 1.2, oy + (lh.y - minY) * scale - 1.2, 2.4, 2.4);
      }
    }
    for (let ci = 0; ci < creatures.length; ci++) {
      const cr = creatures[ci];
      if (cr.dead || !CREATURE_META[cr.type] || !CREATURE_META[cr.type].mythic) continue;
      minimapCtx.fillStyle = "#d896ff";
      minimapCtx.fillRect(ox + (cr.x - minX) * scale - 1.5, oy + (cr.y - minY) * scale - 1.5, 3.0, 3.0);
    }

    // 聚落中心金标
    for (let i = 0; i < world.settlements.length; i++) {
      const st = world.settlements[i];
      const sx = ox + (st.x - minX) * scale, sy = oy + (st.y - minY) * scale;
      const sz = st.level >= 2 ? 3.4 : 2.6;
      minimapCtx.fillStyle = st.level >= 3 ? "#ff6b6b" : "#e8d9a0";
      minimapCtx.fillRect(sx - sz / 2, sy - sz / 2, sz, sz);
    }

    // 当前选中的目标高亮白点
    const sel = selectedAgent || selectedCreature || selectedShip;
    if (sel && !sel.dead) {
      const px = ox + (sel.x - minX) * scale, py = oy + (sel.y - minY) * scale;
      minimapCtx.fillStyle = "#ffffff";
      minimapCtx.fillRect(px - 1.8, py - 1.8, 3.6, 3.6);
    }

    // 当前相机视口矩形
    const tilePx = TILE_PX * camera.zoom;
    const vwTiles = CW / tilePx, vhTiles = CH / tilePx;
    const vx = ox + (camera.x - vwTiles / 2 - minX) * scale;
    const vy = oy + (camera.y - vhTiles / 2 - minY) * scale;
    const vw = Math.max(4, vwTiles * scale), vh = Math.max(3, vhTiles * scale);
    minimapCtx.strokeStyle = "rgba(232,217,160,0.88)";
    minimapCtx.lineWidth = 1;
    minimapCtx.strokeRect(vx, vy, vw, vh);
  }

  function updateMinimap(dt) {
    minimapCd -= dt;
    if (minimapCd > 0) return;
    minimapCd = 0.25;
    renderMinimapNow();
  }

  function moveCameraFromMinimap(e) {
    if (!minimapCv || !minimapCv.getBoundingClientRect) return;
    const rect = minimapCv.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const mx = (e.clientX - rect.left) * (mmTransform.mw / rect.width);
    const my = (e.clientY - rect.top) * (mmTransform.mh / rect.height);
    const wx = mmTransform.minX + (mx - mmTransform.ox) / mmTransform.scale;
    const wy = mmTransform.minY + (my - mmTransform.oy) / mmTransform.scale;
    camTween = null;
    followMode = false; syncFollowBtn();
    camera.x = wx;
    camera.y = wy;
    renderMinimapNow();
  }

  if (minimapCv) {
    minimapCv.addEventListener("pointerdown", e => {
      e.stopPropagation();
      if (minimapCv.setPointerCapture) minimapCv.setPointerCapture(e.pointerId);
      minimapDragging = true;
      sfx.play("click");
      moveCameraFromMinimap(e);
    });
    minimapCv.addEventListener("pointermove", e => {
      if (!minimapDragging) return;
      moveCameraFromMinimap(e);
    });
    window.addEventListener("pointerup", () => { minimapDragging = false; });
  }

  // ---- 四面板折叠（桌面端常驻折叠 / 移动端底部星盘导航坞互斥抽屉） ----
  const panelToggles = {};
  const MOBILE_DOCK_DEFS = [
    { btn: "mdock-log", panel: "log-panel" },
    { btn: "mdock-roster", panel: "roster-panel" },
    { btn: "mdock-activity", panel: "activity-panel" },
    { btn: "mdock-minimap", panel: "minimap-panel" },
  ];
  let activeMobilePanel = null;
  setMobileDrawer = targetId => {
    activeMobilePanel = targetId || null;
    for (const md of MOBILE_DOCK_DEFS) {
      const pEl = el(md.panel), bEl = el(md.btn);
      const open = activeMobilePanel === md.panel;
      if (pEl) pEl.classList.toggle("mobile-open", open);
      if (bEl) bEl.classList.toggle("active", open);
    }
    if (activeMobilePanel) {
      if (infoPanel) infoPanel.classList.add("hidden");
      if (activeMobilePanel === "minimap-panel") renderMinimapNow();
      else if (activeMobilePanel === "roster-panel") { rosterCd = 0; updateRoster(0); }
      else if (activeMobilePanel === "log-panel") renderLogs();
    }
  };
  for (const md of MOBILE_DOCK_DEFS) {
    const bEl = el(md.btn);
    if (!bEl) continue;
    bEl.addEventListener("click", () => {
      sfx.play("click");
      setMobileDrawer(activeMobilePanel === md.panel ? null : md.panel);
    });
  }
  const mdockHomeBtn = el("mdock-home");
  if (mdockHomeBtn) {
    mdockHomeBtn.addEventListener("click", () => {
      setMobileDrawer(null);
      flyHome();
    });
  }

  for (const d of [
    { panel: "roster-panel", title: "roster-title", name: "居民名册" },
    { panel: "log-panel", title: "log-title", name: "世界纪事" },
    { panel: "activity-panel", title: "activity-title", name: "世界动态" },
    { panel: "minimap-panel", title: "minimap-title", name: "世界微缩图", hasSub: true },
  ]) {
    const panel = el(d.panel), tEl = el(d.title);
    if (!panel || !tEl) continue;
    let collapsed = false;
    const syncTitle = () => {
      panel.classList.toggle("collapsed", collapsed);
      if (d.hasSub) {
        const firstSpan = tEl.querySelector ? tEl.querySelector("span") : null;
        if (firstSpan) firstSpan.textContent = (collapsed ? "▸ " : "▾ ") + d.name;
      } else {
        tEl.textContent = (collapsed ? "▸ " : "▾ ") + d.name;
      }
      if (!collapsed && d.panel === "minimap-panel") renderMinimapNow();
    };
    syncTitle();
    const toggle = () => {
      if (isMobileUI() && activeMobilePanel === d.panel) {
        sfx.play("click");
        setMobileDrawer(null);
        return;
      }
      collapsed = !collapsed;
      syncTitle();
    };
    panelToggles[d.panel] = toggle;
    tEl.addEventListener("click", toggle);
  }

  // ---- 沉浸纯享观景模式（v0.9.0：V 键或顶栏按钮一键纯净看海看城，零世界干预） ----
  let zenMode = false;
  const zenBtn = el("zen-btn"), zenExit = el("zen-exit");
  function setZenMode(on) {
    zenMode = !!on;
    if (document.body && document.body.classList) document.body.classList.toggle("zen-mode", zenMode);
    if (zenBtn) zenBtn.classList.toggle("active", zenMode);
    if (zenExit) zenExit.classList.toggle("hidden", !zenMode);
  }
  if (zenBtn) zenBtn.addEventListener("click", () => { sfx.play("click"); setZenMode(!zenMode); });
  if (zenExit) zenExit.addEventListener("click", () => { sfx.play("click"); setZenMode(false); });

  // ---- 世界图鉴与文明统计弹窗（v0.9.0：Canvas 四维历史折线图 + 奇观/商船/珍稀/长者飞达名录） ----
  const atlasModal = el("atlas-modal"), atlasKpis = el("atlas-kpis"), atlasList = el("atlas-list");
  const atlasTabs = el("atlas-tabs"), atlasSpan = el("atlas-span"), atlasCv = el("atlas-cv");
  const atlasCtx = atlasCv ? atlasCv.getContext("2d") : null;
  let atlasTab = "wonders", atlasCd = 0;

  function renderAtlasChart(pts) {
    if (!atlasCv || !atlasCtx) return;
    const W = atlasCv.width || 700, H = atlasCv.height || 156;
    atlasCtx.fillStyle = "#090d16";
    atlasCtx.fillRect(0, 0, W, H);
    const padL = 14, padR = 14, padT = 14, padB = 20;
    const pw = W - padL - padR, ph = H - padT - padB;
    atlasCtx.strokeStyle = "#182236";
    atlasCtx.lineWidth = 1;
    for (let gi = 0; gi <= 3; gi++) {
      const gy = padT + (ph * gi) / 3;
      atlasCtx.beginPath(); atlasCtx.moveTo(padL, gy); atlasCtx.lineTo(W - padR, gy); atlasCtx.stroke();
    }
    if (!pts.length) return;
    const series = [
      { key: "pop", col: "#e8d9a0", minMax: 12 },
      { key: "food", col: "#7ad08a", minMax: 50 },
      { key: "mood", col: "#7ab8ff", fixedMax: 100 },
      { key: "settles", col: "#f0a060", minMax: 4 },
    ];
    for (const sr of series) {
      let mx = sr.fixedMax || sr.minMax || 1;
      if (!sr.fixedMax) for (let i = 0; i < pts.length; i++) if (pts[i][sr.key] > mx) mx = pts[i][sr.key];
      atlasCtx.strokeStyle = sr.col;
      atlasCtx.lineWidth = 1.8;
      atlasCtx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const x = pts.length === 1 ? padL + pw * 0.5 : padL + (i / (pts.length - 1)) * pw;
        const y = padT + ph * (1 - Math.max(0, Math.min(1, (pts[i][sr.key] || 0) / mx)));
        if (i === 0) atlasCtx.moveTo(x, y); else atlasCtx.lineTo(x, y);
      }
      atlasCtx.stroke();
      const last = pts[pts.length - 1];
      const lx = pts.length === 1 ? padL + pw * 0.5 : padL + pw;
      const ly = padT + ph * (1 - Math.max(0, Math.min(1, (last[sr.key] || 0) / mx)));
      atlasCtx.fillStyle = sr.col;
      atlasCtx.fillRect(lx - 2.2, ly - 2.2, 4.4, 4.4);
    }
    const m0 = pts[0].m || 0, m1 = pts[pts.length - 1].m || 0;
    const fmtM = m => `${Math.floor(m / SIM.YEAR_DAYS) + 1}年${(m % SIM.YEAR_DAYS) + 1}月`;
    atlasCtx.fillStyle = "#5f6b80";
    atlasCtx.font = "10px sans-serif";
    atlasCtx.textAlign = "left"; atlasCtx.fillText(fmtM(m0), padL, H - 5);
    atlasCtx.textAlign = "right"; atlasCtx.fillText(fmtM(m1), W - padR, H - 5);
    atlasCtx.textAlign = "left";
    if (atlasSpan) atlasSpan.textContent = pts.length > 1 ? `近 ${pts.length} 个月演化轨迹` : "首月实时采样";
  }

  function renderAtlasNow() {
    if (!atlasModal || atlasModal.classList.contains("hidden")) return;
    const alive = agents.filter(a => !a.dead);
    let moodSum = 0, bondPairs = 0;
    for (const a of alive) {
      moodSum += (a.mood === undefined ? 80 : a.mood);
      if (a.friend && !a.friend.dead && a.id < a.friend.id) bondPairs++;
    }
    const avgMood = alive.length ? Math.round((moodSum / alive.length) * 10) / 10 : 0;
    const curFood = Math.floor(totalFood());
    const curDrinks = jointStock("beer") + jointStock("juice") + jointStock("coffee");
    const curMonth = Math.floor(world.time / SIM.DAY_LEN);
    const pts = Array.isArray(world.history) ? world.history.slice(-180) : [];
    if (!pts.length || pts[pts.length - 1].m !== curMonth) {
      pts.push({ m: curMonth, pop: alive.length, food: curFood, mood: avgMood, settles: world.settlements.length });
    }
    if (atlasKpis) {
      const sk = typeof seasonOf === "function" ? seasonOf(world.time) : "spring";
      const sName = (typeof SEASON_NAMES !== "undefined" && SEASON_NAMES[sk]) || "春";
      const brDone = (world.bridges || []).filter(b => b.done).length;
      let maxGenNow = world.maxGen || 1;
      for (const a of alive) if ((a.gen || 1) > maxGenNow) maxGenNow = a.gen || 1;
      atlasKpis.innerHTML =
        `<div class="atlas-kpi"><div class="ak-lab">总人口</div><div class="ak-val">${alive.length}</div><div class="ak-sub">挚友 ${bondPairs} 对 · 传至第 ${maxGenNow} 代</div></div>` +
        `<div class="atlas-kpi"><div class="ak-lab">全境存粮</div><div class="ak-val" style="color:#7ad08a">${curFood}</div><div class="ak-sub">佳酿饮品 ${curDrinks} 份</div></div>` +
        `<div class="atlas-kpi"><div class="ak-lab">平均心情</div><div class="ak-val" style="color:#7ab8ff">${avgMood}</div><div class="ak-sub">${sName}季 · 庆典 ${world.festivalCount || 0} 次</div></div>` +
        `<div class="atlas-kpi"><div class="ak-lab">定居聚落</div><div class="ak-val" style="color:#f0a060">${world.settlements.length}</div><div class="ak-sub">跨海桥 ${brDone} 座 · 海贸 ${world.tradeCount || 0} 次</div></div>`;
    }
    const atlasJobsEl = el("atlas-jobs");
    if (atlasJobsEl) {
      const jc = {};
      for (const a of alive) jc[a.job] = (jc[a.job] || 0) + 1;
      const JDEFS = [
        ["farmer", "农夫", "#72c46a"], ["builder", "工匠", "#e0a858"], ["lumberjack", "伐木", "#a87848"],
        ["miner", "采石", "#8a9bb0"], ["fisher", "渔民", "#58b2dc"], ["hunter", "猎人", "#d46a6a"], ["explorer", "探险", "#b688f0"],
      ];
      const tot = Math.max(1, alive.length);
      const barSegs = JDEFS.filter(d => jc[d[0]]).map(d => `<div style="width:${(jc[d[0]] / tot * 100).toFixed(1)}%;background:${d[2]}" title="${d[1]} ${jc[d[0]]}人"></div>`).join("");
      const legSegs = JDEFS.filter(d => jc[d[0]]).map(d => `<span><i style="background:${d[2]}"></i>${d[1]} ${jc[d[0]]}</span>`).join("");
      atlasJobsEl.innerHTML = `<div class="aj-bar">${barSegs}</div><div class="aj-leg">${legSegs || "暂无在世居民"}</div>`;
    }
    renderAtlasChart(pts);
    if (!atlasList) return;
    const cards = [];
    if (atlasTab === "wonders") {
      const addW = (arr, title, unlockHint, badge) => {
        if (arr && arr.length) {
          for (const w of arr) {
            const st = settleOf(w.x, w.y);
            const sub = w.title ? `${escHtml(w.title)} · (${w.x}, ${w.y})` : `${st ? escHtml(st.name) : "边疆"} · (${w.x}, ${w.y})`;
            cards.push(`<div class="atlas-card clickable" data-atile="1" data-fx="${w.x}" data-fy="${w.y}"><div><div class="ac-title">${badge} ${title}</div><div class="ac-desc">${sub}</div></div><span class="ac-go">飞往 ⌖</span></div>`);
          }
        } else {
          cards.push(`<div class="atlas-card"><div><div class="ac-title" style="color:#6b7688">${badge} ${title}（未建成）</div><div class="ac-desc">${unlockHint}</div></div></div>`);
        }
      };
      if (world.bridges && world.bridges.length) {
        for (const br of world.bridges) {
          const mid = br.pts && br.pts.length ? br.pts[br.pts.length >> 1] : { x: br.fromX, y: br.fromY };
          const stTxt = br.done ? `全线合龙贯通（${br.total || br.built} 跨）` : `施工推进中（${br.built || 0}/${br.total || "?"} 跨）`;
          cards.push(`<div class="atlas-card clickable" data-atile="1" data-fx="${mid.x}" data-fy="${mid.y}"><div><div class="ac-title">🌉 「${escHtml(br.fromName || "此岸")}」↔「${escHtml(br.toName || "彼岸")}」跨海大桥</div><div class="ac-desc">${stTxt} · (${mid.x}, ${mid.y})</div></div><span class="ac-go">飞往 ⌖</span></div>`);
        }
      } else {
        cards.push(`<div class="atlas-card"><div><div class="ac-title" style="color:#6b7688">🌉 跨海大桥（未立项）</div><div class="ac-desc">城邦时代（L2 城镇）邻近已命名岛屿（中心距 ≤68）自动选线架设</div></div></div>`);
      }
      addW(world.museums, "文明藏品阁", "城邦时代（人口 ≥18）或出土上古文物后自动兴建", "🏛");
      addW(world.markets, "四海奇珍市集", "城邦时代（L2 城镇）且人口 ≥16 自动开市", "🏮");
      addW(world.observatories, "星象台奇观", "文明时代（L3 城市）且人口 ≥28 自动规划", "🔭");
      addW(world.monuments, "文明纪功碑", "城邦时代（L2 城镇）且人口 ≥24 自动树立", "🏛");
      addW(world.academies, "弦歌学堂", "城邦时代（L1 村庄以上）且人口 ≥14 自动兴建", "📜");
      addW(world.hotsprings, "山麓温泉", "城邦时代（L1 村庄以上）依山聚落人口 ≥16 自动开辟", "♨️");
      addW(world.parks, "游乐园奇观", "文明时代（L3 城市）且人口 ≥16 自动规划", "🎡");
      addW(world.lighthouses, "海岸灯塔", "城邦时代（L2 城镇）沿海聚落人口 ≥18", "🗼");
      addW(world.windmills, "风车磨坊", "城邦时代（L2 城镇）农耕聚落人口 ≥16", "🌾");
      addW(world.bonfires, "篝火广场", "定居时代（L1 村庄）总人口 ≥20", "🔥");
    } else if (atlasTab === "relics") {
      const rels = world.relics || [];
      const mus0 = (world.museums && world.museums[0]) || null;
      for (const r of rels) {
        const fx = (r.housed && mus0) ? mus0.x : (r.ruinX !== undefined ? r.ruinX : 0);
        const fy = (r.housed && mus0) ? mus0.y : (r.ruinY !== undefined ? r.ruinY : 0);
        const stBadge = r.housed ? `🏛 奉藏于「${escHtml(r.museumCity || (mus0 && mus0.city) || "主城")}」藏品阁` : "⏳ 待藏品阁落成入藏";
        cards.push(`<div class="atlas-card clickable" data-atile="1" data-fx="${fx}" data-fy="${fy}"><div><div class="ac-title" style="color:#ffd978">${r.icon} ${escHtml(r.name)} · <span style="font-size:11px;color:#8be0d8">${escHtml(r.eraTag)}</span></div><div class="ac-desc">${stBadge} · ${escHtml(r.finder || "探险家")} 发掘于「${escHtml(r.ruinName || "古迹")}」<br>${escHtml(r.blessing)}</div></div><span class="ac-go">瞻仰 ⌖</span></div>`);
      }
      const ruins = world.ruins || [];
      for (const ru of ruins) {
        if (tileAt(ru.x, ru.y) !== T.RUIN) continue;
        const stTxt = ru.surveyed ? `⛏ 已勘探 ${ru.strata || 1}/${ru.maxStrata || 2} 层` : "🔮 秘境未发掘（待考古）";
        cards.push(`<div class="atlas-card clickable" data-atile="1" data-fx="${ru.x}" data-fy="${ru.y}"><div><div class="ac-title">🗿 ${escHtml(ru.name)}（${escHtml(ru.origin || "远方秘境")}）</div><div class="ac-desc">${stTxt}${ru.discoverer ? " · 首见：" + escHtml(ru.discoverer) : ""} · (${ru.x}, ${ru.y})</div></div><span class="ac-go">飞往 ⌖</span></div>`);
      }
      if (!cards.length) {
        cards.push(`<div class="atlas-card"><div><div class="ac-title" style="color:#6b7688">尚未发现上古遗迹秘境与传世藏品</div><div class="ac-desc">随着探险家扬帆点亮远洋未知岛屿与深山幽谷，将陆续发现上古遗迹并触发考古奇遇</div></div></div>`);
      }
    } else if (atlasTab === "fleet") {
      const activeShips = world.ships.filter(s => s.state !== "docked");
      for (let i = 0; i < world.ships.length; i++) {
        const sh = world.ships[i];
        if (sh.state === "docked") continue;
        let desc;
        if (sh.trade) {
          const icn = (typeof TRADE_ITEM_CN !== "undefined" && TRADE_ITEM_CN[sh.cargoItem]) || sh.cargoItem;
          desc = `${escHtml(sh.fromName || "出发港")} → ${escHtml(sh.toName || "目的港")} · ${icn}×${sh.cargoAmt}`;
        } else if (sh.boat) {
          desc = `${sh.sailor ? escHtml(sh.sailor.name) : "渔民"} · 渔舱 ${Math.floor(sh.hold || 0)}/${SIM.BOAT_HOLD_CAP}`;
        } else {
          desc = `${sh.sailor ? escHtml(sh.sailor.name) : "救援队"} · ${SHIP_STATE_CN[sh.state] || sh.state}`;
        }
        cards.push(`<div class="atlas-card clickable" data-aship="${i}"><div><div class="ac-title">${sh.trade ? "⛵ " : "🚢 "}${shipKindName(sh)}</div><div class="ac-desc">${desc}</div></div><span class="ac-go">追踪 ⌖</span></div>`);
      }
      if (!activeShips.length) {
        cards.push(`<div class="atlas-card"><div><div class="ac-title" style="color:#6b7688">当前海面尚无在航船只</div><div class="ac-desc">码头建成后将派出远航船与渔船；多城进入城邦时代后自动开辟城际商船航线</div></div></div>`);
      }
    } else if (atlasTab === "rare") {
      const rares = creatures.filter(c => !c.dead && (CREATURE_META[c.type].mythic || CREATURE_META[c.type].rare || c.type === "whale" || c.type === "panda" || c.type === "crane"))
        .sort((a, b) => (CREATURE_META[b.type].mythic ? 1 : 0) - (CREATURE_META[a.type].mythic ? 1 : 0));
      for (let i = 0; i < rares.length; i++) {
        const c = rares[i];
        const idx = creatures.indexOf(c);
        const meta = CREATURE_META[c.type];
        const st = c.tamed && c.owner ? `认主陪伴 ${escHtml(c.owner.name)}` : (meta.mythic ? "山海巡游" : "自在漫游");
        const badge = meta.mythic ? "🐉 [山海神兽] " : "✨ ";
        const extra = meta.blessing ? ` · ${escHtml(meta.blessing.split("：")[0])}` : (meta.lore ? ` · ${escHtml(meta.lore.slice(0, 16))}…` : "");
        cards.push(`<div class="atlas-card clickable" data-acreat="${idx}"><div><div class="ac-title">${badge}${meta.name}（${Math.floor(c.age)} 岁）</div><div class="ac-desc">${st} · (${Math.floor(c.x)}, ${Math.floor(c.y)})${extra}</div></div><span class="ac-go">寻踪 ⌖</span></div>`);
      }
      if (!rares.length) {
        cards.push(`<div class="atlas-card"><div><div class="ac-title" style="color:#6b7688">尚未发现山海神兽与珍稀灵物</div><div class="ac-desc">随文明昌盛与远洋开拓，青龙、麒麟、鲲鹏、九尾灵狐、玄武、凤凰及食铁兽等将陆续现世</div></div></div>`);
      }
    } else if (atlasTab === "clans") {
      const cmap = new Map();
      for (const a of alive) {
        const sn = a.surname || (a.native ? "原住" : "先民");
        let c = cmap.get(sn);
        if (!c) { c = { sn, members: [], maxG: 1, masters: 0, elder: a }; cmap.set(sn, c); }
        c.members.push(a);
        if ((a.gen || 1) > c.maxG) c.maxG = a.gen || 1;
        if ((a.skill || 0) >= 0.55) c.masters++;
        if (a.age > c.elder.age) c.elder = a;
      }
      const clans = [...cmap.values()].sort((a, b) => (b.members.length - a.members.length) || (b.maxG - a.maxG));
      for (const c of clans) {
        const place = agentPlaceLabel(c.elder);
        const masterTxt = c.masters ? ` · 名匠 ${c.masters} 人` : "";
        cards.push(`<div class="atlas-card clickable" data-aid="${c.elder.id}"><div><div class="ac-title">🏮 ${escHtml(c.sn)}氏宗族 · 在世 ${c.members.length} 人（传至第 ${c.maxG} 代）</div><div class="ac-desc">族长 ${escHtml(c.elder.name)}（${Math.floor(c.elder.age)}岁 · 第 ${c.elder.gen || 1} 代）· ${escHtml(place)}${masterTxt}</div></div><span class="ac-go">寻访族长 ⌖</span></div>`);
      }
      if (!clans.length) {
        cards.push(`<div class="atlas-card"><div><div class="ac-title" style="color:#6b7688">尚无在世宗族</div><div class="ac-desc">先民繁衍生息后，各姓氏宗族将在此开枝散叶</div></div></div>`);
      }
    } else if (atlasTab === "epics") {
      const eps = Array.isArray(world.epics) ? world.epics : [];
      for (let ei = eps.length - 1; ei >= 0; ei--) {
        const ep = eps[ei];
        const sk = typeof seasonOf === "function" ? seasonOf(ep.t || 0) : "spring";
        const sName = (typeof SEASON_NAMES !== "undefined" && SEASON_NAMES[sk]) || "春";
        const hasLoc = Number.isFinite(ep.x) && Number.isFinite(ep.y);
        cards.push(`<div class="atlas-card${hasLoc ? " clickable" : ""}"${hasLoc ? ` data-atile="1" data-fx="${ep.x}" data-fy="${ep.y}"` : ""}><div><div class="ac-title" style="color:#f4d488">${escHtml(ep.icon || "📜")} 第 ${ei + 1} 章 · ${escHtml(ep.title || "文明大事")} <span style="font-size:11px;color:#8fa6c6">${formatSimDate(ep.t || 0)} · ${sName}</span></div><div class="ac-desc">${escHtml(ep.desc || "")}${hasLoc ? ` · (${ep.x}, ${ep.y})` : ""}</div></div>${hasLoc ? `<span class="ac-go">追忆 ⌖</span>` : ""}</div>`);
      }
      if (!cards.length) {
        cards.push(`<div class="atlas-card"><div><div class="ac-title" style="color:#6b7688">史诗长卷尚待书写</div><div class="ac-desc">随时代跃迁、奇观落成、文物出土与天象奇遇，重大文明里程碑将永久镌刻于此</div></div></div>`);
      }
    } else {
      const masters = alive.filter(a => (a.skill || 0) >= 0.55).sort((a, b) => (b.skill || 0) - (a.skill || 0)).slice(0, 4);
      for (const a of masters) {
        const place = agentPlaceLabel(a);
        const tier = (a.skill || 0) >= 0.85 ? "百工宗师" : "巧匠名家";
        const pct = Math.round((a.skill || 0) * (SIM.SKILL_MAX_BONUS || 0.35) * 100);
        cards.push(`<div class="atlas-card clickable" data-aid="${a.id}"><div><div class="ac-title">★ ${escHtml(a.name)} · ${tier}</div><div class="ac-desc">${JOBS_CN[a.job] || a.job}（+${pct}%工效）· ${escHtml(place)}</div></div><span class="ac-go">查看 ⌖</span></div>`);
      }
      const elders = alive.slice().sort((a, b) => b.age - a.age).slice(0, 5);
      for (const a of elders) {
        const place = agentPlaceLabel(a);
        cards.push(`<div class="atlas-card clickable" data-aid="${a.id}"><div><div class="ac-title">👑 ${escHtml(a.name)} · ${Math.floor(a.age)} 岁</div><div class="ac-desc">${JOBS_CN[a.job] || a.job} · ${escHtml(place)}${a.friend && !a.friend.dead ? ` · 挚友 ${escHtml(a.friend.name)}` : ""}</div></div><span class="ac-go">查看 ⌖</span></div>`);
      }
      for (const a of alive) {
        if (cards.length >= 14) break;
        if (a.friend && !a.friend.dead && a.id < a.friend.id) {
          cards.push(`<div class="atlas-card clickable" data-aid="${a.id}"><div><div class="ac-title">♥ ${escHtml(a.name)} & ${escHtml(a.friend.name)}</div><div class="ac-desc">挚友羁绊 · ${a.friendNear ? "正在并肩同行" : "各自忙碌中"}</div></div><span class="ac-go">查看 ⌖</span></div>`);
        }
      }
    }
    atlasList.innerHTML = cards.join("");
  }

  function updateAtlas(dt) {
    if (!atlasModal || atlasModal.classList.contains("hidden")) return;
    atlasCd -= dt;
    if (atlasCd > 0) return;
    atlasCd = 0.8;
    renderAtlasNow();
  }

  if (atlasTabs) {
    atlasTabs.addEventListener("click", e => {
      const tb = e.target.closest ? e.target.closest(".atlas-tab") : null;
      if (!tb || !tb.dataset.atab) return;
      sfx.play("click");
      atlasTab = tb.dataset.atab;
      if (atlasTabs.querySelectorAll) {
        atlasTabs.querySelectorAll(".atlas-tab").forEach(n => n.classList.toggle("active", n === tb));
      }
      renderAtlasNow();
    });
  }
  if (atlasList) {
    atlasList.addEventListener("click", e => {
      const card = e.target.closest ? e.target.closest(".atlas-card.clickable") : null;
      if (!card) return;
      closeModal("atlas-modal");
      if (card.dataset.aid !== undefined) {
        const a = agents.find(x => !x.dead && x.id === +card.dataset.aid);
        if (a) focusAgent(a);
      } else if (card.dataset.aship !== undefined) {
        const sh = world.ships[+card.dataset.aship];
        if (sh) {
          selectedAgent = null; selectedCreature = null; selectedShip = sh;
          flyTo(sh.x, sh.y);
          showShipPanel(sh);
        }
      } else if (card.dataset.acreat !== undefined) {
        const c = creatures[+card.dataset.acreat];
        if (c && !c.dead) {
          selectedAgent = null; selectedShip = null; selectedCreature = c;
          flyTo(c.x, c.y);
          showCreaturePanel(c);
        }
      } else if (card.dataset.atile) {
        const tx = +card.dataset.fx, ty = +card.dataset.fy;
        flyTo(tx + 0.5, ty + 0.5);
        showTilePanel(tx, ty, CW * 0.5, CH * 0.5);
      }
    });
  }

  // ---- 教程、图鉴与机制演示弹窗（v0.6.0 / v0.9.0）：打开演示时暂停主世界，关闭恢复 ----
  let demoSavedSpeed = null;
  function openModal(id) {
    const m = el(id);
    if (!m) return;
    m.classList.remove("hidden");
    sfx.play("modal");
    if (id === "atlas-modal") {
      atlasCd = 0;
      renderAtlasNow();
    } else if (id === "demo-modal") {
      demoSavedSpeed = speed;
      if (speed !== 0) setSpeed(0);
      demoRefreshMenu();
      if (!demoState) demoWelcome();
    }
  }
  function closeModal(id) {
    const m = el(id);
    if (!m) return;
    m.classList.add("hidden");
    if (id === "demo-modal") {
      demoState = null;
      if (demoSavedSpeed !== null) { setSpeed(demoSavedSpeed); demoSavedSpeed = null; }
    }
  }
  const atlasBtn = el("atlas-btn");
  if (atlasBtn) atlasBtn.addEventListener("click", () => {
    sfx.play("click");
    if (atlasModal && !atlasModal.classList.contains("hidden")) closeModal("atlas-modal"); else openModal("atlas-modal");
  });
  const helpBtn = el("help-btn");
  if (helpBtn) helpBtn.addEventListener("click", () => {
    sfx.play("click");
    const m = el("help-modal");
    if (m && !m.classList.contains("hidden")) closeModal("help-modal"); else openModal("help-modal");
  });
  const changelogBtn = el("changelog-btn");
  if (changelogBtn) changelogBtn.addEventListener("click", () => {
    sfx.play("click");
    const m = el("changelog-modal");
    if (m && !m.classList.contains("hidden")) closeModal("changelog-modal"); else openModal("changelog-modal");
  });

  // ---- 焦点镜头自动巡礼（v0.10.0：T 键或顶栏按钮，零世界干预纯观察视角轮播） ----
  var tourMode = false, tourIdx = 0, tourCd = 0;
  const tourBtn = el("tour-btn");
  function collectTourSpots() {
    const spots = [];
    if (world.festival) spots.push({ kind: "tile", x: world.festival.x, y: world.festival.y });
    for (const br of (world.bridges || [])) {
      if (br.pts && br.pts.length) {
        const m = br.pts[br.pts.length >> 1];
        spots.push({ kind: "tile", x: m.x, y: m.y });
      }
    }
    for (const sh of world.ships) if (sh.state !== "docked") spots.push({ kind: "ship", ref: sh });
    for (const arr of [world.museums, world.markets, world.observatories, world.monuments, world.academies, world.hotsprings, world.parks, world.lighthouses]) {
      if (arr) for (const w of arr) spots.push({ kind: "tile", x: w.x, y: w.y });
    }
    if (world.ruins) {
      for (const ru of world.ruins) {
        const ch = world.chunks.get(chunkKey(ru.x >> 5, ru.y >> 5));
        if (ch && ch.gen && ch.tiles[cIdx(ru.x, ru.y)] !== T.VOID) spots.push({ kind: "tile", x: ru.x, y: ru.y });
      }
    }
    for (const c of creatures) {
      if (!c.dead && CREATURE_META[c.type] && CREATURE_META[c.type].mythic) spots.push({ kind: "creat", ref: c });
    }
    for (const a of agents) {
      if (!a.dead && ((a.skill || 0) >= 0.55 || a.job === "explorer")) { spots.push({ kind: "agent", ref: a }); if (spots.length > 22) break; }
    }
    for (const c of creatures) {
      if (!c.dead && CREATURE_META[c.type] && !CREATURE_META[c.type].mythic && (CREATURE_META[c.type].rare || c.type === "whale")) spots.push({ kind: "creat", ref: c });
    }
    for (const s of world.settlements) spots.push({ kind: "tile", x: s.x, y: s.y });
    return spots;
  }
  function stepTourSpot() {
    if (!tourMode) return;
    const spots = collectTourSpots();
    if (!spots.length) return;
    const sp = spots[tourIdx % spots.length];
    tourIdx = (tourIdx + 1) % Math.max(1, spots.length);
    if (sp.kind === "agent" && !sp.ref.dead) { focusAgent(sp.ref); followMode = true; syncFollowBtn(); }
    else if (sp.kind === "ship") { selectedAgent = null; selectedCreature = null; selectedShip = sp.ref; flyTo(sp.ref.x, sp.ref.y); followMode = true; syncFollowBtn(); }
    else if (sp.kind === "creat" && !sp.ref.dead) { selectedAgent = null; selectedShip = null; selectedCreature = sp.ref; flyTo(sp.ref.x, sp.ref.y); followMode = true; syncFollowBtn(); }
    else { clearSelection(); flyTo(sp.x + 0.5, sp.y + 0.5); }
  }
  function updateTour(dt) {
    if (!tourMode) return;
    tourCd -= dt;
    if (tourCd <= 0) { tourCd = 8.5; stepTourSpot(); }
  }
  function setTourMode(on) {
    tourMode = !!on;
    if (tourBtn) {
      tourBtn.classList.toggle("active", tourMode);
      tourBtn.textContent = tourMode ? "🎬 巡礼中" : "🎬 巡礼";
    }
    if (tourMode) {
      tourCd = 8.5;
      stepTourSpot();
    }
  }
  if (tourBtn) tourBtn.addEventListener("click", () => { sfx.play("click"); setTourMode(!tourMode); });
  canvas.addEventListener("pointerdown", () => { if (tourMode) setTourMode(false); });
  if (minimapCv) minimapCv.addEventListener("pointerdown", () => { if (tourMode) setTourMode(false); });

  // ---- 全局键盘快捷键（输入框内打字时自动屏蔽单键快捷键，Esc 智能逐层退出） ----
  window.addEventListener("keydown", e => {
    const tag = e.target && e.target.tagName;
    const inInput = tag === "INPUT" || tag === "TEXTAREA";
    if (e.key === "Escape") {
      if (inInput && e.target === rosterSearch) {
        if (rosterQuery) {
          rosterSearch.value = ""; rosterQuery = "";
          if (rosterSearchClear) rosterSearchClear.style.display = "none";
          rosterCd = 0; updateRoster(0);
        }
        if (rosterSearch.blur) rosterSearch.blur();
        return;
      }
      for (const mid of ["confirm-modal", "demo-modal", "atlas-modal", "changelog-modal", "help-modal"]) {
        const m = el(mid);
        if (m && !m.classList.contains("hidden")) { closeModal(mid); return; }
      }
      if (tourMode) { setTourMode(false); return; }
      if (zenMode) { setZenMode(false); return; }
      if (deathBox && !deathBox.classList.contains("hidden")) { deathBox.classList.add("hidden"); deathBcd = 0; return; }
      if (!infoPanel.classList.contains("hidden")) { clearSelection(); return; }
      return;
    }
    if (inInput) return;
    if (e.code === "Space") { e.preventDefault(); setSpeed(speed === 0 ? 1 : 0); return; }
    if (e.key === "1") { setSpeed(1); return; }
    if (e.key === "2") { setSpeed(2); return; }
    if (e.key === "3") { setSpeed(10); return; }
    if (e.key === "4") { setSpeed(100); return; }
    if (e.key === "5") { setSpeed(1000); return; }
    if (e.key === "g" || e.key === "G") {
      sfx.play("click");
      if (atlasModal && !atlasModal.classList.contains("hidden")) closeModal("atlas-modal"); else openModal("atlas-modal");
      return;
    }
    if (e.key === "t" || e.key === "T") {
      sfx.play("click");
      setTourMode(!tourMode);
      return;
    }
    if (e.key === "v" || e.key === "V") {
      sfx.play("click");
      setZenMode(!zenMode);
      return;
    }
    if (e.key === "f" || e.key === "F") {
      if (selectedAgent || selectedCreature || selectedShip) { followMode = !followMode; syncFollowBtn(); }
      return;
    }
    if (e.key === "m" || e.key === "M") {
      if (panelToggles["minimap-panel"]) panelToggles["minimap-panel"]();
      return;
    }
    if (e.key === "s" || e.key === "S") {
      toggleSfxUi();
      return;
    }
    if (e.key === "h" || e.key === "H" || e.key === "0") {
      if (tourMode) setTourMode(false);
      flyHome();
    }
  });

  // ---- 存档与读档（v0.7.0）：PNG = 已点亮地图本体（2px/tile），世界状态藏在 tEXt 元数据 ----
  function renderMapImage() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const k of world.litCells) {
      const p = k.split(","), x = +p[0], y = +p[1];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < x0) { x0 = y0 = -26; x1 = y1 = 26; }
    const S = 2;
    const cv = document.createElement("canvas");
    cv.width = (x1 - x0 + 1) * S; cv.height = (y1 - y0 + 1) * S;
    const g = cv.getContext("2d");
    g.clearRect(0, 0, cv.width, cv.height);
    for (const k of world.litCells) {
      const p = k.split(","), x = +p[0], y = +p[1];
      const t = tileAt(x, y);
      if (t === T.VOID) continue;
      let color = TILE_META[t] ? TILE_META[t].color : "#33415a";
      if (t === T.WATER) {
        if (world.ponds && world.ponds.has(k)) color = POND_VARIANTS[(hash2(x, y) * 4) | 0];
        else if (world.rivers && world.rivers.has(k)) color = RIVER_VARIANTS[(hash2(x, y) * 4) | 0];
      }
      g.fillStyle = color;
      g.fillRect((x - x0) * S, (y - y0) * S, S, S);
    }
    return new Promise(res => cv.toBlob(async b => res(new Uint8Array(await b.arrayBuffer())), "image/png"));
  }
  function saveFileName() {
    const d = new Date(), pad = n => String(n).padStart(2, "0");
    return `小世界存档${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}.png`;
  }
  const saveBtn = el("save-btn");
  if (saveBtn) saveBtn.addEventListener("click", async () => {
    sfx.play("click");
    if (typeof saveExport !== "function" || typeof buildSavePng !== "function") { logMsg("存档系统未就绪。"); return; }
    try {
      const data = saveExport();
      data.camera = { x: camera.x, y: camera.y, zoom: camera.zoom };
      const bytes = await buildSavePng(await renderMapImage(), data);
      const url = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
      const a = document.createElement("a");
      a.href = url; a.download = saveFileName();
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      logMsg("世界已存档。");
    } catch (err) { logMsg("存档失败：" + err.message); }
  });
  const loadBtn = el("load-btn"), loadFile = el("load-file");
  let pendingLoad = null;
  if (loadBtn && loadFile) {
    loadBtn.addEventListener("click", () => { sfx.play("click"); loadFile.click(); });
    loadFile.addEventListener("change", async () => {
      const f = loadFile.files && loadFile.files[0];
      loadFile.value = "";
      if (!f) return;
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const data = typeof readSavePng === "function" ? await readSavePng(bytes) : null;
        if (!data || typeof saveImport !== "function") { logMsg("这不是有效的世界存档。"); return; }
        pendingLoad = data;
        const totalDays = Math.floor(world.time / SIM.DAY_LEN);
        const ct = el("confirm-text");
        if (ct) ct.textContent = `读档将覆盖当前世界进度（第${Math.floor(totalDays / SIM.YEAR_DAYS) + 1}年${totalDays % SIM.YEAR_DAYS + 1}月），确定？`;
        openModal("confirm-modal");
      } catch (err) { logMsg("这不是有效的世界存档。"); }
    });
  }
  const confirmOk = el("confirm-ok");
  if (confirmOk) confirmOk.addEventListener("click", () => {
    sfx.play("click");
    closeModal("confirm-modal");
    if (!pendingLoad || typeof saveImport !== "function") return;
    const data = pendingLoad; pendingLoad = null;
    if (demoState && !el("demo-modal").classList.contains("hidden")) closeModal("demo-modal");
    saveImport(data);
    const cam = data.camera || {};
    camera.x = cam.x !== undefined ? cam.x : world.store.x;
    camera.y = cam.y !== undefined ? cam.y : world.store.y;
    if (cam.zoom) camera.zoom = Math.min(6, Math.max(0.1, cam.zoom));
    syncZoomUI();
    clearSelection();
    lastLogSeq = -1; rosterCd = 0; actCd = 0; minimapCd = 0;
    const totalDays = Math.floor(world.time / SIM.DAY_LEN);
    logMsg(`世界恢复至 第${Math.floor(totalDays / SIM.YEAR_DAYS) + 1}年${totalDays % SIM.YEAR_DAYS + 1}月。`);
  });
  const demoBtn = el("demo-btn");
  if (demoBtn) demoBtn.addEventListener("click", () => {
    const m = el("demo-modal");
    if (m && !m.classList.contains("hidden")) closeModal("demo-modal"); else openModal("demo-modal");
  });
  document.querySelectorAll(".modal").forEach(m => {
    m.addEventListener("click", e => {
      if (e.target === m) closeModal(m.id);
      const c = e.target.closest(".modal-close");
      if (c) closeModal(c.dataset.close);
    });
  });
  const demoListEl = el("demo-list");
  if (demoListEl) demoListEl.addEventListener("click", e => {
    const item = e.target.closest("[data-demo]");
    if (!item) return;
    sfx.play("click");
    demoStart(item.dataset.demo);
  });
  const demoSpeedBtn = el("demo-speed");
  if (demoSpeedBtn) demoSpeedBtn.addEventListener("click", () => {
    if (!demoState) return;
    const seq = [0.5, 1, 2, 4];
    demoState.speed = seq[(seq.indexOf(demoState.speed) + 1) % seq.length];
    demoLastSpeed = demoState.speed;
    demoSpeedBtn.textContent = "速度 " + demoState.speed + "×";
    sfx.play("click");
  });
  const demoReplayBtn = el("demo-replay");
  if (demoReplayBtn) demoReplayBtn.addEventListener("click", () => {
    if (!demoState) return;
    demoState.t = 0;
    demoState.done = false;
    sfx.play("click");
  });

  // ---- dev 热刷新：仅 http(s) 下生效，file:// 双击打开时静默跳过 ----
  if (location.protocol !== "file:") {
    let lastM = null;
    setInterval(async () => {
      try {
        const r = await fetch(location.href, { cache: "no-store" });
        const m = r.headers.get("last-modified");
        if (lastM && m && m !== lastM) location.reload();
        if (m) lastM = m;
      } catch (err) { /* 忽略 */ }
    }, 1500);
  }
})();
