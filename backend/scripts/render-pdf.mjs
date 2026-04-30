#!/usr/bin/env node
/**
 * Stdin → HTML, stdout → PDF bytes.
 *
 * Spawned as a one-shot child process by the main backend so puppeteer's
 * heavy import / Chromium launch never blocks the Express event loop, and so
 * tsx's watch mode doesn't have to deal with the puppeteer module graph.
 *
 * Usage:  node render-pdf.mjs < input.html > output.pdf
 */
import puppeteer from 'puppeteer';
import { readFileSync } from 'node:fs';

async function main() {
  const html = readFileSync(0, 'utf8'); // 0 = stdin
  if (!html.trim()) {
    process.stderr.write('render-pdf: empty stdin\n');
    process.exit(2);
  }
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load', timeout: 15_000 });
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '18mm', bottom: '18mm', left: '15mm', right: '15mm' },
    });
    process.stdout.write(pdf);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  process.stderr.write(`render-pdf failed: ${err?.message ?? err}\n`);
  process.exit(1);
});
