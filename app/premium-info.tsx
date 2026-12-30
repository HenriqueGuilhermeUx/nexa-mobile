import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, Text, StyleSheet, View } from 'react-native';

import {
  ActionButton,
  Badge,
  Card,
  Eyebrow,
  Paragraph,
  Screen,
  Title,
} from '@/components/ui';
import { config } from '@/config';
import { nexaApi } from '@/lib/api';
import {
  parsePremiumStatus,
  premiumStatusCopy,
  type PremiumStatus,
} from '@/lib/premiumStatus';
import { loadNexaSession } from '@/lib/session';
import { colors, spacing } from '@/theme';

type StatusContext = 'loading' | 'no-session' | 'error' | 'ready';

export default function PremiumInfoScreen() {
  // Status real da conta via GET /user/me (contrato já usado em Rewards).
  // Fail-closed: sem confirmação válida do backend, a tela não afirma
  // Premium ativo nem promete a taxa de 2,99%. Nenhuma cobrança é
  // disparada por esta tela.
  const [status, setStatus] = useState<PremiumStatus>({
    kind: 'unknown',
    premiumUntil: null,
    daysRemaining: null,
  });
  const [context, setContext] = useState<StatusContext>('loading');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState('');
  const [actionError, setActionError] = useState('');

  // Assinatura completa gated (30/12): só chama o backend com a flag de
  // assinatura E a execução ligadas. Fora disso, nenhum botão cobra,
  // consente ou cancela — a tela é leitura de status + preço na cara.
  const subscriptionEnabled =
    config.premiumSubscriptionEnabled && config.financialExecutionEnabled;

  async function runPremiumAction(kind: 'subscribe' | 'cancel' | 'revoke') {
    setActionError('');
    setActionMessage('');
    if (!subscriptionEnabled) {
      setActionMessage(
        'A assinatura Premium abre no gate de abertura (homologação + compra real conferida). Nada foi cobrado ou alterado agora.',
      );
      return;
    }
    if (kind === 'subscribe' && !consent) {
      setActionError('Autorize a cobrança mensal em USDC para assinar.');
      return;
    }
    setBusy(true);
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Entre na sua conta para gerenciar o Premium.');
      if (kind === 'subscribe') {
        await nexaApi.premiumConsent(session.accessToken, 'premium-usdc-v1');
        await nexaApi.premiumSubscribe(
          session.accessToken,
          `premium-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        );
        setActionMessage('Premium assinado. O recibo aparece no seu histórico.');
      } else if (kind === 'cancel') {
        await nexaApi.premiumCancel(session.accessToken);
        setActionMessage('Cancelamento registrado. O período já pago continua valendo até o fim.');
      } else {
        await nexaApi.premiumRevokeConsent(session.accessToken);
        setActionMessage('Autorização de cobrança revogada. Nenhuma renovação automática será feita.');
      }
    } catch (caught) {
      setActionError(
        caught instanceof Error ? caught.message : 'Não foi possível concluir agora.',
      );
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const session = await loadNexaSession();
        if (!session) {
          if (!cancelled) setContext('no-session');
          return;
        }
        const me = await nexaApi.me(session.accessToken);
        if (cancelled) return;
        setStatus(parsePremiumStatus(me));
        setContext('ready');
      } catch {
        if (!cancelled) setContext('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const copy = premiumStatusCopy(status, context);
  const badgeTone =
    context === 'ready' && status.kind === 'active'
      ? 'success'
      : context === 'ready' && status.kind === 'expired'
        ? 'warning'
        : 'info';

  return (
    <Screen>
      <Eyebrow>NEXA PREMIUM</Eyebrow>
      <Title>Premium, sem mudar sua autonomia.</Title>

      <Card style={styles.statusCard}>
        <View
          accessible
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${copy.badge}. ${copy.title} ${copy.body}`}
        >
          <Badge tone={badgeTone}>{copy.badge}</Badge>
          <Text style={[styles.title, styles.statusTitle]}>{copy.title}</Text>
          <Text style={styles.text}>{copy.body}</Text>
        </View>
      </Card>
      <Paragraph>
        O Premium baixa sua taxa de conversão de 3,99% para 2,99%, nos dois sentidos. Preço na cara, sem clube e sem letra miúda.
      </Paragraph>

      <Card style={styles.priceCard}>
        <Text style={styles.goldLabel}>ASSINATURA</Text>
        <Text style={styles.price}>R$ 19,90/mês</Text>
        <Text style={styles.text}>
          Pré-pago: você paga o mês e usa o mês. Não há vencimento escondido nem multa para cancelar — o período já pago continua valendo até o fim. A economia de 1 ponto percentual empata a mensalidade ao converter cerca de R$ 1.990 no mês.
        </Text>
      </Card>

      <Card>
        <Text style={styles.title}>Como a cobrança funciona</Text>
        <Text style={styles.text}>
          A cobrança é em USDC convertido, pela cotação do momento, direto
          na Nexa (sem Efí/Pix Automático) e só com a sua autorização
          revogável. A Nexa não movimenta o seu cofre sem você.
        </Text>
        <Text style={styles.text}>
          Primeira mensalidade: o aporte para pagá-la ainda é no plano
          padrão (3,99%); renovações já são Premium (2,99%). O custo total
          aparece antes de você aportar — sem taxa surpresa.
        </Text>
        <Text style={styles.text}>
          Vencimento no aniversário da assinatura. Avisamos 7, 3 e 1 dia
          antes. Se faltar saldo, há carência de 5 dias com o Premium ativo
          e novas tentativas; sem saldo ao fim da carência, o Premium
          suspende sem saldo negativo e sem débito parcial.
        </Text>
      </Card>

      <Card>
        <Text style={styles.title}>Assinar, cancelar, revogar</Text>
        <Pressable
          style={styles.consentRow}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
          accessibilityLabel="Autorizar a cobrança mensal do Premium em USDC convertido"
          disabled={busy}
          onPress={() => setConsent(!consent)}
        >
          <View style={[styles.checkbox, consent && styles.checkboxChecked]}>
            <Text style={styles.checkmark}>{consent ? '✓' : ''}</Text>
          </View>
          <Text style={styles.consentLabel}>
            Autorizo a cobrança mensal de R$ 19,90 em USDC convertido, na
            cotação do momento. Posso revogar quando quiser; o período já
            pago continua valendo.
          </Text>
        </Pressable>
        {actionMessage ? (
          <Text accessibilityLiveRegion="polite" style={styles.text}>{actionMessage}</Text>
        ) : null}
        {actionError ? (
          <Text accessibilityLiveRegion="assertive" style={styles.errorText}>{actionError}</Text>
        ) : null}
        <ActionButton
          label={subscriptionEnabled ? 'Assinar Premium — R$ 19,90/mês' : 'Assinatura abre no gate de abertura'}
          loading={busy}
          onPress={() => runPremiumAction('subscribe')}
        />
        <ActionButton
          label="Cancelar assinatura"
          variant="secondary"
          disabled={busy}
          onPress={() => runPremiumAction('cancel')}
        />
        <ActionButton
          label="Revogar autorização de cobrança"
          variant="secondary"
          disabled={busy}
          onPress={() => runPremiumAction('revoke')}
        />
      </Card>

      <Card>
        <Text style={styles.title}>Benefícios</Text>
        <Text style={styles.text}>• Taxa de conversão de 2,99% (padrão: 3,99%), mínimo de R$ 150 por conversão</Text>
        <Text style={styles.text}>• Rewards: condições conforme o produto e o plano</Text>
        <Text style={styles.text}>• Recursos Premium identificados no próprio app</Text>
      </Card>

      <Card>
        <Text style={styles.title}>Identidade visual</Text>
        <Text style={styles.text}>
          O dourado é reservado ao Premium. Clientes Standard usam a identidade roxa da Nexa.
        </Text>
      </Card>

      <ActionButton label="Voltar" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusCard: {
    borderColor: colors.borderStrong,
  },
  statusTitle: {
    marginTop: spacing.sm,
  },
  priceCard: {
    backgroundColor: '#15130E',
    borderColor: '#8A6B2D',
  },
  goldLabel: {
    color: '#D8BC7A',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: spacing.sm,
  },
  price: {
    color: '#D8BC7A',
    fontSize: 30,
    fontWeight: '900',
    marginBottom: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '900',
    marginBottom: spacing.sm,
  },
  text: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 4,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.sm,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: colors.primary },
  checkmark: { color: colors.white, fontWeight: '900' },
  consentLabel: { color: colors.text, flex: 1, lineHeight: 20 },
  errorText: { color: colors.danger, lineHeight: 20, marginBottom: spacing.sm },
});
