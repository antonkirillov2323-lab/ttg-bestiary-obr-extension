export interface DiceTerm {
  count: number;
  sides: number;
  sign: 1 | -1;
}

export interface DiceFormula {
  raw: string;
  terms: DiceTerm[];
  modifier: number;
}

export interface DiceRoll {
  total: number;
  breakdown: string;
  formula: string;
}

const DIE_LETTERS = "dDкК";

function normalizeFormula(input: string): string {
  return input
    .replace(/[\u00a0\u202f\u2009\u200a]/g, " ")
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses dice formulas such as `3к10 + 3`, `6d8-1`, `2d6` or `1к8 + 2к4 + 5`.
 * Plain numbers are intentionally not treated as dice formulas.
 */
export function parseDiceFormula(input: string): DiceFormula | null {
  const raw = normalizeFormula(input);
  if (!raw) return null;

  const tokens = raw.match(/[+-]?\s*(?:\d+\s*[dDкК]\s*\d+|\d+)/g);
  if (!tokens) return null;

  const terms: DiceTerm[] = [];
  let modifier = 0;
  let matchedLength = 0;

  for (const token of tokens) {
    const trimmed = token.trim();
    const sign: 1 | -1 = trimmed.startsWith("-") ? -1 : 1;
    const body = trimmed.replace(/^[+-]\s*/, "");
    const diceMatch = body.match(
      new RegExp(`^(\\d+)\\s*[${DIE_LETTERS}]\\s*(\\d+)$`),
    );

    if (diceMatch) {
      const count = Number(diceMatch[1]);
      const sides = Number(diceMatch[2]);
      if (count < 1 || count > 100 || sides < 2 || sides > 1000) return null;
      terms.push({ count, sides, sign });
    } else {
      const value = Number(body);
      if (!Number.isFinite(value)) return null;
      modifier += sign * value;
    }

    matchedLength += token.length;
  }

  // Reject strings that contain unparsed non-numeric modifiers, e.g.
  // "10 + пятикратный уровень шамана".
  const consumed = tokens.join("").length;
  const withoutSpaces = raw.replace(/\s+/g, "");
  const tokensWithoutSpaces = tokens.join("").replace(/\s+/g, "");
  if (terms.length === 0 || withoutSpaces !== tokensWithoutSpaces) {
    void consumed;
    void matchedLength;
    return null;
  }

  return { raw, terms, modifier };
}

function randomDie(sides: number): number {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buffer = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / sides) * sides;
    do {
      crypto.getRandomValues(buffer);
    } while (buffer[0] >= limit);
    return (buffer[0] % sides) + 1;
  }
  return Math.floor(Math.random() * sides) + 1;
}

export function rollParsedFormula(formula: DiceFormula): DiceRoll {
  const pieces: string[] = [];
  let total = formula.modifier;

  for (const term of formula.terms) {
    const rolls: number[] = [];
    let sum = 0;
    for (let i = 0; i < term.count; i += 1) {
      const roll = randomDie(term.sides);
      rolls.push(roll);
      sum += roll;
    }
    total += term.sign * sum;

    const notation = `${term.count}d${term.sides}`;
    const detail = term.count <= 8 ? ` (${rolls.join("+")})` : "";
    const signed = term.sign === 1 ? `+ ${notation}` : `- ${notation}`;
    pieces.push(`${signed}${detail}`);
  }

  if (formula.modifier !== 0 || pieces.length === 0) {
    const sign = formula.modifier >= 0 ? "+" : "-";
    pieces.push(`${sign} ${Math.abs(formula.modifier)}`);
  }

  const breakdown = pieces.join(" ").replace(/^\+\s/, "");
  return { total, breakdown: `${breakdown} = ${total}`, formula: formula.raw };
}

/** Rolls a dice formula. Returns null when the string has no valid dice term. */
export function rollDiceFormula(input: string): DiceRoll | null {
  const formula = parseDiceFormula(input);
  return formula ? rollParsedFormula(formula) : null;
}
