export const NUMBER_CARDS = Array.from({ length: 13 }, (_, index) => index);
export const ADD_CARDS = [2, 4, 6, 8, 10] as const;
export const MAX_QUICK_POINTS = 250;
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

export function calculateCards(numbers: number[], adds: AddCard[], double: boolean, bust = false) {
  const unique = new Set(numbers);
  const base = [...unique].reduce((sum, card) => sum + card, 0);
  const addition = adds.reduce((sum, card) => sum + card, 0);
  const flip = unique.size >= 7 && !bust;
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

export function parsePoints(value: string): number | null {
  const points = Number(value);
  return /^\d+$/.test(value.trim()) && Number.isSafeInteger(points) ? points : null;
}

export function editFlipBonus(value: string, enable: boolean): string {
  const points = parsePoints(value);
  if (points === null) return value;
  return String(Math.max(0, points + (enable ? 15 : -15)));
}

export function scoreDraft(draft: Draft, mode: Mode): Score | null {
  if (mode === 'quick') return calculateQuick(draft.quick, draft.flip, draft.bust);
  if (!draft.bust && !draft.numbers.length && !draft.adds.length && !draft.double) return null;
  const { points, flip, bust } = calculateCards(draft.numbers, draft.adds, draft.double, draft.bust);
  return { points, flip, bust };
}

export type Player = { id: string; name: string; hue: number; removed?: boolean };
export type Round = { dealer: string | null; scores: Record<string, Score> };

export function standings(players: Player[], rounds: Round[]) {
  const totals = players.filter(player => !player.removed).map(player => {
    const scores = rounds.flatMap(round => round.scores[player.id] ?? []);
    return {
      ...player,
      total: scores.reduce((sum, score) => sum + score.points, 0),
      flips: scores.filter(score => score.flip).length,
      busts: scores.filter(score => score.bust).length,
      best: Math.max(0, ...scores.map(score => score.points)),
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

export function nextDealer(players: Player[], dealer: string | null): string | null {
  const start = players.findIndex(player => player.id === dealer);
  for (let offset = 1; offset <= players.length; offset++) {
    const player = players[(start + offset) % players.length];
    if (!player.removed) return player.id;
  }
  return null;
}
