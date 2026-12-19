import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const bank = JSON.parse(readFileSync(new URL('../src/shared/api/demo-joke-iq.json', import.meta.url), 'utf8'));
const base = new URL(process.env.QUIZLAND_URL || 'http://127.0.0.1:4173/quiz-land/demo/');
if (!base.pathname.endsWith('/')) throw new Error('QUIZLAND_URL must end with a slash');
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {});
try {
  for (const [n, tier] of [[0, 0], [4, 1], [6, 2], [8, 3]]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin === base.origin && !/\/api(?:\/|$)/.test(u.pathname)) return route.continue();
      failures.push(`Unexpected request to ${u.origin}${u.pathname}`);
      return route.abort();
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: async value => { window.__shareValue = value; } });
    });
    if (!n) {
      for (const file of ['cover', ...bank.questions.map((_,i) => 'q' + (i + 1)), 'r1','r2','r3','r4']) {
        const response = await page.request.get(new URL('demo-covers/joke-iq/' + file + '.webp', base).toString());
        assert.equal(response.ok(), true, file);
        const bytes = await response.body();
        assert.equal(bytes.subarray(0,4).toString(),'RIFF');
        assert.equal(bytes.subarray(8,12).toString(),'WEBP');
      }
    }
    await page.goto(new URL('#/quiz/' + bank.slug, base).toString());
    await page.getByText(bank.title, { exact: true }).first().waitFor();
    await page.locator('img[src$="/joke-iq/cover.webp"]').evaluate(img => img.decode());
    await page.getByRole('button', { name: 'Начать', exact: true }).click();
    for (const [i,q] of bank.questions.entries()) {
      await page.getByText(q.prompt, { exact: true }).waitFor();
      if (n === 0) {
        const art = page.locator('img[src$="/joke-iq/q' + (i + 1) + '.webp"]');
        await art.evaluate(img => img.decode());
        assert.equal(await art.getAttribute('alt'), '');
      }
      const pick = q.options.find(o => o.correct === (i < n));
      await page.getByRole('button', { name: pick.text, exact: true }).click();
    }
    const result = page.getByTestId('joke-iq-result');
    await result.getByRole('heading', { name: bank.tiers[tier].title, exact: true }).waitFor();
    assert.equal(await result.getByTestId('joke-iq-score').textContent(), 'Абсурдометр: ' + (60+15*n) + ' игровых баллов');
    await result.getByText(bank.disclaimer, { exact: true }).waitFor();
    await result.locator('img[src$="/joke-iq/r' + (tier+1) + '.webp"]').evaluate(img => img.decode());
    await result.getByText('Разобрать все восемь задач', { exact: true }).click();
    assert.equal(await result.locator('details li').count(), 8);
    assert.equal(await result.getByText(bank.questions[0].rationale, { exact: true }).count(), 1);
    await result.getByRole('button', { name: 'Поделиться результатом', exact: true }).click();
    const share = await page.evaluate(() => window.__shareValue);
    assert.equal(share.url, 'https://t.me/simple_quizz_bot/app?startapp=ql_demo_quiz_' + bank.slug);
    if (!n) {
      await page.evaluate(() => {
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.__clipboard = value; } } });
      });
      page.once('dialog', dialog => dialog.accept());
      await result.getByRole('button', { name: 'Поделиться результатом', exact: true }).click();
      const copied = await page.evaluate(() => window.__clipboard);
      assert.equal(copied.split('\n').at(-1), share.url);
      assert.doesNotMatch(copied, /completed\/|submittedOption|telegram_id/);
    }
    assert.match(share.text, /игровых баллов/);
    assert.match(share.text, /не IQ/);
    assert.deepEqual(failures, []);
    await page.close();
  }
  console.log('All four joke-IQ result tiers, 13 WebP illustrations, scoring, reasons and explicit private-by-default share verified.');
} finally {
  await browser.close();
}
