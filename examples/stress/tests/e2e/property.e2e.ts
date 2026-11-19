import { expect, test } from 'playwright/test';
import { open } from './app';
import { application, knownPostcode, type Application } from './fixtures';
import { rule } from './progress';

const noPostcode = application(values => {
  values.property.postcode = '';
  values.property.address = '';
});

rule('P1', 'The postcode lookup fills the address', () => {
  test('shows "Checking…" while the lookup runs', async ({ page }) => {
    await using app = await open(page, noPostcode, 'loan', {
      postcodes: { [knownPostcode.postcode]: { address: knownPostcode.address, delay: 1000 } },
    });
    await app.enter(app.field('Postcode'), knownPostcode.postcode);

    await expect(page.getByText('Checking…')).toBeVisible();
  });

  test('a known postcode fills the address', async ({ page }) => {
    await using app = await open(page, noPostcode);
    await app.enter(app.field('Postcode'), knownPostcode.postcode);

    await expect
      .poll(async () => ({
        address: await app.field('Address').inputValue(),
        messages: await app.messages(app.field('Postcode')),
      }))
      .toEqual({ address: knownPostcode.address, messages: { error: [], warning: [] } });
  });

  test('an unknown postcode is an error and fills nothing', async ({ page }) => {
    await using app = await open(page, noPostcode);
    await app.enter(app.field('Postcode'), 'ZZ9 9ZZ');

    await expect
      .poll(async () => ({
        address: await app.field('Address').inputValue(),
        error: (await app.messages(app.field('Postcode'))).error,
      }))
      .toEqual({ address: '', error: ['We cannot find this postcode'] });
  });
});

rule('P2', 'A failed lookup is a warning', () => {
  test('a network failure gives a warning, no error and no unhandled rejection', async ({ page }) => {
    await using app = await open(page, noPostcode, 'loan', { postcodes: { [knownPostcode.postcode]: { fail: true } } });
    await app.enter(app.field('Postcode'), knownPostcode.postcode);

    await expect
      .poll(async () => ({ messages: await app.messages(app.field('Postcode')), errors: app.errors }))
      .toEqual({ messages: { error: [], warning: ['We could not check this postcode'] }, errors: [] });
  });

  test('a failed lookup does not block the submit', async ({ page }) => {
    await using app = await open(page, application(), 'loan', {
      postcodes: { [knownPostcode.postcode]: { fail: true } },
    });
    await app.enter(app.field('Postcode'), knownPostcode.postcode);
    await expect
      .poll(async () => (await app.messages(app.field('Postcode'))).warning)
      .toEqual(['We could not check this postcode']);
    await app.next(5);
    await app.button('Submit').click();

    await expect.poll(() => app.submits.length).toBe(1);
  });
});

rule('P3', 'Only the last lookup applies', () => {
  test('an older lookup that ends later changes nothing', async ({ page }) => {
    await using app = await open(page, noPostcode, 'loan', {
      postcodes: { 'AA1 1AA': { address: '1 Old Road', delay: 500 }, 'BB2 2BB': { address: '2 New Road', delay: 50 } },
    });
    await app.enter(app.field('Postcode'), 'AA1 1AA');
    await app.enter(app.field('Postcode'), 'BB2 2BB');
    await page.waitForTimeout(800);

    await expect
      .poll(async () => ({
        address: await app.field('Address').inputValue(),
        messages: await app.messages(app.field('Postcode')),
      }))
      .toEqual({ address: '2 New Road', messages: { error: [], warning: [] } });
  });
});

const leasehold = (leaseYears: number) =>
  application(values => (values.property.tenure = { type: 'leasehold', leaseYears, groundRent: 250 }));

rule('P4', 'A short lease is a warning, a very short lease is an error', () => {
  for (const [years, expected] of [
    ['85', { error: [], warning: [] }],
    ['84', { error: [], warning: ['Short lease'] }],
    ['70', { error: [], warning: ['Short lease'] }],
  ] as const) {
    test(`${years} years left shows ${JSON.stringify(expected)}`, async ({ page }) => {
      await using app = await open(page, leasehold(120));
      await app.enter(app.field('Lease years left'), years);

      await expect.poll(() => app.messages(app.field('Lease years left'))).toEqual(expected);
    });
  }

  test('69 years left is an error', async ({ page }) => {
    await using app = await open(page, leasehold(120));
    await app.enter(app.field('Lease years left'), '69');

    await expect
      .poll(async () => (await app.messages(app.field('Lease years left'))).error)
      .toEqual(['The lease must have at least 70 years left']);
  });
});

const shortLease = 'The lease must have at least 70 years left';

rule('P5', 'Changing the tenure type replaces the tenure', () => {
  test('the leasehold fields and their messages leave the step', async ({ page }) => {
    await using app = await open(page, leasehold(120));
    await app.enter(app.field('Lease years left'), '60');
    await expect.poll(async () => (await app.messages(app.field('Lease years left'))).error).toEqual([shortLease]);
    await app.field('Tenure').selectOption('freehold');

    await expect
      .poll(async () => ({ lease: await app.field('Lease years left').count(), messages: await app.shownMessages() }))
      .toEqual({ lease: 0, messages: [] });
  });

  test('a freehold sends no lease', async ({ page }) => {
    await using app = await open(page, leasehold(60));
    await app.field('Tenure').selectOption('freehold');
    await app.next(5);
    await app.button('Submit').click();

    await expect
      .poll(() => app.submits.map(values => (values as Application).property.tenure))
      .toEqual([{ type: 'freehold' }]);
  });

  test('going back to leasehold starts with an empty lease and no message', async ({ page }) => {
    await using app = await open(page, leasehold(60));
    await app.enter(app.field('Lease years left'), '60');
    await expect.poll(async () => (await app.messages(app.field('Lease years left'))).error).toEqual([shortLease]);
    await app.field('Tenure').selectOption('freehold');
    await app.field('Tenure').selectOption('leasehold');

    await expect
      .poll(async () => ({
        shown: await app.field('Lease years left').inputValue(),
        messages: await app.shownMessages(),
      }))
      .toEqual({ shown: '', messages: [] });
  });
});
