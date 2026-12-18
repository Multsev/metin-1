import test from "node:test";
import assert from "node:assert/strict";
import {
  BASE_PLAYER,
  createPlayer,
  xpToNext,
  gainExperience,
  rollDamage,
  rollLoot,
  createQuest,
  questComplete,
  advanceQuest,
  sanitizeSave,
  isInsideMeleeArc,
  recalculateStats,
} from "../src/rules.js";

test("новый воин получает базовые характеристики", () => {
  const player = createPlayer();
  assert.equal(player.level, 1);
  assert.equal(player.attack, BASE_PLAYER.attack);
  assert.equal(player.hp, player.maxHp);
  assert.notEqual(player, BASE_PLAYER);
});

test("стоимость следующего уровня растёт", () => {
  assert.ok(xpToNext(2) > xpToNext(1));
  assert.ok(xpToNext(10) > xpToNext(5));
});

test("опыт повышает уровень, переносит остаток и лечит героя", () => {
  const player = createPlayer();
  player.hp = 20;
  const result = gainExperience(player, xpToNext(1) + 25);
  assert.equal(result.levels, 1);
  assert.equal(player.level, 2);
  assert.equal(player.xp, 25);
  assert.equal(player.hp, player.maxHp);
  assert.ok(player.attack > BASE_PLAYER.attack);
  assert.ok(player.maxHp > BASE_PLAYER.maxHp);
});

test("урон учитывает защиту и не опускается ниже единицы", () => {
  const result = rollDamage({ attack: 20, defense: 10, critChance: 0 }, () => 0.5);
  assert.equal(result.amount, 15);
  assert.equal(result.critical, false);
  const weak = rollDamage({ attack: 1, defense: 100, critChance: 0 }, () => 0.5);
  assert.equal(weak.amount, 1);
});

test("критический удар использует переданный генератор случайных чисел", () => {
  const values = [0.5, 0];
  const result = rollDamage({ attack: 30, defense: 0, critChance: 0.12 }, () => values.shift());
  assert.equal(result.critical, true);
  assert.ok(result.amount > 50);
});

test("камень метина гарантированно даёт янг и имеет расширенную таблицу добычи", () => {
  const drops = rollLoot("stone", 3, () => 0);
  assert.ok(drops.some((drop) => drop.kind === "gold" && drop.amount > 0));
  assert.ok(drops.some((drop) => drop.kind === "hpPotion"));
  assert.ok(drops.some((drop) => drop.kind === "mpPotion"));
  const gear = drops.find((drop) => drop.kind === "gear");
  assert.ok(gear);
  assert.ok(gear.gear.bonus >= 1);
  assert.ok(gear.gear.name.length > 0);
});

test("обычный моб не гарантирует снаряжение", () => {
  const drops = rollLoot("mob", 1, () => 0.99);
  assert.equal(drops.some((drop) => drop.kind === "gear"), false);
  assert.equal(drops.some((drop) => drop.kind === "hpPotion"), false);
});

test("испытание завершается только после выполнения обеих целей", () => {
  const quest = createQuest();
  quest.kills = quest.killGoal;
  assert.equal(questComplete(quest), false);
  quest.stones = quest.stoneGoal;
  assert.equal(questComplete(quest), true);
  advanceQuest(quest);
  assert.equal(quest.stage, 2);
  assert.equal(quest.kills, 0);
  assert.equal(quest.stones, 0);
});

test("сектор удара мечом поражает всех в пределах дуги и не задевает тыл", () => {
  const attacker = { x: 0, z: 0 };
  const facing = 0;
  const arc = Math.PI * 0.8;
  assert.equal(isInsideMeleeArc(attacker, facing, { x: 0, z: 2 }, 2.8, arc), true);
  assert.equal(isInsideMeleeArc(attacker, facing, { x: 1.5, z: 1.5 }, 2.8, arc), true);
  assert.equal(isInsideMeleeArc(attacker, facing, { x: 0, z: -2 }, 2.8, arc), false);
  assert.equal(isInsideMeleeArc(attacker, facing, { x: 0, z: 4 }, 2.8, arc), false);
});

test("повреждённое сохранение отклоняется, а значения ограничиваются", () => {
  assert.equal(sanitizeSave(null), null);
  assert.equal(sanitizeSave({ player: { level: 0 } }), null);
  const result = sanitizeSave({
    player: { level: 5, gold: -100, hpPotions: 1000, weaponLevel: 999, hp: 99999 },
    inventory: [],
  });
  assert.equal(result.player.gold, 0);
  assert.equal(result.player.hpPotions, 99);
  assert.equal(result.player.weaponLevel, 12);
  assert.equal(result.player.hp, result.player.maxHp);
  assert.equal(result.quest.stage, 1);
});

test("экипировка меняет характеристики и класс оружия", () => {
  const player = createPlayer();
  player.level = 10;
  player.equipment.weapon = { attack: 20, weaponClass: "saber", bonuses: [{ type: "attackSpeed", value: 5 }] };
  player.equipment.armor = { defense: 12, hp: 20, armorType: "chainmail", bonuses: [] };
  player.equipment.helmet = { defense: 5, hp: 8, bonuses: [] };
  player.equipment.greaves = { defense: 4, hp: 6, bonuses: [] };
  recalculateStats(player);
  assert.equal(player.weaponClass, "saber");
  assert.ok(player.weaponSpeed < 1);
  assert.ok(player.weaponDamage > 1);
  assert.ok(player.attack > BASE_PLAYER.attack);
  assert.ok(player.defense > BASE_PLAYER.defense);
  assert.ok(player.maxHp > BASE_PLAYER.maxHp);
});

test("добыча создаёт предметы всех слотов с корректными параметрами", () => {
  let seed = 123456789;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const slots = new Set();
  const weaponClasses = new Set();
  const armorTypes = new Set();
  let gearCount = 0;
  for (let i = 0; i < 120; i += 1) {
    const drops = rollLoot(i % 2 ? "stone" : "mob", 5, rng);
    for (const drop of drops) {
      if (drop.kind !== "gear") continue;
      gearCount += 1;
      const gear = drop.gear;
      slots.add(gear.type);
      assert.ok(gear.name.length > 0);
      assert.ok(gear.bonus >= 1);
      assert.ok(gear.plus >= 0 && gear.plus <= 9);
      assert.ok(gear.requiredLevel >= 1);
      if (gear.type === "weapon") weaponClasses.add(gear.weaponClass);
      if (gear.type === "armor") armorTypes.add(gear.armorType);
    }
  }
  assert.ok(gearCount > 0);
  assert.deepEqual([...slots].sort(), ["armor", "greaves", "helmet", "weapon"]);
  assert.ok(weaponClasses.has("saber"));
  assert.ok(armorTypes.has("chainmail"));
});

test("сохранение восстанавливает экипировку и её свойства", () => {
  const result = sanitizeSave({
    player: {
      level: 5,
      equipment: {
        weapon: { id: "w1", type: "weapon", name: "Сабля", rarity: 2, bonus: 20, attack: 20, plus: 3, weaponClass: "saber", requiredLevel: 4, bonuses: [] },
      },
    },
    inventory: [],
  });
  assert.equal(result.player.equipment.weapon.weaponClass, "saber");
  assert.equal(result.player.weaponClass, "saber");
  assert.ok(result.player.weaponSpeed < 1);
});
