// Player statistics, worked out by replaying every match point by point.
// Like scoring.js, there's no database code here, so it's easy to test (see stats.test.js).

const { newScore, addPoint, currentServer, isTiebreak, setWinner } = require('./scoring');

// Did this point end a game? (After a game, the points go back to 0-0.)
function gameEnded(before, after) {
  const gamesBefore = before.sets.flat().reduce((a, b) => a + b, 0);
  const gamesAfter = after.sets.flat().reduce((a, b) => a + b, 0);
  return gamesAfter > gamesBefore;
}

// Is this a break point? (The player receiving serve would win the game by winning this point.)
function isBreakPoint(score) {
  if (score.winner || isTiebreak(score)) return false;
  const receiver = 3 - currentServer(score);
  return gameEnded(score, addPoint(score, receiver));
}

function emptyStats() {
  return {
    matchesPlayed: 0, matchesWon: 0, matchesLost: 0,
    setsWon: 0, setsLost: 0,
    gamesWon: 0, gamesLost: 0,
    pointsWon: 0, pointsPlayed: 0,
    serviceGamesHeld: 0, serviceGamesPlayed: 0,
    breakPointsConverted: 0, breakPointChances: 0, // on the other player's serve
    breakPointsSaved: 0, breakPointsFaced: 0,      // on your own serve
  };
}

// Add one match to a player's stats. `side` is 1 or 2: which player they were in this match.
function addMatch(stats, match, side) {
  let score = newScore(match.bestOf, match.firstServer);

  // Replay the match point by point
  for (const char of match.pointLog) {
    const pointWinner = Number(char);
    const server = currentServer(score);
    const breakPoint = isBreakPoint(score);
    const tiebreak = isTiebreak(score);
    const before = score;
    score = addPoint(score, pointWinner);

    stats.pointsPlayed += 1;
    if (pointWinner === side) stats.pointsWon += 1;

    if (breakPoint) {
      if (server === side) {
        stats.breakPointsFaced += 1;
        if (pointWinner === side) stats.breakPointsSaved += 1;
      } else {
        stats.breakPointChances += 1;
        if (pointWinner === side) stats.breakPointsConverted += 1;
      }
    }

    // A service game just finished (tiebreaks don't count as anyone's service game)
    if (gameEnded(before, score) && !tiebreak && server === side) {
      stats.serviceGamesPlayed += 1;
      if (pointWinner === side) stats.serviceGamesHeld += 1;
    }
  }

  // Sets and games come straight from the final score
  for (const set of score.sets) {
    const mine = set[side - 1];
    const theirs = set[2 - side];
    stats.gamesWon += mine;
    stats.gamesLost += theirs;
    if (setWinner(set) === side) stats.setsWon += 1;
    else if (setWinner(set)) stats.setsLost += 1;
  }

  if (score.winner) {
    stats.matchesPlayed += 1;
    if (score.winner === side) stats.matchesWon += 1;
    else stats.matchesLost += 1;
  }
}

// Percentage rounded to a whole number, or null if there's nothing to divide by yet
function percent(part, whole) {
  return whole === 0 ? null : Math.round((part / whole) * 100);
}

// All stats for one player, from a list of their matches (each with pointLog, bestOf,
// firstServer, player1Id and player2Id)
function playerStats(playerId, matches) {
  const stats = emptyStats();
  for (const match of matches) {
    const side = match.player1Id === playerId ? 1 : 2;
    addMatch(stats, match, side);
  }

  return {
    ...stats,
    winPercent: percent(stats.matchesWon, stats.matchesPlayed),
    pointsWonPercent: percent(stats.pointsWon, stats.pointsPlayed),
    serviceGamesHeldPercent: percent(stats.serviceGamesHeld, stats.serviceGamesPlayed),
  };
}

module.exports = { playerStats, isBreakPoint };
