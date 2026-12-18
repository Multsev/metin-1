export const SAVE_KEY = "metin-1-save-v1";
export const LEGACY_SAVE_KEYS = Object.freeze(["metin-warrior-demo-save-v1"]);
export const INVENTORY_SIZE = 12;
export const EQUIPMENT_SLOTS = Object.freeze(["weapon", "helmet", "armor", "greaves"]);

export const WEAPON_CLASSES = Object.freeze({
  sword: { name: "Меч", damage: 1, speed: 1, range: 1, arc: 1 },
  saber: { name: "Сабля", damage: 1.28, speed: 0.78, range: 1.18, arc: 1.15 },
  axe: { name: "Топор", damage: 1.5, speed: 0.68, range: 1.05, arc: 1.05 },
});

export const ARMOR_TYPES = Object.freeze({
  cuirass: { name: "Кираса", defense: 1.15 },
  chainmail: { name: "Кольчуга", defense: 1 },
  leather: { name: "Кожаный доспех", defense: 0.85 },
});

export const BASE_PLAYER = Object.freeze({
  level: 1,
  xp: 0,
  gold: 0,
  maxHp: 190,
  hp: 190,
  maxMp: 70,
  mp: 70,
  attack: 25,
  defense: 5,
  speed: 7,
  hpPotions: 3,
  mpPotions: 2,
  weaponLevel: 0,
  armorLevel: 0,
});

export const SKILLS = Object.freeze({
  attack: { cooldown: 0.58, mana: 0, name: "Удар" },
  whirlwind: { cooldown: 5, mana: 20, name: "Вихрь клинка" },
  dash: { cooldown: 6, mana: 15, name: "Рывок" },
  shout: { cooldown: 14, mana: 25, name: "Боевой клич" },
});

const GEAR_NAMES = {
  sword: ["Меч ополченца", "Меч стража", "Клинок ветра", "Клинок кровавой луны"],
  saber: ["Сабля кочевника", "Сабля стража", "Сабля ветра", "Сабля кровавой луны"],
  axe: ["Топор дровосека", "Топор стража", "Топор ветра", "Топор кровавой луны"],
  helmet: ["Кожаный шлем", "Шлем стража", "Шлем ветра", "Шлем героя"],
  cuirass: ["Кожаная кираса", "Кираса стража", "Кираса ветра", "Кираса героя"],
  chainmail: ["Кольчуга ополченца", "Кольчуга стража", "Кольчуга ветра", "Кольчуга героя"],
  leather: ["Кожаный доспех", "Доспех следопыта", "Доспех ветра", "Доспех героя"],
  greaves: ["Кожаные поножи", "Поножи стража", "Поножи ветра", "Поножи героя"],
};

const BONUS_POOL = [
  { type: "attack", min: 1, max: 4 },
  { type: "defense", min: 1, max: 4 },
  { type: "maxHp", min: 6, max: 22 },
  { type: "crit", min: 1, max: 3 },
  { type: "attackSpeed", min: 1, max: 4 },
  { type: "moveSpeed", min: 1, max: 2 },
];

export function xpToNext(level) {
  return Math.floor(90 * Math.pow(Math.max(1, level), 1.35));
}

export function createPlayer() {
  return {
    ...BASE_PLAYER,
    equipment: { weapon: null, helmet: null, armor: null, greaves: null },
  };
}

function equipmentItems(player) {
  const equipment = player.equipment || {};
  return EQUIPMENT_SLOTS.map((slot) => equipment[slot]).filter(Boolean);
}

export function recalculateStats(player) {
  const level = Math.max(1, player.level);
  let gearAttack = 0;
  let gearDefense = 0;
  let gearHp = 0;
  let bonusAttack = 0;
  let bonusDefense = 0;
  let bonusHp = 0;
  let crit = 0;
  let attackSpeed = 0;
  let moveSpeed = 0;

  for (const item of equipmentItems(player)) {
    gearAttack += Math.max(0, Number(item.attack) || 0);
    gearDefense += Math.max(0, Number(item.defense) || 0);
    gearHp += Math.max(0, Number(item.hp) || 0);
    for (const bonus of item.bonuses || []) {
      const value = Math.max(0, Number(bonus.value) || 0);
      if (bonus.type === "attack") bonusAttack += value;
      if (bonus.type === "defense") bonusDefense += value;
      if (bonus.type === "maxHp") bonusHp += value;
      if (bonus.type === "crit") crit += value;
      if (bonus.type === "attackSpeed") attackSpeed += value;
      if (bonus.type === "moveSpeed") moveSpeed += value;
    }
  }

  player.maxHp = 190 + (level - 1) * 28 + player.armorLevel * 12 + gearHp + bonusHp;
  player.maxMp = 70 + (level - 1) * 8;
  player.attack = 25 + (level - 1) * 5 + player.weaponLevel * 6 + gearAttack + bonusAttack;
  player.defense = 5 + (level - 1) * 2 + player.armorLevel * 3 + gearDefense + bonusDefense;
  player.speed = Math.min(11, 7 + moveSpeed);
  player.critChance = Math.min(0.6, 0.1 + crit / 100);

  const weapon = player.equipment?.weapon;
  const weaponClass = WEAPON_CLASSES[weapon?.weaponClass] ? weapon.weaponClass : "sword";
  const weaponStats = WEAPON_CLASSES[weaponClass];
  player.weaponClass = weaponClass;
  player.weaponDamage = weaponStats.damage;
  player.weaponSpeed = Math.max(0.45, weaponStats.speed * (1 + attackSpeed / 100));
  player.weaponRange = weaponStats.range;
  player.weaponArc = weaponStats.arc;
  player.hp = Math.min(player.hp, player.maxHp);
  player.mp = Math.min(player.mp, player.maxMp);
  return player;
}

export function gainExperience(player, amount) {
  const result = { levels: 0, xp: Math.max(0, Math.floor(amount)) };
  player.xp += result.xp;
  while (player.xp >= xpToNext(player.level) && player.level < 60) {
    player.xp -= xpToNext(player.level);
    player.level += 1;
    result.levels += 1;
    recalculateStats(player);
    player.hp = player.maxHp;
    player.mp = player.maxMp;
  }
  return result;
}

export function rollDamage({ attack, multiplier = 1, defense = 0, critChance = 0.1 }, rng = Math.random) {
  const variance = 0.88 + rng() * 0.24;
  const critical = rng() < critChance;
  const raw = attack * multiplier * variance * (critical ? 1.75 : 1);
  const amount = Math.max(1, Math.round(raw - Math.max(0, defense) * 0.55));
  return { amount, critical };
}

export function createQuest() {
  return { stage: 1, kills: 0, stones: 0, killGoal: 12, stoneGoal: 3 };
}

export function isInsideMeleeArc(attacker, facing, target, range, arc) {
  const dx = target.x - attacker.x;
  const dz = target.z - attacker.z;
  const current = Math.hypot(dx, dz);
  if (current > range) return false;
  if (current < 0.001) return true;
  const dot = (dx / current) * Math.sin(facing) + (dz / current) * Math.cos(facing);
  return dot >= Math.cos(arc / 2);
}

export function questComplete(quest) {
  return quest.kills >= quest.killGoal && quest.stones >= quest.stoneGoal;
}

export function advanceQuest(quest) {
  quest.stage += 1;
  quest.kills = 0;
  quest.stones = 0;
  quest.killGoal = Math.min(30, 10 + quest.stage * 2);
  quest.stoneGoal = Math.min(8, 2 + Math.ceil(quest.stage / 2));
  return quest;
}

function rollBonus(rng, level, rarity) {
  const template = BONUS_POOL[Math.floor(rng() * BONUS_POOL.length)];
  const spread = template.max - template.min;
  const value = template.min + Math.floor(rng() * (spread + 1)) + Math.floor(level / 8) + (rarity === 3 ? 1 : 0);
  return { type: template.type, value };
}

function rollGear(level, stone, rng) {
  const slotRoll = rng();
  const type = slotRoll < 0.38 ? "weapon" : slotRoll < 0.6 ? "armor" : slotRoll < 0.82 ? "helmet" : "greaves";
  const rarityRoll = rng();
  const rarity = rarityRoll > 0.94 ? 3 : rarityRoll > 0.72 ? 2 : rarityRoll > 0.35 ? 1 : 0;
  const plus = Math.min(9, Math.floor(rng() * (rarity * 2 + 2 + (stone ? 1 : 0))));
  const gear = {
    id: `${type}-${Date.now().toString(36)}-${Math.floor(rng() * 1e6)}`,
    type,
    rarity,
    plus,
    requiredLevel: Math.max(1, level + rarity - 1),
    bonuses: [],
  };

  if (type === "weapon") {
    const classRoll = rng();
    gear.weaponClass = classRoll < 0.5 ? "sword" : classRoll < 0.82 ? "saber" : "axe";
    const classStats = WEAPON_CLASSES[gear.weaponClass];
    const attack = Math.round((2 + level * 2 + rarity * 4 + plus * 2) * classStats.damage);
    gear.attack = attack;
    gear.bonus = attack;
    gear.name = GEAR_NAMES[gear.weaponClass][rarity];
  } else if (type === "armor") {
    const armorRoll = rng();
    gear.armorType = rarity === 0 && armorRoll < 0.3 ? "leather" : armorRoll < 0.62 ? "cuirass" : "chainmail";
    const armorStats = ARMOR_TYPES[gear.armorType];
    const defense = Math.max(1, Math.round((1 + level + rarity * 2 + plus) * armorStats.defense));
    gear.defense = defense;
    gear.hp = rarity * 7 + plus * 2;
    gear.bonus = defense;
    gear.name = GEAR_NAMES[gear.armorType][rarity];
  } else if (type === "helmet") {
    const defense = Math.max(1, Math.round(1 + level * 0.75 + rarity * 2 + plus));
    gear.defense = defense;
    gear.hp = 4 + rarity * 5 + plus * 2;
    gear.bonus = defense;
    gear.name = GEAR_NAMES.helmet[rarity];
  } else {
    const defense = Math.max(1, Math.round(1 + level * 0.6 + rarity * 2 + plus));
    gear.defense = defense;
    gear.hp = 3 + rarity * 4 + plus;
    gear.bonus = defense;
    gear.name = GEAR_NAMES.greaves[rarity];
  }

  const bonusCount = rarity === 0 ? (rng() < 0.18 ? 1 : 0) : rarity === 1 ? 1 : rarity === 2 ? 1 + (rng() < 0.5 ? 1 : 0) : 2;
  const used = new Set();
  for (let i = 0; i < bonusCount; i += 1) {
    const bonus = rollBonus(rng, level, rarity);
    if (used.has(bonus.type)) continue;
    used.add(bonus.type);
    gear.bonuses.push(bonus);
  }
  return gear;
}

export function rollLoot(source = "mob", level = 1, rng = Math.random) {
  const drops = [];
  const stone = source === "stone";
  const gold = stone ? 90 + Math.floor(rng() * 130) + level * 8 : 12 + Math.floor(rng() * 30) + level * 3;
  drops.push({ kind: "gold", amount: gold });

  if (rng() < (stone ? 0.9 : 0.24)) drops.push({ kind: "hpPotion", amount: stone ? 2 : 1 });
  if (rng() < (stone ? 0.7 : 0.16)) drops.push({ kind: "mpPotion", amount: 1 });

  const gearChance = stone ? 0.85 : Math.min(0.2, 0.045 + level * 0.004);
  if (rng() < gearChance) drops.push({ kind: "gear", gear: rollGear(level, stone, rng) });
  if (stone && rng() < 0.25) drops.push({ kind: "gear", gear: rollGear(level + 1, stone, rng) });

  if (stone && rng() < 0.28) drops.push({ kind: "hpPotion", amount: 1 });
  return drops;
}

function sanitizeGear(item) {
  if (!item || typeof item !== "object") return null;
  if (!EQUIPMENT_SLOTS.includes(item.type)) return null;
  if (!item.id || !Number.isFinite(Number(item.bonus))) return null;
  const rarity = Math.max(0, Math.min(3, Math.floor(Number(item.rarity) || 0)));
  const clean = {
    id: String(item.id),
    type: item.type,
    name: String(item.name || "Снаряжение"),
    rarity,
    bonus: Math.max(0, Math.floor(Number(item.bonus) || 0)),
    plus: Math.max(0, Math.min(9, Math.floor(Number(item.plus) || 0))),
    requiredLevel: Math.max(1, Math.min(60, Math.floor(Number(item.requiredLevel) || 1))),
    attack: Math.max(0, Math.min(999, Math.floor(Number(item.attack) || 0))),
    defense: Math.max(0, Math.min(999, Math.floor(Number(item.defense) || 0))),
    hp: Math.max(0, Math.min(999, Math.floor(Number(item.hp) || 0))),
    bonuses: [],
  };
  if (item.type === "weapon") clean.weaponClass = WEAPON_CLASSES[item.weaponClass] ? item.weaponClass : "sword";
  if (item.type === "armor") clean.armorType = ARMOR_TYPES[item.armorType] ? item.armorType : "cuirass";
  if (Array.isArray(item.bonuses)) {
    const allowed = new Set(BONUS_POOL.map((bonus) => bonus.type));
    clean.bonuses = item.bonuses
      .filter((bonus) => bonus && allowed.has(bonus.type) && Number.isFinite(Number(bonus.value)))
      .slice(0, 3)
      .map((bonus) => ({ type: bonus.type, value: Math.max(0, Math.min(30, Math.floor(Number(bonus.value)))) }));
  }
  return clean;
}

export function sanitizeSave(value) {
  if (!value || typeof value !== "object" || !value.player) return null;
  const source = value.player;
  if (!Number.isFinite(source.level) || source.level < 1 || source.level > 60) return null;
  const player = {
    ...createPlayer(),
    level: Math.floor(source.level),
    xp: Math.max(0, Number(source.xp) || 0),
    gold: Math.max(0, Math.floor(Number(source.gold) || 0)),
    hpPotions: Math.max(0, Math.min(99, Math.floor(Number(source.hpPotions) || 0))),
    mpPotions: Math.max(0, Math.min(99, Math.floor(Number(source.mpPotions) || 0))),
    weaponLevel: Math.max(0, Math.min(12, Math.floor(Number(source.weaponLevel) || 0))),
    armorLevel: Math.max(0, Math.min(12, Math.floor(Number(source.armorLevel) || 0))),
  };
  const rawEquipment = source.equipment || value.equipment || {};
  for (const slot of EQUIPMENT_SLOTS) {
    const item = sanitizeGear(rawEquipment[slot]);
    player.equipment[slot] = item && item.type === slot ? item : null;
  }
  recalculateStats(player);
  player.hp = Math.max(1, Math.min(player.maxHp, Number(source.hp) || player.maxHp));
  player.mp = Math.max(0, Math.min(player.maxMp, Number(source.mp) || player.maxMp));
  const inventory = Array.isArray(value.inventory)
    ? value.inventory.map(sanitizeGear).filter(Boolean).slice(0, INVENTORY_SIZE)
    : [];
  const quest = createQuest();
  const savedQuest = value.quest;
  if (
    savedQuest &&
    Number.isFinite(savedQuest.stage) && savedQuest.stage >= 1 &&
    Number.isFinite(savedQuest.kills) && savedQuest.kills >= 0 &&
    Number.isFinite(savedQuest.stones) && savedQuest.stones >= 0 &&
    Number.isFinite(savedQuest.killGoal) && savedQuest.killGoal >= 1 &&
    Number.isFinite(savedQuest.stoneGoal) && savedQuest.stoneGoal >= 1
  ) {
    quest.stage = Math.min(99, Math.floor(savedQuest.stage));
    quest.kills = Math.min(999, Math.floor(savedQuest.kills));
    quest.stones = Math.min(999, Math.floor(savedQuest.stones));
    quest.killGoal = Math.min(999, Math.floor(savedQuest.killGoal));
    quest.stoneGoal = Math.min(999, Math.floor(savedQuest.stoneGoal));
  }
  return { player, inventory, quest };
}