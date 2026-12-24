import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Text, StyleSheet, View } from 'react-native';

import {
  ActionButton,
  Badge,
  Card,
  Eyebrow,
  Paragraph,
  Screen,
  Title,
} from '@/components/ui';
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
          A cobrança é em USDC, pela cotação do momento, e precisa ser autorizada por você. A Nexa não movimenta o seu cofre sem a sua autorização.
        </Text>
      </Card>

      <Card>
        <Text style={styles.title}>Benefícios</Text>
        <Text style={styles.text}>• Taxa de conversão de 2,99% (padrão: 3,99%), mínimo de R$ 150 por conversão</Text>
        <Text style={styles.text}>• Rewards: condições conforme o produto e o plano</Text>
        <Text style={styles.text}>• Atendimento prioritário</Text>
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
});
