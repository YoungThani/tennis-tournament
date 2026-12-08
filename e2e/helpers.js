// Shared helpers for the end-to-end tests.
// Tests set up their data through the API (fast), then check the pages like a real user would.

// A name nobody else will have, so tests running at the same time never clash
// and it's obvious in the database which rows came from a test.
function uniqueName(label) {
  return `PW ${label} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// Keeps track of everything a test creates, and deletes it all afterwards.
class TestData {
  constructor(request) {
    this.request = request;
    this.playerIds = [];
    this.coachIds = [];
    this.matchIds = [];
  }

  async post(url, data) {
    const res = await this.request.post(url, { data });
    if (!res.ok()) throw new Error(`POST ${url} failed: ${res.status()} ${await res.text()}`);
    return res.json();
  }

  async player(label = 'Player', extra = {}) {
    const player = await this.post('/api/players', { name: uniqueName(label), country: 'PL', ...extra });
    this.playerIds.push(player.id);
    return player;
  }

  async coach(label = 'Coach') {
    const coach = await this.post('/api/coaches', { name: uniqueName(label), country: 'ES' });
    this.coachIds.push(coach.id);
    return coach;
  }

  async match(player1, player2, extra = {}) {
    const match = await this.post('/api/matches', {
      player1Id: player1.id,
      player2Id: player2.id,
      round: 'Quarterfinal',
      court: 'Centre Court',
      scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // tomorrow
      bestOf: 3,
      status: 'scheduled',
      ...extra,
    });
    this.matchIds.push(match.id);
    return match;
  }

  // Remember things the test created through the page, so they get cleaned up too
  async trackByName(kind, name) {
    const list = await (await this.request.get(`/api/${kind}`)).json();
    for (const item of list.filter((x) => x.name === name)) {
      (kind === 'players' ? this.playerIds : this.coachIds).push(item.id);
    }
  }

  // Delete matches first: a player who still has matches can't be deleted
  async cleanUp() {
    for (const id of this.matchIds) await this.request.delete(`/api/matches/${id}`);
    for (const id of this.coachIds) await this.request.delete(`/api/coaches/${id}`);
    for (const id of this.playerIds) await this.request.delete(`/api/players/${id}`);
  }
}

module.exports = { uniqueName, TestData };
