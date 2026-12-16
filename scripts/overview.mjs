import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const PAGE_WIDTH = 2430;
const MAX_PAGE_HEIGHT = 1470;
const SCALE = 0.5;
const GAP = 8;
const CAPTION_HEIGHT = 36;
const MAX_IMAGE_HEIGHT = 700;

function measure({ device, step, file }) {
  const header = fs.readFileSync(file).subarray(0, 24);
  const fullHeight = Math.round(header.readUInt32BE(20) * SCALE);
  const imageHeight = Math.min(fullHeight, MAX_IMAGE_HEIGHT);
  return { device, step, file, width: Math.round(header.readUInt32BE(16) * SCALE), imageHeight, height: imageHeight + CAPTION_HEIGHT, cropped: fullHeight > MAX_IMAGE_HEIGHT };
}

function groupBy(items, size, limit) {
  const groups = [];
  let total = Infinity;
  for (const item of items) {
    if (total + size(item) + GAP > limit) {
      groups.push([]);
      total = GAP;
    }
    groups.at(-1).push(item);
    total += size(item) + GAP;
  }
  return groups;
}

const rowHeight = row => Math.max(...row.map(tile => tile.height));

const tileHtml = ({ device, step, file, width, imageHeight, cropped }) =>
  `<figure style="width:${width}px"><figcaption><b>${device}</b><br>${cropped ? 'CONTINUA · ' : ''}${step}</figcaption><div style="height:${imageHeight}px"><img src="${pathToFileURL(file)}"></div></figure>`;

const pageHtml = rows => `<html><body><style>
  body{margin:0;padding:0 0 ${GAP}px ${GAP}px;background:#888;font:13px/${CAPTION_HEIGHT / 2}px system-ui}
  section{display:flex;gap:${GAP}px;padding-top:${GAP}px;align-items:flex-start}
  figure{margin:0;background:#fff;flex:none}figcaption{height:${CAPTION_HEIGHT}px;white-space:nowrap;overflow:hidden}
  figure div{overflow:hidden}img{width:100%;display:block}
  </style>${rows.map(row => `<section>${row.map(tileHtml).join('')}</section>`).join('')}</body></html>`;

export async function buildOverviews(browser, tiles, out) {
  const rows = groupBy(tiles.map(measure), tile => tile.width, PAGE_WIDTH);
  const page = await browser.newPage({ viewport: { width: PAGE_WIDTH, height: 100 } });
  const overviews = [];
  for (const pageRows of groupBy(rows, rowHeight, MAX_PAGE_HEIGHT)) {
    const name = path.join(out, `panoramica-${overviews.length + 1}`);
    fs.writeFileSync(`${name}.html`, pageHtml(pageRows));
    await page.goto(pathToFileURL(`${name}.html`).href);
    await page.screenshot({ path: `${name}.png`, fullPage: true });
    fs.rmSync(`${name}.html`);
    overviews.push(`${name}.png`);
  }
  await page.close();
  return overviews;
}
