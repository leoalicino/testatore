import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fixtureFlow = path.join(root, 'tests/fixtures/flow.mjs');
const tempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'testatore-'));
const run = (script, args) => spawnSync('node', [path.join(root, 'scripts', script), ...args], { encoding: 'utf8' });

function runFlow(...extra) {
  return runFlowOn('desktop', ...extra);
}

function runFlowOn(devices, ...extra) {
  const out = path.join(tempDir(), 'run');
  const started = Date.now();
  const result = run('run-flow.mjs', ['--flow', fixtureFlow, '--out', out, '--devices', devices, ...extra]);
  const reportFile = path.join(out, 'report.json');
  return {
    ...result,
    out,
    seconds: (Date.now() - started) / 1000,
    report: fs.existsSync(reportFile) ? JSON.parse(fs.readFileSync(reportFile, 'utf8')) : null,
  };
}

const finding = overrides => ({
  rule: 'difetto-visibile', title: 'Il pulsante Conferma è tagliato', where: 'desktop · eventi', expected: 'Il testo si legge intero',
  actual: 'Si legge solo una parte del testo', repro: 'Apri la pagina', cause: 'page.html:17', evidence: 'visto a schermo', ...overrides,
});

function check(...findings) {
  const file = path.join(tempDir(), 'findings.json');
  fs.writeFileSync(file, JSON.stringify({ section: 'UI', findings }));
  return run('build-report.mjs', ['--check', file]);
}

test('un menu che copre la pagina non rallenta la corsa', () => {
  const { status, seconds, stderr } = runFlow();
  assert.equal(status, 0, stderr);
  assert.ok(seconds < 20, `durata ${seconds}s`);
});

test('la stessa segnalazione compare solo nel primo passo', () => {
  const { report } = runFlow();
  const keys = report.results[0].steps.flatMap(s => s.audit.map(i => `${i.type}|${i.element}|${i.detail}`));
  assert.ok(keys.length > 0);
  assert.equal(new Set(keys).size, keys.length);
});

test('--no-audit salta i controlli grafici', () => {
  const { report } = runFlow('--no-audit');
  assert.ok(report.results[0].steps.every(s => s.audit.length === 0));
  assert.equal(report.results[0].focus, null);
});

test('--marks-until produce solo le prove e si ferma al passo indicato', () => {
  const { status, out, report, stdout } = runFlow('--marks-until', 'filtri');
  assert.equal(status, 0);
  assert.ok(fs.existsSync(path.join(out, 'marks/G1-desktop.png')));
  assert.equal(report, null);
  assert.match(stdout, /desktop: 2\/3 passi/);
});

test('--marks-until rifiuta un passo inesistente', () => {
  assert.equal(runFlow('--marks-until', 'inventato').status, 2);
});

test('una nota con misure tecniche ferma la corsa prima di aprire il browser', () => {
  const flow = path.join(tempDir(), 'flow.mjs');
  fs.writeFileSync(flow, "export default { url: 'about:blank', steps: [{ name: 'a', run: async ({ page, mark }) => { await mark(page.locator('body'), 'G1', { note: 'Testo a 2.74:1' }); } }] };");
  const result = run('run-flow.mjs', ['--flow', flow, '--out', path.join(tempDir(), 'run'), '--devices', 'desktop']);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Testo a 2\.74:1/);
});

test('il contrasto da solo non è un motivo valido', () => {
  assert.equal(check(finding({ rule: 'contrasto-sotto-3' })).status, 1);
  assert.match(check(finding({ rule: 'testo-illeggibile' })).stdout, /1 alto/);
});

test('le misure sono ammesse solo in technical', () => {
  assert.equal(check(finding({ actual: 'Contrasto 2,74:1' })).status, 1);
  assert.equal(check(finding({ title: 'Mese spostato di 30px' })).status, 1);
  assert.equal(check(finding({ technical: 'contrasto 2,74:1, spostato di 30px' })).status, 0);
});

test('accetta qualunque device del catalogo Playwright', () => {
  const { status, report, stderr } = runFlowOn('Galaxy S9+,iPhone 15 Pro', '--no-audit');
  assert.equal(status, 0, stderr);
  assert.deepEqual(report.results.map(r => r.device), ['Galaxy S9+', 'iPhone 15 Pro']);
  assert.ok(report.results.every(r => fs.existsSync(r.steps[0].screenshot)));
});

test('rifiuta un device inesistente', () => {
  assert.equal(runFlowOn('Telefono inventato').status, 2);
});

test('il report prende il titolo da --title', () => {
  const dir = tempDir();
  const file = path.join(dir, 'findings.json');
  fs.writeFileSync(file, JSON.stringify({ section: 'UI', findings: [finding({})] }));
  const result = run('build-report.mjs', ['--out', dir, '--title', 'Flusso ordine', file]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'report-data.json'), 'utf8')).title, 'Flusso ordine');
});

const pngWidth = file => fs.readFileSync(file).readUInt32BE(16);

test('gli screenshot dei passi sono a risoluzione normale, le prove a risoluzione piena', () => {
  const { out, report } = runFlow('--no-audit');
  assert.equal(pngWidth(report.results[0].steps[0].screenshot), 1440);
  assert.equal(pngWidth(path.join(out, 'marks/G1-desktop.png')), 2880);
  assert.equal(pngWidth(path.join(out, 'marks/vista/G1-desktop.png')), 1440);
});

test('a fine corsa stampa un riassunto breve dei controlli', () => {
  const { stdout } = runFlow();
  assert.match(stdout, /Indizi dai controlli/);
  assert.match(stdout, /contrasto-basso/);
  assert.ok(stdout.length < 4000, `riassunto di ${stdout.length} caratteri`);
});

test('un expect senza confronto fa fallire il passo, uno completo no', () => {
  const dir = tempDir();
  const flow = path.join(dir, 'flow.mjs');
  fs.writeFileSync(flow, `export default { url: 'about:blank', steps: [
    { name: 'incompleto', run: async ({ expect }) => { expect(1 === 2, 'uguali'); } },
    { name: 'completo', run: async ({ page, expect }) => { expect(1).toBe(1); await expect(page).toHaveURL('about:blank'); expect(1).not.toBe(2); } },
  ] };`);
  const out = path.join(dir, 'run');
  run('run-flow.mjs', ['--flow', flow, '--out', out, '--devices', 'desktop', '--no-audit']);
  const { steps } = JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8')).results[0];
  assert.deepEqual(steps.map(s => s.ok), [false, true]);
  assert.match(steps[0].error, /senza confronto/);
});

test('crea una panoramica con tutti i passi a metà scala', () => {
  const { report, stdout } = runFlowOn('desktop,mobile-webkit,tablet');
  assert.equal(report.overviews.length, 1);
  assert.ok(fs.existsSync(report.overviews[0]));
  assert.ok(pngWidth(report.overviews[0]) <= 2430);
  assert.match(stdout, /Panoramica/);
});

test('--no-audit non crea la panoramica', () => {
  assert.deepEqual(runFlow('--no-audit').report.overviews, []);
});
