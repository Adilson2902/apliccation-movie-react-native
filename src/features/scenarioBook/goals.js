'use strict';

const { profile, evaluate, parse, format, delta } = require('./model');
const defaults = {
  input: 2,
  output: 3,
  step: '10',
  target: '200',
  atLeast: false,
  question: 'Qual duração do primeiro filme cabe numa sessão de 200 minutos?',
  range: 4,
};

// Operate on integral input ticks. This keeps thresholds like 2.2 m² reproducible.
function stepSize(text, input) {
  const raw = String(text).trim();
  if (!/^\d+([.,]\d{1,2})?$/.test(raw)) return null;
  const value = Number(raw.replace(',', '.'));
  const field = profile.inputs[input];
  if (!field || value <= 0 || value > field.max - field.min) return null;
  return field.unit === 'n' && !Number.isInteger(value) ? null : value;
}
function targetValue(text, unit) {
  const raw = String(text).trim();
  if (unit === 'clock') {
    // Hours may exceed 23 for a session ending the following day.
    const time = /^(\d{1,3}):([0-5]\d)$/.exec(raw);
    return time ? Number(time[1]) * 60 + Number(time[2]) : null;
  }
  const digits = unit === 'R$/km' ? 4 : 2;
  if (!/^-?\d{1,16}(?:[.,]\d{1,4})?$/.test(raw)) return null;
  const parts = raw.split(/[.,]/);
  if (parts[1] && parts[1].length > digits) return null;
  const value = Number(raw.replace(',', '.'));
  const scale = 10 ** (parts[1] || '').length;
  return Math.abs(value) * scale <= Number.MAX_SAFE_INTEGER ? value : null;
}
function meets(value, target, atLeast) {
  const tolerance = Number.EPSILON * Math.max(1, Math.abs(value), Math.abs(target)) * 4;
  return atLeast ? value >= target - tolerance : value <= target + tolerance;
}
function chooseInput(values, input) {
  const field = profile.inputs[input];
  const current = parse(field, values[input]);
  const scale = field.unit === 'n' ? 1 : 100;
  const value = Math.max(1, Math.round(((current || 0) * scale) / 10));
  return String(value / scale).replace('.', ',');
}
function sweep(values, config) {
  const { input, output, atLeast, range } = config;
  const before = evaluate(values).results;
  if (!before) return { error: 'Corrija os campos em Simular antes de explorar uma meta.' };
  if (
    !Number.isInteger(input) ||
    !Number.isInteger(output) ||
    !profile.inputs[input] ||
    !profile.outputs[output] ||
    typeof atLeast !== 'boolean' ||
    ![2, 4, 6].includes(range)
  )
    return { error: 'Selecione uma entrada, um indicador e um intervalo.' };
  const field = profile.inputs[input],
    unit = profile.outputs[output].unit;
  const target = targetValue(config.target, unit);
  const step = stepSize(config.step, input);
  if (step === null)
    return {
      error:
        field.unit === 'n'
          ? 'Use um passo inteiro positivo dentro da faixa do campo.'
          : 'Use um passo positivo dentro da faixa do campo, com até duas casas decimais.',
    };
  if (target === null)
    return {
      error:
        unit === 'clock'
          ? 'Informe a meta como HH:MM. Para 01:00 do dia seguinte, use 25:00.'
          : 'Informe um valor de meta sem separador de milhar.',
    };
  const current = parse(field, values[input]);
  const proposals = [],
    rejected = [];
  for (let offset = -range; offset <= range; offset += 1) {
    const x = (Math.round(current * 100) + offset * Math.round(step * 100)) / 100;
    if (x < field.min || x > field.max) {
      rejected.push('Fora dos limites do campo.');
      continue;
    }
    const next = values.slice();
    next[input] = String(x).replace('.', ',');
    const evaluated = evaluate(next);
    if (!evaluated.results) {
      rejected.push(evaluated.warning);
      continue;
    }
    const score = evaluated.results[output];
    proposals.push({
      offset,
      x,
      values: next,
      score,
      results: evaluated.results,
      ok: meets(score, target, atLeast),
      distance: Math.abs(score - target),
      variation: delta(score, before[output], unit),
    });
  }
  if (!proposals.length) return { error: 'Nenhuma opção válida. Revise os dados em Simular.' };
  const passing = proposals.filter((r) => r.ok);
  const nearest = (a, b) => a.distance - b.distance || Math.abs(a.offset) - Math.abs(b.offset);
  const winner = passing.length
    ? passing
        .slice()
        .sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset) || nearest(a, b))[0]
    : proposals.slice().sort(nearest)[0];
  const scores = proposals.map((p) => p.score);
  return {
    target,
    proposals,
    rejected,
    winner,
    hits: passing.length,
    low: Math.min(...scores),
    high: Math.max(...scores),
  };
}
function overview(rows, output, target, atLeast) {
  const scores = rows.map((row) => evaluate(row.values).results[output]).sort((a, b) => a - b);
  if (!scores.length) return null;
  const half = Math.floor(scores.length / 2);
  return {
    count: scores.length,
    low: scores[0],
    high: scores[scores.length - 1],
    median: scores.length % 2 ? scores[half] : (scores[half] + scores[half - 1]) / 2,
    hits: scores.filter((v) => meets(v, target, atLeast)).length,
  };
}
function explanation(config, data) {
  if (data.error) return data.error;
  const field = profile.inputs[config.input],
    indicator = profile.outputs[config.output];
  return [
    profile.title,
    indicator.label +
      (config.atLeast ? ' · pelo menos ' : ' · no máximo ') +
      format(data.target, indicator.unit),
    field.label + ' · passo ' + config.step,
    'Comparação antes de arredondar os valores exibidos.',
    data.hits + ' de ' + data.proposals.length + ' opções válidas atingem a meta.',
    ...data.proposals.map((r) =>
      [
        r.values[config.input],
        format(r.score, indicator.unit),
        r.ok ? 'atinge' : 'fora da meta',
        r.offset === 0 ? 'atual' : r.variation,
      ].join(' · '),
    ),
    'Somente pontos amostrados. As demais entradas ficaram constantes.',
  ].join('\n');
}
module.exports = { defaults, stepSize, targetValue, chooseInput, sweep, overview, explanation };
