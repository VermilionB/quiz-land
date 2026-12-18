import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const origin = process.env.QUIZLAND_TEST_ORIGIN || 'http://127.0.0.1:4173';
const app = origin + '/quiz-land/demo/';
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
const read = (name, lang) => JSON.parse(readFileSync(new URL('../src/shared/api/' + name + (lang === 'ru' ? '' : '.' + lang) + '.json', import.meta.url), 'utf8'));
const tr = lang => JSON.parse(readFileSync(new URL('../public/locales/' + lang + '.json', import.meta.url), 'utf8'));
const errors = [];
const network = [];
const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
page.setDefaultTimeout(7000);
page.on('pageerror', e => errors.push(e.message));
await page.route('**/*', route => {
  const url = new URL(route.request().url());
  if (url.origin === origin && !/\/api(?:\/|$)/.test(url.pathname)) return route.continue();
  network.push(url.origin + url.pathname);
  return route.abort();
});
await page.addInitScript(() => {
  Object.defineProperty(navigator, 'share', { configurable: true, value: async args => { window.sharePayload = args; } });
});
const language = page.locator('select').filter({ has: page.locator('option[value="vi"]') });
try {
  for (const lang of ['vi', 'en', 'ru']) {
    await page.goto(app + '#/profile');
    await language.waitFor();
    assert.equal(await language.count(), 1, 'Expected one language selector in the profile');
    await language.selectOption(lang);
    await page.waitForFunction(lang => document.documentElement.lang === lang, lang);
    const ui = tr(lang);
    await page.goto(app + '#/');
    await page.getByText(ui.quizUi.demoBadge, { exact: true }).waitFor();
    assert.equal(await language.count(), 0, 'The language selector must not be on the home screen');
    await page.goto(app + '#/quizzes');
    await page.getByText(ui.quizzes_page.title, { exact: true }).waitFor();
    assert.equal(await language.count(), 0, 'The language selector must not be in the catalog');
    const quizzes = read('demo-quizzes', lang).quizzes;
    const iq = read('demo-joke-iq', lang);
    const profile = read('demo-temperament', lang);
    for (const quiz of [...quizzes, iq, profile]) {
      await page.goto(app + '#/quiz/' + quiz.slug);
      await page.getByText(quiz.title, { exact: true }).first().waitFor();
      await page.getByRole('button', { name: ui.quizUi.start, exact: true }).waitFor();
      assert.equal(await language.count(), 0, 'The language selector must not be on a quiz intro');
    }
    if (lang !== 'ru') {
      for (const quiz of [quizzes[0], quizzes.find(q => q.type === 'assessment'), iq, profile]) {
        await page.goto(app + '#/quiz/' + quiz.slug);
        await page.getByRole('button', { name: ui.quizUi.start, exact: true }).click();
        for (const [i, q] of quiz.questions.entries()) {
          await page.getByText(q.prompt, { exact: true }).waitFor();
          let choice = q.options.find(o => o.correct ?? o.points === 1) || q.options[0];
          if (quiz === profile) choice = q.options.find(o => o.category === ['spark','engine','anchor','radar'][i % 4]);
          await page.getByRole('button', { name: choice.text, exact: true }).click();
        }
        await page.waitForURL(/#\/completed\//);
        if (quiz === iq) await page.getByTestId('joke-iq-score').getByText(ui.quizUi.absurdScore.replace('{{points}}','180')).waitFor();
        else if (quiz === profile) await page.getByRole('heading', { name: ui.quizUi.mixedResult, exact: true }).waitFor();
        else await page.getByText(ui.quizUi.result, { exact: true }).waitFor();
        await page.getByRole('button', { name: ui.resultExport.pdf, exact: true }).waitFor();
        await page.getByRole('button', { name: ui.quizUi.shareResult, exact: true }).click();
        const share = await page.evaluate(() => window.sharePayload);
        assert.equal(share.url, 'https://t.me/simple_quizz_bot/app?startapp=ql_demo_quiz_' + quiz.slug);
        assert.doesNotMatch(share.text, /[А-Яа-яЁё]/u);
      }
      // The catalog remains in the selected language, including after reload.
      await page.goto(app + '#/quizzes');
      await page.getByText(ui.quizzes_page.title, { exact: true }).waitFor();
      await page.getByText(iq.title, { exact: true }).first().waitFor();
      await page.reload();
      await page.getByText(iq.title, { exact: true }).first().waitFor();
    }
  }
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log('Verified 66 localized quiz intros, 8 complete localized sessions, profile-only selection, persistence and Telegram shares.');
} finally { await browser.close(); }
