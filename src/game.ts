import { emptyDraft, scoreDraft } from './scoring.ts';
import type { Draft, Mode, Player, Round, Score } from './scoring.ts';

export type Game = {
  players: Player[];
  rounds: Round[];
  drafts: Record<string, Draft>;
};

const storageKey = 'flip-seven-scorekeeper-v1';
export const initialGame: Game = { players: [], rounds: [], drafts: {} };
export const TARGET = 200;

export function loadGame(): Game {
  try {
    return restoreGame(localStorage.getItem(storageKey));
  } catch {
    return initialGame;
  }
}

export function restoreGame(saved: string | null): Game {
  try {
    if (!saved) return initialGame;
    const { players = [], rounds = [], drafts = {}, mode } = JSON.parse(saved) as Partial<Game> & { mode?: Mode };
    return {
      players: players.map(({ id, name, removed }) => ({ id, name, removed })),
      rounds: rounds.map(({ scores }) => ({ scores })),
      drafts: Object.fromEntries(Object.entries(drafts).map(([id, draft]) => [id, { ...draft, mode: draft.mode ?? mode }])),
    };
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
  return { ...initialGame, players };
}

export function finishRound(game: Game): { game: Game } | { missing: string[] } {
  const scores: Record<string, Score> = {};
  const missing: string[] = [];
  for (const player of game.players) {
    if (player.removed) continue;
    const draft = game.drafts[player.id] ?? emptyDraft;
    const score = scoreDraft(draft);
    if (score) scores[player.id] = score;
    else missing.push(player.id);
  }
  if (missing.length || !Object.keys(scores).length) return { missing };
  return {
    game: {
      ...game,
      rounds: [...game.rounds, { scores }],
      drafts: {},
    },
  };
}

export function undoRound(game: Game): Game {
  if (!game.rounds.length) return game;
  return {
    ...game,
    rounds: game.rounds.slice(0, -1),
    drafts: {},
  };
}
