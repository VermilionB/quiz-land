import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const data = JSON.parse(readFileSync(new URL('../src/shared/api/demo-temperament.json', import.meta.url), 'utf8'));
const base = new URL(process.env.QUIZLAND_URL || 'http://127.0.0.1:4173/quiz-land/demo/');
if (!base.pathname.endsWith('/')) throw new Error('QUIZLAND_URL must end with a slash');
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
  : {});
try {
  const cases = [
    { picks: () => 'spark', counts: [8, 0, 0, 0], title: 'Искра', art: 'sanguine' },
    { picks: () => 'engine', counts: [0, 8, 0, 0], title: 'Двигатель', art: 'choleric' },
    { picks: () => 'anchor', counts: [0, 0, 8, 0], title: 'Якорь', art: 'phlegmatic' },
    { picks: () => 'radar', counts: [0, 0, 0, 8], title: 'Радар', art: 'melancholic' },
    { picks: i => i < 4 ? 'spark' : 'engine', counts: [4, 4, 0, 0], title: 'Смешанный результат', art: 'mixed' },
    { picks: i => data.archetypes[i % 4].id, counts: [2, 2, 2, 2], title: 'Смешанный результат', art: 'mixed' },
  ];
  for (const [index, expected] of cases.entries()) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const requestedApi = /\/api(?:\/|$)/.test(url.pathname);
      if (url.origin === base.origin && !requestedApi) return route.continue();
      failures.push(`Unexpected request to ${url.origin}${url.pathname}`);
      return route.abort();
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: async value => { window.__shareValue = value; } });
    });
    if (index === 0) {
      await page.goto(new URL('#/quizzes', base).toString());
      await page.getByText(data.title, { exact: true }).first().waitFor();
      const authorAvatars = page.getByRole('img', { name: 'Quizland', exact: true });
      await authorAvatars.first().waitFor();
      assert.ok(await authorAvatars.count() >= 2);
      for (const avatar of [authorAvatars.first(), authorAvatars.nth(1)]) {
        const width = await avatar.evaluate(async img => { await img.decode(); return img.naturalWidth; });
        assert.equal(width, 192);
        assert.equal(await avatar.getAttribute('src'), new URL('quizland-avatar.webp', base).toString());
      }
      for (const name of ['cover', ...data.questions.map((_,i) => 'q' + (i + 1)),
        'sanguine', 'choleric', 'phlegmatic', 'melancholic', 'mixed']) {
        const response = await page.request.get(new URL('demo-covers/temperament/' + name + '.webp', base).toString());
        assert.equal(response.ok(), true, name);
        const image = await response.body();
        assert.equal(image.subarray(0, 4).toString(), 'RIFF');
        assert.equal(image.subarray(8, 12).toString(), 'WEBP');
      }
    }

    await page.goto(new URL('#/quiz/' + data.slug, base).toString());
    await page.getByText(data.title, { exact: true }).first().waitFor();
    if (index === 0) await page.locator('img[src$="/temperament/cover.webp"]').evaluate(img => img.decode());
    await page.getByRole('button', { name: 'Начать', exact: true }).click();
    for (let i = 0; i < data.questions.length; i++) {
      const q = data.questions[i];
      const choice = q.options.find(option => option.category === expected.picks(i));
      await page.getByText(q.prompt, { exact: true }).waitFor();
      if (index === 0) {
        const art = page.locator('img[src$="/temperament/q' + (i + 1) + '.webp"]');
        await art.evaluate(img => img.decode());
        assert.equal(await art.getAttribute('alt'), '');
      }
      await page.getByRole('button', { name: choice.text, exact: true }).click();
    }
    const result = page.getByTestId('temperament-result');
    await result.getByRole('heading', { name: expected.title, exact: true }).waitFor();
    await result.locator('img[src$="/temperament/' + expected.art + '.webp"]').evaluate(img => img.decode());
    const actual = await result.locator('dl[aria-label="Голоса по четырём режимам"] dd strong').allTextContents();
    assert.deepEqual(actual, expected.counts.map(votes => votes + ' из ' + data.questions.length));
    await result.getByText('Почему такой результат', { exact: true }).waitFor();
    await result.getByText('Какие ответы повлияли', { exact: true }).waitFor();
    await result.getByText('Разобрать все восемь ответов', { exact: true }).click();
    assert.equal(await result.locator('details').first().locator('li').count(), 8);
    await result.getByRole('button', { name: 'Поделиться результатом', exact: true }).click();
    const share = await page.evaluate(() => window.__shareValue);
    assert.equal(share.url, 'https://t.me/simple_quizz_bot/app?startapp=ql_demo_quiz_' + data.slug);
    assert.ok(share.text);
    assert.doesNotMatch(share.text, /из 8|submittedOption|results?\//i);
    assert.deepEqual(failures, []);
    await page.close();
  }
  console.log('Temperament mobile flow: cover, eight scenes, four pure profiles, tied profiles, reasons, private share, API blocked.');
} finally {
  await browser.close();
}
