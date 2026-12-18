import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const load = (name, lang = 'ru') => JSON.parse(readFileSync(
  new URL('../src/shared/api/' + name + (lang === 'ru' ? '' : '.' + lang) + '.json', import.meta.url), 'utf8',
));
const localeUi = lang => JSON.parse(readFileSync(new URL('../public/locales/' + lang + '.json', import.meta.url), 'utf8'));
const translated = new Set(['title','subtitle','intro','description','category','prompt','text','explanation','reason',
  'scene','rationale','use','classic','signal','strength','hint','disclaimer','rule','singleWhy','tieWhy','threeWay','fourWay','single','mixed']);
const placeholders = string => (string.match(/\{[a-z]+\}/gi) ?? []).sort();
const compare = (original, candidate, lang, path = []) => {
  const key = path.at(-1);
  if (key === 'locale') { assert.equal(candidate, lang); return; }
  if (Array.isArray(original)) {
    assert.ok(Array.isArray(candidate), path.join('.'));
    assert.equal(candidate.length, original.length, path.join('.'));
    original.forEach((value, i) => compare(value, candidate[i], lang, [...path, i]));
  } else if (original && typeof original === 'object') {
    assert.deepEqual(Object.keys(candidate).sort(), Object.keys(original).sort(), path.join('.'));
    for (const [field, value] of Object.entries(original)) compare(value, candidate[field], lang, [...path,field]);
  } else if (typeof original === 'string' && translated.has(key) && !(key === 'category' && path.includes('options'))) {
    assert.equal(typeof candidate, 'string', path.join('.'));
    assert.ok(candidate.trim(), path.join('.'));
    assert.doesNotMatch(candidate, /[А-Яа-яЁё]/u, path.join('.'));
    assert.deepEqual(placeholders(candidate), placeholders(original), path.join('.'));
    assert.doesNotMatch(candidate, /<\/?[a-z][^>]*>/iu, path.join('.'));
  } else assert.equal(candidate, original, path.join('.'));
};

for (const lang of ['en', 'vi']) {
  test(lang + ': 22 quizzes, 136 translated questions; scoring, route IDs and image slots unchanged', () => {
    for (const bank of ['demo-quizzes','demo-joke-iq','demo-temperament']) compare(load(bank), load(bank, lang), lang);
    const banks = [load('demo-quizzes', lang), load('demo-joke-iq', lang), load('demo-temperament', lang)];
    assert.equal(banks[0].quizzes.length, 20);
    assert.equal([...banks[0].quizzes, ...banks.slice(1)].reduce((sum, q) => sum + q.questions.length, 0), 136);
    for (const group of ['language','quizUi','resultExport']) assert.deepEqual(
      Object.keys(localeUi(lang)[group]).sort(), Object.keys(localeUi('ru')[group]).sort(),
    );
  });
}
