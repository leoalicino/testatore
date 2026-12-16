import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TILES_PER_IMAGE = 6;
const PAGE_WIDTH = 2430;
const SCALE = 0.5;
const MAX_TILE_HEIGHT = 720;

const pngSize = file => {
  const header = fs.readFileSync(file).subarray(0, 24);
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
};

function tileHtml({ title, file }) {
  const { width, height } = pngSize(file);
  const cropped = height * SCALE > MAX_TILE_HEIGHT ? ' · CONTINUA, apri il passo' : '';
  return `<figure style="width:${Math.round(width * SCALE)}px"><figcaption>${title}${cropped}</figcaption><div><img src="${pathToFileURL(file)}"></div></figure>`;
}

const pageHtml = tiles => `<html><body><style>
  body{margin:0;padding:6px;background:#888;font:600 17px system-ui;display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}
  figure{margin:0;background:#fff}figcaption{padding:3px 6px}div{max-height:${MAX_TILE_HEIGHT}px;overflow:hidden}img{width:100%;display:block}
  </style>${tiles.map(tileHtml).join('')}</body></html>`;

export async function buildOverviews(browser, tiles, out) {
  const page = await browser.newPage({ viewport: { width: PAGE_WIDTH, height: 400 } });
  const overviews = [];
  for (let start = 0; start < tiles.length; start += TILES_PER_IMAGE) {
    const name = path.join(out, `panoramica-${overviews.length + 1}`);
    fs.writeFileSync(`${name}.html`, pageHtml(tiles.slice(start, start + TILES_PER_IMAGE)));
    await page.goto(pathToFileURL(`${name}.html`).href);
    await page.screenshot({ path: `${name}.png`, fullPage: true });
    fs.rmSync(`${name}.html`);
    overviews.push(`${name}.png`);
  }
  await page.close();
  return overviews;
}
