import OBR, { type Item } from "@owlbear-rodeo/sdk";
import { clampHp, hpMaximum } from "./hp";
import { syncTokenNames } from "./tokenNames";
import {
  DETAILS_ITEM_KEY,
  getStatblock,
  METADATA_KEY,
  STATBLOCK_VERSION,
  type HpData,
  type ParsedStatblock,
  type StatblockData,
} from "./types";

function withCurrentHp(hp: HpData | null): HpData | null {
  if (!hp) return null;
  const maximum = hpMaximum(hp);
  const current = hp.current ?? maximum;
  return {
    ...hp,
    current: current === null ? null : clampHp(current, maximum),
  };
}

/** Converts parser output into the object persisted in token metadata. */
export function createStatblockData(
  parsed: ParsedStatblock,
  url: string,
  manual = false,
): StatblockData {
  return {
    version: STATBLOCK_VERSION,
    url,
    monsterName: parsed.monsterName,
    ac: parsed.ac,
    hp: withCurrentHp(parsed.hp),
    speed: parsed.speed,
    ability: parsed.ability,
    damageImmunities: parsed.damageImmunities,
    conditionImmunities: parsed.conditionImmunities,
    damageVulnerabilities: parsed.damageVulnerabilities,
    creatureType: parsed.creatureType,
    adjective: parsed.adjective,
    manual,
    updatedAt: new Date().toISOString(),
  };
}

export async function saveStatblock(
  itemId: string,
  data: StatblockData,
): Promise<void> {
  await OBR.scene.items.updateItems([itemId], (items) => {
    if (items[0]) {
      items[0].metadata[METADATA_KEY] = data;
    }
  });
  await syncTokenNames();
}

export async function clearStatblock(itemId: string): Promise<void> {
  await OBR.scene.items.updateItems([itemId], (items) => {
    if (items[0]) {
      delete items[0].metadata[METADATA_KEY];
    }
  });
  try {
    if (localStorage.getItem(DETAILS_ITEM_KEY) === itemId) {
      localStorage.removeItem(DETAILS_ITEM_KEY);
    }
  } catch {
    // Embeds without localStorage can still use their explicit item query.
  }
  await syncTokenNames();
}

export async function getItemById(itemId: string): Promise<Item | null> {
  const items = await OBR.scene.items.getItems([itemId]);
  return items[0] ?? null;
}

/** Applies a change to current HP, always reading the latest token metadata. */
export async function updateCurrentHp(
  itemId: string,
  transform: (hp: HpData) => number | null,
): Promise<boolean> {
  const item = await getItemById(itemId);
  const data = item ? getStatblock(item) : null;
  if (!data?.hp) return false;

  const next = transform(data.hp);
  if (next === null || !Number.isFinite(next)) return false;

  await saveStatblock(itemId, {
    ...data,
    hp: { ...data.hp, current: next },
    updatedAt: new Date().toISOString(),
  });
  return true;
}
