import { expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Skips setup if the setup panel is visible.
 */
export async function skipSetup(page: Page): Promise<void> {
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
