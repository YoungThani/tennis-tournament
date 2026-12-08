// Players page: add, edit and delete players.
const { test, expect } = require('@playwright/test');
const { uniqueName, TestData } = require('./helpers');

let data;
test.beforeEach(({ request }) => { data = new TestData(request); });
test.afterEach(() => data.cleanUp());

test('add a player with the form', async ({ page }) => {
  const name = uniqueName('Added');
  await page.goto('/players.html');

  await page.getByLabel('Name *').fill(name);
  await page.getByLabel('Country *').selectOption('PL');
  await page.getByLabel('Ranking', { exact: true }).fill('7');
  await page.getByLabel('Age', { exact: true }).fill('24');
  await page.getByLabel('Plays').selectOption('right');
  await page.getByRole('button', { name: 'Add player' }).click();

  const row = page.locator('#players-body tr', { hasText: name });
  await expect(row).toBeVisible();
  await data.trackByName('players', name); // so it gets deleted after the test
  await expect(row).toContainText('Poland');
  await expect(row).toContainText('24');
  await expect(row).toContainText('Right-handed');
  // The form is cleared and ready for the next player
  await expect(page.getByLabel('Name *')).toHaveValue('');
});

test('edit a player', async ({ page }) => {
  const player = await data.player('ToEdit', { age: 20 });
  await page.goto('/players.html');

  const row = page.locator('#players-body tr', { hasText: player.name });
  await row.getByRole('button', { name: 'Edit' }).click();
  await expect(page.locator('#form-title')).toHaveText(`Edit ${player.name}`);
  await expect(page.getByLabel('Age', { exact: true })).toHaveValue('20');

  await page.getByLabel('Age', { exact: true }).fill('21');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(row).toContainText('21');
  await expect(page.locator('#form-title')).toHaveText('Add a player');
});

test('cancel editing leaves the player unchanged', async ({ page }) => {
  const player = await data.player('Cancel', { age: 30 });
  await page.goto('/players.html');

  const row = page.locator('#players-body tr', { hasText: player.name });
  await row.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Age', { exact: true }).fill('99');
  await page.getByRole('button', { name: 'Cancel' }).click();

  await expect(page.locator('#form-title')).toHaveText('Add a player');
  await expect(row).toContainText('30');
  await expect(row).not.toContainText('99');
});

test('delete a player after confirming', async ({ page }) => {
  const player = await data.player('ToDelete');
  await page.goto('/players.html');

  const row = page.locator('#players-body tr', { hasText: player.name });
  page.once('dialog', (dialog) => {
    expect(dialog.message()).toBe(`Delete ${player.name}?`);
    dialog.accept();
  });
  await row.getByRole('button', { name: 'Delete' }).click();

  await expect(row).toHaveCount(0);
});

test('dismissing the delete popup keeps the player', async ({ page }) => {
  const player = await data.player('Keep');
  await page.goto('/players.html');

  const row = page.locator('#players-body tr', { hasText: player.name });
  page.once('dialog', (dialog) => dialog.dismiss());
  await row.getByRole('button', { name: 'Delete' }).click();

  await page.reload();
  await expect(row).toBeVisible();
});

test('a player with matches cannot be deleted', async ({ page }) => {
  const p1 = await data.player('HasMatch');
  const p2 = await data.player('Opponent');
  await data.match(p1, p2);
  await page.goto('/players.html');

  const messages = [];
  page.on('dialog', (dialog) => { messages.push(dialog.message()); dialog.accept(); });
  await page.locator('#players-body tr', { hasText: p1.name }).getByRole('button', { name: 'Delete' }).click();

  await expect.poll(() => messages).toContain('Player has matches and cannot be deleted');
  await expect(page.locator('#players-body tr', { hasText: p1.name })).toBeVisible();
});

test('clicking a player opens their profile page', async ({ page }) => {
  const player = await data.player('Profile');
  await page.goto('/players.html');

  await page.locator('#players-body').getByRole('link', { name: player.name }).click();
  await expect(page).toHaveURL(new RegExp(`/player\\.html\\?id=${player.id}$`));
  await expect(page.getByText(player.name).first()).toBeVisible();
});
