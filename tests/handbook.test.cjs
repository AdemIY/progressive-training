const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {renderHandbook, syncHandbook} = require('../scripts/sync-handbook.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8').replaceAll('\r\n', '\n');
const handbook = read('FEATURES.md');

test('Published help matches the handbook and all referenced business rules exist', () => {
  const page = read('index.html');
  assert.ok(page === syncHandbook(page, handbook), 'Run node scripts/sync-handbook.cjs');
  const ids = new Set(Array.from(handbook.matchAll(/^### (BR-\d{3}) · /gm), match => match[1]));
  for (const id of handbook.match(/BR-\d{3}/g)) assert.ok(ids.has(id), id);
  assert.match(page, /id="help-FAQ-01"/);
  assert.match(page, /id="help-LOG-01"/);
});

test('Reject duplicate IDs and invalid tables, and escape all author input', () => {
  const header = '# Guide\n\n## Chapter\n\n### BR-001 · Test\n\n';
  assert.throws(() => renderHandbook(header + 'Text\n\n### BR-001 · Duplicate\n\nText'), /duplicate/);
  assert.throws(() => renderHandbook(header + '| A | B |\n| C | D |'), /table/);
  assert.match(renderHandbook(header + '<img src=x>'), /&lt;img src=x&gt;/);
});

test('BR-012, BR-013 and BR-017 examples match the actual coaching rules', () => {
  const context = vm.createContext({});
  vm.runInContext(read('assets/js/domain/coaching.js'), context);
  const exercise = {id:'pullup',sets:4,repetitions:'3–5',unit:'Wdh.',guidance:'Mit Zusatzgewicht'};
  const examples = Array.from(handbook.matchAll(/\| (\d+)\. Dezember · ([\d /]+) \| (\d+) Wdh\./g));
  assert.equal(examples.length, 3);
  const history = examples.map(([, day, series, total]) => {
    const sets = series.split(' / ').map(repetitions => ({repetitions, weight:'6', rir:'1'}));
    assert.equal(sets.reduce((sum, set) => sum + Number(set.repetitions), 0), Number(total));
    return {date:day, matches:true, sets};
  });
  assert.equal(context.progressionAdvice(history, exercise, 'MK').best.date, '7');
  assert.match(context.progressionAdvice(history.slice(0,2),exercise,'MK').message, /Last beibehalten/);
  const complete = {matches:true, sets:Array.from({length:4}, () => ({repetitions:'5', weight:'6', rir:'1'}))};
  assert.match(context.progressionAdvice([complete],exercise,'MK').message, /kleinste verfügbare Laststeigerung/);
});
