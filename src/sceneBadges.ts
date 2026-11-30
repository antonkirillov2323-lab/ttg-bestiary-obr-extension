import OBR, { buildLabel, type Item, type Label } from "@owlbear-rodeo/sdk";
import { hpCurrent, hpMaximum } from "./hp";
import {
  EXTENSION_ID,
  METADATA_KEY,
  getStatblock,
  isLegacyStatblock,
  isStatblockData,
  STATBLOCK_VERSION,
} from "./types";

const BADGE_METADATA_KEY = `${EXTENSION_ID}/scene-badge-v3`;
const BADGE_ID_PREFIX = `${EXTENSION_ID}/badge-v3`;
// Earlier installs keep recreating their own badges. A new identity makes
// their sync ignore ours completely, instead of fighting over one item.
const LEGACY_BADGE_METADATA_KEYS = [
  `${EXTENSION_ID}/scene-badge`,
  `${EXTENSION_ID}/scene-badge-v2`,
];
const LEGACY_BADGE_ID_PREFIXES = [
  `${EXTENSION_ID}/badge/`,
  `${EXTENSION_ID}/badge-v2/`,
];

interface BadgeMetadata {
  version: 3;
  kind: "hp";
  tokenId: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function badgeId(tokenId: string): string {
  return `${BADGE_ID_PREFIX}/${tokenId}/hp`;
}

function getBadgeMetadata(item: Item): BadgeMetadata | null {
  const raw = item.metadata[BADGE_METADATA_KEY];
  if (!isRecord(raw)) return null;
  if (raw.version !== 3 || raw.kind !== "hp" || typeof raw.tokenId !== "string") return null;
  return { version: 3, kind: "hp", tokenId: raw.tokenId };
}

function isLegacyBadge(item: Item): boolean {
  return (
    LEGACY_BADGE_ID_PREFIXES.some((prefix) => item.id.startsWith(prefix)) ||
    LEGACY_BADGE_METADATA_KEYS.some((key) => isRecord(item.metadata[key]))
  );
}

function hpColor(current: number | null, maximum: number | null): string {
  if (current === null || maximum === null || maximum <= 0) return "#475569";
  const ratio = Math.max(0, Math.min(100, (current / maximum) * 100));
  if (ratio <= 25) return "#dc2626";
  if (ratio <= 50) return "#d97706";
  return "#16a34a";
}

/**
 * HP badges are plain Owlbear scene labels, not attached items. Their absolute
 * position is recomputed from the token bounds on every change, so Owlbear's
 * attachment transform can never move them to the scene origin. Panning and
 * zooming still come from the native renderer.
 */
async function buildHpBadge(item: Item, sceneDpi: number): Promise<Label | null> {
  const data = getStatblock(item);
  if (!data) return null;

  // Use only the bounds snapshot: mixing it with an older item.position can
  // produce a one-frame jump while the token is being dragged.
  const bounds = await OBR.scene.items.getItemBounds([item.id]);
  const centerX = bounds.center.x;
  const tokenBottom = bounds.max.y;

  const current = hpCurrent(data.hp);
  const maximum = hpMaximum(data.hp);
  const hpText = current === null
    ? "—"
    : maximum === null
      ? String(current)
      : `${current}/${maximum}`;
  const ac = data.ac?.value;
  const acText = ac !== null && ac !== undefined ? `AC ${ac}` : null;
  const text = acText ? `${hpText} · ${acText}` : hpText;

  const metadata: BadgeMetadata = { version: 3, kind: "hp", tokenId: item.id };

  return buildLabel()
    .id(badgeId(item.id))
    .name(`${data.monsterName ?? item.name} — HP/AC`)
    .plainText(text)
    .fontSize(14)
    .fontWeight(800)
    .lineHeight(1.1)
    .padding(sceneDpi / 50)
    .pointerDirection("UP")
    .textAlign("CENTER")
    .textAlignVertical("MIDDLE")
    .fillColor("#ffffff")
    .fillOpacity(1)
    .backgroundColor(hpColor(current, maximum))
    .backgroundOpacity(0.94)
    .cornerRadius(sceneDpi / 25)
    // Owlbear keeps labels at a constant screen size by scaling them with
    // 1 / viewportScale. Pin both bounds so badges behave as scene elements:
    // they shrink when the GM zooms out instead of staying pixel-sized.
    .maxViewScale(1)
    .minViewScale(1)
    .pointerWidth(0)
    .pointerHeight(0)
    .position({
      x: centerX,
      y: tokenBottom + sceneDpi / 15,
    })
    .disableHit(true)
    .disableAutoZIndex(true)
    .zIndex(1_000_000)
    .visible(false)
    .metadata({ [BADGE_METADATA_KEY]: metadata })
    .build();
}

function needsUpdate(existing: Item, desired: Label): boolean {
  if (existing.type !== "LABEL") return true;
  const label = existing as Label;
  const metadata = getBadgeMetadata(existing);
  const desiredMetadata = desired.metadata[BADGE_METADATA_KEY] as BadgeMetadata | undefined;
  return (
    label.name !== desired.name ||
    label.text?.plainText !== desired.text.plainText ||
    label.text?.style.fontSize !== desired.text.style.fontSize ||
    label.text?.style.padding !== desired.text.style.padding ||
    label.style?.backgroundColor !== desired.style.backgroundColor ||
    label.style?.backgroundOpacity !== desired.style.backgroundOpacity ||
    label.style?.cornerRadius !== desired.style.cornerRadius ||
    label.style?.maxViewScale !== desired.style.maxViewScale ||
    label.style?.minViewScale !== desired.style.minViewScale ||
    label.style?.pointerDirection !== desired.style.pointerDirection ||
    label.position.x !== desired.position.x ||
    label.position.y !== desired.position.y ||
    label.visible !== desired.visible ||
    label.disableHit !== desired.disableHit ||
    label.attachedTo !== desired.attachedTo ||
    label.disableAttachmentBehavior !== desired.disableAttachmentBehavior ||
    label.zIndex !== desired.zIndex ||
    metadata?.tokenId !== desiredMetadata?.tokenId
  );
}

/**
 * Keeps one hidden, click-through HP label per bound token. Hidden items are
 * visible to the GM and invisible to players, preserving GM-only visibility.
 */
export function setupSceneBadges(): () => void {
  let disposed = false;
  let running = false;
  let queued = false;
  let isGm = false;
  const unsubscribers: Array<() => void> = [];

  function schedule(): void {
    if (disposed) return;
    queued = true;
    if (running) return;
    window.setTimeout(() => void sync(), 40);
  }

  async function sync(): Promise<void> {
    if (disposed || running) return;
    running = true;
    queued = false;

    try {
      if (!isGm) return;
      const [items, sceneDpi] = await Promise.all([
        OBR.scene.items.getItems(),
        OBR.scene.grid.getDpi(),
      ]);
      // A stale background frame from an older install would keep restoring
      // its own badges. Upgrading tokens to v2 makes those frames ignore them.
      const legacyTokens = items.filter(isLegacyStatblock);
      if (legacyTokens.length) {
        await OBR.scene.items.updateItems(
          legacyTokens.map((item) => item.id),
          (drafts) => {
            for (const draft of drafts) {
              const raw = draft.metadata[METADATA_KEY];
              if (isStatblockData(raw) && raw.version !== STATBLOCK_VERSION) {
                draft.metadata[METADATA_KEY] = { ...raw, version: STATBLOCK_VERSION };
              }
            }
          },
        );
      }

      const boundItems = items.filter((item) => getStatblock(item));
      const desired = (
        await Promise.all(boundItems.map((item) => buildHpBadge(item, sceneDpi)))
      ).filter((badge): badge is Label => badge !== null);

      const desiredById = new Map(desired.map((badge) => [badge.id, badge]));
      const generated = items.filter((item) => getBadgeMetadata(item));
      const staleIds = generated
        .filter((item) => !desiredById.has(item.id))
        .map((item) => item.id);
      const conflictIds = items
        .filter((item) => desiredById.has(item.id) && !getBadgeMetadata(item))
        .map((item) => item.id);
      const legacyBadgeIds = items.filter(isLegacyBadge).map((item) => item.id);
      const toDelete = [...new Set([...legacyBadgeIds, ...staleIds, ...conflictIds])];
      if (toDelete.length) await OBR.scene.items.deleteItems(toDelete);

      const toUpdate = generated.filter((item) => {
        const next = desiredById.get(item.id);
        return next && needsUpdate(item, next);
      });
      for (const existing of toUpdate) {
        const next = desiredById.get(existing.id);
        if (!next) continue;
        await OBR.scene.items.updateItems<Label>([existing.id], (drafts) => {
          const draft = drafts[0];
          if (!draft) return;
          draft.name = next.name;
          draft.text = next.text;
          draft.style = next.style;
          draft.position = next.position;
          draft.attachedTo = undefined;
          draft.disableAttachmentBehavior = undefined;
          draft.visible = next.visible;
          draft.zIndex = next.zIndex;
          draft.disableHit = next.disableHit;
          draft.metadata[BADGE_METADATA_KEY] = next.metadata[BADGE_METADATA_KEY];
        });
      }

      const existingIds = new Set(generated.map((item) => item.id));
      const toAdd = desired.filter(
        (badge) => !existingIds.has(badge.id) && !conflictIds.includes(badge.id),
      );
      if (toAdd.length) await OBR.scene.items.addItems(toAdd);
    } catch {
      // Scene may be loading or switching; the next item change will retry.
    } finally {
      running = false;
      if (queued) schedule();
    }
  }

  async function initialize(): Promise<void> {
    isGm = (await OBR.player.getRole()) === "GM";

    unsubscribers.push(
      OBR.player.onChange((player) => {
        const next = player.role === "GM";
        if (next !== isGm) {
          isGm = next;
          schedule();
        }
      }),
      OBR.scene.items.onChange(schedule),
      OBR.scene.grid.onChange(schedule),
      OBR.scene.onReadyChange(schedule),
    );

    schedule();
  }

  void initialize();

  return () => {
    disposed = true;
    while (unsubscribers.length) unsubscribers.pop()?.();
  };
}
