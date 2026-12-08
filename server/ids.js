// Database ids are whole numbers from 1 up to the largest number a Postgres
// "Int" column can hold. Anything else in an address (like /api/matches/abc)
// can't belong to a real row, so it gets a "not found" answer instead of
// crashing the database query.
const MAX_ID = 2147483647;

function isValidId(value) {
  return /^[1-9]\d{0,9}$/.test(value) && Number(value) <= MAX_ID;
}

// Check a router's :id (and any other named params) before its routes run.
// e.g. rejectBadIds(router, { id: 'Match not found' })
function rejectBadIds(router, messages) {
  for (const [param, message] of Object.entries(messages)) {
    router.param(param, (req, res, next, value) => {
      if (isValidId(value)) return next();
      res.status(404).json({ error: message });
    });
  }
}

module.exports = { isValidId, rejectBadIds };
