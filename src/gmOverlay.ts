import OBR, { type Item } from "@owlbear-rodeo/sdk";
import { getShowAllBadges } from "./config";
import { applyHpDelta, hpCurrent, hpMaximum, parseHpInput } from "./hp";
import { getItemById, saveStatblock } from "./store";
import {
  getStatblock,
  SHOW_ALL_SETTING_KEY,
  type HpData,
  type StatblockData,
} from "./types";

const ICONS = {
  shield:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4.5 5v6.2c0 5 3.2 8.7 7.5 10.8 4.3-2.1 7.5-5.8 7.5-10.8V5L12 2Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 6v11M8.5 9h7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  heart:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-9.7A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.9C19.5 15.4 12 20 12 20Z" fill="currentColor"/></svg>',
  boot:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h5v8l5.5 2.2c1.4.6 2.2 1.9 2.2 3.4V20H6.5c-1.4 0-2.5-1.1-2.5-2.5V3H7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M4 15h15M7 3v5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
};

interface Placement {
  item: Item;
  data: StatblockData;
  left: number;
  top: number;
  selected: boolean;
}

function speedText(data: StatblockData): string {
  if (!data.speed) return "—";
  return (
    data.speed.parts
      .map((part) => (part.label ? `${part.label} ${part.value}` : part.value))
      .join(" · ") || "—"
  );
}

function makeStat(
  icon: string,
  label: string,
  value: string | HTMLElement,
  tooltip: string,
  onClick?: () => void,
): HTMLElement {
  const element = document.createElement(onClick ? "button" : "div");
  element.className = "obr-gm-badge__stat";
  if (onClick) {
    (element as HTMLButtonElement).type = "button";
  }
  element.title = tooltip;

  const iconNode = document.createElement("span");
  iconNode.className = "obr-gm-badge__icon";
  iconNode.innerHTML = icon;

  const labelNode = document.createElement("span");
  labelNode.className = "obr-gm-badge__label";
  labelNode.textContent = label;

  const valueNode = document.createElement("span");
  valueNode.className = "obr-gm-badge__value";
  if (typeof value === "string") {
    valueNode.textContent = value;
  } else {
    valueNode.append(value);
  }

  element.append(iconNode, labelNode, valueNode);
  if (onClick) {
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      onClick();
    });
  }
  return element;
}

function hpValueElement(hp: HpData | null): HTMLElement {
  const value = document.createElement("span");
  value.className = "obr-gm-badge__hp-value";

  const current = hpCurrent(hp);
  const maximum = hpMaximum(hp);

  const currentNode = document.createElement("span");
  currentNode.className = "obr-gm-badge__hp-current";
  currentNode.textContent = current === null ? "—" : String(current);
  value.append(currentNode);

  if (maximum !== null) {
    const maximumNode = document.createElement("span");
    maximumNode.className = "obr-gm-badge__hp-max";
    maximumNode.textContent = `/${maximum}`;
    value.append(maximumNode);
  }

  return value;
}

async function updateCurrentHp(
  itemId: string,
  fallback: StatblockData,
  transform: (hp: HpData) => number | null,
): Promise<boolean> {
  const latestItem = await getItemById(itemId);
  const latestData = latestItem ? getStatblock(latestItem) : null;
  const base = latestData ?? fallback;
  if (!base.hp) return false;

  const next = transform(base.hp);
  if (next === null || !Number.isFinite(next)) return false;

  const updated: StatblockData = {
    ...base,
    hp: { ...base.hp, current: next },
    updatedAt: new Date().toISOString(),
  };
  await saveStatblock(itemId, updated);
  return true;
}

function createHpEditor(placement: Placement): HTMLElement | null {
  if (!placement.data.hp) return null;

  const editor = document.createElement("div");
  editor.className = "obr-gm-badge__hp-editor";

  const label = document.createElement("span");
  label.className = "obr-gm-badge__hp-editor-label";
  label.textContent = "Текущее HP";

  const input = document.createElement("input");
  input.className = "obr-gm-badge__hp-input";
  input.type = "text";
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.placeholder = "±HP";
  input.title = "Введите число, +2 или -2 и нажмите Enter";
  input.setAttribute("aria-label", "Текущее HP: число, +2 или -2");

  const minus = document.createElement("button");
  minus.type = "button";
  minus.className = "obr-gm-badge__hp-button";
  minus.textContent = "−";
  minus.title = "Уменьшить текущее HP на 1";

  const plus = document.createElement("button");
  plus.type = "button";
  plus.className = "obr-gm-badge__hp-button";
  plus.textContent = "+";
  plus.title = "Увеличить текущее HP на 1";

  let busy = false;

  async function applyRaw(): Promise<boolean> {
    const raw = input.value.trim();
    if (!raw || busy) return false;
    busy = true;
    try {
      const ok = await updateCurrentHp(placement.item.id, placement.data, (hp) =>
        parseHpInput(raw, hpCurrent(hp), hpMaximum(hp))?.value ?? null,
      );
      if (ok) {
        input.value = "";
        input.classList.remove("is-invalid");
      } else {
        input.classList.add("is-invalid");
        input.title = "Введите число, +2 или -2";
      }
      return ok;
    } catch {
      await OBR.notification.show("Не удалось сохранить текущее HP.", "ERROR");
      return false;
    } finally {
      busy = false;
    }
  }

  async function applyDelta(delta: number): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      await updateCurrentHp(placement.item.id, placement.data, (hp) =>
        applyHpDelta(hpCurrent(hp), hpMaximum(hp), delta),
      );
    } catch {
      await OBR.notification.show("Не удалось сохранить текущее HP.", "ERROR");
    } finally {
      busy = false;
    }
  }

  input.addEventListener("input", () => {
    input.classList.remove("is-invalid");
    input.title = "Введите число, +2 или -2 и нажмите Enter";
  });
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void applyRaw().then((ok) => {
      if (ok) input.blur();
    });
  });
  input.addEventListener("blur", () => {
    window.setTimeout(() => {
      if (!editor.contains(document.activeElement)) void applyRaw();
    }, 0);
  });
  minus.addEventListener("click", (event) => {
    event.stopPropagation();
    input.value = "";
    input.classList.remove("is-invalid");
    void applyDelta(-1);
  });
  plus.addEventListener("click", (event) => {
    event.stopPropagation();
    input.value = "";
    input.classList.remove("is-invalid");
    void applyDelta(1);
  });

  editor.append(label, input, minus, plus);
  return editor;
}

function createBadge(placement: Placement): HTMLElement {
  const { data, item } = placement;
  const badge = document.createElement("div");
  badge.className = `obr-gm-badge${placement.selected ? " is-selected" : ""}`;
  badge.dataset.left = String(placement.left);
  badge.dataset.top = String(placement.top);
  badge.style.left = `${placement.left}px`;
  badge.style.top = `${placement.top}px`;

  const name = document.createElement("div");
  name.className = "obr-gm-badge__name";
  name.textContent = data.monsterName || item.name || "Токен";

  const stats = document.createElement("div");
  stats.className = "obr-gm-badge__stats";

  const ac = data.ac;
  stats.append(
    makeStat(
      ICONS.shield,
      "AC",
      ac?.value !== null && ac?.value !== undefined ? String(ac.value) : "—",
      ac ? `Класс доспеха: ${ac.raw}` : "Класс доспеха не найден",
    ),
  );

  const hp = data.hp;
  stats.append(
    makeStat(
      ICONS.heart,
      "HP",
      hpValueElement(hp),
      hp
        ? `Текущие / максимум HP\nВсего: ${hp.raw}${hp.formula ? `\nФормула: ${hp.formula}` : ""}`
        : "Хиты не найдены",
    ),
  );

  stats.append(
    makeStat(
      ICONS.boot,
      "SPD",
      speedText(data),
      data.speed ? `Скорость: ${data.speed.raw}` : "Скорость не найдена",
    ),
  );

  badge.append(name, stats);
  const hpEditor = createHpEditor(placement);
  if (hpEditor) badge.append(hpEditor);
  return badge;
}

/**
 * Renders GM-only stat badges inside a transparent full-screen OBR modal.
 * Returns a teardown function. For non-GM players no DOM nodes are created.
 */
export function setupGmOverlay(): () => void {
  let active = false;
  let disposed = false;
  let root: HTMLDivElement | null = null;
  let items: Item[] = [];
  let selection = new Set<string>();
  let renderGeneration = 0;
  let queued = false;
  let editing = false;
  let viewportSignature = "";
  let pollTimer: number | undefined;
  const unsubscribers: Array<() => void> = [];

  function deactivate(): void {
    if (!active) return;
    active = false;
    editing = false;
    renderGeneration += 1;
    while (unsubscribers.length) unsubscribers.pop()?.();
    if (pollTimer !== undefined) {
      clearInterval(pollTimer);
      pollTimer = undefined;
    }
    root?.remove();
    root = null;
  }

  function scheduleRender(): void {
    if (!active || queued || disposed || editing) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      void render();
    });
  }

  async function render(): Promise<void> {
    if (!active || disposed || editing) return;
    const generation = ++renderGeneration;
    if (!root) return;

    const boundItems = items.filter((item) => getStatblock(item));
    const showAll = getShowAllBadges();
    const visible = showAll
      ? boundItems
      : boundItems.filter((item) => selection.has(item.id));

    if (visible.length === 0) {
      root.replaceChildren();
      return;
    }

    const placements = await Promise.all(
      visible.map(async (item): Promise<Placement | null> => {
        const data = getStatblock(item);
        if (!data) return null;
        try {
          const bounds = await OBR.scene.items.getItemBounds([item.id]);
          const screen = await OBR.viewport.transformPoint({
            x: bounds.max.x,
            y: bounds.min.y,
          });
          return {
            item,
            data,
            left: screen.x + 12,
            top: screen.y - 12,
            selected: selection.has(item.id),
          };
        } catch {
          return null;
        }
      }),
    );

    if (generation !== renderGeneration || !active || !root || editing) return;

    const badges = placements
      .filter((placement): placement is Placement => placement !== null)
      .map(createBadge);

    root.replaceChildren(...badges);

    // Clamp after layout so badge size is known.
    for (const badge of badges) {
      const wantedLeft = Number(badge.dataset.left ?? 0);
      const wantedTop = Number(badge.dataset.top ?? 0);
      const left = Math.max(
        8,
        Math.min(wantedLeft, window.innerWidth - badge.offsetWidth - 8),
      );
      const top = Math.max(
        8,
        Math.min(wantedTop, window.innerHeight - badge.offsetHeight - 8),
      );
      badge.style.left = `${left}px`;
      badge.style.top = `${top}px`;
    }
  }

  function startViewportPolling(): void {
    pollTimer = window.setInterval(() => {
      void (async () => {
        if (!active) return;
        try {
          const [position, scale] = await Promise.all([
            OBR.viewport.getPosition(),
            OBR.viewport.getScale(),
          ]);
          const signature = `${position.x.toFixed(2)}:${position.y.toFixed(2)}:${scale.toFixed(4)}`;
          if (signature !== viewportSignature) {
            viewportSignature = signature;
            scheduleRender();
          }
        } catch {
          // The scene may be switching; the next poll will recover.
        }
      })();
    }, 150);
  }

  async function activate(): Promise<void> {
    if (active || disposed) return;
    active = true;

    root = document.createElement("div");
    root.className = "obr-gm-overlay";
    document.body.append(root);

    const overlayRoot = root;
    const onFocusIn = (event: FocusEvent): void => {
      if (event.target instanceof HTMLInputElement) editing = true;
    };
    const onFocusOut = (): void => {
      editing = false;
      window.setTimeout(() => {
        if (!overlayRoot.contains(document.activeElement)) scheduleRender();
      }, 0);
    };
    const onStorage = (event: StorageEvent): void => {
      if (event.key === SHOW_ALL_SETTING_KEY || event.key === null) scheduleRender();
    };
    overlayRoot.addEventListener("focusin", onFocusIn);
    overlayRoot.addEventListener("focusout", onFocusOut);
    window.addEventListener("storage", onStorage);
    unsubscribers.push(() => {
      overlayRoot.removeEventListener("focusin", onFocusIn);
      overlayRoot.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("storage", onStorage);
    });

    const [sceneItems, selected] = await Promise.all([
      OBR.scene.items.getItems(),
      OBR.player.getSelection(),
    ]);
    if (!active) return;
    items = sceneItems;
    selection = new Set(selected ?? []);

    unsubscribers.push(
      OBR.scene.items.onChange((nextItems) => {
        items = nextItems;
        scheduleRender();
      }),
      OBR.scene.onReadyChange(() => {
        void OBR.scene.items.getItems().then((nextItems) => {
          items = nextItems;
          scheduleRender();
        });
      }),
    );

    window.addEventListener("resize", scheduleRender);
    unsubscribers.push(() => window.removeEventListener("resize", scheduleRender));

    startViewportPolling();
    scheduleRender();
  }

  async function initialize(): Promise<void> {
    const role = await OBR.player.getRole();
    if (role === "GM" && !disposed) {
      await activate();
    }

    const unsubscribePlayer = OBR.player.onChange((player) => {
      if (player.role !== "GM") {
        deactivate();
        return;
      }
      void activate();
      if (player.selection) {
        selection = new Set(player.selection);
        scheduleRender();
      }
    });
    unsubscribers.push(unsubscribePlayer);
  }

  void initialize();

  return () => {
    disposed = true;
    deactivate();
  };
}
