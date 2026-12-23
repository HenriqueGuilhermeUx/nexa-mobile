import { Platform } from 'react-native';

import { config } from '@/config';

async function postJson<T>(
  accessToken: string,
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(`${config.apiUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'X-Nexa-App-Version': config.appVersion,
      'X-Nexa-App-Build': config.appBuild,
      'X-Nexa-Platform': Platform.OS,
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  let payload: any = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { message: text };
  }

  if (!response.ok) {
    const raw = payload?.message || payload?.error || payload?.code;
    const message = Array.isArray(raw)
      ? raw.join(', ')
      : typeof raw === 'object'
        ? JSON.stringify(raw)
        : String(raw || `Falha na API (${response.status}).`);
    throw new Error(message);
  }

  return payload as T;
}

async function getJson<T>(accessToken: string, path: string): Promise<T> {
  const response = await fetch(`${config.apiUrl}${path}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'X-Nexa-App-Version': config.appVersion,
      'X-Nexa-App-Build': config.appBuild,
      'X-Nexa-Platform': Platform.OS,
    },
  });

  const text = await response.text();
  let payload: any = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { message: text };
  }

  if (!response.ok) {
    const raw = payload?.message || payload?.error || payload?.code;
    const message = Array.isArray(raw)
      ? raw.join(', ')
      : typeof raw === 'object'
        ? JSON.stringify(raw)
        : String(raw || `Falha na API (${response.status}).`);
    throw new Error(message);
  }

  return payload as T;
}

export type PreparedWalletTransaction = {
  chainId: number;
  from: string;
  to: string;
  data: string;
  value?: string;
  gas?: string | null;
  gasPrice?: string | null;
};

export type ClientSponsorshipCredentials = {
  success: true;
  chainId: 137;
  wallet: string;
  jwt: string;
  policyId: string;
  expiresAt: string;
};

export function prepareDirectTransfer(
  accessToken: string,
  receiverUsername: string,
  amountUsdc: number,
) {
  return postJson<any>(
    accessToken,
    '/wallet-v15/transfer/onchain-direct/prepare',
    { receiverUsername, amountUsdc },
  );
}

export function confirmDirectTransfer(
  accessToken: string,
  receiverUsername: string,
  amountUsdc: number,
  txHash: string,
) {
  return postJson<any>(
    accessToken,
    '/wallet-v15/transfer/onchain-direct/confirm',
    { receiverUsername, amountUsdc, txHash },
  );
}

/** Resolve um @username para exibir nome completo na revisão (GET /user/by-username). */
export function lookupUserByUsername(accessToken: string, username: string) {
  return getJson<any>(
    accessToken,
    `/user/by-username/${encodeURIComponent(username.trim().replace(/^@/, '').toLowerCase())}`,
  );
}

export function getWalletFirstSwapQuote(
  accessToken: string,
  toAsset: 'BTC' | 'ETH',
  amountUsdc: number,
) {
  return postJson<any>(accessToken, '/wallet-v15/swap/quote', {
    toAsset,
    amountUsdc,
  });
}

export function prepareWalletFirstSwap(
  accessToken: string,
  toAsset: 'BTC' | 'ETH',
  amountUsdc: number,
) {
  return postJson<any>(accessToken, '/wallet-v15/swap/prepare', {
    toAsset,
    amountUsdc,
  });
}

export function getClientSwapSponsorshipCredentials(
  accessToken: string,
  intentToken: string,
) {
  return postJson<ClientSponsorshipCredentials>(
    accessToken,
    '/wallet-v15/swap/client-sponsorship-credentials',
    { intentToken },
  );
}

export function executeSponsoredWalletFirstSwap(
  accessToken: string,
  intentToken: string,
  swapTransaction: PreparedWalletTransaction,
  privyAccessToken: string,
  privyIdentityToken: string,
) {
  return postJson<any>(accessToken, '/wallet-v15/swap/execute-sponsored', {
    intentToken,
    swapTransaction,
    privyAccessToken,
    privyIdentityToken,
  });
}

export function confirmWalletFirstSwap(
  accessToken: string,
  intentToken: string,
  txHash: string,
) {
  return postJson<any>(accessToken, '/wallet-v15/swap/confirm', {
    intentToken,
    txHash,
  });
}

export function confirmClientSponsoredWalletFirstSwap(
  accessToken: string,
  intentToken: string,
  txHash: string,
) {
  return postJson<any>(accessToken, '/wallet-v15/swap/confirm-client-sponsored', {
    intentToken,
    txHash,
  });
}

export function getPremiumGoldQuote(accessToken: string, amountUsdc: number) {
  return postJson<any>(accessToken, '/wallet-v15/gold/quote', { amountUsdc });
}

export function preparePremiumGoldPurchase(accessToken: string, amountUsdc: number) {
  return postJson<any>(accessToken, '/wallet-v15/gold/prepare', { amountUsdc });
}

export function getPremiumGoldSponsorshipCredentials(
  accessToken: string,
  intentToken: string,
) {
  return postJson<ClientSponsorshipCredentials>(
    accessToken,
    '/wallet-v15/gold/client-sponsorship-credentials',
    { intentToken },
  );
}

export function confirmPremiumGoldPurchase(
  accessToken: string,
  intentToken: string,
  originTxHash: string,
) {
  return postJson<any>(accessToken, '/wallet-v15/gold/confirm', {
    intentToken,
    originTxHash,
  });
}

export function normalizeWalletAddress(value: unknown) {
  return String(value || '').trim().toLowerCase();
}

export function truncateWalletAddress(value: unknown) {
  const address = String(value || '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) return '';
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export type GasSponsorship = {
  sponsored: boolean;
  source: 'backend' | 'default';
};

/**
 * Lê o patrocínio de gas da resposta do prepare.
 * O backend (PR transferencias-patrocinio-limites) vai passar a informar o campo;
 * enquanto ele não existir, assume que o usuário paga o gas em POL — nunca
 * prometa patrocínio que não foi confirmado.
 */
export function readGasSponsorship(prepared: any): GasSponsorship {
  const candidates = [
    prepared?.gasSponsorship?.sponsored,
    prepared?.gasSponsored,
    prepared?.sponsorship?.sponsored,
    prepared?.gas?.sponsored,
    prepared?.transactionRequest?.gasSponsored,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'boolean') {
      return { sponsored: candidate, source: 'backend' };
    }
  }
  return { sponsored: false, source: 'default' };
}

export function isInsufficientGasError(error: unknown) {
  const message = String(
    (error as any)?.message || error || '',
  ).toLowerCase();
  return (
    message.includes('no_pol_for_gas') ||
    message.includes('insufficient funds') ||
    message.includes('insufficient pol') ||
    message.includes('insufficient_gas') ||
    message.includes('out of gas') ||
    message.includes('gas required exceeds') ||
    message.includes('exceeds the balance')
  );
}

export async function assertPolygonProvider(provider: any) {
  if (!provider || typeof provider.request !== 'function') {
    throw new Error('A carteira não está pronta para assinar transações.');
  }

  const chainId = String(
    (await provider.request({ method: 'eth_chainId' }).catch(() => '')) || '',
  ).toLowerCase();
  if (chainId === '0x89' || chainId === '137') return;

  await provider.request({
    method: 'wallet_switchEthereumChain',
    params: [{ chainId: '0x89' }],
  });

  const switched = String(
    (await provider.request({ method: 'eth_chainId' }).catch(() => '')) || '',
  ).toLowerCase();
  if (switched !== '0x89' && switched !== '137') {
    throw new Error('Não foi possível selecionar a rede Polygon.');
  }
}

export async function sendPreparedWalletTransaction(
  provider: any,
  transaction: PreparedWalletTransaction,
) {
  await assertPolygonProvider(provider);

  const accounts = await provider.request({ method: 'eth_accounts' }).catch(() => []);
  const expectedFrom = normalizeWalletAddress(transaction.from);
  if (
    !Array.isArray(accounts) ||
    !accounts.some((account: unknown) => normalizeWalletAddress(account) === expectedFrom)
  ) {
    throw new Error('A carteira ativa não corresponde à carteira vinculada à Nexa.');
  }

  const request: Record<string, string> = {
    from: transaction.from,
    to: transaction.to,
    data: transaction.data,
    value: transaction.value || '0x0',
  };

  if (transaction.gas) request.gas = transaction.gas;
  if (transaction.gasPrice) request.gasPrice = transaction.gasPrice;

  const txHash = await provider.request({
    method: 'eth_sendTransaction',
    params: [request],
  });
  const normalized = String(txHash || '').trim();
  if (!/^0x[a-fA-F0-9]{64}$/.test(normalized)) {
    throw new Error('A carteira não retornou um hash de transação válido.');
  }
  return normalized;
}


/**
 * Venda de volta Wallet-First (draft, Linha 5): WBTC/WETH (Polygon) e
 * PAXG (Ethereum) -> USDC (Polygon). O backend só cota/prepara/confirma;
 * quem assina é o usuário na carteira Privy. prepare fica atrás de flag
 * desligada no backend até homologação.
 */
export type InvestSellAsset = 'WBTC' | 'WETH' | 'PAXG';

export const INVEST_SELL_LABELS: Record<
  InvestSellAsset,
  { label: string; displayName: string; disclosure: string }
> = {
  WBTC: {
    label: 'WBTC',
    displayName: 'WBTC (Bitcoin embrulhado)',
    disclosure:
      'WBTC é um token na Polygon lastreado em Bitcoin por custodiante. Não é BTC nativo na rede Bitcoin.',
  },
  WETH: {
    label: 'WETH',
    displayName: 'WETH (Ether embrulhado)',
    disclosure:
      'WETH é a versão embrulhada (ERC-20) do Ether na Polygon. Não é ETH nativo.',
  },
  PAXG: {
    label: 'OURO (PAXG)',
    displayName: 'PAXG (ouro tokenizado)',
    disclosure:
      'PAXG é ouro tokenizado emitido pela Paxos. Há risco de emissor e regras/mínimos de resgate do emissor; não é ouro físico em sua posse.',
  },
};

export function getInvestSellQuote(
  accessToken: string,
  fromAsset: InvestSellAsset,
  amount: string,
) {
  return postJson<any>(accessToken, '/wallet-v15/swap/sell-quote', {
    fromAsset,
    amount,
  });
}

export function prepareInvestSell(
  accessToken: string,
  fromAsset: InvestSellAsset,
  amount: string,
) {
  return postJson<any>(accessToken, '/wallet-v15/swap/sell-prepare', {
    fromAsset,
    amount,
  });
}

export function confirmInvestSell(
  accessToken: string,
  intentToken: string,
  txHash: string,
) {
  return postJson<any>(accessToken, '/wallet-v15/swap/sell-confirm', {
    intentToken,
    txHash,
  });
}
