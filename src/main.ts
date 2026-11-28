import "./styles.css";
import OBR from "@owlbear-rodeo/sdk";
import { assetUrl } from "./assetUrl";
import { setupContextMenu } from "./contextMenu";
import { OVERLAY_MODAL_ID } from "./types";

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

async function start(): Promise<void> {
  setupContextMenu();

  let isGm = (await OBR.player.getRole()) === "GM";
  if (isGm) await openOverlay();

  OBR.player.onChange((player) => {
    if (player.role === "GM" && !isGm) {
      isGm = true;
      void openOverlay();
    } else if (player.role !== "GM" && isGm) {
      isGm = false;
      void OBR.modal.close(OVERLAY_MODAL_ID);
    }
  });
}

OBR.onReady(() => {
  void start();
});
