import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.env.QUIZLAND_URL || 'http://127.0.0.1:4173/quiz-land/demo/');
const fromApi = name => JSON.parse(readFileSync(new URL('../src/shared/api/' + name + '.json', import.meta.url)));
const seeds = fromApi('demo-quizzes').quizzes;
const trivia = seeds.find(q => q.slug === 'logic-sprint');
const scale = seeds.find(q => q.slug === 'q-weekend-switch');
const temperament = fromApi('demo-temperament');
const joke = fromApi('demo-joke-iq');
const browser = await chromium.launch();
const tmp = mkdtempSync(join(tmpdir(), 'quizland-export-'));
try {
  for (const [idx, bank] of [trivia, scale, temperament, joke].entries()) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
    const faults = [];
    page.on('pageerror', error => faults.push(error.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (!/^https?:/.test(url.protocol) || url.origin === base.origin && !/\/api(?:\/|$)/.test(url.pathname)) return route.continue();
      faults.push('Unexpected network ' + url.href); return route.abort();
    });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => Boolean(window.__testNativeShare) });
      Object.defineProperty(navigator, 'share', { configurable: true, value: data => {
        window.__sharedFile = { name: data.files[0].name, type: data.files[0].type, active: navigator.userActivation.isActive };
        return Promise.reject(new DOMException('Canceled', 'AbortError'));
      } });
    });
    await page.goto(new URL('#/quiz/' + bank.slug, base).href);
    const start = page.getByRole('button', { name: 'Начать', exact: true });
    await start.click();
    for (const question of bank.questions) {
      await page.getByText(question.prompt, { exact: true }).waitFor();
      await page.getByRole('button', { name: question.options[0].text, exact: true }).click();
    }
    await page.waitForURL(/#\/completed\//);
    const imageButton = page.getByRole('button', { name: 'Картинка PNG', exact: true });
    const pdfButton = page.getByRole('button', { name: 'Сохранить PDF', exact: true });
    await page.getByText('Поделиться результатом', { exact: true }).waitFor();
    const [imageDownload] = await Promise.all([page.waitForEvent('download'), imageButton.click()]);
    assert.equal(imageDownload.suggestedFilename(), 'quizland-result.png');
    const png = readFileSync(await imageDownload.path());
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1350);
    assert.ok(png.length > 40000, 'card is visually nontrivial');
    const [pdfDownload] = await Promise.all([page.waitForEvent('download'), pdfButton.click()]);
    assert.equal(pdfDownload.suggestedFilename(), 'quizland-result.pdf');
    const pdfFile = join(tmp, 'card-' + idx + '.pdf');
    await pdfDownload.saveAs(pdfFile);
    const pdf = readFileSync(pdfFile);
    assert.equal(pdf.subarray(0, 8).toString(), '%PDF-1.4');
    const rendered = execFileSync('pdftoppm', ['-singlefile', '-scale-to', '430', pdfFile]);
    assert.equal(rendered.subarray(0, 2).toString(), 'P6');
    assert.ok(rendered.subarray(32).some(byte => byte < 50), 'PDF really renders the dark result graphic');
    if (idx === 0) {
      let downloads = 0;
      page.on('download', () => downloads++);
      await page.evaluate(() => { window.__testNativeShare = true; });
      await imageButton.click();
      const file = await page.evaluate(() => window.__sharedFile);
      assert.deepEqual(file, { name: 'quizland-result.png', type: 'image/png', active: true });
      assert.equal(downloads, 0, 'share cancel never falls back to a download');
    }
    if (idx === 3 && process.env.RUNNER_TEMP) {
      await imageDownload.saveAs(join(process.env.RUNNER_TEMP, 'quizland-result-card.png'));
      await pdfDownload.saveAs(join(process.env.RUNNER_TEMP, 'quizland-result-card.pdf'));
    }
    assert.deepEqual(faults, []);
    await page.close();
  }
  console.log('Verified real PNG and rendered PDF for all four result types; native file share activation and no network.');
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}
