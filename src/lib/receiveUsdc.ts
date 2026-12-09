import { Platform } from 'react-native';

import { config } from '@/config';

export const POLYGON_CHAIN_ID = 137;

export const POLYGON_USDC_CONTRACT =
  '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359';

/**
 * Endpoint de recebimentos na wallet, da PR companheira de backend
 * (receber-usdc-deteccao-externa). Ele pode ainda não existir em produção:
 * `listInboundUsdcTransfers` trata qualquer falha como "indisponível"
 * (retorna null) e a tela segue funcionando sem essa seção.
 */
export const INBOUND_TRANSFERS_PATH = '/wallet-v15/transfers/inbound';

export type UsdcDepositStatus = 'pending' | 'completed' | 'failed' | string;

export interface UsdcDeposit {
  id: string;
  userId?: string;
  amountExpected?: number | string;
  amountReceived?: number | string;
  treasuryAddress?: string;
  network?: string;
  asset?: string;
  status?: UsdcDepositStatus;
  txHash?: string | null;
  fromAddress?: string | null;
  blockNumber?: string | null;
  completedAt?: string | null;
  createdAt?: string | null;
  metadata?: any;
}

export interface UsdcDepositCreateResponse {
  success?: boolean;
  network?: string;
  asset?: string;
  depositId?: string;
  treasuryAddress?: string;
  amountExpected?: number;
  qrCodeValue?: string;
  fee?: { percent?: number; description?: string };
  warning?: string;
  status?: UsdcDepositStatus;
}

export interface InboundUsdcTransfer {
  id: string;
  txHash?: string | null;
  fromAddress?: string | null;
  fromUsername?: string | null;
  fromLabel?: string | null;
  /** 'external' = veio de outra carteira; 'nexa' = veio de dentro da Nexa. */
  source?: 'external' | 'nexa' | string;
  amountUsdc?: number | string;
  status?: string;
  createdAt?: string | null;
}

export interface WalletFirstMeResponse {
  success?: boolean;
  portfolio?: {
    address?: string | null;
    walletReady?: boolean;
    balances?: { USDC?: number | string };
  };
}

type ApiFailure = Error & { status?: number; code?: string };

function apiError(payload: any, fallbackStatus: number): ApiFailure {
  const raw = payload?.message || payload?.error || payload?.code;
  const message = Array.isArray(raw)
    ? raw.join(', ')
    : typeof raw === 'object'
      ? JSON.stringify(raw)
      : String(raw || `Falha na API (${fallbackStatus}).`);
  const error = new Error(message) as ApiFailure;
  error.status = fallbackStatus;
  error.code = typeof payload?.code === 'string' ? payload.code : undefined;
  return error;
}

async function requestJson<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Authorization', `Bearer ${accessToken}`);
  headers.set('X-Nexa-App-Version', config.appVersion);
  headers.set('X-Nexa-App-Build', config.appBuild);
  headers.set('X-Nexa-Platform', Platform.OS);

  const response = await fetch(`${config.apiUrl}${path}`, {
    ...init,
    headers,
  });
  const text = await response.text();
  let payload: any = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { message: text };
  }

  if (!response.ok) throw apiError(payload, response.status);
  return payload as T;
}

function postJson<T>(
  accessToken: string,
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  return requestJson<T>(accessToken, path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

function getJson<T>(accessToken: string, path: string): Promise<T> {
  return requestJson<T>(accessToken, path, { method: 'GET' });
}

/**
 * Cria um depósito externo (Caminho B): devolve o endereço da treasury da
 * Nexa para onde o usuário envia USDC na Polygon. Taxa padrão de 1%.
 * Falha se TREASURY_WALLET_ADDRESS não estiver configurada no Render.
 */
export function createUsdcDeposit(
  accessToken: string,
  amountExpected?: number,
): Promise<UsdcDepositCreateResponse> {
  return postJson<UsdcDepositCreateResponse>(
    accessToken,
    '/usdc-deposit/create',
    { amountExpected: Number(amountExpected || 0) },
  );
}

/** Confirma um depósito com o hash da transação na Polygon. */
export function confirmUsdcDepositByTx(
  accessToken: string,
  depositId: string,
  txHash: string,
): Promise<any> {
  return postJson<any>(accessToken, '/usdc-deposit/confirm-by-tx', {
    depositId,
    txHash,
  });
}

/** Busca um depósito pelo id (para acompanhar o status). */
export function getUsdcDeposit(
  accessToken: string,
  depositId: string,
): Promise<{ success?: boolean; deposit?: UsdcDeposit }> {
  return getJson<{ success?: boolean; deposit?: UsdcDeposit }>(
    accessToken,
    `/usdc-deposit/${encodeURIComponent(depositId)}`,
  );
}

/** Lista os depósitos externos do usuário (mais recentes primeiro). */
export function listUsdcDeposits(
  accessToken: string,
): Promise<{ success?: boolean; total?: number; deposits?: UsdcDeposit[] }> {
  return getJson<{ success?: boolean; total?: number; deposits?: UsdcDeposit[] }>(
    accessToken,
    '/usdc-deposit',
  );
}

/** Perfil Wallet-First: endereço da carteira vinculada e saldo USDC on-chain. */
export function getWalletFirstMe(
  accessToken: string,
): Promise<WalletFirstMeResponse> {
  return getJson<WalletFirstMeResponse>(accessToken, '/wallet-v15/me');
}

/**
 * Recebimentos na carteira do usuário (Caminho A), com origem.
 * Best-effort: retorna null quando o endpoint não existe ou falha — a
 * tela então mostra só os depósitos via Nexa e as duas opções de receber.
 */
export async function listInboundUsdcTransfers(
  accessToken: string,
): Promise<InboundUsdcTransfer[] | null> {
  try {
    const payload = await getJson<any>(accessToken, INBOUND_TRANSFERS_PATH);
    const items = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.transfers)
        ? payload.transfers
        : [];
    return items as InboundUsdcTransfer[];
  } catch {
    return null;
  }
}

export function truncateAddress(value: unknown) {
  const address = String(value || '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) return address || '—';
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function formatUsdc(value: unknown) {
  return `${Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  })} USDC`;
}

export function depositStatusLabel(status: unknown) {
  switch (String(status || '').toLowerCase()) {
    case 'completed':
      return 'Creditado';
    case 'failed':
      return 'Não concluído';
    default:
      return 'Aguardando envio';
  }
}
