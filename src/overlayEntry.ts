import "./styles.css";
import OBR from "@owlbear-rodeo/sdk";
import { setupGmOverlay } from "./gmOverlay";

OBR.onReady(() => {
  // setupGmOverlay creates DOM only after confirming the GM role.
  setupGmOverlay();
});
