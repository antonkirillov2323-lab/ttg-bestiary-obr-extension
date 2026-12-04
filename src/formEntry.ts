import "./styles.css";
import OBR, { type Item } from "@owlbear-rodeo/sdk";
import { getProxyTemplate, setProxyTemplate } from "./config";
import { rollDiceFormula } from "./dice";
import { clampHp, hpCurrent as currentHp } from "./hp";
import {
  findLocalStatblock,
  findLocalStatblockBySlug,
  searchBestiary,
  type BestiarySuggestion,
} from "./localBestiary";
import { loadStatblock, type LoadedStatblock } from "./parser";
import {
  clearStatblock,
  createStatblockData,
  getItemById,
  saveStatblock,
} from "./store";
import {
  FORM_MODAL_ID,
  getStatblock,
  type ParsedStatblock,
  type StatblockData,
} from "./types";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

const fields = {
  formTitle: element("form-title"),
  targetName: element("target-name"),
  search: element<HTMLInputElement>("search"),
  suggestions: element("suggestions"),
  url: element<HTMLInputElement>("url"),
  name: element<HTMLInputElement>("name"),
  ac: element<HTMLInputElement>("ac"),
  acDetail: element<HTMLInputElement>("ac-detail"),
  hpAverage: element<HTMLInputElement>("hp-average"),
  hpFormula: element<HTMLInputElement>("hp-formula"),
  hpRolled: element<HTMLInputElement>("hp-rolled"),
  hpCurrent: element<HTMLInputElement>("hp-current"),
  speed: element<HTMLInputElement>("speed"),
  proxy: element<HTMLInputElement>("proxy"),
  status: element("status"),
};

const params = new URLSearchParams(location.search);
const itemId = params.get("item") ?? "";
const mode = params.get("mode") ?? "link";

let targetItem: Item | null = null;
let currentData: StatblockData | null = null;

type StatusKind = "info" | "success" | "error";

function setStatus(message: string, kind: StatusKind = "info"): void {
  fields.status.textContent = message;
  fields.status.dataset.kind = kind;
}

function optionalNumber(input: HTMLInputElement): number | null {
  const raw = input.value.trim();
  if (!raw) return null;
  const value = Number(raw.replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

let suggestionGeneration = 0;

function createSuggestionButton(suggestion: BestiarySuggestion): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "suggestion";
  button.dataset.slug = suggestion.slug;

  const name = document.createElement("span");
  name.className = "suggestion__name";
  name.textContent = suggestion.name;

  const meta = document.createElement("span");
  meta.className = "suggestion__meta";
  meta.textContent = [
    suggestion.ac !== null ? `AC ${suggestion.ac}` : null,
    suggestion.hpAverage !== null ? `HP ${suggestion.hpAverage}` : null,
    suggestion.speed,
  ]
    .filter(Boolean)
    .join(" · ");

  button.append(name, meta);
  return button;
}

async function updateSuggestions(): Promise<void> {
  const query = fields.search.value.trim();
  const generation = ++suggestionGeneration;

  if (query.length < 2) {
    fields.suggestions.replaceChildren();
    return;
  }

  setStatus("Ищем существо в бестиарии…");
  try {
    const results = await searchBestiary(query, 8);
    if (generation !== suggestionGeneration) return;

    if (results.length === 0) {
      fields.suggestions.replaceChildren();
      setStatus("Ничего не найдено. Попробуйте другое название.", "error");
      return;
    }

    fields.suggestions.replaceChildren(...results.map(createSuggestionButton));
    setStatus(`Найдено ${results.length}. Выберите существо под строкой.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(`Не удалось прочитать встроенную базу: ${message}`, "error");
  }
}

async function applySuggestion(slug: string): Promise<void> {
  suggestionGeneration += 1;
  fields.suggestions.replaceChildren();
  setStatus("Загружаем выбранное существо…");

  try {
    const loaded = await findLocalStatblockBySlug(slug);
    if (!loaded) {
      setStatus("Существо не найдено во встроенной базе.", "error");
      return;
    }

    const data = createStatblockData(loaded, loaded.url, false);
    fillForm(data);
    fields.search.value = data.monsterName ?? slug.replace(/_/g, " ");

    const rolled = data.hp?.rolled !== null && data.hp?.rolled !== undefined
      ? ` HP после броска: ${data.hp.rolled}.`
      : "";
    await persist(data, `Существо привязано к токену.${rolled}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(`Не удалось привязать существо: ${message}`, "error");
  }
}

function fillForm(data: StatblockData): void {
  fields.url.value = data.url;
  fields.name.value = data.monsterName ?? "";
  fields.ac.value = data.ac?.value !== null && data.ac?.value !== undefined
    ? String(data.ac.value)
    : "";
  fields.acDetail.value = data.ac?.detail ?? "";
  fields.hpAverage.value = data.hp?.average !== null && data.hp?.average !== undefined
    ? String(data.hp.average)
    : "";
  fields.hpFormula.value = data.hp?.formula ?? "";
  fields.hpRolled.value = data.hp?.rolled !== null && data.hp?.rolled !== undefined
    ? String(data.hp.rolled)
    : "";
  fields.hpCurrent.value = data.hp ? String(currentHp(data.hp) ?? "") : "";
  fields.speed.value = data.speed?.raw ?? "";
}

function assembleData(manual: boolean): StatblockData {
  const acValue = optionalNumber(fields.ac);
  const acDetail = fields.acDetail.value.trim();
  const acRaw = [acValue ?? "", acDetail && `(${acDetail})`].filter(Boolean).join(" ").trim();
  const hpAverage = optionalNumber(fields.hpAverage);
  const hpFormula = fields.hpFormula.value.trim() || null;
  const hpRolled = optionalNumber(fields.hpRolled);
  const maximum = hpRolled ?? hpAverage;
  let hpCurrentValue = optionalNumber(fields.hpCurrent);
  if (hpCurrentValue === null) {
    hpCurrentValue = currentHp(currentData?.hp);
  }
  if (hpCurrentValue !== null) {
    hpCurrentValue = clampHp(hpCurrentValue, maximum);
  }
  const hpRaw = [
    hpAverage ?? "",
    hpFormula && `(${hpFormula})`,
  ].filter(Boolean).join(" ").trim();

  const parsed: ParsedStatblock = {
    monsterName: fields.name.value.trim() || null,
    ac: acValue !== null || acDetail ? { value: acValue, detail: acDetail || null, raw: acRaw } : null,
    hp: hpAverage !== null || hpFormula || hpRolled !== null || hpCurrentValue !== null
      ? {
          average: hpAverage,
          formula: hpFormula,
          rolled: hpRolled,
          current: hpCurrentValue,
          raw: hpRaw,
        }
      : null,
    speed: fields.speed.value.trim()
      ? { raw: fields.speed.value.trim(), parts: [{ label: "", value: fields.speed.value.trim() }] }
      : null,
    ability: currentData?.ability ?? null,
    damageImmunities: currentData?.damageImmunities ?? null,
    conditionImmunities: currentData?.conditionImmunities ?? null,
    damageVulnerabilities: currentData?.damageVulnerabilities ?? null,
    creatureType: currentData?.creatureType ?? null,
    adjective: currentData?.adjective ?? null,
    warnings: [],
  };

  return createStatblockData(parsed, fields.url.value.trim(), manual);
}

async function persist(data: StatblockData, message: string): Promise<void> {
  if (!itemId) {
    setStatus("Токен не указан — некуда сохранять данные.", "error");
    return;
  }
  await saveStatblock(itemId, data);
  currentData = data;
  setStatus(message, "success");
}

/**
 * Updates a token without touching its current HP: the new source data is
 * merged with the HP already stored on the token. Rerolling is a separate action.
 */
function preserveCurrentHp(loaded: ParsedStatblock): ParsedStatblock {
  const existing = currentData?.hp;
  if (!existing) return loaded;
  if (!loaded.hp) return { ...loaded, hp: existing };
  return {
    ...loaded,
    hp: {
      ...loaded.hp,
      rolled: existing.rolled,
      current: currentHp(existing),
    },
  };
}

async function loadFromUrl(
  url: string,
  persistResult: boolean,
  keepHp = false,
): Promise<void> {
  const proxy = fields.proxy.value.trim() || getProxyTemplate();
  setStatus("Загружаем страницу монстра…");

  try {
    // The bundled database is checked first: no CORS, no proxy, no network.
    let loaded: LoadedStatblock | null = null;
    try {
      loaded = await findLocalStatblock(url);
    } catch {
      // A missing/unavailable database simply falls through to network loading.
    }
    loaded ??= await loadStatblock(url, proxy);

    const data = createStatblockData(
      keepHp ? preserveCurrentHp(loaded) : loaded,
      loaded.url,
      false,
    );
    fillForm(data);

    const source = loaded.source === "local"
      ? "из встроенной базы"
      : loaded.source === "proxy"
        ? "через CORS-прокси"
        : "напрямую";
    const warnings = loaded.warnings.length ? `\nВнимание: ${loaded.warnings.join("; ")}` : "";
    const preservedHp = keepHp && currentData?.hp ? currentHp(data.hp) : null;
    const hpInfo = preservedHp !== null
      ? `\nHP сохранено: ${preservedHp}`
      : data.hp?.rolled !== null && data.hp?.rolled !== undefined
        ? `\nHP после броска: ${data.hp.rolled}`
        : "";

    if (persistResult) {
      await persist(data, `Загружено ${source}. Данные привязаны к токену.${hpInfo}${warnings}`);
    } else {
      currentData = data;
      setStatus(`Загружено ${source}. Проверьте поля и нажмите «Сохранить вручную».${hpInfo}${warnings}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(`${message}\n\nПрямой запрос не удался. Укажите CORS-прокси в поле ниже или заполните AC/HP/Скорость вручную и нажмите «Сохранить вручную».`, "error");
  }
}

async function rerollHp(): Promise<void> {
  const formula = fields.hpFormula.value.trim();
  if (!formula) {
    setStatus("Формула костей не задана — нечего перебрасывать.", "error");
    return;
  }

  const roll = rollDiceFormula(formula);
  if (!roll) {
    setStatus("Не удалось разобрать формулу. Поддерживаются форматы XdY±Z, 2d6+1, 3к10-2 и др.", "error");
    return;
  }

  fields.hpRolled.value = String(roll.total);
  fields.hpCurrent.value = String(roll.total);
  const data = assembleData(currentData?.manual ?? false);
  await persist(data, `Максимум HP переброшен: ${roll.breakdown}. Текущее HP установлено на ${roll.total}.`);
}

async function clearBinding(): Promise<void> {
  if (!itemId) return;
  await clearStatblock(itemId);
  await OBR.notification.show("Привязка к бестиарию удалена", "INFO");
  await OBR.modal.close(FORM_MODAL_ID);
}

async function initialize(): Promise<void> {
  fields.proxy.value = getProxyTemplate();

  if (mode === "refresh") {
    fields.formTitle.textContent = "Обновить данные";
    document.title = "Обновить данные";
  }

  if (!OBR.isAvailable) {
    setStatus("Это окно должно открываться внутри Owlbear Rodeo.", "error");
    return;
  }

  if (!itemId) {
    setStatus("Токен не указан. Закройте окно и вызвайте пункт меню снова.", "error");
    return;
  }

  targetItem = await getItemById(itemId);
  if (!targetItem) {
    setStatus("Токен не найден на текущей сцене.", "error");
    return;
  }

  fields.targetName.textContent = targetItem.name;
  currentData = getStatblock(targetItem);
  if (currentData) {
    fillForm(currentData);
    fields.search.value = currentData.monsterName ?? "";
  }

  if (mode === "refresh" && currentData?.url) {
    await loadFromUrl(currentData.url, false, true);
  } else if (currentData) {
    setStatus("Текущие данные загружены. Измените значения или нажмите «Сохранить вручную».");
  } else {
    setStatus("Введите название существа — под строкой появятся подсказки из бестиария.");
  }
}

fields.search.addEventListener("input", () => {
  void updateSuggestions();
});
fields.search.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    const first = fields.suggestions.querySelector<HTMLButtonElement>("button.suggestion");
    if (first?.dataset.slug) void applySuggestion(first.dataset.slug);
    return;
  }
  if (event.key === "Escape") {
    fields.suggestions.replaceChildren();
    suggestionGeneration += 1;
  }
});
fields.suggestions.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button.suggestion");
  const slug = button?.dataset.slug;
  if (slug) void applySuggestion(slug);
});
element("save").addEventListener("click", () => {
  void persist(assembleData(true), "Значения сохранены вручную.");
});
element("reroll").addEventListener("click", () => {
  void rerollHp();
});
element("clear").addEventListener("click", () => {
  void clearBinding();
});
element("close").addEventListener("click", () => {
  void OBR.modal.close(FORM_MODAL_ID);
});
fields.proxy.addEventListener("change", () => setProxyTemplate(fields.proxy.value));

OBR.onReady(() => {
  void initialize();
});
