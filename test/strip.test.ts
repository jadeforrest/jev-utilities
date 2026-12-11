import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stripInvisible } from '../src/vendor/strip-invisible';
import { stripState, StateKeyCollisionError } from '../src/strip';
import { JevClient, JevChoiceQuestion } from '../src/client';
import { categorize, QUESTION_KEY, CategorySpec } from '../src/categorize';
import { scriptedFetch, noSleep } from './helpers';

const ZW = '​';
const question: JevChoiceQuestion = { type: 'choice', instructions: 'Which?', criteria: { work: 'w', personal: 'p' } };
const ok = {
  answers: { label: { type: 'choice', choice: 'work', probabilities: { work: 0.9 }, confidence: 0.8 } },
  usage: { input_tokens: 1, output_tokens: 1 },
};

const fixtures: { input: string; cleaned: string }[] = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'fixtures', 'strip_invisible.json'), 'utf8')
);

test('vendored stripInvisible passes every shared quarantine fixture', () => {
  assert.ok(fixtures.length > 0);
  for (const f of fixtures) assert.equal(stripInvisible(f.input), f.cleaned);
});

test('vendored files name their quarantine source commit', () => {
  const commit = '13754ae7b6d0d5c720c6d045421e21eef9ed7609';
  assert.match(fs.readFileSync(path.join(__dirname, '..', 'src', 'vendor', 'strip-invisible.ts'), 'utf8').split('\n').slice(0, 3).join('\n'), new RegExp(commit)); // Stryker may prepend a `// @ts-nocheck` line
  assert.match(fs.readFileSync(path.join(__dirname, 'fixtures', 'strip_invisible.SOURCE.txt'), 'utf8'), new RegExp(commit));
});

test('stripState: top-level string, nested values, array items and keys', () => {
  assert.equal(stripState(`a${ZW}b`), 'ab');
  assert.deepEqual(stripState({ [`k${ZW}`]: [`x${ZW}`, { [`${ZW}n`]: `v${ZW}` }], n: 1 }), { k: ['x', { n: 'v' }], n: 1 });
});

test('stripState: non-string scalars pass through', () => {
  assert.equal(stripState(5), 5);
  assert.equal(stripState(null), null);
  assert.equal(stripState(true), true);
  assert.equal(stripState(undefined), undefined);
});

test('stripState: JSON form (Date, undefined, toJSON, functions)', () => {
  const d = new Date(0);
  const state = { d, u: undefined, f: () => 1, t: { toJSON: () => `a${ZW}b` }, arr: [undefined, 1] };
  assert.deepEqual(stripState(state), { d: d.toISOString(), t: 'ab', arr: [null, 1] });
});

test('stripState: circular state still throws TypeError', () => {
  const a: Record<string, unknown> = {};
  a.self = a;
  assert.throws(() => stripState(a), TypeError);
});

test('stripState does not mutate its input', () => {
  const state = { [`k${ZW}`]: [`x${ZW}`], n: { m: `y${ZW}` } };
  const copy = structuredClone(state);
  stripState(state);
  assert.deepEqual(state, copy);
});

test('stripState: a __proto__ key stays an ordinary own property', () => {
  const out = stripState(JSON.parse('{"__proto__": {"x": 1}, "a": 2}')) as Record<string, unknown>;
  assert.deepEqual(Object.keys(out), ['__proto__', 'a']);
  assert.equal(Object.getPrototypeOf(out), Object.prototype);
  assert.equal(Object.prototype.hasOwnProperty.call(out, '__proto__'), true);
  assert.equal((out as { x?: number }).x, undefined);
});

test('stripState: colliding keys throw StateKeyCollisionError with no key or value text', () => {
  const state = JSON.parse(`{"secretkey": "secretvalue", "secret${ZW}key": "other"}`);
  assert.throws(
    () => stripState(state),
    (err: unknown) => {
      assert.ok(err instanceof StateKeyCollisionError);
      assert.equal(err.name, 'StateKeyCollisionError');
      assert.doesNotMatch(err.message, /secret|other/);
      return true;
    }
  );
  assert.throws(() => stripState([{ a: 1, [`a${ZW}`]: 2 }]), StateKeyCollisionError);
});

test('stripState: distinct keys that stay distinct are fine', () => {
  assert.deepEqual(stripState({ a: 1, b: 2 }), { a: 1, b: 2 });
});

test('client: invisible characters are removed from the request body', async () => {
  const { fetch, calls } = scriptedFetch([{ status: 200, body: ok }]);
  const client = new JevClient('k', { fetch, sleep: noSleep });
  await client.systemOne({ state: `he${ZW}llo`, questions: { label: question } });
  assert.equal(JSON.parse(calls[0].init.body).state, 'hello');
  await client.systemOne({ state: { [`su${ZW}bj`]: `a${ZW}b`, list: [`x${ZW}`, 2] }, questions: { label: question } });
  assert.deepEqual(JSON.parse(calls[1].init.body).state, { subj: 'ab', list: ['x', 2] });
});

test('client: the caller\'s state is unchanged after systemOne', async () => {
  const { fetch } = scriptedFetch([{ status: 200, body: ok }]);
  const state = { [`k${ZW}`]: `v${ZW}`, list: [`x${ZW}`] };
  const copy = structuredClone(state);
  await new JevClient('k', { fetch, sleep: noSleep }).systemOne({ state, questions: { label: question } });
  assert.deepEqual(state, copy);
});

test('client: a clean state gives the body JSON.stringify gave before', async () => {
  const { fetch, calls } = scriptedFetch([{ status: 200, body: ok }]);
  const state = { when: new Date(1700000000000), n: 1.5, big: -3, yes: true, no: false, nothing: null, gone: undefined, s: 'plain é 日本' };
  await new JevClient('k', { fetch, sleep: noSleep }).systemOne({ state, questions: { label: question } });
  assert.equal(calls[0].init.body, JSON.stringify({ state, model: 'jev-latest', questions: { label: question } }));
});

test('client: a __proto__ key reaches the body as an ordinary key', async () => {
  const { fetch, calls } = scriptedFetch([{ status: 200, body: ok }]);
  const state = JSON.parse('{"__proto__": {"x": 1}, "a": 1}');
  await new JevClient('k', { fetch, sleep: noSleep }).systemOne({ state, questions: { label: question } });
  assert.match(calls[0].init.body, /"state":\{"__proto__":\{"x":1\},"a":1\}/);
});

test('client: colliding keys throw before any fetch', async () => {
  const { fetch, calls } = scriptedFetch([{ status: 200, body: ok }]);
  const state = JSON.parse(`{"k": 1, "k${ZW}": 2}`);
  await assert.rejects(
    new JevClient('k', { fetch, sleep: noSleep }).systemOne({ state, questions: { label: question } }),
    (err: unknown) => err instanceof StateKeyCollisionError && err.message === new StateKeyCollisionError().message
  );
  assert.equal(calls.length, 0);
});

test('client: a state of only invisible characters is sent as an empty string', async () => {
  const { fetch, calls } = scriptedFetch([{ status: 200, body: ok }]);
  await new JevClient('k', { fetch, sleep: noSleep }).systemOne({ state: `${ZW}‮﻿`, questions: { label: question } });
  assert.equal(JSON.parse(calls[0].init.body).state, '');
});

test('client: a retried request sends the same stripped body', async () => {
  const { fetch, calls } = scriptedFetch([{ status: 429, body: 'slow' }, { status: 200, body: ok }]);
  await new JevClient('k', { fetch, sleep: noSleep }).systemOne({ state: { a: `b${ZW}c` }, questions: { label: question } });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].init.body, calls[1].init.body);
  assert.deepEqual(JSON.parse(calls[1].init.body).state, { a: 'bc' });
});

test('categorize: an item with colliding keys fails and the others succeed', async () => {
  const spec: CategorySpec = { question: 'Which?', categories: { work: 'w', personal: 'p' } };
  const { fetch, calls } = scriptedFetch([{
    status: 200,
    body: { answers: { [QUESTION_KEY]: { type: 'choice', choice: 'work', probabilities: { work: 0.9 }, confidence: 0.9 } }, usage: { input_tokens: 1, output_tokens: 0 } },
  }]);
  const client = new JevClient('k', { fetch, sleep: noSleep });
  const items = [
    { id: 1, state: `one${ZW}` },
    { id: 2, state: JSON.parse(`{"k": 1, "k${ZW}": 2}`) },
    { id: 3, state: 'three' },
  ];
  const { results } = await categorize(client, spec, items);
  assert.equal(results[0].label, 'work');
  assert.equal(results[2].label, 'work');
  assert.equal(results[1].label, null);
  assert.equal(results[1].needsReview, true);
  assert.match(results[1].error ?? '', /identical/);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map((c) => JSON.parse(c.init.body).state).sort(), ['one', 'three']);
});
