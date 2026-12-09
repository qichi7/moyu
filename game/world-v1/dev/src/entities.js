"use strict";
// ============ 连续空间居民（Agent）与全生态/山海神兽（Creature）状态机（v1.2.0 方案 C） ============

const agents = [];
const creatures = [];

function faceTurn(ent, dx, dy, dt) {
  ent.faceHoldT = Math.max(0, (ent.faceHoldT || 0) - (dt || 0.05));
  const want = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? "right" : "left") : (dy >= 0 ? "down" : "up");
  if (!ent.face || want === ent.face) return;
  const opp = (ent.face === "left" && want === "right") || (ent.face === "right" && want === "left") ||
              (ent.face === "up" && want === "down") || (ent.face === "down" && want === "up");
  if (opp || ent.faceHoldT <= 0) {
    ent.face = want;
    ent.faceHoldT = 0.55;
  }
}

class Creature {
  constructor(x, y, type) {
    this.id = world.nextId++;
    this.type = type;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.face = "right";
    this.faceHoldT = 0;
    this.phase = hash2(this.id * 37, 901) * 10;
    this.age = 1 + hash2(this.id * 19, 902) * 5;
    this.tamed = false;
    this.tameness = 0;
    this.ownerId = null;
    this.riddenBy = null;
    this.pastureId = null;
    this.target = null;
    this.moveCd = 1 + rand() * 3;
    this.dead = false;
    this.deathReason = "";
  }

  habitatValid(px, py) {
    const meta = CREATURE_META[this.type] || CREATURE_META.deer;
    if (meta.flier || meta.habitat === "air") return true;
    const tk = terrainKindAt(px, py);
    if (meta.habitat === "deep") return tk === "deep" || tk === "water";
    if (meta.habitat === "water") return tk === "water" || tk === "deep" || tk === "pond" || tk === "river";
    if (meta.habitat === "shore") return tk === "sand" || tk === "water" || tk === "meadow" || tk === "river";
    return tk === "meadow" || tk === "sand";
  }

  update(dt) {
    if (this.dead) return;
    const meta = CREATURE_META[this.type] || CREATURE_META.deer;
    this.phase += dt * (this.moving || meta.flier ? 4.4 : 2.1);
    this.age += dt / (SIM.DAY_LEN * SIM.YEAR_DAYS);

    if (this.riddenBy) {
      if (this.riddenBy.dead || this.riddenBy.mount !== this) {
        this.riddenBy = null;
      } else {
        this.x = this.riddenBy.x;
        this.y = this.riddenBy.y;
        this.face = this.riddenBy.face;
        this.moving = this.riddenBy.state === "walk";
        return;
      }
    }

    // 已认主灵宠（柴犬/麒麟/九尾狐/独角兽/食铁兽）柔和伴随主人游走
    if (this.tamed && this.ownerId && !meta.mount) {
      const ow = agents.find(a => a.id === this.ownerId && !a.dead);
      if (ow && ow.state !== "voyage") {
        const d = Math.hypot(ow.x - this.x, ow.y - this.y);
        if (d > 2.6) {
          this.target = { x: ow.x + (hash2(this.id, (world.time | 0)) - 0.5) * 1.6, y: ow.y + 0.8 };
          this.grazeT = 0;
        }
      }
    }

    // 跃波海豚伴航：主动追随 18 米内航行中的船只破浪嬉游（并为船只带来顺流灵韵微加成）
    if (this.type === "dolphin" && world.ships.length > 0) {
      this._escortCd = (this._escortCd || 0) - dt;
      if (this._escortCd <= 0) {
        this._escortCd = 1.1;
        let nearSh = null, bd = 18;
        for (let i = 0; i < world.ships.length; i++) {
          const sh = world.ships[i];
          if (sh.dead || sh.state === "stranded") continue;
          const d = Math.hypot(sh.x - this.x, sh.y - this.y);
          if (d < bd) { bd = d; nearSh = sh; }
        }
        if (nearSh) {
          const side = (this.id & 1) ? 0.72 : -0.72;
          const ex = nearSh.x + Math.cos((nearSh.ang || 0) + side) * 2.1;
          const ey = nearSh.y + Math.sin((nearSh.ang || 0) + side) * 2.1;
          if (this.habitatValid(ex, ey)) {
            this.target = { x: ex, y: ey };
            this.grazeT = 0;
          }
        }
      }
    }

    // 银胸苍狼山野巡猎：远离聚落处偶发追逐野生雪兔/野鹿（绝不伤害灵宠与围栏畜群，维持荒野生态平衡）
    if (this.type === "wolf") {
      this._huntCd = (this._huntCd === undefined ? 22 : this._huntCd) - dt;
      if (this._huntCd <= 0) {
        this._huntCd = 28 + rand() * 18;
        const nearTown = world.settlements.some(s => Math.hypot(s.x - this.x, s.y - this.y) < 13);
        if (!nearTown) {
          let preyCnt = 0, bestPrey = null, pd = 9.5;
          for (let i = 0; i < creatures.length; i++) {
            const c = creatures[i];
            if (c.dead || c.tamed || c.pastureId) continue;
            if (c.type === "rabbit" || c.type === "deer") {
              preyCnt++;
              const d = Math.hypot(c.x - this.x, c.y - this.y);
              if (d < pd) { pd = d; bestPrey = c; }
            }
          }
          if (bestPrey && preyCnt > 10) {
            this.target = { x: bestPrey.x, y: bestPrey.y };
            this.grazeT = 0;
            if (pd < 1.35) {
              bestPrey.dead = true;
              bestPrey.deathReason = "自然捕食";
              logThrottled("苍翠山林间传来银胸苍狼的低沉长嚎，荒野食物链自然流转。", 75, "eco");
            }
          }
        }
      }
    }

    // 北海玄武镇海丰渔：周期性滋养周边 18 米浅海鱼群生态
    if (this.type === "xuanwu") {
      this._nourishCd = (this._nourishCd === undefined ? 10 : this._nourishCd) - dt;
      if (this._nourishCd <= 0) {
        this._nourishCd = 18;
        const spots = world.propHash.queryRadius(this.x, this.y, 18, p => !p.depleted && p.kind === "fish_spot");
        for (let i = 0; i < spots.length; i++) spots[i].stock = spots[i].maxStock || 5;
      }
    }

    // 陆生/岸栖生灵抵达后自然驻足低头啮草、嚼竹、摇尾或理羽，而非永不停歇机械折返
    if (this.grazeT > 0 && !meta.flier && meta.habitat !== "deep") {
      this.grazeT -= dt;
      this.moving = false;
      return;
    }

    this.moveCd -= dt;
    if (this.moveCd <= 0 || !this.target) {
      this.moveCd = 2.4 + rand() * 4.2;
      if (this.pastureId) {
        const ps = world.pastures.find(p => p.id === this.pastureId);
        if (ps) {
          const distCenter = Math.hypot(this.x - ps.cx, this.y - ps.cy);
          if (distCenter > ps.maxR + 4.5) {
            this.target = { x: ps.gatePos.x, y: ps.gatePos.y };
          } else if (rand() < 0.25) {
            const ang = rand() * Math.PI * 2;
            this.target = { x: ps.gatePos.x + Math.cos(ang) * 3.0, y: ps.gatePos.y + Math.sin(ang) * 3.0 };
          } else {
            const ang = rand() * Math.PI * 2;
            const rr = rand() * ps.minR * 0.82;
            this.target = { x: ps.cx + Math.cos(ang) * rr, y: ps.cy + Math.sin(ang) * rr };
          }
        }
      } else {
        // 蓝鲸与丹顶仙鹤顺应四时季风柔和迁徙巡游
        const isMigrator = this.type === "whale" || this.type === "crane";
        const sn = seasonOf(world.time);
        const migAng = sn === "spring" ? -0.65 : sn === "summer" ? 0.35 : sn === "autumn" ? 2.35 : -2.25;
        for (let tr = 0; tr < 8; tr++) {
          const ang = (isMigrator && tr < 4)
            ? (migAng + (rand() - 0.5) * 1.15)
            : (rand() * Math.PI * 2);
          const dist = 2.5 + rand() * (meta.flier ? 12 : 6.5);
          const nx = this.x + Math.cos(ang) * dist;
          const ny = this.y + Math.sin(ang) * dist;
          if (isRevealed(nx, ny) && this.habitatValid(nx, ny)) {
            this.target = { x: nx, y: ny };
            break;
          }
        }
      }
    }

    if (this.target) {
      const dx = this.target.x - this.x, dy = this.target.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.35) {
        this.target = null;
        this.moving = false;
        if (!meta.flier && meta.habitat !== "deep") this.grazeT = 1.5 + rand() * 2.1;
      } else {
        const spd = (meta.speed || 0.9) * dt;
        const nx = this.x + (dx / dist) * Math.min(dist, spd);
        const ny = this.y + (dy / dist) * Math.min(dist, spd);
        const checkHab = meta.flier || (((this.id + ((world.time * 4) | 0)) & 3) !== 0) || this.habitatValid(nx, ny);
        if (checkHab) {
          this.x = nx;
          this.y = ny;
          this.moving = true;
          faceTurn(this, dx, dy, dt);
        } else {
          this.target = null;
          this.moving = false;
        }
      }
    } else {
      this.moving = false;
    }
  }
}

function spawnCreature(x, y, type) {
  const c = new Creature(x, y, type);
  creatures.push(c);
  return c;
}

function spawnIslandWildlife(isl) {
  const landTypes = ["deer", "rabbit", "fox", "boar", "cow", "goat", "horse"];
  if (isl.r >= 11) landTypes.push("panda", "alpaca", "bear");
  const count = Math.max(4, Math.round(isl.r * 0.7));
  for (let i = 0; i < count; i++) {
    const a = hash2(isl.id * 43 + i, 911) * Math.PI * 2;
    const d = isl.r * (0.18 + 0.55 * hash2(isl.id * 43 + i, 912));
    const px = isl.x + Math.cos(a) * d, py = isl.y + Math.sin(a) * d;
    const tk = terrainKindAt(px, py);
    if (tk === "meadow") {
      const tp = landTypes[(i + isl.id) % landTypes.length];
      spawnCreature(px, py, tp);
    } else if (tk === "sand") {
      spawnCreature(px, py, (i & 1) ? "crab" : (i % 4 === 0 ? "otter" : "penguin"));
    }
  }
  // 广袤外岛深林伴生银胸苍狼与河口水獭
  if (isl.id > 1 && isl.r >= 11.2) {
    const wx = isl.x + isl.rxOff * 0.6, wy = isl.y + isl.ryOff * 0.6;
    if (terrainKindAt(wx, wy) === "meadow") spawnCreature(wx, wy, "wolf");
  }
  // 岸畔海龟、海豚、飞鸟与远洋鲸
  spawnCreature(isl.x + isl.r + 3.2, isl.y, "turtle");
  spawnCreature(isl.x - isl.r - 3.6, isl.y + 1.5, "dolphin");
  spawnCreature(isl.x + 1.5, isl.y - 1.5, isl.id % 3 === 0 ? "crane" : "bird");
  if (isl.id <= 2) {
    for (let k = 0; k < 8; k++) {
      const wa = k * (Math.PI / 4);
      const wx = isl.x + Math.cos(wa) * (isl.r + 8.5), wy = isl.y + Math.sin(wa) * (isl.r + 8.5);
      if (terrainKindAt(wx, wy) === "deep") { spawnCreature(wx, wy, "whale"); break; }
    }
  }
}

class Agent {
  constructor(x, y, opts) {
    const o = opts || {};
    this.id = world.nextId++;
    this.sex = o.sex || ((hash2(this.id, 17) < 0.5) ? "f" : "m");
    const nm = uniquePersonName(o.surname, this.sex);
    this.surname = nm.surname;
    this.name = o.name || nm.name;
    this.x = x;
    this.y = y;
    this.face = "down";
    this.faceHoldT = 0;
    this.phase = hash2(this.id, 31) * 6;
    this.age = o.age !== undefined ? o.age : (20 + Math.floor(rand() * 20));
    this.gen = o.gen || 1;
    this.fatherId = o.fatherId || null;
    this.motherId = o.motherId || null;
    this.partnerId = o.partnerId || null;
    this.mentor = null;
    this.friendId = null;
    this.native = !!o.native;

    this.adventure = 0.2 + hash2(this.id, 53) * 0.8;
    this.diligence = 0.55 + hash2(this.id, 71) * 0.45;
    this.skill = o.skill || (0.06 + hash2(this.id, 89) * 0.14);
    const jobs = ["farmer", "woodcutter", "builder", "miner", "fisher", "hunter", "explorer"];
    this.job = o.job || (this.adventure > 0.82 ? "explorer" : jobs[this.id % jobs.length]);
    const hobbies = ["explore", "flower", "drink", "climb", "fish", "animal", "homebody"];
    this.hobby = hobbies[(this.id * 3) % hobbies.length];

    this.hunger = 86 + rand() * 14;
    this.thirst = 86 + rand() * 14;
    this.energy = 84 + rand() * 16;
    this.mood = 82 + hash2(this.id, 107) * 16;
    this.speed = SIM.AGENT_SPEED * (0.9 + hash2(this.id, 113) * 0.22);

    this.state = "idle";
    this.waypoints = null;
    this.wpIdx = 0;
    this.onArrive = null;
    this.actionT = 0;
    this.thinkCd = rand() * 1.2;
    this.homeId = null;
    this.settlementId = o.settlementId || (world.settlements[0] && world.settlements[0].id) || 1;
    this.task = null;
    this.carry = null; // { item, count }
    this.pack = [];
    this.tools = Array.isArray(o.tools) ? o.tools.slice() : [];
    this.mount = null;
    this.drunkT = 0;
    this.coffeeT = 0;
    this.cheerT = 0;
    this.loveVfxT = 0;
    this.depressed = false;
    this.sick = false;
    this.dead = false;
    this.deathReason = "";
    this.friendNear = false;
    this.partnerNear = false;
    this.bonfireNear = false;
    this.academyNear = false;
    this.hotspringNear = false;
    this.marketNear = false;
    this._revealCd = 0;
  }

  mySettlement() {
    return world.settlements.find(s => s.id === this.settlementId) || nearestSettlement(this.x, this.y) || world.settlements[0];
  }

  myHome() {
    return this.homeId ? world.buildings.find(b => b.id === this.homeId) : null;
  }

  hasJobTool() {
    const want = typeof JOB_TOOL_MAP !== "undefined" ? JOB_TOOL_MAP[this.job] : null;
    return !!(want && this.tools && this.tools.includes(want));
  }

  equipJobToolIfPossible(st) {
    if (this.age < 15) return false;
    const want = typeof JOB_TOOL_MAP !== "undefined" ? JOB_TOOL_MAP[this.job] : null;
    if (!want) return false;
    if (!this.tools) this.tools = [];
    if (this.tools.includes(want)) return true;
    const sk = st ? ensureStock(st) : null;
    if (sk && (sk.wood >= 5 || sk.stone >= 3)) {
      if (sk.wood > 12) sk.wood -= 1;
      this.tools = [want];
      return true;
    }
    return false;
  }

  _packFieldSupplies(st) {
    if (this.age < 15 || !st) return;
    const sk = ensureStock(st);
    if (!this.pack) this.pack = [];
    const hasFood = this.pack.some(p => !p.haul && p.item === "food" && p.n > 0);
    if (!hasFood && sk.food > 16) {
      sk.food -= 1;
      this.pack.push({ item: "food", n: 1 });
    }
    const hasDrink = this.pack.some(p => !p.haul && (p.item === "coffee" || p.item === "juice" || p.item === "water") && p.n > 0);
    if (!hasDrink) {
      if ((sk.coffee || 0) > 2) { sk.coffee -= 1; this.pack.push({ item: "coffee", n: 1 }); }
      else if ((sk.juice || 0) > 2) { sk.juice -= 1; this.pack.push({ item: "juice", n: 1 }); }
      else if ((sk.water || 0) > 4) { sk.water -= 1; this.pack.push({ item: "water", n: 1 }); }
    }
  }

  _consumeFieldPackIfNeeded() {
    if (!this.pack || !this.pack.length) return;
    if (this.hunger < 38) {
      for (let i = 0; i < this.pack.length; i++) {
        const p = this.pack[i];
        if (!p.haul && p.item === "food" && p.n > 0) {
          p.n--;
          if (p.n <= 0) this.pack.splice(i, 1);
          this.hunger = Math.min(100, this.hunger + 58);
          break;
        }
      }
    }
    if (this.thirst < 38) {
      for (let i = 0; i < this.pack.length; i++) {
        const p = this.pack[i];
        if (!p.haul && (p.item === "coffee" || p.item === "juice" || p.item === "water") && p.n > 0) {
          const item = p.item;
          p.n--;
          if (p.n <= 0) this.pack.splice(i, 1);
          this.thirst = Math.min(100, this.thirst + 64);
          if (item === "coffee") { this.coffeeT = 95; this.mood = Math.min(100, this.mood + 8); }
          else if (item === "juice") { this.energy = Math.min(100, this.energy + 10); this.mood = Math.min(100, this.mood + 10); }
          break;
        }
      }
    }
  }

  goTo(tx, ty, onArriveFn) {
    const route = planContinuousRoute(this.x, this.y, tx, ty);
    if (!route) return false;
    const totalDist = Math.hypot(tx - this.x, ty - this.y);
    const st = this.mySettlement();
    if (st && Math.hypot(st.x - this.x, st.y - this.y) <= 5.5) {
      this.equipJobToolIfPossible(st);
      if (totalDist >= 10) this._packFieldSupplies(st);
    }
    this.waypoints = route;
    this.wpIdx = 0;
    this.state = "walk";
    this.onArrive = onArriveFn || null;
    // 远途自动唤马骑乘
    if (!this.mount && totalDist >= SIM.RIDE_MOUNT_DIST) {
      for (let i = 0; i < creatures.length; i++) {
        const c = creatures[i];
        if (!c.dead && c.type === "horse" && c.tamed && (!c.ownerId || c.ownerId === this.id) &&
            !c.riddenBy && Math.hypot(c.x - this.x, c.y - this.y) <= 3.5) {
          this.mount = c;
          c.riddenBy = this;
          break;
        }
      }
    }
    return true;
  }

  dismount() {
    if (this.mount) {
      this.mount.riddenBy = null;
      this.mount = null;
    }
  }

  update(dt) {
    if (this.dead) return;
    if (this.state === "voyage") return;

    this.phase += dt * (this.state === "walk" ? (this.coffeeT > 0 ? 5.6 : 4.2) : 2.5);
    this.age += dt / (SIM.DAY_LEN * SIM.YEAR_DAYS);
    if (this.age > 82 && rand() < dt * 0.004) {
      this.die("寿终正寝");
      return;
    }

    if (this.drunkT > 0) this.drunkT = Math.max(0, this.drunkT - dt);
    if (this.coffeeT > 0) this.coffeeT = Math.max(0, this.coffeeT - dt);
    if (this.cheerT > 0) this.cheerT = Math.max(0, this.cheerT - dt);
    if (this.loveVfxT > 0) this.loveVfxT = Math.max(0, this.loveVfxT - dt);

    // 贴近未知星渊边缘时主动揭示有机透镜视野（佩带远航星罗盘工具时视野额外 +2.5m）
    this._revealCd -= dt;
    if (this._revealCd <= 0 && (this._revX === undefined || Math.hypot(this.x - this._revX, this.y - this._revY) > 2.8)) {
      this._revealCd = 1.8; this._revX = this.x; this._revY = this.y;
      for (let a = 0; a < 6; a++) {
        const ang = a * (Math.PI / 3);
        const px = this.x + Math.cos(ang) * 4.5, py = this.y + Math.sin(ang) * 4.5;
        if (!isRevealed(px, py)) {
          const bonus = (hasHousedRelic("reveal") ? 3 : 0) + ((this.tools && this.tools.includes("compass")) ? 2.5 : 0);
          revealLens(this.x, this.y, 13 + this.adventure * 5 + bonus);
          break;
        }
      }
    }

    // 需求代谢与行囊干粮饮水即时自给（远途跋涉/跨海建桥无需折返挨饿）
    const isSleep = this.state === "sleep";
    const isNight = world.timeOfDay > SIM.NIGHT_START || world.timeOfDay < SIM.NIGHT_END;
    this.hunger = Math.max(0, this.hunger - SIM.HUNGER_DECAY * (isSleep ? 0.45 : 1.0) * dt);
    this.thirst = Math.max(0, this.thirst - SIM.THIRST_DECAY * (isSleep ? 0.5 : 1.0) * dt);
    if (!isSleep && (this.hunger < 38 || this.thirst < 38)) {
      this._consumeFieldPackIfNeeded();
    }
    if (isSleep) {
      this.energy = Math.min(100, this.energy + SIM.ENERGY_REGEN * dt);
      this.mood = Math.min(100, this.mood + 1.1 * dt);
    } else {
      const cfMul = this.coffeeT > 0 ? 0.58 : 1.0;
      const winMul = (world.festival && world.festival.kind === "winter") ? 0.82 : 1.0;
      this.energy = Math.max(0, this.energy - SIM.ENERGY_DECAY * cfMul * winMul * dt);
      const cheerMul = this.cheerT > 0 ? 0.4 : 1.0;
      this.mood = Math.max(5, this.mood - SIM.MOOD_DECAY * cheerMul * dt);
    }

    // 周期性环境邻近感知（篝火/学堂/温泉/市集/斗兽场/神兽/驯兽/挚友/终身伴侣与师徒传艺）
    if (((this.id + (world.time * 2 | 0)) & 7) === 0) {
      this._senseSurroundings(dt * 4, isNight);
    }

    if (this.actionT > 0) {
      this.actionT -= dt;
      if (this.actionT <= 0) {
        this.state = "idle";
        this.actKind = "";
        if (this.onArrive) { const fn = this.onArrive; this.onArrive = null; fn(); }
      }
      return;
    }

    if (this.state === "sleep") {
      if ((!isNight && this.energy >= 94) || this.energy >= 99.5) {
        this.state = "idle";
      }
      return;
    }

    if (this.state === "walk") {
      this._stepContinuous(dt);
      return;
    }

    if (this.state === "work") {
      this._doContinuousWork(dt);
      return;
    }

    this.thinkCd -= dt;
    if (this.thinkCd <= 0) {
      this.thinkCd = 0.65 + rand() * 0.7;
      this.decide(isNight);
    }
  }

  _senseSurroundings(dtSpan, isNight) {
    this.bonfireNear = false; this.academyNear = false; this.hotspringNear = false; this.marketNear = false;
    const nearB = world.bldgHash.queryRadius(this.x, this.y, 8.5);
    for (let i = 0; i < nearB.length; i++) {
      const b = nearB[i];
      if (b.type === "bonfire") { this.bonfireNear = true; if (isNight) this.mood = Math.min(100, this.mood + 0.45 * dtSpan); }
      else if (b.type === "academy") { this.academyNear = true; if (this.age < 20) this.skill = Math.min(1, this.skill + 0.003 * dtSpan); }
      else if (b.type === "hotspring") { this.hotspringNear = true; this.mood = Math.min(100, this.mood + 0.5 * dtSpan); this.energy = Math.min(100, this.energy + 1.1 * dtSpan); this.depressed = false; }
      else if (b.type === "market") { this.marketNear = true; this.mood = Math.min(100, this.mood + 0.25 * dtSpan); }
      else if (b.type === "museum" || b.type === "arena") { this.mood = Math.min(100, this.mood + 0.35 * dtSpan); }
    }
    if (world.rainbow || world.aurora || world.mirage || world.festival) {
      const festBoost = (world.festival && hasHousedRelic("festival")) ? 1.25 : 1.0;
      this.mood = Math.min(100, this.mood + 0.32 * festBoost * dtSpan);
    }
    if (hasHousedRelic("mood")) {
      this.mood = Math.min(100, this.mood + 0.22 * dtSpan);
      this.depressed = false;
    }
    // 亲近驯化野马、柴犬、食铁兽或山海瑞兽
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i];
      if (c.dead) continue;
      const d = Math.hypot(c.x - this.x, c.y - this.y);
      const cm = CREATURE_META[c.type];
      if (cm && cm.mythic && d <= 10) {
        this.mood = Math.min(100, this.mood + 0.55 * dtSpan);
        if (c.type === "nine_tailed_fox") this.skill = Math.min(1, this.skill + 0.004 * dtSpan);
        else if (c.type === "qilin") { this.energy = Math.min(100, this.energy + 1.25 * dtSpan); this.depressed = false; }
      }
      if (cm && cm.tamable && !c.tamed && d <= 2.4) {
        c.tameness = (c.tameness || 0) + dtSpan * (this.hobby === "animal" ? 0.9 : 0.45);
        if (c.tameness >= 3.0) {
          c.tamed = true;
          c.ownerId = this.id;
          this.mood = Math.min(100, this.mood + (cm.tameJoy || 18));
          logMsg(`${this.name} 温言抚慰，与一只${cm.name}结下灵犀羁绊！`, "eco");
          emit("tame", { x: this.x, y: this.y, type: c.type });
        }
      }
    }
    // 挚友同行、终身伴侣相伴与宗师传艺
    this.friendNear = false;
    this.partnerNear = false;
    for (let i = 0; i < agents.length; i++) {
      const o = agents[i];
      if (o === this || o.dead || o.state === "voyage") continue;
      const d = Math.hypot(o.x - this.x, o.y - this.y);
      if (d <= 3.6) {
        if (this.partnerId === o.id) {
          this.partnerNear = true;
          this.mood = Math.min(100, this.mood + 0.45 * dtSpan);
          this.depressed = false;
        } else if (!this.partnerId && !o.partnerId &&
                   this.age >= 20 && this.age <= 58 && o.age >= 20 && o.age <= 58 &&
                   this.sex !== o.sex && this.mood >= 62 && o.mood >= 62 &&
                   o.id !== this.fatherId && o.id !== this.motherId &&
                   this.id !== o.fatherId && this.id !== o.motherId &&
                   !(this.fatherId && this.fatherId === o.fatherId) &&
                   !(this.motherId && this.motherId === o.motherId) &&
                   rand() < 0.042) {
          this.partnerId = o.id;
          o.partnerId = this.id;
          this.loveVfxT = 5.2;
          o.loveVfxT = 5.2;
          this.mood = Math.min(100, this.mood + 20);
          o.mood = Math.min(100, o.mood + 20);
          if (this.homeId) { o.homeId = this.homeId; o.settlementId = this.settlementId; }
          else if (o.homeId) { this.homeId = o.homeId; this.settlementId = o.settlementId; }
          world.marriageCount = (world.marriageCount || 0) + 1;
          logMsg(`良缘天成！${this.name} 与 ${o.name} 朝夕相伴心意相通，喜结连理共筑爱巢！`, "life");
          if (world.marriageCount === 1) {
            recordEpic("first_marriage", "💞", "首结秦晋良缘", `${this.name} 与 ${o.name} 结为群岛首对神仙眷侣`, this.x, this.y);
          }
          emit("birth", { x: this.x, y: this.y });
        }
        if (!this.friendId && this.partnerId !== o.id && rand() < 0.04) { this.friendId = o.id; o.friendId = this.id; }
        if (this.friendId === o.id) { this.friendNear = true; this.mood = Math.min(100, this.mood + 0.25 * dtSpan); }
        if (this.skill >= 0.72 && o.skill < this.skill - 0.15 && o.age < 40) {
          o.skill = Math.min(1, o.skill + 0.005 * dtSpan);
          if (!o.mentor) o.mentor = this.name;
        }
      }
    }
  }

  _leaveTask() {
    if (!this.task) return;
    const ws = this.task.workers;
    if (ws) {
      const idx = ws.indexOf(this);
      if (idx >= 0) ws.splice(idx, 1);
    }
    this.task = null;
  }

  _stepContinuous(dt) {
    if (!this.waypoints || this.wpIdx >= this.waypoints.length) {
      this.waypoints = null;
      this.dismount();
      this.state = "idle";
      if (this.onArrive) { const fn = this.onArrive; this.onArrive = null; fn(); }
      return;
    }
    const wp = this.waypoints[this.wpIdx];
    let dx = wp.x - this.x, dy = wp.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (this._rdMul === undefined || (((this.id + ((world.time * 4) | 0)) & 3) === 0)) this._rdMul = roadSpeedMulAt(this.x, this.y);
    const roadMul = this._rdMul;
    const mountMul = this.mount ? SIM.RIDE_SPEED_FACTOR : 1.0;
    const drunkMul = this.drunkT > 0 ? 0.68 : 1.0;
    const stormMul = (world.storm && Math.hypot(this.x - world.storm.x, this.y - world.storm.y) <= world.storm.r) ? 0.84 : 1.0;
    const step = this.speed * roadMul * mountMul * drunkMul * stormMul * dt;

    if (dist <= step + 0.08) {
      if (isWalkablePoint(wp.x, wp.y)) {
        this.x = wp.x;
        this.y = wp.y;
      }
      this.wpIdx++;
      recordAgentFootstep(this);
      if (this.wpIdx >= this.waypoints.length) {
        this.waypoints = null;
        this.dismount();
        this.state = "idle";
        if (this.onArrive) { const fn = this.onArrive; this.onArrive = null; fn(); }
      }
      return;
    }

    // 柔和同伴避让分离力（Soft Crowd Separation：多人在曲街相遇自然微弧错身，绝不死板重叠）
    let sepX = 0, sepY = 0;
    for (let i = 0; i < agents.length; i++) {
      const o = agents[i];
      if (o === this || o.dead || o.state === "voyage") continue;
      const ox = this.x - o.x, oy = this.y - o.y;
      const od2 = ox * ox + oy * oy;
      if (od2 > 1e-4 && od2 < 0.42) {
        const inv = 0.18 / Math.sqrt(od2);
        sepX += ox * inv; sepY += oy * inv;
      }
    }

    let vx = dx / dist + sepX, vy = dy / dist + sepY;
    const vn = Math.hypot(vx, vy) || 1;
    vx /= vn; vy /= vn;
    const nx = this.x + vx * step, ny = this.y + vy * step;
    if (isWalkablePoint(nx, ny)) {
      this.x = nx;
      this.y = ny;
    } else {
      const gx = this.x + (dx / dist) * step, gy = this.y + (dy / dist) * step;
      if (isWalkablePoint(gx, gy)) {
        this.x = gx;
        this.y = gy;
      } else {
        const baseA = Math.atan2(dy, dx);
        let moved = false;
        for (const off of [0.72, -0.72, 1.32, -1.32]) {
          const tx = this.x + Math.cos(baseA + off) * step;
          const ty = this.y + Math.sin(baseA + off) * step;
          if (isWalkablePoint(tx, ty)) { this.x = tx; this.y = ty; moved = true; break; }
        }
        if (!moved) {
          this.waypoints = null;
          this.onArrive = null;
          this.dismount();
          this.state = "idle";
          return;
        }
      }
    }
    faceTurn(this, dx, dy, dt);
    recordAgentFootstep(this);
  }

  _depositCarry() {
    if (!this.carry) return;
    const st = this.mySettlement();
    if (st) {
      const sk = ensureStock(st);
      sk[this.carry.item] = (sk[this.carry.item] || 0) + this.carry.count;
      this.equipJobToolIfPossible(st);
    }
    this.carry = null;
    if (this.pack && this.pack.length) {
      this.pack = this.pack.filter(p => !p.haul);
    }
  }

  _setCarry(item, count) {
    this.carry = { item, count };
    const kept = this.pack ? this.pack.filter(p => !p.haul) : [];
    kept.unshift({ item, n: count, haul: true });
    this.pack = kept;
  }

  _doContinuousWork(dt) {
    const tk = this.task;
    if (!tk || tk.done) {
      this._leaveTask();
      this.state = "idle";
      return;
    }
    const toolBonus = this.hasJobTool() ? (SIM.TOOL_WORK_BONUS || 0.22) : 0;
    const skillBonus = 1 + this.skill * 0.35 + toolBonus + (hasHousedRelic("build") ? 0.14 : 0);
    const effort = SIM.WORK_EFFORT * this.diligence * skillBonus * dt;
    tk.progress += effort;
    if (tk.type === "BRIDGE" && tk.meta && tk.meta.bridge) {
      tk.meta.bridge.progress = Math.min(tk.need, tk.progress);
    }
    this.skill = Math.min(1, this.skill + (this.academyNear ? 0.004 : 0.002) * (hasHousedRelic("skill") ? 1.22 : 1) * dt);

    if (tk.progress >= tk.need) {
      completeWorldTask(tk, this);
      this._leaveTask();
      if (this.carry) {
        const st = this.mySettlement();
        if (st && this.goTo(st.x, st.y, () => { this._depositCarry(); this.state = "idle"; })) return;
        this._depositCarry();
      }
      this.state = "idle";
    }
  }

  decide(isNight) {
    const st = this.mySettlement();
    const sk = st ? ensureStock(st) : null;
    if (st && Math.hypot(st.x - this.x, st.y - this.y) <= 4.5) {
      this.equipJobToolIfPossible(st);
    }

    // 1. 夜间或疲惫归家安眠
    if (this.energy < 20 || (isNight && this.energy < 84)) {
      const hm = this.myHome() || st;
      if (hm && Math.hypot(hm.x - this.x, hm.y - this.y) > 1.5) {
        if (this.goTo(hm.x, hm.y, () => { this.state = "sleep"; })) return;
      }
      this.state = "sleep";
      return;
    }

    // 2. 饥饿觅食
    if (this.hunger < 34) {
      if (sk && sk.food >= 1) {
        if (Math.hypot(st.x - this.x, st.y - this.y) > 1.8) {
          if (this.goTo(st.x, st.y, () => {
            if (sk.food >= 1) sk.food -= 1;
            this.hunger = 100;
            this.state = "eat";
            this.actionT = 1.2;
          })) return;
        }
        sk.food = Math.max(0, sk.food - 1);
        this.hunger = 100;
        this.state = "eat";
        this.actionT = 1.2;
        return;
      }
      const berry = world.propHash.nearest(this.x, this.y, 26, p => !p.depleted && (p.kind === "berry" || p.kind === "fruit" || p.kind === "mushroom") && p.stock > 0);
      if (berry && this.goTo(berry.x, berry.y, () => {
        berry.stock = Math.max(0, berry.stock - 1);
        this.hunger = Math.min(100, this.hunger + 68);
        this.state = "eat";
        this.actionT = 1.2;
      })) return;
    }

    // 3. 口渴畅饮（优先享用咖啡/果汁/麦酒，次选井水与曲流清泉）
    if (this.thirst < 34) {
      if (sk && (sk.coffee > 0 || sk.juice > 0 || sk.beer > 0 || sk.water > 0)) {
        const goDrink = () => {
          if (sk.coffee > 0) { sk.coffee--; this.coffeeT = 110; this.mood = Math.min(100, this.mood + 10); }
          else if (sk.beer > 0) { sk.beer--; this.drunkT = 32; this.mood = Math.min(100, this.mood + 26); }
          else if (sk.juice > 0) { sk.juice--; this.energy = Math.min(100, this.energy + 12); this.mood = Math.min(100, this.mood + 14); }
          else if (sk.water > 0) { sk.water--; this.mood = Math.min(100, this.mood + 4); }
          this.thirst = 100;
          this.state = "drink";
          this.actionT = 1.1;
        };
        if (Math.hypot(st.x - this.x, st.y - this.y) > 1.8) {
          if (this.goTo(st.x, st.y, goDrink)) return;
        }
        goDrink();
        return;
      }
      const well = world.buildings.find(b => b.type === "well" && Math.hypot(b.x - this.x, b.y - this.y) < 28 && arePointsLandConnected(this.x, this.y, b.x, b.y));
      if (well && this.goTo(well.x, well.y, () => { this.thirst = 100; this.state = "drink"; this.actionT = 1.0; })) return;
      this.thirst = Math.min(100, this.thirst + 65);
      return;
    }

    // 4. 送缴身上搬运物资回仓
    if (this.carry && st) {
      if (Math.hypot(st.x - this.x, st.y - this.y) > 1.8) {
        if (this.goTo(st.x, st.y, () => { this._depositCarry(); this.state = "idle"; })) return;
      }
      this._depositCarry();
      return;
    }

    // 5. 闲暇游乐与巡游散心（泡温泉、研读经卷、瞻仰藏品阁、斗兽场演武喝彩、观戏欢舞、畅玩游乐园）
    if ((this.mood < 58 || world.festival) && rand() < (world.festival ? 0.58 : 0.45)) {
      const funSpots = world.buildings.filter(b =>
        (b.type === "hotspring" || b.type === "market" || b.type === "museum" || b.type === "academy" ||
         b.type === "arena" || b.type === "ferris" || b.type === "carousel" || b.type === "theater" ||
         b.type === "pavilion" || b.type === "bonfire") &&
        arePointsLandConnected(this.x, this.y, b.x, b.y)
      );
      if (funSpots.length > 0) {
        const sp = funSpots[randInt(0, funSpots.length - 1)];
        if (this.goTo(sp.x, sp.y, () => {
          this.state = "play";
          this.actKind = sp.type === "hotspring" ? "bathe"
            : (sp.type === "academy" || sp.type === "museum") ? "read"
            : (sp.type === "pavilion" || sp.type === "market") ? "chat" : "cheer";
          this.actionT = sp.type === "hotspring" ? 3.2 : 2.8;
          if (sp.type === "arena") this.energy = Math.min(100, this.energy + 8);
          this.mood = Math.min(100, this.mood + (sp.type === "ferris" || sp.type === "carousel" ? 30 : sp.type === "arena" ? 26 : 22));
          this.cheerT = 160;
        })) return;
      }
    }

    // 5.5 渔民驾轻舟出海撒网捕捞（无台风时自码头驶向远海丰饶渔场）
    if (this.age >= 16 && (this.job === "fisher" || (this.hobby === "fish" && rand() < 0.35)) &&
        !world.storm && typeof launchFishingBoat === "function" && rand() < 0.34) {
      const docks = world.buildings.filter(b => b.type === "dock");
      const activeBoats = world.ships.filter(s => s.kind === "boat").length;
      if (docks.length > 0 && activeBoats < Math.min(3, docks.length + 1)) {
        const dock = docks.find(b => Math.hypot(b.x - this.x, b.y - this.y) < 30 && arePointsLandConnected(this.x, this.y, b.x, b.y));
        if (dock && this.goTo(dock.x, dock.y, () => {
          if (!world.storm && world.ships.filter(s => s.kind === "boat").length < Math.min(3, docks.length + 1)) {
            launchFishingBoat(dock, this);
          }
        })) return;
      }
    }

    // 6. 认领连续空间营造/农耕/采集/植林/考古/造海任务（自动清理失效工位并仅选陆路/跨海桥可达任务）
    let bestTask = null, bestScore = Infinity;
    for (let i = 0; i < world.tasks.length; i++) {
      const tk = world.tasks[i];
      if (tk.done) continue;
      if (tk.workers && tk.workers.length) {
        for (let w = tk.workers.length - 1; w >= 0; w--) {
          const wk = tk.workers[w];
          if (!wk || wk.dead || wk.task !== tk) tk.workers.splice(w, 1);
        }
      }
      if (tk.workers.length >= (tk.maxWorkers || 2)) continue;
      if (!arePointsLandConnected(this.x, this.y, tk.x, tk.y)) continue;
      const d = Math.hypot(tk.x - this.x, tk.y - this.y);
      const jobMatch = (tk.job && tk.job === this.job) ? -14 : 0;
      const sc = d + jobMatch;
      if (sc < bestScore) { bestScore = sc; bestTask = tk; }
    }
    if (bestTask) {
      if (this.goTo(bestTask.x, bestTask.y, () => {
        if (bestTask.done) { this.state = "idle"; return; }
        this._leaveTask();
        this.task = bestTask;
        if (!bestTask.workers.includes(this)) bestTask.workers.push(this);
        this.face = bestTask.x >= this.x ? "right" : "left";
        this.state = "work";
      })) return;
    }

    // 7. 探险家扬帆远航或陆上拓荒点亮未知星渊
    if ((this.job === "explorer" || this.hobby === "explore") && rand() < 0.45) {
      const dock = world.buildings.find(b => b.type === "dock" && Math.hypot(b.x - this.x, b.y - this.y) < 30 && arePointsLandConnected(this.x, this.y, b.x, b.y));
      const explorerShips = world.ships.filter(s => s.kind === "ship").length;
      if (dock && sk && sk.wood >= SIM.SHIP_COST && explorerShips < 2 && !world.storm && rand() < 0.45) {
        if (this.goTo(dock.x, dock.y, () => {
          if (sk.wood >= SIM.SHIP_COST && world.ships.filter(s => s.kind === "ship").length < 2) {
            sk.wood -= SIM.SHIP_COST;
            launchExplorerShip(dock, this);
          }
        })) return;
      }
      const ang = rand() * Math.PI * 2;
      const dist = 6 + rand() * 10;
      const ex = this.x + Math.cos(ang) * dist, ey = this.y + Math.sin(ang) * dist;
      if (isWalkablePoint(ex, ey) && canWalkSegment(this.x, this.y, ex, ey) && this.goTo(ex, ey, () => {
        const bonus = (hasHousedRelic("reveal") ? 3 : 0) + ((this.tools && this.tools.includes("compass")) ? 2.5 : 0);
        revealLens(this.x, this.y, 15 + bonus);
        this.state = "play";
        this.actKind = "survey";
        this.actionT = 1.8;
      })) return;
    }

    // 8. 伴侣蜜语、邻里寒暄、抚慰灵宠、执卷赏景或沿芳草曲街闲庭信步
    if ((this.partnerNear || this.friendNear) && rand() < 0.36) {
      this.state = "play";
      this.actKind = "chat";
      this.actionT = 2.1;
      if (this.partnerNear) this.loveVfxT = 2.6;
      this.mood = Math.min(100, this.mood + (this.partnerNear ? 9 : 6));
      return;
    }
    const nearPet = creatures.find(c => !c.dead && c.tamed && Math.hypot(c.x - this.x, c.y - this.y) <= 2.2);
    if (nearPet && rand() < 0.30) {
      this.face = nearPet.x >= this.x ? "right" : "left";
      this.state = "play";
      this.actKind = "pet";
      this.actionT = 2.0;
      this.mood = Math.min(100, this.mood + 8);
      return;
    }
    if (this.academyNear && rand() < 0.28) {
      this.state = "play";
      this.actKind = "read";
      this.actionT = 2.4;
      return;
    }
    if (world.festival && rand() < 0.38) {
      this.state = "play";
      this.actKind = "cheer";
      this.actionT = 2.4;
      return;
    }

    const base = st || { x: this.x, y: this.y };
    for (let tr = 0; tr < 4; tr++) {
      const ang = rand() * Math.PI * 2;
      const rad = 2.0 + rand() * 5.8;
      const wx = base.x + Math.cos(ang) * rad, wy = base.y + Math.sin(ang) * rad;
      if (isWalkablePoint(wx, wy) && canWalkSegment(this.x, this.y, wx, wy)) {
        this.waypoints = [{ x: wx, y: wy }];
        this.wpIdx = 0;
        this.onArrive = null;
        this.state = "walk";
        break;
      }
    }
  }

  die(reason) {
    if (this.dead) return;
    this.dead = true;
    this.deathReason = reason || "寿终正寝";
    this._leaveTask();
    this.dismount();
    if (this.partnerId) {
      const sp = agents.find(a => a.id === this.partnerId && !a.dead);
      if (sp) sp.mood = Math.max(18, sp.mood - 16);
    }
    logMsg(`${this.name}（享年 ${Math.floor(this.age)} 岁）${this.deathReason}。`, "life");
    emit("death", this);
  }
}

function spawnAgent(x, y, opts) {
  const a = new Agent(x, y, opts);
  agents.push(a);
  return a;
}
