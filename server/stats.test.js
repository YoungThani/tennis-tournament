// Tests for player statistics. Run with: npm test

const test = require('node:test');
const assert = require('node:assert');
const { playerStats, isBreakPoint } = require('./stats');
const { scoreFromLog } = require('./scoring');

const game1 = '1111';
const game2 = '2222';

// A small helper to build a match object like the ones from the database
function match(pointLog, { player1Id = 10, player2Id = 20, bestOf = 3, firstServer = 1 } = {}) {
  return { pointLog, player1Id, player2Id, bestOf, firstServer };
}

test('a player with no matches has zero stats and no percentages', () => {
  const s = playerStats(10, []);
  assert.strictEqual(s.matchesPlayed, 0);
  assert.strictEqual(s.winPercent, null);
});

test('win/loss, sets and games from a finished match', () => {
  // Player 1 wins 6-0 6-0
  const m = match(game1.repeat(12));
  const winner = playerStats(10, [m]);
  const loser = playerStats(20, [m]);

  assert.strictEqual(winner.matchesWon, 1);
  assert.strictEqual(winner.setsWon, 2);
  assert.strictEqual(winner.gamesWon, 12);
  assert.strictEqual(winner.winPercent, 100);

  assert.strictEqual(loser.matchesLost, 1);
  assert.strictEqual(loser.setsLost, 2);
  assert.strictEqual(loser.gamesLost, 12);
  assert.strictEqual(loser.winPercent, 0);
});

test('an unfinished match counts points but not a win or loss', () => {
  const s = playerStats(10, [match('1121')]);
  assert.strictEqual(s.matchesPlayed, 0);
  assert.strictEqual(s.pointsPlayed, 4);
  assert.strictEqual(s.pointsWon, 3);
  assert.strictEqual(s.pointsWonPercent, 75);
});

test('service games held', () => {
  // Player 1 serves game 1 and holds; player 2 serves game 2 and player 1 breaks
  const s1 = playerStats(10, [match(game1 + game1)]);
  assert.strictEqual(s1.serviceGamesPlayed, 1);
  assert.strictEqual(s1.serviceGamesHeld, 1);

  const s2 = playerStats(20, [match(game1 + game1)]);
  assert.strictEqual(s2.serviceGamesPlayed, 1);
  assert.strictEqual(s2.serviceGamesHeld, 0);
  assert.strictEqual(s2.serviceGamesHeldPercent, 0);
});

test('break point detection', () => {
  // Player 1 serving: 0-40 → break point for player 2
  assert.strictEqual(isBreakPoint(scoreFromLog('222', 3, 1)), true);
  // Player 1 serving: 40-0 → not a break point
  assert.strictEqual(isBreakPoint(scoreFromLog('111', 3, 1)), false);
});

test('break points saved and converted', () => {
  // Player 1 serves. 0-40 (3 break points), saves two, then player 2 converts the third.
  // Points: 2 2 2 (0-40) · 1 (15-40, saved 1) · 1 (30-40, saved 2) · 2 (game player 2)
  const m = match('222112');
  const server = playerStats(10, [m]);
  const receiver = playerStats(20, [m]);

  assert.strictEqual(server.breakPointsFaced, 3);
  assert.strictEqual(server.breakPointsSaved, 2);
  assert.strictEqual(receiver.breakPointChances, 3);
  assert.strictEqual(receiver.breakPointsConverted, 1);
});

test('stats add up across several matches, as player 1 or player 2', () => {
  const won = match(game1.repeat(12), { player1Id: 10, player2Id: 20 });
  const lost = match(game1.repeat(12), { player1Id: 30, player2Id: 10 }); // player 10 is player 2 here
  const s = playerStats(10, [won, lost]);
  assert.strictEqual(s.matchesPlayed, 2);
  assert.strictEqual(s.matchesWon, 1);
  assert.strictEqual(s.matchesLost, 1);
  assert.strictEqual(s.winPercent, 50);
});
