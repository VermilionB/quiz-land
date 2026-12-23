import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
const file = name => readFileSync(new URL('../src/shared/' + name, import.meta.url), 'utf8');
const botUsername = file('constants.ts').match(/VITE_TELEGRAM_BOT_USERNAME \|\| '([^']+)'/)?.[1] || 'simple_quizz_bot';
const endpoint = `t.me/${botUsername}/app`;
const code = ts.transpileModule(file('demo-links.ts').replace("import { APP_URL } from '@/shared/constants';", 'const APP_URL = ' + JSON.stringify(endpoint)), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { demoTelegramLink, demoRouteFromStart } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const prefix = 'https://t.me/simple_quizz_bot/app?startapp=';
test('22 published quiz links round-trip exactly', () => {
  const seeds = JSON.parse(file('api/demo-quizzes.json')).quizzes;
  const special = ['demo-temperament', 'demo-joke-iq'].map(name => JSON.parse(file('api/' + name + '.json')));
  for (const { slug } of [...seeds, ...special]) {
    const param = 'ql_demo_quiz_' + slug;
    assert.equal(demoTelegramLink(slug), prefix + param);
    assert.equal(demoRouteFromStart(param), '/quiz/' + slug);
  }
});
test('private ids and invalid namespaced params cannot leave catalog', () => {
  for (const slug of [undefined, 'local-123', 'session-123splitcompleted', 'https://example.org', '../quiz/logic-sprint', '/quiz/logic-sprint?secret=abc']) {
    assert.equal(demoTelegramLink(slug), prefix + 'ql_demo_catalog');
  }
  assert.equal(demoRouteFromStart('ql_demo_catalog'), '/quizzes');
  for (const malformed of ['ql_demo_quiz_local-123', 'ql_demo_quiz_../quiz/logic-sprint', 'ql_demo_quiz_logic-sprint?secret=abc']) {
    assert.equal(demoRouteFromStart(malformed), '/quizzes');
  }
  assert.equal(demoRouteFromStart('https://example.org'), undefined);
  assert.equal(demoRouteFromStart(undefined), undefined);
});
