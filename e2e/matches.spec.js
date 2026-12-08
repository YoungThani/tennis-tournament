// Matches page and schedule page: creating matches and seeing them listed.
const { test, expect } = require('@playwright/test');
const { TestData } = require('./helpers');

let data;
test.beforeEach(({ request }) => { data = new TestData(request); });
test.afterEach(() => data.cleanUp());

test('create a match with the form', async ({ page, request }) => {
  const p1 = await data.player('Home');
  const p2 = await data.player('Away');
  await page.goto('/matches.html');

  await page.getByLabel('Player 1 *').selectOption(String(p1.id));
  await page.getByLabel('Player 2 *').selectOption(String(p2.id));
  await page.getByLabel('Round *').fill('Semifinal');
  await page.getByLabel('Court *').fill('Court 7');
  await page.getByLabel('Date & time *').fill('2030-06-01T14:00');
  await page.getByLabel('Format').selectOption('5');
  await page.getByRole('button', { name: 'Create match' }).click();

  const row = page.locator('#matches-body tr', { hasText: p1.name }).filter({ hasText: p2.name });
  await expect(row).toBeVisible();
  await expect(row).toContainText('Semifinal');
  await expect(row).toContainText('Court 7');
  await expect(row).toContainText('Upcoming');

  // Remember the new match so it gets deleted after the test
  const matches = await (await request.get('/api/matches')).json();
  data.matchIds.push(...matches.filter((m) => m.player1Id === p1.id).map((m) => m.id));
  expect(matches.find((m) => m.player1Id === p1.id).bestOf).toBe(5);
});

test('a player cannot play against themselves', async ({ page }) => {
  const p1 = await data.player('Solo');
  await page.goto('/matches.html');

  await page.getByLabel('Player 1 *').selectOption(String(p1.id));
  await page.getByLabel('Player 2 *').selectOption(String(p1.id));
  await page.getByLabel('Round *').fill('Final');
  await page.getByLabel('Court *').fill('Centre Court');
  await page.getByLabel('Date & time *').fill('2030-06-01T14:00');
  await page.getByRole('button', { name: 'Create match' }).click();

  await expect(page.locator('#form-error')).toHaveText('A player cannot play against themselves');
});

test('edit a match', async ({ page }) => {
  const p1 = await data.player('EditA');
  const p2 = await data.player('EditB');
  await data.match(p1, p2, { court: 'Court 1' });
  await page.goto('/matches.html');

  const row = page.locator('#matches-body tr', { hasText: p1.name });
  await row.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Court *').fill('Court 12');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(row).toContainText('Court 12');
});

test('delete a match after confirming', async ({ page }) => {
  const p1 = await data.player('DelA');
  const p2 = await data.player('DelB');
  await data.match(p1, p2);
  await page.goto('/matches.html');

  const row = page.locator('#matches-body tr', { hasText: p1.name });
  page.once('dialog', (dialog) => {
    expect(dialog.message()).toBe(`Delete ${p1.name} vs ${p2.name}?`);
    dialog.accept();
  });
  await row.getByRole('button', { name: 'Delete' }).click();

  await expect(row).toHaveCount(0);
});

test('the schedule shows upcoming and live matches', async ({ page }) => {
  const a = await data.player('UpA');
  const b = await data.player('UpB');
  const c = await data.player('LiveA');
  const d = await data.player('LiveB');
  await data.match(a, b);
  await data.match(c, d, { status: 'in_progress', scheduledAt: new Date().toISOString() });
  await page.goto('/');

  await expect(page.locator('#upcoming .match-card', { hasText: a.name })).toContainText(b.name);
  await expect(page.locator('#live-section')).toBeVisible();
  await expect(page.locator('#live .match-card', { hasText: c.name })).toContainText('Live');
});

test('clicking a match on the schedule opens its live score', async ({ page }) => {
  const a = await data.player('LinkA');
  const b = await data.player('LinkB');
  const match = await data.match(a, b);
  await page.goto('/');

  await page.locator('.match-card', { hasText: a.name }).click();
  await expect(page).toHaveURL(new RegExp(`/score\\.html\\?id=${match.id}$`));
  await expect(page.locator('.broadcast')).toContainText(a.name);
});
