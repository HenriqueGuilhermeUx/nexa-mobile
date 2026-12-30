import {
  alchemyWalletTransport,
  createSmartWalletClient,
} from '@alchemy/wallet-apis';
import {
  useEmbeddedEthereumWallet,
  useLoginWithEmail,
  usePrivy,
} from '@privy-io/expo';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  createWalletClient,
  custom,
  parseSignature,
  type AuthorizationRequest,
  type Hex,
} from 'viem';
import { toAccount } from 'viem/accounts';
import { polygon } from 'viem/chains';
import { hashAuthorization } from 'viem/utils';

import {
  ActionButton,
  Badge,
  Brand,
  Card,
  Eyebrow,
  Field,
  Paragraph,
  Screen,
  Title,
} from '@/components/ui';
import { summarizeInvestQuote } from '@/lib/investSwapQuote';
import { config, FINANCIAL_EXECUTION_BLOCKED_MESSAGE } from '@/config';
import { interfaceLine, investLimitLine, swapLimitsLine } from '@/lib/nexaPricing';
import { loadNexaSession } from '@/lib/session';
import {
  ClientSponsorshipCredentials,
  confirmClientSponsoredWalletFirstSwap,
  confirmInvestSell,
  confirmPremiumGoldPurchase,
  getClientSwapSponsorshipCredentials,
  getInvestSellQuote,
  INVEST_SELL_LABELS,
  prepareInvestSell,
  getPremiumGoldQuote,
  getPremiumGoldSponsorshipCredentials,
  getWalletFirstSwapQuote,
  preparePremiumGoldPurchase,
  prepareWalletFirstSwap,
  PreparedWalletTransaction,
} from '@/lib/walletFirstActions';
import { colors, radius, spacing } from '@/theme';

type Asset = 'BTC' | 'ETH' | 'PAXG';

type SponsoredCall = {
  to: `0x${string}`;
  data: `0x${string}`;
  value: bigint;
};

// Rotulagem honesta: na Polygon o cliente detém WBTC/WETH (embrulhados),
// nunca BTC/ETH nativos; ouro é PAXG (tokenizado, risco de emissor).
const ASSET_OPTIONS: Array<{ value: Asset; label: string }> = [
  { value: 'BTC', label: 'WBTC' },
  { value: 'ETH', label: 'WETH' },
  { value: 'PAXG', label: 'OURO (PAXG)' },
];

function networkAsset(asset: Asset): 'WBTC' | 'WETH' | 'PAXG' {
  return asset === 'BTC' ? 'WBTC' : asset === 'ETH' ? 'WETH' : 'PAXG';
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function parseUsdc(value: string) {
  const parsed = Number(value.trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function assetName(asset: Asset) {
  return INVEST_SELL_LABELS[networkAsset(asset)].displayName;
}

function formatAsset(value: unknown, asset: Asset) {
  return `${Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  })} ${networkAsset(asset)}`;
}

function formatUsdc(value: unknown) {
  return `${Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  })} USDC`;
}

function maskEmail(value: string) {
  const [name, domain] = String(value || '').split('@');
  if (!name || !domain) return value;
  const visible = name.slice(0, Math.min(2, name.length));
  return `${visible}${'*'.repeat(Math.max(name.length - visible.length, 2))}@${domain}`;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toSponsoredCall(transaction: PreparedWalletTransaction): SponsoredCall {
  return {
    to: transaction.to as `0x${string}`,
    data: transaction.data as `0x${string}`,
    value: BigInt(String(transaction.value || '0x0')),
  };
}

function isPolygonChainId(value: unknown) {
  const normalized = String(value || '').trim().toLowerCase();
  return normalized === '0x89' || normalized === '137' || normalized === 'eip155:137';
}

async function confirmOnBackend(
  accessToken: string,
  intentToken: string,
  hash: string,
  asset: Asset,
) {
  let lastResult: any = null;
  const maxAttempts = asset === 'PAXG' ? 18 : 8;
  const delayMs = asset === 'PAXG' ? 5_000 : 4_000;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    lastResult =
      asset === 'PAXG'
        ? await confirmPremiumGoldPurchase(accessToken, intentToken, hash)
        : await confirmClientSponsoredWalletFirstSwap(
            accessToken,
            intentToken,
            hash,
          );
    if (lastResult?.completed === true) return lastResult;
    if (attempt < maxAttempts - 1) await delay(delayMs);
  }
  return lastResult;
}

async function buildPrivySigner(wallet: any) {
  const provider = await wallet?.getProvider?.();
  if (!provider) {
    throw new Error('Sua carteira não está pronta para autorizar esta operação.');
  }

  let currentChainId = await provider.request({
    method: 'eth_chainId',
    params: [],
  });
  if (!isPolygonChainId(currentChainId)) {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: '0x89' }],
    });
    currentChainId = await provider.request({
      method: 'eth_chainId',
      params: [],
    });
  }
  if (!isPolygonChainId(currentChainId)) {
    throw new Error('Não foi possível preparar sua carteira para esta operação.');
  }

  const address = String(wallet.address || '') as `0x${string}`;
  const rpcWallet = createWalletClient({
    account: address,
    chain: polygon,
    transport: custom(provider),
  });

  return toAccount({
    address,
    signAuthorization: async (request: AuthorizationRequest) => {
      const implementationAddress =
        'address' in request ? request.address : request.contractAddress;
      if (!implementationAddress) {
        throw new Error('A autorização EIP-7702 não informou o contrato de delegação.');
      }

      const authorization = {
        chainId: Number(request.chainId),
        address: implementationAddress,
        nonce: Number(request.nonce),
      };
      const authorizationHash = hashAuthorization(authorization);
      const signature = (await provider.request({
        method: 'secp256k1_sign',
        params: [authorizationHash],
      })) as Hex;

      return {
        ...authorization,
        ...parseSignature(signature),
      };
    },
    signMessage: async ({ message }) =>
      (await rpcWallet.signMessage({ message })) as Hex,
    signTypedData: async (parameters) =>
      (await rpcWallet.signTypedData(parameters as any)) as Hex,
    signTransaction: async (transaction) =>
      (await rpcWallet.signTransaction(transaction as any)) as Hex,
  });
}

function SponsoredConfirmation(props: {
  asset: Asset;
  prepared: any;
  credentials: ClientSponsorshipCredentials;
  onTxHash: (hash: string) => void;
  onConfirmation: (result: any) => void;
  onError: (message: string) => void;
  onWalletReconnected: () => void;
}) {
  const { wallets } = useEmbeddedEthereumWallet();
  const privy = usePrivy() as any;
  const emailLogin = useLoginWithEmail() as any;
  const [isLoading, setIsLoading] = useState(false);
  const [reconnectLoading, setReconnectLoading] = useState(false);
  const [reconnectEmail, setReconnectEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [reconnected, setReconnected] = useState(false);
  const [reconnectStatus, setReconnectStatus] = useState('');

  const wallet = wallets?.find(
    (candidate) =>
      String(candidate.address || '').toLowerCase() ===
      String(props.credentials.wallet || '').toLowerCase(),
  );

  async function sendReconnectCode() {
    props.onError('');
    setReconnectLoading(true);
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');
      const email = String(session.email || '').trim().toLowerCase();
      if (!email) throw new Error('O e-mail da sua conta Nexa não está disponível.');

      if (privy?.user && !wallet && typeof privy?.logout === 'function') {
        await privy.logout();
        await delay(300);
      }

      if (typeof emailLogin?.sendCode !== 'function') {
        throw new Error('A reconexão da sua carteira não está disponível nesta instalação.');
      }

      await emailLogin.sendCode({ email, disableSignup: true });
      setReconnectEmail(email);
      setCode('');
      setCodeSent(true);
      setReconnectStatus(`Código enviado para ${maskEmail(email)}.`);
    } catch (caught) {
      props.onError(
        caught instanceof Error
          ? caught.message
          : 'Não foi possível iniciar a reconexão da carteira.',
      );
    } finally {
      setReconnectLoading(false);
    }
  }

  async function validateReconnectCode() {
    const normalizedCode = code.replace(/\D/g, '').trim();
    props.onError('');
    if (normalizedCode.length < 4) {
      props.onError('Informe o código recebido no e-mail.');
      return;
    }

    setReconnectLoading(true);
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');
      const email = reconnectEmail || String(session.email || '').trim().toLowerCase();
      if (!email) throw new Error('O e-mail da sua conta Nexa não está disponível.');

      if (privy?.user && !wallet && typeof privy?.logout === 'function') {
        await privy.logout();
        await delay(300);
      }

      if (typeof emailLogin?.loginWithCode !== 'function') {
        throw new Error('A validação da sua carteira não está disponível nesta instalação.');
      }

      await emailLogin.loginWithCode({ email, code: normalizedCode });
      if (typeof privy?.getAccessToken === 'function') {
        await privy.getAccessToken();
      }
      setCodeSent(false);
      setReconnected(true);
      setReconnectStatus('Sessão confirmada. Carregando sua carteira existente...');
    } catch (caught) {
      props.onError(
        caught instanceof Error
          ? caught.message
          : 'Não foi possível validar a reconexão da carteira.',
      );
    } finally {
      setReconnectLoading(false);
    }
  }

  async function execute() {
    if (!config.financialExecutionEnabled) {
      props.onError(FINANCIAL_EXECUTION_BLOCKED_MESSAGE);
      return;
    }
    props.onError('');
    let submittedHash = '';
    setIsLoading(true);
    try {
      if (!wallet) {
        throw new Error('Reconecte sua wallet antes de confirmar a conversão.');
      }

      const signer = await buildPrivySigner(wallet);
      const client = createSmartWalletClient({
        signer,
        chain: polygon,
        transport: alchemyWalletTransport({ jwt: props.credentials.jwt }),
        paymaster: { policyId: props.credentials.policyId },
      });

      const calls: SponsoredCall[] = [];
      if (props.prepared.approvalRequired && props.prepared.approvalTransaction) {
        calls.push(toSponsoredCall(props.prepared.approvalTransaction));
      }
      calls.push(toSponsoredCall(props.prepared.swapTransaction));

      const result = await client.sendCalls({ calls });
      const status = await client.waitForCallsStatus({
        id: result.id,
        timeout: 120_000,
      });
      if (status.status !== 'success') {
        throw new Error('A conversão não foi confirmada. Atualize o status antes de tentar novamente.');
      }

      const receipt = status.receipts?.[status.receipts.length - 1];
      submittedHash = String(receipt?.transactionHash || '').trim();
      if (!/^0x[a-fA-F0-9]{64}$/.test(submittedHash)) {
        throw new Error('Não foi possível confirmar o identificador da conversão.');
      }
      props.onTxHash(submittedHash);

      const session = await loadNexaSession();
      if (!session) {
        throw new Error(
          'A conversão foi enviada, mas sua sessão Nexa expirou antes da confirmação.',
        );
      }
      const confirmed = await confirmOnBackend(
        session.accessToken,
        props.prepared.intentToken,
        submittedHash,
        props.asset,
      );
      props.onConfirmation(confirmed);
    } catch (caught) {
      const detail =
        caught instanceof Error ? caught.message : 'Não foi possível concluir a conversão.';
      props.onError(
        submittedHash
          ? `A transação foi enviada. A confirmação automática falhou: ${detail}`
          : detail,
      );
    } finally {
      setIsLoading(false);
    }
  }

  if (!wallet) {
    return (
      <Card>
        <Badge tone="warning">RECONECTAR CARTEIRA</Badge>
        <Text style={styles.explain}>
          Sua conta Nexa está ativa, mas a sessão da wallet usada nesta conversão
          não está carregada neste aparelho. Confirme o mesmo e-mail para recuperar
          a carteira já existente. A Nexa não criará outra carteira nem trocará seu vínculo.
        </Text>
        {reconnectStatus ? <Text style={styles.reconnectStatus}>{reconnectStatus}</Text> : null}
        {!codeSent ? (
          <ActionButton
            label={reconnected ? 'Tentar carregar carteira novamente' : 'Reconectar carteira'}
            onPress={sendReconnectCode}
            loading={reconnectLoading}
          />
        ) : (
          <>
            <Field
              label="Código recebido por e-mail"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              placeholder="Digite o código"
            />
            <ActionButton
              label="Validar carteira"
              onPress={validateReconnectCode}
              loading={reconnectLoading}
            />
            <ActionButton
              label="Enviar novo código"
              variant="secondary"
              disabled={reconnectLoading}
              onPress={sendReconnectCode}
            />
          </>
        )}
      </Card>
    );
  }

  if (reconnected) {
    return (
      <Card>
        <Badge tone="success">CARTEIRA RECONECTADA</Badge>
        <Text style={styles.explain}>
          A wallet correta voltou a ficar disponível neste aparelho. Gere uma nova autorização para continuar a conversão com segurança.
        </Text>
        <ActionButton
          label="Atualizar autorização da conversão"
          onPress={props.onWalletReconnected}
        />
      </Card>
    );
  }

  const preparedQuote = props.prepared?.quote;
  return (
    <Card>
      <Badge tone="warning">CONFIRME NA SUA WALLET</Badge>
      {preparedQuote ? (
        <Text style={styles.explain}>
          {(() => {
            const summary = summarizeInvestQuote({
              quote: preparedQuote,
              direction: 'buy',
              asset: networkAsset(props.asset),
              assetDisplayName: assetName(props.asset),
            });
            return [summary.lines.out, summary.lines.cost, summary.lines.arrives, summary.lines.minimum, summary.lines.destination, summary.lines.when, summary.lines.risk].join(' ');
          })()}
        </Text>
      ) : null}
      <Text style={styles.explain}>
        Ao confirmar, sua própria carteira autoriza a operação. A Nexa não recebe
        sua chave privada e cuida da infraestrutura necessária.
      </Text>
      {props.prepared.approvalRequired ? (
        <Text style={styles.explain}>
          A autorização do USDC e a conversão serão concluídas no mesmo fluxo.
        </Text>
      ) : null}
      <ActionButton label="Confirmar conversão" onPress={execute} loading={isLoading} />
    </Card>
  );
}

/**
 * Confirmação da venda de volta (draft): o usuário assina aprovação (se
 * houver) e swap na própria carteira Privy, na rede de origem do ativo
 * (Polygon p/ WBTC/WETH, Ethereum p/ PAXG — gas de origem por conta do
 * usuário nesta versão). Backend só confirma o recibo depois.
 */
function SellConfirmation(props: {
  asset: Asset;
  prepared: any;
  onTxHash: (hash: string) => void;
  onConfirmation: (result: any) => void;
  onError: (message: string) => void;
}) {
  const { wallets } = useEmbeddedEthereumWallet();
  const [isLoading, setIsLoading] = useState(false);
  const expectedWallet = String(
    props.prepared?.wallet || props.prepared?.swapTransaction?.from || '',
  ).toLowerCase();
  const wallet = wallets?.find(
    (candidate) =>
      !expectedWallet ||
      String(candidate.address || '').toLowerCase() === expectedWallet,
  );

  async function waitReceipt(provider: any, hash: string) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const receipt = await provider
        .request({ method: 'eth_getTransactionReceipt', params: [hash] })
        .catch(() => null);
      if (receipt) {
        if (receipt.status === '0x0') {
          throw new Error('A transação foi revertida na rede.');
        }
        return receipt;
      }
      await delay(3_000);
    }
    throw new Error('A rede ainda não confirmou a transação. Não repita a operação.');
  }

  async function execute() {
    if (!config.financialExecutionEnabled) {
      props.onError(FINANCIAL_EXECUTION_BLOCKED_MESSAGE);
      return;
    }
    setIsLoading(true);
    try {
      const provider = await wallet?.getProvider?.();
      if (!provider) {
        throw new Error('Sua carteira não está pronta para autorizar esta operação.');
      }
      const chainId = Number(props.prepared?.swapTransaction?.chainId || 137);
      const chainHex = `0x${chainId.toString(16)}`;
      const current = String(
        await provider.request({ method: 'eth_chainId', params: [] }),
      ).toLowerCase();
      if (current !== chainHex) {
        await provider.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: chainHex }],
        });
      }
      const send = async (transaction: any) => {
        const hash = await provider.request({
          method: 'eth_sendTransaction',
          params: [
            {
              from: transaction.from,
              to: transaction.to,
              data: transaction.data,
              value: transaction.value || '0x0',
            },
          ],
        });
        const normalized = String(hash || '').trim();
        if (!/^0x[a-fA-F0-9]{64}$/.test(normalized)) {
          throw new Error('A carteira não retornou um hash de transação válido.');
        }
        return normalized;
      };
      if (props.prepared?.approvalRequired && props.prepared?.approvalTransaction) {
        const approvalHash = await send(props.prepared.approvalTransaction);
        await waitReceipt(provider, approvalHash);
      }
      const hash = await send(props.prepared.swapTransaction);
      props.onTxHash(hash);
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');
      let result: any = null;
      for (let attempt = 0; attempt < 18; attempt += 1) {
        result = await confirmInvestSell(
          session.accessToken,
          props.prepared.intentToken,
          hash,
        );
        if (result?.completed === true) break;
        await delay(5_000);
      }
      props.onConfirmation(result);
    } catch (caught) {
      props.onError(
        caught instanceof Error ? caught.message : 'Não foi possível concluir a venda.',
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Card>
      <Text style={styles.label}>Revisar venda</Text>
      <Text style={styles.explain}>
        {(() => {
          const summary = summarizeInvestQuote({
            quote: props.prepared?.quote,
            direction: 'sell',
            asset: networkAsset(props.asset),
            assetDisplayName: assetName(props.asset),
          });
          return [summary.lines.out, summary.lines.cost, summary.lines.arrives, summary.lines.minimum, summary.lines.destination, summary.lines.when, summary.lines.risk].join(' ');
        })()}
      </Text>
      {!wallet ? (
        <Text accessibilityLiveRegion="assertive" style={styles.error}>
          A carteira vinculada a esta venda não está carregada neste aparelho. Reconecte a mesma carteira antes de assinar; a Nexa não trocará seu vínculo.
        </Text>
      ) : null}
      <Text style={styles.goldNote}>
        {INVEST_SELL_LABELS[networkAsset(props.asset)].disclosure}
      </Text>
      <ActionButton label="Confirmar venda" onPress={execute} loading={isLoading} disabled={!wallet} />
    </Card>
  );
}

export default function BuyCryptoScreen() {
  const params = useLocalSearchParams<{
    asset?: string | string[];
    amount?: string | string[];
    side?: string | string[];
  }>();
  const requestedAsset = firstParam(params.asset);
  const initialAsset: Asset =
    requestedAsset === 'PAXG'
      ? 'PAXG'
      : requestedAsset === 'ETH' || requestedAsset === 'WETH'
        ? 'ETH'
        : 'BTC';
  const initialAmount = firstParam(params.amount) || '';

  const [asset, setAsset] = useState<Asset>(initialAsset);
  const [direction, setDirection] = useState<'buy' | 'sell'>(
    firstParam(params.side) === 'sell' ? 'sell' : 'buy',
  );
  const [amount, setAmount] = useState(initialAmount);
  const [quote, setQuote] = useState<any>(null);
  const [prepared, setPrepared] = useState<any>(null);
  const [credentials, setCredentials] = useState<ClientSponsorshipCredentials | null>(null);
  const [txHash, setTxHash] = useState('');
  const [confirmation, setConfirmation] = useState<any>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  function resetExecution() {
    setPrepared(null);
    setCredentials(null);
    setTxHash('');
    setConfirmation(null);
  }

  async function requestQuote() {
    setError('');
    setQuote(null);
    resetExecution();
    const amountUsdc = parseUsdc(amount);
    if (!(amountUsdc > 0)) {
      setError(
        direction === 'sell'
          ? `Informe uma quantidade de ${networkAsset(asset)} maior que zero.`
          : 'Informe uma quantidade de USDC maior que zero.',
      );
      return;
    }

    setWorking(true);
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');
      const response =
        direction === 'sell'
          ? await getInvestSellQuote(
              session.accessToken,
              networkAsset(asset),
              amount.trim().replace(',', '.'),
            )
          : asset === 'PAXG'
            ? await getPremiumGoldQuote(session.accessToken, amountUsdc)
            : await getWalletFirstSwapQuote(
                session.accessToken,
                asset,
                amountUsdc,
              );
      setQuote(response);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Cotação Nexa indisponível agora.',
      );
    } finally {
      setWorking(false);
    }
  }

  async function preparePurchase() {
    const amountUsdc = parseUsdc(amount);
    setError('');
    setWorking(true);
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');

      if (direction === 'sell') {
        const sellResponse = await prepareInvestSell(
          session.accessToken,
          networkAsset(asset),
          amount.trim().replace(',', '.'),
        );
        if (!sellResponse?.intentToken || !sellResponse?.swapTransaction) {
          throw new Error('A Nexa não retornou uma operação válida.');
        }
        setPrepared(sellResponse);
        setCredentials(null);
        setQuote(sellResponse.quote || quote);
        return;
      }

      const response =
        asset === 'PAXG'
          ? await preparePremiumGoldPurchase(session.accessToken, amountUsdc)
          : await prepareWalletFirstSwap(
              session.accessToken,
              asset,
              amountUsdc,
            );
      if (!response?.intentToken || !response?.swapTransaction || !response?.wallet) {
        throw new Error('A Nexa não retornou uma operação válida.');
      }

      const sponsorship =
        asset === 'PAXG'
          ? await getPremiumGoldSponsorshipCredentials(
              session.accessToken,
              response.intentToken,
            )
          : await getClientSwapSponsorshipCredentials(
              session.accessToken,
              response.intentToken,
            );
      if (
        sponsorship?.chainId !== 137 ||
        !sponsorship?.jwt ||
        !sponsorship?.policyId ||
        String(sponsorship.wallet || '').toLowerCase() !==
          String(response.wallet || '').toLowerCase()
      ) {
        throw new Error('Não foi possível preparar as taxas desta operação para sua carteira.');
      }

      setPrepared(response);
      setCredentials(sponsorship);
      setQuote(response.quote || quote);
    } catch (caught) {
      setPrepared(null);
      setCredentials(null);
      setError(
        caught instanceof Error
          ? caught.message
          : 'A conversão ainda não está disponível.',
      );
    } finally {
      setWorking(false);
    }
  }

  function refreshAfterWalletReconnect() {
    setPrepared(null);
    setCredentials(null);
    setTxHash('');
    setConfirmation(null);
    setError('Wallet reconectada. Toque em “Revisar conversão” para gerar uma autorização nova.');
  }

  async function refreshConfirmation() {
    if (!txHash || !prepared?.intentToken) return;
    setWorking(true);
    setError('');
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');
      const result =
        direction === 'sell'
          ? await confirmInvestSell(session.accessToken, prepared.intentToken, txHash)
          : await confirmOnBackend(
              session.accessToken,
              prepared.intentToken,
              txHash,
              asset,
            );
      setConfirmation(result);
      if (result?.completed !== true) {
        setError(
          asset === 'PAXG'
            ? 'O Ouro Digital ainda está sendo confirmado. Não repita a conversão; atualize a confirmação em instantes.'
            : 'A conversão ainda está sendo confirmada. Não repita a operação; atualize em instantes.',
        );
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Não foi possível atualizar a confirmação agora.',
      );
    } finally {
      setWorking(false);
    }
  }

  const completed = confirmation?.completed === true;

  return (
    <Screen>
      <Brand />
      <Eyebrow>CONVERTER</Eyebrow>
      <Title>Converter</Title>
      <Paragraph>
        {direction === 'sell'
          ? 'Venda WBTC, WETH ou PAXG de volta para USDC na sua carteira. Confira o que você envia, o que recebe e o spread antes de confirmar.'
          : 'Use seu USDC para acessar WBTC (Bitcoin embrulhado), WETH (Ether embrulhado) ou PAXG (ouro tokenizado). Confira o que você envia, o que recebe e as condições antes de confirmar.'}
      </Paragraph>
      <Card>
        <Text style={styles.goldNote}>{investLimitLine()}</Text>
        <Text style={styles.goldNote}>{swapLimitsLine()}</Text>
        <Text style={styles.goldNote}>
          Sua posição no limite de R$ 10 mil e o andamento do IR aparecem em
          Imposto de Renda, dentro do app.
        </Text>
        <Text style={styles.goldNote}>
          Você assina a operação na sua carteira; a Nexa é a interface e cobra
          a taxa mostrada na cotação. {interfaceLine()}
        </Text>
      </Card>

      <Card>
        <View style={styles.assetRow}>
          {(
            [
              { value: 'buy', label: 'Comprar' },
              { value: 'sell', label: 'Vender' },
            ] as const
          ).map((item) => (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              accessibilityLabel={
                item.value === 'buy'
                  ? 'Comprar com USDC'
                  : 'Vender de volta para USDC'
              }
              accessibilityState={{ selected: direction === item.value }}
              onPress={() => {
                setDirection(item.value);
                setQuote(null);
                resetExecution();
              }}
              style={[
                styles.assetButton,
                direction === item.value && styles.assetButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.assetText,
                  direction === item.value && styles.assetTextActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card>
        <Text style={styles.label}>Qual ativo?</Text>
        <View style={styles.assetRow}>
          {ASSET_OPTIONS.map((item) => (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              accessibilityLabel={`Ativo ${item.label}: ${assetName(item.value)}`}
              accessibilityState={{ selected: asset === item.value }}
              onPress={() => {
                setAsset(item.value);
                setQuote(null);
                resetExecution();
              }}
              style={[styles.assetButton, asset === item.value && styles.assetButtonActive]}
            >
              <Text style={[styles.assetText, asset === item.value && styles.assetTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.goldNote}>
          {INVEST_SELL_LABELS[networkAsset(asset)].disclosure}
          {asset === 'PAXG' && direction === 'sell'
            ? ' A venda sai da rede Ethereum: o gas de origem é por sua conta.'
            : ''}
        </Text>
        <Field
          label={direction === 'sell' ? `Você vende (${networkAsset(asset)})` : 'Você envia (USDC)'}
          value={amount}
          onChangeText={(value) => {
            setAmount(value);
            setQuote(null);
            resetExecution();
          }}
          keyboardType="decimal-pad"
          placeholder={direction === 'sell' ? 'Ex.: 0,001' : 'Informe em USDC'}
        />
        <ActionButton
          label="Ver cotação"
          onPress={requestQuote}
          loading={working && !quote}
        />
      </Card>

      {quote ? (
        <Card style={styles.quoteCard}>
          <Text style={styles.kicker}>{quote.label || 'RESUMO DA CONVERSÃO'}</Text>
          <Text style={styles.flowLabel}>{direction === 'sell' ? 'Você vende' : 'Você envia'}</Text>
          <Text style={styles.from}>
            {direction === 'sell'
              ? formatAsset(quote.from?.amount, asset)
              : formatUsdc(quote.from?.amount)}
          </Text>
          <View style={styles.arrowWrap}><Text style={styles.arrow}>↓</Text></View>
          <Text style={styles.flowLabel}>Você recebe</Text>
          <Text style={styles.receive}>
            {direction === 'sell'
              ? formatUsdc(quote.to?.estimatedAmount)
              : formatAsset(quote.to?.estimatedAmount, asset)}
          </Text>
          {(() => {
            const summary = summarizeInvestQuote({
              quote,
              direction,
              asset: networkAsset(asset),
              assetDisplayName: assetName(asset),
            });
            return (
              <View accessibilityLiveRegion="polite">
                <Text style={styles.network}>{summary.lines.destination}</Text>
                <View style={styles.quoteDivider} />
                <Text style={styles.quoteDetail}>{summary.lines.out}</Text>
                <Text style={styles.quoteDetail}>{summary.lines.cost}</Text>
                <Text style={styles.quoteDetail}>{summary.lines.arrives}</Text>
                <Text style={styles.quoteDetail}>{summary.lines.minimum}</Text>
                <Text style={styles.quoteDetail}>{summary.lines.when}</Text>
                <Text style={styles.quoteDetail}>{summary.lines.risk}</Text>
                <Text style={styles.validity}>{summary.lines.validity}</Text>
                {summary.pausedReason ? (
                  <Text accessibilityLiveRegion="assertive" style={styles.error}>
                    {summary.pausedReason}
                  </Text>
                ) : null}
                {!prepared && !txHash && summary.canReview ? (
                  <ActionButton
                    label={direction === 'sell' ? 'Revisar venda' : 'Revisar conversão'}
                    onPress={preparePurchase}
                    loading={working}
                  />
                ) : null}
              </View>
            );
          })()}
        </Card>
      ) : null}

      {direction === 'sell' && prepared && !txHash ? (
        <SellConfirmation
          asset={asset}
          prepared={prepared}
          onTxHash={setTxHash}
          onConfirmation={setConfirmation}
          onError={setError}
        />
      ) : null}

      {direction === 'buy' && prepared && credentials && !txHash ? (
        <SponsoredConfirmation
          asset={asset}
          prepared={prepared}
          credentials={credentials}
          onTxHash={setTxHash}
          onConfirmation={setConfirmation}
          onError={setError}
          onWalletReconnected={refreshAfterWalletReconnect}
        />
      ) : null}

      {txHash ? (
        <Card>
          <Badge tone={completed ? 'success' : 'warning'}>
            {completed
              ? asset === 'PAXG'
                ? 'CONVERSÃO CONCLUÍDA'
                : 'CONVERSÃO CONCLUÍDA'
              : asset === 'PAXG'
                ? 'CONFIRMANDO CONVERSÃO'
                : 'CONFIRMANDO CONVERSÃO'}
          </Badge>
          {completed ? (
            <Text style={styles.success}>
              {direction === 'sell'
                ? `${formatUsdc(confirmation.receivedUsdc)} confirmado na sua wallet.`
                : `${formatAsset(confirmation.receivedAmount, asset)} confirmado na sua wallet.`}
            </Text>
          ) : (
            <>
              <Text style={styles.explain}>
                {asset === 'PAXG'
                  ? 'A conversão já foi enviada. A Nexa está aguardando a confirmação final do Ouro Digital na sua wallet.'
                  : 'A conversão já foi enviada. A Nexa está confirmando o resultado com segurança.'}
              </Text>
              <ActionButton
                label="Atualizar confirmação"
                variant="secondary"
                loading={working}
                onPress={refreshConfirmation}
              />
            </>
          )}
        </Card>
      ) : null}

      {error ? (
        <Text accessibilityLiveRegion="assertive" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <ActionButton label="Voltar" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { color: colors.text, fontWeight: '800', marginBottom: spacing.sm },
  assetRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  assetButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  assetButtonActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  assetText: { color: colors.muted, fontWeight: '900' },
  assetTextActive: { color: colors.text },
  goldNote: { color: colors.warning, lineHeight: 19, marginBottom: spacing.md, fontSize: 12 },
  quoteCard: { backgroundColor: colors.panel, borderColor: colors.borderStrong },
  kicker: { color: colors.cyan, fontWeight: '900', fontSize: 12, letterSpacing: 1.2 },
  from: { color: colors.text, fontSize: 20, fontWeight: '800', marginTop: spacing.md },
  flowLabel: { color: colors.muted, fontSize: 12, marginTop: spacing.sm },
  arrowWrap: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft, marginVertical: spacing.md },
  arrow: { color: colors.cyan, fontSize: 20, fontWeight: '900' },
  receive: { color: colors.text, fontSize: 32, fontWeight: '900' },
  network: { color: colors.muted, marginTop: spacing.sm },
  quoteDivider: { height: 1, backgroundColor: colors.border, marginTop: spacing.lg },
  quoteDetail: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: spacing.md },
  validity: { color: colors.muted, fontSize: 12, marginVertical: spacing.md },
  explain: { color: colors.muted, lineHeight: 21, marginVertical: spacing.lg },
  reconnectStatus: { color: colors.cyan, lineHeight: 20, marginBottom: spacing.md },
  hash: { color: colors.cyan, fontSize: 11, lineHeight: 17, marginTop: spacing.md },
  success: { color: colors.success, fontWeight: '800', marginTop: spacing.md },
  error: { color: colors.danger, fontWeight: '700', marginBottom: spacing.md },
});
