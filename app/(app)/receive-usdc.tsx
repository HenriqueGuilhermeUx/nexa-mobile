import { useEffect, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { useEmbeddedEthereumWallet } from '@privy-io/expo';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import {
  ActionButton,
  Badge,
  Card,
  Eyebrow,
  Field,
  Paragraph,
  Screen,
  Title,
} from '@/components/ui';
import {
  confirmUsdcDepositByTx,
  createUsdcDeposit,
  depositStatusLabel,
  formatUsdc,
  getUsdcDeposit,
  getWalletFirstMe,
  listInboundUsdcTransfers,
  listUsdcDeposits,
  truncateAddress,
  type InboundUsdcTransfer,
  type UsdcDeposit,
  type UsdcDepositCreateResponse,
} from '@/lib/receiveUsdc';
import { loadNexaSession } from '@/lib/session';
import { colors, radius, spacing } from '@/theme';

type InboundRow = {
  key: string;
  amount: number;
  originLabel: string;
  originDetail: string;
  status: string;
  createdAt: string;
};

function depositToRow(deposit: UsdcDeposit): InboundRow {
  const from = String(deposit.fromAddress || '').trim();
  return {
    key: `deposit-${deposit.id}`,
    amount: Number(deposit.amountReceived || deposit.amountExpected || 0),
    originLabel: from ? 'de outra carteira' : 'Depósito Nexa',
    originDetail: from ? truncateAddress(from) : 'Via depósito Nexa',
    status: String(deposit.status || 'pending'),
    createdAt: String(deposit.createdAt || ''),
  };
}

function inboundToRow(transfer: InboundUsdcTransfer): InboundRow {
  const source = String(transfer.source || '').toLowerCase();
  const fromNexa = source === 'nexa' || source === 'internal';
  const handle = String(transfer.fromUsername || '').trim();
  const from = String(transfer.fromAddress || '').trim();
  return {
    key: `inbound-${transfer.id}`,
    amount: Number(transfer.amountUsdc || 0),
    originLabel: fromNexa ? 'da Nexa' : 'de outra carteira',
    originDetail: handle
      ? `@${handle.replace(/^@/, '')}`
      : from
        ? truncateAddress(from)
        : fromNexa
          ? 'Transferência interna Nexa'
          : 'Carteira externa',
    status: String(transfer.status || 'completed'),
    createdAt: String(transfer.createdAt || ''),
  };
}

function formatDate(value: string) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export default function ReceiveUsdcScreen() {
  const embedded = useEmbeddedEthereumWallet() as any;
  const embeddedWallets = (embedded.wallets || []) as any[];
  const embeddedAddress = String(
    embeddedWallets.find((wallet) => /^0x[a-fA-F0-9]{40}$/.test(String(wallet?.address || '')))?.address || '',
  );

  const [walletAddress, setWalletAddress] = useState('');
  const [usdcBalance, setUsdcBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copyFeedback, setCopyFeedback] = useState('');

  const [deposit, setDeposit] = useState<UsdcDepositCreateResponse | null>(null);
  const [depositStatus, setDepositStatus] = useState('');
  const [txDetected, setTxDetected] = useState(false);
  const [txHash, setTxHash] = useState('');
  const [creatingDeposit, setCreatingDeposit] = useState(false);
  const [confirmingDeposit, setConfirmingDeposit] = useState(false);
  const [depositError, setDepositError] = useState('');
  const [depositAmounts, setDepositAmounts] = useState<{
    received: number;
    feeAmount: number;
    netAmount: number;
  } | null>(null);

  const [inboundRows, setInboundRows] = useState<InboundRow[]>([]);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');

      const me = await getWalletFirstMe(session.accessToken).catch(() => null);
      const address =
        String(me?.portfolio?.address || '').trim() || embeddedAddress;
      setWalletAddress(address);
      const balance = me?.portfolio?.balances?.USDC;
      setUsdcBalance(balance === undefined || balance === null ? null : Number(balance));

      const [depositsResult, inboundResult] = await Promise.allSettled([
        listUsdcDeposits(session.accessToken),
        listInboundUsdcTransfers(session.accessToken),
      ]);

      const rows: InboundRow[] = [];
      if (depositsResult.status === 'fulfilled') {
        (depositsResult.value?.deposits || []).forEach((item) =>
          rows.push(depositToRow(item)),
        );
      }
      if (
        inboundResult.status === 'fulfilled' &&
        Array.isArray(inboundResult.value)
      ) {
        inboundResult.value.forEach((item) => rows.push(inboundToRow(item)));
      }
      rows.sort((a, b) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      );
      setInboundRows(rows.slice(0, 8));
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Não foi possível carregar os dados de recebimento.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Acompanha o depósito criado enquanto estiver pendente.
  useEffect(() => {
    const depositId = deposit?.depositId;
    if (!depositId || depositStatus !== 'pending') return;
    let active = true;
    const tick = async () => {
      try {
        const session = await loadNexaSession();
        if (!session || !active) return;
        const current = await getUsdcDeposit(session.accessToken, depositId);
        if (!active || !current?.deposit) return;
        setDepositStatus(String(current.deposit.status || ''));
        if (String(current.deposit.status || '') === 'completed') {
          setTxDetected(true);
        }
      } catch {
        // Polling é best-effort. O botão de confirmação continua disponível.
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [deposit?.depositId, depositStatus]);

  async function copyText(value: string, feedback: string) {
    if (!value) return;
    await Clipboard.setStringAsync(value);
    setCopyFeedback(feedback);
    setTimeout(() => setCopyFeedback(''), 1800);
  }

  async function handleCreateDeposit() {
    setDepositError('');
    setDepositAmounts(null);
    setTxDetected(false);
    setCreatingDeposit(true);
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');
      const created = await createUsdcDeposit(session.accessToken);
      if (!created?.treasuryAddress) {
        throw new Error('O depósito via Nexa ainda não está disponível.');
      }
      setDeposit(created);
      setDepositStatus(String(created.status || 'pending'));
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : 'Não foi possível gerar o endereço.';
      setDepositError(
        message.includes('TREASURY_WALLET_ADDRESS')
          ? 'O depósito via Nexa ainda não está disponível. Use a opção A (sua carteira) por enquanto.'
          : message,
      );
    } finally {
      setCreatingDeposit(false);
    }
  }

  async function handleConfirmDeposit() {
    const depositId = deposit?.depositId;
    const hash = txHash.trim();
    if (!depositId) return;
    if (!/^0x[a-fA-F0-9]{64}$/.test(hash)) {
      setDepositError('Informe o hash da transação (txHash) começando com 0x.');
      return;
    }
    setDepositError('');
    setConfirmingDeposit(true);
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');
      const confirmed = await confirmUsdcDepositByTx(
        session.accessToken,
        depositId,
        hash,
      );
      setTxDetected(true);
      const status = String(confirmed?.deposit?.status || 'completed');
      setDepositStatus(status);
      if (confirmed?.amounts) {
        setDepositAmounts({
          received: Number(confirmed.amounts.received || 0),
          feeAmount: Number(confirmed.amounts.feeAmount || 0),
          netAmount: Number(confirmed.amounts.netAmount || 0),
        });
      }
      await loadAll();
    } catch (caught) {
      setDepositError(
        caught instanceof Error
          ? caught.message
          : 'Não foi possível confirmar o depósito ainda.',
      );
    } finally {
      setConfirmingDeposit(false);
    }
  }

  const feePercent = Number(deposit?.fee?.percent ?? 0.01) * 100;
  const depositCompleted = depositStatus === 'completed';
  const depositFailed = depositStatus === 'failed';

  return (
    <Screen>
      <Eyebrow>RECEBER</Eyebrow>
      <Title>Receber USDC</Title>
      <Paragraph>
        Tem duas formas de receber USDC na Nexa. Elas não são a mesma coisa:
        numa, o dinheiro fica na sua carteira; na outra, ele vira saldo que
        você pode sacar via Pix.
      </Paragraph>

      {usdcBalance !== null ? (
        <Card>
          <Text style={styles.balanceLabel}>SALDO NA SUA WALLET</Text>
          <Text style={styles.balanceValue}>{formatUsdc(usdcBalance)}</Text>
        </Card>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Card>
        <Badge tone="warning">SOMENTE USDC · REDE POLYGON</Badge>
        <View style={styles.topSpace} />
        <Text style={styles.warningText}>
          Envie só USDC na rede Polygon. Não envie USDT nem USDC de outra rede
          (Ethereum, BSC, Solana): o valor pode não ser recuperado.
        </Text>
      </Card>

      <Card>
        <Text style={styles.optionTitle}>A · Na minha carteira Nexa</Text>
        <Text style={styles.optionText}>
          Use este endereço para receber USDC de qualquer carteira, exchange
          ou pessoa. O valor chega direto na sua carteira e fica com você.
        </Text>
        {walletAddress ? (
          <>
            <View style={styles.qrWrap}>
              <QRCode value={walletAddress} size={186} />
            </View>
            <Text selectable style={styles.address}>
              {walletAddress}
            </Text>
            <View style={styles.topSpace} />
            <ActionButton
              label={copyFeedback === 'wallet' ? 'Endereço copiado' : 'Copiar endereço'}
              variant="secondary"
              onPress={async () => {
                await copyText(walletAddress, 'wallet');
              }}
            />
          </>
        ) : (
          <Text style={styles.mutedText}>
            {loading
              ? 'Carregando sua carteira…'
              : 'Sua carteira ainda não está pronta para receber. Ative a wallet da Nexa primeiro.'}
          </Text>
        )}
        <Text style={styles.noteText}>
          Atenção: o USDC recebido aqui fica na sua carteira e não vira saldo
          para Pix automaticamente. Para transformar em Pix, é preciso usar a
          saída da wallet — que está pausada no momento. Sem prazo prometido.
        </Text>
      </Card>

      <Card>
        <Text style={styles.optionTitle}>B · Via depósito Nexa (vira saldo Pix)</Text>
        <Text style={styles.optionText}>
          Você envia USDC para um endereço da Nexa e o valor líquido vira
          saldo na sua conta, pronto para sacar via Pix. Taxa de{' '}
          {feePercent.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%
          {' '}sobre o valor recebido. O crédito é confirmado depois de 1
          confirmação na rede.
        </Text>

        {!deposit ? (
          <ActionButton
            label="Gerar endereço de depósito"
            loading={creatingDeposit}
            onPress={handleCreateDeposit}
          />
        ) : (
          <>
            <View style={styles.qrWrap}>
              <QRCode value={String(deposit.treasuryAddress || '')} size={186} />
            </View>
            <Text selectable style={styles.address}>
              {deposit.treasuryAddress}
            </Text>
            <View style={styles.topSpace} />
            <ActionButton
              label={copyFeedback === 'treasury' ? 'Endereço copiado' : 'Copiar endereço do depósito'}
              variant="secondary"
              onPress={async () => {
                await copyText(String(deposit.treasuryAddress || ''), 'treasury');
              }}
            />

            <View style={styles.stepList}>
              <View style={styles.stepRow}>
                <View style={[styles.stepDot, styles.stepDone]} />
                <View style={styles.stepBody}>
                  <Text style={styles.stepTitle}>Depósito criado</Text>
                  <Text style={styles.stepText}>Endereço gerado. Envie o USDC para ele.</Text>
                </View>
              </View>
              <View style={styles.stepConnector} />
              <View style={styles.stepRow}>
                <View style={[styles.stepDot, txDetected && styles.stepDone]} />
                <View style={styles.stepBody}>
                  <Text style={styles.stepTitle}>Envio detectado</Text>
                  <Text style={styles.stepText}>
                    {txDetected
                      ? 'Transação encontrada na rede.'
                      : 'Informe o hash da transação abaixo para a Nexa localizar o envio.'}
                  </Text>
                </View>
              </View>
              <View style={styles.stepConnector} />
              <View style={styles.stepRow}>
                <View style={[styles.stepDot, depositCompleted && styles.stepDone]} />
                <View style={styles.stepBody}>
                  <Text style={styles.stepTitle}>Creditado</Text>
                  <Text style={styles.stepText}>
                    {depositCompleted
                      ? 'Valor líquido creditado no seu saldo Nexa.'
                      : depositFailed
                        ? 'Este depósito não foi concluído. Fale com o suporte.'
                        : 'Depois da confirmação, o valor líquido entra no seu saldo.'}
                  </Text>
                </View>
              </View>
            </View>

            <Badge tone={depositCompleted ? 'success' : depositFailed ? 'danger' : 'info'}>
              {depositStatusLabel(depositStatus)}
            </Badge>

            {depositAmounts ? (
              <View style={styles.amountsBox}>
                <Text style={styles.amountLine}>
                  Recebido: {formatUsdc(depositAmounts.received)}
                </Text>
                <Text style={styles.amountLine}>
                  Taxa ({feePercent.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%):{' '}
                  {formatUsdc(depositAmounts.feeAmount)}
                </Text>
                <Text style={styles.amountLineStrong}>
                  Creditado: {formatUsdc(depositAmounts.netAmount)}
                </Text>
              </View>
            ) : null}

            {!depositCompleted ? (
              <>
                <View style={styles.topSpace} />
                <Field
                  label="Hash da transação (txHash)"
                  value={txHash}
                  onChangeText={setTxHash}
                  placeholder="0x…"
                  autoCapitalize="none"
                />
                <ActionButton
                  label="Confirmar depósito"
                  loading={confirmingDeposit}
                  onPress={handleConfirmDeposit}
                />
              </>
            ) : null}
          </>
        )}

        {depositError ? <Text style={styles.error}>{depositError}</Text> : null}
      </Card>

      <Card>
        <Text style={styles.optionTitle}>Recebimentos recentes</Text>
        <Text style={styles.optionText}>
          USDC que entrou na sua carteira ou via depósito Nexa. Quem enviou de
          outra carteira aparece como “de outra carteira”; o que veio de
          dentro da Nexa aparece como “da Nexa”.
        </Text>
        {inboundRows.length === 0 ? (
          <Text style={styles.mutedText}>
            {loading
              ? 'Carregando recebimentos…'
              : 'Nenhum recebimento por aqui ainda.'}
          </Text>
        ) : (
          inboundRows.map((row) => (
            <View key={row.key} style={styles.inboundRow}>
              <View style={styles.inboundBody}>
                <Text style={styles.inboundTitle}>
                  {formatUsdc(row.amount)} · {row.originLabel}
                </Text>
                <Text style={styles.inboundDetail}>
                  {row.originDetail}
                  {formatDate(row.createdAt) ? ` · ${formatDate(row.createdAt)}` : ''}
                </Text>
              </View>
              <Badge tone={row.status === 'completed' ? 'success' : row.status === 'failed' ? 'danger' : 'info'}>
                {depositStatusLabel(row.status)}
              </Badge>
            </View>
          ))
        )}
      </Card>

      <ActionButton
        label="Voltar"
        variant="secondary"
        onPress={() => router.back()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  topSpace: { height: spacing.md },
  balanceLabel: { color: colors.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  balanceValue: { color: colors.text, fontSize: 28, fontWeight: '800', marginTop: spacing.sm },
  warningText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  optionTitle: { color: colors.text, fontWeight: '900', fontSize: 17 },
  optionText: { color: colors.muted, lineHeight: 21, marginTop: spacing.sm },
  noteText: {
    color: colors.warning,
    backgroundColor: colors.warningSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.md,
  },
  mutedText: { color: colors.muted, lineHeight: 20, marginTop: spacing.sm },
  qrWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    padding: spacing.md,
    borderRadius: radius.md,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  address: { color: colors.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  error: {
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  stepList: { marginTop: spacing.md },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start' },
  stepDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.border, marginTop: 4 },
  stepDone: { backgroundColor: colors.primary },
  stepBody: { flex: 1, marginLeft: spacing.sm },
  stepTitle: { color: colors.text, fontWeight: '900' },
  stepText: { color: colors.muted, marginTop: 3, lineHeight: 18 },
  stepConnector: { width: 2, height: 18, backgroundColor: colors.border, marginLeft: 5, marginVertical: 3 },
  amountsBox: { marginTop: spacing.md, gap: 4 },
  amountLine: { color: colors.muted, fontSize: 13 },
  amountLineStrong: { color: colors.text, fontSize: 14, fontWeight: '900' },
  inboundRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing.sm,
  },
  inboundBody: { flex: 1 },
  inboundTitle: { color: colors.text, fontWeight: '800', fontSize: 13 },
  inboundDetail: { color: colors.muted, fontSize: 11, marginTop: 3 },
});
