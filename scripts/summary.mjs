const EXAMPLES_PER_TYPE = 3;
const MAX_PROBLEMS = 5;
const MAX_LENGTH = 110;

const shorten = text => (text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH)}…` : text);

function groupIssues(results) {
  const groups = new Map();
  for (const { device, steps, hover } of results) {
    const issues = [...steps.flatMap(s => s.audit.map(i => ({ ...i, step: s.step }))), ...hover.map(i => ({ ...i, step: 'hover' }))];
    for (const { type, element, detail, step } of issues) {
      if (!groups.has(type)) groups.set(type, new Map());
      const elements = groups.get(type);
      if (!elements.has(element)) elements.set(element, { detail, step, devices: new Set() });
      elements.get(element).devices.add(device);
    }
  }
  return groups;
}

function issueLines(results) {
  const groups = groupIssues(results);
  if (!groups.size) return [];
  const lines = ['Indizi dai controlli (da confermare guardando gli screenshot):'];
  for (const [type, elements] of groups) {
    lines.push(`  ${type}: ${elements.size} element${elements.size === 1 ? 'o' : 'i'}`);
    for (const [element, { detail, step, devices }] of [...elements].slice(0, EXAMPLES_PER_TYPE)) {
      lines.push(`    - ${shorten(`${element} · ${detail}`)} [${step}; ${[...devices].join(', ')}]`);
    }
  }
  return lines;
}

function problemLines(title, problems) {
  const unique = [...new Set(problems)];
  if (!unique.length) return [];
  const hidden = unique.length - MAX_PROBLEMS;
  return [`${title}:`, ...unique.slice(0, MAX_PROBLEMS).map(p => `  - ${shorten(p)}`), ...(hidden > 0 ? [`  - altri ${hidden} in report.json`] : [])];
}

export function summarize(results) {
  return [
    ...issueLines(results),
    ...problemLines('Elementi senza focus visibile', results.flatMap(r => r.focus ?? [])),
    ...problemLines('Errori console', results.flatMap(r => r.consoleErrors)),
    ...problemLines('Richieste fallite', results.flatMap(r => r.failedRequests)),
  ].join('\n');
}
