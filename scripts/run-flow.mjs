import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { auditPage, auditFocus, auditHover } from './audit.mjs';
import { markElement } from './mark.mjs';
import { notesWithMeasures } from './plain-language.mjs';
import { summarize } from './summary.mjs';
import { createStrictExpect } from './strict-expect.mjs';
import { buildOverviews } from './overview.mjs';
import { hasUnverifiedMarks, saveVerifications } from './verifications.mjs';

const SKILL_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PLAYWRIGHT_HOMES = [process.env.TESTATORE_PLAYWRIGHT, SKILL_DIR, path.join(os.homedir(), '.claude/tools/playwright')].filter(Boolean);
const TOOLS = PLAYWRIGHT_HOMES.find(dir => fs.existsSync(path.join(dir, 'node_modules/@playwright/test')));
if (!TOOLS) {
  console.error(`Playwright non trovato. Installa con: cd ${SKILL_DIR} && npm install && npx playwright install chromium webkit`);
  process.exit(2);
}
const require = createRequire(path.join(TOOLS, 'package.json'));
const { chromium, webkit, firefox, devices, expect } = require('@playwright/test');

const DEVICES = {
  'mobile-webkit': { browser: webkit, options: { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, touch: true },
  'mobile-chromium': {
    browser: chromium,
    options: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices['Pixel 7'].userAgent },
    touch: true,
  },
  'tablet': { browser: webkit, options: { ...devices['iPad Mini'] }, touch: true },
  'tablet-landscape': { browser: webkit, options: { ...devices['iPad Mini landscape'] }, touch: true },
  'desktop': { browser: chromium, options: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, touch: false },
};
const ENGINES = { chromium, webkit, firefox };

function findDevice(name) {
  if (DEVICES[name]) return DEVICES[name];
  const descriptor = devices[name];
  if (!descriptor) return null;
  const { defaultBrowserType, ...options } = descriptor;
  return { browser: ENGINES[defaultBrowserType], options, touch: Boolean(options.hasTouch) };
}

const ACTION_TIMEOUT = 5000;
const NAVIGATION_TIMEOUT = 15000;
const NETWORK_IDLE_TIMEOUT = 2000;
const DEFAULT_DEVICES = ['mobile-webkit', 'mobile-chromium', 'tablet', 'desktop'];

function parseArgs(argv) {
  const args = { devices: DEFAULT_DEVICES, audit: true };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--strict') { args.strict = true; continue; }
    if (argv[i] === '--no-audit') { args.audit = false; continue; }
    const [key, inline] = argv[i].split('=');
    const value = inline ?? argv[++i];
    if (key === '--flow') args.flow = path.resolve(value);
    if (key === '--out') args.out = path.resolve(value);
    if (key === '--devices') args.devices = value.split(',').map(name => name.trim());
    if (key === '--marks-until') args.marksUntil = value;
  }
  if (!args.flow || !args.out) {
    console.error('Uso: node run-flow.mjs --flow <flow.mjs> --out <cartella> [--devices ' + Object.keys(DEVICES).join(',') + '] [--strict] [--no-audit] [--marks-until "<nome del passo>"]');
    process.exit(2);
  }
  const unknown = args.devices.filter(name => !findDevice(name));
  if (unknown.length) {
    console.error(`Device sconosciuti: ${unknown.join(', ')}. Validi: ${Object.keys(DEVICES).join(', ')} e i nomi del catalogo Playwright (es. "iPhone 15 Pro", "Galaxy S9+").`);
    process.exit(2);
  }
  return args;
}

async function loadFlow({ flow: file, marksUntil }) {
  const source = fs.readFileSync(file, 'utf8');
  if (hasUnverifiedMarks(source)) {
    console.error('Ogni mark deve avere verify: una funzione che riprova il difetto e restituisce true se c\'è ancora.');
    process.exit(2);
  }
  const technicalNotes = notesWithMeasures(source);
  if (technicalNotes.length) {
    console.error(`Note con misure tecniche: ${technicalNotes.join(' | ')}\nScrivi cosa vede l'utente; le misure vanno in "technical".`);
    process.exit(2);
  }
  const flow = (await import(pathToFileURL(file).href)).default;
  if (!marksUntil) return flow;
  const last = flow.steps.findIndex(step => step.name === marksUntil);
  if (last === -1) {
    console.error(`Passo "${marksUntil}" inesistente. Passi: ${flow.steps.map(step => step.name).join(', ')}`);
    process.exit(2);
  }
  return { ...flow, lastStep: last };
}

const waitForQuietNetwork = page => page.waitForLoadState('networkidle', { timeout: NETWORK_IDLE_TIMEOUT }).catch(() => {});

function skipAlreadySeen(issues, seen) {
  return issues.filter(({ type, element, detail }) => {
    const key = [type, element, detail].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function auditInteractions(page, context, url) {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await context.unrouteAll({ behavior: 'ignoreErrors' });
  await page.goto(url);
  await waitForQuietNetwork(page);
  const hover = await auditHover(page);
  return { hover, focus: await auditFocus(page) };
}

const slug = (index, name) => `${String(index + 1).padStart(2, '0')}-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;

async function runDevice(deviceName, flow, { out, audit, marksUntil }) {
  const device = findDevice(deviceName);
  const dir = path.join(out, deviceName);
  fs.mkdirSync(dir, { recursive: true });
  const browser = await device.browser.launch();
  const context = await browser.newContext({ ...device.options, ...(flow.contextOptions || {}) });
  context.setDefaultTimeout(ACTION_TIMEOUT);
  context.setDefaultNavigationTimeout(NAVIGATION_TIMEOUT);
  const page = await context.newPage();
  const auditing = audit && !marksUntil;
  const seenIssues = new Set();
  const { expect: strictExpect, takeIncomplete } = createStrictExpect(expect);
  const consoleErrors = [];
  const failedRequests = [];
  page.on('console', m => m.type() === 'error' && consoleErrors.push(m.text()));
  page.on('pageerror', e => consoleErrors.push('pageerror: ' + e.message));
  page.on('response', r => r.status() >= 400 && failedRequests.push(`${r.status()} ${r.request().method()} ${r.url()}`));

  const result = { device: deviceName, steps: [], consoleErrors, failedRequests, hover: [], focus: null, marks: [] };
  const mark = async (target, label, { verify, ...options }) => {
    const confirmed = (await verify()) === true;
    const { file, preview } = await markElement(page, target, label, path.join(out, 'marks', `${label}-${deviceName}.png`), options);
    result.marks.push({ label, file, preview, confirmed });
    return file;
  };
  await page.goto(flow.url);

  for (const [index, step] of flow.steps.entries()) {
    const name = slug(index, step.name);
    const entry = { step: name, ok: true, audit: [] };
    try {
      await step.run({ page, context, expect: strictExpect, mark, device: deviceName, touch: device.touch });
      await waitForQuietNetwork(page);
    } catch (error) {
      entry.ok = false;
      entry.assertion = Boolean(error.matcherResult);
      entry.error = error.message.split('\n').slice(0, 6).join('\n');
    }
    const incompleteExpects = takeIncomplete();
    if (entry.ok && incompleteExpects) {
      Object.assign(entry, { ok: false, assertion: true, error: `${incompleteExpects} expect senza confronto: non controllano nulla. Usa per esempio expect(valore).toBe(atteso).` });
    }
    if (!marksUntil) {
      entry.screenshot = path.join(dir, name + '.png');
      await page.screenshot({ path: entry.screenshot, fullPage: true, animations: 'disabled', scale: 'css' });
    }
    if (auditing) entry.audit = skipAlreadySeen(await auditPage(page, { touch: device.touch }), seenIssues);
    result.steps.push(entry);
    if (!entry.ok && !entry.assertion) break;
    if (index === flow.lastStep) break;
  }

  if (auditing && !device.touch) Object.assign(result, await auditInteractions(page, context, flow.url));
  await browser.close();
  return result;
}

async function buildSheets(results, out) {
  const sheetDir = path.join(out, 'sheets');
  fs.mkdirSync(sheetDir, { recursive: true });
  const narrow = results.filter(r => findDevice(r.device).options.viewport.width < 1200);
  if (narrow.length < 2) return [];
  const stepNames = [...new Set(narrow.flatMap(r => r.steps.map(s => s.step)))];
  const sheetWidth = narrow.reduce((w, r) => w + findDevice(r.device).options.viewport.width + 12, 12);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: sheetWidth, height: 1000 } });
  const sheets = [];
  for (const step of stepNames) {
    const cells = narrow.map(r => {
      const shot = r.steps.find(s => s.step === step);
      const width = findDevice(r.device).options.viewport.width;
      const img = shot ? `<img src="${pathToFileURL(shot.screenshot)}">` : '<div class="missing">passo non raggiunto</div>';
      return `<figure style="width:${width}px"><figcaption>${r.device}${shot && !shot.ok ? ' · ERRORE' : ''}</figcaption>${img}</figure>`;
    }).join('');
    const html = `<html><body style="margin:0;background:#888;font:14px system-ui">
      <style>.row{display:flex;gap:12px;padding:12px;align-items:flex-start}
      figure{margin:0;flex:none;background:#fff}figcaption{padding:6px;font-weight:600}
      img{width:100%;display:block}.missing{padding:40px;color:#b00}</style>
      <div class="row">${cells}</div></body></html>`;
    const file = path.join(sheetDir, step + '.html');
    fs.writeFileSync(file, html);
    await page.goto(pathToFileURL(file).href);
    await page.waitForLoadState('load');
    const sheet = path.join(sheetDir, step + '.png');
    await page.screenshot({ path: sheet, fullPage: true });
    fs.rmSync(file);
    sheets.push(sheet);
  }
  await browser.close();
  return sheets;
}

async function buildOverviewImages(results, out) {
  const tiles = results.flatMap(({ device, steps }) => steps.map(({ step, screenshot }) => ({ device, step, file: screenshot })));
  const browser = await chromium.launch();
  const overviews = await buildOverviews(browser, tiles, out);
  await browser.close();
  return overviews;
}

const args = parseArgs(process.argv.slice(2));
fs.mkdirSync(args.out, { recursive: true });
const flow = await loadFlow(args);
const results = await Promise.all(args.devices.map(deviceName => runDevice(deviceName, flow, args)));
const sheets = args.marksUntil ? [] : await buildSheets(results, args.out);
const overviews = args.audit && !args.marksUntil ? await buildOverviewImages(results, args.out) : [];
if (!args.marksUntil) fs.writeFileSync(path.join(args.out, 'report.json'), JSON.stringify({ flow: args.flow, url: flow.url, results, sheets, overviews }, null, 2));

for (const r of results) {
  const failed = r.steps.filter(s => !s.ok);
  const issues = r.steps.reduce((n, s) => n + s.audit.length, r.hover.length);
  console.log(`${r.device}: ${r.steps.length}/${flow.steps.length} passi, ${failed.length} falliti, ${issues} segnalazioni di layout, ${r.consoleErrors.length} errori console, ${r.failedRequests.length} richieste fallite${r.focus ? `, ${r.focus.length} elementi senza focus visibile` : ''}`);
  for (const s of failed) console.log(`  ${s.assertion ? 'ATTESA NON RISPETTATA' : 'INTERROTTO'} ${s.step}: ${s.error}`);
}
const marks = results.flatMap(r => r.marks);
saveVerifications(path.join(args.out, 'marks'), marks);
for (const m of marks) console.log(`${m.confirmed ? 'Confermato' : 'NON CONFERMATO'} ${m.label}: il difetto ${m.confirmed ? 'si ripresenta' : 'non si ripresenta, va tolto o messo in unverified'}. Prova annotata ${m.label}: ${m.file} (da guardare: ${m.preview})`);
const summary = args.marksUntil ? '' : summarize(results);
if (summary) console.log(summary);
if (!args.marksUntil) console.log(`Report: ${path.join(args.out, 'report.json')}`);
for (const overview of overviews) console.log(`Panoramica: ${overview}`);
if (sheets.length) console.log(`Device stretti affiancati per passo: ${path.join(args.out, 'sheets')} (desktop: screenshot nella sua cartella)`);
if (args.strict && results.some(r => r.steps.some(s => !s.ok))) process.exit(1);
