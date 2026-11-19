import { expect, test } from 'playwright/test';
import { open } from './app';
import { application, liability } from './fixtures';
import { rule } from './progress';

/** `count` liabilities. Liability n has the balance (n − 1) × 10, so each row shows which item it holds. */
const manyLiabilities = (count = 500) =>
  application(
    values => (values.liabilities = Array.from({ length: count }, (_, index) => liability({ balance: index * 10 }))),
  );

rule('X1', 'The form works with 500 liabilities', () => {
  test('a submit with 500 liabilities is sent', async ({ page }) => {
    await using app = await open(page, manyLiabilities(), 'review');
    await app.button('Submit').click();

    await expect.poll(() => app.submits.length, { timeout: 10_000 }).toBe(1);
  });
});

const balance = (row: number) => ['Balance', 'Liabilities', `Liability ${row}`] as const;

/** The balance and the errors of rows 8 to 11. */
const rows = (app: Awaited<ReturnType<typeof open>>) =>
  Promise.all(
    [8, 9, 10, 11].map(async row => [
      await app.field(...balance(row)).inputValue(),
      (await app.messages(app.field(...balance(row)))).error,
    ]),
  );

rule('X2', 'Removing or moving a liability keeps the other rows', () => {
  test('removing liability 1 moves each row up with its value and its error', async ({ page }) => {
    await using app = await open(page, manyLiabilities(), 'commitments');
    await app.enter(app.field(...balance(10)), '-1');
    await app.button('Remove', 'Liabilities', 'Liability 1').click();

    await expect
      .poll(() => rows(app))
      .toEqual([
        ['80', []],
        ['-1', ['Enter £0 or more']],
        ['100', []],
        ['110', []],
      ]);
  });

  test('moving liability 10 up swaps it with liability 9, with its value and its error', async ({ page }) => {
    await using app = await open(page, manyLiabilities(), 'commitments');
    await app.enter(app.field(...balance(10)), '-1');
    await app.button('Move up', 'Liabilities', 'Liability 10').click();

    await expect
      .poll(() => rows(app))
      .toEqual([
        ['70', []],
        ['-1', ['Enter £0 or more']],
        ['80', []],
        ['100', []],
      ]);
  });

  test('the focus stays on "Move up" of the moved row', async ({ page }) => {
    await using app = await open(page, manyLiabilities(20), 'commitments');
    await app.button('Move up', 'Liabilities', 'Liability 10').click();

    await expect(app.button('Move up', 'Liabilities', 'Liability 9')).toBeFocused();
  });
});
