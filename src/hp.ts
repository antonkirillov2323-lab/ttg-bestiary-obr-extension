import type { HpData } from "./types";

/** Maximum HP: the rolled value wins, then the average from the statblock. */
export function hpMaximum(hp: HpData | null | undefined): number | null {
  if (!hp) return null;
  return hp.rolled ?? hp.average ?? null;
}

/** Current HP, defaulting to maximum for tokens saved before current HP existed. */
export function hpCurrent(hp: HpData | null | undefined): number | null {
  if (!hp) return null;
  const maximum = hpMaximum(hp);
  const current = hp.current ?? maximum;
  return current === null ? null : clampHp(current, maximum);
}

export function clampHp(value: number, maximum: number | null): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.trunc(value);
  const nonNegative = Math.max(0, rounded);
  return maximum === null || maximum < 0 ? nonNegative : Math.min(nonNegative, maximum);
}

export interface HpInputResult {
  value: number;
  mode: "absolute" | "relative";
}

/**
 * Accepts an absolute value (`12`) or a relative change (`+2`, `-2`, `−2`).
 * Relative input is applied to the current HP, falling back to maximum.
 */
export function parseHpInput(
  raw: string,
  current: number | null,
  maximum: number | null,
): HpInputResult | null {
  const text = raw
    .trim()
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(",", ".");

  if (!text) return null;

  const relative = text.match(/^([+-])\s*(\d+)$/);
  if (relative) {
    const amount = Number(relative[2]);
    if (!Number.isFinite(amount)) return null;
    const delta = relative[1] === "-" ? -amount : amount;
    const base = current ?? maximum ?? 0;
    return { value: clampHp(base + delta, maximum), mode: "relative" };
  }

  const absolute = text.match(/^\d+$/);
  if (absolute) {
    return { value: clampHp(Number(absolute[0]), maximum), mode: "absolute" };
  }

  return null;
}

/** Applies a quick `-1` / `+1` style change to current HP. */
export function applyHpDelta(
  current: number | null,
  maximum: number | null,
  delta: number,
): number {
  return clampHp((current ?? maximum ?? 0) + delta, maximum);
}
