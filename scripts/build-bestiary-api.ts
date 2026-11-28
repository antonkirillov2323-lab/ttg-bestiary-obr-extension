import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { AcData, SpeedData } from "../src/types";

interface ApiMonster {
  name?: { rus?: string; eng?: string } | null;
  armorClass?: number | string | null;
  hits?: {
    average?: number | string | null;
    formula?: string | null;
    sign?: string | null;
    bonus?: number | string | null;
  } | null;
  speed?: Array<{ name?: string | null; value?: number | string | null }> | null;
}

interface LocalEntry {
  name: string | null;
  ac: AcData | null;
  hp: { average: number | null; formula: string | null; raw: string } | null;
  speed: SpeedData | null;
}

const BASE = "https://5e14.ttg.club";
const OUTPUT = resolve(process.env.OUTPUT ?? "public/data/bestiary.json");
const CONCURRENCY = Number(process.env.CONCURRENCY ?? 4);

function delay(ms: number): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

function slugFromUrl(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() ?? "");
  } catch {
    return url.split("/").filter(Boolean).pop() ?? "";
  }
}

function parseAc(raw: string): AcData | null {
  const value = Number(raw.match(/\d+/)?.[0] ?? NaN);
  if (!Number.isFinite(value)) return null;
  const detail = raw.match(/[（(]([^）)]*)[）)]/)?.[1]?.trim() || null;
  return { value, detail, raw };
}

function formulaFromHits(hits: ApiMonster["hits"]): string | null {
  const formula = String(hits?.formula ?? "").trim();
  if (!formula || !/\d+\s*[dDкК]\s*\d+/.test(formula)) return null;

  const bonus = Number(hits?.bonus ?? 0);
  if (!Number.isFinite(bonus) || bonus === 0) return formula;

  const signText = hits?.sign ?? "";
  const negative = signText.includes("-") || signText.includes("−") || bonus < 0;
  return `${formula} ${negative ? "-" : "+"} ${Math.abs(bonus)}`;
}

function parseSpeed(speed: ApiMonster["speed"]): SpeedData | null {
  if (!Array.isArray(speed) || speed.length === 0) return null;

  const parts = speed
    .map((part) => ({
      label: String(part?.name ?? "").trim(),
      value: `${part?.value ?? ""}`.trim(),
    }))
    .filter((part) => part.value && Number.isFinite(Number(part.value.replace(",", "."))));

  if (parts.length === 0) return null;

  const normalized = parts.map((part) => ({
    label: part.label,
    value: `${part.value.replace(".", ",")} фт.`,
  }));

  return {
    raw: normalized.map((part) => `${part.label ? `${part.label} ` : ""}${part.value}`).join(", "),
    parts: normalized,
  };
}

function toEntry(monster: ApiMonster, slug: string): LocalEntry | null {
  const ac = parseAc(String(monster.armorClass ?? ""));
  const formula = formulaFromHits(monster.hits);
  const average = Number(monster.hits?.average ?? NaN);
  const speed = parseSpeed(monster.speed);

  if (!ac || !formula || !Number.isFinite(average) || !speed) return null;

  return {
    name: monster.name?.rus || monster.name?.eng || slug,
    ac,
    hp: {
      average,
      formula,
      raw: `${average} (${formula})`,
    },
    speed,
  };
}

async function fetchMonster(slug: string): Promise<ApiMonster | null> {
  const url = `${BASE}/api/v1/bestiary/${encodeURIComponent(slug)}`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json" },
        body: "{}",
        signal: controller.signal,
      });
      if (response.status === 404) return null;
      if (response.status === 429 || response.status >= 500) {
        await delay(800 * (attempt + 1));
        continue;
      }
      if (!response.ok) return null;
      return (await response.json()) as ApiMonster;
    } catch {
      if (attempt === 3) return null;
      await delay(800 * (attempt + 1));
    } finally {
      clearTimeout(timeout);
    }
  }
  return null;
}

async function main(): Promise<void> {
  const listPath = resolve("scripts/sitemap-bestiary.txt");
  if (!existsSync(listPath)) throw new Error(`Missing ${listPath}`);

  const urls = readFileSync(listPath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) =>
      line.startsWith("http")
        ? line
        : `${BASE}${line.startsWith("/") ? "" : "/"}${line}`,
    );

  const limit = Number(process.env.LIMIT ?? 0);
  const targets = limit > 0 ? urls.slice(0, limit) : urls;
  console.log(`API build: ${targets.length} monsters, concurrency ${CONCURRENCY}`);

  const entries: Record<string, LocalEntry> = {};
  let next = 0;
  let processed = 0;
  let skipped = 0;

  async function worker(): Promise<void> {
    while (next < targets.length) {
      const current = next;
      next += 1;
      const slug = slugFromUrl(targets[current]!);
      const monster = await fetchMonster(slug);
      const entry = monster ? toEntry(monster, slug) : null;
      if (entry) entries[slug] = entry;
      else skipped += 1;

      processed += 1;
      if (processed % 250 === 0) {
        console.log(`Processed ${processed}/${targets.length} (skipped ${skipped})`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const sorted: Record<string, LocalEntry> = {};
  for (const key of Object.keys(entries).sort((a, b) => a.localeCompare(b, "ru"))) {
    sorted[key] = entries[key]!;
  }

  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, JSON.stringify(sorted), "utf8");
  console.log(`Wrote ${Object.keys(sorted).length} entries to ${OUTPUT} (skipped ${skipped})`);
}

await main();
