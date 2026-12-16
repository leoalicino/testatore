const MEASURE = /\d+(?:[.,]\d+)?\s*:\s*1\b|\d+(?:[.,]\d+)?\s*(?:px|rem)\b/i;

export const hasMeasure = text => MEASURE.test(text ?? '');

export const notesWithMeasures = source => [...source.matchAll(/\bnote\s*:\s*(['"`])(.*?)\1/g)]
  .map(match => match[2])
  .filter(hasMeasure);
