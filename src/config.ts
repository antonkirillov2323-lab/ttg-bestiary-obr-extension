import { PROXY_SETTING_KEY, SHOW_ALL_SETTING_KEY } from "./types";

/** 5e14.ttg.club does not send Access-Control-Allow-Origin, so a proxy is required. */
export const DEFAULT_PROXY_TEMPLATE =
  "https://ttg-bestiary-obr.netlify.app/.netlify/functions/proxy?url={url}";

export function getProxyTemplate(): string {
  try {
    return localStorage.getItem(PROXY_SETTING_KEY) ?? DEFAULT_PROXY_TEMPLATE;
  } catch {
    return DEFAULT_PROXY_TEMPLATE;
  }
}

export function setProxyTemplate(value: string): void {
  try {
    if (value.trim()) {
      localStorage.setItem(PROXY_SETTING_KEY, value.trim());
    } else {
      localStorage.removeItem(PROXY_SETTING_KEY);
    }
  } catch {
    // Storage can be unavailable in a sandboxed iframe; ignore it.
  }
}

export function getShowAllBadges(): boolean {
  try {
    return localStorage.getItem(SHOW_ALL_SETTING_KEY) === "true";
  } catch {
    return false;
  }
}

export function setShowAllBadges(value: boolean): void {
  try {
    localStorage.setItem(SHOW_ALL_SETTING_KEY, value ? "true" : "false");
  } catch {
    // Ignore storage failures.
  }
}

/** Builds a proxy URL. `{url}` is encoded, `{raw}` is inserted as-is. */
export function buildProxyUrl(target: string, template: string): string | null {
  const clean = template.trim();
  if (!clean) return null;

  if (clean.includes("{url}") || clean.includes("{raw}")) {
    return clean.replace(/\{url\}/g, encodeURIComponent(target)).replace(/\{raw\}/g, target);
  }

  return `${clean}${encodeURIComponent(target)}`;
}
