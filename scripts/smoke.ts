import assert from "node:assert/strict";
import { formatBadgeText } from "../src/badgeText";
import { parseDiceFormula, rollDiceFormula } from "../src/dice";
import { applyHpDelta, hpCurrent, hpMaximum, parseHpInput } from "../src/hp";
import { parseStatblockText } from "../src/parser";
import { isStatblockData, type HpData } from "../src/types";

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

const hp: HpData = {
  average: 10,
  formula: "3к6",
  rolled: 18,
  current: 10,
  raw: "10 (3к6)",
};
assert.equal(hpMaximum(hp), 18);
assert.equal(hpCurrent(hp), 10);
assert.equal(hpCurrent({ ...hp, current: undefined }), 18);
assert.equal(parseHpInput("12", 10, 18)?.value, 12);
assert.equal(parseHpInput("+2", 10, 18)?.value, 12);
assert.equal(parseHpInput("-2", 10, 18)?.value, 8);
assert.equal(parseHpInput("−2", 10, 18)?.value, 8);
assert.equal(parseHpInput("+20", 10, 18)?.value, 18);
assert.equal(parseHpInput("-20", 10, 18)?.value, 0);
assert.equal(parseHpInput("0", 10, 18)?.value, 0);
assert.equal(parseHpInput("abc", 10, 18), null);
assert.equal(applyHpDelta(10, 18, -1), 9);
assert.equal(applyHpDelta(0, 18, -1), 0);
assert.equal(applyHpDelta(18, 18, 1), 18);

const legacyStatblock = {
  version: 1,
  url: "https://5e14.ttg.club/bestiary/zombie",
  monsterName: "Зомби",
  ac: { value: 8, detail: null, raw: "8" },
  hp: { average: 22, formula: "3d8 + 9", rolled: 22, raw: "22 (3d8 + 9)" },
  speed: { raw: "20 фт.", parts: [{ label: "", value: "20 фт." }] },
  manual: false,
  updatedAt: "2026-01-01T00:00:00.000Z",
};
assert.equal(isStatblockData(legacyStatblock), true);
assert.equal(
  isStatblockData({
    ...legacyStatblock,
    ability: { str: 13, dex: 8, con: 10, int: 5, wiz: 8, cha: 5 },
    damageImmunities: "яд",
    conditionImmunities: "уставший",
    damageVulnerabilities: "дробящий",
  }),
  true,
);
assert.equal(isStatblockData({ ...legacyStatblock, version: 2 }), true);
assert.equal(isStatblockData({ ...legacyStatblock, version: 3 }), true);

const badgeData = {
  ...legacyStatblock,
  version: 3 as const,
  ac: { value: 14, detail: null, raw: "14" },
};
assert.equal(formatBadgeText(badgeData), "22/22 · AC 14");
assert.equal(formatBadgeText({ ...badgeData, ac: null }), "22/22");

console.log("smoke: ok");
