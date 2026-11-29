import OBR, { type KeyFilter } from "@owlbear-rodeo/sdk";
import { assetUrl } from "./assetUrl";
import { applyHpDelta, hpCurrent, hpMaximum } from "./hp";
import { clearStatblock, updateCurrentHp } from "./store";
import {
  EXTENSION_ID,
  FORM_MODAL_ID,
  HP_MODAL_ID,
  METADATA_KEY,
} from "./types";

const LINK_ICON = assetUrl("link.svg");
const REFRESH_ICON = assetUrl("refresh.svg");
const CLEAR_ICON = assetUrl("clear.svg");
const HEART_ICON = assetUrl("heart.svg");

const metadataKey: string[] = ["metadata", METADATA_KEY];

const characterOnly: KeyFilter = { key: "layer", value: "CHARACTER" };
const noBinding: KeyFilter = { key: metadataKey, value: undefined };
const hasBinding: KeyFilter = {
  key: metadataKey,
  value: undefined,
  operator: "!=",
};

function openForm(itemId: string, mode: "link" | "refresh"): void {
  const query = new URLSearchParams({ item: itemId, mode });
  void OBR.modal.open({
    id: FORM_MODAL_ID,
    url: assetUrl(`form.html?${query.toString()}`),
    width: 480,
    height: 640,
  });
}

function openHpForm(itemId: string): void {
  const query = new URLSearchParams({ item: itemId });
  void OBR.modal.open({
    id: HP_MODAL_ID,
    url: assetUrl(`hp.html?${query.toString()}`),
    width: 420,
    height: 460,
  });
}

/** Registers GM-only token context menu actions. */
export function setupContextMenu(): void {
  OBR.contextMenu.create({
    id: `${EXTENSION_ID}/context-menu/link`,
    icons: [
      {
        icon: LINK_ICON,
        label: "Вставить ссылку из бестиария (5e14.ttg.club)",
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
    id: `${EXTENSION_ID}/context-menu/hp-dec`,
    icons: [
      {
        icon: HEART_ICON,
        label: "Текущие HP: −1",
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
      await updateCurrentHp(item.id, (hp) =>
        applyHpDelta(hpCurrent(hp), hpMaximum(hp), -1),
      );
    },
  });

  OBR.contextMenu.create({
    id: `${EXTENSION_ID}/context-menu/hp-inc`,
    icons: [
      {
        icon: HEART_ICON,
        label: "Текущие HP: +1",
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
      await updateCurrentHp(item.id, (hp) =>
        applyHpDelta(hpCurrent(hp), hpMaximum(hp), 1),
      );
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
}
