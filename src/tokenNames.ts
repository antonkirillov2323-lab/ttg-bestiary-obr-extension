import OBR, { type Item } from "@owlbear-rodeo/sdk";
import { getStatblock } from "./types";

function nameKey(name: string): string {
  return name.toLocaleLowerCase("ru-RU").replace(/\s+/g, " ").trim();
}

/**
 * Names every bound token after its bestiary creature. A single creature keeps
 * the clean name; duplicates get a stable numeric suffix (`Зомби 1`, `Зомби 2`).
 * Item ids are used for ordering so moving tokens does not renumber them.
 */
export async function syncTokenNames(): Promise<void> {
  const items = await OBR.scene.items.getItems();
  const groups = new Map<string, Item[]>();

  for (const item of items) {
    const monsterName = getStatblock(item)?.monsterName;
    if (!monsterName) continue;
    const key = nameKey(monsterName);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  const renames: Array<{ id: string; name: string }> = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));
    const first = sorted[0];
    if (!first) continue;
    const baseName = getStatblock(first)?.monsterName?.trim();
    if (!baseName) continue;

    sorted.forEach((item, index) => {
      const name = sorted.length === 1 ? baseName : `${baseName} ${index + 1}`;
      if (item.name !== name) renames.push({ id: item.id, name });
    });
  }

  if (renames.length === 0) return;

  const ids = renames.map((rename) => rename.id);
  await OBR.scene.items.updateItems(ids, (drafts) => {
    for (const draft of drafts) {
      const rename = renames.find((entry) => entry.id === draft.id);
      if (rename) draft.name = rename.name;
    }
  });
}
