// Player profile page: details, stats worked out from every match, and match history.
// The player id comes from the URL, e.g. /player.html?id=3

const playerId = Number(new URLSearchParams(window.location.search).get('id'));

const PLAYS_LABELS = { right: 'Right-handed', left: 'Left-handed' };

// ---------- Header ----------
function profileHeader(player) {
  const facts = [
    player.ranking ? `Rank #${player.ranking}` : 'Unranked',
    player.age ? `Age ${player.age}` : null,
    PLAYS_LABELS[player.plays] || player.plays,
  ].filter(Boolean);

  const coaches = player.coaches.length
    ? player.coaches.map((c) => escapeHtml(c.name)).join(', ')
    : 'No coach yet';

  return `
    <div class="card profile-header">
      <div class="profile-avatar">${avatar(player.name)}</div>
      <div>
        <h1 class="profile-name">${escapeHtml(player.name)}</h1>
        <p class="profile-country">${flag(player.country)} ${escapeHtml(countryName(player.country))}</p>
        <div class="chips">
          ${facts.map((f) => `<span class="chip">${escapeHtml(f)}</span>`).join('')}
        </div>
        <p class="muted profile-coaches">Coach: ${coaches}</p>
      </div>
    </div>
  `;
}

// ---------- Stats ----------
// A stat card with a big number, a label, and optionally a bar (for percentages)
function statCard(label, value, detail, barPercent) {
  const bar = barPercent === undefined || barPercent === null
    ? ''
    : `<div class="stat-bar"><span style="width: ${barPercent}%"></span></div>`;
  return `
    <div class="card stat-card">
      <div class="stat-label">${label}</div>
      <div class="stat-value">${value}</div>
      ${detail ? `<div class="stat-detail muted">${detail}</div>` : ''}
      ${bar}
    </div>
  `;
}

// "75%" or "–" when there's no data yet
function pct(value) {
  return value === null ? '–' : `${value}%`;
}

// Like pct, but from two numbers: 3 of 4 → 75
function ratio(part, whole) {
  return whole === 0 ? null : Math.round((part / whole) * 100);
}

function statsSection(s) {
  return `
    <h2>Stats</h2>
    <div class="stats-grid">
      ${statCard('Matches', `${s.matchesWon}–${s.matchesLost}`, s.winPercent === null ? 'None finished yet' : `${s.winPercent}% won`, s.winPercent)}
      ${statCard('Sets', `${s.setsWon}–${s.setsLost}`)}
      ${statCard('Games', `${s.gamesWon}–${s.gamesLost}`)}
      ${statCard('Points won', pct(s.pointsWonPercent), `${s.pointsWon} of ${s.pointsPlayed}`, s.pointsWonPercent)}
      ${statCard('Service games held', pct(s.serviceGamesHeldPercent), `${s.serviceGamesHeld} of ${s.serviceGamesPlayed}`, s.serviceGamesHeldPercent)}
      ${statCard('Break points won', pct(ratio(s.breakPointsConverted, s.breakPointChances)), `${s.breakPointsConverted} of ${s.breakPointChances}`, ratio(s.breakPointsConverted, s.breakPointChances))}
      ${statCard('Break points saved', pct(ratio(s.breakPointsSaved, s.breakPointsFaced)), `${s.breakPointsSaved} of ${s.breakPointsFaced}`, ratio(s.breakPointsSaved, s.breakPointsFaced))}
    </div>
  `;
}

// ---------- Match history ----------
// One match, shown from this player's point of view
function historyRow(match) {
  const isPlayer1 = match.player1Id === playerId;
  const opponent = isPlayer1 ? match.player2 : match.player1;

  // Set scores with this player's games first, e.g. "6-4 3-6 7-5"
  const sets = match.sets
    .map((s) => (isPlayer1 ? `${s.player1Games}-${s.player2Games}` : `${s.player2Games}-${s.player1Games}`))
    .join('  ');

  let result;
  if (match.status === 'in_progress') result = '<span class="result live">Live</span>';
  else if (match.status === 'scheduled') result = '<span class="result">Next</span>';
  else if (match.winnerId === playerId) result = '<span class="result win">W</span>';
  else if (match.winnerId) result = '<span class="result loss">L</span>';
  else result = '<span class="result">–</span>';

  return `
    <a class="card history-row" href="/score.html?id=${match.id}">
      ${result}
      <div class="history-main">
        <div>vs ${flag(opponent.country)} <strong>${escapeHtml(opponent.name)}</strong></div>
        <div class="muted history-meta">${escapeHtml(match.round)} · ${escapeHtml(match.court)} · ${formatDate(match.scheduledAt)}</div>
      </div>
      <div class="history-score">${sets || ''}</div>
    </a>
  `;
}

function historySection(matches) {
  const rows = matches.length
    ? matches.map(historyRow).join('')
    : '<p class="empty">No matches yet.</p>';
  return `<h2>Matches</h2>${rows}`;
}

// ---------- Load everything ----------
async function loadProfile() {
  try {
    const { player, stats, matches } = await api('GET', `/api/players/${playerId}/profile`);
    document.title = `${player.name} · Tennis Tournament`;
    document.getElementById('profile').innerHTML =
      profileHeader(player) + statsSection(stats) + historySection(matches);
    revealOnScroll(document.querySelector('main'));
  } catch (err) {
    document.getElementById('profile').innerHTML = `<p class="error">${escapeHtml(err.message)}</p>`;
  }
}

loadProfile();
