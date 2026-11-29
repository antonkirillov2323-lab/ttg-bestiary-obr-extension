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

  let isGm = false;
  let syncTimer = 0;

  const syncNames = async (): Promise<void> => {
    if (!isGm) return;
    try {
      await syncTokenNames();
    } catch {
      // Scene may be loading; the next item change will retry.
    }
  };

  const scheduleSyncNames = (): void => {
    if (!isGm || syncTimer) return;
    syncTimer = window.setTimeout(() => {
      syncTimer = 0;
      void syncNames();
    }, 50);
  };

  OBR.player.onChange((player) => {
    isGm = player.role === "GM";
    if (isGm) void syncNames();
  });
  OBR.scene.onReadyChange(() => void syncNames());
  // Duplicating a bound token does not emit a scene-ready or player change, so
  // renumber names whenever the scene items change too.
  OBR.scene.items.onChange(() => scheduleSyncNames());
  void (async () => {
    try {
      isGm = (await OBR.player.getRole()) === "GM";
    } catch {
      return;
    }
    if (isGm) void syncNames();
  })();

  window.addEventListener("beforeunload", disposeBadges);
}

OBR.onReady(() => {
  void start();
});
