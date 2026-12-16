import fs from 'node:fs';
import path from 'node:path';

const FILE = 'verifiche.json';

const read = dir => {
  const file = path.join(dir, FILE);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
};

export function saveVerifications(dir, marks) {
  if (!marks.length) return;
  const entries = marks.map(mark => [path.basename(mark.file), mark.confirmed]);
  fs.writeFileSync(path.join(dir, FILE), JSON.stringify({ ...read(dir), ...Object.fromEntries(entries) }, null, 2));
}

export function isRefuted(proof) {
  const dir = path.dirname(proof);
  if (path.basename(dir) !== 'marks') return false;
  return read(dir)[path.basename(proof)] !== true;
}

export function hasUnverifiedMarks(source) {
  const count = pattern => (source.match(pattern) ?? []).length;
  return count(/\bawait\s+mark\(/g) > count(/\bverify\s*:/g);
}
