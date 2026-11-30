import { hpCurrent, hpMaximum } from "./hp";
import type { StatblockData } from "./types";

export function formatBadgeText(data: StatblockData): string {
  const current = hpCurrent(data.hp);
  const maximum = hpMaximum(data.hp);
  const hpText = current === null
    ? "—"
    : maximum === null
      ? String(current)
      : `${current}/${maximum}`;

  const ac = data.ac?.value;
  return ac !== null && ac !== undefined ? `${hpText} · AC ${ac}` : hpText;
}
