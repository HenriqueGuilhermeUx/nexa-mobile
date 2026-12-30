import { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { ActionButton, Badge, Card, Eyebrow, Paragraph, Screen, Title } from '@/components/ui';
import { nexaApi, PixRedemption } from '@/lib/api';
import { loadNexaSession } from '@/lib/session';
import { colors, radius, spacing } from '@/theme';

type ActivityItem =
  | { kind: 'deposit'; date: string; value: any }
  | { kind: 'order'; date: string; value: any }
  | { kind: 'redemption'; date: string; value: PixRedemption };

function brl(value: unknown) {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function usdc(value: unknown) {
  return `${Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  })} USDC`;
}

function dateOf(value: any) {
  return String(value?.completedAt || value?.updatedAt || value?.createdAt || new Date(0).toISOString());
}

function statusTone(status?: string | null): 'success' | 'warning' | 'danger' | 'info' {
  const normalized = String(status || '').toLowerCase();
  if (['completed', 'available', 'succeeded'].includes(normalized)) return 'success';
  if (['failed', 'cancelled', 'expired', 'review', 'manual_review'].includes(normalized)) return 'danger';
  if (['processing', 'sending', 'pix_received', 'awaiting_provider', 'awaiting_onchain_confirmation'].includes(normalized)) return 'info';
  return 'warning';
}

function redemptionLabel(status?: string | null) {
  const normalized = String(status || '').toLowerCase();
  const labels: Record<string, string> = {
    pending: 'Solicitado',
    processing: 'Processando',
    completed: 'Pix enviado',
    failed: 'Não concluído',
    cancelled: 'Cancelado',
    expired: 'Expirado',
  };
  return labels[normalized] || 'Registrado';
}

function KeyRow({ label, value, selectable = false }: { label: string; value: string; selectable?: boolean }) {
  return (
    <View style={styles.rule}>
      <Text style={styles.ruleLabel}>{label}</Text>
      <Text selectable={selectable} style={styles.ruleValue}>{value}</Text>
    </View>
  );
}

function DepositCard({ deposit }: { deposit: any }) {
  const live = deposit.walletFirstStatus || null;
  const stage = String(live?.stage || '').toLowerCase();
  const label = live?.label || (deposit.status === 'paid' ? 'Pix recebido' : 'Processando');
  const completed = stage === 'available' || live?.completed === true;

  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.type}>ENTRADA VIA PIX</Text>
          <Text style={styles.date}>
            {deposit.createdAt ? new Date(deposit.createdAt).toLocaleString('pt-BR') : '—'}
          </Text>
        </View>
        <Badge tone={statusTone(stage || deposit.status)}>{String(label).toUpperCase()}</Badge>
      </View>

      <Text style={styles.amount}>{brl(deposit.amountBrl)}</Text>
      <View style={styles.settlementBox}>
        <Text style={styles.settlementTitle}>{completed ? 'Disponível' : 'Andamento'}</Text>
        <Text style={styles.settlementValue}>
          {completed && Number(live?.quotedUsdc || 0) > 0
            ? usdc(live.quotedUsdc)
            : label}
        </Text>
        <Text style={styles.settlementExplanation}>
          {completed
            ? 'Entrega confirmada na sua carteira.'
            : 'A Nexa acompanha a operação automaticamente. Você não precisa escolher rede nem endereço.'}
        </Text>
      </View>

      {Number(live?.quotedUsdc || 0) > 0 && !completed ? (
        <KeyRow label="USDC em processamento" value={usdc(live.quotedUsdc)} />
      ) : null}
      <DetailRows value={deposit} />
    </Card>
  );
}

function RedemptionCard({ redemption }: { redemption: PixRedemption }) {
  const completed = String(redemption.status).toLowerCase() === 'completed';
  const finalPayout = redemption.settledAmountBrl;
  const estimatedPayout = redemption.estimatedAmountBrl ?? redemption.amountBrl;

  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.type}>USDC → PIX</Text>
          <Text style={styles.date}>
            {redemption.createdAt ? new Date(redemption.createdAt).toLocaleString('pt-BR') : '—'}
          </Text>
        </View>
        <Badge tone={statusTone(redemption.status)}>
          {redemptionLabel(redemption.status).toUpperCase()}
        </Badge>
      </View>

      <Text style={styles.amount}>{usdc(redemption.amountUsdc)}</Text>
      <View style={styles.settlementBox}>
        <Text style={styles.settlementTitle}>{completed ? 'Valor enviado' : 'Estimativa'}</Text>
        <Text style={styles.settlementValue}>
          {brl(completed ? finalPayout ?? redemption.amountBrl : estimatedPayout)}
        </Text>
        <Text style={styles.settlementExplanation}>
          {completed
            ? 'Resgate concluído e Pix conciliado.'
            : 'O valor final será confirmado depois da venda e da conciliação.'}
        </Text>
      </View>
      {completed && redemption.endToEndId ? (
        <KeyRow label="Comprovante Pix" value={String(redemption.endToEndId)} selectable />
      ) : null}
      {redemption.failureReason ? (
        <Text style={styles.failure}>A operação precisa de atenção da Nexa antes de continuar.</Text>
      ) : null}
      <DetailRows value={redemption} />
    </Card>
  );
}

function OrderCard({ order }: { order: any }) {
  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.type}>CONVERSÃO / ATIVO</Text>
          <Text style={styles.date}>
            {order.createdAt ? new Date(order.createdAt).toLocaleString('pt-BR') : '—'}
          </Text>
        </View>
        <Badge tone={statusTone(order.status)}>
          {['completed','available','succeeded'].includes(String(order.status || '').toLowerCase())
            ? 'CONCLUÍDO'
            : ['failed','cancelled','expired'].includes(String(order.status || '').toLowerCase())
              ? 'NÃO CONCLUÍDO'
              : 'PROCESSANDO'}
        </Badge>
      </View>
      <Text style={styles.amount}>
        {order.grossBrl !== undefined && order.grossBrl !== null
          ? brl(order.grossBrl)
          : usdc(order.amountUsdc)}
      </Text>
      <DetailRows value={order} />
    </Card>
  );
}

function DetailRows({ value }: { value: any }) {
  const [open, setOpen] = useState(false);
  const rows: Array<[string, string]> = [
    ['Identificador', String(value?.id || '—')],
    ['Status', String(value?.status || value?.walletFirstStatus?.stage || '—')],
    ['Taxa', value?.feeBrl != null ? brl(value.feeBrl) : value?.feePercent != null ? `${value.feePercent}%` : '—'],
    ['Cotação', value?.rateBrl != null ? `R$ ${Number(value.rateBrl).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}` : value?.nexaRateBrl != null ? `R$ ${Number(value.nexaRateBrl).toLocaleString('pt-BR', { maximumFractionDigits: 4 })}` : '—'],
    ['Comprovante Pix', String(value?.endToEndId || '—')],
    ['Hash', String(value?.txHash || value?.transactionHash || '—')],
    ['Protocolo', String(value?.traceId || value?.externalId || '—')],
  ];
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? 'Ocultar detalhes da operação' : 'Ver detalhes e comprovante da operação'}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 44, justifyContent: 'center' }}
      >
        <Text style={{ color: colors.cyan, fontWeight: '800' }}>
          {open ? 'Ocultar detalhes' : 'Detalhes e comprovante'}
        </Text>
      </Pressable>
      {open ? (
        <>
          {rows.map(([label, rowValue]) => (
            <KeyRow key={label} label={label} value={rowValue} selectable />
          ))}
          <ActionButton
            label="Falar sobre esta operação"
            variant="secondary"
            onPress={() => router.push('/central-nexa?topic=operacao' as any)}
          />
        </>
      ) : null}
    </View>
  );
}

type ActivityFilter = 'all' | 'deposit' | 'order' | 'redemption' | 'reais' | 'cofre';

const FILTERS: Array<{ key: ActivityFilter; label: string }> = [
  { key: 'all', label: 'Todos' },
  { key: 'reais', label: 'Conta em reais' },
  { key: 'cofre', label: 'Cofre dólar digital' },
  { key: 'deposit', label: 'Entradas' },
  { key: 'order', label: 'Conversões' },
  { key: 'redemption', label: 'Saques' },
];

export default function ActivityScreen() {
  const [filter, setFilter] = useState<ActivityFilter>('all');
  const [orders, setOrders] = useState<any[]>([]);
  const [redemptions, setRedemptions] = useState<PixRedemption[]>([]);
  const [deposits, setDeposits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [partial, setPartial] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');
      const [ordersResult, redemptionsResult, depositsResult] = await Promise.allSettled([
        nexaApi.listOrders(session.accessToken),
        nexaApi.listPixRedemptions(session.accessToken),
        nexaApi.listFiatDeposits(session.accessToken),
      ]);

      setOrders(ordersResult.status === 'fulfilled' ? ordersResult.value?.orders || [] : []);
      setRedemptions(
        redemptionsResult.status === 'fulfilled' && Array.isArray(redemptionsResult.value)
          ? redemptionsResult.value
          : [],
      );

      const rawDeposits =
        depositsResult.status === 'fulfilled' && Array.isArray(depositsResult.value)
          ? depositsResult.value
          : [];
      const recentDeposits = rawDeposits.slice(0, 20);
      const enriched = await Promise.all(
        recentDeposits.map(async (deposit: any) => {
          const correlationID = String(deposit?.externalId || '').trim();
          if (!correlationID.startsWith('nexa_v15_')) return deposit;
          try {
            const walletFirstStatus = await nexaApi.getWalletFirstPixStatus(
              session.accessToken,
              correlationID,
            );
            return { ...deposit, walletFirstStatus };
          } catch {
            return deposit;
          }
        }),
      );
      setDeposits(enriched);

      setPartial(
        [ordersResult, redemptionsResult, depositsResult].some(
          (result) => result.status === 'rejected',
        ),
      );
      if (
        ordersResult.status === 'rejected' &&
        redemptionsResult.status === 'rejected' &&
        depositsResult.status === 'rejected'
      ) {
        throw ordersResult.reason;
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível carregar o histórico.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const activity = useMemo<ActivityItem[]>(
    () =>
      [
        ...deposits.map((value) => ({ kind: 'deposit' as const, date: dateOf(value), value })),
        ...orders.map((value) => ({ kind: 'order' as const, date: dateOf(value), value })),
        ...redemptions.map((value) => ({ kind: 'redemption' as const, date: dateOf(value), value })),
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [deposits, orders, redemptions],
  );

  const visibleActivity =
    filter === 'all'
      ? activity
      : filter === 'reais'
        ? activity.filter((item) => item.kind === 'deposit' || item.kind === 'redemption')
        : filter === 'cofre'
          ? activity.filter((item) => item.kind === 'order' || item.kind === 'redemption')
          : activity.filter((item) => item.kind === filter);

  function exportCsv() {
    const lines = [
      'data;tipo;status;valor_brl;valor_usdc;identificador',
      ...visibleActivity.map((item) => {
        const value: any = item.value;
        return [
          item.date,
          item.kind,
          String(value?.status || ''),
          String(value?.amountBrl ?? value?.grossBrl ?? '').replace('.', ','),
          String(value?.amountUsdc ?? '').replace('.', ','),
          String(value?.id || ''),
        ].join(';');
      }),
    ];
    void Share.share({ title: 'Nexa · extrato (CSV)', message: lines.join('\n') });
  }

  return (
    <Screen
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />
      }
    >
      <Eyebrow>HISTÓRICO</Eyebrow>
      <Title>Histórico</Title>
      <Paragraph>
        Acompanhe entradas, conversões e saques com status simples. Detalhes técnicos ficam em segundo plano.
      </Paragraph>

      <View style={styles.filters}>
        {FILTERS.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={`Filtrar por ${item.label}`}
            accessibilityState={{ selected: filter === item.key }}
            onPress={() => setFilter(item.key)}
            style={[
              styles.filterChip,
              filter === item.key ? styles.filterChipActive : null,
            ]}
          >
            <Text
              style={[
                styles.filterText,
                filter === item.key ? styles.filterTextActive : null,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {partial && !error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          Parte do histórico não carregou agora. O que aparece pode estar
          incompleto — puxe para atualizar.
        </Text>
      ) : null}
      {visibleActivity.length ? (
        <ActionButton label="Exportar extrato em CSV" variant="secondary" onPress={exportCsv} />
      ) : null}

      {visibleActivity.map((item) => {
        if (item.kind === 'deposit') {
          return <DepositCard key={`deposit-${item.value.id}`} deposit={item.value} />;
        }
        if (item.kind === 'redemption') {
          return <RedemptionCard key={`redemption-${item.value.id}`} redemption={item.value} />;
        }
        return <OrderCard key={`order-${item.value.id}`} order={item.value} />;
      })}

      {!loading && !visibleActivity.length ? (
        <Card>
          <Text style={styles.emptyTitle}>
            {activity.length ? 'Nada neste filtro.' : 'Suas movimentações aparecerão aqui.'}
          </Text>
          <Text style={styles.emptyBody}>
            {activity.length
              ? 'Escolha outro filtro para ver suas operações.'
              : 'Quando você adicionar, converter ou sacar, o histórico será organizado aqui.'}
          </Text>
        </Card>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  filterChip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.panel,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  filterChipActive: {
    borderColor: colors.cyan,
    backgroundColor: colors.primarySoft,
  },
  filterText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  filterTextActive: { color: colors.cyan },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  headerText: { flex: 1 },
  type: { color: colors.cyan, fontWeight: '900', fontSize: 12 },
  date: { color: colors.muted, fontSize: 11, marginTop: 4 },
  amount: { color: colors.text, fontWeight: '900', fontSize: 28, marginVertical: spacing.lg },
  settlementBox: { borderRadius: radius.md, padding: spacing.md, backgroundColor: colors.panelSoft, borderColor: colors.border, borderWidth: 1, marginBottom: spacing.sm },
  settlementTitle: { color: colors.muted, fontSize: 12 },
  settlementValue: { color: colors.text, fontWeight: '900', fontSize: 24, marginTop: 5 },
  settlementExplanation: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7 },
  rule: { borderTopColor: colors.border, borderTopWidth: 1, paddingVertical: spacing.sm },
  ruleLabel: { color: colors.muted, fontSize: 11 },
  ruleValue: { color: colors.text, fontWeight: '800', marginTop: 3 },
  failure: { color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm },
  emptyTitle: { color: colors.text, fontWeight: '900', fontSize: 18 },
  emptyBody: { color: colors.muted, marginTop: spacing.sm, lineHeight: 20 },
  error: { color: colors.danger, backgroundColor: colors.dangerSoft, padding: spacing.md, borderRadius: radius.md },
});
