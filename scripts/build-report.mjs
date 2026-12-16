import fs from 'node:fs';
import path from 'node:path';
import { hasMeasure } from './plain-language.mjs';
import { isRefuted } from './verifications.mjs';

const SECTIONS = ['UI', 'BUG'];
const LEVELS = ['critico', 'alto', 'medio', 'basso'];
const RULES = {
  UI: {
    'azione-impossibile': 'critico',
    'schermata-rotta': 'alto',
    'testo-illeggibile': 'alto',
    'difetto-visibile': 'medio',
    'stato-mancante': 'medio',
    'rifinitura': 'basso',
  },
  BUG: {
    'flusso-bloccato': 'critico',
    'dati-corrotti': 'critico',
    'errore-server': 'critico',
    'sicurezza': 'critico',
    'criterio-violato': 'alto',
    'dato-sbagliato': 'alto',
    'errore-muto': 'alto',
    'marginale': 'medio',
    'rifinitura': 'basso',
  },
};
const REQUIRED = ['rule', 'title', 'where', 'expected', 'actual', 'repro', 'cause', 'verified'];
const USER_FACING = ['title', 'expected', 'actual', 'look'];
const REQUIRED_LOW = ['rule', 'title', 'where', 'verified'];
const TEMPLATE = new URL('./report-template.html', import.meta.url);

function parseArgs(argv) {
  const args = { files: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out') args.out = path.resolve(argv[++i]);
    else if (a === '--title') args.title = argv[++i];
    else if (a === '--devices') args.devices = argv[++i];
    else if (a === '--check') args.check = true;
    else args.files.push(path.resolve(a));
  }
  if (!args.files.length || (!args.check && (!args.out || !args.title))) {
    console.error('Uso: node build-report.mjs --out <cartella> --title "<cosa hai testato>" [--devices "<device>"] <findings.json>...\n     node build-report.mjs --check <findings.json>');
    process.exit(2);
  }
  return args;
}

function problems(section, f) {
  const level = RULES[section][f.rule];
  if (!level) return [`motivo "${f.rule}" non valido (validi: ${Object.keys(RULES[section]).join(', ')})`];
  const missing = (level === 'basso' ? REQUIRED_LOW : REQUIRED).filter(k => !f[k]);
  const out = missing.map(k => `manca "${k}"`);
  if (level !== 'basso' && !f.proof && !f.evidence) out.push('serve "proof" o "evidence"');
  out.push(...USER_FACING.filter(k => hasMeasure(f[k])).map(k => `"${k}" contiene misure tecniche: scrivi cosa vede l'utente e sposta le misure in "technical"`));
  if (f.proof && !f.look) out.push('manca "look" (cosa guardare nella prova)');
  if (f.proof && !fs.existsSync(f.proof)) out.push(`prova inesistente ${f.proof}`);
  else if (f.proof && isRefuted(f.proof)) out.push('la seconda prova non ha confermato il difetto: toglilo o mettilo in "unverified"');
  return out;
}

function load(file) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!SECTIONS.includes(data.section)) return { data, errors: [`section deve essere ${SECTIONS.join(' o ')}`] };
  const errors = (data.findings ?? []).flatMap(f => problems(data.section, f).map(p => `"${f.title ?? '?'}": ${p}`));
  data.findings = (data.findings ?? []).map(f => ({ ...f, level: RULES[data.section][f.rule] }));
  return { data, errors };
}

function assignCodes(sources) {
  return SECTIONS.flatMap(section => sources
    .filter(s => s.section === section)
    .flatMap(s => s.findings ?? [])
    .map((f, order) => ({ ...f, section, order }))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.order - b.order)
    .map(({ order, ...f }, i) => ({ code: `${section}-${String(i + 1).padStart(2, '0')}`, ...f })));
}

function copyProofs(findings, out) {
  const dir = path.join(out, 'prove');
  fs.mkdirSync(dir, { recursive: true });
  return findings.map(f => {
    if (!f.proof) return { ...f, proofFile: null, proof: null };
    const name = f.code + path.extname(f.proof);
    fs.copyFileSync(f.proof, path.join(dir, name));
    return { ...f, proofFile: path.join(dir, name), proof: `prove/${name}` };
  });
}

const args = parseArgs(process.argv.slice(2));
const loaded = args.files.map(file => ({ file, ...load(file) }));
const invalid = loaded.filter(l => l.errors.length);
if (invalid.length) {
  for (const l of invalid) console.error(`${l.file}\n${l.errors.map(e => '  - ' + e).join('\n')}`);
  console.error('Findings incompleti: rimandali all\'agente che li ha scritti con SendMessage e rigenera il report.');
  process.exit(1);
}
const sources = loaded.map(l => l.data);
if (args.check) {
  for (const src of sources) {
    const counts = LEVELS.map(l => `${src.findings.filter(f => f.level === l).length} ${l}`).join(', ');
    console.log(`OK ${src.section}: ${counts}`);
  }
  process.exit(0);
}
fs.mkdirSync(args.out, { recursive: true });

const findings = copyProofs(assignCodes(sources), args.out);
const dataFile = path.join(args.out, 'report-data.json');
const data = {
  title: args.title,
  date: new Date().toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }),
  devices: args.devices ?? null,
  sections: SECTIONS.filter(s => sources.some(src => src.section === s)),
  findings,
  suspects: sources.flatMap(s => s.suspects ?? []),
  unverified: sources.flatMap(s => s.unverified ?? []),
  coverage: sources.flatMap(s => (s.coverage ?? []).map(c => `${s.section === 'UI' ? 'Grafici' : 'Bug'}: ${c}`)),
  dataFile,
};

fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
const html = fs.readFileSync(TEMPLATE, 'utf8').replace('/*DATA*/null', JSON.stringify(data).replace(/</g, '\\u003c'));
const reportFile = path.join(args.out, 'report.html');
fs.writeFileSync(reportFile, html);

for (const section of data.sections) {
  const list = findings.filter(f => f.section === section);
  const counts = LEVELS.map(l => `${l} ${list.filter(f => f.level === l).length}`).join(', ');
  console.log(`${section}: ${list.length} (${counts})`);
}
console.log(`Report: ${reportFile}`);
console.log(`Dati: ${dataFile}`);
