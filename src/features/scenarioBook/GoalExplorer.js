import React, { useState } from 'react';
import { Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { profile, evaluate, format } from './model';
import { defaults, sweep, chooseInput, overview, explanation } from './goals';

const colors = profile.color;
/**
 * @param {{ title: string, value: string, onChange: (value: string) => void,
 *   type?: import('react-native').KeyboardTypeOptions }} props
 */
function Field({ title, value, onChange, type = 'default' }) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{title}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel={title}
        keyboardType={type}
        maxLength={21}
        autoCorrect={false}
        style={s.input}
      />
    </View>
  );
}
function showStatistic(value, unit) {
  if (unit === 'clock' && !Number.isInteger(value)) {
    return format(Math.floor(value), unit) + ' + 30 s';
  }
  return format(value, unit);
}
export default function GoalExplorer({
  Action,
  draft,
  filtered,
  apply,
  options,
  change,
  simulate,
}) {
  const [onlyHits, setOnlyHits] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [notice, setNotice] = useState('');
  const original = evaluate(draft.values).results;
  const { input, output, step, target, atLeast, range } = options;
  const field = profile.inputs[input],
    result = profile.outputs[output];
  const data = sweep(draft.values, options);
  const summary = data.error ? null : overview(filtered, output, data.target, atLeast);
  function patch(next) {
    setNotice('');
    setOnlyHits(false);
    change({ ...options, ...next });
  }
  function chooseResult(i) {
    const isClock = profile.outputs[i].unit === 'clock';
    const value = original && original[i];
    const initial = isClock
      ? String(Math.floor(value / 60)) + ':' + String(value % 60).padStart(2, '0')
      : String(+value.toFixed(profile.outputs[i].unit === 'R$/km' ? 4 : 2)).replace('.', ',');
    patch({ output: i, target: initial });
  }
  async function share() {
    try {
      await Share.share({ message: explanation(options, data) });
    } catch {
      setNotice('Não foi possível abrir o compartilhamento. As opções continuam aqui.');
    }
  }
  if (!original)
    return (
      <View style={s.card}>
        <Text style={s.help}>{data.error}</Text>
        <Action label="Voltar a Simular" onPress={simulate} />
      </View>
    );
  const example = profile.presets[0];
  const appliesToDraft = example.values.every((x, i) => x === draft.values[i]);
  const show = data.proposals && data.proposals.filter((p) => !onlyHits || p.ok);
  return (
    <View>
      <View style={s.card}>
        <Text style={s.title} accessibilityRole="header">
          Teste uma meta
        </Text>
        <Text style={s.help}>
          {appliesToDraft
            ? 'No exemplo “' + example.name + '”'
            : 'Sugestão para o exemplo “' + example.name + '”'}
        </Text>
        <Text style={s.label}>{defaults.question}</Text>
        {!appliesToDraft && (
          <Text style={s.label}>
            Você está usando outros valores. Os resultados abaixo seguem o seu rascunho.
          </Text>
        )}
        <Text style={s.help}>
          Variamos um campo por vez em torno dos valores de Simular. As opções são uma amostra.
          Restaurar os critérios mantém os dados do rascunho.
        </Text>
        <Action label="Restaurar critérios do exemplo" onPress={() => patch(defaults)} />
      </View>
      <Text style={s.title}>O que variar</Text>
      <View style={s.wrap}>
        {profile.inputs.map(({ label }, i) => (
          <Action
            key={label}
            label={label}
            selected={i === input}
            hint={'Variar ' + label}
            onPress={() => patch({ input: i, step: chooseInput(draft.values, i) })}
          />
        ))}
      </View>
      <Text style={s.help}>
        Atual · {draft.values[input]} | Faixa · {String(field.min).replace('.', ',')} a{' '}
        {field.max}
      </Text>
      <Field
        title="Passo entre opções"
        value={step}
        type={field.unit === 'n' ? 'number-pad' : 'decimal-pad'}
        onChange={(value) => patch({ step: value })}
      />
      <View style={s.wrap}>
        {[2, 4, 6].map((size) => (
          <Action
            key={size}
            label={'Até ' + (size * 2 + 1) + ' opções'}
            selected={size === range}
            onPress={() => patch({ range: size })}
          />
        ))}
      </View>
      <Text style={s.title}>Indicador da meta</Text>
      <View style={s.wrap}>
        {profile.outputs.map(({ label }, i) => (
          <Action
            key={label}
            label={label}
            selected={i === output}
            hint={'Medir ' + label}
            onPress={() => chooseResult(i)}
          />
        ))}
      </View>
      <View style={s.wrap}>
        <Action
          label="No máximo"
          selected={!atLeast}
          onPress={() => patch({ atLeast: false })}
        />
        <Action
          label="Pelo menos"
          selected={atLeast}
          onPress={() => patch({ atLeast: true })}
        />
      </View>
      <Field
        title={'Meta · ' + (result.unit === 'clock' ? 'HH:MM' : result.unit)}
        value={target}
        onChange={(v) => patch({ target: v })}
      />
      {result.unit === 'clock' && (
        <Text style={s.help}>Para 01:00 do dia seguinte, informe 25:00.</Text>
      )}
      <Text style={s.help}>A comparação usa o valor antes do arredondamento de exibição.</Text>
      {data.error ? (
        <Text style={s.warn} accessibilityLiveRegion="polite">
          {data.error}
        </Text>
      ) : (
        <>
          <View style={s.card}>
            <Text style={s.title} accessibilityLiveRegion="polite">
              {data.hits} de {data.proposals.length} atingem a meta
            </Text>
            <Text style={s.label}>
              {data.hits ? 'Menor ajuste entre as opções' : 'Mais próxima, ainda fora da meta'}
            </Text>
            <Text style={s.help}>
              {field.label} · {data.winner.values[input]}
            </Text>
            <Text style={s.number}>{format(data.winner.score, result.unit)}</Text>
            <Text style={s.help}>Variação · {data.winner.variation}</Text>
            <Text style={s.help}>
              De {format(data.low, result.unit)} a {format(data.high, result.unit)} nesta
              amostra.
            </Text>
            {!!data.rejected.length && (
              <Text style={s.warn}>
                {data.rejected.length} opções descartadas. {data.rejected[0]}
              </Text>
            )}
            {data.winner.offset === 0 ? (
              <Text style={s.label}>A opção destacada já está em uso.</Text>
            ) : (
              <Action
                label="Usar opção destacada"
                primary
                onPress={() => apply(data.winner.values)}
              />
            )}
          </View>
          <Text style={s.help}>
            Usar uma opção cria um rascunho. Os registros ficam intactos. Para desfazer, volte a
            Simular antes de salvar, aplicar outra opção ou trocar o rascunho.
          </Text>
          <View style={s.wrap}>
            <Action
              label="Só dentro da meta"
              selected={onlyHits}
              onPress={() => setOnlyHits(!onlyHits)}
            />
            <Action
              label="Ver todos os indicadores"
              selected={expanded}
              onPress={() => setExpanded(!expanded)}
            />
          </View>
          {!show.length && (
            <Text style={s.help}>Nenhuma opção neste filtro. Ajuste o passo ou o limite.</Text>
          )}
          {show.map((item) => (
            <View key={item.offset} style={s.card}>
              <Text style={s.label}>
                {field.label} · {item.values[input]}
                {item.offset === 0 ? ' (atual)' : ''}
              </Text>
              <Text style={s.number}>{format(item.score, result.unit)}</Text>
              <Text style={s.help}>
                {item.ok ? 'Atinge' : 'Fora da meta'} · {item.variation}
              </Text>
              {data.high > data.low && (
                <View
                  accessible
                  accessibilityLabel={
                    'Posição entre o menor e o maior valor da amostra, ' +
                    Math.round((100 * (item.score - data.low)) / (data.high - data.low)) +
                    '%'
                  }
                  style={s.track}
                >
                  <View
                    style={[
                      s.fill,
                      { width: 100 * ((item.score - data.low) / (data.high - data.low)) + '%' },
                    ]}
                  />
                </View>
              )}
              {expanded &&
                profile.outputs.map((out, i) =>
                  i !== output ? (
                    <Text key={out.label} style={s.help}>
                      {out.label} · {format(item.results[i], out.unit)}
                    </Text>
                  ) : null,
                )}
              {item.offset !== 0 && (
                <Action
                  label="Usar como rascunho"
                  hint={'Usar ' + field.label + ' igual a ' + item.values[input]}
                  onPress={() => apply(item.values)}
                />
              )}
            </View>
          ))}
          {summary && (
            <View style={s.card}>
              <Text style={s.title}>Histórico sob os filtros de Salvos</Text>
              <Text style={s.label}>
                {summary.hits} de {summary.count} atingem essa meta.
              </Text>
              <Text style={s.help}>Mínimo · {format(summary.low, result.unit)}</Text>
              <Text style={s.help}>Mediana · {showStatistic(summary.median, result.unit)}</Text>
              <Text style={s.help}>Máximo · {format(summary.high, result.unit)}</Text>
            </View>
          )}
          <Text style={s.help}>
            O resumo inclui todas as opções válidas, mesmo ocultas. Nomes e notas ficam de fora.
          </Text>
          <Action label="Compartilhar amostra completa" onPress={share} />
          {!!notice && (
            <Text style={s.warn} accessibilityLiveRegion="polite">
              {notice}
            </Text>
          )}
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderColor: '#D3DFE7',
    borderWidth: 1,
    padding: 14,
    borderRadius: 16,
    marginVertical: 8,
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 4 },
  field: { marginVertical: 9 },
  label: { fontSize: 15, fontWeight: '600', color: '#1A3343', marginVertical: 4 },
  title: { fontSize: 18, fontWeight: '700', color: '#102739', marginVertical: 9 },
  number: { fontSize: 23, fontWeight: '800', color: colors, marginVertical: 5 },
  help: { fontSize: 14, lineHeight: 21, color: '#475669', marginVertical: 4 },
  warn: { fontSize: 15, color: '#892F35', marginVertical: 8 },
  input: {
    backgroundColor: '#fff',
    color: '#132532',
    borderWidth: 1,
    borderColor: '#798A99',
    fontSize: 17,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    minHeight: 46,
  },
  track: { backgroundColor: '#DBE2EB', borderRadius: 3, height: 7, marginVertical: 7 },
  fill: { backgroundColor: colors, borderRadius: 3, height: 7 },
});
