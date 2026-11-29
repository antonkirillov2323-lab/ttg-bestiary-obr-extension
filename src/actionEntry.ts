import "./styles.css";
import OBR from "@owlbear-rodeo/sdk";
import { assetUrl } from "./assetUrl";
import {
  DEFAULT_PROXY_TEMPLATE,
  getProxyTemplate,
  getShowAllBadges,
  setProxyTemplate,
  setShowAllBadges,
} from "./config";
import { OVERLAY_MODAL_ID } from "./types";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

const proxyInput = element<HTMLInputElement>("proxy");
const showAllInput = element<HTMLInputElement>("show-all");
const status = element("status");
const showOverlayButton = element<HTMLButtonElement>("show-overlay");

function setStatus(message: string, kind: "info" | "success" | "error" = "info"): void {
  status.textContent = message;
  status.dataset.kind = kind;
}

proxyInput.value = getProxyTemplate();
proxyInput.placeholder = DEFAULT_PROXY_TEMPLATE;
showAllInput.checked = getShowAllBadges();

proxyInput.addEventListener("change", () => {
  setProxyTemplate(proxyInput.value);
  setStatus("Настройка CORS-прокси сохранена.", "success");
});

showAllInput.addEventListener("change", () => {
  setShowAllBadges(showAllInput.checked);
  setStatus(
    showAllInput.checked
      ? "Подробные бейджи будут у всех привязанных токенов; полоски HP — у всех."
      : "Подробный бейдж — у выделенного токена; полоски HP — у всех.",
    "success",
  );
});

showOverlayButton.addEventListener("click", () => {
  void OBR.modal.open({
    id: OVERLAY_MODAL_ID,
    url: assetUrl("overlay.html"),
    fullScreen: true,
    hideBackdrop: true,
    hidePaper: true,
    disablePointerEvents: true,
  });
});

OBR.onReady(() => {
  void (async () => {
    const role = await OBR.player.getRole();
    if (role !== "GM") {
      showOverlayButton.hidden = true;
      setStatus("Бейджи доступны только Мастеру (GM).");
      return;
    }
    setStatus("ПКМ по токену → «Найти существо в бестиарии…».");
  })();
});
