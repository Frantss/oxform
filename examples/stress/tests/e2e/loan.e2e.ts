import { expect, test } from 'playwright/test';
import { open, setup } from './app';
import { application, withSecondApplicant } from './fixtures';
import { rule } from './progress';

rule('H1', 'A new application opens the loan step', () => {
  test('shows the loan step with no draft', async ({ page }) => {
    await using app = await setup(page);

    await expect.poll(() => app.step()).toBe('loan');
  });
});

rule('H2', 'A saved draft opens at its step with its values', () => {
  test('opens the employment step of a draft', async ({ page }) => {
    await using app = await open(page, application(), 'employment');

    await expect
      .poll(async () => ({
        step: await app.step(),
        employer: await app.field('Employer', 'Applicant 1', 'Employment 1').inputValue(),
      }))
      .toEqual({ step: 'employment', employer: 'Acme' });
  });
});

const amountRange = 'Enter an amount from £25,000 to £2,000,000';

rule('L1', 'The amount is from 25,000 to 2,000,000', () => {
  for (const [amount, shown] of [
    ['24999', true],
    ['25000', false],
    ['2000000', false],
    ['2000001', true],
  ] as const) {
    test(`${amount} ${shown ? 'shows' : 'does not show'} the range error`, async ({ page }) => {
      await using app = await open(page);
      await app.enter(app.field('Loan amount'), amount);

      await expect
        .poll(async () => (await app.messages(app.field('Loan amount'))).error.includes(amountRange))
        .toBe(shown);
    });
  }
});

const termRange = 'Enter a term from 5 to 40 years';

rule('L2', 'The term is a whole number of years from 5 to 40', () => {
  for (const [term, shown] of [
    ['4', true],
    ['5', false],
    ['40', false],
    ['41', true],
    ['12.5', true],
  ] as const) {
    test(`${term} ${shown ? 'shows' : 'does not show'} the range error`, async ({ page }) => {
      await using app = await open(page);
      await app.enter(app.field('Term (years)'), term);

      await expect
        .poll(async () => (await app.messages(app.field('Term (years)'))).error.includes(termRange))
        .toBe(shown);
    });
  }
});

const termEndsLate = 'The term ends after applicant 2 turns 75';
const olderSecondApplicant = application(values => {
  withSecondApplicant(values);
  values.applicants[1]!.dateOfBirth = '1960-01-01';
});

rule('L3', 'Each applicant is at most 75 at the end of the term', () => {
  for (const [term, shown] of [
    ['9', false],
    ['10', true],
  ] as const) {
    test(`a term of ${term} years ${shown ? 'shows' : 'does not show'} the age error`, async ({ page }) => {
      await using app = await open(page, olderSecondApplicant);
      await app.enter(app.field('Term (years)'), term);

      await expect
        .poll(async () => (await app.messages(app.field('Term (years)'))).error.includes(termEndsLate))
        .toBe(shown);
    });
  }

  test('removing the older applicant clears the age error of the term', async ({ page }) => {
    await using app = await open(
      page,
      application(values => {
        withSecondApplicant(values);
        values.applicants[1]!.dateOfBirth = '1960-01-01';
        values.loan.termYears = 10;
      }),
      'applicants',
    );
    await app.button('Remove applicant', 'Applicant 2').click();
    await app.back();
    await app.field('Term (years)').focus();
    await app.field('Term (years)').blur();

    await expect.poll(async () => (await app.messages(app.field('Term (years)'))).error).toEqual([]);
  });
});

rule('L4', 'Loan to value above 90% is a warning, above 95% is an error', () => {
  for (const [amount, expected] of [
    ['180000', { error: [], warning: [] }],
    ['182000', { error: [], warning: ['High loan to value (91%)'] }],
    ['190000', { error: [], warning: ['High loan to value (95%)'] }],
  ] as const) {
    test(`${amount} on a property of 200,000 shows ${JSON.stringify(expected)}`, async ({ page }) => {
      await using app = await open(
        page,
        application(values => (values.property.value = 200000)),
      );
      await app.enter(app.field('Loan amount'), amount);

      await expect.poll(() => app.messages(app.field('Loan amount'))).toEqual(expected);
    });
  }

  test('192000 on a property of 200,000 shows the loan-to-value error', async ({ page }) => {
    await using app = await open(
      page,
      application(values => (values.property.value = 200000)),
    );
    await app.enter(app.field('Loan amount'), '192000');

    await expect
      .poll(async () => (await app.messages(app.field('Loan amount'))).error)
      .toContain('Loan to value cannot exceed 95%');
  });

  test('a loan-to-value warning does not block the submit', async ({ page }) => {
    const values = application(values => {
      values.loan.amount = 273000;
      values.deposit.sources = [{ type: 'savings', amount: 27000 }];
    });
    await using app = await open(page, values);
    await app.enter(app.field('Loan amount'), '273000');
    await expect
      .poll(async () => (await app.messages(app.field('Loan amount'))).warning)
      .toEqual(['High loan to value (91%)']);
    await app.next(5);
    await app.button('Submit').click();

    await expect.poll(() => app.submits.length).toBe(1);
  });

  test('a change of the property value updates the warning on the amount', async ({ page }) => {
    await using app = await open(
      page,
      application(values => (values.property.value = 200000)),
    );
    await app.enter(app.field('Loan amount'), '182000');
    await expect
      .poll(async () => (await app.messages(app.field('Loan amount'))).warning)
      .toEqual(['High loan to value (91%)']);
    await app.enter(app.field('Property value'), '250000');

    await expect.poll(async () => (await app.messages(app.field('Loan amount'))).warning).toEqual([]);
  });
});

rule('L5', 'A remortgage needs the current lender', () => {
  test('Next with no current lender stays on the loan step with an error', async ({ page }) => {
    await using app = await open(
      page,
      application(values => (values.loan.purpose = 'remortgage')),
    );
    await app.button('Next').click();

    await expect
      .poll(async () => ({ step: await app.step(), messages: (await app.messages(app.field('Current lender'))).error }))
      .toEqual({ step: 'loan', messages: ['Enter the current lender'] });
  });

  test('a purchase does not ask for the current lender', async ({ page }) => {
    await using app = await open(page);

    await expect
      .poll(async () => ({ step: await app.step(), lender: await app.field('Current lender').count() }))
      .toEqual({ step: 'loan', lender: 0 });
  });
});

const equityRelease = 'Every applicant must be 55 or older for equity release';

rule('L6', 'Equity release needs every applicant to be 55 or older', () => {
  for (const [dateOfBirth, shown] of [
    ['1971-11-19', false],
    ['1971-11-20', true],
  ] as const) {
    test(`an applicant born on ${dateOfBirth} ${shown ? 'shows' : 'does not show'} the age error`, async ({ page }) => {
      const values = application(values => {
        values.loan.purpose = 'equity-release';
        values.applicants[0]!.dateOfBirth = dateOfBirth;
      });
      await using app = await open(page, values);
      await app.field('Purpose').focus();
      await app.field('Purpose').blur();

      await expect
        .poll(async () => (await app.messages(app.field('Purpose'))).error.includes(equityRelease))
        .toBe(shown);
    });
  }
});

const shortDeposit = application(values => (values.deposit.sources = [{ type: 'savings', amount: 50000 }]));

rule('L7', 'Only a purchase has a deposit step', () => {
  test('a remortgage has no deposit step', async ({ page }) => {
    await using app = await open(page, shortDeposit);
    await expect(app.steps()).toContainText('Deposit');
    await app.field('Purpose').selectOption('remortgage');

    await expect(app.steps()).not.toContainText('Deposit');
  });

  test('a remortgage sends with a deposit that does not add up', async ({ page }) => {
    const values = application(values => {
      values.loan.purpose = 'remortgage';
      values.loan.existingLender = 'Old Bank';
      values.deposit.sources = [{ type: 'savings', amount: 50000 }];
    });
    await using app = await open(page, values, 'review');
    await app.button('Submit').click();

    await expect.poll(() => app.submits.length).toBe(1);
  });

  test('going back to a purchase keeps the deposit', async ({ page }) => {
    await using app = await open(page, shortDeposit);
    await app.field('Purpose').selectOption('remortgage');
    await app.field('Purpose').selectOption('purchase');
    await app.next(4);

    await expect(app.field('Amount', 'Deposit sources', 'Source 1')).toHaveValue('50000');
  });
});
