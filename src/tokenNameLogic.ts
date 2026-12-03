import {
  adjectiveKey,
  isAdjectiveFor,
  pickAdjective,
} from "./creatureTypes";

export interface TokenNameCandidate {
  id: string;
  baseName: string;
  creatureType: string;
  existingAdjective: string | null;
}

export interface TokenNameAssignment {
  id: string;
  name: string;
  adjective: string | null;
  creatureType: string;
}

/**
 * Builds stable, unique names for every bound token on a scene. Existing
 * adjectives are kept when possible; only missing or duplicated ones are
 * replaced. Sorting by id makes the result independent of Owlbear's item order.
 */
export function assignTokenNames(
  candidates: readonly TokenNameCandidate[],
  random: () => number = Math.random,
): TokenNameAssignment[] {
  const assignments = [...candidates]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((candidate) => ({
      id: candidate.id,
      baseName: candidate.baseName.trim(),
      creatureType: candidate.creatureType,
      adjective: null as string | null,
    }));

  const existingById = new Map(
    candidates.map((candidate) => [candidate.id, candidate.existingAdjective]),
  );
  const used = new Set<string>();
  for (const assignment of assignments) {
    const existing = existingById.get(assignment.id)?.trim();
    if (!existing || !isAdjectiveFor(assignment.creatureType, existing)) continue;
    const key = adjectiveKey(existing);
    if (used.has(key)) continue;
    assignment.adjective = existing;
    used.add(key);
  }

  for (const assignment of assignments) {
    if (assignment.adjective || !assignment.baseName) continue;
    assignment.adjective = pickAdjective(assignment.creatureType, used, random);
  }

  return assignments.map((assignment) => ({
    id: assignment.id,
    name: assignment.adjective
      ? `${assignment.baseName} ${assignment.adjective}`
      : assignment.baseName,
    adjective: assignment.adjective,
    creatureType: assignment.creatureType,
  }));
}
