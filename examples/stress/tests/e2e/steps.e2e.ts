import { expect, test } from 'playwright/test';
import { open, setup } from './app';
import { application, knownPostcode, withSecondApplicant } from './fixtures';
import { rule } from './progress';

rule('S1', 'Next validates the current step only', () => {
  const invalidLoan = () =>
    application(values => {
      values.loan.amount = 0;
      values.applicants[0]!.dateOfBirth = '2015-01-01';
    });

  test('an error on the loan step stops Next and focuses the field', async ({ page }) => {
    await using app = await open(page, invalidLoan());
    await app.button('Next').click();

    await expect
      .poll(async () => ({ step: await app.step(), focused: await app.focused(app.field('Loan amount')) }))
      .toEqual({ step: 'loan', focused: true });
  });

  test('the next step shows no message until its own Next', async ({ page }) => {
    await using app = await open(page, invalidLoan());
    await app.button('Next').click();
    const amount = app.field('Loan amount');
    await expect(amount).toBeFocused();
    await app.enter(amount, '240000');
    await app.next();

    await expect
      .poll(async () => ({ step: await app.step(), messages: await app.shownMessages() }))
      .toEqual({ step: 'applicants', messages: [] });
  });

  test('a warning does not stop Next', async ({ page }) => {
    await using app = await open(
      page,
      application(values => (values.loan.amount = 273000)),
    );
    await app.enter(app.field('Loan amount'), '273000');
    await expect
      .poll(async () => (await app.messages(app.field('Loan amount'))).warning)
      .toEqual(['High loan to value (91%)']);
    await app.button('Next').click();

    await expect.poll(() => app.step()).toBe('applicants');
  });

  test('Next waits for a pending lookup', async ({ page }) => {
    await using app = await open(page, application(), 'loan', { postcodes: { 'ZZ9 9ZZ': { delay: 300 } } });
    await app.field('Postcode').fill('ZZ9 9ZZ');
    await app.button('Next').click();
    await page.waitForTimeout(500);

    await expect
      .poll(async () => ({ step: await app.step(), error: (await app.messages(app.field('Postcode'))).error }))
      .toEqual({ step: 'loan', error: ['We cannot find this postcode'] });
  });
});

rule('S2', 'Back never validates', () => {
  const tooYoung = () => application(values => (values.applicants[0]!.dateOfBirth = '2015-01-01'));

  test('Back from a step with an invalid field opens the loan step with no message', async ({ page }) => {
    await using app = await open(page, tooYoung(), 'applicants');
    await app.button('Back').click();

    await expect
      .poll(async () => ({ step: await app.step(), messages: await app.shownMessages() }))
      .toEqual({ step: 'loan', messages: [] });
  });

  test('Back and Next keep the invalid field and show no message on it', async ({ page }) => {
    await using app = await open(page, tooYoung(), 'applicants');
    await app.button('Back').click();
    await app.next();

    await expect
      .poll(async () => ({
        dateOfBirth: await app.field('Date of birth', 'Applicant 1').inputValue(),
        messages: await app.messages(app.field('Date of birth', 'Applicant 1')),
      }))
      .toEqual({ dateOfBirth: '2015-01-01', messages: { error: [], warning: [] } });
  });
});

rule('S3', 'Submit validates every path', () => {
  test('an invalid submit opens the first step with an error on its first field', async ({ page }) => {
    const values = application(values => {
      values.applicants[0]!.dateOfBirth = '2015-01-01';
      values.deposit.sources = [{ type: 'savings', amount: 1 }];
    });
    await using app = await open(page, values, 'review');
    await app.button('Submit').click();

    await expect
      .poll(async () => ({
        sent: app.submits.length,
        step: await app.step(),
        focused: await app.focused(app.field('Date of birth', 'Applicant 1')),
      }))
      .toEqual({ sent: 0, step: 'applicants', focused: true });
  });

  test('a valid application is sent once with its values and confirmed', async ({ page }) => {
    const values = application();
    await using app = await open(page, values, 'review');
    await app.button('Submit').click();

    await expect
      .poll(async () => ({ submits: app.submits, confirmed: await page.getByText('Application sent').isVisible() }))
      .toEqual({ submits: [values], confirmed: true });
  });
});

rule('S4', 'Every applicant accepts the declaration', () => {
  test('a declaration that is not accepted is an error and blocks the submit', async ({ page }) => {
    const values = application(values => {
      withSecondApplicant(values);
      values.declarations[1]!.accepted = false;
    });
    await using app = await open(page, values, 'review');
    await app.button('Submit').click();

    await expect
      .poll(async () => ({
        sent: app.submits.length,
        error: (await app.messages(app.field('I accept the declaration', 'Declaration of applicant 2'))).error,
      }))
      .toEqual({ sent: 0, error: ['Required'] });
  });
});

rule('S5', 'A second submit starts nothing new', () => {
  test('a double click sends once', async ({ page }) => {
    await using app = await open(page, application(), 'review', { submit: { delay: 1000 } });
    await app.button('Submit').dblclick();
    await expect(page.getByText('Application sent')).toBeVisible();

    expect(app.submits.length).toBe(1);
  });

  test('"Submit" is disabled until the server answers', async ({ page }) => {
    await using app = await open(page, application(), 'review', { submit: { delay: 1000 } });
    await app.button('Submit').click();

    await expect(app.button('Submit')).toBeDisabled();
  });
});

rule('S6', 'A change during the submit aborts it', () => {
  test('a change during the submit validation sends nothing, and the next Submit sends once', async ({ page }) => {
    await using app = await open(page, application(), 'review', {
      postcodes: { [knownPostcode.postcode]: { address: knownPostcode.address, delay: 2000 } },
    });
    const lookup = page.waitForResponse('**/api/postcodes/**');
    await app.button('Submit').click();
    const declaration = app.field('I accept the declaration', 'Declaration of applicant 1');
    await declaration.uncheck();
    await declaration.check();
    await lookup;
    await app.button('Submit').click();
    await expect(page.getByText('Application sent')).toBeVisible();

    expect(app.submits.length).toBe(1);
  });
});

rule('S7', 'Server issues show on their fields', () => {
  const issues = [{ path: 'applicants.1.employment.0.employer', message: 'Employer not verified' }];
  const employer = (app: Awaited<ReturnType<typeof open>>) => app.field('Employer', 'Applicant 2', 'Employment 1');

  test('a refused application opens the step of the issue and focuses its field', async ({ page }) => {
    await using app = await open(page, application(withSecondApplicant), 'review', { submit: { issues } });
    await app.button('Submit').click();

    await expect
      .poll(async () => ({
        step: await app.step(),
        error: (await app.messages(employer(app))).error,
        focused: await app.focused(employer(app)),
      }))
      .toEqual({ step: 'employment', error: ['Employer not verified'], focused: true });
  });

  test('a server issue clears when its field changes', async ({ page }) => {
    await using app = await open(page, application(withSecondApplicant), 'review', { submit: { issues } });
    await app.button('Submit').click();
    await expect.poll(() => app.step()).toBe('employment');
    await app.enter(employer(app), 'Navy Ltd');

    await expect.poll(async () => (await app.messages(employer(app))).error).toEqual([]);
  });

  test('a server failure shows a message, and the next Submit sends', async ({ page }) => {
    const submit = { fail: true };
    await using app = await open(page, application(), 'review', { submit });
    await app.button('Submit').click();
    await expect(page.getByRole('alert')).toHaveText('The application was not sent. Try again.');
    submit.fail = false;
    await app.button('Submit').click();

    await expect
      .poll(async () => ({
        confirmed: await page.getByText('Application sent').isVisible(),
        messages: await app.shownMessages(),
      }))
      .toEqual({ confirmed: true, messages: ['Application sent'] });
  });
});

rule('S8', 'No message before the user is done with a field', () => {
  test('typing shows no error before the field is left', async ({ page }) => {
    await using app = await open(page);
    await app.field('Loan amount').fill('1');

    await expect.poll(async () => (await app.messages(app.field('Loan amount'))).error).toEqual([]);
  });

  test('a new application shows no message', async ({ page }) => {
    await using app = await setup(page);

    await expect
      .poll(async () => ({ step: await app.step(), messages: await app.shownMessages() }))
      .toEqual({ step: 'loan', messages: [] });
  });
});
