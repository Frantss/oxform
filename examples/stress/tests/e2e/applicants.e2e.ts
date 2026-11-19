import { expect, test } from 'playwright/test';
import { open } from './app';
import { application, withSecondApplicant, type Address, type Application } from './fixtures';
import { rule } from './progress';

const twoApplicants = () => application(withSecondApplicant);

rule('A1', 'One or two applicants', () => {
  test('"Add applicant" adds applicant 2 and then hides', async ({ page }) => {
    await using app = await open(page, application(), 'applicants');
    await app.button('Add applicant').click();

    await expect
      .poll(async () => ({
        second: await app.group('Applicant 2').count(),
        add: await app.button('Add applicant').count(),
      }))
      .toEqual({ second: 1, add: 0 });
  });

  test('only applicant 2 can be removed', async ({ page }) => {
    await using app = await open(page, twoApplicants(), 'applicants');

    await expect
      .poll(async () => ({
        first: await app.button('Remove applicant', 'Applicant 1').count(),
        second: await app.button('Remove applicant', 'Applicant 2').count(),
      }))
      .toEqual({ first: 0, second: 1 });
  });
});

const tooYoung = 'Applicants must be 18 or older';

rule('A2', 'Each applicant is 18 or older', () => {
  for (const [dateOfBirth, shown] of [
    ['2008-11-19', false],
    ['2008-11-20', true],
  ] as const) {
    test(`born on ${dateOfBirth} ${shown ? 'shows' : 'does not show'} the age error`, async ({ page }) => {
      await using app = await open(page, application(), 'applicants');
      await app.enter(app.field('Date of birth', 'Applicant 1'), dateOfBirth);

      await expect
        .poll(async () => (await app.messages(app.field('Date of birth', 'Applicant 1'))).error.includes(tooYoung))
        .toBe(shown);
    });
  }
});

rule('A3', 'An email is trimmed and lowercased as it is typed', () => {
  test('a typed email shows trimmed and lowercased', async ({ page }) => {
    await using app = await open(page, application(), 'applicants');
    await app.field('Email', 'Applicant 1').fill('  Ada.Lovelace@Example.COM ');

    await expect(app.field('Email', 'Applicant 1')).toHaveValue('ada.lovelace@example.com');
  });
});

const sameEmail = 'Each applicant needs their own email';

rule('A4', 'The two emails differ', () => {
  test('equal emails after normalizing are an error on applicant 2 only', async ({ page }) => {
    await using app = await open(page, twoApplicants(), 'applicants');
    await app.enter(app.field('Email', 'Applicant 2'), 'ADA@example.com ');

    await expect
      .poll(async () => ({
        first: (await app.messages(app.field('Email', 'Applicant 1'))).error,
        second: (await app.messages(app.field('Email', 'Applicant 2'))).error,
      }))
      .toEqual({ first: [], second: [sameEmail] });
  });

  test('changing applicant 1 clears the error on applicant 2', async ({ page }) => {
    await using app = await open(page, twoApplicants(), 'applicants');
    await app.enter(app.field('Email', 'Applicant 2'), 'ada@example.com');
    await expect.poll(async () => (await app.messages(app.field('Email', 'Applicant 2'))).error).toEqual([sameEmail]);
    await app.enter(app.field('Email', 'Applicant 1'), 'other@example.com');

    await expect.poll(async () => (await app.messages(app.field('Email', 'Applicant 2'))).error).toEqual([]);
  });
});

const niPattern = 'Enter a National Insurance number like AB 12 34 56 C';

rule('A5', 'The National Insurance number is sent plain and shown grouped', () => {
  for (const [typed, shown, error] of [
    ['ab123456c', 'AB 12 34 56 C', false],
    ['AB 12 34 56 C', 'AB 12 34 56 C', false],
    ['AB12345', 'AB 12 34 5', true],
  ] as const) {
    test(`"${typed}" shows "${shown}"${error ? ' with an error' : ''}`, async ({ page }) => {
      await using app = await open(page, application(), 'applicants');
      const field = app.field('National Insurance number', 'Applicant 1');
      await app.enter(field, typed);

      await expect
        .poll(async () => ({
          shown: await field.inputValue(),
          error: (await app.messages(field)).error.includes(niPattern),
        }))
        .toEqual({ shown, error });
    });
  }

  test('the application sends the number with no spaces', async ({ page }) => {
    await using app = await open(page, application(), 'applicants');
    await app.enter(app.field('National Insurance number', 'Applicant 1'), 'ab 12 34 56 c');
    await app.next(4);
    await app.button('Submit').click();

    await expect
      .poll(() => app.submits.map(values => (values as Application).applicants[0]!.nationalInsurance))
      .toEqual(['AB123456C']);
  });
});

/** Opens the applicants step with `addresses` for applicant 1 and selects "Next". */
const nextWithAddresses = async (page: Parameters<typeof open>[0], addresses: Address[]) => {
  const app = await open(
    page,
    application(values => (values.applicants[0]!.addresses = addresses)),
    'applicants',
  );
  await app.button('Next').click();
  return app;
};

const noCurrent = 'Mark one address as the current address';

rule('A6', 'Exactly one current address', () => {
  for (const [count, addresses] of [
    [0, [{ postcode: 'SW1A 1AA', from: '2020-01', to: '2026-10' }]],
    [
      2,
      [
        { postcode: 'SW1A 1AA', from: '2020-01', to: null },
        { postcode: 'SW1A 1AA', from: '2018-01', to: null },
      ],
    ],
  ] as const) {
    test(`${count} current addresses stay on the step with an error`, async ({ page }) => {
      await using app = await nextWithAddresses(page, [...addresses]);

      await expect
        .poll(async () => ({
          step: await app.step(),
          error: (await app.messages(app.group('Addresses', 'Applicant 1'))).error,
        }))
        .toEqual({ step: 'applicants', error: [noCurrent] });
    });
  }

  test('1 current address opens the next step', async ({ page }) => {
    await using app = await nextWithAddresses(page, [{ postcode: 'SW1A 1AA', from: '2020-01', to: null }]);

    await expect.poll(() => app.step()).toBe('employment');
  });
});

const address = (from: string, to: string | null): Address => ({ postcode: 'SW1A 1AA', from, to });

rule('A7', 'Three years of address history with no gap', () => {
  for (const [title, addresses, missing] of [
    ['2024-01 to now', [address('2024-01', null)], '2023-11'],
    ['2022-01 to 2025-01 and 2025-03 to now', [address('2025-03', null), address('2022-01', '2025-01')], '2025-02'],
  ] as const) {
    test(`${title} asks for ${missing}`, async ({ page }) => {
      await using app = await nextWithAddresses(page, [...addresses]);

      await expect
        .poll(async () => ({
          step: await app.step(),
          error: (await app.messages(app.group('Addresses', 'Applicant 1'))).error,
        }))
        .toEqual({ step: 'applicants', error: [`Add where you lived in ${missing}`] });
    });
  }

  for (const [title, addresses] of [
    ['2023-11 to now', [address('2023-11', null)]],
    ['an overlap of 2025-02 and 2025-03', [address('2025-02', null), address('2022-01', '2025-03')]],
  ] as const) {
    test(`${title} opens the next step`, async ({ page }) => {
      await using app = await nextWithAddresses(page, [...addresses]);

      await expect.poll(() => app.step()).toBe('employment');
    });
  }

  const movable = () =>
    application(
      values => (values.applicants[0]!.addresses = [address('2025-03', null), address('2022-01', '2025-02')]),
    );

  test('"Move up" puts the older address first', async ({ page }) => {
    await using app = await open(page, movable(), 'applicants');
    await app.button('Move up', 'Applicant 1', 'Address 2').click();

    await expect(app.field('From', 'Applicant 1', 'Address 1')).toHaveValue('2022-01');
  });

  test('moving an address keeps the history whole', async ({ page }) => {
    await using app = await open(page, movable(), 'applicants');
    await app.button('Move up', 'Applicant 1', 'Address 2').click();
    await app.button('Next').click();

    await expect.poll(() => app.step()).toBe('employment');
  });
});

rule('A8', 'Removing applicant 2 removes everything of applicant 2', () => {
  test('removes the block and the messages of applicant 2', async ({ page }) => {
    await using app = await open(page, twoApplicants(), 'applicants');
    await app.enter(app.field('Email', 'Applicant 2'), 'ada@example.com');
    await expect.poll(async () => (await app.messages(app.field('Email', 'Applicant 2'))).error).toEqual([sameEmail]);
    await app.button('Remove applicant', 'Applicant 2').click();

    await expect
      .poll(async () => ({ second: await app.group('Applicant 2').count(), messages: await app.shownMessages() }))
      .toEqual({ second: 0, messages: [] });
  });

  test('removes the declaration of applicant 2', async ({ page }) => {
    await using app = await open(page, twoApplicants(), 'applicants');
    await app.button('Remove applicant', 'Applicant 2').click();
    await app.next(4);

    await expect
      .poll(async () => ({
        first: await app.group('Declaration of applicant 1').count(),
        second: await app.group('Declaration of applicant 2').count(),
      }))
      .toEqual({ first: 1, second: 0 });
  });

  test('adding applicant 2 again starts empty, with no message', async ({ page }) => {
    await using app = await open(page, twoApplicants(), 'applicants');
    const dateOfBirth = () => app.field('Date of birth', 'Applicant 2');
    await app.enter(dateOfBirth(), '2015-01-01');
    await expect.poll(async () => (await app.messages(dateOfBirth())).error).toEqual([tooYoung]);
    await app.button('Remove applicant', 'Applicant 2').click();
    await app.button('Add applicant').click();

    await expect
      .poll(async () => ({
        dateOfBirth: await dateOfBirth().inputValue(),
        messages: await app.messages(dateOfBirth()),
      }))
      .toEqual({ dateOfBirth: '', messages: { error: [], warning: [] } });
  });
});
