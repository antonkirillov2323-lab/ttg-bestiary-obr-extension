import assert from "node:assert/strict";
import { parseDiceFormula, rollDiceFormula } from "../src/dice";
import { parseStatblockText } from "../src/parser";

const standard = parseStatblockText(
  ["Класс доспеха11", "Хиты19 (3к10 + 3)", "Скорость30 фт., летая 60 фт."].join("\n"),
  "Гигантская муха",
);

assert.equal(standard.monsterName, "Гигантская муха");
assert.equal(standard.ac?.value, 11);
assert.equal(standard.hp?.average, 19);
assert.equal(standard.hp?.formula, "3к10 + 3");
assert.equal(standard.speed?.parts.length, 2);
assert.equal(standard.speed?.parts[1]?.label, "летая");

const withDetail = parseStatblockText(
  ["Класс доспеха15 (натуральный панцирь)", "Хиты45 (6d8 + 18)", "Speed30 ft."].join("\n"),
);
assert.equal(withDetail.ac?.value, 15);
assert.equal(withDetail.ac?.detail, "натуральный панцирь");
assert.equal(withDetail.hp?.formula, "6d8 + 18");
assert.equal(withDetail.speed?.parts[0]?.value, "30 ft.");

const nonstandard = parseStatblockText(
  ["Класс доспеха13 + бонус мастерства (природный доспех)", "Хиты10 + пятикратный уровень шамана"].join("\n"),
);
assert.equal(nonstandard.ac?.value, 13);
assert.equal(nonstandard.ac?.detail, "природный доспех");
assert.equal(nonstandard.hp?.formula, null);
assert.ok(nonstandard.warnings.length > 0);

const formula = parseDiceFormula("3к10 + 3");
assert.ok(formula);
assert.equal(formula.terms.length, 1);
assert.equal(formula.terms[0]?.sides, 10);
assert.equal(formula.modifier, 3);
assert.equal(parseDiceFormula("10 + пятикратный уровень"), null);
assert.equal(parseDiceFormula("2к6-1")?.modifier, -1);

for (let i = 0; i < 50; i += 1) {
  const roll = rollDiceFormula("3к10 + 3");
  assert.ok(roll);
  assert.ok(roll.total >= 6 && roll.total <= 33, `unexpected roll ${roll.total}`);
}

console.log("smoke: ok");
