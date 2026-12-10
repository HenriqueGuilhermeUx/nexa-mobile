import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { loadNexaSession } from '@/lib/session';
import { MayaActionLogItem, MayaAuthorityState, MayaRoutine, nexaApi } from '@/lib/api';
import { colors, spacing } from '@/theme';

/**
 * Maya · Controle — um só lugar para delegação, registro e rotinas.
 * Desenho novo (ecossistema fase 1, §8): Nível 1 por padrão; Nível 2 só com
 * delegação explícita, teto de 5 rascunhos/dia, tudo registrado e revogável.
 * Execução financeira continua desligada — nada aqui move dinheiro nem
 * envia nada para fora. A Maya só organiza, resume e rascunha dentro da Nexa.
 */
const LEVEL2_ACTIONS = [
  { id: 'organize_tasks', label: 'Organizar tarefas por prazo' },
  { id: 'prepare_day_briefing', label: 'Montar o briefing do dia' },
  { id: 'draft_followup', label: 'Rascunhar follow-ups (máx. 5/dia)' },
] as const;

export default function MayaControleScreen() {
  const [token, setToken] = useState('');
  const [state, setState] = useState<MayaAuthorityState | null>(null);
  const [actions, setActions] = useState<MayaActionLogItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [followupFor, setFollowupFor] = useState('');
  const [routineTime, setRoutineTime] = useState('08:00');

  const refresh = useCallback(async (accessToken: string) => {
    const [authority, log] = await Promise.all([
      nexaApi.mayaAuthority(accessToken),
      nexaApi.mayaActions(accessToken),
    ]);
    setState(authority.state);
    setActions(log.actions ?? []);
  }, []);

  useEffect(() => {
    let alive = true;
    loadNexaSession()
      .then(async (session) => {
        if (!alive) return;
        if (!session) { router.replace('/sign-in'); return; }
        setToken(session.accessToken);
        try { await refresh(session.accessToken); } catch { if (alive) setError('Controle da Maya indisponível para esta conta.'); }
      })
      .catch(() => { if (alive) setError('Não foi possível verificar a sessão.'); });
    return () => { alive = false; };
  }, [refresh]);

  async function run(fn: (accessToken: string) => Promise<unknown>, okMsg?: string) {
    if (!token) return;
    setBusy(true); setError(''); setResult('');
    try {
      await fn(token);
      await refresh(token);
      if (okMsg) setResult(okMsg);
    } catch (e: any) {
      setError(e?.message || 'Não foi possível concluir. Tente novamente.');
    } finally { setBusy(false); }
  }

  const level2 = state?.level === 2;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Maya · Controle</Text>
      <Text style={styles.text}>
        Nível {state?.level ?? 1} — {level2 ? 'a Maya pode executar ações internas (organizar, resumir, rascunhar).' : 'a Maya só prepara; nada executa sem a sua aprovação.'}
      </Text>
      <Text style={styles.text}>Execução financeira: sempre desligada. A Maya não move dinheiro, não envia mensagens e não agenda nada sozinha.</Text>

      {!state && !error ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {result ? <Text style={styles.ok}>{result}</Text> : null}

      {state && !level2 ? (
        <Pressable disabled={busy} style={styles.button} onPress={() => run((t) => nexaApi.grantMayaLevel2(t, LEVEL2_ACTIONS.map((a) => a.id)), 'Nível 2 delegado. Revogue quando quiser, aqui mesmo.')}>
          <Text style={styles.buttonText}>Delegar Nível 2 (ações internas)</Text>
        </Pressable>
      ) : null}
      {state && level2 ? (
        <Pressable disabled={busy} style={[styles.button, styles.danger]} onPress={() => run((t) => nexaApi.revokeMayaDelegation(t), 'Delegação revogada. A Maya voltou ao Nível 1.')}>
          <Text style={styles.buttonText}>Revogar Nível 2</Text>
        </Pressable>
      ) : null}

      {state && level2 ? (
        <View>
          <Text style={styles.subtitle}>Fazer agora (interno, reversível)</Text>
          <Pressable disabled={busy} style={styles.button} onPress={() => run((t) => nexaApi.runMayaAction(t, 'organize_tasks'), 'Tarefas organizadas por prazo.')}>
            <Text style={styles.buttonText}>Organizar tarefas por prazo</Text>
          </Pressable>
          <Pressable disabled={busy} style={styles.button} onPress={() => run((t) => nexaApi.runMayaAction(t, 'prepare_day_briefing'), 'Briefing do dia montado.')}>
            <Text style={styles.buttonText}>Montar briefing do dia</Text>
          </Pressable>
          <TextInput style={styles.input} placeholder="Follow-up para quem? (ex.: Ana)" placeholderTextColor={colors.muted} value={followupFor} onChangeText={setFollowupFor} />
          <Pressable disabled={busy} style={styles.button} onPress={() => run((t) => nexaApi.runMayaAction(t, 'draft_followup', followupFor || undefined), 'Rascunho criado — revise antes de enviar.')}>
            <Text style={styles.buttonText}>Rascunhar follow-up ({state.draftsToday}/5 hoje)</Text>
          </Pressable>

          <Text style={styles.subtitle}>Rotinas (só dentro do app)</Text>
          <TextInput style={styles.input} placeholder="Horário HH:MM" placeholderTextColor={colors.muted} value={routineTime} onChangeText={setRoutineTime} />
          <Pressable disabled={busy} style={styles.button} onPress={() => run((t) => nexaApi.addMayaRoutine(t, 'daily_briefing', routineTime), 'Rotina de briefing diário criada.')}>
            <Text style={styles.buttonText}>Briefing diário às {routineTime}</Text>
          </Pressable>
          <Pressable disabled={busy} style={styles.button} onPress={() => run((t) => nexaApi.addMayaRoutine(t, 'weekly_review', '18:00'), 'Revisão semanal (sexta, 18h) criada.')}>
            <Text style={styles.buttonText}>Revisão semanal (sexta, 18h)</Text>
          </Pressable>
          {(state.routines ?? []).map((r: MayaRoutine) => (
            <View key={r.id} style={styles.card}>
              <Text style={styles.text}>{r.kind === 'daily_briefing' ? 'Briefing diário' : 'Revisão semanal'} · {r.time} · {r.enabled ? 'ativa' : 'pausada'}</Text>
              <Pressable disabled={busy} onPress={() => run((t) => nexaApi.removeMayaRoutine(t, r.id), 'Rotina removida.')}><Text style={styles.link}>Remover</Text></Pressable>
            </View>
          ))}

          <Text style={styles.subtitle}>Memória (opt-in)</Text>
          <Text style={styles.text}>{state.memoryOptIn ? 'A Maya lembra suas preferências. Desligar apaga tudo.' : 'Memória desligada: cada conversa começa do zero.'}</Text>
          <Pressable disabled={busy} style={styles.button} onPress={() => run((t) => nexaApi.setMayaMemory(t, !state.memoryOptIn, state.memoryOptIn ? {} : { tone: 'direto' }), state.memoryOptIn ? 'Memória apagada.' : 'Memória ativada (opt-in).')}>
            <Text style={styles.buttonText}>{state.memoryOptIn ? 'Desligar memória e apagar tudo' : 'Ativar memória (opt-in)'}</Text>
          </Pressable>
        </View>
      ) : null}

      {actions.length > 0 ? (
        <View>
          <Text style={styles.subtitle}>Registro de ações</Text>
          {actions.slice(0, 20).map((a) => (
            <View key={a.id} style={styles.card}>
              <Text style={styles.text}>• {a.detail}</Text>
              <Text style={[styles.text, styles.muted]}>{new Date(a.createdAt).toLocaleString('pt-BR')} · Nível {a.levelAtTime}</Text>
              {a.draft ? <Text style={styles.text}>Rascunho: {a.draft.title} — {a.draft.body}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
      {busy ? <ActivityIndicator color={colors.primary} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, padding: spacing.lg, backgroundColor: colors.background, gap: spacing.md },
  title: { color: colors.text, fontSize: 23, fontWeight: '700' },
  subtitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: spacing.md },
  text: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  muted: { fontSize: 13 },
  error: { color: colors.danger },
  ok: { color: colors.success },
  link: { color: colors.cyan, fontWeight: '700' },
  button: { backgroundColor: colors.primary, padding: 15, borderRadius: 12 },
  danger: { backgroundColor: colors.danger },
  buttonText: { color: colors.white, fontWeight: '700', textAlign: 'center' },
  input: { backgroundColor: colors.panel, color: colors.text, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14 },
  card: { backgroundColor: colors.panel, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 14, gap: 6, marginTop: spacing.sm },
});
