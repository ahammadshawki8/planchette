import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * A first visit opens with Wisp's tour; close it so setup appears.
 */
export async function dismissTour(page: Page): Promise<void> {
  const notNow = page.getByRole('button', { name: 'Not now' });
  await notNow.waitFor({ state: 'visible', timeout: 10000 });
  await notNow.click();
  await notNow.waitFor({ state: 'detached' });
}

/**
 * Closes the first-visit tour, then skips setup.
 */
export async function skipSetup(page: Page): Promise<void> {
  // Whichever shows first: the first-visit tour, or setup (when the tour was already closed).
  const notNow = page.getByRole('button', { name: 'Not now' });
  await notNow
    .or(page.getByRole('button', { name: 'Skip setup' }))
    .first()
    .waitFor({
      state: 'visible',
      timeout: 10000,
    });
  if (await notNow.isVisible()) await dismissTour(page);
  // First run always shows setup; wait for it instead of checking before the page has rendered.
  const skipButton = page.getByRole('button', { name: 'Skip setup' });
  await skipButton.waitFor({ state: 'visible', timeout: 10000 });
  await skipButton.click();
  await skipButton.waitFor({ state: 'detached' });
}

/**
 * Checks for serious or critical accessibility violations.
 * Fails the test if any are found, listing their rule IDs.
 */
export async function expectNoSeriousA11yViolations(page: Page): Promise<void> {
  // Entrance animations fade content in; measure contrast once the finite ones have settled.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    serious,
    `Found ${serious.length} serious/critical a11y violations: ${serious.map((v) => v.id).join(', ')}`,
  ).toHaveLength(0);
}
