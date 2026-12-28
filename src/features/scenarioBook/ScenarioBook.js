import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import GoalExplorer from './GoalExplorer';
import { defaults } from './goals';
import { copyName, profile, evaluate, format, delta, save, recover, find, report } from './model';
import storage from '@react-native-async-storage/async-storage';

const accent = profile.color;
const storageKey = '@apliccation-movie-react-native/scenarios:v1';
const blank = () => ({ name: '', note: '', values: profile.inputs.map(() => '') });
const from = (row) => ({ name: row.name, note: row.note || '', values: row.values.slice() });

/**
 * @param {{ label: string, onPress: () => void, primary?: boolean, selected?: boolean,
 *   danger?: boolean, disabled?: boolean, hint?: string }} props
 */
function Action({
  label,
  onPress,
  primary = false,
  selected,
  danger = false,
  disabled = false,
  hint,
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hint || label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.action,
        (primary || selected) && s.strong,
        danger && s.danger,
        (disabled || pressed) && s.fade,
      ]}
    >
      <Text style={[s.actionText, (primary || selected) && s.white, danger && s.dangerText]}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * @param {{ label: string, text: string, change: (value: string) => void,
 *   keyboardType?: import('react-native').KeyboardTypeOptions, maxLength?: number,
 *   error?: string, multiline?: boolean, placeholder?: string }} props
 */
function Entry({
  label,
  text,
  change,
  keyboardType = 'default',
  maxLength = 50,
  error,
  multiline = false,
  placeholder,
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        value={text}
        onChangeText={change}
        style={[s.input, error && s.invalid, multiline && s.note]}
        accessibilityLabel={label}
        accessibilityHint={error}
        placeholder={placeholder}
        placeholderTextColor="#5C6877"
        multiline={multiline}
        keyboardType={keyboardType}
        maxLength={maxLength}
      />
      {!!error && <Text style={s.error}>{error}</Text>}
    </View>
  );
}

export default function ScenarioBook() {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [draft, setDraft] = useState(() => from(profile.presets[0]));
  const [section, setSection] = useState('calc');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [starred, setStarred] = useState(false);
  const [order, setOrder] = useState(0);
  const [metric, setMetric] = useState(0);
  const [basis, setBasis] = useState(null);
  const [pending, setPending] = useState(false);
  const [undo, setUndo] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [ready, setReady] = useState(!storage);
  const [tried, setTried] = useState(false);
  const [options, setOptions] = useState(defaults);
  const [originalDraft, setOriginalDraft] = useState(null);
  const scroll = useRef(null);
  const busy = useRef(false);
  const result = evaluate(draft.values);
  const reference = history.find((r) => r.id === basis);
  const baseline = reference && evaluate(reference.values).results;
  const rows = find(history, query, starred, metric, order);

  function go(where) {
    Keyboard.dismiss();
    setSection(where);
    setConfirm(false);
    setStatus('');
    if (scroll.current) scroll.current.scrollTo({ y: 0, animated: false });
  }
  async function loadHistory() {
    if (!storage || ready || busy.current) return;
    busy.current = true;
    setPending(true);
    try {
      const text = await storage.getItem(storageKey);
      setHistory(recover(text));
      setReady(true);
      setStatus('');
    } catch {
      setStatus(
        'O histórico não pôde ser lido. Os dados originais foram preservados. Você ainda pode simular.',
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  async function persist(next, feedback, canUndo = true) {
    if (!ready || busy.current) return false;
    busy.current = true;
    setPending(true);
    try {
      if (storage) {
        if (next.length) await storage.setItem(storageKey, JSON.stringify(next));
        else await storage.removeItem(storageKey);
      }
      setUndo(canUndo ? { history, basis } : null);
      setHistory(next);
      if (!canUndo || (originalDraft?.id && !next.some((row) => row.id === originalDraft.id)))
        setOriginalDraft(null);
      if (!next.some((row) => row.id === basis)) setBasis(null);
      setDraft((latest) =>
        latest.id && !next.some((row) => row.id === latest.id) ? from(latest) : latest,
      );
      setStatus(feedback);
      return true;
    } catch {
      setStatus('Não foi possível salvar. O rascunho foi mantido. Tente novamente.');
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  function applyVariation(values) {
    setOriginalDraft(draft);
    setDraft({
      ...from(draft),
      values: values.slice(),
      name: copyName(history, draft.name || 'Simulação'),
    });
    setTried(false);
    go('calc');
  }
  function restoreVariation() {
    const sameRecord = history.find((row) => row.id === originalDraft.id);
    setDraft(sameRecord ? originalDraft : from(originalDraft));
    setOriginalDraft(null);
    setTried(false);
    setStatus('Rascunho recuperado.');
  }
  function edit(row, asCopy) {
    setOriginalDraft(null);
    const next = from(row);
    if (asCopy) next.name = copyName(history, next.name);
    else next.id = row.id;
    setDraft(next);
    setTried(false);
    go('calc');
  }
  function reset(next) {
    setOriginalDraft(null);
    setDraft(next);
    setStatus('');
    setTried(false);
  }
  function update(key, value) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setStatus('');
  }
  function input(index, value) {
    const values = draft.values.slice();
    values[index] = value;
    update('values', values);
  }
  async function submit() {
    setTried(true);
    try {
      const next = save(history, draft);
      if (await persist(next, 'Salvo. Abra a lista para comparar ou fazer uma cópia.')) {
        setOriginalDraft(null);
        setDraft((latest) => latest === draft ? { ...from(next[0]), id: next[0].id } : latest);
      }
    } catch (error) {
      setStatus(error.message);
    }
  }
  async function share() {
    try {
      await Share.share({ message: report(draft, reference) });
    } catch {
      setStatus('Não foi possível abrir o compartilhamento neste dispositivo.');
    }
  }
  const heading = profile.outputs[metric];
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'Abrir ' + profile.title}
        onPress={() => {
          setOpen(true);
          void loadHistory();
        }}
        style={({ pressed }) => [s.launcher, pressed && s.fade]}
      >
        <Text style={s.launchTitle}>{profile.title}</Text>
        <Text style={s.launchHint}>Simular ›</Text>
      </Pressable>
      {open && (
        <Modal visible animationType="slide" onRequestClose={() => setOpen(false)}>
          <SafeAreaView style={s.root}>
            <KeyboardAvoidingView
              style={s.flex}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              <View style={s.top}>
                <Text style={s.title} accessibilityRole="header">
                  {profile.title}
                </Text>
                <Action label="Fechar" onPress={() => setOpen(false)} />
              </View>
              <ScrollView
                ref={scroll}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerStyle={s.page}
              >
                <View style={s.row}>
                  <Action
                    label="Simular"
                    selected={section === 'calc'}
                    onPress={() => go('calc')}
                  />
                  <Action
                    label="Metas"
                    selected={section === 'goals'}
                    onPress={() => go('goals')}
                    disabled={pending}
                  />
                  <Action
                    label={'Salvos (' + history.length + ')'}
                    selected={section === 'history'}
                    onPress={() => go('history')}
                  />
                </View>
                <Text style={s.help}>
                  {storage
                    ? 'Registros salvos ficam neste aparelho e podem ser vistos por quem o usa.'
                    : 'Registros temporários enquanto esta tela estiver montada.'}{' '}
                  Use apelidos e evite dados pessoais.
                </Text>
                {pending && <ActivityIndicator color={accent} />}
                {!ready && !pending && <Action label="Reler histórico" onPress={loadHistory} />}
                {undo && (
                  <Action
                    label="Desfazer última alteração"
                    disabled={pending}
                    onPress={async () => {
                      if (await persist(undo.history, 'Alteração desfeita.', false)) {
                        setBasis(undo.basis);
                        setDraft((latest) => from(latest));
                      }
                    }}
                  />
                )}
                {section === 'goals' ? (
                  <GoalExplorer
                    Action={Action}
                    options={options}
                    change={setOptions}
                    draft={draft}
                    filtered={rows}
                    apply={applyVariation}
                    simulate={() => go('calc')}
                  />
                ) : section === 'calc' ? (
                  <>
                    <Text style={s.help}>{profile.intro}</Text>
                    {originalDraft && (
                      <Action label="Desfazer aplicação da meta"
                        disabled={pending} onPress={restoreVariation} />
                    )}
                    <Text style={s.heading} accessibilityRole="header">
                      Ponto de partida
                    </Text>
                    <View style={s.row}>
                      {profile.presets.map((p) => (
                        <Action key={p.name} label={p.name} onPress={() => reset(from(p))} />
                      ))}
                      <Action label="Em branco" onPress={() => reset(blank())} />
                    </View>
                    {draft.id != null && (
                      <Text style={s.help}>
                        Editando um registro. Para preservar o anterior, use “Fazer cópia”.
                      </Text>
                    )}
                    <Entry
                      label="Nome da simulação"
                      text={draft.name}
                      change={(v) => update('name', v)}
                      placeholder="Para encontrar depois"
                    />
                    {profile.inputs.map((field, i) => (
                      <Entry
                        key={field.label}
                        label={field.label}
                        text={draft.values[i]}
                        maxLength={12}
                        keyboardType={field.unit === 'n' ? 'number-pad' : 'decimal-pad'}
                        placeholder={
                          field.unit === 'n' ? 'Número inteiro' : 'Sem separador de milhar'
                        }
                        change={(v) => input(i, v)}
                        error={tried || draft.values[i] ? result.errors[i] : undefined}
                      />
                    ))}
                    <Entry
                      label="Notas privadas, fora do compartilhamento"
                      text={draft.note}
                      change={(v) => update('note', v)}
                      placeholder="Detalhes para lembrar"
                      multiline
                      maxLength={240}
                    />
                    {reference && (
                      <View style={s.panel}>
                        <Text style={s.label}>Referência · {reference.name}</Text>
                        <Action label="Encerrar comparação" onPress={() => setBasis(null)} />
                      </View>
                    )}
                    {result.warning ? (
                      <Text style={s.error} accessibilityLiveRegion="polite">
                        {result.warning}
                      </Text>
                    ) : (
                      <View style={s.panel}>
                        <Text style={s.kicker}>RESULTADO {reference ? ' / VARIAÇÃO' : ''}</Text>
                        {profile.outputs.map(({ label, unit }, i) => (
                          <View key={label} style={s.measure}>
                            <Text style={s.label}>{label}</Text>
                            <Text selectable style={i === 0 ? s.hero : s.value}>
                              {format(result.results[i], unit)}
                            </Text>
                            {!!baseline && (
                              <Text style={s.help}>
                                {format(baseline[i], unit)} na referência ·{' '}
                                {delta(result.results[i], baseline[i], unit)}
                              </Text>
                            )}
                          </View>
                        ))}
                      </View>
                    )}
                    <Action
                      primary
                      label={
                        draft.id
                          ? 'Atualizar registro'
                          : storage
                            ? 'Salvar no aparelho'
                            : 'Salvar na sessão'
                      }
                      onPress={submit}
                      disabled={!ready || pending}
                    />
                    <View style={s.row}>
                      <Action
                        label="Compartilhar resultado"
                        onPress={share}
                        disabled={!result.results}
                      />
                      {draft.id != null && (
                        <Action label="Fazer cópia" onPress={() => edit(draft, true)} />
                      )}
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={s.heading} accessibilityRole="header">
                      Minhas simulações
                    </Text>
                    <Entry
                      label="Buscar em nomes e notas"
                      text={query}
                      change={setQuery}
                      maxLength={80}
                      placeholder="Uma ou mais palavras"
                    />
                    <View style={s.row}>
                      <Action
                        label="Só favoritos"
                        selected={starred}
                        onPress={() => setStarred(!starred)}
                      />
                      <Action
                        label="Limpar filtros"
                        onPress={() => {
                          setStarred(false);
                          setQuery('');
                          setOrder(0);
                          setMetric(0);
                        }}
                      />
                    </View>
                    <Text style={s.label}>Indicador da lista</Text>
                    <View style={s.row}>
                      {profile.outputs.map(({ label }, i) => (
                        <Action
                          key={label}
                          label={label}
                          selected={i === metric}
                          onPress={() => setMetric(i)}
                        />
                      ))}
                    </View>
                    <View style={s.row}>
                      {['Recentes', 'Menor primeiro', 'Maior primeiro'].map((label, i) => {
                        const direction = [0, 1, -1][i];
                        return (
                          <Action
                            key={label}
                            label={label}
                            selected={order === direction}
                            onPress={() => setOrder(direction)}
                          />
                        );
                      })}
                    </View>
                    <Text style={s.help} accessibilityLiveRegion="polite">
                      {rows.length} de {history.length} registros · limite de 25.
                    </Text>
                    {!rows.length && (
                      <Text style={s.help}>
                        {history.length
                          ? 'Nenhuma simulação combina com os filtros.'
                          : 'Salve uma simulação para usar como referência.'}
                      </Text>
                    )}
                    {rows.map((row) => (
                      <View key={row.id} style={s.panel}>
                        <Text style={s.heading}>{row.name}</Text>
                        <Text style={s.label}>{heading.label}</Text>
                        <Text style={s.value}>
                          {format(evaluate(row.values).results[metric], heading.unit)}
                        </Text>
                        {!!row.note && <Text style={s.help}>{row.note}</Text>}
                        <View style={s.row}>
                          <Action
                            label="Comparar"
                            hint={'Comparar rascunho com ' + row.name}
                            selected={row.id === basis}
                            onPress={() => {
                              setBasis(row.id);
                              go('calc');
                            }}
                          />
                          <Action
                            label="Editar"
                            hint={'Editar ' + row.name}
                            onPress={() => edit(row, false)}
                          />
                          <Action
                            label="Duplicar"
                            hint={'Duplicar ' + row.name}
                            onPress={() => edit(row, true)}
                          />
                          <Action
                            label={row.starred ? 'Favorito' : 'Favoritar'}
                            hint={'Favorito ' + row.name}
                            selected={row.starred}
                            disabled={pending}
                            onPress={() =>
                              persist(
                                history.map((r) =>
                                  r.id === row.id ? { ...r, starred: !r.starred } : r,
                                ),
                                'Favoritos atualizados.',
                              )
                            }
                          />
                          <Action
                            label="Excluir"
                            hint={'Excluir ' + row.name}
                            danger
                            disabled={pending}
                            onPress={() =>
                              persist(
                                history.filter((r) => r.id !== row.id),
                                'Registro excluído.',
                              )
                            }
                          />
                        </View>
                      </View>
                    ))}
                    {!!history.length &&
                      (!confirm ? (
                        <Action
                          label="Apagar todo o histórico"
                          danger
                          disabled={pending}
                          onPress={() => setConfirm(true)}
                        />
                      ) : (
                        <View style={s.panel}>
                          <Text style={s.help}>
                            Apagar os {history.length} registros, inclusive os ocultos pelos
                            filtros? Essa ação não tem volta.
                          </Text>
                          <Action label="Cancelar" onPress={() => setConfirm(false)} />
                          <Action
                            danger
                            label="Confirmar exclusão total"
                            disabled={pending}
                            onPress={async () => {
                              if (await persist([], 'Histórico apagado.', false)) {
                                reset(blank());
                                setQuery('');
                                setConfirm(false);
                                setStarred(false);
                              }
                            }}
                          />
                        </View>
                      ))}
                  </>
                )}
                {!!status && (
                  <Text accessibilityLiveRegion="polite" style={s.status}>
                    {status}
                  </Text>
                )}
              </ScrollView>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
const s = StyleSheet.create({
  flex: { flex: 1 },
  root: { flex: 1, backgroundColor: '#F4F6FA' },
  launcher: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    paddingHorizontal: 15,
    paddingVertical: 11,
    minHeight: 48,
    backgroundColor: accent,
    borderRadius: 14,
    marginVertical: 7,
  },
  launchTitle: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
    flexGrow: 1,
    flexShrink: 1,
    paddingRight: 8,
  },
  launchHint: { fontWeight: '600', fontSize: 14, color: '#FFFFFF' },
  top: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    paddingTop: Platform.OS === 'android' ? 24 : 10,
    borderBottomWidth: 1,
    borderBottomColor: '#DCE1EA',
  },
  title: { fontSize: 19, fontWeight: '800', flex: 1, color: '#162539', marginHorizontal: 8 },
  heading: { fontSize: 18, fontWeight: '700', color: '#17273B', marginVertical: 9 },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -3,
    marginVertical: 5,
    alignItems: 'center',
  },
  page: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 650,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 90,
  },
  action: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#E0E7F1',
    margin: 3,
    justifyContent: 'center',
    maxWidth: '98%',
  },
  actionText: { fontWeight: '700', color: '#233B57', textAlign: 'center', fontSize: 14 },
  strong: { backgroundColor: accent },
  white: { color: '#FFFFFF' },
  fade: { opacity: 0.55 },
  danger: { backgroundColor: '#FBE4E4' },
  dangerText: { color: '#852229' },
  panel: {
    marginTop: 12,
    marginBottom: 10,
    padding: 15,
    borderColor: '#D2DBE8',
    borderWidth: 1,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  help: { fontSize: 14, color: '#48586A', marginVertical: 6 },
  status: {
    backgroundColor: '#E0E7F1',
    color: '#173448',
    fontSize: 15,
    padding: 14,
    marginTop: 10,
    borderRadius: 12,
  },
  input: {
    minHeight: 48,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#8997A9',
    paddingHorizontal: 13,
    paddingVertical: 11,
    color: '#15243A',
    backgroundColor: '#FFFFFF',
    fontSize: 17,
  },
  label: { color: '#253A50', fontSize: 15, fontWeight: '600', marginBottom: 6 },
  field: { marginVertical: 7 },
  note: { minHeight: 76, textAlignVertical: 'top' },
  invalid: { borderColor: '#982B28' },
  error: { marginVertical: 6, fontSize: 14, color: '#902724' },
  kicker: { letterSpacing: 1.5, color: accent, fontWeight: '800', fontSize: 12, marginBottom: 5 },
  measure: { paddingVertical: 9, borderTopColor: '#E2E6ED', borderTopWidth: 1, marginTop: 4 },
  value: { fontSize: 19, color: '#16283D', fontWeight: '700' },
  hero: { fontSize: 28, color: accent, fontWeight: '800' },
});
