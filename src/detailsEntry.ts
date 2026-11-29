import "./styles.css";
import OBR, { type Item } from "@owlbear-rodeo/sdk";
import { hpCurrent, hpMaximum } from "./hp";
import { DETAILS_ITEM_KEY, getStatblock, type StatblockData } from "./types";

const root = document.getElementById("details");
if (!root) throw new Error("Missing details root");

const params = new URLSearchParams(location.search);
const ABILITY_LABELS = [
  ["str", "СИЛ"],
  ["dex", "ЛОВ"],
  ["con", "ТЕЛ"],
  ["int", "ИНТ"],
  ["wiz", "МУД"],
  ["cha", "ХАР"],
] as const;

function node(className: string, text: string): HTMLDivElement {
  const element = document.createElement("div");
  element.className = className;
  element.textContent = text;
  return element;
}

function storedItemId(): string | null {
  try {
    return localStorage.getItem(DETAILS_ITEM_KEY);
  } catch {
    return null;
  }
}

function speedText(data: StatblockData): string {
  if (!data.speed) return "—";
  return data.speed.parts
    .map((part) => (part.label ? `${part.label} ${part.value}` : part.value))
    .join(" · ") || "—";
}

function abilityText(data: StatblockData): string {
  if (!data.ability) return "—";
  return ABILITY_LABELS
    .map(([key, label]) => `${label} ${data.ability?.[key] ?? "—"}`)
    .join(" · ");
}

function row(label: string, value: string | null | undefined): HTMLDivElement {
  const element = document.createElement("div");
  element.className = "details__row";
  element.append(node("details__key", label), node("details__value", value?.trim() || "—"));
  return element;
}

function renderItem(item: Item, data: StatblockData): void {
  const current = hpCurrent(data.hp);
  const maximum = hpMaximum(data.hp);
  const ac = data.ac?.value !== null && data.ac?.value !== undefined
    ? String(data.ac.value)
    : "—";

  const fragment = document.createDocumentFragment();
  fragment.append(
    node("details__name", data.monsterName || item.name),
    node(
      "details__meta",
      `AC ${ac} · HP ${current === null ? "—" : maximum === null ? current : `${current}/${maximum}`} · SPD ${speedText(data)}`,
    ),
    node("details__section", "Характеристики"),
    node("details__abilities", abilityText(data)),
    node("details__section", "Защита"),
    row("Иммунитет к урону", data.damageImmunities),
    row("Иммунитет к состояниям", data.conditionImmunities),
    row("Уязвимости", data.damageVulnerabilities),
  );

  const link = document.createElement("a");
  link.className = "details__link";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = "Открыть на TTG Club ↗";
  try {
    const parsed = new URL(data.url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      link.href = parsed.toString();
      fragment.append(link);
    }
  } catch {
    // A manually entered invalid URL simply omits the link.
  }

  root!.replaceChildren(fragment);
}

async function render(): Promise<void> {
  if (!OBR.isAvailable) {
    root!.textContent = "Это окно открывается внутри Owlbear Rodeo.";
    return;
  }

  try {
    const candidates: string[] = [];
    const explicit = params.get("item");
    if (explicit) candidates.push(explicit);
    // The context menu click writes this id immediately before the embed opens;
    // prefer it over a possibly stale multi-token selection.
    const stored = storedItemId();
    if (stored) candidates.push(stored);
    const selection = await OBR.player.getSelection();
    for (const id of selection ?? []) candidates.push(id);

    const items = await OBR.scene.items.getItems();
    for (const id of candidates) {
      const item = items.find((candidate) => candidate.id === id);
      const data = item ? getStatblock(item) : null;
      if (item && data) {
        renderItem(item, data);
        return;
      }
    }
    root!.textContent = "Выделите токен с привязкой к бестиарию.";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    root!.textContent = `Не удалось загрузить данные: ${message}`;
  }
}

OBR.onReady(() => {
  void render();
  OBR.player.onChange(() => void render());
  OBR.scene.items.onChange(() => void render());
  OBR.scene.onReadyChange(() => void render());

  // The context-menu click may set the stored item id just after this frame
  // loads, so retry briefly instead of relying on a single render.
  let attempts = 0;
  const timer = window.setInterval(() => {
    attempts += 1;
    void render();
    if (attempts >= 20) window.clearInterval(timer);
  }, 100);
});
