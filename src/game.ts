import { emptyDraft, scoreDraft, nextDealer } from './scoring.ts';
import type { Draft, Mode, Player, Round, Score } from './scoring.ts';

export type Game = {
  players: Player[];
  rounds: Round[];
  target: number;
  dealer: string | null;
  drafts: Record<string, Draft>;
  mode: Mode;
  sort: 'score' | 'seating';
  theme: 'light' | 'dark';
};

const storageKey = 'flip-seven-scorekeeper-v1';
export const initialGame: Game = {
  players: [], rounds: [], target: 200, dealer: null, drafts: {},
  mode: 'quick', sort: 'score', theme: 'light',
};

export function loadGame(): Game {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved ? { ...initialGame, ...JSON.parse(saved) } : initialGame;
  } catch {
    return initialGame;
  }
}

export function storeGame(game: Game) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(game));
  } catch {
    return false;
  }
  return true;
}

export function resetGame(game: Game, keepPlayers: boolean): Game {
  const players = keepPlayers ? game.players.filter(player => !player.removed) : [];
  return {
    ...game, players, rounds: [], drafts: {}, dealer: players[0]?.id ?? null,
    target: keepPlayers ? game.target : initialGame.target,
  };
}

export function finishRound(game: Game): { game: Game } | { missing: string[] } {
  const scores: Record<string, Score> = {};
  const missing: string[] = [];
  for (const player of game.players) {
    if (player.removed) continue;
    const draft = game.drafts[player.id] ?? emptyDraft;
    const score = scoreDraft(draft, draft.mode ?? game.mode);
    if (score) scores[player.id] = score;
    else missing.push(player.name);
  }
  if (missing.length || !Object.keys(scores).length) return { missing };
  return {
    game: {
      ...game,
      rounds: [...game.rounds, { dealer: game.dealer, scores }],
      dealer: nextDealer(game.players, game.dealer),
      drafts: Object.fromEntries(Object.entries(game.drafts).flatMap(([id, draft]) => (
        draft.mode ? [[id, { ...emptyDraft, mode: draft.mode }]] : []
      ))),
    },
  };
}
