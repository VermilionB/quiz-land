import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = new URL(process.env.QUIZLAND_URL || 'http://127.0.0.1:4173/quiz-land/demo/');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
  const faults = [];
  page.on('pageerror', err => faults.push(err.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === base.origin && !/\/api(?:\/|$)/.test(url.pathname)) return route.continue();
    faults.push('Unexpected network: ' + url.href);
    return route.abort();
  });
  await page.addInitScript(() => localStorage.setItem('show-intro', 'false'));
  await page.goto(new URL('#/quizzes', base).href);
  const trigger = page.getByRole('button', { name: 'Фильтры', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Фильтры', exact: true });
  await dialog.waitFor();
  assert.equal(await dialog.getAttribute('aria-modal'), 'true');
  assert.equal(await dialog.getByRole('button', { name: 'Закрыть', exact: true }).isVisible(), true);
  for (const key of ['Tab', 'Shift+Tab', 'Shift+Tab', 'Tab']) {
    await page.keyboard.press(key);
    assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true, 'focus stays in the sheet');
  }
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await trigger.evaluate(el => document.activeElement === el), true, 'focus restored to filter trigger');
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
  await trigger.click();
  const count = (s) => page.getByText(s, { exact: true }).waitFor();
  const topic = (s) => page.getByRole('button', { name: s, exact: true });
  const format = (s) => page.getByRole('radio', { name: s, exact: true });
  const apply = page.getByRole('button', { name: 'Показать тесты', exact: true });
  await count('Найдено 22 теста');
  assert.equal(await page.getByRole('searchbox').count(), 0);
  assert.equal(await page.getByRole('textbox').count(), 0);
  await topic('Страны и путешествия').click();
  await count('Найдено 4 теста');
  await topic('Логика и числа').click();
  await count('Найдено 8 тестов');
  await format('Викторины').check();
  await count('Найдено 6 тестов');
  assert.equal(await format('Все').isChecked(), false);
  if (process.env.RUNNER_TEMP) await page.screenshot({ path: process.env.RUNNER_TEMP + '/quizland-demo-filters.png' });
  await apply.click();
  await page.getByRole('button', { name: 'Фильтры · 3', exact: true }).waitFor();
  await page.getByText('Вьетнам за шесть вопросов', { exact: true }).waitFor();
  await page.getByText('Логика без калькулятора', { exact: true }).waitFor();
  assert.equal(await page.getByText('Цифровой здравый смысл', { exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Фильтры · 3', exact: true }).click();
  await count('Найдено 6 тестов');
  assert.equal(await topic('Логика и числа').getAttribute('aria-pressed'), 'true');
  await topic('Логика и числа').click();
  await format('Тесты-профили').check();
  await count('Найдено 0 тестов');
  await apply.click();
  await page.getByText('Ничего не найдено', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Сбросить фильтры', exact: true }).click();
  await page.getByRole('button', { name: 'Фильтры', exact: true }).click();
  await count('Найдено 22 теста');
  await format('Балльные Q-тесты').check();
  await count('Найдено 8 тестов');
  await page.getByRole('button', { name: 'Сбросить', exact: true }).click();
  await count('Найдено 22 теста');
  assert.equal(await format('Все').isChecked(), true);
  await apply.click();
  assert.deepEqual(faults, []);
  console.log('Verified topics OR, format AND, counts, applied state, empty/reset, and mobile 320×568 without API access.');
} finally {
  await browser.close();
}
