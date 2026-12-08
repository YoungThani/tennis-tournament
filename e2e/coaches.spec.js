// Coaches page: add coaches and link players to them.
const { test, expect } = require('@playwright/test');
const { uniqueName, TestData } = require('./helpers');

let data;
test.beforeEach(({ request }) => { data = new TestData(request); });
test.afterEach(() => data.cleanUp());

const card = (page, name) => page.locator('#coaches-list .card', { hasText: name });

test('add a coach with the form', async ({ page }) => {
  const name = uniqueName('NewCoach');
  await page.goto('/coaches.html');

  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Country').selectOption('ES');
  await page.getByRole('button', { name: 'Add coach' }).click();

  await expect(card(page, name)).toContainText('Spain');
  await data.trackByName('coaches', name); // so it gets deleted after the test
  await expect(card(page, name)).toContainText('No players linked yet.');
});

test('link and unlink a player', async ({ page }) => {
  const coach = await data.coach();
  const player = await data.player('Pupil');
  await page.goto('/coaches.html');

  const coachCard = card(page, coach.name);
  await coachCard.locator('select').selectOption(String(player.id));
  await coachCard.getByRole('button', { name: 'Link player' }).click();
  await expect(coachCard.locator('.chip', { hasText: player.name })).toBeVisible();

  // The player's row on the players page now shows the coach
  await page.goto('/players.html');
  await expect(page.locator('#players-body tr', { hasText: player.name })).toContainText(coach.name);

  await page.goto('/coaches.html');
  await coachCard.locator('.chip', { hasText: player.name }).getByTitle('Unlink').click();
  await expect(coachCard.locator('.chip', { hasText: player.name })).toHaveCount(0);
});

test('delete a coach after confirming', async ({ page }) => {
  const coach = await data.coach('Leaving');
  await page.goto('/coaches.html');

  page.once('dialog', (dialog) => dialog.accept());
  await card(page, coach.name).getByRole('button', { name: 'Delete' }).click();

  await expect(card(page, coach.name)).toHaveCount(0);
});
