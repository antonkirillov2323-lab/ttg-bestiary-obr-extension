import "./styles.css";
import OBR from "@owlbear-rodeo/sdk";
import { setupContextMenu } from "./contextMenu";
import { setupSceneBadges } from "./sceneBadges";
import { syncTokenNames } from "./tokenNames";
import { OVERLAY_MODAL_ID } from "./types";

/** Closes the v10 fullscreen badge modal left over from an earlier session. */
async function closeLegacyOverlay(): Promise<void> {
  try {
    await OBR.modal.close(OVERLAY_MODAL_ID);
  } catch {
    // No legacy modal is open; nothing to clean up.
  }
}

async function start(): Promise<void> {
  setupContextMenu();
  const disposeBadges = setupSceneBadges();
  void closeLegacyOverlay();

  const syncNames = async (): Promise<void> => {
    try {
      await syncTokenNames();
    } catch {
      // Scene may be loading; the next scene-ready change will retry.
    }
  };

  OBR.player.onChange((player) => {
    if (player.role !== "GM") return;
    void syncNames();
  });
  OBR.scene.onReadyChange(() => void syncNames());
  void syncNames();

  window.addEventListener("beforeunload", disposeBadges);
}

OBR.onReady(() => {
  void start();
});
