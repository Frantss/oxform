import { describe, expect, it, vi } from 'vite-plus/test';
import { defineForm } from '#core';
import { check } from '#core/behaviors';
import { standard } from '#core/presets';
import { deferred, schemaOf, settled } from './helpers';

type Login = { email: string; password: string };

const issue = { message: 'Late', path: ['email'] };

/**
 * A standard form whose `error` check waits on a gate for blur and submit, and a `warning` check after it. With
 * `twoChecks`, the warning check waits on a second gate for blur.
 */
const setup = ({ twoChecks = false } = {}) => {
  const gate = deferred(issue);
  const warning = deferred({ message: 'Weak', path: ['email'] });
  const onSubmit = vi.fn();
  const onInvalid = vi.fn();
  const instance = defineForm({ schema: schemaOf<Login>(), defaultValues: { email: '', password: '' } })
    .extend(standard)
    .extend(check('warning'))
    .create({ error: { blur: gate.schema, submit: gate.schema }, warning: twoChecks ? { blur: warning.schema } : {}, onSubmit, onInvalid });

  return { instance, gate, warning, onSubmit, onInvalid, [Symbol.dispose]: () => instance.destroy() };
};

describe('validation lanes and races', () => {
  it('run again when its value changes during the run, and resolve for the new value', async () => {
    using subject = setup();
    const run = subject.instance.validation.run('email', { type: 'blur' });
    subject.instance.values.set('email', 'ada@example.com');
    subject.gate.release();
    const [valid] = await run;

    expect([valid, subject.instance.error.at('email').map(entry => entry.message)]).toEqual([false, ['Late']]);
  });

  it('give the result of the newer of two runs of one lane to both', async () => {
    using subject = setup();
    const older = subject.instance.validation.run('email', { type: 'blur' });
    const newer = subject.instance.validation.run('email', { type: 'blur' });
    subject.gate.release();
    const results = await Promise.all([older, newer]);

    expect(results.map(([valid]) => valid)).toEqual([false, false]);
  });

  it('end a run when the form resets during the run: it applies nothing and resolves not valid', async () => {
    using subject = setup();
    const run = subject.instance.validation.run('email', { type: 'blur' });
    subject.instance.reset.all();
    subject.gate.release();
    const [valid] = await run;

    expect([valid, subject.instance.error.at('email'), subject.instance.status.form.validating]).toEqual([false, [], false]);
  });

  it('end a run that waits for a newer run when the form resets: it does not run again', async () => {
    const [older, newer] = [deferred(issue), deferred(issue)];
    const queue = [older, newer];
    let started = 0;
    const instance = defineForm({ schema: schemaOf<Login>(), defaultValues: { email: '', password: '' } })
      .extend(standard)
      .create({ error: { blur: () => (queue[started++] ?? newer).schema } });
    const waiting = instance.validation.run('email', { type: 'blur' });
    const replacement = instance.validation.run('email', { type: 'blur' });
    older.release();
    await settled();
    instance.reset.all();
    newer.release();
    const results = await Promise.all([waiting, replacement]);

    expect([results.map(([valid]) => valid), started, instance.error.at('email')]).toEqual([[false, false], 2, []]);
    instance.destroy();
  });

  it('abort a submit when a value changes during its validation', async () => {
    using subject = setup();
    const submitting = subject.instance.submit.run();
    await settled();
    subject.instance.field('email').change('ada@example.com');
    subject.gate.release();
    await submitting;

    expect([subject.onSubmit.mock.calls.length, subject.onInvalid.mock.calls.length, subject.instance.status.form.submitting]).toEqual([0, 0, false]);
  });

  it('abort a submit when the form resets during its validation, and keep the reset status', async () => {
    using subject = setup();
    const submitting = subject.instance.submit.run();
    await settled();
    subject.instance.reset.all();
    subject.gate.release();
    await submitting;

    expect([subject.onInvalid.mock.calls.length, subject.instance.status.form]).toEqual([
      0,
      expect.objectContaining({ submitting: false, submits: 0, successful: null }),
    ]);
  });

  it('stay validating while runs of two checks are pending, until the last one settles', async () => {
    using subject = setup({ twoChecks: true });
    subject.instance.field('email').blur();
    await settled();
    subject.gate.release();
    await settled();
    const oneLeft = subject.instance.status.form.validating;
    subject.warning.release();
    await settled();

    expect([oneLeft, subject.instance.status.form.validating, subject.instance.warning.at('email').length]).toEqual([true, false, 1]);
  });
});
