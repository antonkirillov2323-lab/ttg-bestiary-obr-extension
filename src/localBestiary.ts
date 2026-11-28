import { assetUrl } from "./assetUrl";
import { rollDiceFormula } from "./dice";
import type { LoadedStatblock } from "./parser";
import type { AcData, HpData, SpeedData } from "./types";

interface LocalEntry {
  name: string | null;
  ac: AcData | null;
  hp: { average: number | null; formula: string | null; raw: string } | null;
  speed: SpeedData | null;
}

let cache: Record<string, LocalEntry> | null = null;
let pending: Promise<Record<string, LocalEntry>> | null = null;

function getDatabase(): Promise<Record<string, LocalEntry>> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = fetch(assetUrl("data/bestiary.json?v=6"))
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

/**
 * Looks up a monster in the bundled database so binding works without any
 * cross-origin request (and therefore without CORS or a proxy).
 */
export async function findLocalStatblock(url: string): Promise<LoadedStatblock | null> {
  const slug = bestiarySlug(url);
  if (!slug) return null;

  const entry = (await getDatabase())[slug];
  if (!entry) return null;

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
    monsterName: entry.name,
    ac: entry.ac,
    hp,
    speed: entry.speed,
    warnings: [],
    source: "local",
    url,
  };
}
