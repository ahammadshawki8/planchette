import { test, expect } from '@playwright/test';
import { dismissTour, skipSetup, expectNoSeriousA11yViolations } from './helpers.js';

test('first run shows the setup panel; Skip setup hides it and the board shows letters A to Z as buttons', async ({
  page,
}) => {
  await page.goto('/');
  await dismissTour(page);
  await expect(page.getByRole('heading', { name: 'Set up Planchette', exact: true })).toBeVisible();
  await skipSetup(page);
  await expect(
    page.getByRole('heading', { name: 'Set up Planchette', exact: true }),
  ).not.toBeVisible();

  // All letters A-Z should be buttons on the board
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    await expect(page.getByRole('button', { name: letter, exact: true })).toBeVisible();
  }

  await expectNoSeriousA11yViolations(page);
});

test('clicking H then I then GOODBYE twice shows the spoken banner containing Hi', async ({
  page,
}) => {
  await page.goto('/');
  await skipSetup(page);

  await page.getByRole('button', { name: 'H', exact: true }).click();
  await page.getByRole('button', { name: 'I', exact: true }).click();
  await page.getByRole('button', { name: 'GOODBYE', exact: true }).click();
  await page.getByRole('button', { name: 'GOODBYE', exact: true }).click();

  // The spoken banner should appear with "Hi" or a capitalized variant
  // The banner shows the spoken line (history lists it too).
  await expect(page.getByText('Hi', { exact: true }).first()).toBeVisible();

  await expectNoSeriousA11yViolations(page);
});

test('the Space key held for 450 ms after skipping setup changes the highlighted group or the composition', async ({
  page,
}) => {
  await page.goto('/');
  await skipSetup(page);

  // The highlighted group is marked data-focus="in"; a held switch selects it and the board moves on.
  const highlighted = (): Promise<string[]> => page.locator('[data-focus="in"]').allTextContents();
  const before = await highlighted();

  await page.keyboard.down(' ');
  await page.waitForTimeout(450);
  await page.keyboard.up(' ');

  await expect.poll(highlighted, { timeout: 3000 }).not.toEqual(before);

  await expectNoSeriousA11yViolations(page);
});

test('Settings opens the drawer and Escape closes it', async ({ page }) => {
  await page.goto('/');
  await skipSetup(page);

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Settings' })).not.toBeVisible();

  await expectNoSeriousA11yViolations(page);
});

test('/?tour=1 shows the tour overlay and the End tour button ends it', async ({ page }) => {
  await page.goto('/?tour=1');

  // The tour overlay should be visible
  await expect(page.getByRole('button', { name: 'End tour' })).toBeVisible();

  await page.getByRole('button', { name: 'End tour' }).click();
  await expect(page.getByRole('button', { name: 'End tour' })).not.toBeVisible();

  await expectNoSeriousA11yViolations(page);
});

test('/?board=voodoo: clicking CHEST, 7, Sharp, then SPEAK twice shows "My chest hurts, 7 out of 10, sharp."', async ({
  page,
}) => {
  await page.goto('/?board=voodoo');
  await skipSetup(page);

  await page.getByRole('button', { name: 'CHEST' }).click();
  await page.getByRole('button', { name: '7' }).click();
  await page.getByRole('button', { name: 'Sharp' }).click();
  await page.getByRole('button', { name: 'SPEAK' }).click();
  await page.getByRole('button', { name: 'SPEAK' }).click();

  // The spoken banner should appear with the composed message
  await expect(page.locator('text=/My chest hurts.*7 out of 10.*sharp/i')).toBeVisible();

  await expectNoSeriousA11yViolations(page);
});

test('in Settings, Export my data triggers a download named planchette-data.json', async ({
  page,
}) => {
  await page.goto('/');
  await skipSetup(page);

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my data' }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('planchette-data.json');

  await expectNoSeriousA11yViolations(page);
});
