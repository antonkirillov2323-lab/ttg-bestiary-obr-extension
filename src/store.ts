import OBR, { type Item } from "@owlbear-rodeo/sdk";
import { clampHp, hpMaximum } from "./hp";
import {
  METADATA_KEY,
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
    version: 1,
    url,
    monsterName: parsed.monsterName,
    ac: parsed.ac,
    hp: withCurrentHp(parsed.hp),
    speed: parsed.speed,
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
}

export async function clearStatblock(itemId: string): Promise<void> {
  await OBR.scene.items.updateItems([itemId], (items) => {
    if (items[0]) {
      delete items[0].metadata[METADATA_KEY];
    }
  });
}

export async function getItemById(itemId: string): Promise<Item | null> {
  const items = await OBR.scene.items.getItems([itemId]);
  return items[0] ?? null;
}
