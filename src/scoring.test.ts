import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateCards, calculateQuick, editFlipBonus, emptyDraft, gameOutcome, nextDealer, scoreDraft, standings } from './scoring.ts';
import { finishRound, initialGame, resetGame, undoRound } from './game.ts';

const players = [
  { id: 'a', name: 'Alex', hue: 0 },
  { id: 'b', name: 'Bex', hue: 72 },
  { id: 'c', name: 'Cam', hue: 154, removed: true },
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
  assert.equal(scoreDraft(emptyDraft, 'cards'), null);
  assert.deepEqual(scoreDraft({ ...emptyDraft, numbers: [0] }, 'cards'), entry(0));
});

test('Quick Entry caps the final score at 250, including the Flip 7 bonus', () => {
  assert.deepEqual(calculateQuick('250', false, false), entry(250));
  assert.deepEqual(calculateQuick('235', true, false), { points: 250, flip: true, bust: false });
  assert.equal(calculateQuick('251', false, false), null);
  assert.equal(calculateQuick('236', true, false), null);
});

test('the game continues until a single player leads at or above the target', () => {
  const round = (a: number, b: number) => [{ dealer: 'a', scores: { a: entry(a), b: entry(b), c: entry(300) } }];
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
    { dealer: 'a', scores: { a: entry(200), b: entry(200), c: entry(180) } },
    { dealer: 'b', scores: { a: entry(1), b: entry(0), c: entry(22) } },
  ];
  const result = gameOutcome(standings(everyone, rounds), 200);
  if (result.status !== 'won') assert.fail('The tie-break should produce a winner');
  assert.equal(result.winner.id, 'c');
});

test('history Flip 7 toggles adjust valid scores without producing negative points', () => {
  assert.equal(editFlipBonus('20', true), '35');
  assert.equal(editFlipBonus('35', false), '20');
  assert.equal(editFlipBonus('10', false), '0');
  assert.equal(editFlipBonus('', true), '');
  assert.equal(editFlipBonus('-1', true), '-1');
});

test('undo discards all unfinished scores and preserves per-player entry modes', () => {
  const game = {
    ...initialGame, players, dealer: 'b',
    rounds: [{ dealer: 'a', scores: { a: entry(18), b: entry(0) } }],
    drafts: { a: { ...emptyDraft, quick: '123' }, b: { ...emptyDraft, mode: 'cards' as const, numbers: [7, 12], bust: true } },
  };
  const undone = undoRound(game);
  assert.deepEqual(undone.rounds, []);
  assert.equal(undone.dealer, 'a');
  assert.deepEqual(undone.drafts, { b: { ...emptyDraft, mode: 'cards' } });
  assert.equal(undoRound(initialGame), initialGame);
});

test('round submission validates missing scores, snapshots entries and rotates the dealer', () => {
  const game = { ...initialGame, players, dealer: 'a', drafts: { a: { ...emptyDraft, quick: '18' } } };
  assert.deepEqual(finishRound(game), { missing: ['b'] });
  assert.deepEqual(finishRound(initialGame), { missing: [] });
  const result = finishRound({ ...game, drafts: { ...game.drafts, b: { ...emptyDraft, mode: 'cards', numbers: [0] } } });
  if (!('game' in result)) assert.fail('Every active player has submitted a score');
  const next = result.game;
  assert.deepEqual(next.rounds, [{ dealer: 'a', scores: { a: entry(18), b: entry(0) } }]);
  assert.equal(next.dealer, 'b');
  assert.deepEqual(next.drafts, { b: { ...emptyDraft, mode: 'cards' } });
  assert.equal(nextDealer(players, 'b'), 'a');
  assert.equal(nextDealer([], null), null);
  assert.deepEqual(resetGame(next, true).players.map(player => player.id), ['a', 'b']);
  assert.deepEqual(resetGame(next, false).rounds, []);
});
