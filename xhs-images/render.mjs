import { chromium } from 'playwright';
import { readdirSync } from 'fs';
import { resolve } from 'path';

const dir = new URL('.', import.meta.url).pathname;
const files = readdirSync(dir).filter(f => f.endsWith('.html') && f !== 'render.mjs');

const browser = await chromium.launch();
for (const file of files) {
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1080, height: 1440 });
  await page.goto(`file://${resolve(dir, file)}`);
  await page.waitForTimeout(500);
  const png = file.replace('.html', '.png');
  await page.screenshot({ path: resolve(dir, png) });
  console.log(`✓ ${png}`);
  await page.close();
}
await browser.close();
