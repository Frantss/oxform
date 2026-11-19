// Commitments (C), affordability (F) and deposit (D).
import { expect, test } from 'playwright/test';
import { open } from './app';
import { application, liability, withSecondApplicant, type Application } from './fixtures';
import { rule } from './progress';

rule('C1', 'Balances and payments are 0 or more', () => {
  for (const [label, amount, error] of [
    ['Balance', '-1', ['Enter £0 or more']],
    ['Balance', '0', []],
    ['Monthly payment', '-1', ['Enter £0 or more']],
    ['Monthly payment', '0', []],
  ] as const) {
    test(`${label} of ${amount} shows ${JSON.stringify(error)}`, async ({ page }) => {
      await using app = await open(
        page,
        application(values => (values.liabilities = [liability()])),
        'commitments',
      );
      const field = app.field(label, 'Liabilities', 'Liability 1');
      await app.enter(field, amount);

      await expect.poll(async () => (await app.messages(field)).error).toEqual(error);
    });
  }
});

rule('C2', 'A liability of applicant 2 needs applicant 2', () => {
  test('removing applicant 2 makes their liability an error', async ({ page }) => {
    const values = application(values => {
      withSecondApplicant(values);
      values.liabilities = [liability(), liability(), liability({ owner: 'applicant-2' })];
    });
    await using app = await open(page, values, 'applicants');
    await app.button('Remove applicant', 'Applicant 2').click();
    await app.next(2);
    await app.button('Next').click();

    await expect
      .poll(async () => ({
        step: await app.step(),
        error: (await app.messages(app.field('Owner', 'Liabilities', 'Liability 3'))).error,
      }))
      .toEqual({ step: 'commitments', error: ['This applicant is not on the application'] });
  });

  test('the owner of a removed applicant still shows', async ({ page }) => {
    const values = application(values => (values.liabilities = [liability({ owner: 'applicant-2' })]));
    await using app = await open(page, values, 'commitments');

    await expect(app.field('Owner', 'Liabilities', 'Liability 1').locator('option:checked')).toHaveText(
      'Applicant 2 (removed)',
    );
  });

  test('with one applicant, the owner choices are applicant 1 and joint', async ({ page }) => {
    await using app = await open(
      page,
      application(values => (values.liabilities = [liability()])),
      'commitments',
    );

    await expect
      .poll(() =>
        app
          .field('Owner', 'Liabilities', 'Liability 1')
          .evaluate(select => [...(select as HTMLSelectElement).options].map(option => option.value)),
      )
      .toEqual(['applicant-1', 'joint']);
  });
});

/** One applicant with a salary of `income`, a property of 1,000,000 and a loan of `amount`. */
const affordability = (income: number, amount: number, edit: (values: Application) => void = () => {}) =>
  application(values => {
    values.applicants[0]!.employment = [
      {
        type: 'employed',
        employer: 'Acme',
        startDate: '2018-04-01',
        income: [{ source: 'salary', amount: income, frequency: 'annual' }],
      },
    ];
    values.property.value = 1000000;
    values.loan.amount = amount;
    values.deposit.sources = [{ type: 'savings', amount: 1000000 - amount }];
    edit(values);
  });

rule('C3', 'Liabilities repaid before completion do not count', () => {
  test('a repaid liability leaves the income multiple', async ({ page }) => {
    await using app = await open(
      page,
      affordability(50000, 230000, values => (values.liabilities = [liability({ monthly: 500 })])),
    );
    await app.enter(app.field('Loan amount'), '230000');
    await expect
      .poll(async () => (await app.messages(app.field('Loan amount'))).warning)
      .toEqual(['This is 5.2× your income']);
    await app.next(3);
    await app.field('Repaid before completion', 'Liabilities', 'Liability 1').check();
    await app.back(3);
    await app.field('Loan amount').focus();
    await app.field('Loan amount').blur();

    await expect
      .poll(async () => (await app.messages(app.field('Loan amount'))).warning)
      .toEqual(['This is 4.6× your income']);
  });
});

rule('F1', 'An income multiple above 4.5 is a warning', () => {
  for (const [amount, warning] of [
    ['225000', []],
    ['226000', ['This is 4.5× your income']],
    ['230000', ['This is 4.6× your income']],
    ['275000', ['This is 5.5× your income']],
  ] as const) {
    test(`${amount} on an income of 50,000 shows ${JSON.stringify(warning)}`, async ({ page }) => {
      await using app = await open(page, affordability(50000, 100000));
      await app.enter(app.field('Loan amount'), amount);

      await expect.poll(async () => (await app.messages(app.field('Loan amount'))).warning).toEqual(warning);
    });
  }
});

const tooHigh = 'We cannot lend more than 5.5× your income';

rule('F2', 'An income multiple above 5.5 is an error', () => {
  for (const amount of ['276000', '280000'])
    test(`${amount} on an income of 50,000 is an error`, async ({ page }) => {
      await using app = await open(page, affordability(50000, 100000));
      await app.enter(app.field('Loan amount'), amount);

      await expect.poll(async () => (await app.messages(app.field('Loan amount'))).error).toContain(tooHigh);
    });

  test('the income error blocks the submit and opens the loan step on the amount', async ({ page }) => {
    await using app = await open(page, affordability(50000, 280000), 'review');
    await app.button('Submit').click();

    await expect
      .poll(async () => ({
        sent: app.submits.length,
        step: await app.step(),
        focused: await app.focused(app.field('Loan amount')),
      }))
      .toEqual({ sent: 0, step: 'loan', focused: true });
  });
});

rule('D1', 'The deposit adds up', () => {
  for (const [total, error] of [
    [50000, ['Your deposit is £10,000 short']],
    [70000, ['Your deposit is £10,000 over']],
  ] as const) {
    test(`a deposit of ${total} for 300,000 − 240,000 is an error`, async ({ page }) => {
      await using app = await open(
        page,
        application(values => (values.deposit.sources = [{ type: 'savings', amount: total }])),
        'deposit',
      );
      await app.button('Next').click();

      await expect
        .poll(async () => ({ step: await app.step(), error: (await app.messages(app.group('Deposit sources'))).error }))
        .toEqual({ step: 'deposit', error });
    });
  }

  test('a deposit of 60000 for 300,000 − 240,000 opens the review step', async ({ page }) => {
    await using app = await open(page, application(), 'deposit');
    await app.button('Next').click();

    await expect.poll(() => app.step()).toBe('review');
  });

  test('a change of the loan amount updates the deposit error', async ({ page }) => {
    await using app = await open(page, application());
    await app.enter(app.field('Loan amount'), '230000');
    await app.next(4);
    await app.button('Next').click();

    await expect
      .poll(async () => (await app.messages(app.group('Deposit sources'))).error)
      .toEqual(['Your deposit is £10,000 short']);
  });
});

rule('D2', 'A gift needs the giftor, the relationship and the gift letter', () => {
  test('an incomplete gift shows an error on each missing field', async ({ page }) => {
    const values = application(
      values =>
        (values.deposit.sources = [{ type: 'gift', amount: 60000, giftor: '', relationship: '', giftLetter: false }]),
    );
    await using app = await open(page, values, 'deposit');
    await app.button('Next').click();

    await expect
      .poll(async () =>
        Promise.all(
          ['Giftor', 'Relationship', 'Gift letter'].map(
            async label => (await app.messages(app.field(label, 'Deposit sources', 'Source 1'))).error,
          ),
        ),
      )
      .toEqual([['Required'], ['Required'], ['Required']]);
  });

  test('changing a gift to savings drops the gift fields and keeps the amount', async ({ page }) => {
    const values = application(
      values =>
        (values.deposit.sources = [
          { type: 'gift', amount: 60000, giftor: 'Ada', relationship: 'Parent', giftLetter: true },
        ]),
    );
    await using app = await open(page, values, 'deposit');
    const source = ['Deposit sources', 'Source 1'] as const;
    await app.field('Source type', ...source).selectOption('savings');

    await expect
      .poll(async () => ({
        gift: await Promise.all(
          ['Giftor', 'Relationship', 'Gift letter'].map(label => app.field(label, ...source).count()),
        ),
        amount: await app.field('Amount', ...source).inputValue(),
      }))
      .toEqual({ gift: [0, 0, 0], amount: '60000' });
  });
});
