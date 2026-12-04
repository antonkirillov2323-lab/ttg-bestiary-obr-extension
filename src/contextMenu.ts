import OBR, { type KeyFilter } from "@owlbear-rodeo/sdk";
import { assetUrl } from "./assetUrl";
import { rollDiceFormula } from "./dice";
import { getItemById, saveStatblock } from "./store";
import {
  DETAILS_ITEM_KEY,
  EXTENSION_ID,
  FORM_MODAL_ID,
  HP_MODAL_ID,
  METADATA_KEY,
  getStatblock,
} from "./types";

const LINK_ICON = assetUrl("link.svg");
const REFRESH_ICON = assetUrl("refresh.svg");
const HEART_ICON = assetUrl("heart.svg");
const STATS_ICON = assetUrl("stats.svg");
const DETAILS_URL = assetUrl("details.html?v=15");

const metadataKey: string[] = ["metadata", METADATA_KEY];

const characterOnly: KeyFilter = { key: "layer", value: "CHARACTER" };
const noBinding: KeyFilter = { key: metadataKey, value: undefined };
const hasBinding: KeyFilter = {
  key: metadataKey,
  value: undefined,
  operator: "!=",
};

function openForm(itemId: string, mode: "link" | "refresh"): void {
  const query = new URLSearchParams({ v: "15", item: itemId, mode });
  void OBR.modal.open({
    id: FORM_MODAL_ID,
    url: assetUrl(`form.html?${query.toString()}`),
    width: 480,
    height: 640,
  });
}

function openHpForm(itemId: string): void {
  const query = new URLSearchParams({ v: "15", item: itemId });
  void OBR.modal.open({
    id: HP_MODAL_ID,
    url: assetUrl(`hp.html?${query.toString()}`),
    width: 420,
    height: 460,
  });
}

async function rerollTokenHp(itemId: string): Promise<void> {
  const item = await getItemById(itemId);
  const data = item ? getStatblock(item) : null;
  if (!data?.hp) {
    await OBR.notification.show("У токена нет привязки к бестиарию.", "WARNING");
    return;
  }

  const formula = data.hp.formula?.trim();
  if (!formula) {
    await OBR.notification.show("Формула HP не задана — нечего перебрасывать.", "WARNING");
    return;
  }

  const roll = rollDiceFormula(formula);
  if (!roll) {
    await OBR.notification.show("Не удалось разобрать формулу HP.", "ERROR");
    return;
  }

  await saveStatblock(itemId, {
    ...data,
    hp: { ...data.hp, rolled: roll.total, current: roll.total },
    updatedAt: new Date().toISOString(),
  });
  await OBR.notification.show(`HP переброшены: ${roll.total} (${roll.breakdown})`, "SUCCESS");
}

function rememberDetailsItem(itemId: string): void {
  try {
    localStorage.setItem(DETAILS_ITEM_KEY, itemId);
  } catch {
    // The details embed can also read the current OBR selection.
  }
}

/** Registers GM-only token context menu actions. */
export function setupContextMenu(): void {
  OBR.contextMenu.create({
    id: `${EXTENSION_ID}/context-menu/link`,
    icons: [
      {
        icon: LINK_ICON,
        label: "Найти существо в бестиарии…",
        filter: {
          min: 1,
          max: 1,
          roles: ["GM"],
          every: [characterOnly, noBinding],
        },
      },
    ],
    onClick(context) {
      const item = context.items[0];
      if (item) openForm(item.id, "link");
    },
  });

  OBR.contextMenu.create({
    id: `${EXTENSION_ID}/context-menu/refresh`,
    icons: [
      {
        icon: REFRESH_ICON,
        label: "Обновить данные",
        filter: {
          min: 1,
          max: 1,
          roles: ["GM"],
          every: [hasBinding],
        },
      },
    ],
    onClick(context) {
      const item = context.items[0];
      if (item) openForm(item.id, "refresh");
    },
  });

  OBR.contextMenu.create({
    id: `${EXTENSION_ID}/context-menu/hp-edit`,
    icons: [
      {
        icon: HEART_ICON,
        label: "Изменить текущие HP…",
        filter: {
          min: 1,
          max: 1,
          roles: ["GM"],
          every: [hasBinding],
        },
      },
    ],
    onClick(context) {
      const item = context.items[0];
      if (item) openHpForm(item.id);
    },
  });

  OBR.contextMenu.create({
    id: `${EXTENSION_ID}/context-menu/reroll-hp`,
    icons: [
      {
        icon: HEART_ICON,
        label: "Перебросить HP",
        filter: {
          min: 1,
          max: 1,
          roles: ["GM"],
          every: [hasBinding],
        },
      },
    ],
    async onClick(context) {
      const item = context.items[0];
      if (!item) return;
      await rerollTokenHp(item.id);
    },
  });

  OBR.contextMenu.create({
    id: `${EXTENSION_ID}/context-menu/details`,
    icons: [
      {
        icon: STATS_ICON,
        label: "Характеристики существа",
        filter: {
          min: 1,
          max: 1,
          roles: ["GM"],
          every: [hasBinding],
        },
      },
    ],
    embed: { url: DETAILS_URL, height: 360 },
    onClick(context) {
      const item = context.items[0];
      if (item) rememberDetailsItem(item.id);
    },
  });
}
