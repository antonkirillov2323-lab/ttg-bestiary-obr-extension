import type { Item } from "@owlbear-rodeo/sdk";

export const EXTENSION_ID = "ru.custom.ttg-bestiary";
export const METADATA_KEY = `${EXTENSION_ID}/statblock`;
/**
 * v4 tokens are invisible to stale v3 background frames. Those frames still
 * renamed duplicate tokens with numeric suffixes and caused badge jumps.
 */
export const STATBLOCK_VERSION = 4;
export const FORM_MODAL_ID = `${EXTENSION_ID}/form`;
export const HP_MODAL_ID = `${EXTENSION_ID}/hp`;
export const OVERLAY_MODAL_ID = `${EXTENSION_ID}/gm-overlay`;
export const DETAILS_ITEM_KEY = `${EXTENSION_ID}/details-item`;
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

/** Six D&D ability scores. `wiz` is the TTG Club key for Wisdom. */
export interface AbilityData {
  str: number | null;
  dex: number | null;
  con: number | null;
  int: number | null;
  wiz: number | null;
  cha: number | null;
}

export interface StatblockData {
  version: 1 | 2 | 3 | 4;
  url: string;
  monsterName: string | null;
  ac: AcData | null;
  hp: HpData | null;
  speed: SpeedData | null;
  /** Optional so tokens saved by older versions keep loading without a migration. */
  ability?: AbilityData | null;
  damageImmunities?: string | null;
  conditionImmunities?: string | null;
  damageVulnerabilities?: string | null;
  /** One of the bundled TTG Club creature-type keys, for example «Нежить». */
  creatureType?: string | null;
  /** Stable adjective assigned by the token-name synchronizer. */
  adjective?: string | null;
  manual: boolean;
  updatedAt: string;
}

export interface ParsedStatblock {
  monsterName: string | null;
  ac: AcData | null;
  hp: HpData | null;
  speed: SpeedData | null;
  ability: AbilityData | null;
  damageImmunities: string | null;
  conditionImmunities: string | null;
  damageVulnerabilities: string | null;
  creatureType: string | null;
  adjective: string | null;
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

function isAbilityData(value: unknown): value is AbilityData {
  if (!isRecord(value)) return false;
  return ["str", "dex", "con", "int", "wiz", "cha"].every(
    (key) => value[key] === null || typeof value[key] === "number",
  );
}

function isOptionalText(value: unknown): boolean {
  return value === undefined || value === null || typeof value === "string";
}

export function isStatblockData(value: unknown): value is StatblockData {
  if (!isRecord(value)) return false;
  return (
    (value.version === 1 ||
      value.version === 2 ||
      value.version === 3 ||
      value.version === 4) &&
    typeof value.url === "string" &&
    (value.monsterName === null || typeof value.monsterName === "string") &&
    (value.ac === null || isAcData(value.ac)) &&
    (value.hp === null || isHpData(value.hp)) &&
    (value.speed === null || isSpeedData(value.speed)) &&
    (value.ability === undefined || value.ability === null || isAbilityData(value.ability)) &&
    isOptionalText(value.damageImmunities) &&
    isOptionalText(value.conditionImmunities) &&
    isOptionalText(value.damageVulnerabilities) &&
    isOptionalText(value.creatureType) &&
    isOptionalText(value.adjective) &&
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

/** True for tokens an older extension instance would still consider bound. */
export function isLegacyStatblock(item: Item): boolean {
  const raw = item.metadata[METADATA_KEY];
  return isStatblockData(raw) && raw.version !== STATBLOCK_VERSION;
}
