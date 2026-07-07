// Drives the D words web app end-to-end: fill task -> Build it -> skip
// clarify -> result screen -> "I'm happy with this" -> cycle every
// destination radio, capturing both the pre-click and post-click
// confirmation strings. Takes a screenshot of the result screen.
//
// Usage:
//   node driver.mjs [baseUrl]
// Defaults to http://localhost:3457 (the port this skill's server
// section starts the app on). Assumes the server is already running.

import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const baseUrl = process.argv[2] || 'http://localhost:3457';
const screenshotPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'screenshot.png');
const MODELS = ['gemini', 'deepseek', 'mistral', 'chatgpt', 'claude'];

async function skipToResult(page) {
  await page.fill('#rawInput', 'Write a refund policy for my online shop, friendly but firm, one page max.');
  await page.click('#generateBtn');
  await page.waitForFunction(() => {
    const clarify = document.getElementById('step-clarify');
    const result = document.getElementById('step-result');
    return !clarify.hidden || !result.hidden;
  }, { timeout: 15000 });
  const clarifyHidden = await page.$eval('#step-clarify', (el) => el.hidden);
  if (!clarifyHidden) {
    await page.click('#clarifySkipBtn');
    await page.waitForFunction(() => !document.getElementById('step-result').hidden, { timeout: 15000 });
  }
  await page.click('#happyBtn');
  await page.waitForSelector('#dialRow:not([hidden])');
}

async function main() {
  const errors = [];
  const browser = await chromium.launch();

  // Pass 1: cycle destinations, read the pre-click ("initial") message
  // for each, and grab the result-screen screenshot on the last one.
  const initialPage = await browser.newPage();
  initialPage.on('pageerror', (err) => errors.push(String(err)));
  await initialPage.goto(baseUrl);
  await skipToResult(initialPage);

  const initialMessages = {};
  for (const model of MODELS) {
    await initialPage.check(`input[name="targetModel"][value="${model}"]`);
    await initialPage.waitForSelector('#sendConfirmation:not([hidden])');
    initialMessages[model] = await initialPage.$eval('#sendConfirmation', (el) => el.textContent);
  }
  await initialPage.screenshot({ path: screenshotPath, fullPage: true });

  // Pass 2: fresh page, stub window.open so clicking "Open ... now"
  // doesn't spawn a real tab, then read the post-click confirmation.
  const clickPage = await browser.newPage();
  clickPage.on('pageerror', (err) => errors.push(String(err)));
  await clickPage.goto(baseUrl);
  await clickPage.evaluate(() => { window.open = () => ({ closed: true }); });
  await skipToResult(clickPage);

  const confirmMessages = {};
  for (const model of MODELS) {
    await clickPage.check(`input[name="targetModel"][value="${model}"]`);
    await clickPage.waitForSelector('#openDestinationBtn:not([hidden])');
    await clickPage.click('#openDestinationBtn');
    confirmMessages[model] = await clickPage.$eval('#sendConfirmation', (el) => el.textContent);
  }

  await browser.close();

  console.log(JSON.stringify({ initialMessages, confirmMessages, screenshot: screenshotPath, errors }, null, 2));

  if (errors.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
