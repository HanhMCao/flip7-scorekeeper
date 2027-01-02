import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateCards, calculateQuick, canToggleNumber, emptyDraft, formatOrdinal, gameOutcome, scoreDraft, standings } from './scoring.ts';
import { finishRound, initialGame, resetGame, restoreGame, undoRound } from './game.ts';

const players = [
  { id: 'a', name: 'Alex' },
  { id: 'b', name: 'Bex' },
  { id: 'c', name: 'Cam', removed: true },
];
const entry = (points: number) => ({ points, flip: false, bust: false });

test('×2 doubles only the number cards, not modifiers or the Flip 7 bonus', () => {
  const score = calculateCards([5, 6, 7, 8, 9, 10, 11], [2, 10], true);
  assert.deepEqual(score, { base: 56, addition: 12, points: 139, flip: true, bust: false });
});

test('0 counts toward seven unique number cards, duplicates do not', () => {
  assert.equal(calculateCards([0, 1, 2, 3, 4, 5, 6], [], false).points, 36);
  assert.equal(calculateCards([0, 1, 2, 3, 4, 5, 5], [], false).flip, false);
});

test('the picker blocks an eighth unique number but allows correcting the selection', () => {
  const seven = [0, 1, 2, 3, 4, 5, 6];
  assert.equal(canToggleNumber([], 0), true);
  assert.equal(canToggleNumber(seven.slice(0, 6), 6), true);
  assert.equal(canToggleNumber(seven, 7), false);
  assert.equal(canToggleNumber(seven, 0), true);
  assert.equal(canToggleNumber([...seven.slice(0, 6), 5], 6), true);
  assert.deepEqual(scoreDraft({ ...emptyDraft, mode: 'cards', numbers: seven, adds: [4], double: true }),
    { points: 61, flip: true, bust: false });
  assert.equal(scoreDraft({ ...emptyDraft, mode: 'cards', numbers: [...seven, 7] }), null);
});

test('a bust scores zero and cannot earn the bonus in either mode', () => {
  const { points, flip, bust } = calculateCards([0, 1, 2, 3, 4, 5, 6], [4], true, true);
  assert.deepEqual({ points, flip, bust }, entryWithBust());
  assert.deepEqual(calculateQuick('100', true, true), entryWithBust());
});

function entryWithBust() {
  return { points: 0, flip: false, bust: true };
}

test('quick entry adds the bonus and rejects blank, decimal and negative scores', () => {
  assert.deepEqual(calculateQuick('40', true, false), { points: 55, flip: true, bust: false });
  for (const value of ['', '1.5', '-2', 'oops', '999999999999999999']) {
    assert.equal(calculateQuick(value, false, false), null);
  }
  assert.deepEqual(calculateQuick('0', false, false), entry(0));
  assert.equal(scoreDraft({ ...emptyDraft, mode: 'cards' }), null);
  assert.deepEqual(scoreDraft({ ...emptyDraft, mode: 'cards', numbers: [0] }), entry(0));
});

test('Quick Entry caps the final score at 250, including the Flip 7 bonus', () => {
  assert.deepEqual(calculateQuick('250', false, false), entry(250));
  assert.deepEqual(calculateQuick('235', true, false), { points: 250, flip: true, bust: false });
  assert.equal(calculateQuick('251', false, false), null);
  assert.equal(calculateQuick('236', true, false), null);
});

test('place labels use the correct ordinal suffix, including teen exceptions', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(formatOrdinal),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
});

test('standings give tied players the same place and skip the next place', () => {
  const everyone = players.map(player => ({ ...player, removed: false }));
  const rounds = [{ scores: { a: entry(10), b: entry(20), c: entry(20) } }];
  assert.deepEqual(standings(everyone, rounds).map(player => [player.id, formatOrdinal(player.rank)]),
    [['b', '1st'], ['c', '1st'], ['a', '3rd']]);
  assert.deepEqual(standings(everyone, []).map(player => player.rank), [1, 1, 1]);
  assert.deepEqual(standings([], rounds), []);
});

test('the game continues until a single player leads at or above the target', () => {
  const round = (a: number, b: number) => [{ scores: { a: entry(a), b: entry(b), c: entry(300) } }];
  const outcome = (rounds: ReturnType<typeof round>) => gameOutcome(standings(players, rounds), 200);
  assert.deepEqual(outcome([]), { status: 'playing' });
  assert.deepEqual(outcome(round(190, 180)), { status: 'playing' });
  assert.deepEqual(outcome(round(190, 190)), { status: 'playing' });
  assert.deepEqual(outcome(round(200, 200)), { status: 'tie-break' });
  assert.deepEqual(outcome(round(215, 215)), { status: 'tie-break' });
  const result = outcome([...round(200, 200), ...round(10, 14)]);
  assert.equal(result.status, 'won');
  if (result.status === 'won') assert.equal(result.winner.id, 'b');
  assert.equal(outcome(round(200, 180)).status, 'won');
  assert.deepEqual(standings(players, round(200, 200)).map(player => player.rank), [1, 1]);
});

test('a third active player can win a tie-break round', () => {
  const everyone = players.map(player => ({ ...player, removed: false }));
  const rounds = [
    { scores: { a: entry(200), b: entry(200), c: entry(180) } },
    { scores: { a: entry(1), b: entry(0), c: entry(22) } },
  ];
  const result = gameOutcome(standings(everyone, rounds), 200);
  if (result.status !== 'won') assert.fail('The tie-break should produce a winner');
  assert.equal(result.winner.id, 'c');
});

test('undo discards all unfinished scores', () => {
  const game = {
    ...initialGame, players,
    rounds: [{ scores: { a: entry(18), b: entry(0) } }],
    drafts: { a: { ...emptyDraft, quick: '123' }, b: { ...emptyDraft, mode: 'cards' as const, numbers: [7, 12], bust: true } },
  };
  const undone = undoRound(game);
  assert.deepEqual(undone.rounds, []);
  assert.deepEqual(undone.drafts, {});
  assert.equal(undoRound(initialGame), initialGame);
});

test('round submission validates missing scores, snapshots entries and clears drafts', () => {
  const game = { ...initialGame, players, drafts: { a: { ...emptyDraft, quick: '18' } } };
  assert.deepEqual(finishRound(game), { missing: ['b'] });
  assert.deepEqual(finishRound(initialGame), { missing: [] });
  const result = finishRound({ ...game, drafts: { ...game.drafts, b: { ...emptyDraft, mode: 'cards', numbers: [0] } } });
  if (!('game' in result)) assert.fail('Every active player has submitted a score');
  const next = result.game;
  assert.deepEqual(next.rounds, [{ scores: { a: entry(18), b: entry(0) } }]);
  assert.deepEqual(next.drafts, {});
  assert.deepEqual(resetGame(next, true).players.map(player => player.id), ['a', 'b']);
  assert.deepEqual(resetGame(next, false).rounds, []);
});

test('restore preserves saved totals and card drafts from the previous scorekeeper', () => {
  const game = restoreGame(JSON.stringify({
    players: [{ id: 'a', name: 'Alex', hue: 138 }], dealer: 'a', mode: 'cards',
    rounds: [{ dealer: 'a', scores: { a: entry(56) } }],
    drafts: { a: { ...emptyDraft, numbers: [12], double: true } },
  }));
  assert.equal(standings(game.players, game.rounds)[0].total, 56);
  assert.deepEqual(scoreDraft(game.drafts.a), entry(24));
  assert.equal(restoreGame(null), initialGame);
  assert.equal(restoreGame('broken'), initialGame);
});

test('reset scores preserves the active roster through reload, while starting fresh clears it', () => {
  const game = {
    ...initialGame, players,
    rounds: [{ scores: { a: entry(18), b: entry(6) } }],
    drafts: { a: { ...emptyDraft, quick: '7' } },
  };
  const reset = resetGame(game, true);
  assert.deepEqual(reset, { ...initialGame, players: players.slice(0, 2) });
  const reloaded = restoreGame(JSON.stringify(reset));
  assert.deepEqual(standings(reloaded.players, reloaded.rounds).map(player => [player.id, player.name, player.total]), [
    ['a', 'Alex', 0],
    ['b', 'Bex', 0],
  ]);
  assert.deepEqual(resetGame(game, false), initialGame);
});
