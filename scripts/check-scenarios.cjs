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

const { defaults, targetValue, stepSize, sweep, overview, chooseInput, explanation } =
  require('../src/features/scenarioBook/goals');

test('meta do exemplo — ' + defaults.question, () => {
  const data = sweep(example.values, defaults);
  assert.ok(data.winner.ok);
  assert.equal(data.winner.x, 90);
  assert.equal(data.proposals.length + data.rejected.length, 9);
  assert.ok(data.proposals.some((row) => row.offset === 0));
  assert.ok(data.proposals.every((row) => !row.ok || Math.abs(row.offset) >= Math.abs(data.winner.offset)));
  assert.ok(explanation(defaults, data).includes(profile.title));
  assert.ok(!explanation(defaults, data).includes(example.note));
});
test('todos os campos e indicadores, sem mutação ou opções inválidas', () => {
  for (const preset of profile.presets) {
    const before = preset.values.slice();
    for (const [input] of profile.inputs.entries()) {
      for (const [output] of profile.outputs.entries()) {
        const step = chooseInput(before, input);
        for (const atLeast of [true, false]) {
          const target = profile.outputs[output].unit === 'clock' ? '20:15' : '10,5';
          const data = sweep(preset.values, { input, output, step, atLeast, target, range: 6 });
          assert.ok(!data.error, JSON.stringify({ input, step, output, target, error:data.error }));
          assert.ok(data.proposals.length >= 1 && data.proposals.length <= 13);
          assert.ok(data.proposals.includes(data.winner));
          assert.equal(data.hits, data.proposals.filter((p) => p.ok).length);
          assert.equal(data.proposals.filter((p) => !p.offset).length, 1);
          for (const item of data.proposals) {
            assert.equal(evaluate(item.values).results[output], item.score);
            assert.ok(item.score >= data.low && item.score <= data.high);
            item.values.forEach((v, i) => {
              if (i !== input) assert.equal(v, before[i]);
            });
          }
        }
      }
    }
    assert.deepEqual(preset.values, before);
  }
});
test('a meta rejeita passos impróprios, números malformados e horas ambíguas', () => {
  for (const value of ['0','-5','', '1.000,00','12e3','0.001','Infinity']) {
    assert.equal(stepSize(value, defaults.input), null);
    assert.ok(sweep(example.values, {...defaults,step:value}).error);
  }
  assert.equal(targetValue('25:15','clock'),1515);
  assert.equal(targetValue('23:60','clock'),null);
  assert.equal(targetValue('13.5','clock'),null);
  assert.equal(targetValue('-2,5','R$'),-2.5);
  assert.equal(targetValue('1,2001','R$/km'),1.2001);
  assert.equal(targetValue('1,2001','R$'),null);
  assert.ok(sweep([],defaults).error);
  assert.ok(sweep(example.values,{...defaults,range:0}).error);
  assert.ok(sweep(example.values,{...defaults,input:'find'}).error);
  assert.ok(sweep(example.values,{...defaults,output:-1}).error);
  assert.ok(sweep(example.values,{...defaults,atLeast:'false'}).error);
  assert.equal(targetValue('999999999999999,99','R$'),null);
});
test('a solução mais próxima não é aprovada quando a meta está fora da amostra', () => {
  const data = sweep(example.values,{...defaults,output:1,atLeast:false,target:'-99999999999'});
  assert.equal(data.hits,0);
  assert.equal(data.winner.ok,false);
  assert.equal(data.winner.score,data.low);
  const ok = sweep(example.values,{...defaults,output:1,atLeast:true,target:'-99999999999'});
  assert.equal(ok.winner.offset,0);
});
test('mediana, mínimo e máximo respeitam o recorte do histórico', () => {
  const rows = profile.presets;
  const scores = rows.map((r)=>evaluate(r.values).results[0]);
  const data = overview(rows,0,Math.min(...scores),true);
  assert.equal(data.hits,2);
  assert.equal(data.low,Math.min(...scores));
  assert.equal(data.high,Math.max(...scores));
  assert.equal(data.median,(scores[0]+scores[1])/2);
  assert.equal(overview([rows[0],...rows],0,0,true).median,scores[0]);
  assert.equal(overview([],0,0,true),null);
});
test('nomes de cópias não colidem e um registro incoerente não entra no histórico', () => {
  const { copyName } = require('../src/features/scenarioBook/model');
  const history = save([],{...example,name:'Revisão'});
  const copied = copyName(history,'Revisão');
  const second = save(history,{...example,name:copied});
  assert.notEqual(copyName(second,'Revisão'),copied);
  assert.ok(copyName(second,'x'.repeat(50)).length <= 50);
  assert.throws(()=>recover(JSON.stringify([...history,{...history[0],id:2,name:' revisao '}])));
  assert.throws(()=>save([], {...example,values:example.values.concat('1')}));
});
