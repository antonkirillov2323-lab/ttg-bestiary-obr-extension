import { assetUrl } from "./assetUrl";
import { normalizeCreatureType } from "./creatureTypes";
import { rollDiceFormula } from "./dice";
import type { LoadedStatblock } from "./parser";
import type { AbilityData, AcData, HpData, SpeedData } from "./types";

interface LocalEntry {
  name: string | null;
  ac: AcData | null;
  hp: { average: number | null; formula: string | null; raw: string } | null;
  speed: SpeedData | null;
  ability?: AbilityData | null;
  damageImmunities?: string | null;
  conditionImmunities?: string | null;
  damageVulnerabilities?: string | null;
  type?: string | null;
}

export interface BestiarySuggestion {
  slug: string;
  name: string;
  url: string;
  ac: number | null;
  hpAverage: number | null;
  hpFormula: string | null;
  speed: string | null;
  creatureType: string | null;
}

let cache: Record<string, LocalEntry> | null = null;
let pending: Promise<Record<string, LocalEntry>> | null = null;

function getDatabase(): Promise<Record<string, LocalEntry>> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = fetch(assetUrl("data/bestiary.json?v=13"))
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<Record<string, LocalEntry>>;
      })
      .then((data) => {
        cache = data;
        return data;
      })
      .catch((error: unknown) => {
        pending = null;
        throw error;
      });
  }
  return pending;
}

function normalize(value: string): string {
  return value
    .toLocaleLowerCase("ru-RU")
    .replace(/ё/g, "е")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function toLoaded(slug: string, entry: LocalEntry, url: string): LoadedStatblock {
  const rolled = entry.hp?.formula ? rollDiceFormula(entry.hp.formula)?.total ?? null : null;
  const hp: HpData | null = entry.hp
    ? {
        average: entry.hp.average,
        formula: entry.hp.formula,
        raw: entry.hp.raw,
        rolled: rolled ?? entry.hp.average,
      }
    : null;

  return {
    monsterName: entry.name || slug,
    ac: entry.ac,
    hp,
    speed: entry.speed,
    ability: entry.ability ?? null,
    damageImmunities: entry.damageImmunities ?? null,
    conditionImmunities: entry.conditionImmunities ?? null,
    damageVulnerabilities: entry.damageVulnerabilities ?? null,
    creatureType: normalizeCreatureType(entry.type),
    adjective: null,
    warnings: [],
    source: "local",
    url,
  };
}

export function bestiarySlug(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (!/^5e14\.ttg\.club$/i.test(parsed.hostname)) return null;
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts[0] !== "bestiary" || parts.length < 2) return null;
    return decodeURIComponent(parts[1] ?? "");
  } catch {
    return null;
  }
}

function statblockUrl(slug: string): string {
  return `https://5e14.ttg.club/bestiary/${encodeURIComponent(slug)}`;
}

/** Looks up a monster by its slug in the bundled TTG Club database. */
export async function findLocalStatblockBySlug(slug: string): Promise<LoadedStatblock | null> {
  const entry = (await getDatabase())[slug];
  return entry ? toLoaded(slug, entry, statblockUrl(slug)) : null;
}

/**
 * Looks up a monster by a 5e14.ttg.club URL so older bindings keep refreshing.
 */
export async function findLocalStatblock(url: string): Promise<LoadedStatblock | null> {
  const slug = bestiarySlug(url);
  return slug ? findLocalStatblockBySlug(slug) : null;
}

/**
 * Name suggestions over the bundled TTG Club bestiary. No CORS, no proxy and
 * no typing a URL: the GM enters a name and picks a creature from the list.
 */
export async function searchBestiary(query: string, limit = 8): Promise<BestiarySuggestion[]> {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return [];

  const terms = normalizedQuery.split(" ").filter(Boolean);
  const database = await getDatabase();

  const scored: Array<{ slug: string; entry: LocalEntry; score: number }> = [];
  for (const [slug, entry] of Object.entries(database)) {
    const name = normalize(entry.name ?? "");
    const slugText = normalize(slug);
    const haystack = `${name} ${slugText}`;

    let score = 0;
    if (name === normalizedQuery || slugText === normalizedQuery) {
      score = 1000;
    } else if (name.startsWith(normalizedQuery)) {
      score = 650;
    } else if (slugText.startsWith(normalizedQuery.replace(/ /g, "_"))) {
      score = 600;
    } else if (name.includes(normalizedQuery)) {
      score = 400;
    } else if (terms.every((term) => haystack.includes(term))) {
      score = 260;
    } else if (terms.some((term) => haystack.includes(term))) {
      score = 100;
    }
    if (score === 0) continue;

    scored.push({ slug, entry, score });
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (a.entry.name ?? a.slug).localeCompare(b.entry.name ?? b.slug, "ru"),
  );

  return scored.slice(0, limit).map(({ slug, entry }) => ({
    slug,
    name: entry.name ?? slug,
    url: statblockUrl(slug),
    ac: entry.ac?.value ?? null,
    hpAverage: entry.hp?.average ?? null,
    hpFormula: entry.hp?.formula ?? null,
    speed: entry.speed?.raw ?? null,
    creatureType: normalizeCreatureType(entry.type),
  }));
}
