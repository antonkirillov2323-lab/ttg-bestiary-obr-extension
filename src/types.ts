import type { Item } from "@owlbear-rodeo/sdk";

export const EXTENSION_ID = "ru.custom.ttg-bestiary";
export const METADATA_KEY = `${EXTENSION_ID}/statblock`;
export const FORM_MODAL_ID = `${EXTENSION_ID}/form`;
export const HP_MODAL_ID = `${EXTENSION_ID}/hp`;
export const OVERLAY_MODAL_ID = `${EXTENSION_ID}/gm-overlay`;
// Bumped so previously saved, non-working proxy templates cannot override the built-in one.
export const PROXY_SETTING_KEY = `${EXTENSION_ID}/cors-proxy-v2`;
export const SHOW_ALL_SETTING_KEY = `${EXTENSION_ID}/show-all-badges`;

export interface AcData {
  value: number | null;
  detail: string | null;
  raw: string;
}

export interface HpData {
  average: number | null;
  formula: string | null;
  rolled: number | null;
  /** Current HP tracked by the GM. Missing on tokens saved by older versions. */
  current?: number | null;
  raw: string;
}

export interface SpeedPart {
  label: string;
  value: string;
}

export interface SpeedData {
  raw: string;
  parts: SpeedPart[];
}

export interface StatblockData {
  version: 1;
  url: string;
  monsterName: string | null;
  ac: AcData | null;
  hp: HpData | null;
  speed: SpeedData | null;
  manual: boolean;
  updatedAt: string;
}

export interface ParsedStatblock {
  monsterName: string | null;
  ac: AcData | null;
  hp: HpData | null;
  speed: SpeedData | null;
  warnings: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAcData(value: unknown): value is AcData {
  if (!isRecord(value)) return false;
  return (
    (value.value === null || typeof value.value === "number") &&
    (value.detail === null || typeof value.detail === "string") &&
    typeof value.raw === "string"
  );
}

function isHpData(value: unknown): value is HpData {
  if (!isRecord(value)) return false;
  return (
    (value.average === null || typeof value.average === "number") &&
    (value.formula === null || typeof value.formula === "string") &&
    (value.rolled === null || typeof value.rolled === "number") &&
    (value.current === undefined ||
      value.current === null ||
      typeof value.current === "number") &&
    typeof value.raw === "string"
  );
}

function isSpeedData(value: unknown): value is SpeedData {
  if (!isRecord(value)) return false;
  return (
    typeof value.raw === "string" &&
    Array.isArray(value.parts) &&
    value.parts.every(
      (part) =>
        isRecord(part) &&
        typeof part.label === "string" &&
        typeof part.value === "string",
    )
  );
}

export function isStatblockData(value: unknown): value is StatblockData {
  if (!isRecord(value)) return false;
  return (
    value.version === 1 &&
    typeof value.url === "string" &&
    (value.monsterName === null || typeof value.monsterName === "string") &&
    (value.ac === null || isAcData(value.ac)) &&
    (value.hp === null || isHpData(value.hp)) &&
    (value.speed === null || isSpeedData(value.speed)) &&
    typeof value.manual === "boolean" &&
    typeof value.updatedAt === "string"
  );
}

export function getStatblock(item: Item): StatblockData | null {
  const raw = item.metadata[METADATA_KEY];
  return isStatblockData(raw) ? raw : null;
}

export function hasStatblock(item: Item): boolean {
  const raw = item.metadata[METADATA_KEY];
  return raw !== undefined && raw !== null;
}
