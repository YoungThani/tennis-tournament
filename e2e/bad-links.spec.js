// Bad or broken links (like /api/matches/abc or /score.html with no id)
// should answer "not found", never crash the server.
const { test, expect } = require('@playwright/test');

const badApiLinks = [
  ['/api/matches/abc', 'Match not found'],
  ['/api/matches/null', 'Match not found'],
  ['/api/matches/0', 'Match not found'],
  ['/api/matches/99999999999', 'Match not found'],
  ['/api/players/abc', 'Player not found'],
  ['/api/players/abc/profile', 'Player not found'],
  ['/api/coaches/abc', 'Coach not found'],
];

for (const [url, message] of badApiLinks) {
  test(`GET ${url} answers 404 "${message}"`, async ({ request }) => {
    const res = await request.get(url);
    expect(res.status()).toBe(404);
    expect((await res.json()).error).toBe(message);
  });
}

test('changes sent to a bad link are refused with 404, not a crash', async ({ request }) => {
  const calls = [
    request.post('/api/matches/abc/point', { data: { player: 1 } }),
    request.post('/api/matches/abc/undo'),
    request.put('/api/players/abc', { data: { name: 'x' } }),
    request.delete('/api/coaches/abc'),
    request.post('/api/coaches/abc/players/1'),
  ];
  for (const res of await Promise.all(calls)) expect(res.status()).toBe(404);
});

test('the score page with no match id says so and stops asking the server', async ({ page }) => {
  const matchRequests = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/matches/')) matchRequests.push(req.url());
  });

  await page.goto('/score.html');
  await expect(page.getByText('No match chosen')).toBeVisible();

  await page.waitForTimeout(4000); // longer than one 3-second refresh
  expect(matchRequests).toEqual([]);
});

test('the score page for a bad match id shows "not found" and stops refreshing', async ({ page }) => {
  let calls = 0;
  page.on('request', (req) => {
    if (req.url().endsWith('/api/matches/abc')) calls += 1;
  });

  await page.goto('/score.html?id=abc');
  await expect(page.getByText('Match not found')).toBeVisible();

  await page.waitForTimeout(4000);
  expect(calls).toBe(1);
});
