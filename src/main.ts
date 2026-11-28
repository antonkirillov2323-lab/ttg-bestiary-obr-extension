import "./styles.css";
import OBR from "@owlbear-rodeo/sdk";
import { assetUrl } from "./assetUrl";
import { getShowAllBadges } from "./config";
import { setupContextMenu } from "./contextMenu";
import { getStatblock, OVERLAY_MODAL_ID } from "./types";

const OVERLAY_OPTIONS = {
  id: OVERLAY_MODAL_ID,
  url: assetUrl("overlay.html"),
  fullScreen: true,
  hideBackdrop: true,
  hidePaper: true,
  disablePointerEvents: true,
} as const;

async function openOverlay(): Promise<void> {
  await OBR.modal.open(OVERLAY_OPTIONS);
}

async function closeOverlay(): Promise<void> {
  await OBR.modal.close(OVERLAY_MODAL_ID);
}

/**
 * The overlay is only useful while at least one bound token is visible.
 * Keeping an empty full-screen modal open looks like a blank screen over the
 * room, so open it lazily and close it again as soon as nothing is shown.
 */
async function syncOverlay(isGm: boolean, overlayOpen: boolean): Promise<boolean> {
  if (!isGm) {
    if (overlayOpen) await closeOverlay();
    return false;
  }

  const [items, selected] = await Promise.all([
    OBR.scene.items.getItems(),
    OBR.player.getSelection(),
  ]);
  const showAll = getShowAllBadges();
  const selection = new Set(selected ?? []);
  const hasVisibleBadge = items.some(
    (item) => getStatblock(item) !== null && (showAll || selection.has(item.id)),
  );

  if (hasVisibleBadge && !overlayOpen) {
    await openOverlay();
    return true;
  }
  if (!hasVisibleBadge && overlayOpen) {
    await closeOverlay();
    return false;
  }
  return overlayOpen;
}

async function start(): Promise<void> {
  setupContextMenu();

  let isGm = (await OBR.player.getRole()) === "GM";
  let overlayOpen = false;

  const sync = async (): Promise<void> => {
    try {
      overlayOpen = await syncOverlay(isGm, overlayOpen);
    } catch {
      // Scene may be loading or switching; the next tick will recover.
    }
  };

  await sync();
  window.setInterval(() => void sync(), 500);

  OBR.player.onChange((player) => {
    const nextIsGm = player.role === "GM";
    if (nextIsGm !== isGm) {
      isGm = nextIsGm;
      void sync();
    }
  });
}

OBR.onReady(() => {
  void start();
});
