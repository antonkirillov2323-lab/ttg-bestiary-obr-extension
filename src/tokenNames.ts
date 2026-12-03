import OBR, { type Item } from "@owlbear-rodeo/sdk";
import { creatureTypeFor, normalizeCreatureType } from "./creatureTypes";
import { bestiarySlug, findLocalStatblockBySlug } from "./localBestiary";
import { assignTokenNames, type TokenNameCandidate } from "./tokenNameLogic";
import {
  getStatblock,
  METADATA_KEY,
  STATBLOCK_VERSION,
  type StatblockData,
} from "./types";

interface BoundToken {
  item: Item;
  data: StatblockData;
}

/**
 * Tokens saved before the creature-type field existed still need a type.
 * The bundled TTG Club database is the fallback, so no network is involved.
 */
async function resolveCreatureType(data: StatblockData): Promise<string> {
  const direct = normalizeCreatureType(data.creatureType);
  if (direct) return direct;

  const slug = bestiarySlug(data.url);
  if (slug) {
    try {
      const loaded = await findLocalStatblockBySlug(slug);
      const type = normalizeCreatureType(loaded?.creatureType);
      if (type) return type;
    } catch {
      // An unavailable database falls through to the generic adjective list.
    }
  }

  return creatureTypeFor(null);
}

/**
 * Names every bound token after its bestiary creature plus one scene-unique
 * adjective (`Зомби древний`, `Зомби гниющий`). The adjective is persisted in
 * token metadata, so repeated syncs keep the same name instead of reshuffling.
 */
export async function syncTokenNames(): Promise<void> {
  const items = await OBR.scene.items.getItems();

  const bound = (
    await Promise.all(
      items.map(async (item): Promise<BoundToken | null> => {
        const data = getStatblock(item);
        if (!data?.monsterName?.trim()) return null;
        return { item, data };
      }),
    )
  ).filter((entry): entry is BoundToken => entry !== null);

  if (bound.length === 0) return;

  const candidates: TokenNameCandidate[] = await Promise.all(
    bound.map(async ({ item, data }) => ({
      id: item.id,
      baseName: data.monsterName!.trim(),
      creatureType: await resolveCreatureType(data),
      existingAdjective: data.adjective ?? null,
    })),
  );

  const assignments = assignTokenNames(candidates);
  const boundById = new Map(bound.map((entry) => [entry.item.id, entry]));

  const updates: Array<{ id: string; name: string; data: StatblockData }> = [];
  for (const assignment of assignments) {
    const entry = boundById.get(assignment.id);
    if (!entry) continue;

    const nextData: StatblockData = {
      ...entry.data,
      version: STATBLOCK_VERSION,
      creatureType: assignment.creatureType,
      adjective: assignment.adjective,
    };
    const metadataChanged =
      entry.data.version !== nextData.version ||
      entry.data.creatureType !== nextData.creatureType ||
      entry.data.adjective !== nextData.adjective;

    if (entry.item.name !== assignment.name || metadataChanged) {
      updates.push({ id: assignment.id, name: assignment.name, data: nextData });
    }
  }

  if (updates.length === 0) return;

  const updateById = new Map(updates.map((update) => [update.id, update]));
  await OBR.scene.items.updateItems(
    updates.map((update) => update.id),
    (drafts) => {
      for (const draft of drafts) {
        const update = updateById.get(draft.id);
        if (!update) continue;
        draft.name = update.name;
        draft.metadata[METADATA_KEY] = update.data;
      }
    },
  );
}
