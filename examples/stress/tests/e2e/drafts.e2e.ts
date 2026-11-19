import { expect, test } from 'playwright/test';
import { open, setup, today } from './app';
import { application, type Application } from './fixtures';
import { rule } from './progress';

/** Opens a draft on the applicants step and stops the clock, so each case moves time with `runFor`. */
const paused = async (page: Parameters<typeof open>[0], save: { fail?: boolean; delay?: number } = {}) => {
  const app = await open(page, application(), 'applicants', { save });
  await page.clock.pauseAt(new Date(today.getTime() + 60_000));
  return app;
};

const name = 'Name';

rule('R1', 'The draft saves 2 seconds after the last change', () => {
  test('no save starts while the changes are less than 2 seconds apart', async ({ page }) => {
    await using app = await paused(page);
    await app.field(name, 'Applicant 1').fill('Ada');
    await page.clock.runFor(1000);
    await app.field(name, 'Applicant 1').fill('Ada L');
    await page.clock.runFor(1500);

    await expect.poll(() => app.saves.length).toBe(0);
  });

  test('one save of the last values starts 2 seconds after the last change', async ({ page }) => {
    await using app = await paused(page);
    await app.field(name, 'Applicant 1').fill('Ada');
    await page.clock.runFor(1000);
    await app.field(name, 'Applicant 1').fill('Ada L');
    await page.clock.runFor(2000);

    await expect.poll(() => app.saves.map(values => (values as Application).applicants[0]!.name)).toEqual(['Ada L']);
  });

  test('the status reads "Saving" while the save runs', async ({ page }) => {
    await using app = await paused(page, { delay: 2000 });
    await app.field(name, 'Applicant 1').fill('Ada');
    await page.clock.runFor(2000);

    await expect(app.draftStatus()).toHaveText('Saving');
  });

  test('the status reads "Saved" after the save', async ({ page }) => {
    await using app = await paused(page);
    await app.field(name, 'Applicant 1').fill('Ada');
    await page.clock.runFor(2000);

    await expect(app.draftStatus()).toHaveText('Saved');
  });
});

rule('R2', 'A failed save tries again on the next change', () => {
  test('a failed save reads "Not saved"', async ({ page }) => {
    await using app = await paused(page, { fail: true });
    await app.field(name, 'Applicant 1').fill('Ada');
    await page.clock.runFor(2000);

    await expect(app.draftStatus()).toHaveText('Not saved');
  });

  test('the next change saves again', async ({ page }) => {
    const save = { fail: true };
    await using app = await paused(page, save);
    await app.field(name, 'Applicant 1').fill('Ada');
    await page.clock.runFor(2000);
    await expect(app.draftStatus()).toHaveText('Not saved');
    save.fail = false;
    await app.field(name, 'Applicant 1').fill('Ada L');
    await page.clock.runFor(2000);

    await expect(app.draftStatus()).toHaveText('Saved');
  });
});

rule('R3', 'Unsaved changes follow the last saved draft', () => {
  test('a change shows "Unsaved changes"', async ({ page }) => {
    await using app = await paused(page);
    await app.field(name, 'Applicant 1').fill('Adam');

    await expect(page.getByText('Unsaved changes')).toBeVisible();
  });

  test('returning to the saved value hides "Unsaved changes"', async ({ page }) => {
    await using app = await paused(page);
    await app.field(name, 'Applicant 1').fill('Adam');
    await app.field(name, 'Applicant 1').fill(application().applicants[0]!.name);

    await expect(page.getByText('Unsaved changes')).toBeHidden();
  });

  test('after a save, the opening value shows "Unsaved changes"', async ({ page }) => {
    await using app = await paused(page);
    await app.field(name, 'Applicant 1').fill('Ada');
    await page.clock.runFor(2000);
    await expect(app.draftStatus()).toHaveText('Saved');
    await app.field(name, 'Applicant 1').fill(application().applicants[0]!.name);

    await expect(page.getByText('Unsaved changes')).toBeVisible();
  });
});

rule('R4', 'Discard restores the last saved draft', () => {
  test('discard after a save restores the saved values and clears every message', async ({ page }) => {
    await using app = await paused(page);
    await app.field(name, 'Applicant 1').fill('Ada');
    await page.clock.runFor(2000);
    await expect.poll(() => app.saves.length).toBe(1);
    await app.enter(app.field(name, 'Applicant 1'), 'Adam');
    await app.enter(app.field('Date of birth', 'Applicant 1'), '2015-01-01');
    await expect.poll(() => app.shownMessages()).not.toEqual([]);
    await app.button('Discard changes').click();

    await expect
      .poll(async () => ({
        name: await app.field(name, 'Applicant 1').inputValue(),
        messages: await app.shownMessages(),
        unsaved: await page.getByText('Unsaved changes').isVisible(),
      }))
      .toEqual({ name: 'Ada', messages: [], unsaved: false });
  });

  test('discard twice keeps the saved draft', async ({ page }) => {
    await using app = await paused(page);
    await app.field(name, 'Applicant 1').fill('Ada');
    await page.clock.runFor(2000);
    await expect(app.draftStatus()).toHaveText('Saved');
    await app.field(name, 'Applicant 1').fill('Adam');
    await app.button('Discard changes').click();
    await app.button('Discard changes').click();

    await expect(app.field(name, 'Applicant 1')).toHaveValue('Ada');
  });
});

rule('R5', 'A saved draft renders on the server and hydrates', () => {
  // The cases share the one draft of the dev server.
  test.describe.configure({ mode: 'serial' });
  const draft = {
    values: application(values => (values.applicants[0]!.name = 'Server Ada')),
    step: 'applicants' as const,
  };

  test('the server HTML shows the values of the draft', async ({ browser, request }) => {
    await request.put('/api/draft', { data: draft });
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/?ssr');

    await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Server Ada');
    await context.close();
  });

  test('hydration keeps the values and the step, and logs no error', async ({ page, request }) => {
    await request.put('/api/draft', { data: draft });
    await using app = await setup(page, { serverDraft: true });

    await expect
      .poll(async () => ({
        step: await app.step(),
        name: await app.field(name, 'Applicant 1').inputValue(),
        errors: app.errors,
      }))
      .toEqual({ step: 'applicants', name: 'Server Ada', errors: [] });
  });

  test('the hydrated page validates a field', async ({ page, request }) => {
    await request.put('/api/draft', { data: draft });
    await using app = await setup(page, { serverDraft: true });
    await app.enter(app.field('Date of birth', 'Applicant 1'), '2015-01-01');

    await expect
      .poll(async () => (await app.messages(app.field('Date of birth', 'Applicant 1'))).error)
      .toEqual(['Applicants must be 18 or older']);
  });
});
