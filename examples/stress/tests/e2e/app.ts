import type { Locator, Page, Request } from 'playwright/test';
import { application, knownPostcode, stepHeadings, type Application, type Step } from './fixtures';

/*
 * The contract between these specs and the stress app.
 *
 * Network (every spec replaces it with a test double):
 * - `GET /api/draft` answers `{ values, step }` for a saved draft, or 404 for a new application.
 * - `PUT /api/draft` saves the values (JSON body).
 * - `GET /api/postcodes/<postcode>` answers `{ address }`, or 404 for an unknown postcode.
 * - `POST /api/applications` sends the values. It answers 201, or 422 with `{ issues: [{ path, message }] }`.
 *
 * Markup:
 * - The open step is the `h2` of `main`, with the headings of `stepHeadings`.
 * - Each field is a control labelled with its name in `spec.md`.
 * - Each block is a group (`fieldset` and `legend`): "Applicant 1", "Employment 1", "Income 1", "Address 1",
 *   "Liability 1", "Source 1", "Declaration of applicant 1". Each list is a group: "Addresses", "Employments",
 *   "Incomes", "Liabilities", "Deposit sources".
 * - A field or a list points with `aria-describedby` to its messages: `role="alert"` for an error and
 *   `role="status"` for a warning.
 * - The draft status is `role="status"` with the name "Draft". "Unsaved changes" and "Checking…" are visible texts.
 * - A `nav` named "Steps" lists the step headings. The review step has a table named "Income" with a row per
 *   applicant and a "Total" row. A sent application shows the text "Application sent".
 * - Buttons: "Next", "Back", "Submit", "Add applicant", "Remove applicant", "Discard changes", "Move up" (in an
 *   address), "Remove" (in a liability).
 * - R5 only: the dev server renders the page and serves `/api/draft` from memory, with no test double.

 */

export type Messages = { error: string[]; warning: string[] };

type PostcodeAnswer = { address?: string; delay?: number; fail?: boolean };

type Options = {
  /** The draft that `GET /api/draft` returns. Without it, the app opens a new application. */
  draft?: { values: Application; step: Step };
  /** The lookup answers by postcode. An unknown postcode answers 404. `knownPostcode` is always known. */
  postcodes?: Record<string, PostcodeAnswer>;
  /** Read at each request, so a case can change it after `setup`. */
  save?: { fail?: boolean; delay?: number };
  submit?: { issues?: { path: string; message: string }[]; delay?: number; fail?: boolean };
  /** Leaves `/api/draft` to the dev server and opens `/?ssr`, the page that the server renders (R5). */
  serverDraft?: boolean;
};

const sleep = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

/** The application date of every scenario. */
export const today = new Date('2026-11-19T10:00:00Z');

/** Opens the app with the test doubles of `options`. A draft without `step` opens on the loan step. */
export const setup = async (page: Page, options: Options = {}) => {
  const saves: unknown[] = [];
  const submits: unknown[] = [];
  const errors: string[] = [];
  const postcodes: Record<string, PostcodeAnswer> = {
    [knownPostcode.postcode]: { address: knownPostcode.address },
    ...options.postcodes,
  };

  page.on('pageerror', error => errors.push(error.message));
  // A failed request logs a resource error, which a test double causes on purpose.
  page.on(
    'console',
    message =>
      message.type() === 'error' &&
      !message.text().startsWith('Failed to load resource') &&
      errors.push(message.text()),
  );

  await page.clock.install({ time: today });
  await page.route('**/api/draft', async route => {
    if (options.serverDraft) return route.continue();
    if (route.request().method() === 'PUT') {
      saves.push(route.request().postDataJSON());
      await sleep(options.save?.delay);
      return route.fulfill({ status: options.save?.fail ? 500 : 204 });
    }
    return options.draft ? route.fulfill({ json: options.draft }) : route.fulfill({ status: 404 });
  });
  await page.route('**/api/postcodes/*', async route => {
    const postcode = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    const answer = postcodes[postcode];
    await sleep(answer?.delay);
    if (answer?.fail) return route.abort('internetdisconnected');
    return answer?.address ? route.fulfill({ json: { address: answer.address } }) : route.fulfill({ status: 404 });
  });
  await page.route('**/api/applications', async (route, request: Request) => {
    submits.push(request.postDataJSON());
    await sleep(options.submit?.delay);
    if (options.submit?.fail) return route.fulfill({ status: 500 });
    const issues = options.submit?.issues;
    return issues ? route.fulfill({ status: 422, json: { issues } }) : route.fulfill({ status: 201 });
  });

  await page.goto(options.serverDraft ? '/?ssr' : '/');

  const within = (scopes: string[]) =>
    scopes.reduce<Locator>((root, name) => root.getByRole('group', { name, exact: true }), page.locator('body'));

  const app = {
    page,
    saves,
    submits,
    errors,
    /** The control labelled `label`, inside the groups `scopes`, outermost first. */
    field: (label: string, ...scopes: string[]) => within(scopes).getByLabel(label, { exact: true }),
    /** The group `name`, inside the groups `scopes`, outermost first. */
    group: (name: string, ...scopes: string[]) => within(scopes).getByRole('group', { name, exact: true }),
    button: (name: string, ...scopes: string[]) => within(scopes).getByRole('button', { name, exact: true }),
    heading: () => page.getByRole('main').getByRole('heading', { level: 2 }),
    steps: () => page.getByRole('navigation', { name: 'Steps' }),
    /** The amount cell of the row `name` ("Applicant 1", "Total") of the income table. */
    income: (name: string) =>
      page.getByRole('table', { name: 'Income' }).getByRole('row').filter({ hasText: name }).getByRole('cell').last(),
    draftStatus: () => page.getByRole('status', { name: 'Draft' }),
    /** Selects "Next" `times` times, waiting for each step to open. */
    next: async (times = 1) => {
      for (let index = 0; index < times; index++) {
        const before = await app.heading().textContent();
        await app.button('Next').click();
        await page.waitForFunction(text => document.querySelector('main h2')?.textContent !== text, before);
      }
    },
    back: async (times = 1) => {
      for (let index = 0; index < times; index++) await app.button('Back').click();
    },
    /** Whether `target` has the focus. */
    focused: (target: Locator) => target.evaluate(element => element === document.activeElement).catch(() => false),
    /** The texts of every error and warning that shows, outside the draft status. */
    shownMessages: () =>
      page
        .getByRole('main')
        .locator('[role="alert"], [role="status"]:not([aria-label="Draft"])')
        .evaluateAll(nodes => nodes.map(node => node.textContent?.trim() ?? '').filter(Boolean)),
    /** The heading of the open step, or `null` when no step shows. */
    step: async () => {
      const text = await app
        .heading()
        .textContent({ timeout: 1000 })
        .catch(() => null);
      return (Object.keys(stepHeadings) as Step[]).find(step => stepHeadings[step] === text) ?? null;
    },
    /** The error and warning texts that the field or list points to. */
    messages: (target: Locator): Promise<Messages> =>
      target.evaluate(element => {
        const ids = (element.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
        const nodes = ids.map(id => document.getElementById(id)).filter(node => node !== null);
        const texts = (role: string) =>
          nodes
            .filter(node => node.getAttribute('role') === role)
            .map(node => node.textContent?.trim() ?? '')
            .filter(Boolean);
        return { error: texts('alert'), warning: texts('status') };
      }),
    /** Types `value` and leaves the field. */
    enter: async (target: Locator, value: string) => {
      await target.fill(value);
      await target.blur();
    },
    [Symbol.asyncDispose]: () => page.unrouteAll({ behavior: 'ignoreErrors' }),
  };

  return app;
};

/** Opens a saved draft of `values` on `step`. */
export const open = (
  page: Page,
  values: Application = application(),
  step: Step = 'loan',
  options: Omit<Options, 'draft'> = {},
) => setup(page, { ...options, draft: { values, step } });
