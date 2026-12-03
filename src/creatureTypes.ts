import aberration from "./data/adjectives/Аберрация.json";
import giant from "./data/adjectives/Великан.json";
import humanoid from "./data/adjectives/Гуманоид.json";
import dragon from "./data/adjectives/Дракон.json";
import beast from "./data/adjectives/Зверь.json";
import fiend from "./data/adjectives/Исчадие.json";
import construct from "./data/adjectives/Конструкт.json";
import monster from "./data/adjectives/Монстр.json";
import celestial from "./data/adjectives/Небожитель.json";
import undead from "./data/adjectives/Нежить.json";
import plant from "./data/adjectives/Растение.json";
import ooze from "./data/adjectives/Слизь.json";
import fey from "./data/adjectives/Фея.json";
import elemental from "./data/adjectives/Элементаль.json";

export const FALLBACK_CREATURE_TYPE = "Монстр";

const ADJECTIVES: Record<string, readonly string[]> = {
  Аберрация: aberration,
  Великан: giant,
  Гуманоид: humanoid,
  Дракон: dragon,
  Зверь: beast,
  Исчадие: fiend,
  Конструкт: construct,
  Монстр: monster,
  Небожитель: celestial,
  Нежить: undead,
  Растение: plant,
  Слизь: ooze,
  Фея: fey,
  Элементаль: elemental,
};

/** TTG Club type strings that do not have their own adjective list. */
const TYPE_ALIASES: Record<string, string> = {
  аберрация: "Аберрация",
  великан: "Великан",
  гуманоид: "Гуманоид",
  дракон: "Дракон",
  зверь: "Зверь",
  исчадие: "Исчадие",
  конструкт: "Конструкт",
  монстр: "Монстр",
  небожитель: "Небожитель",
  нежить: "Нежить",
  растение: "Растение",
  слизь: "Слизь",
  фея: "Фея",
  элементаль: "Элементаль",
  чудовище: "Монстр",
  "стая крошечных зверей": "Зверь",
  рой: "Зверь",
};

function normalizeKey(value: string): string {
  return value
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/\([^)]*\)/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Converts a TTG Club creature type into one of the 14 bundled type keys. */
export function normalizeCreatureType(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return TYPE_ALIASES[normalizeKey(value)] ?? null;
}

/** Unknown types still get distinct names from the generic monster list. */
export function creatureTypeFor(value: unknown): string {
  return normalizeCreatureType(value) ?? FALLBACK_CREATURE_TYPE;
}

export function adjectiveKey(value: string): string {
  return value.toLocaleLowerCase("ru-RU").replace(/ё/g, "е").trim();
}

export function adjectivesFor(type: unknown): readonly string[] {
  return ADJECTIVES[creatureTypeFor(type)] ?? ADJECTIVES[FALLBACK_CREATURE_TYPE]!;
}

export function isAdjectiveFor(type: unknown, adjective: string): boolean {
  const key = adjectiveKey(adjective);
  return adjectivesFor(type).some((candidate) => adjectiveKey(candidate) === key);
}

export function allAdjectives(): readonly string[] {
  return Object.values(ADJECTIVES).flat();
}

function defaultRandom(): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return values[0]! / 0x100000000;
  }
  return Math.random();
}

/**
 * Chooses an adjective nobody else on the scene uses. A creature's own list
 * comes first; the other lists are only a fallback when that one is exhausted.
 */
export function pickAdjective(
  type: unknown,
  used: Set<string>,
  random: () => number = defaultRandom,
): string | null {
  for (const pool of [adjectivesFor(type), allAdjectives()]) {
    const free = pool.filter((value) => !used.has(adjectiveKey(value)));
    if (free.length === 0) continue;
    const index = Math.min(free.length - 1, Math.floor(random() * free.length));
    const chosen = free[index]!;
    used.add(adjectiveKey(chosen));
    return chosen;
  }
  return null;
}
