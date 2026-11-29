import "./styles.css";
import OBR from "@owlbear-rodeo/sdk";
import { DEFAULT_PROXY_TEMPLATE, getProxyTemplate, setProxyTemplate } from "./config";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

const proxyInput = element<HTMLInputElement>("proxy");
const status = element("status");

function setStatus(message: string, kind: "info" | "success" | "error" = "info"): void {
  status.textContent = message;
  status.dataset.kind = kind;
}

proxyInput.value = getProxyTemplate();
proxyInput.placeholder = DEFAULT_PROXY_TEMPLATE;

proxyInput.addEventListener("change", () => {
  setProxyTemplate(proxyInput.value);
  setStatus("Настройка CORS-прокси сохранена.", "success");
});

OBR.onReady(() => {
  void (async () => {
    const role = await OBR.player.getRole();
    if (role !== "GM") {
      setStatus("Бестиарий доступен только Мастеру (GM).");
      return;
    }
    setStatus(
      "ПКМ по токену → «Найти существо в бестиарии…», «Характеристики существа» или ссылка на TTG Club.",
    );
  })();
});
