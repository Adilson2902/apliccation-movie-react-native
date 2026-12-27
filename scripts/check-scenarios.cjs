// Run with node scripts/check-scenarios.cjs from the application directory.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  profile,
  evaluate,
  format,
  delta,
  save,
  recover,
  find,
  report,
} = require('../src/features/scenarioBook/model');
const example = { ...profile.presets[0], note: 'observação local' };
test(profile.title + ' — números de referência conferidos manualmente', () => {
  const result = evaluate(example.values).results;
  const expected = [1390, 205, 15, 220, 102.5];
  assert.equal(result.length, expected.length);
  expected.forEach((n, i) =>
    assert.ok(Math.abs(result[i] - n) < 0.00001, profile.outputs[i].label),
  );
  for (const preset of profile.presets)
    assert.ok(evaluate(preset.values).results.every(Number.isFinite));
});
test('limites por entrada, vírgula decimal e dados incompletos', () => {
  profile.inputs.forEach((field, index) => {
    for (const val of [
      '',
      -1,
      Infinity,
      '1.000,0',
      '1,234',
      '1e3',
      field.max + 1,
      field.unit === 'n' ? '1,5' : '1,555',
    ]) {
      const data = example.values.slice();
      data[index] = String(val);
      assert.ok(evaluate(data).errors[index], field.label);
    }
    if (field.unit === 'd') {
      const values = example.values.slice();
      values[index] = '10,25';
      assert.equal(evaluate(values).errors[index], undefined);
    }
  });
});
test('cópia, nome repetido, revisão, ordenação e pesquisa sem acentos', () => {
  const a = save([], { ...example, name: 'Café na praça' });
  assert.throws(() => save(a, { ...example, name: ' cafe   na praca ' }));
  const b = save(a, { ...profile.presets[1], note: 'Outro' });
  assert.equal(a.length, 1);
  assert.equal(b.length, 2);
  const c = save(b, { ...a[0], name: 'Bônus' });
  assert.equal(c.length, 2);
  assert.equal(find(c, 'local bonus', false, 0, 0)[0].id, a[0].id);
  const asc = find(c, '', false, 0, 1);
  assert.ok(evaluate(asc[0].values).results[0] <= evaluate(asc[1].values).results[0]);
  assert.equal(find(c, '', true, 0, 0).length, 0);
  assert.deepEqual(recover(JSON.stringify(c)), c);
  assert.throws(() => recover(JSON.stringify([c[0], c[0]])));
  assert.throws(() => recover('{'));
  assert.throws(() => recover('[{}]'));
});
test('diferenças, horários e compartilhamento sem notas privadas', () => {
  assert.equal(delta(5, 0, 'R$'), '+R$ 5,00');
  assert.equal(format(1450, 'clock'), '00:10 (+1d)');
  assert.equal(delta(730, 720, 'clock'), '+10 min');
  assert.equal(delta(60, 50, '%'), '+10 p.p.');
  assert.ok(report(example, profile.presets[1]).includes(profile.presets[1].name));
  assert.ok(!report(example).includes(example.note));
  assert.equal(format(1200.2, 'R$'), 'R$ 1.200,20');
});

test('Programar sessão — caso limite', () => {
  const r = evaluate(['23', '50', '70', '0', '0', '30']);
  assert.ok(Math.abs(r.results[0] - 1500) < 0.00001);
});
