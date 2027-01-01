import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateCards, calculateQuick, emptyDraft, nextDealer, scoreDraft, standings, winners } from './scoring.ts';
import { finishRound, initialGame, resetGame } from './game.ts';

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

test('only the highest scorers win once the target is reached, including ties', () => {
  const round = (a: number, b: number) => [{ dealer: 'a', scores: { a: entry(a), b: entry(b), c: entry(300) } }];
  assert.deepEqual(winners(players, [], 0), []);
  assert.deepEqual(winners(players, round(190, 180), 200), []);
  assert.deepEqual(winners(players, round(200, 200), 200).map(player => player.id), ['a', 'b']);
  assert.deepEqual(winners(players, round(210, 214), 200).map(player => player.id), ['b']);
  assert.deepEqual(standings(players, round(200, 200)).map(player => player.rank), [1, 1]);
});

test('round submission validates missing scores, snapshots entries and rotates the dealer', () => {
  const game = { ...initialGame, players, dealer: 'a', drafts: { a: { ...emptyDraft, quick: '18' } } };
  assert.deepEqual(finishRound(game), { missing: ['Bex'] });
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
