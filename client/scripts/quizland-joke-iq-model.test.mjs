import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { scoreJokeIq } from '../src/shared/api/demo-joke-iq-model.ts';

const bank = JSON.parse(readFileSync(new URL('../src/shared/api/demo-joke-iq.json', import.meta.url), 'utf8'));
const answer = (q, pick) => ({ questionId: q.id, submittedOptionIds: [pick.id] });
const answers = (n) => bank.questions.map((q, i) => answer(q, q.options.find(o => o.correct === (i < n))));

test('eight unique, equally placed answer keys and explanations', () => {
  assert.equal(bank.questions.length, 8);
  assert.equal(new Set(bank.questions.map(q => q.id)).size, 8);
  const positions = [0,0,0,0];
  for (const q of bank.questions) {
    assert.equal(q.options.length, 4);
    assert.equal(q.options.filter(o => o.correct).length, 1);
    assert.equal(new Set(q.options.map(o => o.text)).size, 4);
    assert.ok(q.rationale);
    positions[q.options.findIndex(o => o.correct)]++;
  }
  assert.deepEqual(positions,[2,2,2,2]);
});

test('every attainable result 60–180 has one tier, art and no private answers in share', () => {
  for (let n = 0; n <= 8; n++) {
    const out = scoreJokeIq(bank, answers(n));
    assert.equal(out.correct, n);
    assert.equal(out.points, 60 + 15*n);
    const matches = bank.tiers.filter(tier => n >= tier.lo && n <= tier.hi);
    assert.equal(matches.length, 1);
    assert.equal(out.title, matches[0].title);
    assert.equal(out.art, 'demo-covers/joke-iq/r' + (bank.tiers.indexOf(matches[0]) + 1) + '.webp');
    assert.equal(out.breakdown.filter(row => row.rationale).length, 8);
    assert.ok(out.share.includes('игровых баллов'));
    assert.ok(out.share.includes('не IQ'));
    assert.ok(!out.share.includes(out.breakdown[0].choice));
  }
});

test('missing, duplicate, extra and multi-select answers cannot complete', () => {
  const all = answers(8);
  assert.throws(() => scoreJokeIq(bank, all.slice(1)));
  assert.throws(() => scoreJokeIq(bank, [all[0],...all.slice(0,-1)]));
  assert.throws(() => scoreJokeIq(bank, [...all, { questionId: 'q404', submittedOptionIds: ['404'] }]));
  assert.throws(() => scoreJokeIq(bank, [{ ...all[0], submittedOptionIds: Array(2).fill(all[0].submittedOptionIds[0]) },...all.slice(1)]));
});
