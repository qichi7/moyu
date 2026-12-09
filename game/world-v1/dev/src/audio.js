"use strict";
// ============ 音效与动态环境音景引擎（v1.1.1：零资源程序化多音色东方田园声学合成） ============
// 架构亮点：
//   1. 立体声卷积混响空间（程序化生成 1.6s 暖木山谷脉冲响应）+ 动态压缩防削波 + 镜头空间声像定位（StereoPanner）
//   2. 五大程序化器乐音色：古筝/拇指琴拨弦（pluck）、编钟/玉磬泛音（chime）、洞箫/竹笛气息（flute）、远航铜角（horn）、拟音打击与水滴（burst/droplet）
//   3. 镜头感知连续环境音景：随视野海岸远近呼吸起伏的海浪潮汐、四时山林清风、甘霖细雨幕、昼夜林鸟海鸥/星夜虫鸣荷塘、近景劳作马蹄篝火风铃拟音
//   4. 留白式五声雅韵生成小品（宫商角徵羽随四季昼夜流转）+ 高倍速（100×/1000×）智能静默节流保护

const sfx = (() => {
  let ctx = null, master = null, dryBus = null, reverbSend = null;
  let whiteBuf = null, pinkBuf = null;
  let ambNodes = null; // { surfGain, surfFilter, breezeGain, breezeFilter, rainGain }
  let muted = false;
  let simSpeed = 1;
  const _lastPlay = {};

  let _ambAcc = 0;
  let _ecoTimer = 1.8;
  let _foleyTimer = 1.4;
  let _motifTimer = 12.0;
  let _motifStep = 0;

  // 五声音阶频率表（宫商角徵羽：温润东方田园调式）
  const PENTA_DAY = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00, 1046.50];
  const PENTA_NIGHT = [220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99];
  const PENTA_SPRING = [349.23, 392.00, 440.00, 523.25, 587.33, 698.46, 783.99, 880.00, 1046.50];

  function _buildNoiseBuffers() {
    const sr = ctx.sampleRate || 44100;
    const len = Math.floor(sr * 2.8);
    whiteBuf = ctx.createBuffer(1, len, sr);
    pinkBuf = ctx.createBuffer(1, len, sr);
    const wd = whiteBuf.getChannelData(0);
    const pd = pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      wd[i] = w;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    // 首尾 64 采样交叉淡化，确保无缝循环零咔哒声
    const fade = Math.min(64, len >> 3);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      pd[i] = pd[i] * k + pd[len - fade + i] * (1 - k);
      wd[i] = wd[i] * k + wd[len - fade + i] * (1 - k);
    }
  }

  function _buildReverbImpulse() {
    if (typeof ctx.createConvolver !== "function") return null;
    const sr = ctx.sampleRate || 44100;
    const dur = 1.55;
    const len = Math.floor(sr * dur);
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 2.7) * (i < 180 ? (i / 180) : 1);
        const raw = (Math.random() * 2 - 1) * env;
        const damp = 0.36 - t * 0.22;
        lp = lp + damp * (raw - lp);
        d[i] = lp * 0.82;
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    return conv;
  }

  function _startAmbientLoops() {
    if (ambNodes || !pinkBuf) return;
    const now = ctx.currentTime;

    const makeLoop = () => {
      const src = ctx.createBufferSource();
      src.buffer = pinkBuf;
      src.loop = true;
      return src;
    };

    // 1) 沧海潮汐层：粉红噪声 + 低通滤波 + 0.13Hz 潮涌 LFO 呼吸调制
    const surfSrc = makeLoop();
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = "lowpass";
    surfFilter.frequency.setValueAtTime(255, now);
    surfFilter.Q.value = 0.85;
    const surfGain = ctx.createGain();
    surfGain.gain.setValueAtTime(0.0001, now);

    const surfLfo = ctx.createOscillator();
    const surfLfoFreqGain = ctx.createGain();
    surfLfo.type = "sine";
    surfLfo.frequency.setValueAtTime(0.13, now);
    surfLfoFreqGain.gain.setValueAtTime(105, now);
    surfLfo.connect(surfLfoFreqGain);
    surfLfoFreqGain.connect(surfFilter.frequency);

    surfSrc.connect(surfFilter);
    surfFilter.connect(surfGain);
    surfGain.connect(dryBus);
    surfSrc.start(now);
    surfLfo.start(now);

    // 2) 山林清风层：柔和带通气流声
    const breezeSrc = makeLoop();
    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = "bandpass";
    breezeFilter.frequency.setValueAtTime(520, now);
    breezeFilter.Q.value = 1.65;
    const breezeGain = ctx.createGain();
    breezeGain.gain.setValueAtTime(0.0001, now);
    breezeSrc.connect(breezeFilter);
    breezeFilter.connect(breezeGain);
    breezeGain.connect(dryBus);
    breezeSrc.start(now);

    // 3) 甘霖细雨幕：温润中高频雨声（仅雨天平滑淡入）
    const rainSrc = makeLoop();
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.setValueAtTime(1280, now);
    rainFilter.Q.value = 0.85;
    const rainLp = ctx.createBiquadFilter();
    rainLp.type = "lowpass";
    rainLp.frequency.setValueAtTime(2900, now);
    const rainGain = ctx.createGain();
    rainGain.gain.setValueAtTime(0.0001, now);
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainLp);
    rainLp.connect(rainGain);
    rainGain.connect(dryBus);
    rainSrc.start(now);

    ambNodes = { surfGain, surfFilter, breezeGain, breezeFilter, rainGain };
  }

  function init() {
    if (ctx) return;
    try {
      const AC = (typeof window !== "undefined") && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0.0001 : 0.42;

      dryBus = ctx.createGain();
      dryBus.gain.value = 1.0;
      dryBus.connect(master);

      const conv = _buildReverbImpulse();
      if (conv) {
        reverbSend = ctx.createGain();
        reverbSend.gain.value = 0.28;
        const revOut = ctx.createGain();
        revOut.gain.value = 0.85;
        reverbSend.connect(conv);
        conv.connect(revOut);
        revOut.connect(master);
      }

      if (typeof ctx.createDynamicsCompressor === "function") {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -15;
        comp.knee.value = 18;
        comp.ratio.value = 3.8;
        comp.attack.value = 0.004;
        comp.release.value = 0.20;
        master.connect(comp);
        comp.connect(ctx.destination);
      } else {
        master.connect(ctx.destination);
      }

      _buildNoiseBuffers();
      _startAmbientLoops();

      if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
        document.addEventListener("visibilitychange", () => {
          if (!ctx || !master) return;
          const target = (document.hidden || muted) ? 0.0001 : 0.42;
          master.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        });
      }
    } catch (e) { /* 无音频环境静默降级 */ }
  }

  // 根据世界坐标与当前镜头计算立体声声像 pan [-0.68, 0.68] 与距离衰减 [0.35, 1.0]
  function _spatialOf(pos) {
    if (!pos || pos.x === undefined || typeof camera === "undefined") {
      return { pan: 0, atten: 1.0 };
    }
    const dx = pos.x - camera.x;
    const dy = (pos.y !== undefined ? pos.y : camera.y) - camera.y;
    const dist = Math.hypot(dx, dy);
    const viewSpan = 22 / Math.max(0.45, camera.zoom || 1.5);
    const pan = Math.max(-0.68, Math.min(0.68, dx / Math.max(8, viewSpan)));
    const atten = dist <= viewSpan * 0.85
      ? 1.0
      : Math.max(0.32, 1.0 - (dist - viewSpan * 0.85) / (viewSpan * 2.8));
    return { pan, atten };
  }

  function _routeOut(node, tEnd, pos, wetAmt) {
    const sp = _spatialOf(pos);
    let tail = node;
    if (sp.pan !== 0 && typeof ctx.createStereoPanner === "function") {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(sp.pan, ctx.currentTime);
      node.connect(panner);
      tail = panner;
    }
    tail.connect(dryBus);
    if (reverbSend && wetAmt > 0) {
      const wg = ctx.createGain();
      wg.gain.value = wetAmt;
      tail.connect(wg);
      wg.connect(reverbSend);
    }
  }

  // ---- 器乐音色 1：古筝 / 拇指琴温润拨弦（基频三角波 + 倍频正弦泛音 + 拨片瞬态 + 低通包络） ----
  function pluck({ freq = 440, dur = 0.42, vol = 0.24, delay = 0, pos = null, bright = 4.2, wet = 0.36 }) {
    if (!ctx) return;
    const sp = _spatialOf(pos);
    const v = vol * sp.atten;
    if (v < 0.004) return;
    const t0 = ctx.currentTime + delay;

    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(Math.min(7200, freq * bright), t0);
    filt.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 1.45), t0 + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    const o1 = ctx.createOscillator();
    o1.type = "triangle";
    o1.frequency.setValueAtTime(freq, t0);

    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    o2.type = "sine";
    o2.frequency.setValueAtTime(freq * 2, t0);
    g2.gain.setValueAtTime(0.28, t0);
    g2.gain.exponentialRampToValueAtTime(0.01, t0 + dur * 0.45);

    o1.connect(filt);
    o2.connect(g2);
    g2.connect(filt);

    // 极轻微木质拨弦瞬态
    if (pinkBuf) {
      const ns = ctx.createBufferSource();
      ns.buffer = pinkBuf;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(v * 0.22, t0);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022);
      ns.connect(ng);
      ng.connect(filt);
      ns.start(t0, (Math.random() * 1.8));
      ns.stop(t0 + 0.026);
    }

    filt.connect(g);
    _routeOut(g, t0 + dur + 0.05, pos, wet);
    o1.start(t0); o1.stop(t0 + dur + 0.04);
    o2.start(t0); o2.stop(t0 + dur * 0.5 + 0.04);
  }

  // ---- 器乐音色 2：东方编钟 / 玉磬 / 琉璃风铃（基音 + 非谐泛音双衰减 + 丰润混响） ----
  function chime({ freq = 784, dur = 0.68, vol = 0.20, delay = 0, pos = null, ratio = 2.756, wet = 0.52 }) {
    if (!ctx) return;
    const sp = _spatialOf(pos);
    const v = vol * sp.atten;
    if (v < 0.004) return;
    const t0 = ctx.currentTime + delay;

    const mix = ctx.createGain();
    const o1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    o1.type = "sine";
    o1.frequency.setValueAtTime(freq, t0);
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(v, t0 + 0.005);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    o2.type = "sine";
    o2.frequency.setValueAtTime(Math.min(9500, freq * ratio), t0);
    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.linearRampToValueAtTime(v * 0.34, t0 + 0.003);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.38);

    o1.connect(g1); g1.connect(mix);
    o2.connect(g2); g2.connect(mix);
    _routeOut(mix, t0 + dur + 0.05, pos, wet);

    o1.start(t0); o1.stop(t0 + dur + 0.04);
    o2.start(t0); o2.stop(t0 + dur * 0.42 + 0.04);
  }

  // ---- 器乐音色 3：竹笛 / 洞箫气息柔音（带微颤音 LFO 与竹管气声） ----
  function flute({ freq = 523.25, dur = 0.75, vol = 0.16, delay = 0, pos = null, slide = 0, wet = 0.48 }) {
    if (!ctx) return;
    const sp = _spatialOf(pos);
    const v = vol * sp.atten;
    if (v < 0.004) return;
    const t0 = ctx.currentTime + delay;

    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(freq * 2.8, t0);

    const g = ctx.createGain();
    const atk = Math.min(0.11, dur * 0.25);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + atk);
    g.gain.setValueAtTime(v * 0.88, t0 + Math.max(atk, dur * 0.65));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);

    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.type = "sine";
    vib.frequency.setValueAtTime(5.1, t0);
    vibG.gain.setValueAtTime(freq * 0.009, t0);
    vib.connect(vibG);
    vibG.connect(o.frequency);

    if (pinkBuf) {
      const ns = ctx.createBufferSource();
      ns.buffer = pinkBuf;
      const bf = ctx.createBiquadFilter();
      bf.type = "bandpass";
      bf.frequency.setValueAtTime(freq * 2.1, t0);
      bf.Q.value = 3.2;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t0);
      ng.gain.linearRampToValueAtTime(v * 0.14, t0 + atk);
      ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      ns.connect(bf); bf.connect(ng); ng.connect(filt);
      ns.start(t0, Math.random() * 1.4);
      ns.stop(t0 + dur + 0.04);
    }

    o.connect(filt);
    filt.connect(g);
    _routeOut(g, t0 + dur + 0.05, pos, wet);
    o.start(t0); o.stop(t0 + dur + 0.04);
    vib.start(t0); vib.stop(t0 + dur + 0.04);
  }

  // ---- 器乐音色 4：远航铜角 / 庄严和鸣（双微失谐锯齿波 + 暖铜低通包络） ----
  function horn({ freq = 196, dur = 0.72, vol = 0.15, delay = 0, pos = null, wet = 0.44 }) {
    if (!ctx) return;
    const sp = _spatialOf(pos);
    const v = vol * sp.atten;
    if (v < 0.004) return;
    const t0 = ctx.currentTime + delay;

    const filt = ctx.createBiquadFilter();
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(freq * 1.6, t0);
    filt.frequency.exponentialRampToValueAtTime(Math.min(2200, freq * 4.5), t0 + dur * 0.35);
    filt.frequency.exponentialRampToValueAtTime(Math.max(140, freq * 1.8), t0 + dur);
    filt.Q.value = 1.1;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + Math.min(0.09, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    for (const det of [0.9965, 1.0035]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(freq * det, t0);
      o.connect(filt);
      o.start(t0);
      o.stop(t0 + dur + 0.04);
    }
    filt.connect(g);
    _routeOut(g, t0 + dur + 0.05, pos, wet);
  }

  // ---- 器乐音色 5：纯音滑音 / 清泉水滴 / 过滤噪声拟音 ----
  function tone({ freq = 440, dur = 0.16, type = "sine", vol = 0.22, delay = 0, slide = 0, atk = 0.008, pos = null, wet = 0.20 }) {
    if (!ctx) return;
    const sp = _spatialOf(pos);
    const v = vol * sp.atten;
    if (v < 0.003) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(28, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    _routeOut(g, t0 + dur + 0.04, pos, wet);
    o.start(t0);
    o.stop(t0 + dur + 0.04);
  }

  function droplet({ freq = 520, vol = 0.14, delay = 0, pos = null }) {
    tone({ freq, dur: 0.065, type: "sine", vol, delay, slide: freq * 1.45, atk: 0.004, pos, wet: 0.42 });
  }

  function burst({ dur = 0.18, vol = 0.14, freq = 800, q = 1.4, type = "bandpass", pink = true, delay = 0, pos = null, wet = 0.14 }) {
    if (!ctx) return;
    const buf = pink ? pinkBuf : whiteBuf;
    if (!buf) return;
    const sp = _spatialOf(pos);
    const v = vol * sp.atten;
    if (v < 0.003) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t0);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + Math.min(0.015, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    _routeOut(g, t0 + dur + 0.04, pos, wet);
    src.start(t0, Math.random() * 1.8);
    src.stop(t0 + dur + 0.03);
  }

  // ---- 自然生态与近景市井微音效合成 ----
  function _playBirdTweet(pos) {
    const base = 1950 + Math.random() * 850;
    const notes = 2 + ((Math.random() * 3) | 0);
    for (let i = 0; i < notes; i++) {
      const f = base * (1 + ((i & 1) ? 0.18 : -0.06));
      const dl = i * (0.075 + Math.random() * 0.03);
      tone({ freq: f, dur: 0.065, type: "sine", vol: 0.055, delay: dl, slide: (i & 1) ? 380 : -240, atk: 0.006, pos, wet: 0.38 });
    }
  }

  function _playSeagullOrCrane(pos, isCrane) {
    if (isCrane) {
      flute({ freq: 880, dur: 0.32, vol: 0.065, slide: 180, pos, wet: 0.55 });
      flute({ freq: 1046.5, dur: 0.42, vol: 0.055, delay: 0.24, slide: -220, pos, wet: 0.55 });
    } else {
      tone({ freq: 1320, dur: 0.22, type: "triangle", vol: 0.045, slide: -420, atk: 0.025, pos, wet: 0.45 });
      tone({ freq: 1180, dur: 0.26, type: "triangle", vol: 0.038, delay: 0.24, slide: -460, atk: 0.025, pos, wet: 0.45 });
    }
  }

  function _playNightCricket(pos) {
    const f = 3850 + Math.random() * 350;
    for (let i = 0; i < 4; i++) {
      tone({ freq: f, dur: 0.026, type: "sine", vol: 0.024, delay: i * 0.038, atk: 0.004, pos, wet: 0.18 });
    }
  }

  // ---- 事件音色库（全部支持可选空间坐标 meta = { x, y, ... }） ----
  const bank = {
    // UI 交互音色
    click: () => pluck({ freq: 660, dur: 0.075, vol: 0.11, bright: 3.0, wet: 0.12 }),
    select: (m) => {
      pluck({ freq: 587.33, dur: 0.16, vol: 0.12, pos: m, bright: 3.6, wet: 0.25 });
      chime({ freq: 880.0, dur: 0.24, vol: 0.08, delay: 0.045, pos: m, ratio: 2.0, wet: 0.30 });
    },
    modal: () => {
      burst({ dur: 0.08, vol: 0.05, freq: 1400, q: 1.8, wet: 0.10 });
      pluck({ freq: 523.25, dur: 0.18, vol: 0.09, delay: 0.02, bright: 2.8, wet: 0.22 });
    },

    // 营造与农桑
    "build-done": (m) => {
      const isWonder = m && m.bType && m.bType !== "house" && m.bType !== "well";
      burst({ dur: 0.05, vol: 0.09, freq: 920, q: 2.2, pos: m });
      const notes = isWonder ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
      notes.forEach((f, i) => pluck({ freq: f, dur: 0.36 + i * 0.06, vol: 0.18, delay: i * 0.075, pos: m }));
      if (isWonder) chime({ freq: 1046.5, dur: 0.72, vol: 0.13, delay: 0.24, pos: m });
    },
    "bridge-done": (m) => {
      // 跨海飞虹合龙：五声古筝扫弦上行 + 镇桥金钟
      [392.0, 440.0, 523.25, 587.33, 783.99, 1046.5].forEach((f, i) =>
        pluck({ freq: f, dur: 0.52, vol: 0.17, delay: i * 0.065, pos: m, wet: 0.48 }));
      chime({ freq: 783.99, dur: 0.95, vol: 0.16, delay: 0.36, pos: m });
    },
    "farm-done": (m) => {
      burst({ dur: 0.09, vol: 0.06, freq: 620, q: 1.4, pos: m });
      pluck({ freq: 587.33, dur: 0.22, vol: 0.15, pos: m });
      pluck({ freq: 880.00, dur: 0.32, vol: 0.15, delay: 0.08, pos: m });
    },
    "pond-done": (m) => {
      droplet({ freq: 480, vol: 0.14, pos: m });
      droplet({ freq: 640, vol: 0.13, delay: 0.09, pos: m });
      chime({ freq: 783.99, dur: 0.45, vol: 0.11, delay: 0.14, pos: m, ratio: 2.0 });
    },

    // 生息、结缘与节俗
    birth: (m) => {
      [783.99, 880.0, 1046.5].forEach((f, i) =>
        chime({ freq: f, dur: 0.42, vol: 0.15, delay: i * 0.085, pos: m, ratio: 2.0 }));
    },
    tame: (m) => {
      pluck({ freq: 698.46, dur: 0.28, vol: 0.15, pos: m });
      pluck({ freq: 880.00, dur: 0.34, vol: 0.15, delay: 0.08, pos: m });
      chime({ freq: 1046.50, dur: 0.50, vol: 0.12, delay: 0.16, pos: m, ratio: 2.0 });
    },
    feast: (m) => {
      burst({ dur: 0.09, vol: 0.08, freq: 210, q: 2.4, type: "lowpass", pos: m });
      [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, i) => {
        pluck({ freq: f, dur: 0.42, vol: 0.17, delay: i * 0.08, pos: m });
        if (i >= 3) chime({ freq: f, dur: 0.55, vol: 0.11, delay: i * 0.08, pos: m });
      });
    },
    festival: (m) => bank.feast(m),
    famine: () => {
      horn({ freq: 220, dur: 0.65, vol: 0.12 });
      horn({ freq: 196, dur: 0.75, vol: 0.12, delay: 0.22 });
    },

    // 远航、海贸与开疆拓土
    "ship-launch": (m) => {
      burst({ dur: 0.38, vol: 0.07, freq: 520, q: 1.1, pos: m, wet: 0.30 });
      chime({ freq: 783.99, dur: 0.48, vol: 0.13, delay: 0.06, pos: m });
    },
    "trade-arrive": (m) => {
      chime({ freq: 783.99, dur: 0.38, vol: 0.14, pos: m });
      chime({ freq: 1046.50, dur: 0.55, vol: 0.15, delay: 0.11, pos: m });
      pluck({ freq: 523.25, dur: 0.26, vol: 0.11, delay: 0.06, pos: m });
    },
    discovery: (m) => {
      flute({ freq: 392.0, dur: 0.62, vol: 0.12, pos: m });
      [392.0, 440.0, 523.25, 587.33, 783.99].forEach((f, i) =>
        pluck({ freq: f, dur: 0.48, vol: 0.14, delay: 0.08 + i * 0.085, pos: m, wet: 0.52 }));
    },
    expand: (m) => {
      horn({ freq: 196.0, dur: 0.62, vol: 0.14, pos: m });
      horn({ freq: 261.63, dur: 0.68, vol: 0.15, delay: 0.18, pos: m });
      horn({ freq: 392.0, dur: 0.88, vol: 0.17, delay: 0.36, pos: m });
      chime({ freq: 783.99, dur: 0.92, vol: 0.13, delay: 0.38, pos: m });
    },

    // 城邦晋升、时代跃迁、古迹出土与山海神兽降临
    "settlement-up": (m) => {
      [261.63, 392.0, 523.25, 659.25, 783.99].forEach((f, i) => {
        pluck({ freq: f, dur: 0.62, vol: 0.16, delay: i * 0.10, pos: m });
        if (i >= 1) chime({ freq: f, dur: 0.78, vol: 0.11, delay: i * 0.10, pos: m });
      });
    },
    "era-up": (m) => {
      horn({ freq: 261.63, dur: 0.85, vol: 0.15, pos: m });
      horn({ freq: 392.00, dur: 0.95, vol: 0.15, delay: 0.18, pos: m });
      [261.63, 329.63, 392.00, 523.25, 659.25, 783.99].forEach((f, i) => {
        pluck({ freq: f, dur: 0.75, vol: 0.17, delay: 0.12 + i * 0.11, pos: m, wet: 0.55 });
        chime({ freq: f * 2, dur: 0.85, vol: 0.09, delay: 0.14 + i * 0.11, pos: m });
      });
    },
    relic: (m) => {
      chime({ freq: 587.33, dur: 0.95, vol: 0.16, pos: m, ratio: 2.0 });
      chime({ freq: 880.00, dur: 1.05, vol: 0.15, delay: 0.12, pos: m, ratio: 2.0 });
      chime({ freq: 1174.66, dur: 1.15, vol: 0.13, delay: 0.26, pos: m });
    },
    mythic: (m) => {
      // 山海瑞兽降临：深沉玉钟 + 空灵洞箫 + 瑶光星尘泛音
      chime({ freq: 293.66, dur: 1.35, vol: 0.18, pos: m, ratio: 2.0, wet: 0.65 });
      flute({ freq: 587.33, dur: 1.05, vol: 0.14, delay: 0.12, slide: 74, pos: m, wet: 0.62 });
      [880.0, 1174.66, 1318.5, 1760.0].forEach((f, i) =>
        chime({ freq: f, dur: 0.75, vol: 0.09, delay: 0.22 + i * 0.10, pos: m, ratio: 2.0, wet: 0.65 }));
    },

    // 晨昏四时与奇观天象
    dawn: () => {
      flute({ freq: 523.25, dur: 0.48, vol: 0.09, wet: 0.50 });
      flute({ freq: 659.25, dur: 0.62, vol: 0.10, delay: 0.22, wet: 0.52 });
      _playBirdTweet(null);
    },
    dusk: () => {
      chime({ freq: 392.00, dur: 1.10, vol: 0.11, ratio: 2.0, wet: 0.58 });
      flute({ freq: 329.63, dur: 0.72, vol: 0.08, delay: 0.16, wet: 0.52 });
    },
    "season-change": () => {
      [659.25, 783.99, 987.77, 1174.66].forEach((f, i) =>
        chime({ freq: f, dur: 0.45, vol: 0.09, delay: i * 0.10, ratio: 2.0, wet: 0.50 }));
    },
    "rain-start": () => {
      burst({ dur: 0.55, vol: 0.055, freq: 1180, q: 1.1, wet: 0.35 });
      [783.99, 659.25, 523.25].forEach((f, i) =>
        droplet({ freq: f * 0.75, vol: 0.09, delay: 0.08 + i * 0.11 }));
    },
    "sky-wonder": (m) => {
      const isMeteor = m && m.kind === "meteor";
      const seq = isMeteor ? [1567.98, 1318.51, 1046.50, 783.99] : [523.25, 659.25, 783.99, 1046.50, 1318.51];
      seq.forEach((f, i) =>
        chime({ freq: f, dur: 0.55, vol: isMeteor ? 0.07 : 0.09, delay: i * 0.075, ratio: 2.0, wet: 0.62 }));
    },
  };

  // 同名音效节流窗口（秒）
  const THROTTLE = {
    click: 0.035, select: 0.08, modal: 0.12,
    "build-done": 0.45, "bridge-done": 1.2, "farm-done": 0.65, "pond-done": 0.9,
    birth: 1.1, tame: 1.2, feast: 2.5, festival: 3.0, famine: 25,
    "ship-launch": 1.8, "trade-arrive": 2.2, discovery: 1.8, expand: 2.0,
    "settlement-up": 1.4, "era-up": 2.0, relic: 1.8, mythic: 2.5,
    dawn: 8, dusk: 8, "season-change": 5, "rain-start": 8, "sky-wonder": 5,
  };

  // 高倍速（>=50×）下自动静默的高频琐碎事件，仅保留时代/城邦/神兽/奇珍等重大里程碑
  const FAST_SKIP = new Set([
    "farm-done", "pond-done", "dawn", "dusk", "season-change",
    "rain-start", "sky-wonder", "ship-launch", "trade-arrive", "birth", "build-done",
  ]);

  function play(name, meta) {
    if (!ctx || muted || !bank[name]) return;
    if (typeof document !== "undefined" && document.hidden) return;
    const isUi = name === "click" || name === "select" || name === "modal";
    if (!isUi && simSpeed >= 50 && FAST_SKIP.has(name)) return;

    const now = ctx.currentTime;
    const speedMul = (!isUi && simSpeed >= 10) ? (simSpeed >= 100 ? 2.6 : 1.5) : 1.0;
    const gap = (THROTTLE[name] || 0.5) * speedMul;
    if (_lastPlay[name] && now - _lastPlay[name] < gap) return;
    _lastPlay[name] = now;
    bank[name](meta);
  }

  // ---- 留白式五声雅韵小品（每 24~38 秒轻抚一缕 3~5 音古筝/洞箫/玉磬乐句） ----
  function _playAmbientPentatonicMotif(isNight, season) {
    const scale = isNight ? PENTA_NIGHT : (season === "spring" ? PENTA_SPRING : PENTA_DAY);
    const len = 3 + ((_motifStep++) % 3); // 3~5 音简淡乐句
    let idx = Math.floor(Math.random() * (scale.length - 3)) + 1;
    let tOff = 0;
    for (let i = 0; i < len; i++) {
      const step = i === 0 ? 0 : (Math.random() < 0.65 ? (Math.random() < 0.55 ? 1 : -1) : 2);
      idx = Math.max(0, Math.min(scale.length - 1, idx + step));
      const f = scale[idx];
      if (isNight || season === "winter") {
        chime({ freq: f * (isNight ? 1 : 2), dur: 1.05, vol: 0.052, delay: tOff, ratio: 2.0, wet: 0.68 });
      } else if (season === "autumn" && i === len - 1) {
        flute({ freq: f, dur: 1.10, vol: 0.058, delay: tOff, wet: 0.62 });
      } else {
        pluck({ freq: f, dur: 0.85, vol: 0.068, delay: tOff, bright: 3.1, wet: 0.58 });
        if (i === len - 1 && Math.random() < 0.55) {
          flute({ freq: f, dur: 0.95, vol: 0.045, delay: tOff + 0.14, wet: 0.62 });
        }
      }
      tOff += 0.34 + Math.random() * 0.32;
    }
  }

  // ---- 近景市井烟火与地标拟音采样（仅在中近景 zoom>=1.18 且常速 <=10× 时触发） ----
  function _sampleCloseUpFoley(cx, cy, isNight) {
    if (typeof world === "undefined" || typeof agents === "undefined") return;
    const scanR = 13.5;

    // 1) 优先采样视野中心正在劳作、骑马奔腾或泡汤的居民
    const nearWork = [];
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.dead || a.state === "voyage") continue;
      if (Math.abs(a.x - cx) > scanR || Math.abs(a.y - cy) > scanR) continue;
      if (a.mount && a.state === "walk") nearWork.push({ kind: "gallop", pos: a });
      else if (a.state === "work" && a.task) nearWork.push({ kind: a.task.type, pos: a });
      else if (a.state === "play" && a.actKind === "bathe") nearWork.push({ kind: "bathe", pos: a });
    }

    // 2) 视野内特色动态地标（篝火噼啪、旋转木马/摩天轮八音盒、凉亭学堂玉风铃、温泉竹笕水滴）
    if (world.buildings) {
      for (let i = 0; i < world.buildings.length; i++) {
        const b = world.buildings[i];
        if (Math.abs(b.x - cx) > scanR || Math.abs(b.y - cy) > scanR) continue;
        if (b.type === "bonfire") nearWork.push({ kind: "bonfire", pos: b });
        else if (b.type === "carousel" || b.type === "ferris") nearWork.push({ kind: "fairground", pos: b });
        else if (b.type === "pavilion" || b.type === "academy" || b.type === "museum") nearWork.push({ kind: "windchime", pos: b });
        else if (b.type === "hotspring") nearWork.push({ kind: "bathe", pos: b });
      }
    }

    if (!nearWork.length) return;
    const pick = nearWork[(Math.random() * nearWork.length) | 0];
    const p = pick.pos;
    switch (pick.kind) {
      case "CHOP":
        burst({ dur: 0.045, vol: 0.065, freq: 520, q: 3.2, pos: p });
        tone({ freq: 185, dur: 0.055, type: "triangle", vol: 0.07, slide: -55, pos: p });
        break;
      case "MINE":
      case "BUILD_BLDG":
      case "BRIDGE":
        chime({ freq: 1480 + Math.random() * 240, dur: 0.16, vol: 0.048, pos: p, ratio: 2.42, wet: 0.25 });
        burst({ dur: 0.035, vol: 0.04, freq: 1900, q: 2.5, pos: p });
        break;
      case "POLY_FARM":
      case "DIG_POND":
      case "EARTHWORK":
        burst({ dur: 0.09, vol: 0.048, freq: 680, q: 1.5, pos: p });
        break;
      case "FISH":
      case "bathe":
        droplet({ freq: 440 + Math.random() * 180, vol: 0.065, pos: p });
        break;
      case "gallop":
        burst({ dur: 0.04, vol: 0.052, freq: 340, q: 2.6, pos: p });
        burst({ dur: 0.04, vol: 0.046, freq: 410, q: 2.6, delay: 0.11, pos: p });
        break;
      case "bonfire":
        burst({ dur: 0.03, vol: 0.045, freq: 2400, q: 2.2, pink: false, pos: p, wet: 0.08 });
        if (isNight && Math.random() < 0.6) {
          burst({ dur: 0.025, vol: 0.038, freq: 1850, q: 2.0, pink: false, delay: 0.09, pos: p, wet: 0.08 });
        }
        break;
      case "fairground": {
        const waltz = [1046.5, 1318.5, 1567.98];
        for (let k = 0; k < 3; k++) {
          chime({ freq: waltz[k], dur: 0.28, vol: 0.038, delay: k * 0.16, pos: p, ratio: 2.0, wet: 0.45 });
        }
        break;
      }
      case "windchime":
        chime({ freq: 1318.5 + Math.random() * 440, dur: 0.45, vol: 0.036, pos: p, ratio: 2.0, wet: 0.55 });
        break;
      default:
        break;
    }
  }

  // ---- 每帧驱动镜头环境音景与自然生态声场 ----
  function tick(realDt) {
    if (!ctx || muted || ctx.state !== "running" || !ambNodes) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (typeof world === "undefined" || typeof camera === "undefined") return;

    _ambAcc += realDt;
    if (_ambAcc >= 0.16) {
      _ambAcc = 0;
      const now = ctx.currentTime;
      const cx = camera.x || 0, cy = camera.y || 0, zm = camera.zoom || 1.5;

      // 五点采样视野内水域占比，驱动沧海潮汐与山林清风平滑过渡
      let waterHits = 0, treeNear = 0;
      const probe = 9 / Math.max(0.5, zm);
      const pts = [[0, 0], [probe, 0], [-probe, 0], [0, probe], [0, -probe]];
      if (typeof rawElevationAt === "function" && typeof ELEV !== "undefined") {
        for (let i = 0; i < pts.length; i++) {
          const e = rawElevationAt(cx + pts[i][0], cy + pts[i][1]);
          if (e < ELEV.SAND_MAX) waterHits++;
        }
      }
      if (world.propHash) {
        treeNear = Math.min(8, world.propHash.queryRadius(cx, cy, 11, p => !p.depleted && (p.kind === "tree" || p.kind === "bamboo")).length);
      }

      const seaRatio = waterHits / 5;
      const wideView = Math.max(0, Math.min(1, (1.6 - zm) / 1.1));
      const pauseMul = simSpeed === 0 ? 0.55 : 1.0;

      const inStorm = world.storm ? Math.max(0, 1 - Math.hypot(cx - world.storm.x, cy - world.storm.y) / ((world.storm.r || 13.5) * 2.2)) : 0;
      const targetSurf = Math.max(0.008, (0.014 + seaRatio * 0.048 + wideView * 0.020 + inStorm * 0.035) * pauseMul);
      const targetBreeze = Math.max(0.004, (0.009 + (treeNear / 8) * 0.022 + wideView * 0.012 + inStorm * 0.038) * pauseMul);
      const targetRain = ((world.rain || inStorm > 0.25) && simSpeed > 0) ? (0.055 + inStorm * 0.025) : 0.0001;

      ambNodes.surfGain.gain.setTargetAtTime(targetSurf, now, 0.28);
      ambNodes.breezeGain.gain.setTargetAtTime(targetBreeze, now, 0.28);
      ambNodes.rainGain.gain.setTargetAtTime(targetRain, now, 0.35);

      const sn = typeof seasonOf === "function" ? seasonOf(world.time) : "spring";
      const breezeHz = sn === "winter" ? 680 : sn === "autumn" ? 590 : 490;
      ambNodes.breezeFilter.frequency.setTargetAtTime(breezeHz, now, 0.4);
    }

    if (simSpeed <= 0) return;

    const isNight = world.timeOfDay > SIM.NIGHT_START || world.timeOfDay < SIM.NIGHT_END;
    const sn = typeof seasonOf === "function" ? seasonOf(world.time) : "spring";

    // 自然虫鸟水滴声场（常速 ~ 20× 下呼吸触发）
    if (simSpeed <= 20) {
      _ecoTimer -= realDt;
      if (_ecoTimer <= 0) {
        _ecoTimer = 2.2 + Math.random() * 3.6;
        const cx = camera.x || 0, cy = camera.y || 0;
        if (world.rain) {
          droplet({ freq: 540 + Math.random() * 280, vol: 0.055 });
        } else if (!isNight) {
          // 白昼：仙鹤/海鸥或林鸟婉转鸣唱
          const flier = (typeof creatures !== "undefined") && creatures.find(c =>
            !c.dead && (c.type === "crane" || c.type === "bird") && Math.hypot(c.x - cx, c.y - cy) < 18);
          if (flier && Math.random() < 0.45) {
            _playSeagullOrCrane(flier, flier.type === "crane");
          } else if (world.propHash && world.propHash.queryRadius(cx, cy, 14, p => !p.depleted && p.kind === "tree").length > 0) {
            const jx = cx + (Math.random() - 0.5) * 12, jy = cy + (Math.random() - 0.5) * 10;
            _playBirdTweet({ x: jx, y: jy });
          }
        } else if (sn !== "winter") {
          // 星夜：夏秋草甸虫鸣与荷塘清滴
          const nearPond = world.ponds && world.ponds.find(p => Math.hypot(p.x - cx, p.y - cy) < 15);
          if (nearPond && Math.random() < 0.38) {
            droplet({ freq: 390 + Math.random() * 140, vol: 0.06, pos: nearPond });
          } else {
            _playNightCricket({ x: cx + (Math.random() - 0.5) * 12, y: cy });
          }
        }
      }
    }

    // 近景劳作与地标微拟音
    if (simSpeed <= 10 && (camera.zoom || 1) >= 1.18) {
      _foleyTimer -= realDt;
      if (_foleyTimer <= 0) {
        _foleyTimer = 1.25 + Math.random() * 1.85;
        _sampleCloseUpFoley(camera.x || 0, camera.y || 0, isNight);
      }
    }

    // 留白五声雅韵乐句
    if (simSpeed <= 20) {
      _motifTimer -= realDt;
      if (_motifTimer <= 0) {
        _motifTimer = 24 + Math.random() * 15;
        _playAmbientPentatonicMotif(isNight, sn);
      }
    }
  }

  function setMuted(m) {
    muted = !!m;
    if (ctx && master) {
      master.gain.setTargetAtTime(muted ? 0.0001 : 0.42, ctx.currentTime, 0.06);
    }
    return muted;
  }

  return {
    init,
    resume() { if (ctx && ctx.state === "suspended") ctx.resume(); },
    play,
    tick,
    setSimSpeed(spd) { simSpeed = Number(spd) || 0; },
    toggle() { return setMuted(!muted); },
    setMuted,
    isMuted: () => muted,
  };
})();

// 统一订阅逻辑层全部世界事件（含空间坐标透传）
onEvent("build", m => sfx.play("build-done", m));
onEvent("build-done", m => sfx.play("build-done", m));
onEvent("bridge-done", m => sfx.play("bridge-done", m));
onEvent("farm", m => sfx.play("farm-done", m));
onEvent("farm-done", m => sfx.play("farm-done", m));
onEvent("pond-done", m => sfx.play("pond-done", m));
onEvent("birth", m => sfx.play("birth", m));
onEvent("tame", m => sfx.play("tame", m));
onEvent("ship-launch", m => sfx.play("ship-launch", m));
onEvent("expand", m => sfx.play("expand", m));
onEvent("feast", m => sfx.play("feast", m));
onEvent("festival", m => sfx.play("festival", m));
onEvent("famine", m => sfx.play("famine", m));
onEvent("settlement-up", m => sfx.play("settlement-up", m));
onEvent("discover", m => sfx.play("discovery", m));
onEvent("discovery", m => sfx.play("discovery", m));
onEvent("era-up", m => sfx.play("era-up", m));
onEvent("trade-arrive", m => sfx.play("trade-arrive", m));
onEvent("relic", m => sfx.play("relic", m));
onEvent("mythic", m => sfx.play("mythic", m));
onEvent("dawn", () => sfx.play("dawn"));
onEvent("dusk", () => sfx.play("dusk"));
onEvent("season-change", () => sfx.play("season-change"));
onEvent("rain-start", () => sfx.play("rain-start"));
onEvent("sky-wonder", m => sfx.play("sky-wonder", m));
