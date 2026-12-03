import { mkdirSync, writeFileSync } from "node:fs";

const BASE = "https://5e14.ttg.club";
const PAGE_SIZE = 500;

function slugFromUrl(url) {
  const parts = String(url ?? "").split("/").filter(Boolean);
  return parts[0]?.toLowerCase() === "bestiary" ? parts[1] : null;
}

async function fetchPage(page) {
  const response = await fetch(`${BASE}/api/v1/bestiary`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      page,
      size: PAGE_SIZE,
      order: [
        { field: "exp", direction: "asc" },
        { field: "name", direction: "asc" },
      ],
    }),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} on page ${page}`);
  return response.json();
}

const types = {};
let page = 0;
while (true) {
  const rows = await fetchPage(page);
  console.log(`page ${page}: ${rows.length}`);
  for (const row of rows) {
    const slug = slugFromUrl(row.url);
    const type = typeof row.type === "string" ? row.type.trim() : "";
    if (slug && type) types[decodeURIComponent(slug)] = type;
  }
  if (rows.length < PAGE_SIZE) break;
  page += 1;
}

mkdirSync("data", { recursive: true });
writeFileSync("data/bestiary-types.json", `${JSON.stringify(types, null, 2)}\n`, "utf8");
console.log(`wrote ${Object.keys(types).length} types`);
