const express = require('express');
const prisma = require('../db');
const { rejectBadIds } = require('../ids');
// The same country list the browser uses (client/js/countries.js)
const COUNTRIES = require('../../client/js/countries');

// Is this a country code from our list, like "KZ"?
function isValidCountry(code) {
  return COUNTRIES.some((c) => c.code === code);
}

const { playerStats } = require('../stats');
const { withScoreboard } = require('../scoring');

const router = express.Router();
rejectBadIds(router, { id: 'Player not found' });

// Pick only the fields a player is allowed to have from the request body,
// so nobody can sneak in things like "id" or "createdAt".
function playerData(body) {
  return {
    name: body.name,
    country: body.country,
    ranking: body.ranking,
    age: body.age,
    plays: body.plays,
  };
}

// GET /api/players → list all players (best ranking first)
router.get('/', async (req, res) => {
  const players = await prisma.player.findMany({
    orderBy: { ranking: { sort: 'asc', nulls: 'last' } }, // unranked players go at the end
    include: { coaches: true },
  });
  res.json(players);
});

// GET /api/players/:id → one player
router.get('/:id', async (req, res) => {
  const player = await prisma.player.findUnique({
    where: { id: Number(req.params.id) },
    include: { coaches: true },
  });
  if (!player) {
    return res.status(404).json({ error: 'Player not found' });
  }
  res.json(player);
});

// GET /api/players/:id/profile → everything for the player's profile page:
// their details, their stats (worked out from every match), and their matches
router.get('/:id/profile', async (req, res) => {
  const id = Number(req.params.id);
  const player = await prisma.player.findUnique({ where: { id }, include: { coaches: true } });
  if (!player) {
    return res.status(404).json({ error: 'Player not found' });
  }

  // Every match this player is in, as player 1 or player 2. Newest first.
  const matches = await prisma.match.findMany({
    where: { OR: [{ player1Id: id }, { player2Id: id }] },
    orderBy: { scheduledAt: 'desc' },
    include: { player1: true, player2: true, winner: true, sets: { orderBy: { setNumber: 'asc' } } },
  });

  res.json({
    player,
    stats: playerStats(id, matches),
    matches: matches.map(withScoreboard),
  });
});

// POST /api/players → create a player
router.post('/', async (req, res) => {
  if (!req.body.name || !req.body.country) {
    return res.status(400).json({ error: 'Name and country are required' });
  }
  if (!isValidCountry(req.body.country)) {
    return res.status(400).json({ error: 'Choose a country from the list' });
  }
  const player = await prisma.player.create({ data: playerData(req.body) });
  res.status(201).json(player);
});

// PUT /api/players/:id → update a player (send only the fields you want to change)
router.put('/:id', async (req, res) => {
  if (req.body.country !== undefined && !isValidCountry(req.body.country)) {
    return res.status(400).json({ error: 'Choose a country from the list' });
  }
  try {
    const player = await prisma.player.update({
      where: { id: Number(req.params.id) },
      data: playerData(req.body),
    });
    res.json(player);
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Player not found' });
    }
    throw err;
  }
});

// DELETE /api/players/:id → delete a player
router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);

  // Check for matches first. (Postgres refuses the delete anyway, but its error doesn't
  // come with a Prisma code we can recognise, so we'd only be able to show a generic error.)
  const matchCount = await prisma.match.count({
    where: { OR: [{ player1Id: id }, { player2Id: id }] },
  });
  if (matchCount > 0) {
    return res.status(409).json({ error: 'Player has matches and cannot be deleted' });
  }

  try {
    await prisma.player.delete({ where: { id } });
    res.status(204).end();
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Player not found' });
    }
    throw err;
  }
});

module.exports = router;
