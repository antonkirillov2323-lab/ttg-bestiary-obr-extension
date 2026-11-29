import "./styles.css";
import OBR from "@owlbear-rodeo/sdk";
import { assetUrl } from "./assetUrl";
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
 * The overlay carries the always-visible GM HP bars. It stays open whenever
 * the scene has at least one bound token, so the bars do not depend on the
 * current selection. Players never open it.
 */
async function syncOverlay(isGm: boolean, overlayOpen: boolean): Promise<boolean> {
  if (!isGm) {
    if (overlayOpen) await closeOverlay();
    return false;
  }

  const items = await OBR.scene.items.getItems();
  const hasBoundToken = items.some((item) => getStatblock(item) !== null);

  if (hasBoundToken && !overlayOpen) {
    await openOverlay();
    return true;
  }
  if (!hasBoundToken && overlayOpen) {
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
