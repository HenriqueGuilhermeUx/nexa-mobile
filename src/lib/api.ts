import { Platform } from 'react-native';
import { router } from 'expo-router';

import { config } from '@/config';
import { notifyForceUpdateRequired } from '@/lib/forceUpdate';
import {
  parseRecurringFundingIntent,
  recurringIntentSummary,
} from '@/lib/nexaRecurringIntent';

interface ApiOptions extends RequestInit {
  accessToken?: string;
  privyAccessToken?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function messageFromPayload(payload: any, status: number) {
  const raw = payload?.message || payload?.error || payload?.code;
  if (Array.isArray(raw)) return raw.join(', ');
  if (raw && typeof raw === 'object') return JSON.stringify(raw);
  return String(raw || `Falha na API (${status}).`);
}

async function request<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  headers.set('X-Nexa-App-Version', config.appVersion);
  headers.set('X-Nexa-App-Build', config.appBuild);
  headers.set('X-Nexa-Platform', Platform.OS);

  if (options.accessToken) {
    headers.set('Authorization', `Bearer ${options.accessToken}`);
  }
  if (options.privyAccessToken) {
    headers.set('x-privy-access-token', `Bearer ${options.privyAccessToken}`);
  }

  const response = await fetch(`${config.apiUrl}${path}`, {
    ...options,
    headers,
  });
  const text = await response.text();
  let payload: any = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { message: text };
  }

  if (!response.ok) {
    if (
      response.status === 426 &&
      String(payload?.code || '') === 'APP_UPDATE_REQUIRED'
    ) {
      notifyForceUpdateRequired(payload);
    }

    throw new ApiError(
      messageFromPayload(payload, response.status),
      response.status,
      payload?.code,
      payload,
    );
  }
  return payload as T;
}

export interface NexaUserSummary {
  id?: string;
  email?: string;
  cpf?: string | null;
  residenceCountry?: string;
  fullName?: string;
  phone?: string | null;
  username?: string | null;
  handle?: string | null;
  nexaId?: string | null;
  kycStatus?: 'pending' | 'in_review' | 'approved' | 'rejected' | string;
  kycVerifiedAt?: string | null;
  pixKey?: string | null;
  pixKeyType?: string | null;
  pixWithdrawEnabled?: boolean;
  wallet?: {
    address?: string | null;
    provider?: string | null;
    network?: string | null;
  };
}

export interface LoginResponse {
  accessToken?: string;
  access_token?: string;
  refreshToken?: string;
  refresh_token?: string;
  token?: string;
  tokens?: {
    accessToken?: string;
    refreshToken?: string;
  };
  user?: NexaUserSummary;
}

export interface RegistrationData {
  fullName: string;
  email: string;
  cpf?: string;
  countryCode?: string;
  phone?: string;
  password: string;
  communicationConsents?: { email:boolean; whatsapp:boolean; telegram:boolean };
  /** Convite da lista de espera (onda). O backend continua fail-closed:
   *  sem convite válido/onda aberta, nenhum cadastro é criado. */
  waitlistInvite?: boolean;
  waitlistWave?: string;
}

export interface CountryCapabilities {
  countryCode: string;
  market?: string;
  onboarding?: {
    status?: 'active' | 'preview' | 'unavailable' | string;
    registrationEnabled?: boolean;
    kycProvider?: string;
    documentModel?: string;
  };
  wallet?: {
    status?: 'active' | 'preview' | 'unavailable' | string;
    provider?: string;
    sourceOfTruth?: string;
  };
  funding?: Record<string, string>;
  payout?: Record<string, string>;
  globalAccount?: string;
  cards?: string;
  stablecoins?: Record<string, string>;
}

export interface BrazilKycStatus {
  success: boolean;
  provider?: string;
  flow?: string | null;
  kycStatus: 'pending' | 'in_review' | 'approved' | 'rejected' | string;
  diditSessionId?: string | null;
  diditSessionStatus?: string | null;
  outcomeCode?: string | null;
  matchType?: string | null;
  documentFallbackRequired?: boolean;
  manualReviewRequired?: boolean;
  verificationUrl?: string | null;
  nextAction?:
    | 'approved'
    | 'start_verification'
    | 'resume_verification'
    | 'document_fallback'
    | 'manual_review'
    | 'retry_selfie'
    | 'wait'
    | string;
  kycVerifiedAt?: string | null;
  alreadyApproved?: boolean;
}

export interface PixRedemption {
  id: string;
  userId: string;
  amountBrl: number | string;
  amountUsdc: number | string;
  exchangeRate: number | string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | string;
  payoutModel?: 'actual_sale_net' | 'fixed_brl_legacy' | string;
  estimatedAmountBrl?: number | string | null;
  settledAmountBrl?: number | string | null;
  saleProceedsBrl?: number | string | null;
  nexaFeeBrl?: number | string | null;
  pixOutFeeBrl?: number | string | null;
  pixKey?: string | null;
  pixReference?: string | null;
  externalId?: string | null;
  endToEndId?: string | null;
  failureReason?: string | null;
  settlementMetadata?: Record<string, unknown> | null;
  createdAt?: string | null;
  completedAt?: string | null;
}

export interface AssistantCapabilities {
  enabled: boolean;
  mode?: string;
  brandSurface?: string;
  engine?: string;
  scopes?: string[];
  financialContext?: string;
  financialExecution?: boolean;
  paymentPreparation?: boolean;
  paymentExecution?: boolean;
  embeddedExperience?: boolean;
}

export interface StaffAttentionItem {
  id: string;
  source: 'docwallet' | 'healthwallet';
  kind: string;
  title: string;
  summary: string;
  dueAt?: string | null;
  count?: number | null;
  action?: 'open_docwallet' | 'open_healthwallet';
}

export interface StaffAttentionResponse {
  success: boolean;
  enabled: boolean;
  mode?: string;
  items: StaffAttentionItem[];
  sources?: Array<{
    source: 'docwallet' | 'healthwallet';
    status: string;
    itemCount: number;
  }>;
  sensitivePayloadIncluded?: boolean;
}

export interface MayaAuthorityState {
  level: number;
  level2Actions: string[];
  grantedAt?: string | null;
  revokedAt?: string | null;
  draftsToday: number;
  maxDraftsPerDay: number;
  memoryOptIn: boolean;
  preferences: Record<string, string>;
  routines: MayaRoutine[];
  financialExecution: false;
  advisorEnabled: boolean;
}

export interface MayaRoutine {
  id: string;
  kind: 'daily_briefing' | 'weekly_review';
  time: string;
  weekdays: number[];
  enabled: boolean;
  createdAt: string;
}

export interface MayaActionLogItem {
  id: string;
  action: string;
  detail: string;
  levelAtTime: number;
  draft?: { title: string; body: string } | null;
  createdAt: string;
}

export interface MayaPreparedIntent {
  id: string;
  asset: string;
  assetLabel: string;
  side: 'buy' | 'sell';
  amountBrl: number;
  spreadPercent: number;
  status: 'prepared';
  requiresClientConfirmation: true;
  executedByMaya: false;
  expiresAt: string;
  confirmRoute: string;
  warnings: string[];
}

export interface MayaUsageSnapshot {
  exposureBrl: number;
  monthGrossBrl: number;
  irStatus: 'none' | 'submitted' | 'approved' | 'rejected';
  approvedLimitBrl?: number | null;
}

export interface AssistantChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantChatResponse {
  success: boolean;
  mode?: string;
  response: string;
  capabilities?: AssistantCapabilities;
  engineMetadata?: {
    bridgeVersion?: string | null;
    memoryMode?: string | null;
  };
}

export interface NexaIdAccessTokenResponse {
  success: boolean;
  token?: string;
  expiresAt?: string;
  message?: string;
}

export interface CryptoTaxMonth {
  month: string;
  alienationsBrl: number;
  gainsBrl: number;
  lossesBrl: number;
  exempt: boolean;
  exemptGainBrl: number;
  taxableGainBrl: number;
  taxBrl: number;
  darfCode: string | null;
  darfDueDate: string | null;
}

export interface CryptoTaxHolding {
  asset: string;
  quantity: number;
  costBrl: number;
  averageCostBrl: number;
  irpfGroup: string;
  irpfCode: string;
  irpfCodeLabel: string;
  mustDeclare: boolean;
  discriminacao: string;
}

export interface CryptoTaxReport {
  year: number;
  months: CryptoTaxMonth[];
  openingHoldings: CryptoTaxHolding[];
  closingHoldings: CryptoTaxHolding[];
  totals: { alienationsBrl: number; exemptGainBrl: number; taxableGainBrl: number; taxBrl: number };
  pending: Array<{ operationId: string; at: string; reason: string }>;
  notes: string[];
}

export function tokensFromLogin(response: LoginResponse) {
  const accessToken =
    response.accessToken ||
    response.access_token ||
    response.token ||
    response.tokens?.accessToken;
  const refreshToken =
    response.refreshToken ||
    response.refresh_token ||
    response.tokens?.refreshToken ||
    null;
  if (!accessToken) throw new Error('A Nexa não retornou uma sessão válida.');
  return { accessToken, refreshToken };
}

function normalizeDirectProfile(response: any) {
  const profile = response?.profile || response || {};
  const status = String(profile?.status || '').trim().toLowerCase();

  if (status !== 'pilot') return response;

  const normalizedProfile = {
    ...profile,
    isLegacyBeta: false,
    settlementProfile: 'wallet_first_pilot',
  };

  if (response?.profile) {
    return {
      ...response,
      profile: normalizedProfile,
    };
  }

  return normalizedProfile;
}

export const nexaApi = {
  countryCapabilities(countryCode: string) {
    return request<CountryCapabilities>(
      `/nexa-rails/v1/capabilities/${encodeURIComponent(countryCode)}`,
    );
  },

  getCommunicationConsents(accessToken: string) {
    return request<{
      success:boolean;
      channels:Record<'email'|'whatsapp'|'telegram',{granted:boolean;grantedAt:string|null;revokedAt:string|null}>;
    }>('/lifecycle/communication-consents',{accessToken});
  },

  updateCommunicationConsents(accessToken:string,channels:Partial<Record<'email'|'whatsapp'|'telegram',boolean>>) {
    return request<any>('/lifecycle/communication-consents',{
      method:'POST',accessToken,body:JSON.stringify({channels}),
    });
  },

  register(data: RegistrationData) {
    return request<LoginResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  login(email: string, password: string) {
    return request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  refresh(refreshToken: string) {
    return request<LoginResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  },

  me(accessToken: string) {
    return request<any>('/user/me', { accessToken });
  },

  createNexaIdAccessToken(accessToken: string) {
    return request<NexaIdAccessTokenResponse>('/nexa-id/access-token-secure', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({}),
    });
  },

  assistantCapabilities(accessToken: string) {
    return request<AssistantCapabilities>('/staff/capabilities', {
      accessToken,
    });
  },

  assistantAttention(accessToken: string) {
    return request<StaffAttentionResponse>('/staff/attention', {
      accessToken,
    });
  },

// Maya Nível 2 + conselheira (gated no backend; flags OFF recusam).
  mayaAuthority(accessToken: string) {
    return request<{ success: boolean; state: MayaAuthorityState }>(
      '/staff/maya/authority',
      { accessToken },
    );
  },

  grantMayaLevel2(accessToken: string, actions: string[]) {
    return request<{ success: boolean; state: MayaAuthorityState }>(
      '/staff/maya/grant',
      { method: 'POST', accessToken, body: JSON.stringify({ actions }) },
    );
  },

  revokeMayaDelegation(accessToken: string) {
    return request<{ success: boolean; state: MayaAuthorityState }>(
      '/staff/maya/revoke',
      { method: 'POST', accessToken, body: JSON.stringify({}) },
    );
  },

  runMayaAction(
    accessToken: string,
    action: string,
    followupFor?: string,
  ) {
    return request<{ success: boolean; action: string; result: any }>(
      '/staff/maya/actions/run',
      {
        method: 'POST',
        accessToken,
        body: JSON.stringify({ action, followupFor }),
      },
    );
  },

  mayaActions(accessToken: string) {
    return request<{ success: boolean; actions: MayaActionLogItem[] }>(
      '/staff/maya/actions',
      { accessToken },
    );
  },

  addMayaRoutine(accessToken: string, kind: string, time: string) {
    return request<{ success: boolean; routine: MayaRoutine }>(
      '/staff/maya/routines',
      { method: 'POST', accessToken, body: JSON.stringify({ kind, time }) },
    );
  },

  removeMayaRoutine(accessToken: string, id: string) {
    return request<{ success: boolean; removed: boolean }>(
      '/staff/maya/routines/remove',
      { method: 'POST', accessToken, body: JSON.stringify({ id }) },
    );
  },

  setMayaMemory(
    accessToken: string,
    optIn: boolean,
    preferences: Record<string, string> = {},
  ) {
    return request<{ success: boolean; state: MayaAuthorityState }>(
      '/staff/maya/memory',
      {
        method: 'POST',
        accessToken,
        body: JSON.stringify({ optIn, preferences }),
      },
    );
  },

  mayaAdvisorAlerts(accessToken: string, usage: MayaUsageSnapshot) {
    return request<{
      success: boolean;
      alerts: Array<{ kind: string; title: string; summary: string }>;
    }>('/staff/maya/advisor/alerts', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ usage }),
    });
  },

  mayaPrepareTrade(
    accessToken: string,
    input: {
      asset: 'WBTC' | 'WETH' | 'USDC';
      side: 'buy' | 'sell';
      amountBrl: number;
      usage: MayaUsageSnapshot;
    },
  ) {
    return request<{
      success: boolean;
      intent?: MayaPreparedIntent;
      reason?: string;
      message?: string;
    }>('/staff/maya/advisor/prepare-trade', {
      method: 'POST',
      accessToken,
      body: JSON.stringify(input),
    });
  },

  mayaAdvisorFeed(accessToken: string, usage: MayaUsageSnapshot) {
    return request<{
      success: boolean;
      items: Array<{
        id: string;
        title: string;
        summary: string;
        dueAt?: string | null;
        source: string;
      }>;
    }>('/staff/maya/advisor/feed', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ usage, attentionItems: [] }),
    });
  },

  assistantChat(
    accessToken: string,
    message: string,
    conversationHistory: AssistantChatMessage[] = [],
  ) {
    const recurringIntent = config.efiOpenFinanceEnabled
      ? parseRecurringFundingIntent(message)
      : null;

    if (recurringIntent) {
      const summary = recurringIntentSummary(recurringIntent);
      const bankCopy = recurringIntent.bankHint
        ? ` do ${recurringIntent.bankHint}`
        : '';

      setTimeout(() => {
        router.push({
          pathname: '/open-finance-recurring',
          params: {
            amount: String(recurringIntent.amountBrl),
            day: String(recurringIntent.dayOfMonth),
            bank: recurringIntent.bankHint || '',
          },
        });
      }, 500);

      return Promise.resolve<AssistantChatResponse>({
        success: true,
        mode: 'local-financial-preparation',
        response:
          `Entendi: ${summary}${bankCopy}. Vou abrir a preparação dessa recorrência para você revisar. ` +
          'Nenhuma movimentação será feita agora; a criação só acontece depois da sua confirmação na Nexa e autorização no seu banco.',
      });
    }

    return request<AssistantChatResponse>('/staff/chat', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({
        message,
        conversationHistory,
      }),
    });
  },

  startBrazilKyc(accessToken: string, consent = true) {
    return request<BrazilKycStatus>('/kyc/didit/brazil/start', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ consent }),
    });
  },

  startGlobalKyc(accessToken: string, consent = true) {
    return request<BrazilKycStatus>('/kyc/didit/global/start', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ consent }),
    });
  },

  getMyKycStatus(accessToken: string) {
    return request<BrazilKycStatus>('/kyc/didit/me', { accessToken });
  },

  getMyGlobalKycStatus(accessToken: string) {
    return request<BrazilKycStatus>('/kyc/didit/global/me', { accessToken });
  },

  configurePayoutOnboarding(
    accessToken: string,
    pixKeyType: 'CPF' | 'EMAIL' | 'PHONE',
  ) {
    return request<any>('/d1-payout/onboarding', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ pixKeyType }),
    });
  },

  payoutSubaccountStatus(accessToken: string) {
    return request<any>('/d1-payout/subaccount/me', { accessToken });
  },

  async directProfile(accessToken: string) {
    const response = await request<any>('/direct-settlement/profile', { accessToken });
    return normalizeDirectProfile(response);
  },

  linkWallet(
    accessToken: string,
    privyAccessToken: string,
    wallet: { privyWalletId?: string; walletAddress: string },
  ) {
    return request<any>('/direct-settlement/wallet/link', {
      method: 'POST',
      accessToken,
      privyAccessToken,
      body: JSON.stringify(wallet),
    });
  },

  auditWallet(accessToken: string) {
    return request<any>('/direct-settlement/wallet/audit', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({}),
    });
  },

  listOrders(accessToken: string) {
    return request<any>('/direct-settlement/orders', { accessToken });
  },

  listPixRedemptions(accessToken: string) {
    return request<PixRedemption[]>('/payment/user', { accessToken });
  },

  getCryptoTaxReport(accessToken: string, year: number) {
    return request<CryptoTaxReport>(`/tax-report/crypto?year=${year}`, { accessToken });
  },

  listFiatDeposits(accessToken: string) {
    return request<any[]>('/fiat-deposit/list', { accessToken });
  },

  createWalletFirstPixCharge(accessToken: string, amountBrl: number) {
    return request<any>('/fiat-deposit/woovi/create-charge', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ amountBrl }),
    });
  },

  reconcileWalletFirstPixCharge(accessToken: string, correlationID: string) {
    return request<any>('/fiat-deposit/woovi/reconcile-controlled-charge', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ correlationID }),
    });
  },

  getWalletFirstPixStatus(accessToken: string, correlationID: string) {
    return request<any>(
      `/fiat-deposit/wallet-first/status/${encodeURIComponent(correlationID)}`,
      { accessToken },
    );
  },

  getPixRedemption(accessToken: string, paymentId: string) {
    return request<PixRedemption>(
      `/payment/status/${encodeURIComponent(paymentId)}`,
      { accessToken },
    );
  },

  createEntryOrder(
    accessToken: string,
    data: { grossBrl: number; clientRequestId: string },
  ) {
    return request<any>('/direct-settlement/orders/entry', {
      method: 'POST',
      accessToken,
      body: JSON.stringify(data),
    });
  },

  createExitOrder(
    accessToken: string,
    data: { amountUsdc: number; clientRequestId: string },
  ) {
    return request<any>('/direct-settlement/orders/exit', {
      method: 'POST',
      accessToken,
      body: JSON.stringify(data),
    });
  },

  requestPixRedemption(
    accessToken: string,
    data: { amountUsdc: number; pixKey: string },
  ) {
    return request<any>('/payment/pix/redemption', {
      method: 'POST',
      accessToken,
      body: JSON.stringify(data),
    });
  },

  // --- Gaps 30/12/2026: superfícies gated (flag OFF = nenhuma chamada) ---
  // Termos de interface: aceite versionado. Backend gated recusa fora do gate.
  acceptInterfaceTerms(accessToken: string, version: string) {
    return request<any>('/user/interface-terms/accept', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ version }),
    });
  },

  // Premium USDC direto (parâmetros 29/12): consentimento revogável,
  // 1ª mensalidade a 3,99%, carência de 5 dias, avisos 7/3/1, aniversário.
  // As rotas vivem atrás da flag do backend; sem ela, 503 e nada cobra.
  premiumConsent(accessToken: string, version: string) {
    return request<any>('/premium/consent', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ version }),
    });
  },

  premiumSubscribe(accessToken: string, clientRequestId: string) {
    return request<any>('/premium/subscribe', {
      method: 'POST',
      accessToken,
      body: JSON.stringify({ clientRequestId }),
    });
  },

  premiumCancel(accessToken: string) {
    return request<any>('/premium/cancel', { method: 'POST', accessToken });
  },

  premiumRevokeConsent(accessToken: string) {
    return request<any>('/premium/consent/revoke', {
      method: 'POST',
      accessToken,
    });
  },

  // Checkout PJ (motor #392 + presencial #409, flag do backend OFF;
  // operar depende de QFC/Pix de terceiros na Transfero).
  checkoutPosAuth(slug: string, pin: string, terminalCode?: string) {
    return request<any>('/pos/auth', {
      method: 'POST',
      body: JSON.stringify({ slug, pin, terminalCode }),
    });
  },

  checkoutPosCreateCharge(
    posToken: string,
    data: { amount: number; description?: string; clientRequestId: string },
  ) {
    return request<any>('/pos/charges', {
      method: 'POST',
      headers: { Authorization: `Bearer ${posToken}` },
      body: JSON.stringify({ ...data, chargeCurrency: 'BRL' }),
    });
  },

  checkoutPosRecent(posToken: string) {
    return request<any>('/pos/charges/recent?limit=10', {
      headers: { Authorization: `Bearer ${posToken}` },
    });
  },

  checkoutCreatePaymentLink(
    accessToken: string,
    data: { amountBrl?: number; description?: string; clientRequestId: string },
  ) {
    return request<any>('/merchant/payment-links', {
      method: 'POST',
      accessToken,
      body: JSON.stringify(data),
    });
  },

  checkoutListPaymentLinks(accessToken: string) {
    return request<any>('/merchant/payment-links', { accessToken });
  },

  checkoutPosTerminals(accessToken: string) {
    return request<any>('/merchant/pos/terminals', { accessToken });
  },
};
