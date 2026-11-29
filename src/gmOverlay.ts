import OBR, { type Item } from "@owlbear-rodeo/sdk";
import { getShowAllBadges } from "./config";
import { hpCurrent, hpMaximum } from "./hp";
import {
  getStatblock,
  SHOW_ALL_SETTING_KEY,
  type HpData,
  type StatblockData,
} from "./types";

// HP editing lives in Owlbear's clickable context menu and modal window.
// This full-screen overlay has pointer-events disabled so the scene stays usable.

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
  badgeLeft: number;
  badgeTop: number;
  barLeft: number;
  barTop: number;
  barWidth: number;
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

function createHpBar(placement: Placement): HTMLElement {
  const current = hpCurrent(placement.data.hp);
  const maximum = hpMaximum(placement.data.hp);
  const ratio =
    current !== null && maximum !== null && maximum > 0
      ? Math.max(0, Math.min(100, (current / maximum) * 100))
      : 0;

  const bar = document.createElement("div");
  bar.className = "obr-gm-hpbar";
  if (ratio <= 25) bar.classList.add("is-low");
  else if (ratio <= 50) bar.classList.add("is-mid");
  bar.dataset.left = String(placement.barLeft);
  bar.dataset.top = String(placement.barTop);
  bar.style.left = `${placement.barLeft}px`;
  bar.style.top = `${placement.barTop}px`;
  bar.style.width = `${placement.barWidth}px`;
  bar.title = current === null
    ? "Хиты не найдены"
    : `Текущие HP: ${current}${maximum === null ? "" : ` из ${maximum}`}`;

  const fill = document.createElement("div");
  fill.className = "obr-gm-hpbar__fill";
  fill.style.width = `${ratio}%`;

  const label = document.createElement("span");
  label.className = "obr-gm-hpbar__label";
  label.textContent = current === null
    ? "—"
    : maximum === null
      ? String(current)
      : `${current} / ${maximum}`;

  bar.append(fill, label);
  return bar;
}

function createBadge(placement: Placement): HTMLElement {
  const { data, item } = placement;
  const badge = document.createElement("div");
  badge.className = `obr-gm-badge${placement.selected ? " is-selected" : ""}`;
  badge.dataset.left = String(placement.badgeLeft);
  badge.dataset.top = String(placement.badgeTop);
  badge.style.left = `${placement.badgeLeft}px`;
  badge.style.top = `${placement.badgeTop}px`;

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
  let viewportSignature = "";
  let pollTimer: number | undefined;
  const unsubscribers: Array<() => void> = [];

  function deactivate(): void {
    if (!active) return;
    active = false;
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
    if (!active || queued || disposed) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      void render();
    });
  }

  async function render(): Promise<void> {
    if (!active || disposed) return;
    const generation = ++renderGeneration;
    if (!root) return;

    const boundItems = items.filter((item) => getStatblock(item));
    if (boundItems.length === 0) {
      root.replaceChildren();
      return;
    }

    // HP bars are always shown for every bound token. The detailed badge is
    // only added for the selection unless "show all" is enabled.
    const placements = await Promise.all(
      boundItems.map(async (item): Promise<Placement | null> => {
        const data = getStatblock(item);
        if (!data) return null;
        try {
          const bounds = await OBR.scene.items.getItemBounds([item.id]);
          const [badgePoint, bottomLeft, bottomRight] = await Promise.all([
            OBR.viewport.transformPoint({ x: bounds.max.x, y: bounds.min.y }),
            OBR.viewport.transformPoint({ x: bounds.min.x, y: bounds.max.y }),
            OBR.viewport.transformPoint({ x: bounds.max.x, y: bounds.max.y }),
          ]);
          const tokenWidth = Math.abs(bottomRight.x - bottomLeft.x);
          const barWidth = Math.max(54, Math.min(220, tokenWidth));
          const barCenterX = (bottomLeft.x + bottomRight.x) / 2;
          return {
            item,
            data,
            badgeLeft: badgePoint.x + 12,
            badgeTop: badgePoint.y - 12,
            barLeft: barCenterX - barWidth / 2,
            barTop: Math.max(bottomLeft.y, bottomRight.y) + 10,
            barWidth,
            selected: selection.has(item.id),
          };
        } catch {
          return null;
        }
      }),
    );

    if (generation !== renderGeneration || !active || !root) return;

    const showAllBadges = getShowAllBadges();
    const nodes: HTMLElement[] = [];
    for (const placement of placements) {
      if (!placement) continue;
      nodes.push(createHpBar(placement));
      if (showAllBadges || placement.selected) nodes.push(createBadge(placement));
    }

    root.replaceChildren(...nodes);

    // Clamp after layout so each element size is known.
    for (const node of nodes) {
      const wantedLeft = Number(node.dataset.left ?? 0);
      const wantedTop = Number(node.dataset.top ?? 0);
      const left = Math.max(8, Math.min(wantedLeft, window.innerWidth - node.offsetWidth - 8));
      const top = Math.max(8, Math.min(wantedTop, window.innerHeight - node.offsetHeight - 8));
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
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

    const onStorage = (event: StorageEvent): void => {
      if (event.key === SHOW_ALL_SETTING_KEY || event.key === null) scheduleRender();
    };
    window.addEventListener("storage", onStorage);
    unsubscribers.push(() => window.removeEventListener("storage", onStorage));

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
