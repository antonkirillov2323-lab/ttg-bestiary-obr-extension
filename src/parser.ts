import { buildProxyUrl } from "./config";
import { rollDiceFormula } from "./dice";
import type {
  AcData,
  HpData,
  ParsedStatblock,
  SpeedData,
  SpeedPart,
} from "./types";

const BLOCK_TAGS = new Set([
  "ADDRESS",
  "ARTICLE",
  "ASIDE",
  "BLOCKQUOTE",
  "BR",
  "DD",
  "DIV",
  "DL",
  "DT",
  "FIELDSET",
  "FIGCAPTION",
  "FIGURE",
  "FOOTER",
  "FORM",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HEADER",
  "HR",
  "LI",
  "MAIN",
  "NAV",
  "OL",
  "P",
  "PRE",
  "SECTION",
  "TABLE",
  "TBODY",
  "TD",
  "TFOOT",
  "TH",
  "THEAD",
  "TR",
  "UL",
]);

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "TEMPLATE"]);

const LABEL_PATTERNS = {
  ac: /(?:класс\s+(?:доспеха|брони|бронирования)|class\s+armor|armor\s+class|\bac\b|\bкб\b)/i,
  hp: /(?:хиты|очки\s+жизней|hit\s+points|\bhp\b|\bхп\b)/i,
  speed: /(?:скорость|передвижение|speed|movement)/i,
};

const ANY_LABEL = new RegExp(
  [
    LABEL_PATTERNS.ac.source,
    LABEL_PATTERNS.hp.source,
    LABEL_PATTERNS.speed.source,
    /(?:сил|лов|тел|инт|мдр|хар|уязвимость|сопротивление|чувства|языки|уровень опасности|бонус мастерства|действия|бонусные действия|реакции|комментарии)/i.source,
  ].join("|"),
  "i",
);

export class BestiaryFetchError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "BestiaryFetchError";
  }
}

function normalizeWhitespace(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u00a0\u202f\u2009\u200a]/g, " ")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function walkNode(node: Node): string {
  if (node.nodeType === 3) {
    return node.textContent ?? "";
  }
  if (node.nodeType !== 1) {
    return "";
  }

  const element = node as Element;
  if (SKIP_TAGS.has(element.tagName)) {
    return "";
  }

  const inner = Array.from(element.childNodes).map(walkNode).join("");
  return BLOCK_TAGS.has(element.tagName) ? `\n${inner}\n` : inner;
}

/** Converts HTML into label-per-line text without depending on CSS classes. */
export function documentToText(document: Document): string {
  for (const element of Array.from(document.querySelectorAll("script,style,noscript,svg,template"))) {
    element.remove();
  }
  return normalizeWhitespace(walkNode(document.body ?? document.documentElement));
}

function captureValue(text: string, label: RegExp): string | null {
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const match = label.exec(lines[index]);
    if (!match) continue;

    let value = lines[index]
      .slice(match.index + match[0].length)
      .replace(/^[\s:;—–-]+/, "")
      .trim();

    if (!value && index + 1 < lines.length && !ANY_LABEL.test(lines[index + 1])) {
      value = lines[index + 1].trim();
    }

    if (value) return value;
  }
  return null;
}

function parseAc(raw: string | null): AcData | null {
  if (!raw) return null;
  const numberMatch = raw.match(/(\d{1,3})/);
  const parenthetical = raw.match(/[（(]([^）)]*)[）)]/);
  return {
    value: numberMatch ? Number(numberMatch[1]) : null,
    detail: parenthetical?.[1]?.trim() || null,
    raw,
  };
}

function parseHp(raw: string | null): HpData | null {
  if (!raw) return null;

  const averageMatch = raw.match(/(\d{1,5})/);
  const parenthetical = raw.match(/[（(]([^）)]*)[）)]/);
  let formula = parenthetical?.[1]?.trim() || null;

  if (!formula || !/\d+\s*[dDкК]\s*\d+/.test(formula)) {
    const directFormula = raw.match(/\d+\s*[dDкК]\s*\d+(?:\s*[+-]\s*\d+)*/);
    formula = directFormula?.[0] ?? null;
  }

  return {
    average: averageMatch ? Number(averageMatch[1]) : null,
    formula,
    rolled: null,
    raw,
  };
}

function parseSpeeds(raw: string | null): SpeedData | null {
  if (!raw) return null;

  const parts: SpeedPart[] = [];
  const pattern =
    /(летая|плавая|лазая|прыгая|подземная|burrow|fly|swim|climb|hover)?\s*(\d+(?:[.,]\d+)?)\s*(фт\.?|футов|ft\.?|feet)/gi;

  for (const match of raw.matchAll(pattern)) {
    parts.push({
      label: match[1]?.trim() ?? "",
      value: `${match[2]} ${match[3]}`,
    });
  }

  if (parts.length === 0) {
    parts.push({ label: "", value: raw });
  }

  return { raw, parts };
}

function findMonsterName(document: Document): string | null {
  const heading =
    document.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim() ?? "";
  if (heading) return heading;

  const title = document.title.split(/\s*\|\s*/)[0].replace(/\s+/g, " ").trim();
  return title || null;
}

function hasDiceFormula(value: string | null): boolean {
  return Boolean(value && /\d+\s*[dDкК]\s*\d+/.test(value));
}

export function parseStatblockText(text: string, monsterName: string | null = null): ParsedStatblock {
  const acRaw = captureValue(text, LABEL_PATTERNS.ac);
  const hpRaw = captureValue(text, LABEL_PATTERNS.hp);
  const speedRaw = captureValue(text, LABEL_PATTERNS.speed);

  const parsed: ParsedStatblock = {
    monsterName,
    ac: parseAc(acRaw),
    hp: parseHp(hpRaw),
    speed: parseSpeeds(speedRaw),
    ability: null,
    damageImmunities: null,
    conditionImmunities: null,
    damageVulnerabilities: null,
    creatureType: null,
    adjective: null,
    warnings: [],
  };

  if (!parsed.ac?.value) parsed.warnings.push("Не удалось распознать Класс доспеха (AC).");
  if (!parsed.hp) parsed.warnings.push("Не удалось распознать Хиты (HP).");
  if (!parsed.speed) parsed.warnings.push("Не удалось распознать Скорость.");
  if (parsed.hp && !hasDiceFormula(parsed.hp.formula)) {
    parsed.warnings.push("Формула костей не найдена — использовано среднее/число из блока Хиты.");
  }

  return parsed;
}

export function parseStatblockHtml(html: string, url?: string): ParsedStatblock {
  const document = new DOMParser().parseFromString(html, "text/html");
  const name = findMonsterName(document);
  const parsed = parseStatblockText(documentToText(document), name);

  if (url) {
    try {
      if (new URL(url).hostname !== "5e14.ttg.club") {
        parsed.warnings.push("URL не с 5e14.ttg.club: разметка может отличаться от ожидаемой.");
      }
    } catch {
      // URL was already validated during loading.
    }
  }

  return parsed;
}

function normalizeTargetUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) throw new BestiaryFetchError("Введите URL страницы монстра.");

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new BestiaryFetchError("Некорректный URL страницы монстра.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new BestiaryFetchError("Поддерживаются только URL с http:// или https://.");
  }

  url.hash = "";
  return url.toString();
}

async function fetchText(url: string, timeoutMs = 30000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "text/html,application/xhtml+xml" },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

export interface MonsterHtmlResult {
  html: string;
  url: string;
  source: "direct" | "proxy";
}

/** Tries a direct CORS request first and falls back to a user-configured proxy. */
export async function fetchMonsterHtml(
  inputUrl: string,
  proxyTemplate = "",
): Promise<MonsterHtmlResult> {
  const url = normalizeTargetUrl(inputUrl);

  let directError: unknown;
  try {
    return { html: await fetchText(url), url, source: "direct" };
  } catch (error) {
    directError = error;
  }

  const proxyUrl = buildProxyUrl(url, proxyTemplate);
  if (!proxyUrl) {
    throw new BestiaryFetchError(
      "Прямой запрос заблокирован (CORS или сеть). Укажите CORS-прокси в настройках расширения либо введите AC/HP/Скорость вручную.",
      { cause: directError },
    );
  }

  try {
    return { html: await fetchText(proxyUrl), url, source: "proxy" };
  } catch (error) {
    throw new BestiaryFetchError(
      "Не удалось загрузить страницу ни напрямую, ни через CORS-прокси. Проверьте URL и настройку прокси или введите значения вручную.",
      { cause: error },
    );
  }
}

export interface LoadedStatblock extends ParsedStatblock {
  source: "local" | "direct" | "proxy";
  url: string;
}

/** Loads, parses and automatically rolls the HP dice formula. */
export async function loadStatblock(
  url: string,
  proxyTemplate = "",
): Promise<LoadedStatblock> {
  const result = await fetchMonsterHtml(url, proxyTemplate);
  const parsed = parseStatblockHtml(result.html, result.url);

  if (parsed.hp) {
    if (parsed.hp.formula) {
      const roll = rollDiceFormula(parsed.hp.formula);
      if (roll) {
        parsed.hp.rolled = roll.total;
      } else {
        parsed.warnings.push("Не удалось бросить формулу HP — проверьте поле «Формула HP».");
      }
    }
    if (parsed.hp.rolled === null && parsed.hp.average !== null) {
      parsed.hp.rolled = parsed.hp.average;
    }
  }

  return { ...parsed, source: result.source, url: result.url };
}
