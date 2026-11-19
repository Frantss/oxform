import { expect, test } from 'playwright/test';
import { open } from './app';
import { application, withSecondApplicant, type Employment, type Income } from './fixtures';
import { rule } from './progress';

const amountAboveZero = 'Enter an amount above £0';
const employed = (...income: Income[]): Employment => ({
  type: 'employed',
  employer: 'Acme',
  startDate: '2018-04-01',
  income,
});
const salary = (amount: number, frequency: Income['frequency'] = 'annual'): Income => ({
  source: 'salary',
  amount,
  frequency,
});

rule('E1', 'At least one employment per applicant', () => {
  test('Next with no employment stays on the step with an error', async ({ page }) => {
    await using app = await open(
      page,
      application(values => (values.applicants[0]!.employment = [])),
      'employment',
    );
    await app.button('Next').click();

    await expect
      .poll(async () => ({
        step: await app.step(),
        error: (await app.messages(app.group('Employments', 'Applicant 1'))).error,
      }))
      .toEqual({ step: 'employment', error: ['Add at least one employment'] });
  });
});

rule('E2', 'Changing the employment type replaces the item', () => {
  test('from employed to self-employed shows the empty self-employed fields and no message', async ({ page }) => {
    await using app = await open(
      page,
      application(values => (values.applicants[0]!.employment = [employed(salary(1))])),
      'employment',
    );
    await app.enter(app.field('Amount', 'Applicant 1', 'Employment 1', 'Income 1'), '0');
    await expect
      .poll(async () => (await app.messages(app.field('Amount', 'Applicant 1', 'Employment 1', 'Income 1'))).error)
      .toEqual([amountAboveZero]);
    await app.field('Employment type', 'Applicant 1', 'Employment 1').selectOption('self-employed');

    await expect
      .poll(async () => ({
        employer: await app.field('Employer', 'Applicant 1', 'Employment 1').count(),
        incomes: await app.group('Incomes', 'Applicant 1', 'Employment 1').count(),
        business: await app.field('Business name', 'Applicant 1', 'Employment 1').inputValue(),
        messages: await app.shownMessages(),
      }))
      .toEqual({ employer: 0, incomes: 0, business: '', messages: [] });
  });

  test('changing the type of one employment keeps the other with its error', async ({ page }) => {
    const values = application(
      values =>
        (values.applicants[0]!.employment = [
          employed(salary(60000)),
          { type: 'employed', employer: 'Navy', startDate: '2018-04-01', income: [salary(1)] },
        ]),
    );
    await using app = await open(page, values, 'employment');
    const amount = app.field('Amount', 'Applicant 1', 'Employment 2', 'Income 1');
    await app.enter(amount, '0');
    await app.field('Employment type', 'Applicant 1', 'Employment 1').selectOption('retired');

    await expect
      .poll(async () => ({
        employer: await app.field('Employer', 'Applicant 1', 'Employment 2').inputValue(),
        amount: await amount.inputValue(),
        error: (await app.messages(amount)).error,
      }))
      .toEqual({ employer: 'Navy', amount: '0', error: [amountAboveZero] });
  });
});

rule('E3', 'Self-employed needs two years of trading', () => {
  for (const [years, shown] of [
    ['1', true],
    ['2', false],
  ] as const) {
    test(`${years} years trading ${shown ? 'shows' : 'does not show'} the error`, async ({ page }) => {
      const values = application(
        values =>
          (values.applicants[0]!.employment = [
            { type: 'self-employed', business: 'Ada Ltd', yearsTrading: 3, netProfit: [40000, 50000] },
          ]),
      );
      await using app = await open(page, values, 'employment');
      const field = app.field('Years trading', 'Applicant 1', 'Employment 1');
      await app.enter(field, years);

      await expect
        .poll(async () => (await app.messages(field)).error.includes('Lenders need 2 years of trading'))
        .toBe(shown);
    });
  }
});

rule('E4', 'Each income amount is above 0', () => {
  for (const [amount, error] of [
    ['0', [amountAboveZero]],
    ['1', []],
  ] as const) {
    test(`an income of ${amount} shows ${JSON.stringify(error)}`, async ({ page }) => {
      await using app = await open(page, application(), 'employment');
      const field = app.field('Amount', 'Applicant 1', 'Employment 1', 'Income 1');
      await app.enter(field, amount);

      await expect.poll(async () => (await app.messages(field)).error).toEqual(error);
    });
  }

  test('an error follows its income when it moves', async ({ page }) => {
    const incomes: Income[] = [salary(1), { source: 'bonus', amount: 5000, frequency: 'annual' }];
    await using app = await open(
      page,
      application(values => (values.applicants[0]!.employment = [employed(...incomes)])),
      'employment',
    );
    const income = (row: number) => ['Applicant 1', 'Employment 1', `Income ${row}`] as const;
    await app.enter(app.field('Amount', ...income(1)), '0');
    await app.button('Move up', ...income(2)).click();

    await expect
      .poll(async () => ({
        first: [
          await app.field('Source', ...income(1)).inputValue(),
          (await app.messages(app.field('Amount', ...income(1)))).error,
        ],
        second: [
          await app.field('Source', ...income(2)).inputValue(),
          (await app.messages(app.field('Amount', ...income(2)))).error,
        ],
      }))
      .toEqual({ first: ['bonus', []], second: ['salary', [amountAboveZero]] });
  });
});

rule('E5', 'Annual income', () => {
  for (const [title, employment, annual] of [
    ['a salary of 1000 weekly', [employed(salary(1000, 'weekly'))], '£52,000'],
    ['a salary of 4000 monthly', [employed(salary(4000, 'monthly'))], '£48,000'],
    [
      'a salary of 1000 weekly and a bonus of 10000',
      [employed(salary(1000, 'weekly'), { source: 'bonus', amount: 10000, frequency: 'annual' })],
      '£57,000',
    ],
    ['overtime of 500 monthly', [employed({ source: 'overtime', amount: 500, frequency: 'monthly' })], '£3,000'],
    [
      'net profits of 40000 and 50000',
      [{ type: 'self-employed', business: 'Ada Ltd', yearsTrading: 3, netProfit: [40000, 50000] }],
      '£45,000',
    ],
    ['a pension of 2000 monthly', [{ type: 'retired', pension: 2000, frequency: 'monthly' }], '£24,000'],
  ] as const satisfies readonly (readonly [string, Employment[], string])[]) {
    test(`${title} is ${annual} a year`, async ({ page }) => {
      await using app = await open(
        page,
        application(values => (values.applicants[0]!.employment = [...employment])),
        'review',
      );

      await expect(app.income('Applicant 1')).toHaveText(annual);
    });
  }
});

rule('E6', 'The income totals follow every change', () => {
  const twoSalaries = () =>
    application(values => {
      withSecondApplicant(values);
      values.applicants[0]!.employment = [employed(salary(52000))];
      values.applicants[1]!.employment = [employed(salary(30000))];
    });

  test('the total follows a change of a nested income', async ({ page }) => {
    await using app = await open(page, twoSalaries(), 'employment');
    await app.enter(app.field('Amount', 'Applicant 2', 'Employment 1', 'Income 1'), '40000');
    await app.next(3);

    await expect(app.income('Total')).toHaveText('£92,000');
  });

  test('the total follows the removal of applicant 2', async ({ page }) => {
    await using app = await open(page, twoSalaries(), 'applicants');
    await app.button('Remove applicant', 'Applicant 2').click();
    await app.next(4);

    await expect(app.income('Total')).toHaveText('£52,000');
  });
});
