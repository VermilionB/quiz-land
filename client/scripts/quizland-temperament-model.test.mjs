import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { scoreTemperament } from '../src/shared/api/demo-temperament-model.ts';

const data = JSON.parse(readFileSync(new URL('../src/shared/api/demo-temperament.json', import.meta.url), 'utf8'));
const ids = data.archetypes.map(item => item.id);
const answer = (q, cat) => ({
  questionId: q.id, submittedOptionIds: [q.options.find(option => option.category === cat).id],
});
const run = (map) => scoreTemperament(data, data.questions.map((q, i) => answer(q, map(i))));

test('4 pure profiles stay distinct with result art and vote explanations', () => {
  for (const id of ids) {
    const result = run(() => id);
    assert.equal(result.mixed, false);
    assert.deepEqual(result.leaders.map(x => x.id), [id]);
    assert.equal(result.leaders[0].votes, 8);
    assert.equal(result.evidence.length, 8);
    assert.equal(result.featured.length, 2);
    assert.ok(result.evidence.every(e => e.reason && e.category === id));
    assert.ok(!result.art.endsWith('/mixed.webp'));
    assert.ok(!result.share.includes(result.evidence[0].choice));
  }
});

test('ties keep both leaders and four-way tie does not default to first choice', () => {
  for (let a = 0; a < ids.length; a++) {
    for (let b = a + 1; b < ids.length; b++) {
      const result = run(i => i < 4 ? ids[a] : ids[b]);
      assert.deepEqual(result.leaders.map(x => x.id), [ids[a], ids[b]]);
      assert.deepEqual(result.leaders.map(x => x.votes), [4, 4]);
      assert.equal(result.featured.length, 2);
      assert.equal(result.art, 'demo-covers/temperament/mixed.webp');
      assert.ok(result.take);
    }
  }
  const all = run(i => ids[i % ids.length]);
  assert.deepEqual(all.leaders.map(x => x.id), ids);
  assert.deepEqual(all.counts.map(x => x.votes), [2, 2, 2, 2]);
  assert.equal(all.featured.length, 4);
});

test('invalid, multiple, duplicate and incomplete answers do not produce a result', () => {
  const good = data.questions.map(q => answer(q, ids[0]));
  assert.throws(() => scoreTemperament(data, good.slice(1)));
  assert.throws(() => scoreTemperament(data, [good[0], ...good.slice(0, -1)]));
  assert.throws(() => scoreTemperament(data, [{ ...good[0], submittedOptionIds: ['invalid'] }, ...good.slice(1)]));
  assert.throws(() => scoreTemperament(data, [{ ...good[0], submittedOptionIds: [good[0].submittedOptionIds[0], good[0].submittedOptionIds[0]] }, ...good.slice(1)]));
});

test('each of four modes appears twice in every answer position', () => {
  for (let i = 0; i < ids.length; i++) {
    for (const id of ids) assert.equal(data.questions.filter(q => q.options[i].category === id).length, 2);
  }
});
