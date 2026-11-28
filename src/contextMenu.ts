import OBR, { type KeyFilter } from "@owlbear-rodeo/sdk";
import { assetUrl } from "./assetUrl";
import { clearStatblock } from "./store";
import {
  EXTENSION_ID,
  FORM_MODAL_ID,
  METADATA_KEY,
} from "./types";

const LINK_ICON = assetUrl("link.svg");
const REFRESH_ICON = assetUrl("refresh.svg");
const CLEAR_ICON = assetUrl("clear.svg");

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
}
