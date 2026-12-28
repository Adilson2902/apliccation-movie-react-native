'use strict';
const profile = {
  title: 'Programar sessão',
  color: '#432D72',
  intro:
    'Programe uma sessão de até três filmes. Use zero para títulos que ficaram de fora. Horários após a meia-noite levam o dia em conta.',
  inputs: [
    { label: 'Hora de início', unit: 'n', min: 0, max: 23 },
    { label: 'Minuto de início', unit: 'n', min: 0, max: 59 },
    { label: 'Filme 1 (min)', unit: 'n', min: 1, max: 600 },
    { label: 'Filme 2 (min)', unit: 'n', min: 0, max: 600 },
    { label: 'Filme 3 (min)', unit: 'n', min: 0, max: 600 },
    { label: 'Intervalo entre filmes (min)', unit: 'n', min: 0, max: 120 },
  ],
  outputs: [
    { label: 'Fim da sessão', unit: 'clock' },
    { label: 'Tempo de filmes', unit: 'min' },
    { label: 'Pausas acumuladas', unit: 'min' },
    { label: 'Duração total', unit: 'min' },
    { label: 'Duração média por filme', unit: 'min' },
  ],
  presets: [
    { name: 'Sessão dupla', values: ['19', '30', '110', '95', '0', '15'] },
    { name: 'Madrugada', values: ['23', '10', '125', '95', '90', '10'] },
  ],
};
/** @param {number[]} values */
const calculate = ([h, m, a, b, c, rest]) => {
  const n = 1 + Number(b > 0) + Number(c > 0),
    pauses = (n - 1) * rest,
    active = a + b + c;
  return [h * 60 + m + active + pauses, active, pauses, active + pauses, active / n];
};
const limit = 25;

function parse(field, text) {
  const raw = String(text).trim();
  if (!/^[0-9]+(?:[.,][0-9]{1,2})?$/.test(raw)) return null;
  const value = Number(raw.replace(',', '.'));
  if (field.unit === 'n' && !Number.isInteger(value)) return null;
  return value >= field.min && value <= field.max ? value : null;
}

function evaluate(values) {
  const errors = [];
  const numbers = profile.inputs.map((field, i) => {
    const number = parse(field, values[i]);
    if (number === null) {
      const shape = field.unit === 'n' ? 'Inteiro' : 'Até duas casas decimais';
      errors[i] = shape + ' de ' + String(field.min).replace('.', ',') + ' a ' + field.max + '.';
    }
    return number;
  });
  if (errors.length) return { errors, warning: 'Confira os campos destacados.' };
  try {
    const results = calculate(numbers);
    if (!results.every(Number.isFinite))
      throw Error('Não foi possível calcular com esses valores.');
    return { errors, results };
  } catch (error) {
    return { errors, warning: error.message };
  }
}

function format(value, unit) {
  if (unit === 'clock') {
    const days = Math.floor(value / 1440);
    return (
      String(Math.floor(value / 60) % 24).padStart(2, '0') +
      ':' +
      String(value % 60).padStart(2, '0') +
      (days ? ' (+' + days + 'd)' : '')
    );
  }
  const places = unit === 'R$/km' ? 4 : 2;
  const rounded = +value.toFixed(places);
  const parts = Math.abs(rounded).toFixed(places).split('.');
  const isMoney = unit === 'R$';
  const fraction = isMoney ? parts[1] : parts[1].replace(/0+$/, '');
  const whole = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (
    (rounded < 0 ? '−' : '') +
    (isMoney ? 'R$ ' : '') +
    whole +
    (fraction ? ',' + fraction : '') +
    (!isMoney && unit ? ' ' + unit : '')
  );
}

function delta(now, before, unit) {
  const diff = now - before;
  const absolute = format(diff, unit === 'clock' ? 'min' : unit === '%' ? 'p.p.' : unit);
  const percent =
    before > 0 && unit !== 'clock' && unit !== '%'
      ? ' (' + format((diff / before) * 100, '%') + ')'
      : '';
  return (diff > 0.0000001 ? '+' : '') + absolute + percent;
}

function nameKey(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function copyName(history, title) {
  const occupied = new Set(history.map((item) => nameKey(item.name)));
  const stem = title.trim().replace(/\s+/g, ' ') || 'Simulação';
  let sequence = 1;
  for (;;) {
    const suffix = ' · cópia' + (sequence > 1 ? ' ' + sequence : '');
    const cut = stem.slice(0, 50 - suffix.length).replace(/[\uD800-\uDBFF]$/, '').trim();
    const proposed = cut + suffix;
    if (!occupied.has(nameKey(proposed))) return proposed;
    sequence++;
  }
}

function save(history, draft) {
  if (!Array.isArray(draft.values) || draft.values.length !== profile.inputs.length ||
      !draft.values.every((x) => typeof x === 'string' && x.length <= 12))
    throw Error('Confira as entradas antes de salvar.');
  const name = draft.name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 50) throw Error('Dê um nome de até 50 caracteres.');
  if (history.some((r) => r.id !== draft.id && nameKey(r.name) === nameKey(name)))
    throw Error('Esse nome já existe. Edite o registro ou escolha outro nome.');
  if (!evaluate(draft.values).results) throw Error('Confira os dados antes de salvar.');
  const current = history.find((r) => r.id === draft.id);
  if (!current && history.length >= limit)
    throw Error('Limite de 25 registros. Remova um antes de salvar.');
  let available = 1;
  while (history.some((r) => r.id === available)) available++;
  const next = {
    id: current ? current.id : available,
    name,
    note: draft.note.trim().slice(0, 240),
    values: draft.values.slice(),
    starred: current ? current.starred : false,
  };
  return [next, ...history.filter((r) => r.id !== next.id)];
}

function recover(data) {
  if (data == null) return [];
  const rows = JSON.parse(data);
  if (!Array.isArray(rows) || rows.length > limit) throw Error('Arquivo incompatível.');
  const ids = new Set();
  const names = new Set();
  for (const row of rows) {
    if (
      !row ||
      !Number.isSafeInteger(row.id) ||
      row.id <= 0 ||
      row.id >= Number.MAX_SAFE_INTEGER ||
      ids.has(row.id) ||
      typeof row.name !== 'string' ||
      !nameKey(row.name) ||
      names.has(nameKey(row.name)) ||
      row.name.length > 50 ||
      typeof row.note !== 'string' ||
      row.note.length > 240 ||
      typeof row.starred !== 'boolean' ||
      !Array.isArray(row.values) ||
      row.values.length !== profile.inputs.length ||
      !row.values.every((x) => typeof x === 'string' && x.length <= 12) ||
      !evaluate(row.values).results
    )
      throw Error('Registro inválido.');
    ids.add(row.id);
    names.add(nameKey(row.name));
  }
  return rows;
}

function find(history, query, starred, metric, order) {
  const words = nameKey(query).split(' ');
  const filtered = history.filter(
    (r) =>
      (!starred || r.starred) &&
      words.every((word) => nameKey(r.name + ' ' + r.note).includes(word)),
  );
  if (order)
    filtered.sort(
      (a, b) => order * (evaluate(a.values).results[metric] - evaluate(b.values).results[metric]),
    );
  return filtered;
}

function report(draft, reference) {
  const results = evaluate(draft.values).results;
  if (!results) throw Error('Confira os dados antes de compartilhar.');
  const before = reference && evaluate(reference.values).results;
  return [
    profile.title,
    draft.name.trim() || 'Simulação',
    ...profile.inputs.map((field, i) => field.label + ' · ' + draft.values[i]),
    ...(before ? ['Variações em relação a ' + reference.name] : []),
    ...profile.outputs.map(
      ({ label, unit }, i) =>
        label +
        ' · ' +
        format(results[i], unit) +
        (before ? ' / ' + delta(results[i], before[i], unit) : ''),
    ),
    profile.intro,
  ].join('\n');
}
module.exports = { copyName, profile, parse, evaluate, format, delta, save, recover, find, report };
