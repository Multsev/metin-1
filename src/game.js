import {
  SAVE_KEY,
  LEGACY_SAVE_KEYS,
  INVENTORY_SIZE,
  EQUIPMENT_SLOTS,
  WEAPON_CLASSES,
  ARMOR_TYPES,
  SKILLS,
  createPlayer,
  createQuest,
  xpToNext,
  gainExperience,
  recalculateStats,
  rollDamage,
  rollLoot,
  advanceQuest,
  questComplete,
  sanitizeSave,
  isInsideMeleeArc,
} from "./rules.js";

const UI_IDS = [
  "hp-fill", "hp-text", "mp-fill", "mp-text", "player-level", "attack-stat", "defense-stat", "gold-stat",
  "xp-fill", "xp-text", "hp-potions", "mp-potions", "target-frame", "target-type", "target-name", "target-level",
  "target-hp-fill", "target-hp-text", "quest-stage", "quest-kills", "quest-stones", "quest-reward", "combat-feed",
  "toast-container", "damage-layer", "pickup-hint", "inventory", "inventory-grid", "inventory-count", "inventory-badge",
  "start-screen", "continue-button", "new-game-button", "help-screen", "death-screen", "sound-button", "minimap",
  ...EQUIPMENT_SLOTS.flatMap((slot) => [`equipment-${slot}-name`, `equipment-${slot}-bonus`]),
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const randomRange = (min, max) => min + Math.random() * (max - min);
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

const MELEE_COMBO = [
  { duration: 0.36, cooldown: 0.32, hitTime: 0.11, range: 2.6, arc: Math.PI * 0.72, multiplier: 0.9, force: 1.5 },
  { duration: 0.4, cooldown: 0.35, hitTime: 0.12, range: 2.75, arc: Math.PI * 0.82, multiplier: 1.05, force: 2 },
  { duration: 0.55, cooldown: 0.48, hitTime: 0.17, range: 3.1, arc: Math.PI * 0.95, multiplier: 1.4, force: 6 },
];

const STONE_NAMES = ["", "Камень скорби", "Камень боя", "Камень битвы", "Камень жадности", "Камень тьмы"];
const LOOT_LIFETIME = 60;
const LOOT_FADE_DURATION = 6;

const MOB_TYPES = {
  wildDog: { name: "Дикий пёс", shape: "dog", baseLevel: 1, hp: 42, hpPer: 8, damage: 4.5, damagePer: 1.2, xp: 20, speed: 4.4, scale: 0.72, color: "#8a7a63" },
  hungryWildDog: { name: "Голодный пёс", shape: "dog", baseLevel: 1, hp: 48, hpPer: 9, damage: 5, damagePer: 1.3, xp: 24, speed: 4.6, scale: 0.74, color: "#75634f" },
  wolf: { name: "Волк", shape: "wolf", baseLevel: 3, hp: 55, hpPer: 10, damage: 6.5, damagePer: 1.5, xp: 30, speed: 4.25, scale: 0.9, color: "#777d79" },
  hungryWolf: { name: "Голодный волк", shape: "wolf", baseLevel: 3, hp: 60, hpPer: 11, damage: 7, damagePer: 1.6, xp: 34, speed: 4.4, scale: 0.9, color: "#626965" },
  blueWolf: { name: "Голубой волк", shape: "wolf", baseLevel: 6, hp: 72, hpPer: 12, damage: 8.5, damagePer: 1.8, xp: 44, speed: 4.4, scale: 0.95, color: "#6f8296" },
  hungryBlueWolf: { name: "Голодный голубой волк", shape: "wolf", baseLevel: 6, hp: 78, hpPer: 13, damage: 9, damagePer: 1.9, xp: 48, speed: 4.5, scale: 0.96, color: "#596d82" },
  alphaBlueWolf: { name: "Альфа голубой волк", shape: "wolf", baseLevel: 9, hp: 105, hpPer: 16, damage: 11, damagePer: 2.1, xp: 65, speed: 4.5, scale: 1.08, color: "#526a86" },
  wildBoar: { name: "Дикий кабан", shape: "boar", baseLevel: 7, hp: 85, hpPer: 14, damage: 8, damagePer: 1.8, xp: 46, speed: 3.25, scale: 0.95, color: "#7c5942" },
  hungryWildBoar: { name: "Голодный кабан", shape: "boar", baseLevel: 7, hp: 92, hpPer: 15, damage: 8.5, damagePer: 1.9, xp: 50, speed: 3.35, scale: 0.96, color: "#694735" },
  redBoar: { name: "Красный кабан", shape: "boar", baseLevel: 15, hp: 145, hpPer: 20, damage: 13, damagePer: 2.3, xp: 90, speed: 3.4, scale: 1.08, color: "#8a4a36" },
  bear: { name: "Медведь", shape: "bear", baseLevel: 12, hp: 155, hpPer: 21, damage: 12, damagePer: 2.3, xp: 85, speed: 2.8, scale: 1.12, color: "#6b4c35" },
  hungryBear: { name: "Голодный медведь", shape: "bear", baseLevel: 12, hp: 170, hpPer: 22, damage: 13, damagePer: 2.4, xp: 92, speed: 2.9, scale: 1.13, color: "#593d2b" },
  brownBear: { name: "Бурый медведь", shape: "bear", baseLevel: 20, hp: 220, hpPer: 27, damage: 17, damagePer: 2.8, xp: 140, speed: 2.7, scale: 1.22, color: "#7a5233", aggressive: true, bossName: "Гризли" },
  blackBear: { name: "Чёрный медведь", shape: "bear", baseLevel: 20, hp: 205, hpPer: 25, damage: 16, damagePer: 2.7, xp: 132, speed: 2.75, scale: 1.2, color: "#353331", aggressive: true },
  tiger: { name: "Тигр", shape: "tiger", baseLevel: 18, hp: 140, hpPer: 18, damage: 15, damagePer: 2.6, xp: 110, speed: 4.5, scale: 1.05, color: "#c57b32", stripes: true },
  hungryTiger: { name: "Голодный тигр", shape: "tiger", baseLevel: 18, hp: 150, hpPer: 19, damage: 16, damagePer: 2.7, xp: 118, speed: 4.6, scale: 1.06, color: "#a96129", stripes: true },
  whiteTiger: { name: "Белый тигр", shape: "tiger", baseLevel: 24, hp: 205, hpPer: 24, damage: 19, damagePer: 3, xp: 160, speed: 4.7, scale: 1.15, color: "#d8d5c8", stripes: true, aggressive: true, bossName: "Царь тигров" },
  hungryWhiteTiger: { name: "Голодный белый тигр", shape: "tiger", baseLevel: 24, hp: 215, hpPer: 25, damage: 20, damagePer: 3.1, xp: 170, speed: 4.8, scale: 1.16, color: "#bdbdb4", stripes: true, aggressive: true },
};

function seededRandom(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalize(x, z) {
  const length = Math.hypot(x, z) || 1;
  return { x: x / length, z: z / length };
}

function angleLerp(a, b, t) {
  const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + delta * t;
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function polygon(ctx, points, color) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.ui = Object.fromEntries(UI_IDS.map((id) => [id, document.getElementById(id)]));
    this.view = { w: innerWidth, h: innerHeight, scale: 46 };
    this.camera = { x: 0, z: 0, zoom: 46, shake: 0, renderX: 0, renderZ: 0 };
    this.mode = "menu";
    this.started = false;
    this.elapsed = 0;
    this.lastFrame = performance.now();
    this.player = createPlayer();
    this.inventory = [];
    this.quest = createQuest();
    this.mobs = [];
    this.stones = [];
    this.loot = [];
    this.effects = [];
    this.particles = [];
    this.actions = [];
    this.respawns = [];
    this.keys = new Set();
    this.cooldowns = { attack: 0, whirlwind: 0, dash: 0, shout: 0 };
    this.target = null;
    this.autoEngage = false;
    this.moveTarget = null;
    this.pickupTarget = null;
    this.nextId = 1;
    this.nextGroupId = 1;
    this.uiTimer = 0;
    this.saveTimer = 0;
    this.pointer = { x: 0, y: 0 };

    this.createWorld();
    this.hero = {
      x: 0, z: 0, y: 0, vx: 0, vy: 0, vz: 0, facing: 0,
      attackCooldown: 0, attackAnim: 0, attackDuration: 0.45, attackStep: 0,
      combo: 0, comboWindow: 0, hitStun: 0, ragdoll: false, ragdollTime: 0,
      rotation: 0, spin: 0, invulnerable: 0, dashTime: 0, dashX: 0, dashZ: 1, dashHit: new Set(),
      shoutTime: 0, hurtFlash: 0, walkPhase: 0,
    };
    this.playerMotion = this.hero;
    this.spawnInitialWorld();
    this.bindEvents();
    this.loadSaveInfo();
    this.resize();
    this.updateUI();
    this.updateMinimap();
    requestAnimationFrame((time) => this.frame(time));
  }

  set audio(value) { this._audio = value; }
  get audio() { return this._audio || { enabled: false, setEnabled() {}, play() {} }; }

  createWorld() {
    const seed = Math.floor(Math.random() * 1e9);
    const rng = seededRandom(seed);
    this.world = { seed, trees: [], rocks: [], grass: [], patches: [], obstacles: [], hills: [], ponds: [], paths: [] };

    for (let i = 0; i < 9; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = 5 + rng() * 31;
      this.world.hills.push({
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        rx: 4 + rng() * 7,
        rz: 3 + rng() * 5,
        tone: rng(),
      });
    }

    for (let i = 0; i < 3; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = 10 + rng() * 27;
      const pond = { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, r: 2 + rng() * 2.4 };
      this.world.ponds.push(pond);
      this.world.obstacles.push({ x: pond.x, z: pond.z, r: pond.r * 0.78 });
    }

    for (let i = 0; i < 2; i += 1) {
      const angle = rng() * Math.PI * 2;
      const start = { x: Math.cos(angle) * 41, z: Math.sin(angle) * 41 };
      const endAngle = angle + Math.PI + (rng() - 0.5) * 0.7;
      const end = { x: Math.cos(endAngle) * 41, z: Math.sin(endAngle) * 41 };
      const middle = {
        x: (start.x + end.x) * 0.5 + (rng() - 0.5) * 12,
        z: (start.z + end.z) * 0.5 + (rng() - 0.5) * 12,
      };
      this.world.paths.push([start, middle, end]);
    }

    for (let i = 0; i < 22; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = 4 + rng() * 36;
      this.world.patches.push({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, r: 1.8 + rng() * 3.7, hue: rng() });
    }
    for (let i = 0; i < 58; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = 7 + rng() * 34;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (this.world.ponds.some((pond) => Math.hypot(x - pond.x, z - pond.z) < pond.r + 1.2)) continue;
      const tree = {
        kind: "tree", x, z,
        scale: 0.8 + rng() * 0.55, hue: rng(), lean: rng() - 0.5,
      };
      this.world.trees.push(tree);
      this.world.obstacles.push({ x: tree.x, z: tree.z, r: 0.42 * tree.scale });
    }
    for (let i = 0; i < 28; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = 7 + rng() * 33;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (this.world.ponds.some((pond) => Math.hypot(x - pond.x, z - pond.z) < pond.r + 0.8)) continue;
      const rock = { kind: "rock", x, z, scale: 0.55 + rng() * 0.7, hue: rng(), rotation: rng() * Math.PI };
      this.world.rocks.push(rock);
      if (radius < 25) this.world.obstacles.push({ x: rock.x, z: rock.z, r: 0.55 * rock.scale });
    }
    for (let i = 0; i < 460; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = 2 + Math.sqrt(rng()) * 40;
      this.world.grass.push({ x: Math.cos(angle) * radius, z: Math.sin(angle) * radius, h: 0.18 + rng() * 0.32, lean: (rng() - 0.5) * 0.25 });
    }
  }

  randomOpenSpot(minRadius, maxRadius, clearance = 1) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = minRadius + Math.sqrt(Math.random()) * Math.max(0, maxRadius - minRadius);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const blocked = this.world.obstacles.some((obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.r + clearance);
      const crowded = this.mobs.some((mob) => !mob.dead && Math.hypot(x - mob.x, z - mob.z) < 3.5);
      if (!blocked && !crowded) return { x, z };
    }
    const angle = Math.random() * Math.PI * 2;
    return { x: Math.cos(angle) * minRadius, z: Math.sin(angle) * minRadius };
  }

  spawnInitialWorld() {
    const groups = [
      { tier: [7, 16], types: ["wildDog", "hungryWildDog", "wildDog"], level: 1 },
      { tier: [7, 16], types: ["wolf", "hungryWolf", "wolf"], level: 3 },
      { tier: [8, 17], types: ["wildBoar", "hungryWildBoar", "wildBoar"], level: 7 },
      { tier: [10, 19], types: ["blueWolf", "hungryBlueWolf", "blueWolf"], level: 6 },
      { tier: [12, 21], types: ["alphaBlueWolf", "blueWolf", "hungryBlueWolf"], level: 9 },
      { tier: [14, 23], types: ["bear", "hungryBear", "bear"], level: 12 },
      { tier: [16, 25], types: ["redBoar", "hungryWildBoar", "redBoar"], level: 15 },
      { tier: [18, 27], types: ["tiger", "hungryTiger", "tiger"], level: 18 },
      { tier: [22, 30], types: ["blackBear", "bear", "hungryBear"], level: 20 },
      { tier: [26, 36], types: ["brownBear", "blackBear", "brownBear"], level: 20, aggressive: true },
      { tier: [28, 38], types: ["whiteTiger", "hungryWhiteTiger", "whiteTiger"], level: 24, aggressive: true },
      { tier: [30, 38], types: ["brownBear", "bear", "hungryBear"], level: 22, boss: true },
      { tier: [30, 38], types: ["whiteTiger", "tiger", "hungryTiger"], level: 26, boss: true },
    ];
    for (const spec of groups) {
      const spot = this.randomOpenSpot(spec.tier[0], spec.tier[1], 1.4);
      const level = Math.max(1, Math.round(spec.level + randomRange(-1, 1)));
      this.createMobGroup({ x: spot.x, z: spot.z, types: spec.types, level, boss: spec.boss, aggressive: spec.aggressive });
    }
    for (let i = 0; i < 7; i += 1) this.spawnStone(null, null, null, { falling: i < 2 });
  }

  createMobGroup({ x, z, type, types = null, level, boss = false, aggressive = false }) {
    const group = { id: this.nextGroupId++, members: [], aggro: false, boss, aggressive: Boolean(aggressive) };
    const offsets = [[0, 0], [-1.25, 1.05], [1.25, 1.05]];
    for (let slot = 0; slot < 3; slot += 1) {
      const [ox, oz] = offsets[slot];
      const memberType = types?.[slot] || type;
      const memberLevel = Math.max(1, level - (slot === 2 ? 1 : 0));
      group.members[slot] = this.spawnMob(x + ox, z + oz, memberType, memberLevel, group, boss && slot === 0, slot);
    }
    return group;
  }

  spawnMob(x, z, type = "wildBoar", level = 1, group = null, boss = false, slot = -1) {
    const base = MOB_TYPES[type] || MOB_TYPES.wildBoar;
    const maxHp = Math.round((base.hp + level * base.hpPer) * (boss ? 2.2 : 1));
    const mob = {
      id: this.nextId++, kind: "mob", type, shape: base.shape, level, x, z, y: 0,
      vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, rotation: 0, spin: 0,
      body: this.createMobBody(type, level, boss), ragdoll: false, ragdollTime: 0, getUpAt: 0, hitReact: 0,
      name: boss ? (base.bossName || `Вожак: ${base.name}`) : base.name,
      color: base.color,
      stripes: Boolean(base.stripes),
      hp: maxHp, maxHp,
      damage: (base.damage + level * base.damagePer) * (boss ? 1.5 : 1),
      defense: (boss ? 3 : 1) + level * (boss ? 1.1 : 0.65),
      xp: Math.round((base.xp + level * 8) * (boss ? 3 : 1)),
      speed: base.speed * (boss ? 0.9 : 1),
      scale: base.scale * (boss ? 1.35 : 1),
      boss,
      aggressive: Boolean(base.aggressive || group?.aggressive),
      guardian: false,
      group,
      slot,
      aggroRange: base.aggressive || group?.aggressive ? 10 : 6.5,
      attackRange: (base.shape === "bear" ? 1.8 : 1.6) * (boss ? 1.15 : 1),
      attackCooldown: randomRange(0, 0.5), attackAnim: 0,
      homeX: x, homeZ: z, aggro: Boolean(group?.aggro), provoked: 0, stun: 0,
      hitFlash: 0, dead: false, deathTime: 0, opacity: 1,
      wanderTimer: 0, wanderTarget: null, phase: Math.random() * 10,
    };
    this.mobs.push(mob);
    return mob;
  }

  createMobBody(type, level, boss = false) {
    const base = MOB_TYPES[type] || MOB_TYPES.wildBoar;
    const shapeMass = base.shape === "bear" ? 1.6 : base.shape === "tiger" ? 1.15 : base.shape === "boar" ? 1.25 : base.shape === "dog" ? 0.7 : 0.85;
    return {
      mass: shapeMass * base.scale * (1 + level * 0.05) * randomRange(0.9, 1.1) * (boss ? 2.2 : 1),
      restitution: randomRange(0.22, 0.48),
      tilt: 0,
      tiltV: 0,
      head: 0,
      headV: 0,
      limbs: Array.from({ length: 4 }, () => ({ a: 0, v: 0 })),
      seed: Math.random() * 100,
    };
  }

  aggroGroup(mob) {
    if (!mob.group) {
      mob.aggro = true;
      return;
    }
    const firstAggro = !mob.group.aggro;
    mob.group.aggro = true;
    for (const member of mob.group.members) {
      if (!member || member.dead) continue;
      member.aggro = true;
      member.provoked = Math.max(member.provoked, 2);
    }
    if (firstAggro) {
      const boss = mob.group.members.find((member) => member?.boss);
      this.feed(mob.group.boss ? `Босс ${boss?.name || mob.name} и его стража вступают в бой!` : "Группа противников вступает в бой!", "bad");
    }
  }

  applyMobHitPhysics(mob, direction, force, critical = false) {
    const body = mob.body;
    const impulse = force / body.mass;
    const side = randomRange(-1, 1);
    const height = randomRange(-0.4, 1.2);
    mob.kx += direction.x * impulse * randomRange(1.8, 3.0);
    mob.kz += direction.z * impulse * randomRange(1.8, 3.0);
    body.tiltV += (side * 0.8 + direction.x * 0.35 + height * 0.2) * impulse * randomRange(0.7, 1.3);
    body.headV += randomRange(-1, 1) * impulse * 1.2;
    body.limbs.forEach((limb, index) => {
      limb.v += randomRange(-2.5, 2.5) * impulse * (index < 2 ? 1 : 0.8);
    });
    mob.hitReact = randomRange(0.22, 0.38);
    const wasRagdoll = mob.ragdoll;
    if (wasRagdoll) {
      mob.vx += direction.x * impulse * randomRange(0.8, 1.5);
      mob.vz += direction.z * impulse * randomRange(0.8, 1.5);
      mob.vy += impulse * randomRange(0.2, 0.45);
      mob.spin += randomRange(-1, 1) * impulse * 0.7;
    }
    if (force >= 5.5 || critical) {
      mob.ragdoll = true;
      mob.ragdollTime = 0;
      mob.getUpAt = randomRange(0.65, 1.15);
      mob.y = Math.max(0.05, mob.y);
      mob.vx += direction.x * (2.5 + impulse * randomRange(0.8, 1.3)) + randomRange(-0.5, 0.5);
      mob.vz += direction.z * (2.5 + impulse * randomRange(0.8, 1.3)) + randomRange(-0.5, 0.5);
      mob.vy = Math.max(0, mob.vy) + 2.4 + impulse * randomRange(0.45, 0.85) + (critical ? 1 : 0);
      mob.spin = randomRange(-1, 1) * (2.5 + impulse * randomRange(0.6, 1.1));
      if (!wasRagdoll) mob.rotation = body.tilt * 0.2;
      mob.stun = 0;
    } else {
      mob.stun = Math.max(mob.stun, 0.1 + impulse * 0.025);
    }
  }

  updateMobBody(mob, dt) {
    const body = mob.body;
    body.tiltV += (-body.tilt * 30 - body.tiltV * 7.5) * dt;
    body.tilt += body.tiltV * dt;
    body.headV += (-body.head * 45 - body.headV * 9) * dt;
    body.head += body.headV * dt;
    for (const limb of body.limbs) {
      limb.v += (-limb.a * 26 - limb.v * 6.5) * dt;
      limb.a += limb.v * dt;
    }
  }

  updateRagdollLimbs(mob, dt) {
    for (const limb of mob.body.limbs) {
      limb.v += (-limb.a * 5 - limb.v * 2.2) * dt;
      limb.a += limb.v * dt;
    }
  }

  updateMobRagdoll(mob, dt) {
    mob.ragdollTime += dt;
    mob.hitFlash = Math.max(0, mob.hitFlash - dt);
    mob.vy -= 16 * dt;
    mob.x += mob.vx * dt;
    mob.z += mob.vz * dt;
    mob.y += mob.vy * dt;
    mob.rotation += mob.spin * dt;
    this.updateRagdollLimbs(mob, dt);
    this.resolveWorldCollision(mob, 0.45);
    if (mob.y < 0) {
      mob.y = 0;
      if (Math.abs(mob.vy) > 1.6) {
        mob.vy = -mob.vy * mob.body.restitution;
        mob.vx *= 0.72;
        mob.vz *= 0.72;
        mob.spin *= 0.7;
        this.spawnDust({ x: mob.x, y: 0.1, z: mob.z }, 3);
      } else {
        mob.vy = 0;
        mob.vx *= Math.exp(-4 * dt);
        mob.vz *= Math.exp(-4 * dt);
        mob.spin *= Math.exp(-4 * dt);
      }
    }
    if (mob.ragdollTime > mob.getUpAt && mob.y === 0 && Math.hypot(mob.vx, mob.vz) < 0.8) {
      mob.ragdoll = false;
      mob.ragdollTime = 0;
      mob.rotation = 0;
      mob.spin = 0;
      mob.vx = 0;
      mob.vz = 0;
      mob.stun = 0.2;
      mob.hitReact = 0.2;
      mob.body.tilt = randomRange(-0.08, 0.08);
      mob.body.tiltV = randomRange(-0.4, 0.4);
    }
  }

  maybeSpawnStoneWave(stone) {
    if (stone.dead || stone.falling || stone.waveCount >= stone.maxWaves) return;
    if (this.elapsed < stone.nextWaveAt) return;
    const activeGuardians = stone.guardians.filter((mob) => mob && !mob.dead).length;
    if (activeGuardians >= 6) {
      stone.nextWaveAt = this.elapsed + 1;
      return;
    }
    this.spawnStoneWave(stone);
  }

  spawnStoneWave(stone) {
    stone.waveCount += 1;
    stone.nextWaveAt = this.elapsed + randomRange(4, 7);
    const count = Math.min(2 + Math.floor(stone.level / 2), 4);
    const pool = stone.level >= 4
      ? ["bear", "tiger", "redBoar", "blackBear"]
      : stone.level >= 2
        ? ["blueWolf", "alphaBlueWolf", "wildBoar", "redBoar"]
        : ["wildDog", "wolf", "wildBoar"];
    const type = pool[Math.floor(Math.random() * pool.length)];
    const group = { id: this.nextGroupId++, members: [], aggro: true, boss: false, stoneId: stone.id };
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + randomRange(-0.3, 0.3);
      const radius = randomRange(2, 3.5);
      const level = clamp(stone.level + (Math.random() < 0.35 ? 1 : 0), 1, 6);
      const mob = this.spawnMob(
        stone.x + Math.cos(angle) * radius,
        stone.z + Math.sin(angle) * radius,
        type,
        level,
        group,
        false,
        i,
      );
      mob.guardian = true;
      mob.stoneId = stone.id;
      mob.aggro = true;
      mob.provoked = 3;
      group.members[i] = mob;
      stone.guardians.push(mob);
    }
    this.spawnRing(stone, "#b677e2", 3.5, 0.65);
    this.spawnDust({ x: stone.x, y: 0.2, z: stone.z }, 10);
    this.feed(`${stone.name} призывает стражей!`, "bad");
  }

  spawnStone(x = null, z = null, level = null, { falling = false } = {}) {
    if (x == null || z == null || level == null) {
      const spot = this.pickStoneSpot();
      x = spot.x;
      z = spot.z;
      level = spot.level;
    }
    level = clamp(Math.round(level), 1, 5);
    const maxHp = 190 + level * 65;
    const stone = {
      id: this.nextId++, kind: "stone", type: "stone", level, x, z,
      y: falling ? randomRange(12, 18) : 0,
      name: STONE_NAMES[level] || "Камень метина",
      hp: maxHp, maxHp, defense: 2 + level, xp: 100 + level * 25,
      dead: false, hitFlash: 0, shake: 0, scale: 1, phase: Math.random() * 10,
      falling, fallSpeed: randomRange(1, 3),
      waveCount: 0, nextWaveAt: 0, maxWaves: 2 + Math.floor(level / 2), guardians: [],
    };
    this.stones.push(stone);
    return stone;
  }

  pickStoneSpot(previous = null) {
    let x = 0;
    let z = 0;
    if (previous && Math.random() < 0.28) {
      x = previous.x + randomRange(-2, 2);
      z = previous.z + randomRange(-2, 2);
    } else {
      for (let attempt = 0; attempt < 24; attempt += 1) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 4 + Math.sqrt(Math.random()) * 35;
        x = Math.cos(angle) * radius;
        z = Math.sin(angle) * radius;
        const awayFromHero = !this.hero || Math.hypot(x - this.hero.x, z - this.hero.z) > 8;
        const clear = this.world.obstacles.every((obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) > 1.6)
          && this.stones.every((stone) => stone.dead || Math.hypot(x - stone.x, z - stone.z) > 4);
        if (awayFromHero && clear) break;
      }
    }
    const distanceFromCenter = Math.hypot(x, z);
    if (distanceFromCenter > 39) {
      x *= 39 / distanceFromCenter;
      z *= 39 / distanceFromCenter;
    }
    return { x, z, level: 1 + Math.floor(Math.random() * 5) };
  }

  bindEvents() {
    addEventListener("resize", () => this.resize());
    addEventListener("keydown", (event) => {
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
      this.keys.add(event.code);
      if (event.repeat) return;
      if (event.code === "Escape") {
        if (!this.ui["help-screen"].classList.contains("hidden")) this.closeHelp();
        else if (!this.ui.inventory.classList.contains("hidden")) this.toggleInventory(false);
        else if (this.mode === "playing") this.openHelp();
        return;
      }
      if (this.mode !== "playing") return;
      if (event.code === "Digit1" || event.code === "Space") this.basicAttack();
      if (event.code === "Digit2") this.castWhirlwind();
      if (event.code === "Digit3") this.castDash();
      if (event.code === "Digit4") this.castShout();
      if (event.code === "KeyE") this.pickupNearby();
      if (event.code === "KeyH") this.usePotion("hp");
      if (event.code === "KeyR") this.usePotion("mp");
      if (event.code === "KeyI") this.toggleInventory();
    });
    addEventListener("keyup", (event) => this.keys.delete(event.code));
    addEventListener("blur", () => this.keys.clear());
    this.canvas.addEventListener("pointermove", (event) => {
      this.setPointer(event);
      if (this.mode === "playing") this.updateHover();
    });
    this.canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || this.mode !== "playing") return;
      this.setPointer(event);
      this.handleWorldClick();
    });
    this.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    this.canvas.addEventListener("wheel", (event) => {
      this.camera.zoom = clamp(this.camera.zoom - Math.sign(event.deltaY) * 2, 32, 60);
    }, { passive: true });

    document.querySelectorAll(".skill").forEach((button) => button.addEventListener("click", () => this.useSkill(button.dataset.skill)));
    document.getElementById("inventory-button").addEventListener("click", () => this.toggleInventory());
    document.getElementById("close-inventory").addEventListener("click", () => this.toggleInventory(false));
    document.getElementById("help-button").addEventListener("click", () => this.openHelp());
    document.getElementById("close-help").addEventListener("click", () => this.closeHelp());
    document.getElementById("resume-button").addEventListener("click", () => this.closeHelp());
    document.getElementById("start-help-button").addEventListener("click", () => this.openHelp());
    document.getElementById("continue-button").addEventListener("click", () => this.startGame(true));
    this.ui["new-game-button"].addEventListener("click", () => this.startGame(false));
    document.getElementById("respawn-button").addEventListener("click", () => this.respawn());
    this.ui["sound-button"].addEventListener("click", () => {
      const enabled = !this.audio.enabled;
      this.audio.setEnabled(enabled);
      this.ui["sound-button"].textContent = enabled ? "♪" : "×";
      this.toast(enabled ? "Звук включён" : "Звук выключен");
    });
    this.ui["inventory-grid"].addEventListener("click", (event) => {
      const button = event.target.closest("button[data-item-id]");
      if (button) this.equipItem(button.dataset.itemId);
    });
    this.ui["inventory-grid"].addEventListener("contextmenu", (event) => {
      const button = event.target.closest("button[data-item-id]");
      if (!button) return;
      event.preventDefault();
      this.discardItem(button.dataset.itemId);
    });
    document.querySelector(".equipment-grid").addEventListener("click", (event) => {
      const button = event.target.closest("button[data-slot]");
      if (button) this.unequipItem(button.dataset.slot);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.mode === "playing") this.openHelp();
    });
    addEventListener("beforeunload", () => this.saveGame());
  }

  resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    this.view.w = innerWidth;
    this.view.h = innerHeight;
    this.canvas.width = Math.floor(innerWidth * ratio);
    this.canvas.height = Math.floor(innerHeight * ratio);
    this.canvas.style.width = `${innerWidth}px`;
    this.canvas.style.height = `${innerHeight}px`;
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  loadSaveInfo() {
    try {
      let raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        for (const key of LEGACY_SAVE_KEYS) {
          const legacy = localStorage.getItem(key);
          if (legacy) {
            raw = legacy;
            localStorage.setItem(SAVE_KEY, legacy);
            break;
          }
        }
      }
      this.savedGame = raw ? sanitizeSave(JSON.parse(raw)) : null;
    } catch {
      this.savedGame = null;
    }
    this.ui["continue-button"].classList.toggle("hidden", !this.savedGame);
    if (this.savedGame) this.ui["new-game-button"].textContent = "Начать заново";
  }

  startGame(continueSave) {
    if (continueSave && this.savedGame) {
      this.player = this.savedGame.player;
      this.inventory = this.savedGame.inventory;
      this.quest = this.savedGame.quest;
      this.toast(`С возвращением, воин ${this.player.level} уровня`);
    } else {
      if (this.savedGame && !confirm("Начать заново? Сохранённый прогресс будет удалён.")) return;
      localStorage.removeItem(SAVE_KEY);
      for (const key of LEGACY_SAVE_KEYS) localStorage.removeItem(key);
      this.player = createPlayer();
      this.inventory = [];
      this.quest = createQuest();
      this.regenerateWorld();
    }
    this.started = true;
    this.mode = "playing";
    recalculateStats(this.player);
    this.ui["start-screen"].classList.add("hidden");
    this.audio.setEnabled(true);
    this.feed("Добро пожаловать в Долину первого клинка", "level");
    this.updateUI();
    this.renderInventory();
  }

  regenerateWorld() {
    this.mobs = [];
    this.stones = [];
    this.loot = [];
    this.effects = [];
    this.particles = [];
    this.actions = [];
    this.respawns = [];
    this.nextId = 1;
    this.nextGroupId = 1;
    this.target = null;
    this.moveTarget = null;
    this.pickupTarget = null;
    Object.assign(this.hero, {
      x: 0, z: 0, y: 0, vx: 0, vy: 0, vz: 0,
      ragdoll: false, ragdollTime: 0, rotation: 0, spin: 0,
      attackCooldown: 0, attackAnim: 0, hitStun: 0, dashTime: 0,
      invulnerable: 0, shoutTime: 0, hurtFlash: 0,
    });
    this.camera.x = 0;
    this.camera.z = 0;
    this.camera.renderX = 0;
    this.camera.renderZ = 0;
    this.ui["target-frame"].classList.add("hidden");
    this.ui["death-screen"].classList.add("hidden");
    this.createWorld();
    this.spawnInitialWorld();
    this.updateMinimap();
  }

  saveGame() {
    if (!this.started) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ player: this.player, inventory: this.inventory, quest: this.quest }));
    } catch {
      // Игра работает и при отключённом localStorage.
    }
  }

  openHelp() {
    this.helpReturnMode = this.mode;
    if (this.mode === "playing") this.mode = "paused";
    this.ui["help-screen"].classList.remove("hidden");
  }

  closeHelp() {
    this.ui["help-screen"].classList.add("hidden");
    if (this.helpReturnMode === "playing" && this.mode === "paused") this.mode = "playing";
    this.helpReturnMode = null;
  }

  toggleInventory(force) {
    const open = force ?? this.ui.inventory.classList.contains("hidden");
    this.ui.inventory.classList.toggle("hidden", !open);
    if (open) this.renderInventory();
  }

  useSkill(name) {
    if (name === "attack") this.basicAttack();
    if (name === "whirlwind") this.castWhirlwind();
    if (name === "dash") this.castDash();
    if (name === "shout") this.castShout();
  }

  setPointer(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = event.clientX - rect.left;
    this.pointer.y = event.clientY - rect.top;
  }

  worldToScreen(x, y, z) {
    const scale = this.view.scale;
    return {
      x: this.view.w / 2 + (x - this.camera.renderX) * scale,
      y: this.view.h * 0.55 + (z - this.camera.renderZ) * scale * 0.62 - y * scale,
    };
  }

  screenToWorld(x, y) {
    const scale = this.view.scale;
    return {
      x: this.camera.renderX + (x - this.view.w / 2) / scale,
      z: this.camera.renderZ + (y - this.view.h * 0.55) / (scale * 0.62),
    };
  }

  pickAt(x, y) {
    const lootCandidates = this.loot.map((item) => ({ item, p: this.worldToScreen(item.x, item.y + 0.3, item.z) }))
      .filter(({ p }) => Math.hypot(p.x - x, p.y - y) < 22)
      .sort((a, b) => Math.hypot(a.p.x - x, a.p.y - y) - Math.hypot(b.p.x - x, b.p.y - y));
    if (lootCandidates.length) return { type: "loot", loot: lootCandidates[0].item };

    const candidates = [];
    for (const entity of [...this.mobs, ...this.stones]) {
      if (entity.dead || entity.falling) continue;
      const p = this.worldToScreen(entity.x, 0, entity.z);
      const scale = this.view.scale / 46 * (entity.scale || 1);
      const width = (entity.kind === "stone" ? 56 : entity.shape === "bear" ? 60 : entity.shape === "tiger" ? 52 : entity.shape === "dog" ? 36 : 48) * scale;
      const height = (entity.kind === "stone" ? 112 : 82) * scale;
      if (x >= p.x - width && x <= p.x + width && y >= p.y - height && y <= p.y + 12 * scale) candidates.push({ entity, p });
    }
    candidates.sort((a, b) => b.p.y - a.p.y);
    if (candidates.length) return { type: "entity", entity: candidates[0].entity };
    const ground = this.screenToWorld(x, y);
    if (Math.hypot(ground.x, ground.z) <= 43) return { type: "ground", point: ground };
    return null;
  }

  updateHover() {
    const hit = this.pickAt(this.pointer.x, this.pointer.y);
    this.canvas.style.cursor = hit?.type === "loot" ? "pointer" : "crosshair";
  }

  handleWorldClick() {
    const hit = this.pickAt(this.pointer.x, this.pointer.y);
    if (!hit) return;
    if (hit.type === "entity") {
      this.moveTarget = { x: hit.entity.x, z: hit.entity.z };
      this.autoEngage = false;
      this.pickupTarget = null;
      this.faceEntity(hit.entity);
      this.spawnRing(hit.entity, "#d9c283", 0.7, 0.3);
    } else if (hit.type === "loot") {
      this.pickupTarget = hit.loot;
      this.autoEngage = false;
      this.moveTarget = null;
    } else {
      this.moveTarget = hit.point;
      this.autoEngage = false;
      this.pickupTarget = null;
      this.spawnRing(hit.point, "#e1c77f", 0.7, 0.35);
    }
  }

  setTarget(entity) {
    this.target = entity;
    this.updateTargetUI();
  }

  clearTarget() {
    this.target = null;
    this.autoEngage = false;
    this.ui["target-frame"].classList.add("hidden");
  }

  targetDistance() {
    return this.target ? distance(this.hero, this.target) : Infinity;
  }

  nearestTarget(range = 3.2) {
    let nearest = null;
    let nearestDistance = range;
    for (const entity of [...this.mobs, ...this.stones]) {
      if (entity.dead) continue;
      const current = distance(this.hero, entity);
      if (current < nearestDistance) {
        nearest = entity;
        nearestDistance = current;
      }
    }
    return nearest;
  }

  basicAttack() {
    if (this.mode !== "playing" || this.hero.attackCooldown > 0 || this.hero.dashTime > 0 || this.hero.hitStun > 0) return;
    const input = this.inputDirection();
    if (input) {
      const direction = normalize(input.x, input.z);
      this.hero.facing = Math.atan2(direction.x, direction.z);
    }
    const step = this.hero.comboWindow > 0 ? (this.hero.combo + 1) % MELEE_COMBO.length : 0;
    const config = MELEE_COMBO[step];
    const weaponSpeed = this.player.weaponSpeed || 1;
    const duration = config.duration / weaponSpeed;
    const cooldown = config.cooldown / weaponSpeed * (this.hero.shoutTime > 0 ? 0.75 : 1);
    const hitTime = config.hitTime / weaponSpeed;
    const range = config.range * (this.player.weaponRange || 1);
    const arc = Math.min(Math.PI * 1.35, config.arc * (this.player.weaponArc || 1));
    this.hero.combo = step;
    this.hero.comboWindow = 0.85;
    this.hero.attackStep = step;
    this.hero.attackCooldown = cooldown;
    this.hero.attackAnim = duration;
    this.hero.attackDuration = duration;
    const direction = { x: Math.sin(this.hero.facing), z: Math.cos(this.hero.facing) };
    this.audio.play("swing");
    const effectLife = duration * 0.8;
    this.effects.push({
      kind: "slash",
      direction: this.hero.facing,
      range,
      arc,
      step,
      life: effectLife,
      maxLife: effectLife,
    });
    this.actions.push({
      time: hitTime,
      run: () => this.performMeleeHit(step, direction),
    });
  }

  performMeleeHit(step, direction) {
    const config = MELEE_COMBO[step];
    const facing = Math.atan2(direction.x, direction.z);
    const range = config.range * (this.player.weaponRange || 1);
    const arc = Math.min(Math.PI * 1.35, config.arc * (this.player.weaponArc || 1));
    const targets = [...this.mobs, ...this.stones].filter((entity) => (
      !entity.dead && !entity.falling && isInsideMeleeArc(this.hero, facing, entity, range, arc)
    ));
    for (const entity of targets) {
      const outward = normalize(entity.x - this.hero.x, entity.z - this.hero.z);
      this.hitTarget(entity, config.multiplier, entity.kind === "mob" ? config.force : 0, outward);
    }
    if (targets.length >= 3) this.feed(`Широкий удар: поражено целей — ${targets.length}`, "gold");
    if (step === 2 && targets.length) this.camera.shake = Math.max(this.camera.shake, 0.22);
  }

  castWhirlwind() {
    if (!this.canCast("whirlwind")) return;
    this.spendSkill("whirlwind");
    this.hero.attackAnim = 0.65;
    this.hero.attackDuration = 0.65;
    this.hero.attackStep = 2;
    this.audio.play("skill");
    this.spawnRing(this.hero, "#a5e4dc", 4.5, 0.48);
    this.effects.push({ kind: "slash", direction: this.hero.facing, range: 4.5, arc: Math.PI * 2, step: 2, life: 0.45, maxLife: 0.45 });
    const hits = [...this.mobs, ...this.stones].filter((entity) => !entity.dead && !entity.falling && distance(this.hero, entity) <= 4.5);
    hits.forEach((entity) => {
      const direction = normalize(entity.x - this.hero.x, entity.z - this.hero.z);
      this.hitTarget(entity, 1.65, entity.kind === "mob" ? 11 : 0, direction);
    });
    if (!hits.length) this.feed("Вихрь клинка рассекает воздух");
  }

  castDash() {
    if (!this.canCast("dash")) return;
    this.spendSkill("dash");
    const input = this.inputDirection();
    const direction = input ? normalize(input.x, input.z) : { x: Math.sin(this.hero.facing), z: Math.cos(this.hero.facing) };
    this.hero.dashX = direction.x;
    this.hero.dashZ = direction.z;
    this.hero.dashTime = 0.28;
    this.hero.dashHit = new Set();
    this.hero.invulnerable = Math.max(this.hero.invulnerable, 0.5);
    this.hero.facing = Math.atan2(direction.x, direction.z);
    this.audio.play("skill");
    this.spawnRing(this.hero, "#e7c777", 1.6, 0.3);
  }

  castShout() {
    if (!this.canCast("shout")) return;
    this.spendSkill("shout");
    this.hero.shoutTime = 6;
    this.audio.play("skill");
    this.spawnRing(this.hero, "#e58655", 11, 0.85);
    this.toast("Боевой клич: мобы устремились к воину");
    for (const mob of this.mobs) {
      if (!mob.dead && distance(this.hero, mob) <= 11) {
        this.aggroGroup(mob);
        mob.provoked = 4;
        mob.wanderTarget = null;
      }
    }
  }

  canCast(name) {
    if (this.mode !== "playing" || this.hero.dashTime > 0) return false;
    if (this.cooldowns[name] > 0) return false;
    if (this.player.mp < SKILLS[name].mana) {
      this.toast("Недостаточно маны");
      return false;
    }
    return true;
  }

  spendSkill(name) {
    this.cooldowns[name] = SKILLS[name].cooldown;
    this.player.mp -= SKILLS[name].mana;
    this.updateUI();
  }

  hitTarget(target, multiplier, force, forcedDirection = null) {
    if (!target || target.dead || target.falling) return;
    this.setTarget(target);
    const direction = forcedDirection || normalize(target.x - this.hero.x, target.z - this.hero.z);
    const result = rollDamage({ attack: this.player.attack * (this.player.weaponDamage || 1), multiplier, defense: target.defense, critChance: this.player.critChance ?? 0.1 });
    target.hp -= result.amount;
    target.hitFlash = 0.13;
    const hitPosition = { x: target.x, y: target.kind === "stone" ? 1.25 : 1, z: target.z };
    this.showDamage(hitPosition, result.critical ? `${result.amount}!` : result.amount, result.critical ? "critical" : "normal");
    this.spawnHitParticles(hitPosition, target.kind === "stone" ? "#b57bdd" : result.critical ? "#ffc55c" : "#e0d8bd", result.critical ? 10 : 6, 4);
    this.camera.shake = Math.max(this.camera.shake, result.critical ? 0.25 : 0.1);
    if (target.kind === "mob") {
      this.aggroGroup(target);
      this.applyMobHitPhysics(target, direction, force, result.critical);
      this.audio.play("hit");
      if (target.hp <= 0) this.killMob(target, direction, force + (result.critical ? 4 : 0));
    } else {
      target.shake = result.critical ? 0.32 : 0.18;
      this.audio.play(target.hp <= 0 ? "stone" : "hit");
      if (target.hp > 0) this.maybeSpawnStoneWave(target);
      if (target.hp <= 0) this.killStone(target);
    }
    this.updateTargetUI();
  }

  killMob(mob, direction, force) {
    if (mob.dead) return;
    mob.dead = true;
    mob.ragdoll = true;
    mob.ragdollTime = 0;
    mob.stun = 0;
    mob.deathTime = 0;
    mob.opacity = 1;
    const impulse = force / mob.body.mass;
    mob.vx = direction.x * (3.5 + impulse * randomRange(0.7, 1.2)) + randomRange(-0.6, 0.6);
    mob.vz = direction.z * (3.5 + impulse * randomRange(0.7, 1.2)) + randomRange(-0.6, 0.6);
    mob.vy = 3.5 + impulse * randomRange(0.4, 0.75) + randomRange(0, 1);
    mob.spin = randomRange(-1, 1) * (3 + impulse * randomRange(0.6, 1.1));
    mob.body.tiltV += randomRange(-2, 2) * impulse;
    mob.body.limbs.forEach((limb) => { limb.v += randomRange(-4, 4) * impulse; });
    this.spawnDust({ x: mob.x, y: 0.2, z: mob.z }, 8);
    this.feed(mob.boss ? `Босс ${mob.name} повержен!` : `${mob.name} повержен`, "gold");
    const origin = { x: mob.x, y: 0.8, z: mob.z };
    rollLoot(mob.boss ? "stone" : "mob", mob.level).forEach((drop) => this.spawnLoot(origin, drop));
    this.grantExperience(mob.xp, { x: mob.x, y: 1.8, z: mob.z });
    this.quest.kills += 1;
    this.checkQuest();
    if (mob.group && mob.group.members.every((member) => member.dead)) mob.group.aggro = false;
    if (!mob.guardian) {
      this.respawns.push({
        time: 8 + Math.random() * 4,
        run: () => {
          const respawned = this.spawnMob(mob.homeX + randomRange(-1, 1), mob.homeZ + randomRange(-1, 1), mob.type, mob.level, mob.group, mob.boss, mob.slot);
          if (mob.group && mob.slot >= 0) mob.group.members[mob.slot] = respawned;
        },
      });
    }
    if (this.target === mob) this.clearTarget();
  }

  killStone(stone) {
    if (stone.dead) return;
    stone.dead = true;
    this.spawnRing(stone, "#b677e2", 5.5, 0.75);
    this.spawnHitParticles({ x: stone.x, y: 1, z: stone.z }, "#b57bdd", 20, 7);
    this.camera.shake = 0.65;
    this.feed(`${stone.name} разрушен`, "level");
    const origin = { x: stone.x, y: 1, z: stone.z };
    rollLoot("stone", stone.level).forEach((drop) => this.spawnLoot(origin, drop));
    this.grantExperience(stone.xp, { x: stone.x, y: 2, z: stone.z });
    this.quest.stones += 1;
    this.checkQuest();
    this.respawns.push({ time: randomRange(8, 20), run: () => this.respawnStone(stone) });
    if (this.target === stone) this.clearTarget();
  }

  respawnStone(stone) {
    const spot = this.pickStoneSpot(stone);
    const maxHp = 190 + spot.level * 65;
    Object.assign(stone, {
      x: spot.x,
      z: spot.z,
      y: randomRange(12, 18),
      level: spot.level,
      name: STONE_NAMES[spot.level] || "Камень метина",
      hp: maxHp,
      maxHp,
      defense: 2 + spot.level,
      xp: 100 + spot.level * 25,
      dead: false,
      hitFlash: 0,
      shake: 0,
      scale: 1,
      phase: Math.random() * 10,
      falling: true,
      fallSpeed: randomRange(1, 3),
      waveCount: 0,
      nextWaveAt: 0,
      maxWaves: 2 + Math.floor(spot.level / 2),
      guardians: [],
    });
  }

  grantExperience(amount, position) {
    const result = gainExperience(this.player, amount);
    this.showDamage(position, `+${result.xp} опыта`, "xp");
    if (result.levels > 0) {
      this.audio.play("level");
      this.spawnRing(this.hero, "#ffd76c", 5.5, 1.1);
      this.effects.push({ kind: "pillar", life: 1.2, maxLife: 1.2 });
      this.toast(`Новый уровень: ${this.player.level}!`);
      this.feed(`Получен ${this.player.level} уровень. Характеристики увеличены`, "level");
    }
    this.updateUI();
  }

  checkQuest() {
    if (!questComplete(this.quest)) return;
    const rewardGold = 400 + this.quest.stage * 100;
    const rewardXp = 130 + this.quest.stage * 50;
    this.player.gold += rewardGold;
    this.player.hpPotions += 2;
    this.feed(`Испытание выполнено: +${rewardGold} янг, +${rewardXp} опыта`, "level");
    this.toast(`Испытание ${this.quest.stage} выполнено!`);
    advanceQuest(this.quest);
    this.grantExperience(rewardXp, { x: this.hero.x, y: 2.4, z: this.hero.z });
    this.saveGame();
  }

  damagePlayer(rawAmount, source = null) {
    if (this.mode !== "playing" || this.hero.invulnerable > 0 || this.hero.dashTime > 0) return;
    const defense = this.player.defense + (this.hero.shoutTime > 0 ? 6 : 0);
    const amount = Math.max(1, Math.round(rawAmount - defense * 0.55));
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.hero.hurtFlash = 0.25;
    this.camera.shake = Math.max(this.camera.shake, 0.25);
    this.showDamage({ x: this.hero.x, y: 2.2, z: this.hero.z }, `-${amount}`, "player");
    this.audio.play("hurt");
    const away = source
      ? normalize(this.hero.x - source.x, this.hero.z - source.z)
      : { x: -Math.sin(this.hero.facing), z: -Math.cos(this.hero.facing) };
    if (this.player.hp <= 0) {
      this.playerDied(away);
    } else {
      this.hero.vx += away.x * 3.4;
      this.hero.vz += away.z * 3.4;
      this.hero.hitStun = Math.max(this.hero.hitStun, 0.14);
    }
    this.updateUI();
  }

  playerDied(direction = { x: 0, z: -1 }) {
    this.mode = "ragdoll";
    this.autoEngage = false;
    this.actions.length = 0;
    this.moveTarget = null;
    this.pickupTarget = null;
    const hero = this.hero;
    hero.ragdoll = true;
    hero.ragdollTime = 0;
    hero.rotation = 0;
    hero.spin = randomRange(-7, 7);
    hero.vy = 6.2;
    hero.vx = direction.x * 7.5;
    hero.vz = direction.z * 7.5;
    hero.y = 0.05;
    hero.hitStun = 0;
    hero.attackAnim = 0;
    const loss = Math.min(this.player.gold, Math.floor(this.player.gold * 0.05));
    this.player.gold -= loss;
    this.deathLoss = loss;
    this.deathOverlayShown = false;
    this.ui["death-screen"].classList.add("hidden");
    this.ui["death-screen"].querySelector("p").textContent = `Потеряно ${loss} янг. Герой возродится в лагере с полным здоровьем.`;
    this.saveGame();
  }

  updateRagdoll(dt) {
    const hero = this.hero;
    this.elapsed += dt;
    hero.ragdollTime += dt;
    hero.vy -= 16 * dt;
    hero.x += hero.vx * dt;
    hero.z += hero.vz * dt;
    hero.y += hero.vy * dt;
    hero.rotation += hero.spin * dt;
    this.resolveWorldCollision(hero, 0.45);
    if (hero.y < 0) {
      hero.y = 0;
      if (Math.abs(hero.vy) > 2) {
        hero.vy = -hero.vy * 0.32;
        hero.vx *= 0.66;
        hero.vz *= 0.66;
        hero.spin *= 0.65;
        this.spawnDust({ x: hero.x, y: 0.1, z: hero.z }, 4);
      } else {
        hero.vy = 0;
        hero.vx *= Math.exp(-5 * dt);
        hero.vz *= Math.exp(-5 * dt);
        hero.spin *= Math.exp(-5 * dt);
      }
    }
    this.updateMobs(dt);
    this.updateStones(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.uiTimer -= dt;
    if (this.uiTimer <= 0) {
      this.uiTimer = 0.1;
      this.updateUI();
      this.updateMinimap();
    }
    if (hero.ragdollTime > 1 && !this.deathOverlayShown) {
      this.deathOverlayShown = true;
      this.mode = "dead";
      this.ui["death-screen"].classList.remove("hidden");
    }
  }

  respawn() {
    this.player.hp = this.player.maxHp;
    this.player.mp = this.player.maxMp;
    Object.assign(this.hero, {
      x: 0, z: 0, y: 0, vx: 0, vy: 0, vz: 0, invulnerable: 2, dashTime: 0,
      attackAnim: 0, hurtFlash: 0, hitStun: 0, ragdoll: false, ragdollTime: 0,
      rotation: 0, spin: 0, combo: 0, comboWindow: 0,
    });
    for (const mob of this.mobs) {
      if (!mob.dead && distance(this.hero, mob) < 12) {
        mob.aggro = false;
        mob.hp = mob.maxHp;
      }
    }
    this.clearTarget();
    this.ui["death-screen"].classList.add("hidden");
    this.mode = "playing";
    this.updateUI();
  }

  usePotion(type) {
    if (this.mode !== "playing") return;
    if (type === "hp") {
      if (this.player.hpPotions <= 0) return this.toast("Красные зелья закончились");
      if (this.player.hp >= this.player.maxHp) return this.toast("Здоровье уже полное");
      this.player.hpPotions -= 1;
      const healing = Math.round(this.player.maxHp * 0.48);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + healing);
      this.showDamage({ x: this.hero.x, y: 2.2, z: this.hero.z }, `+${healing}`, "heal");
    } else {
      if (this.player.mpPotions <= 0) return this.toast("Синие зелья закончились");
      if (this.player.mp >= this.player.maxMp) return this.toast("Мана уже полная");
      this.player.mpPotions -= 1;
      const restored = Math.round(this.player.maxMp * 0.55);
      this.player.mp = Math.min(this.player.maxMp, this.player.mp + restored);
      this.showDamage({ x: this.hero.x, y: 2.2, z: this.hero.z }, `+${restored} MP`, "xp");
    }
    this.audio.play("potion");
    this.updateUI();
  }

  spawnLoot(origin, descriptor) {
    this.loot.push({
      id: this.nextId++, kind: "loot", descriptor, x: origin.x, y: origin.y, z: origin.z,
      vx: randomRange(-2.4, 2.4), vy: randomRange(3.2, 5.4), vz: randomRange(-2.4, 2.4),
      grounded: false, age: 0, ttl: LOOT_LIFETIME, opacity: 1, pickupDelay: 0.8, blocked: false, phase: Math.random() * Math.PI * 2,
    });
  }

  pickupNearby() {
    const nearby = this.loot.filter((item) => distance(this.hero, item) <= 4.5);
    if (!nearby.length) return this.toast("Рядом нет добычи");
    nearby.forEach((item) => { item.blocked = false; this.pickupLoot(item); });
  }

  pickupLoot(item) {
    const index = this.loot.indexOf(item);
    if (index < 0) return false;
    const drop = item.descriptor;
    if (drop.kind === "gear" && this.inventory.length >= INVENTORY_SIZE) {
      if (!item.blocked) this.toast("Сумка полна — освободите место");
      item.blocked = true;
      return false;
    }
    if (drop.kind === "gold") {
      this.player.gold += drop.amount;
      this.feed(`+${drop.amount} янг`, "gold");
      this.audio.play("coin");
    } else if (drop.kind === "hpPotion") {
      this.player.hpPotions += drop.amount;
      this.feed(`Красное зелье ×${drop.amount}`);
      this.audio.play("loot");
    } else if (drop.kind === "mpPotion") {
      this.player.mpPotions += drop.amount;
      this.feed(`Синее зелье ×${drop.amount}`);
      this.audio.play("loot");
    } else if (drop.kind === "gear") {
      this.inventory.push(drop.gear);
      this.feed(`Получено: ${this.itemLabel(drop.gear)}`, drop.gear.rarity >= 2 ? "level" : "gold");
      this.toast(`${this.itemLabel(drop.gear)} — ${this.bonusDescription(drop.gear)}`);
      this.audio.play("loot");
      this.renderInventory();
    }
    this.loot.splice(index, 1);
    this.updateUI();
    return true;
  }

  itemLabel(item) {
    if (!item) return "";
    return item.plus > 0 ? `${item.name} +${item.plus}` : item.name;
  }

  bonusDescription(item) {
    if (!item) return "";
    const parts = [];
    if (item.type === "weapon") parts.push(WEAPON_CLASSES[item.weaponClass]?.name || "Меч");
    if (item.type === "armor") parts.push(ARMOR_TYPES[item.armorType]?.name || "Доспех");
    if (item.attack) parts.push(`+${item.attack} к атаке`);
    if (item.defense) parts.push(`+${item.defense} к защите`);
    if (item.hp) parts.push(`+${item.hp} к здоровью`);
    const labels = { attack: "атака", defense: "защита", maxHp: "здоровье", crit: "крит", attackSpeed: "скорость атаки", moveSpeed: "скорость" };
    for (const bonus of item.bonuses || []) parts.push(`+${bonus.value} ${labels[bonus.type] || bonus.type}`);
    return parts.join(" · ");
  }

  equipItem(id) {
    const index = this.inventory.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    const item = this.inventory[index];
    if (!EQUIPMENT_SLOTS.includes(item.type)) return;
    if (this.player.level < (item.requiredLevel || 1)) {
      this.toast(`Нужен ${item.requiredLevel} уровень для «${this.itemLabel(item)}»`);
      return;
    }
    const slot = item.type;
    const old = this.player.equipment[slot];
    const oldMaxHp = this.player.maxHp;
    this.inventory.splice(index, 1);
    this.player.equipment[slot] = item;
    if (old) this.inventory.push(old);
    recalculateStats(this.player);
    this.player.hp += Math.max(0, this.player.maxHp - oldMaxHp);
    this.toast(`Экипировано: ${this.itemLabel(item)}`);
    this.audio.play("loot");
    this.renderInventory();
    this.updateUI();
    this.saveGame();
  }

  unequipItem(slot) {
    const item = this.player.equipment?.[slot];
    if (!item) return;
    if (this.inventory.length >= INVENTORY_SIZE) {
      this.toast("Сумка полна — освободите слот");
      return;
    }
    this.player.equipment[slot] = null;
    this.inventory.push(item);
    recalculateStats(this.player);
    this.toast(`Снято: ${this.itemLabel(item)}`);
    this.renderInventory();
    this.updateUI();
    this.saveGame();
  }

  discardItem(id) {
    const index = this.inventory.findIndex((entry) => entry.id === id);
    if (index < 0) return;
    const item = this.inventory[index];
    if (!confirm(`Выбросить предмет «${this.itemLabel(item)}»?`)) return;
    this.inventory.splice(index, 1);
    const facing = this.hero.facing;
    const origin = {
      x: this.hero.x + Math.sin(facing) * 0.9,
      y: 0.8,
      z: this.hero.z + Math.cos(facing) * 0.9,
    };
    this.spawnLoot(origin, { kind: "gear", gear: item });
    const dropped = this.loot[this.loot.length - 1];
    dropped.vx = Math.sin(facing) * randomRange(1.2, 2);
    dropped.vz = Math.cos(facing) * randomRange(1.2, 2);
    dropped.vy = randomRange(2.6, 3.6);
    dropped.pickupDelay = 1.5;
    dropped.noAutoPickup = true;
    this.spawnRing(origin, "#d8b56d", 0.8, 0.3);
    this.toast(`Предмет выброшен: ${this.itemLabel(item)}. Он исчезнет через минуту`);
    this.renderInventory();
    this.updateUI();
    this.saveGame();
  }

  inputDirection() {
    const x = (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) - (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    const z = (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) - (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0);
    return x || z ? { x, z } : null;
  }

  updatePlayer(dt) {
    const hero = this.hero;
    hero.attackCooldown = Math.max(0, hero.attackCooldown - dt);
    hero.attackAnim = Math.max(0, hero.attackAnim - dt);
    hero.invulnerable = Math.max(0, hero.invulnerable - dt);
    hero.shoutTime = Math.max(0, hero.shoutTime - dt);
    hero.hitStun = Math.max(0, hero.hitStun - dt);
    hero.comboWindow = Math.max(0, hero.comboWindow - dt);
    if (hero.comboWindow <= 0) hero.combo = 0;
    this.player.mp = Math.min(this.player.maxMp, this.player.mp + dt * 2.3);

    if (hero.hitStun > 0 && hero.dashTime <= 0) {
      hero.x += hero.vx * dt;
      hero.z += hero.vz * dt;
      hero.vx *= Math.exp(-7 * dt);
      hero.vz *= Math.exp(-7 * dt);
      this.resolveWorldCollision(hero, 0.55);
    } else if (hero.dashTime > 0) {
      hero.dashTime -= dt;
      hero.x += hero.dashX * 18 * dt;
      hero.z += hero.dashZ * 18 * dt;
      this.resolveWorldCollision(hero, 0.55);
      if (Math.random() < 0.7) this.effects.push({ kind: "ghost", x: hero.x, z: hero.z, facing: hero.facing, life: 0.22, maxLife: 0.22 });
      for (const entity of [...this.mobs, ...this.stones]) {
        if (entity.dead || entity.falling || hero.dashHit.has(entity.id)) continue;
        if (distance(hero, entity) < 2) {
          hero.dashHit.add(entity.id);
          this.hitTarget(entity, 1.3, entity.kind === "mob" ? 6 : 0, { x: hero.dashX, z: hero.dashZ });
        }
      }
    } else {
      const input = this.inputDirection();
      let desiredX = 0;
      let desiredZ = 0;
      if (input) {
        const direction = normalize(input.x, input.z);
        desiredX = direction.x;
        desiredZ = direction.z;
        this.moveTarget = null;
        this.pickupTarget = null;
        this.autoEngage = false;
      } else if (this.pickupTarget) {
        if (!this.loot.includes(this.pickupTarget)) this.pickupTarget = null;
        else {
          const dx = this.pickupTarget.x - hero.x;
          const dz = this.pickupTarget.z - hero.z;
          if (Math.hypot(dx, dz) < 1.25) {
            this.pickupLoot(this.pickupTarget);
            this.pickupTarget = null;
          } else {
            const direction = normalize(dx, dz);
            desiredX = direction.x;
            desiredZ = direction.z;
          }
        }
      } else if (this.moveTarget) {
        const dx = this.moveTarget.x - hero.x;
        const dz = this.moveTarget.z - hero.z;
        if (Math.hypot(dx, dz) > 0.3) {
          const direction = normalize(dx, dz);
          desiredX = direction.x;
          desiredZ = direction.z;
        } else this.moveTarget = null;
      }
      const responsiveness = 1 - Math.exp(-12 * dt);
      hero.vx += (desiredX * this.player.speed - hero.vx) * responsiveness;
      hero.vz += (desiredZ * this.player.speed - hero.vz) * responsiveness;
      hero.x += hero.vx * dt;
      hero.z += hero.vz * dt;
      this.resolveWorldCollision(hero, 0.55);
      if (Math.hypot(desiredX, desiredZ) > 0.01) hero.facing = Math.atan2(desiredX, desiredZ);
    }
    hero.walkPhase += Math.hypot(hero.vx, hero.vz) * dt * 1.6;
    if (this.keys.has("Space") && hero.attackCooldown <= 0 && hero.hitStun <= 0) this.basicAttack();
  }

  faceEntity(entity) {
    this.hero.facing = Math.atan2(entity.x - this.hero.x, entity.z - this.hero.z);
  }

  resolveWorldCollision(entity, radius) {
    const centerDistance = Math.hypot(entity.x, entity.z);
    if (centerDistance > 40.5) {
      entity.x *= 40.5 / centerDistance;
      entity.z *= 40.5 / centerDistance;
    }
    for (const obstacle of this.world.obstacles) {
      const dx = entity.x - obstacle.x;
      const dz = entity.z - obstacle.z;
      const current = Math.hypot(dx, dz);
      const minimum = radius + obstacle.r;
      if (current < minimum) {
        const nx = current > 0.001 ? dx / current : 1;
        const nz = current > 0.001 ? dz / current : 0;
        entity.x = obstacle.x + nx * minimum;
        entity.z = obstacle.z + nz * minimum;
      }
    }
    for (const stone of this.stones) {
      if (stone.dead) continue;
      const dx = entity.x - stone.x;
      const dz = entity.z - stone.z;
      const current = Math.hypot(dx, dz);
      const minimum = radius + 0.82;
      if (current < minimum) {
        const nx = current > 0.001 ? dx / current : 1;
        const nz = current > 0.001 ? dz / current : 0;
        entity.x = stone.x + nx * minimum;
        entity.z = stone.z + nz * minimum;
      }
    }
  }

  updateMobs(dt) {
    for (const mob of [...this.mobs]) {
      if (mob.dead) {
        this.updateDeadMob(mob, dt);
        continue;
      }
      mob.attackCooldown -= dt;
      mob.attackAnim = Math.max(0, mob.attackAnim - dt);
      mob.provoked = Math.max(0, mob.provoked - dt);
      mob.hitFlash = Math.max(0, mob.hitFlash - dt);
      mob.hitReact = Math.max(0, mob.hitReact - dt);
      if (mob.ragdoll) {
        this.updateMobRagdoll(mob, dt);
        continue;
      }
      if (mob.stun > 0) {
        mob.stun -= dt;
        mob.x += mob.kx * dt;
        mob.z += mob.kz * dt;
        mob.kx *= Math.exp(-8 * dt);
        mob.kz *= Math.exp(-8 * dt);
        this.resolveWorldCollision(mob, 0.45);
      } else {
        const dx = this.hero.x - mob.x;
        const dz = this.hero.z - mob.z;
        const currentDistance = Math.hypot(dx, dz);
        if (mob.aggressive && currentDistance < mob.aggroRange) this.aggroGroup(mob);
        if (mob.aggro && currentDistance > 28) {
          mob.aggro = false;
          mob.hp = mob.maxHp;
          mob.wanderTarget = { x: mob.homeX, z: mob.homeZ };
          if (mob.group && !mob.group.members.some((member) => member && !member.dead && member.aggro)) mob.group.aggro = false;
        }
        if (mob.aggro) {
          if (currentDistance > mob.attackRange) {
            const direction = normalize(dx, dz);
            let sx = 0;
            let sz = 0;
            for (const other of this.mobs) {
              if (other === mob || other.dead) continue;
              const d = distance(mob, other);
              if (d > 0.01 && d < 1.25) {
                const away = normalize(mob.x - other.x, mob.z - other.z);
                sx += away.x * (1.25 - d) * 1.8;
                sz += away.z * (1.25 - d) * 1.8;
              }
            }
            const move = normalize(direction.x + sx, direction.z + sz);
            mob.x += move.x * mob.speed * (mob.provoked > 0 ? 1.28 : 1) * dt;
            mob.z += move.z * mob.speed * (mob.provoked > 0 ? 1.28 : 1) * dt;
            mob.facing = Math.atan2(move.x, move.z);
          } else if (mob.attackCooldown <= 0) {
            mob.attackCooldown = (mob.shape === "wolf" || mob.shape === "dog" || mob.shape === "tiger") ? 1 : 1.3;
            mob.attackAnim = 0.35;
            mob.facing = Math.atan2(dx, dz);
            this.damagePlayer(mob.damage * randomRange(0.85, 1.15), mob);
          }
        } else {
          mob.wanderTimer -= dt;
          if (mob.wanderTimer <= 0) {
            mob.wanderTimer = randomRange(2, 5);
            mob.wanderTarget = Math.random() < 0.4 ? null : { x: mob.homeX + randomRange(-3, 3), z: mob.homeZ + randomRange(-3, 3) };
          }
          if (mob.wanderTarget) {
            const wx = mob.wanderTarget.x - mob.x;
            const wz = mob.wanderTarget.z - mob.z;
            if (Math.hypot(wx, wz) < 0.25) mob.wanderTarget = null;
            else {
              const direction = normalize(wx, wz);
              mob.x += direction.x * mob.speed * 0.28 * dt;
              mob.z += direction.z * mob.speed * 0.28 * dt;
              mob.facing = angleLerp(mob.facing || 0, Math.atan2(direction.x, direction.z), 0.08);
            }
          }
        }
      }
      this.updateMobBody(mob, dt);
    }
  }

  updateDeadMob(mob, dt) {
    mob.deathTime += dt;
    this.updateRagdollLimbs(mob, dt);
    mob.vy -= 16 * dt;
    mob.x += mob.vx * dt;
    mob.z += mob.vz * dt;
    mob.y += mob.vy * dt;
    mob.rotation += mob.spin * dt;
    if (mob.y < 0) {
      mob.y = 0;
      if (Math.abs(mob.vy) > 2) {
        mob.vy = -mob.vy * mob.body.restitution;
        mob.vx *= 0.66;
        mob.vz *= 0.66;
        mob.spin *= 0.65;
        this.spawnDust({ x: mob.x, y: 0.1, z: mob.z }, 3);
      } else {
        mob.vy = 0;
        mob.vx *= Math.exp(-5 * dt);
        mob.vz *= Math.exp(-5 * dt);
        mob.spin *= Math.exp(-5 * dt);
      }
    }
    if (mob.deathTime > 2.15) mob.opacity = clamp(1 - (mob.deathTime - 2.15) / 1.15, 0, 1);
    if (mob.deathTime > 3.3) this.mobs.splice(this.mobs.indexOf(mob), 1);
  }

  updateStones(dt) {
    for (const stone of this.stones) {
      if (stone.dead) continue;
      stone.hitFlash = Math.max(0, stone.hitFlash - dt);
      stone.shake = Math.max(0, stone.shake - dt);
      if (stone.falling) {
        stone.fallSpeed += 24 * dt;
        stone.y -= stone.fallSpeed * dt;
        if (stone.y <= 0) {
          stone.y = 0;
          stone.falling = false;
          stone.scale = 0.7;
          this.spawnRing(stone, "#b677e2", 4.5, 0.65);
          this.spawnHitParticles({ x: stone.x, y: 0.5, z: stone.z }, "#b57bdd", 14, 5);
          this.camera.shake = Math.max(this.camera.shake, 0.45);
          this.audio.play("stone");
        }
      } else if (stone.scale < 1) {
        stone.scale = Math.min(1, stone.scale + dt * 1.4);
      }
    }
  }

  updateLoot(dt) {
    for (const item of [...this.loot]) {
      item.age += dt;
      item.ttl -= dt;
      if (item.ttl <= 0) {
        const index = this.loot.indexOf(item);
        if (index >= 0) this.loot.splice(index, 1);
        continue;
      }
      item.opacity = item.ttl < LOOT_FADE_DURATION ? clamp(item.ttl / LOOT_FADE_DURATION, 0, 1) : 1;
      item.pickupDelay = Math.max(0, (item.pickupDelay || 0) - dt);
      if (!item.grounded) {
        item.vy -= 12 * dt;
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        item.z += item.vz * dt;
        if (item.y <= 0) {
          item.y = 0;
          if (Math.abs(item.vy) > 1.2) item.vy = -item.vy * 0.35;
          else item.vy = 0;
          item.vx *= 0.55;
          item.vz *= 0.55;
          if (Math.abs(item.vy) < 0.2 && Math.hypot(item.vx, item.vz) < 0.2) item.grounded = true;
        }
      } else item.y = 0.04 + Math.sin(this.elapsed * 3 + item.phase) * 0.035;
      if (item.age > 0.65 && item.pickupDelay <= 0 && !item.noAutoPickup && distance(this.hero, item) < 1.25 && !item.blocked) this.pickupLoot(item);
    }
  }

  updateRespawns(dt) {
    for (let i = this.respawns.length - 1; i >= 0; i -= 1) {
      this.respawns[i].time -= dt;
      if (this.respawns[i].time <= 0) {
        const action = this.respawns[i].run;
        this.respawns.splice(i, 1);
        action();
      }
    }
  }

  updateActions(dt) {
    for (let i = this.actions.length - 1; i >= 0; i -= 1) {
      this.actions[i].time -= dt;
      if (this.actions[i].time <= 0) {
        const action = this.actions[i].run;
        this.actions.splice(i, 1);
        action();
      }
    }
  }

  spawnRing(position, color, radius = 3, duration = 0.5) {
    this.effects.push({ kind: "ring", x: position.x, z: position.z, color, radius, life: duration, maxLife: duration });
  }

  spawnHitParticles(position, color, count = 6, force = 4) {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length > 240) break;
      const direction = normalize(randomRange(-1, 1), randomRange(-0.4, 1));
      const speed = randomRange(force * 0.35, force);
      this.particles.push({
        x: position.x, y: position.y, z: position.z,
        vx: direction.x * speed,
        vy: randomRange(0.5, 3.4),
        vz: direction.z * speed,
        color, size: randomRange(0.035, 0.1), life: randomRange(0.35, 0.75), maxLife: 0.75,
      });
    }
  }

  spawnDust(position, count = 5) {
    this.spawnHitParticles(position, "#b29b72", count, 2.4);
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      this.effects[i].life -= dt;
      if (this.effects[i].life <= 0) this.effects.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const particle = this.particles[i];
      particle.life -= dt;
      particle.vy -= 8 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      if (particle.y < 0) { particle.y = 0; particle.vy *= -0.25; }
      if (particle.life <= 0) this.particles.splice(i, 1);
    }
  }

  updateCamera(dt) {
    this.camera.x += (this.hero.x - this.camera.x) * (1 - Math.exp(-5 * dt));
    this.camera.z += (this.hero.z - this.camera.z) * (1 - Math.exp(-5 * dt));
    this.view.scale = this.camera.zoom;
    this.camera.shake = Math.max(0, this.camera.shake - dt * 1.8);
    this.camera.renderX = this.camera.x + randomRange(-1, 1) * this.camera.shake * 0.12;
    this.camera.renderZ = this.camera.z + randomRange(-1, 1) * this.camera.shake * 0.12;
  }

  showDamage(position, text, type = "normal") {
    const projected = this.worldToScreen(position.x, position.y, position.z);
    const element = document.createElement("div");
    element.className = `damage-number ${type}`;
    element.textContent = text;
    element.style.left = `${projected.x + randomRange(-15, 15)}px`;
    element.style.top = `${projected.y}px`;
    this.ui["damage-layer"].appendChild(element);
    setTimeout(() => element.remove(), 900);
  }

  toast(message) {
    const element = document.createElement("div");
    element.className = "toast";
    element.textContent = message;
    this.ui["toast-container"].appendChild(element);
    setTimeout(() => element.remove(), 2900);
  }

  feed(message, type = "") {
    const element = document.createElement("div");
    element.className = `feed-item ${type}`;
    element.textContent = message;
    this.ui["combat-feed"].prepend(element);
    while (this.ui["combat-feed"].children.length > 6) this.ui["combat-feed"].lastChild.remove();
    setTimeout(() => element.remove(), 4100);
  }

  updateTargetUI() {
    if (!this.target || this.target.dead) {
      this.ui["target-frame"].classList.add("hidden");
      return;
    }
    this.ui["target-frame"].classList.remove("hidden");
    this.ui["target-type"].textContent = this.target.kind === "stone" ? "Камень метина" : this.target.boss ? "Босс" : "Противник";
    this.ui["target-name"].textContent = this.target.name;
    this.ui["target-level"].textContent = `${this.target.level} ур.`;
    this.ui["target-hp-fill"].style.width = `${clamp(this.target.hp / this.target.maxHp * 100, 0, 100)}%`;
    this.ui["target-hp-text"].textContent = `${Math.max(0, Math.ceil(this.target.hp))} / ${this.target.maxHp}`;
  }

  updateUI() {
    const player = this.player;
    this.ui["hp-fill"].style.width = `${clamp(player.hp / player.maxHp * 100, 0, 100)}%`;
    this.ui["hp-text"].textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    this.ui["mp-fill"].style.width = `${clamp(player.mp / player.maxMp * 100, 0, 100)}%`;
    this.ui["mp-text"].textContent = `${Math.floor(player.mp)} / ${player.maxMp}`;
    this.ui["player-level"].textContent = `${player.level} уровень`;
    this.ui["attack-stat"].textContent = Math.round(player.attack);
    this.ui["defense-stat"].textContent = Math.round(player.defense + (this.hero?.shoutTime > 0 ? 6 : 0));
    this.ui["gold-stat"].textContent = player.gold.toLocaleString("ru-RU");
    this.ui["hp-potions"].textContent = player.hpPotions;
    this.ui["mp-potions"].textContent = player.mpPotions;
    const needed = xpToNext(player.level);
    this.ui["xp-fill"].style.width = `${clamp(player.xp / needed * 100, 0, 100)}%`;
    this.ui["xp-text"].textContent = `Опыт ${player.xp} / ${needed}`;
    this.ui["quest-stage"].textContent = roman[this.quest.stage - 1] || this.quest.stage;
    this.ui["quest-kills"].textContent = `${Math.min(this.quest.kills, this.quest.killGoal)} / ${this.quest.killGoal}`;
    this.ui["quest-stones"].textContent = `${Math.min(this.quest.stones, this.quest.stoneGoal)} / ${this.quest.stoneGoal}`;
    this.ui["quest-reward"].textContent = `Награда: ${130 + this.quest.stage * 50} опыта и ${400 + this.quest.stage * 100} янг`;
    this.ui["inventory-badge"].textContent = this.inventory.length;
    this.ui["inventory-count"].textContent = `${this.inventory.length} / ${INVENTORY_SIZE}`;
    const nearLoot = this.loot.some((item) => distance(this.hero, item) < 4.5);
    this.ui["pickup-hint"].classList.toggle("hidden", !nearLoot || this.mode !== "playing");
    document.querySelectorAll(".skill").forEach((button) => {
      const name = button.dataset.skill;
      const remaining = name === "attack" ? this.hero.attackCooldown : this.cooldowns[name];
      const maxCooldown = name === "attack" ? MELEE_COMBO[this.hero.attackStep].cooldown / (this.player.weaponSpeed || 1) : SKILLS[name].cooldown;
      const cooldown = button.querySelector(".cooldown");
      cooldown.textContent = remaining > 0 ? Math.ceil(remaining) : "";
      cooldown.style.setProperty("--remaining", `${clamp(remaining / maxCooldown * 100, 0, 100)}%`);
      button.classList.toggle("no-mana", this.player.mp < SKILLS[name].mana);
    });
    this.updateTargetUI();
  }

  renderInventory() {
    const emptyNames = { weapon: "Меч рекрута", helmet: "Пусто", armor: "Пусто", greaves: "Пусто" };
    for (const slot of EQUIPMENT_SLOTS) {
      const item = this.player.equipment?.[slot];
      const nameNode = this.ui[`equipment-${slot}-name`];
      const bonusNode = this.ui[`equipment-${slot}-bonus`];
      if (item) {
        nameNode.textContent = this.itemLabel(item);
        bonusNode.textContent = this.bonusDescription(item) || `+${item.bonus}`;
      } else {
        nameNode.textContent = emptyNames[slot];
        bonusNode.textContent = slot === "weapon" ? `+${this.player.weaponLevel * 6} к атаке` : "Нет бонуса";
      }
    }
    this.ui["inventory-grid"].replaceChildren();
    for (let i = 0; i < INVENTORY_SIZE; i += 1) {
      const item = this.inventory[i];
      const button = document.createElement("button");
      button.type = "button";
      if (item) {
        const locked = this.player.level < (item.requiredLevel || 1);
        button.className = `inventory-item rarity-${item.rarity}${locked ? " locked" : ""}`;
        button.dataset.itemId = item.id;
        const icon = document.createElement("span");
        icon.className = "item-icon";
        icon.textContent = item.type === "weapon"
          ? item.weaponClass === "saber" ? "🗡" : item.weaponClass === "axe" ? "🪓" : "⚔"
          : item.type === "helmet" ? "⛑" : item.type === "greaves" ? "🥾" : item.armorType === "chainmail" ? "⛓" : "⬟";
        const name = document.createElement("span");
        name.className = "item-name";
        name.textContent = this.itemLabel(item);
        const bonus = document.createElement("span");
        bonus.className = "item-bonus";
        bonus.textContent = item.plus > 0 ? `+${item.plus}` : `+${item.bonus}`;
        const level = document.createElement("span");
        level.className = "item-level";
        level.textContent = `${item.requiredLevel || 1} ур.`;
        button.append(icon, name, bonus, level);
        button.title = `${this.itemLabel(item)} · ${this.bonusDescription(item)} · Требуется ${item.requiredLevel || 1} ур. ЛКМ — надеть, ПКМ — выбросить`;
      } else {
        button.className = "inventory-item empty";
        button.tabIndex = -1;
      }
      this.ui["inventory-grid"].appendChild(button);
    }
    this.ui["inventory-count"].textContent = `${this.inventory.length} / ${INVENTORY_SIZE}`;
    this.ui["inventory-badge"].textContent = this.inventory.length;
  }

  updateMinimap() {
    const canvas = this.ui.minimap;
    const ctx = canvas.getContext("2d");
    const size = canvas.width;
    const scale = size / 88;
    const point = (x, z) => [size / 2 + x * scale, size / 2 + z * scale];
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#263a2c";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(190,177,131,.16)";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(...point(-35, 23)); ctx.quadraticCurveTo(...point(0, 0), ...point(32, -22)); ctx.stroke();
    ctx.strokeStyle = "rgba(210,190,130,.1)";
    ctx.lineWidth = 1;
    for (let r = 15; r < 45; r += 15) { ctx.beginPath(); ctx.arc(size / 2, size / 2, r * scale, 0, Math.PI * 2); ctx.stroke(); }
    for (const hill of this.world.hills) {
      const [x, y] = point(hill.x, hill.z);
      ctx.fillStyle = "rgba(176,160,103,.12)";
      ctx.beginPath(); ctx.arc(x, y, hill.rx * scale, 0, Math.PI * 2); ctx.fill();
    }
    for (const pond of this.world.ponds) {
      const [x, y] = point(pond.x, pond.z);
      ctx.fillStyle = "rgba(71,126,137,.55)";
      ctx.beginPath(); ctx.arc(x, y, pond.r * scale, 0, Math.PI * 2); ctx.fill();
    }
    for (const mob of this.mobs) {
      if (mob.dead) continue;
      const [x, y] = point(mob.x, mob.z);
      ctx.fillStyle = mob.aggro ? "#ff765e" : "#b94e43";
      ctx.beginPath(); ctx.arc(x, y, mob.aggro ? 2.6 : 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#e6c35f";
    for (const item of this.loot) {
      const [x, y] = point(item.x, item.z);
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
    const [px, py] = point(this.hero.x, this.hero.z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.PI - this.hero.facing);
    ctx.fillStyle = "#f4e6ba";
    ctx.strokeStyle = "#4c3b20";
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4, 5); ctx.lineTo(0, 3); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawGround() {
    const ctx = this.ctx;
    const scale = this.view.scale;
    ctx.fillStyle = "#24372b";
    ctx.fillRect(0, 0, this.view.w, this.view.h);
    ctx.save();
    ctx.setTransform(
      scale * (this.canvas.width / this.view.w), 0, 0,
      scale * 0.62 * (this.canvas.height / this.view.h),
      this.view.w / 2 * (this.canvas.width / this.view.w) - this.camera.renderX * scale * (this.canvas.width / this.view.w),
      this.view.h * 0.55 * (this.canvas.height / this.view.h) - this.camera.renderZ * scale * 0.62 * (this.canvas.height / this.view.h),
    );
    ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = "#617650"; ctx.fillRect(-42, -42, 84, 84);
    for (const hill of this.world.hills) {
      ctx.save();
      ctx.translate(hill.x, hill.z);
      ctx.scale(1, hill.rz / hill.rx);
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, hill.rx);
      gradient.addColorStop(0, hill.tone > 0.5 ? "rgba(164,151,96,.28)" : "rgba(118,139,82,.3)");
      gradient.addColorStop(0.72, "rgba(76,99,59,.18)");
      gradient.addColorStop(1, "rgba(48,73,44,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath(); ctx.arc(0, 0, hill.rx, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(63,83,49,.18)";
      ctx.lineWidth = 0.12;
      ctx.beginPath(); ctx.arc(0, 0, hill.rx * 0.68, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    for (const pond of this.world.ponds) {
      const water = ctx.createRadialGradient(pond.x - pond.r * 0.25, pond.z - pond.r * 0.25, 0, pond.x, pond.z, pond.r);
      water.addColorStop(0, "rgba(91,139,145,.78)");
      water.addColorStop(1, "rgba(34,75,82,.82)");
      ctx.fillStyle = water;
      ctx.beginPath(); ctx.ellipse(pond.x, pond.z, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(165,190,155,.28)";
      ctx.lineWidth = 0.16;
      ctx.beginPath(); ctx.ellipse(pond.x, pond.z, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2); ctx.stroke();
    }
    for (const path of this.world.paths) {
      ctx.strokeStyle = "rgba(139,120,79,.42)";
      ctx.lineWidth = 2.7;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(path[0].x, path[0].z); ctx.quadraticCurveTo(path[1].x, path[1].z, path[2].x, path[2].z); ctx.stroke();
      ctx.strokeStyle = "rgba(173,151,96,.16)";
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(path[0].x, path[0].z + 0.5); ctx.quadraticCurveTo(path[1].x, path[1].z + 0.5, path[2].x, path[2].z + 0.5); ctx.stroke();
    }
    for (const patch of this.world.patches) {
      ctx.fillStyle = patch.hue > 0.5 ? "rgba(153,139,87,.13)" : "rgba(40,78,44,.12)";
      ctx.beginPath(); ctx.arc(patch.x, patch.z, patch.r, 0, Math.PI * 2); ctx.fill();
    }
    for (const grass of this.world.grass) {
      ctx.strokeStyle = "rgba(38,75,38,.48)";
      ctx.lineWidth = 0.045;
      ctx.beginPath(); ctx.moveTo(grass.x, grass.z); ctx.lineTo(grass.x + grass.lean, grass.z - grass.h); ctx.stroke();
    }
    ellipse(ctx, 0, 0, 3.4, 3.4, "rgba(190,169,112,.15)");
    ctx.strokeStyle = "rgba(220,190,110,.22)";
    ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, Math.PI * 2); ctx.stroke();
    if (this.target && !this.target.dead) {
      ctx.strokeStyle = this.target.kind === "stone" ? "rgba(196,125,232,.9)" : "rgba(236,91,69,.9)";
      ctx.lineWidth = 0.09;
      ctx.beginPath(); ctx.arc(this.target.x, this.target.z, (this.target.kind === "stone" ? 1.4 : 1) * (1 + Math.sin(this.elapsed * 4) * 0.05), 0, Math.PI * 2); ctx.stroke();
    }
    for (const effect of this.effects) {
      if (effect.kind !== "ring") continue;
      const progress = 1 - effect.life / effect.maxLife;
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = effect.color;
      ctx.lineWidth = 0.09 + (1 - progress) * 0.08;
      ctx.beginPath(); ctx.arc(effect.x, effect.z, 0.2 + progress * effect.radius, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = "rgba(32,54,34,.7)";
    ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  isVisible(x, z, margin = 120) {
    const p = this.worldToScreen(x, 0, z);
    return p.x > -margin && p.x < this.view.w + margin && p.y > -margin && p.y < this.view.h + margin;
  }

  drawShadow(x, z, width, opacity = 0.25) {
    const p = this.worldToScreen(x, 0, z);
    ellipse(this.ctx, p.x, p.y, width * this.view.scale / 46, width * this.view.scale / 46 * 0.28, `rgba(12,20,13,${opacity})`);
  }

  drawTree(tree) {
    if (!this.isVisible(tree.x, tree.z, 160)) return;
    const p = this.worldToScreen(tree.x, 0, tree.z);
    const s = this.view.scale / 46 * tree.scale;
    this.drawShadow(tree.x, tree.z, 48 * tree.scale, 0.25);
    const ctx = this.ctx;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s);
    ctx.fillStyle = "#59432c"; ctx.fillRect(-6, -62, 12, 64);
    ctx.fillStyle = "#3e3022"; ctx.fillRect(1, -62, 5, 64);
    const colors = tree.hue > 0.5 ? ["#294b34", "#345b3a", "#416a42"] : ["#284533", "#315338", "#3b603d"];
    polygon(ctx, [[0, -139], [-40, -75], [40, -75]], colors[0]);
    polygon(ctx, [[0, -119], [-46, -56], [46, -56]], colors[1]);
    polygon(ctx, [[0, -96], [-49, -37], [49, -37]], colors[2]);
    ctx.fillStyle = "rgba(170,194,119,.1)";
    ctx.beginPath(); ctx.arc(-10, -78, 21, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawRock(rock) {
    if (!this.isVisible(rock.x, rock.z)) return;
    const p = this.worldToScreen(rock.x, 0, rock.z);
    const s = this.view.scale / 46 * rock.scale;
    this.drawShadow(rock.x, rock.z, 29 * rock.scale, 0.22);
    const ctx = this.ctx;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s); ctx.rotate(rock.rotation * 0.08);
    polygon(ctx, [[-28, -4], [-22, -26], [-5, -39], [20, -31], [30, -8], [19, 1]], rock.hue > 0.5 ? "#70736a" : "#5d675d");
    polygon(ctx, [[-22, -26], [-5, -39], [5, -20], [-8, -7]], "rgba(196,202,177,.18)");
    ctx.restore();
  }

  drawWarrior() {
    const hero = this.hero;
    const ragdoll = hero.ragdoll;
    const p = this.worldToScreen(hero.x, hero.y, hero.z);
    const s = this.view.scale / 46;
    this.drawShadow(hero.x, hero.z, 29 * (1 + hero.y * 0.08), ragdoll ? 0.22 : 0.3);
    if (!ragdoll && hero.invulnerable > 0 && Math.floor(this.elapsed * 14) % 2 === 0) return;
    const speed = ragdoll ? 0 : Math.hypot(hero.vx, hero.vz);
    const moving = clamp(speed / this.player.speed, 0, 1);
    const bob = Math.abs(Math.sin(hero.walkPhase * 2.2)) * 3 * moving;
    const flip = Math.sin(hero.facing) < 0 ? -1 : 1;
    const ctx = this.ctx;
    const equipment = this.player.equipment || {};
    const weapon = equipment.weapon;
    const armor = equipment.armor;
    const helmet = equipment.helmet;
    const greaves = equipment.greaves;
    const weaponClass = this.player.weaponClass || "sword";
    const rarityColors = ["#718288", "#4d799c", "#8b5fa5", "#b67b3f"];
    ctx.save();
    if (ragdoll) {
      ctx.translate(p.x, p.y);
      ctx.rotate(hero.rotation);
      ctx.scale(s, s);
    } else {
      ctx.translate(p.x, p.y - bob);
      ctx.scale(s * flip, s);
      if (hero.dashTime > 0) ctx.rotate(-0.22 * flip);
    }
    const legSwing = ragdoll ? 12 : Math.sin(hero.walkPhase * 2.2) * 8 * moving;
    const greavesColor = greaves ? rarityColors[greaves.rarity] : "#252d30";
    ctx.fillStyle = greavesColor;
    ctx.save(); ctx.translate(-9, -30); ctx.rotate(legSwing * 0.018); ctx.fillRect(-6, -27, 12, 29); ctx.restore();
    ctx.save(); ctx.translate(9, -30); ctx.rotate(-legSwing * 0.018); ctx.fillRect(-6, -27, 12, 29); ctx.restore();
    if (greaves) {
      ctx.fillStyle = "rgba(220,230,225,.32)";
      ctx.fillRect(-13, -27, 3, 20);
      ctx.fillRect(5, -27, 3, 20);
    }
    ctx.fillStyle = "#40271f"; ctx.fillRect(-17, -4, 15, 6); ctx.fillRect(2, -4, 15, 6);
    polygon(ctx, [[-22, -71], [20, -71], [26, -25], [16, -19], [-26, -27]], "#762b29");
    const armorColor = armor ? (armor.armorType === "chainmail" ? "#5d6a70" : armor.armorType === "leather" ? "#6b4a32" : "#718288") : "#263f5b";
    const armorTrim = armor ? rarityColors[armor.rarity] : "#718288";
    ctx.fillStyle = armorColor; ctx.fillRect(-20, -69, 40, 38);
    ctx.fillStyle = armorTrim; ctx.fillRect(-22, -70, 44, 18);
    ctx.fillStyle = "rgba(220,230,225,.5)"; ctx.fillRect(-18, -67, 36, 5);
    if (armor?.armorType === "chainmail") {
      ctx.fillStyle = "rgba(25,32,34,.35)";
      for (let y = -48; y < -34; y += 5) {
        for (let x = -16; x < 18; x += 6) ctx.fillRect(x, y, 2, 2);
      }
    } else if (armor?.armorType === "cuirass") {
      ctx.strokeStyle = "rgba(32,40,42,.45)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -66); ctx.lineTo(0, -35); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.13)"; ctx.fillRect(-15, -61, 10, 21);
    }
    ctx.fillStyle = "#4a3021"; ctx.fillRect(-22, -36, 44, 6);
    ctx.fillStyle = "#d0a54f"; ctx.fillRect(-4, -37, 8, 8);
    ellipse(ctx, 0, -86, 15, 17, "#c8946c");
    if (helmet) {
      ctx.fillStyle = rarityColors[helmet.rarity];
      ctx.beginPath(); ctx.arc(0, -90, 18, Math.PI, Math.PI * 2); ctx.lineTo(18, -83); ctx.lineTo(-18, -83); ctx.fill();
      ctx.fillStyle = "rgba(25,29,30,.82)"; ctx.fillRect(-16, -87, 32, 5);
      ctx.fillStyle = "rgba(230,235,225,.48)"; ctx.fillRect(-2, -99, 4, 20);
      ctx.fillStyle = rarityColors[Math.min(3, helmet.rarity + 1)]; ctx.fillRect(-3, -103, 6, 10);
    } else {
      ctx.fillStyle = "#404c50";
      ctx.beginPath(); ctx.arc(0, -90, 17, Math.PI, Math.PI * 2); ctx.lineTo(17, -84); ctx.lineTo(-17, -84); ctx.fill();
      ctx.fillStyle = "#bd964e"; ctx.fillRect(-2, -98, 4, 16);
    }
    ctx.fillStyle = "#241d19"; ctx.fillRect(4, -87, 3, 2); ctx.fillRect(10, -87, 3, 2);
    ctx.fillStyle = "#7b8b90";
    ctx.beginPath(); ctx.arc(-23, -65, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(23, -65, 10, 0, Math.PI * 2); ctx.fill();
    if (weaponClass === "sword") {
      ctx.save(); ctx.translate(-27, -49); ctx.rotate(-0.12);
      ellipse(ctx, 0, 0, 17, 23, "#3d4c50");
      ctx.strokeStyle = "#b18b48"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 17, 23, 0, 0, Math.PI * 2); ctx.stroke();
      ellipse(ctx, 0, 0, 6, 7, "#c39c4e"); ctx.restore();
    }
    ctx.save(); ctx.translate(25, -57);
    let weaponRotation = -0.35;
    if (ragdoll) {
      weaponRotation = -0.9;
    } else if (hero.attackAnim > 0) {
      const progress = 1 - hero.attackAnim / hero.attackDuration;
      if (weaponClass === "saber") {
        if (hero.attackStep === 0) weaponRotation = -0.8 - Math.sin(progress * Math.PI) * 2.4;
        else if (hero.attackStep === 1) weaponRotation = -2.8 + progress * 3.6;
        else weaponRotation = -0.35 - progress * Math.PI * 2;
      } else if (weaponClass === "axe") {
        if (hero.attackStep === 0) weaponRotation = -0.5 - Math.sin(progress * Math.PI) * 2.2;
        else if (hero.attackStep === 1) weaponRotation = -2.2 + progress * 3;
        else weaponRotation = -0.35 - progress * Math.PI * 2;
      } else if (hero.attackStep === 0) weaponRotation = -0.35 - Math.sin(progress * Math.PI) * 1.9;
      else if (hero.attackStep === 1) weaponRotation = -2.4 + progress * 2.8;
      else weaponRotation = -0.35 - progress * Math.PI * 2;
    }
    ctx.rotate(weaponRotation);
    const weaponTrim = weapon ? rarityColors[weapon.rarity] : "#c5d0ce";
    ctx.fillStyle = "#3a4649"; ctx.fillRect(-5, -7, 10, 24);
    ctx.fillStyle = "#5a3824"; ctx.fillRect(-3, -21, 6, 16);
    ctx.fillStyle = "#d0a44f"; ctx.fillRect(-13, -22, 26, 5);
    if (weaponClass === "saber") {
      ctx.fillStyle = weapon ? "#d8ded9" : "#c5d0ce";
      ctx.beginPath();
      ctx.moveTo(-3, -23);
      ctx.quadraticCurveTo(28, -55, 18, -98);
      ctx.quadraticCurveTo(37, -62, 27, -30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = weaponTrim;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.quadraticCurveTo(29, -58, 19, -93); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.55)";
      ctx.beginPath(); ctx.moveTo(4, -31); ctx.quadraticCurveTo(25, -59, 18, -86); ctx.lineTo(20, -86); ctx.quadraticCurveTo(28, -57, 6, -31); ctx.fill();
    } else if (weaponClass === "axe") {
      ctx.fillStyle = "#6a4a30"; ctx.fillRect(-3, -78, 6, 58);
      ctx.fillStyle = weaponTrim;
      polygon(ctx, [[-4, -72], [-25, -82], [-28, -58], [-5, -48], [22, -60], [25, -82], [4, -76]], weaponTrim);
      ctx.fillStyle = "rgba(255,255,255,.22)";
      polygon(ctx, [[-19, -76], [-23, -63], [-7, -56], [-5, -69]], "rgba(255,255,255,.22)");
    } else {
      polygon(ctx, [[-4, -23], [-4, -72], [0, -83], [4, -72], [4, -23]], weapon ? "#d8ded9" : "#c5d0ce");
      ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fillRect(-2, -69, 2, 43);
      if (weapon) {
        ctx.strokeStyle = weaponTrim;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, -79); ctx.stroke();
      }
    }
    ctx.restore();
    if (hero.shoutTime > 0) {
      ctx.strokeStyle = "rgba(244,163,93,.6)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, -48, 36 + Math.sin(this.elapsed * 5) * 3, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    if (!ragdoll) {
      ctx.font = "600 10px Inter, sans-serif"; ctx.textAlign = "center";
      const label = `Воин · ${this.player.level} ур.`;
      const width = ctx.measureText(label).width + 14;
      ctx.fillStyle = "rgba(10,15,12,.68)"; ctx.fillRect(p.x - width / 2, p.y - 126 * s, width, 18);
      ctx.fillStyle = "#f0dfb7"; ctx.fillText(label, p.x, p.y - 113 * s);
    }
  }

  drawMob(mob) {
    if (!this.isVisible(mob.x, mob.z, 100)) return;
    const body = mob.body;
    const shape = mob.shape || "wolf";
    const ragdoll = mob.dead || mob.ragdoll;
    const p = this.worldToScreen(mob.x, mob.y, mob.z);
    const ground = this.worldToScreen(mob.x, 0, mob.z);
    const s = this.view.scale / 46 * (mob.scale || 1);
    const shadowWidth = shape === "bear" ? 44 : shape === "tiger" ? 38 : shape === "boar" ? 36 : shape === "dog" ? 26 : 32;
    this.drawShadow(mob.x, mob.z, shadowWidth * (mob.scale || 1) * (1 + mob.y * 0.08), 0.25 * mob.opacity);
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = mob.opacity;
    ctx.translate(p.x, p.y);
    if (ragdoll) ctx.rotate(mob.rotation);
    else ctx.rotate(body.tilt * 0.9);
    const flip = this.hero.x < mob.x ? -1 : 1;
    ctx.scale(s * flip, s);
    const flash = mob.hitFlash > 0;
    const color = flash ? "#d69075" : mob.color || "#777d79";
    const walk = ragdoll ? 0 : Math.sin(this.elapsed * (shape === "dog" ? 13 : shape === "wolf" ? 11 : shape === "tiger" ? 10 : 8) + mob.phase) * (mob.aggro ? 5 : 1.5);
    const limbAngle = (index) => (ragdoll ? body.limbs[index].a : walk * (index < 2 ? 0.025 : 0.035) + body.limbs[index].a * 0.4);
    const headRotation = ragdoll ? body.head : body.head * 0.5;

    if (shape === "boar") {
      ctx.fillStyle = flash ? "#d69075" : "#4b3528";
      [-20, 17].forEach((x, index) => {
        ctx.save(); ctx.translate(x, -17); ctx.rotate(limbAngle(index)); ctx.fillRect(-5, -18, 10, 22); ctx.restore();
      });
      ellipse(ctx, 0, -34, 35, 24, color);
      ctx.save();
      ctx.translate(28, -39);
      ctx.rotate(headRotation);
      ellipse(ctx, 0, 0, 22, 19, color);
      ellipse(ctx, 14, 7, 14, 9, "#3c3028");
      polygon(ctx, [[-11, -15], [-6, -29], [0, -14]], "#503a2d");
      polygon(ctx, [[3, 14], [11, 30], [15, 11]], "#e1d3b2");
      polygon(ctx, [[10, 14], [20, 25], [20, 9]], "#e1d3b2");
      ellipse(ctx, 4, -5, 3, 3, "#f0643e");
      ctx.restore();
      ctx.fillStyle = "rgba(223,187,131,.22)"; ctx.fillRect(-21, -49, 25, 4);
    } else if (shape === "wolf") {
      ctx.fillStyle = flash ? "#d69075" : "#343a3b";
      [-21, 18].forEach((x, index) => {
        ctx.save(); ctx.translate(x, -16); ctx.rotate(limbAngle(index)); ctx.fillRect(-4, -21, 8, 24); ctx.restore();
      });
      ellipse(ctx, -2, -36, 34, 20, color);
      ctx.save();
      ctx.translate(27, -47);
      ctx.rotate(headRotation);
      ellipse(ctx, 0, 0, 19, 17, color);
      polygon(ctx, [[-10, -11], [-9, -30], [2, -12]], "#555d5d");
      polygon(ctx, [[2, -11], [11, -28], [13, -7]], "#555d5d");
      polygon(ctx, [[9, 4], [27, 9], [10, 13]], "#aaa79b");
      ellipse(ctx, 5, -3, 3, 3, "#f2b943");
      ctx.restore();
      ctx.save();
      ctx.translate(-30, -40);
      ctx.rotate(body.limbs[3].a * 0.35);
      ctx.strokeStyle = color; ctx.lineWidth = 8; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-21, -16, -16, -31 + walk); ctx.stroke();
      ctx.restore();
      ellipse(ctx, -6, -27, 17, 8, "#a5a398");
    } else if (shape === "dog") {
      ctx.fillStyle = flash ? "#d69075" : "#4a3b30";
      [-17, 15].forEach((x, index) => {
        ctx.save(); ctx.translate(x, -13); ctx.rotate(limbAngle(index)); ctx.fillRect(-3, -17, 7, 20); ctx.restore();
      });
      ellipse(ctx, -2, -29, 29, 17, color);
      ctx.save();
      ctx.translate(24, -38);
      ctx.rotate(headRotation);
      ellipse(ctx, 0, 0, 16, 14, color);
      polygon(ctx, [[-12, -8], [-17, -24], [-3, -13]], "#4a3b30");
      polygon(ctx, [[3, -10], [8, -23], [12, -7]], "#4a3b30");
      polygon(ctx, [[7, 3], [23, 8], [8, 11]], "#b7a58c");
      ellipse(ctx, 4, -3, 2.5, 2.5, "#251d18");
      ctx.restore();
      ctx.save();
      ctx.translate(-26, -32);
      ctx.rotate(body.limbs[3].a * 0.4);
      ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-16, -14, -13, -25 + walk); ctx.stroke();
      ctx.restore();
    } else if (shape === "bear") {
      ctx.fillStyle = flash ? "#d69075" : "#3a2c22";
      [-22, 19].forEach((x, index) => {
        ctx.save(); ctx.translate(x, -17); ctx.rotate(limbAngle(index)); ctx.fillRect(-6, -20, 12, 24); ctx.restore();
      });
      ellipse(ctx, -2, -38, 39, 28, color);
      ellipse(ctx, -12, -52, 24, 17, color);
      ctx.save();
      ctx.translate(28, -47);
      ctx.rotate(headRotation);
      ellipse(ctx, -10, -12, 8, 8, "#4a3527");
      ellipse(ctx, 9, -12, 8, 8, "#4a3527");
      ellipse(ctx, 0, 0, 23, 21, color);
      ellipse(ctx, 12, 7, 14, 10, "#9b8264");
      ellipse(ctx, 21, 4, 5, 4, "#211b17");
      ellipse(ctx, 5, -5, 3, 3, "#e0a34c");
      ctx.restore();
    } else {
      ctx.fillStyle = flash ? "#d69075" : "#4a3424";
      [-21, 18].forEach((x, index) => {
        ctx.save(); ctx.translate(x, -16); ctx.rotate(limbAngle(index)); ctx.fillRect(-4, -20, 9, 24); ctx.restore();
      });
      ellipse(ctx, -2, -36, 35, 21, color);
      if (mob.stripes) {
        ctx.strokeStyle = "rgba(35,28,22,.65)"; ctx.lineWidth = 4; ctx.lineCap = "round";
        for (const x of [-18, -5, 9]) {
          ctx.beginPath(); ctx.moveTo(x, -52); ctx.lineTo(x + 4, -39); ctx.stroke();
        }
      }
      ctx.save();
      ctx.translate(27, -46);
      ctx.rotate(headRotation);
      ellipse(ctx, 0, 0, 20, 18, color);
      polygon(ctx, [[-12, -10], [-10, -27], [-1, -13]], "#6b4a35");
      polygon(ctx, [[4, -12], [12, -26], [14, -7]], "#6b4a35");
      ellipse(ctx, 12, 6, 13, 9, "#e0d4bd");
      ellipse(ctx, 21, 3, 4, 3, "#2a211c");
      ellipse(ctx, 5, -4, 3, 3, mob.aggressive ? "#ef5b45" : "#e0b34f");
      if (mob.stripes) {
        ctx.strokeStyle = "rgba(35,28,22,.65)"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-5, -14); ctx.lineTo(-2, -6); ctx.moveTo(4, -15); ctx.lineTo(6, -7); ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      ctx.translate(-31, -39);
      ctx.rotate(body.limbs[3].a * 0.35);
      ctx.strokeStyle = color; ctx.lineWidth = 7; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-22, -14, -18, -30 + walk); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    if (!mob.dead) {
      const baseHeight = shape === "bear" ? 65 : shape === "tiger" ? 60 : shape === "dog" ? 42 : shape === "wolf" ? 57 : 55;
      const barOffset = baseHeight * (mob.scale || 1) + mob.y * this.view.scale;
      const label = `${mob.boss ? "★ " : ""}${mob.name} · ${mob.level} ур.`;
      const diff = mob.level - this.player.level;
      const labelColor = mob.boss ? "#f2c46d" : diff >= 3 ? "#ff8a72" : diff <= -3 ? "#a8b8a6" : "#ead9ae";
      ctx.font = `${mob.boss ? "bold " : ""}${mob.boss ? 11 : 10}px Inter, sans-serif`;
      ctx.textAlign = "center";
      const width = ctx.measureText(label).width + 12;
      const y = ground.y - barOffset - 12;
      ctx.fillStyle = "rgba(8,10,8,.72)";
      ctx.fillRect(ground.x - width / 2, y - 11, width, 16);
      ctx.strokeStyle = "rgba(0,0,0,.75)";
      ctx.lineWidth = 3;
      ctx.strokeText(label, ground.x, y);
      ctx.fillStyle = labelColor;
      ctx.fillText(label, ground.x, y);
      this.drawHealthBar(mob, barOffset, (mob.boss ? 100 : 72) * s, "#d85345");
      if (mob.aggro) {
        ctx.font = "bold 16px Inter"; ctx.textAlign = "center"; ctx.fillStyle = "#ffd27a"; ctx.fillText("!", ground.x, ground.y - 87 * s - mob.y * this.view.scale);
      }
    }
  }

  drawStone(stone) {
    if (stone.dead || !this.isVisible(stone.x, stone.z, 140)) return;
    const p = this.worldToScreen(stone.x, stone.y, stone.z);
    const ground = this.worldToScreen(stone.x, 0, stone.z);
    const s = this.view.scale / 46 * stone.scale;
    const ctx = this.ctx;
    this.drawShadow(stone.x, stone.z, 47 * stone.scale * (1 + stone.y * 0.04), stone.falling ? 0.16 : 0.34);
    if (stone.falling) {
      const tail = this.worldToScreen(stone.x, stone.y + 5, stone.z);
      const trail = ctx.createLinearGradient(tail.x, tail.y, p.x, p.y);
      trail.addColorStop(0, "rgba(181,112,221,0)");
      trail.addColorStop(1, "rgba(222,166,255,.85)");
      ctx.save();
      ctx.strokeStyle = trail;
      ctx.lineWidth = 10 * s;
      ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(p.x + (stone.shake > 0 ? randomRange(-4, 4) : 0), p.y);
    ctx.scale(s, s);
    const glow = ctx.createRadialGradient(0, -48, 2, 0, -48, 66);
    glow.addColorStop(0, "rgba(166,91,220,.28)"); glow.addColorStop(1, "rgba(105,44,160,0)");
    ctx.fillStyle = glow; ctx.fillRect(-70, -118, 140, 130);
    polygon(ctx, [[-31, 0], [-39, -42], [-25, -80], [-4, -101], [25, -85], [38, -46], [29, -3], [10, 7]], stone.hitFlash > 0 ? "#a487a8" : "#3d3c44");
    polygon(ctx, [[-25, -80], [-4, -101], [4, -59], [-13, -35]], "#5b5661");
    polygon(ctx, [[4, -59], [25, -85], [38, -46], [20, -24]], "#2d2d34");
    const pulse = 0.75 + Math.sin(this.elapsed * 3 + stone.phase) * 0.2;
    ctx.globalAlpha = pulse;
    polygon(ctx, [[-19, -60], [-10, -83], [-3, -59], [-11, -40]], "#b678e2");
    polygon(ctx, [[15, -42], [24, -63], [31, -38], [22, -24]], "#9a5dcc");
    polygon(ctx, [[-2, -89], [5, -110], [11, -87], [4, -74]], "#c38aeb");
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(181,112,221,.65)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 1, 42, 14, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    if (!stone.falling) {
      this.drawHealthBar(stone, 120 * s, 90 * s, "#aa70d0");
      const label = `${stone.name} · ${stone.level} ур.`;
      ctx.font = "10px Inter, sans-serif";
      ctx.textAlign = "center";
      const width = ctx.measureText(label).width + 12;
      const y = ground.y - 140 * s;
      ctx.fillStyle = "rgba(8,10,8,.72)";
      ctx.fillRect(ground.x - width / 2, y - 11, width, 16);
      ctx.fillStyle = "#d9b8ef";
      ctx.fillText(label, ground.x, y);
    }
  }

  drawHealthBar(entity, yOffset, width, color) {
    const p = this.worldToScreen(entity.x, 0, entity.z);
    const ctx = this.ctx;
    const w = width || 76;
    const ratio = clamp(entity.hp / entity.maxHp, 0, 1);
    ctx.fillStyle = "rgba(6,9,7,.78)"; ctx.fillRect(p.x - w / 2 - 1, p.y - yOffset - 1, w + 2, 8);
    ctx.fillStyle = color; ctx.fillRect(p.x - w / 2, p.y - yOffset, w * ratio, 6);
    ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fillRect(p.x - w / 2, p.y - yOffset, w * ratio, 2);
  }

  drawLoot(item) {
    if (!this.isVisible(item.x, item.z, 60)) return;
    const opacity = item.opacity ?? 1;
    if (opacity <= 0) return;
    const p = this.worldToScreen(item.x, item.y, item.z);
    const s = this.view.scale / 46;
    this.drawShadow(item.x, item.z, 15, 0.22 * opacity);
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(p.x, p.y - 5 * s); ctx.scale(s, s);
    const drop = item.descriptor;
    if (drop.kind === "gold") {
      for (const [x, y, r] of [[-7, -4, -0.2], [6, -5, 0.2], [0, -12, 0]]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(r + this.elapsed * 0.4);
        ellipse(ctx, 0, 0, 10, 10, "#d99c2d"); ctx.strokeStyle = "#ffe292"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
    } else if (drop.kind === "hpPotion" || drop.kind === "mpPotion") {
      const color = drop.kind === "hpPotion" ? "#c9443d" : "#3986c6";
      ellipse(ctx, 0, -9, 11, 14, color);
      ctx.fillStyle = "#d7cfb4"; ctx.fillRect(-4, -28, 8, 9);
      ctx.fillStyle = "rgba(255,255,255,.45)"; ctx.fillRect(-6, -16, 3, 8);
    } else {
      const colors = ["#adb3af", "#64add7", "#ba75d2", "#e5a44f"];
      const color = colors[drop.gear.rarity] || colors[0];
      ctx.rotate(-0.5);
      if (drop.gear.type === "armor") {
        polygon(ctx, [[0, -28], [18, -17], [15, 4], [0, 12], [-15, 4], [-18, -17]], color);
      } else if (drop.gear.type === "helmet") {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(0, -12, 14, Math.PI, Math.PI * 2); ctx.lineTo(14, -4); ctx.lineTo(-14, -4); ctx.closePath(); ctx.fill();
        ctx.fillRect(-16, -6, 32, 5);
      } else if (drop.gear.type === "greaves") {
        ctx.fillStyle = color;
        ctx.fillRect(-12, -24, 9, 26);
        ctx.fillRect(3, -24, 9, 26);
        ctx.fillStyle = "#d0a24d";
        ctx.fillRect(-12, -4, 9, 4);
        ctx.fillRect(3, -4, 9, 4);
      } else if (drop.gear.weaponClass === "saber") {
        polygon(ctx, [[-3, -28], [12, -24], [19, -3], [14, 8], [5, 2], [-3, -3]], color);
        ctx.fillStyle = "#d0a24d"; ctx.fillRect(-13, -2, 24, 4);
      } else if (drop.gear.weaponClass === "axe") {
        ctx.fillStyle = "#6a4a30"; ctx.fillRect(-2, -28, 5, 31);
        polygon(ctx, [[-3, -27], [-17, -31], [-19, -17], [-3, -12], [17, -18], [18, -30], [3, -25]], color);
      } else {
        polygon(ctx, [[-3, -30], [-3, 3], [0, 10], [3, 3], [3, -30]], color);
        ctx.fillStyle = "#d0a24d"; ctx.fillRect(-13, 0, 26, 4);
      }
    }
    ctx.restore();
    if (distance(this.hero, item) < 3.5) {
      const name = drop.kind === "gold" ? `${drop.amount} янг` : drop.kind === "hpPotion" ? "Красное зелье" : drop.kind === "mpPotion" ? "Синее зелье" : this.itemLabel(drop.gear);
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.font = "9px Inter, sans-serif"; ctx.textAlign = "center";
      const width = ctx.measureText(name).width + 10;
      ctx.fillStyle = "rgba(8,12,9,.72)"; ctx.fillRect(p.x - width / 2, p.y - 44 * s, width, 16);
      ctx.fillStyle = drop.kind === "gold" ? "#f0cc6c" : "#e4ddc9"; ctx.fillText(name, p.x, p.y - 33 * s);
      ctx.restore();
    }
  }

  drawEffects() {
    const ctx = this.ctx;
    for (const effect of this.effects) {
      const alpha = clamp(effect.life / effect.maxLife, 0, 1);
      if (effect.kind === "pillar") {
        const p = this.worldToScreen(this.hero.x, 0, this.hero.z);
        const gradient = ctx.createLinearGradient(0, p.y - 240, 0, p.y);
        gradient.addColorStop(0, "rgba(255,221,130,0)"); gradient.addColorStop(1, `rgba(255,215,108,${alpha * 0.3})`);
        ctx.fillStyle = gradient; ctx.fillRect(p.x - 45, p.y - 240, 90, 240);
      } else if (effect.kind === "slash") {
        const p = this.worldToScreen(this.hero.x, 0, this.hero.z);
        const scale = this.view.scale / 46;
        const progress = 1 - alpha;
        const center = Math.atan2(Math.cos(effect.direction) * 0.62, Math.sin(effect.direction));
        const radius = effect.range * this.view.scale * 0.78;
        ctx.save();
        ctx.translate(p.x, p.y - 35 * scale);
        ctx.strokeStyle = effect.step === 2 ? `rgba(255,215,128,${alpha * 0.9})` : `rgba(202,255,244,${alpha * 0.85})`;
        ctx.lineWidth = 7 * scale;
        ctx.beginPath();
        ctx.arc(0, 0, radius, center - effect.arc * 0.55, center + effect.arc * 0.55);
        ctx.stroke();
        const head = center - effect.arc / 2 + effect.arc * progress;
        ctx.strokeStyle = `rgba(255,255,255,${alpha})`;
        ctx.lineWidth = 2.5 * scale;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.04, head - 0.25, head + 0.25);
        ctx.stroke();
        ctx.restore();
      } else if (effect.kind === "ghost") {
        const p = this.worldToScreen(effect.x, 0, effect.z);
        ctx.save(); ctx.globalAlpha = alpha * 0.25; ctx.translate(p.x, p.y);
        polygon(ctx, [[0, -100], [27, -20], [0, -35], [-27, -20]], "#f0cd78"); ctx.restore();
      }
    }
    for (const particle of this.particles) {
      const p = this.worldToScreen(particle.x, particle.y, particle.z);
      ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.fillStyle = particle.color;
      const size = Math.max(1.5, particle.size * this.view.scale);
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  render() {
    this.ctx.setTransform(this.canvas.width / this.view.w, 0, 0, this.canvas.height / this.view.h, 0, 0);
    this.drawGround();
    const objects = [
      ...this.world.trees.map((item) => ({ z: item.z, type: "tree", item })),
      ...this.world.rocks.map((item) => ({ z: item.z, type: "rock", item })),
      ...this.stones.map((item) => ({ z: item.z, type: "stone", item })),
      ...this.mobs.map((item) => ({ z: item.z, type: "mob", item })),
      ...this.loot.map((item) => ({ z: item.z, type: "loot", item })),
      { z: this.hero.z, type: "hero", item: this.hero },
    ].sort((a, b) => a.z - b.z);
    for (const object of objects) {
      if (object.type === "tree") this.drawTree(object.item);
      else if (object.type === "rock") this.drawRock(object.item);
      else if (object.type === "stone") this.drawStone(object.item);
      else if (object.type === "mob") this.drawMob(object.item);
      else if (object.type === "loot") this.drawLoot(object.item);
      else this.drawWarrior();
    }
    this.drawEffects();
    if (this.hero.hurtFlash > 0) {
      this.ctx.fillStyle = `rgba(155,25,20,${this.hero.hurtFlash * 0.45})`;
      this.ctx.fillRect(0, 0, this.view.w, this.view.h);
    }
  }

  update(dt) {
    this.elapsed += dt;
    Object.keys(this.cooldowns).forEach((key) => { this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt); });
    this.updateActions(dt);
    this.updatePlayer(dt);
    this.updateMobs(dt);
    this.updateStones(dt);
    this.updateLoot(dt);
    this.updateEffects(dt);
    this.updateRespawns(dt);
    this.updateCamera(dt);
    this.uiTimer -= dt;
    if (this.uiTimer <= 0) {
      this.uiTimer = 0.1;
      this.updateUI();
      this.updateMinimap();
    }
    this.saveTimer += dt;
    if (this.saveTimer > 12) {
      this.saveTimer = 0;
      this.saveGame();
    }
  }

  frame(time) {
    requestAnimationFrame((next) => this.frame(next));
    const dt = Math.min((time - this.lastFrame) / 1000, 0.05);
    this.lastFrame = time;
    if (this.mode === "playing") this.update(dt);
    else if (this.mode === "ragdoll") this.updateRagdoll(dt);
    else if (this.mode !== "paused") {
      this.elapsed += dt;
      this.updateEffects(dt);
      this.updateCamera(dt);
      this.hero.walkPhase += dt * 0.3;
    }
    this.render();
  }
}
