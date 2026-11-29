import "./styles.css";
import OBR from "@owlbear-rodeo/sdk";
import { applyHpDelta, hpCurrent, hpMaximum, parseHpInput } from "./hp";
import { getItemById, updateCurrentHp } from "./store";
import { getStatblock, HP_MODAL_ID, type HpData } from "./types";

const itemId = new URLSearchParams(location.search).get("item") ?? "";

const targetName = document.querySelector<HTMLElement>("#target-name");
const maxNode = document.querySelector<HTMLElement>("#hp-max");
const nowNode = document.querySelector<HTMLElement>("#hp-now");
const input = document.querySelector<HTMLInputElement>("#hp-input");
const status = document.querySelector<HTMLElement>("#hp-status");
const applyButton = document.querySelector<HTMLButtonElement>("#hp-apply");
const decButton = document.querySelector<HTMLButtonElement>("#hp-dec");
const incButton = document.querySelector<HTMLButtonElement>("#hp-inc");
const fullButton = document.querySelector<HTMLButtonElement>("#hp-full");
const closeButton = document.querySelector<HTMLButtonElement>("#hp-close");

type StatusKind = "info" | "success" | "error";

function setStatus(message: string, kind: StatusKind = "info"): void {
  if (!status) return;
  status.textContent = message;
  status.dataset.kind = kind;
}

function setBusy(busy: boolean): void {
  for (const button of [applyButton, decButton, incButton, fullButton]) {
    if (button) button.disabled = busy;
  }
}

async function refresh(): Promise<void> {
  if (!itemId) {
    setStatus("Токен не указан.", "error");
    return;
  }

  const item = await getItemById(itemId);
  const data = item ? getStatblock(item) : null;
  if (!data?.hp) {
    setStatus("У токена нет привязки к бестиарию.", "error");
    return;
  }

  if (targetName) targetName.textContent = data.monsterName || item?.name || "Токен";
  const maximum = hpMaximum(data.hp);
  if (maxNode) maxNode.textContent = maximum === null ? "—" : String(maximum);
  const current = hpCurrent(data.hp);
  if (nowNode) nowNode.textContent = current === null ? "—" : String(current);
}

async function change(transform: (hp: HpData) => number | null): Promise<void> {
  if (!itemId || !input) return;
  setBusy(true);
  try {
    const ok = await updateCurrentHp(itemId, (hp) => transform(hp));
    if (!ok) {
      setStatus("Не удалось применить значение. Проверьте ввод.", "error");
      return;
    }
    input.value = "";
    await refresh();
    setStatus("Текущие HP обновлены.", "success");
  } catch {
    setStatus("Не удалось сохранить текущие HP.", "error");
  } finally {
    setBusy(false);
  }
}

async function applyRaw(): Promise<void> {
  const raw = input?.value.trim() ?? "";
  if (!raw) {
    setStatus("Введите число, +2 или -2.", "error");
    return;
  }
  await change((hp) => parseHpInput(raw, hpCurrent(hp), hpMaximum(hp))?.value ?? null);
}

applyButton?.addEventListener("click", () => void applyRaw());
input?.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  event.preventDefault();
  void applyRaw();
});
decButton?.addEventListener("click", () => {
  void change((hp) => applyHpDelta(hpCurrent(hp), hpMaximum(hp), -1));
});
incButton?.addEventListener("click", () => {
  void change((hp) => applyHpDelta(hpCurrent(hp), hpMaximum(hp), 1));
});
fullButton?.addEventListener("click", () => {
  void change((hp) => hpMaximum(hp));
});
closeButton?.addEventListener("click", () => {
  void OBR.modal.close(HP_MODAL_ID);
});

OBR.onReady(() => {
  void (async () => {
    const role = await OBR.player.getRole();
    if (role !== "GM") {
      setStatus("Изменять HP может только Мастер (GM).", "error");
      setBusy(true);
      return;
    }
    await refresh();
  })();
});
