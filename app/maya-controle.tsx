import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { config } from '@/config';
import { loadNexaSession } from '@/lib/session';
import {
  MayaActionLogItem,
  MayaAuthorityState,
  MayaPreparedIntent,
  nexaApi,
} from '@/lib/api';
import { colors, spacing } from '@/theme';

/**
 * Maya · Controle e conselheira (Nível 2 gated).
 * Entrada só aparece com EXPO_PUBLIC_NEXA_MAYA_LEVEL2_ENABLED='true'
 * e o backend recusa sem as flags próprias — mergear não muda nada
 * para o cliente. A Maya organiza, resume, rascunha e PREPARA
 * intenção de compra/venda; nunca executa nem move dinheiro.
 * Confirmação é sempre do cliente, no fluxo da Nexa.
 */
const LEVEL2_ACTIONS = [
  'organize_tasks',
  'prepare_day_briefing',
  'draft_followup',
] as const;

const ASSETS = [
  { id: 'WBTC', label: 'WBTC (wrapped, não é BTC nativo)' },
  { id: 'WETH', label: 'WETH (wrapped, não é ETH nativo)' },
  { id: 'USDC', label: 'USDC (dólar digital)' },
] as const;

export default function MayaControleScreen() {
  // Gate também na rota (30/12): deep link sem a flag não abre a tela;
  // o backend continua recusando sem as flags dele.
  if (!config.mayaLevel2Enabled) {
    return (
      <ScrollView contentContainerStyle={styles.page}>
        <Text style={styles.title}>Maya · Controle</Text>
        <Text style={styles.text}>
          Este controle ainda não está liberado neste build. A Maya segue
          disponível no assistente, preparando e orientando — quem confirma
          e assina é sempre você.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          style={styles.button}
          onPress={() => router.back()}
        >
          <Text style={styles.buttonText}>Voltar</Text>
        </Pressable>
      </ScrollView>
    );
  }
  return <MayaControleInner />;
}

function MayaControleInner() {
  const [token, setToken] = useState('');
  const [state, setState] = useState<MayaAuthorityState | null>(null);
  const [actions, setActions] = useState<MayaActionLogItem[]>([]);
  const [feed, setFeed] = useState<Array<{ id: string; title: string; summary: string }>>([]);
  const [intent, setIntent] = useState<MayaPreparedIntent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState('');
  const [followupFor, setFollowupFor] = useState('');
  const [asset, setAsset] = useState<'WBTC' | 'WETH' | 'USDC'>('WBTC');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [amount, setAmount] = useState('500');

  const refresh = useCallback(async (accessToken: string) => {
    const [authority, log] = await Promise.all([
      nexaApi.mayaAuthority(accessToken),
      nexaApi.mayaActions(accessToken),
    ]);
    setState(authority.state);
    setActions(log.actions ?? []);
    if (authority.state.advisorEnabled) {
      // Uso zerado até a fiação com o ledger de swap: o backend aplica
      // a dupla trava sobre o snapshot informado e registra a recusa.
      const usage = { exposureBrl: 0, monthGrossBrl: 0, irStatus: 'none' as const };
      const dayFeed = await nexaApi.mayaAdvisorFeed(accessToken, usage);
      setFeed(dayFeed.items ?? []);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    loadNexaSession()
      .then(async (session) => {
        if (!alive) return;
        if (!session) {
          router.replace('/sign-in');
          return;
        }
        setToken(session.accessToken);
        try {
          await refresh(session.accessToken);
        } catch {
          if (alive) setError('Controle da Maya indisponível para esta conta.');
        }
      })
      .catch(() => {
        if (alive) setError('Não foi possível verificar a sessão.');
      });
    return () => {
      alive = false;
    };
  }, [refresh]);

  async function run(fn: (t: string) => Promise<unknown>, okMsg?: string) {
    if (!token) return;
    setBusy(true);
    setError('');
    setResult('');
    try {
      await fn(token);
      await refresh(token);
      if (okMsg) setResult(okMsg);
    } catch (e: any) {
      setError(e?.message || 'Não foi possível concluir. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  async function prepare() {
    if (!token) return;
    setBusy(true);
    setError('');
    setIntent(null);
    try {
      const amountBrl = Number(String(amount).replace(',', '.'));
      const usage = { exposureBrl: 0, monthGrossBrl: 0, irStatus: 'none' as const };
      const response = await nexaApi.mayaPrepareTrade(token, {
        asset,
        side,
        amountBrl,
        usage,
      });
      if (response.success && response.intent) {
        setIntent(response.intent);
        await refresh(token);
      } else {
        setError(response.message || 'A Maya não preparou essa intenção.');
      }
    } catch (e: any) {
      setError(e?.message || 'Não foi possível preparar. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  const level2 = state?.level === 2;

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Maya · Controle</Text>
      <Text style={styles.text}>
        Nível {state?.level ?? 1} —{' '}
        {level2
          ? 'a Maya pode executar ações internas (organizar, resumir, rascunhar).'
          : 'a Maya só prepara; nada executa sem a sua aprovação.'}
      </Text>
      <Text style={styles.text}>
        Execução financeira: sempre desligada. A Maya não move dinheiro, não
        envia mensagens e não agenda nada sozinha. Sem promessa de rendimento.
      </Text>

      {!state && !error ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {result ? <Text style={styles.ok}>{result}</Text> : null}

      {state && !level2 ? (
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Delegar Nível 2 para a Maya"
          style={styles.button}
          onPress={() =>
            run(
              (t) => nexaApi.grantMayaLevel2(t, [...LEVEL2_ACTIONS]),
              'Nível 2 delegado. Revogue quando quiser, aqui mesmo.',
            )
          }
        >
          <Text style={styles.buttonText}>Delegar Nível 2 (ações internas)</Text>
        </Pressable>
      ) : null}
      {state && level2 ? (
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Revogar Nível 2 da Maya"
          style={[styles.button, styles.danger]}
          onPress={() =>
            run((t) => nexaApi.revokeMayaDelegation(t), 'Delegação revogada. A Maya voltou ao Nível 1.')
          }
        >
          <Text style={styles.buttonText}>Revogar Nível 2</Text>
        </Pressable>
      ) : null}

      {state && level2 ? (
        <View>
          <Text style={styles.subtitle}>Fazer agora (interno, reversível)</Text>
          <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Organizar tarefas por prazo" style={styles.button} onPress={() => run((t) => nexaApi.runMayaAction(t, 'organize_tasks'), 'Tarefas organizadas por prazo.')}>
            <Text style={styles.buttonText}>Organizar tarefas por prazo</Text>
          </Pressable>
          <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Montar briefing do dia" style={styles.button} onPress={() => run((t) => nexaApi.runMayaAction(t, 'prepare_day_briefing'), 'Briefing do dia montado.')}>
            <Text style={styles.buttonText}>Montar briefing do dia</Text>
          </Pressable>
          <TextInput
            style={styles.input}
            placeholder="Follow-up para quem? (ex.: Ana)"
            placeholderTextColor={colors.muted}
            value={followupFor}
            onChangeText={setFollowupFor}
          />
          <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Rascunhar follow-up" style={styles.button} onPress={() => run((t) => nexaApi.runMayaAction(t, 'draft_followup', followupFor || undefined), 'Rascunho criado — revise antes de enviar.')}>
            <Text style={styles.buttonText}>
              Rascunhar follow-up ({state.draftsToday}/{state.maxDraftsPerDay} hoje)
            </Text>
          </Pressable>

          <Text style={styles.subtitle}>Memória (opt-in)</Text>
          <Text style={styles.text}>
            {state.memoryOptIn
              ? 'A Maya lembra suas preferências. Desligar apaga tudo.'
              : 'Memória desligada: cada conversa começa do zero.'}
          </Text>
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={state.memoryOptIn ? 'Desligar memória e apagar tudo' : 'Ativar memória'}
            style={styles.button}
            onPress={() =>
              run(
                (t) => nexaApi.setMayaMemory(t, !state.memoryOptIn, state.memoryOptIn ? {} : { tone: 'direto' }),
                state.memoryOptIn ? 'Memória apagada.' : 'Memória ativada (opt-in).',
              )
            }
          >
            <Text style={styles.buttonText}>
              {state.memoryOptIn ? 'Desligar memória e apagar tudo' : 'Ativar memória (opt-in)'}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {state?.advisorEnabled ? (
        <View>
          <Text style={styles.subtitle}>Conselheira: preparar compra/venda</Text>
          <Text style={styles.text}>
            A Maya prepara a intenção e você confirma no fluxo da Nexa, com
            preço e taxas na tela. Limite de R$ 10 mil para BTC/ETH/PAXG/Earn
            até IR apresentado e analisado.
          </Text>
          {ASSETS.map((a) => (
            <Pressable
              key={a.id}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Selecionar ${a.label}`}
              style={[styles.button, asset === a.id ? styles.selected : styles.unselected]}
              onPress={() => setAsset(a.id)}
            >
              <Text style={styles.buttonText}>{a.label}</Text>
            </Pressable>
          ))}
          <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Alternar compra ou venda" style={styles.button} onPress={() => setSide(side === 'buy' ? 'sell' : 'buy')}>
            <Text style={styles.buttonText}>{side === 'buy' ? 'Compra' : 'Venda'} (toque para trocar)</Text>
          </Pressable>
          <TextInput
            style={styles.input}
            placeholder="Valor em R$ (mín. 150)"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
          />
          <Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Preparar intenção com a Maya" style={styles.button} onPress={prepare}>
            <Text style={styles.buttonText}>Preparar intenção (não executa)</Text>
          </Pressable>
          {intent ? (
            <View style={styles.card}>
              <Text style={styles.text}>
                Preparado: {intent.side === 'buy' ? 'compra' : 'venda'} de{' '}
                {intent.assetLabel}, R$ {intent.amountBrl.toFixed(2)}, spread{' '}
                {intent.spreadPercent}%. Expira em{' '}
                {new Date(intent.expiresAt).toLocaleTimeString('pt-BR')}.
              </Text>
              {intent.warnings.map((w) => (
                <Text key={w} style={styles.text}>• {w}</Text>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Revisar e confirmar no fluxo de converter"
                style={styles.button}
                onPress={() =>
                  router.push(
                    `/(app)/buy-crypto?asset=${encodeURIComponent(intent.asset)}&side=${intent.side}&amount=${intent.amountBrl}` as any,
                  )
                }
              >
                <Text style={styles.buttonText}>
                  Revisar e confirmar em Converter (você assina)
                </Text>
              </Pressable>
              <Text style={[styles.text, styles.muted]}>
                A Maya só preparou. Nada é executado sem você revisar o preço
                completo e assinar na sua carteira.
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {feed.length > 0 ? (
        <View>
          <Text style={styles.subtitle}>Atenção do dia</Text>
          {feed.map((item) => (
            <View key={item.id} style={styles.card}>
              <Text style={styles.text}>{item.title}</Text>
              <Text style={[styles.text, styles.muted]}>{item.summary}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {actions.length > 0 ? (
        <View>
          <Text style={styles.subtitle}>Registro de ações</Text>
          {actions.slice(0, 20).map((a) => (
            <View key={a.id} style={styles.card}>
              <Text style={styles.text}>• {a.detail}</Text>
              <Text style={[styles.text, styles.muted]}>
                {new Date(a.createdAt).toLocaleString('pt-BR')} · Nível {a.levelAtTime}
              </Text>
              {a.draft ? (
                <Text style={styles.text}>
                  Rascunho: {a.draft.title} — {a.draft.body}
                </Text>
              ) : null}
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
  button: { backgroundColor: colors.primary, padding: 15, borderRadius: 12, marginBottom: spacing.sm },
  selected: { backgroundColor: colors.primary },
  unselected: { backgroundColor: colors.panelSoft },
  danger: { backgroundColor: colors.danger },
  buttonText: { color: colors.white, fontWeight: '700', textAlign: 'center' },
  input: {
    backgroundColor: colors.panel,
    color: colors.text,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: spacing.sm,
  },
  card: {
    backgroundColor: colors.panel,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: spacing.sm,
    gap: 4,
  },
});
