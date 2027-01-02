export const NUMBER_CARDS = Array.from({ length: 13 }, (_, index) => index);
export const ADD_CARDS = [2, 4, 6, 8, 10] as const;
export const MAX_QUICK_POINTS = 250;
export const FLIP_7_CARD_COUNT = 7;
export type AddCard = (typeof ADD_CARDS)[number];
export type Mode = 'quick' | 'cards';
export type Score = { points: number; flip: boolean; bust: boolean };
export type Draft = {
  mode?: Mode;
  quick: string;
  numbers: number[];
  adds: AddCard[];
  double: boolean;
  flip: boolean;
  bust: boolean;
};
export const emptyDraft: Draft = { quick: '', numbers: [], adds: [], double: false, flip: false, bust: false };

export function canToggleNumber(numbers: number[], number: number) {
  return numbers.includes(number) || new Set(numbers).size < FLIP_7_CARD_COUNT;
}

export function calculateCards(numbers: number[], adds: AddCard[], double: boolean, bust = false) {
  const unique = new Set(numbers);
  const base = [...unique].reduce((sum, card) => sum + card, 0);
  const addition = adds.reduce((sum, card) => sum + card, 0);
  const flip = unique.size === FLIP_7_CARD_COUNT && !bust;
  const points = bust ? 0 : base * (double ? 2 : 1) + addition + (flip ? 15 : 0);
  return { base, addition, points, flip, bust };
}

export function calculateQuick(value: string, flip: boolean, bust: boolean): Score | null {
  if (bust) return { points: 0, flip: false, bust: true };
  const base = parsePoints(value);
  if (base === null) return null;
  const points = base + (flip ? 15 : 0);
  if (points > MAX_QUICK_POINTS) return null;
  return { points, flip, bust: false };
}

function parsePoints(value: string): number | null {
  const points = Number(value);
  return /^\d+$/.test(value.trim()) && Number.isSafeInteger(points) ? points : null;
}

export function scoreDraft(draft: Draft): Score | null {
  if (draft.mode !== 'cards') return calculateQuick(draft.quick, draft.flip, draft.bust);
  if (!draft.bust && !draft.numbers.length && !draft.adds.length && !draft.double) return null;
  if (!draft.bust && new Set(draft.numbers).size > FLIP_7_CARD_COUNT) return null;
  const { points, flip, bust } = calculateCards(draft.numbers, draft.adds, draft.double, draft.bust);
  return { points, flip, bust };
}

export type Player = { id: string; name: string; removed?: boolean };
export type Round = { scores: Record<string, Score> };

export function formatOrdinal(rank: number) {
  const lastTwo = rank % 100;
  const suffix = lastTwo >= 11 && lastTwo <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][rank % 10] ?? 'th';
  return rank + suffix;
}

export function standings(players: Player[], rounds: Round[]) {
  const totals = players.filter(player => !player.removed).map(player => {
    return {
      ...player,
      total: rounds.reduce((sum, round) => sum + (round.scores[player.id]?.points ?? 0), 0),
    };
  }).sort((a, b) => b.total - a.total);
  return totals.map(player => ({ ...player, rank: totals.findIndex(other => other.total === player.total) + 1 }));
}

export function gameOutcome(ranked: ReturnType<typeof standings>, target: number) {
  const leader = ranked[0];
  if (!leader || leader.total < target) return { status: 'playing' } as const;
  if (ranked[1]?.total === leader.total) return { status: 'tie-break' } as const;
  return { status: 'won', winner: leader } as const;
}
