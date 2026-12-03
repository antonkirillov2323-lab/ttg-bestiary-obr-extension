import OBR, { type KeyFilter } from "@owlbear-rodeo/sdk";
import { assetUrl } from "./assetUrl";
import { hpMaximum } from "./hp";
import { clearStatblock, updateCurrentHp } from "./store";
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
const CLEAR_ICON = assetUrl("clear.svg");
const HEART_ICON = assetUrl("heart.svg");
const STATS_ICON = assetUrl("stats.svg");
const DETAILS_URL = assetUrl("details.html?v=12");

const metadataKey: string[] = ["metadata", METADATA_KEY];

const characterOnly: KeyFilter = { key: "layer", value: "CHARACTER" };
const noBinding: KeyFilter = { key: metadataKey, value: undefined };
const hasBinding: KeyFilter = {
  key: metadataKey,
  value: undefined,
  operator: "!=",
};

function openForm(itemId: string, mode: "link" | "refresh"): void {
  const query = new URLSearchParams({ v: "12", item: itemId, mode });
  void OBR.modal.open({
    id: FORM_MODAL_ID,
    url: assetUrl(`form.html?${query.toString()}`),
    width: 480,
    height: 640,
  });
}

function openHpForm(itemId: string): void {
  const query = new URLSearchParams({ v: "12", item: itemId });
  void OBR.modal.open({
    id: HP_MODAL_ID,
    url: assetUrl(`hp.html?${query.toString()}`),
    width: 420,
    height: 460,
  });
}

/** Opens the TTG Club page in a real browser tab, not an Owlbear modal. */
function openExternal(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return;

  try {
    // Browsers return null for `noopener` popups even when the tab did open,
    // so the return value cannot be used to decide whether to fall back.
    window.open(parsed.toString(), "_blank", "noopener,noreferrer");
    return;
  } catch {
    // Some embedded browsers reject window.open; fall back to an anchor click.
  }

  const anchor = document.createElement("a");
  anchor.href = parsed.toString();
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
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
        label: "Обновить данные / перебросить HP из бестиария",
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
    id: `${EXTENSION_ID}/context-menu/clear`,
    icons: [
      {
        icon: CLEAR_ICON,
        label: "Очистить привязку к бестиарию",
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
      await clearStatblock(item.id);
      await OBR.notification.show("Привязка к бестиарию удалена", "INFO");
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
    id: `${EXTENSION_ID}/context-menu/hp-full`,
    icons: [
      {
        icon: HEART_ICON,
        label: "Текущие HP: максимум",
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
      await updateCurrentHp(item.id, (hp) => hpMaximum(hp));
    },
  });

  OBR.contextMenu.create({
    id: `${EXTENSION_ID}/context-menu/open-ttg`,
    icons: [
      {
        icon: LINK_ICON,
        label: "Открыть существо на TTG Club",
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
      const url = item ? getStatblock(item)?.url : null;
      if (url) openExternal(url);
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
