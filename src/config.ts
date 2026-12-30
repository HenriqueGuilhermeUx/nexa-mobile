import Constants from 'expo-constants';

interface NexaExtra {
  apiUrl?: string;
  efiOpenFinanceApiUrl?: string;
  privyAppId?: string;
  privyClientId?: string;
  financialExecutionEnabled?: boolean;
  ledgerOperationsEnabled?: boolean;
  balanceSource?: string;
  privyOptional?: boolean;
  releaseChannel?: string;
  androidTargetApi?: number;
  assistantEnabled?: boolean;
  efiOpenFinanceEnabled?: boolean;
  efiOpenFinanceRecurringEnabled?: boolean;
  ecosystemEnabled?: boolean;
  ecosystemOnboardingEnabled?: boolean;
  docWalletEnabled?: boolean;
  healthWalletEnabled?: boolean;
  docWalletUrl?: string;
  healthWalletUrl?: string;
  docWalletPlayStoreUrl?: string;
  healthWalletPlayStoreUrl?: string;
  docWalletAppStoreUrl?: string;
  healthWalletAppStoreUrl?: string;
}

const extra = (Constants.expoConfig?.extra || {}) as NexaExtra;
const envApiUrl = String(process.env.EXPO_PUBLIC_NEXA_API_URL || '').trim();
const envEfiOpenFinanceApiUrl = String(
  process.env.EXPO_PUBLIC_NEXA_EFI_OPEN_FINANCE_API_URL || '',
).trim();
const envFinancialExecution = String(
  process.env.EXPO_PUBLIC_NEXA_FINANCIAL_EXECUTION_ENABLED || '',
)
  .trim()
  .toLowerCase();
const envAssistantEnabled = String(
  process.env.EXPO_PUBLIC_NEXA_ASSISTANT_ENABLED || '',
)
  .trim()
  .toLowerCase();
const envEfiOpenFinanceEnabled = String(
  process.env.EXPO_PUBLIC_NEXA_EFI_OPEN_FINANCE_ENABLED || '',
)
  .trim()
  .toLowerCase();
const envEfiOpenFinanceRecurringEnabled = String(
  process.env.EXPO_PUBLIC_NEXA_EFI_OPEN_FINANCE_RECURRING_ENABLED || '',
)
  .trim()
  .toLowerCase();
const envEcosystemEnabled = String(
  process.env.EXPO_PUBLIC_NEXA_ECOSYSTEM_ENABLED || '',
).trim().toLowerCase();
const envEcosystemOnboardingEnabled = String(
  process.env.EXPO_PUBLIC_NEXA_ECOSYSTEM_ONBOARDING_ENABLED || '',
).trim().toLowerCase();
const envDocWalletEnabled = String(
  process.env.EXPO_PUBLIC_NEXA_DOCWALLET_ENABLED || '',
).trim().toLowerCase();
const envHealthWalletEnabled = String(
  process.env.EXPO_PUBLIC_NEXA_HEALTHWALLET_ENABLED || '',
).trim().toLowerCase();
const envDocWalletUrl = String(
  process.env.EXPO_PUBLIC_NEXA_DOCWALLET_URL || '',
).trim();
const envHealthWalletUrl = String(
  process.env.EXPO_PUBLIC_NEXA_HEALTHWALLET_URL || '',
).trim();
const envDocWalletPlayStoreUrl = String(
  process.env.EXPO_PUBLIC_NEXA_DOCWALLET_PLAY_STORE_URL || '',
).trim();
const envHealthWalletPlayStoreUrl = String(
  process.env.EXPO_PUBLIC_NEXA_HEALTHWALLET_PLAY_STORE_URL || '',
).trim();
const envDocWalletAppStoreUrl = String(
  process.env.EXPO_PUBLIC_NEXA_DOCWALLET_APP_STORE_URL || '',
).trim();
const envHealthWalletAppStoreUrl = String(
  process.env.EXPO_PUBLIC_NEXA_HEALTHWALLET_APP_STORE_URL || '',
).trim();
const envReleaseChannel = String(
  process.env.EXPO_PUBLIC_NEXA_RELEASE_CHANNEL || '',
).trim();

/**
 * Fail-closed (30/12/2026): flag só liga com env explícita 'true' no perfil
 * de build. Ausência NÃO cai mais para app.json > extra — antes, assistente,
 * Open Finance/Efí e recorrência ligavam em qualquer perfil que não dissesse
 * 'false' (inclusive preview), porque estavam true no extra. Quem liga é o
 * perfil do eas.json, de forma explícita e auditável.
 */
function flagEnabled(value: string | undefined): boolean {
  return String(value || '').trim().toLowerCase() === 'true';
}

const apiUrl =
  envApiUrl ||
  extra.apiUrl ||
  'https://nexa-backend-p2u0.onrender.com/api/v1';

export const config = {
  apiUrl,
  efiOpenFinanceApiUrl:
    envEfiOpenFinanceApiUrl || extra.efiOpenFinanceApiUrl || apiUrl,
  appVersion: Constants.expoConfig?.version || '2.0.23',
  appBuild: String(Constants.expoConfig?.android?.versionCode || '124'),
  privyAppId: extra.privyAppId || '',
  privyClientId: extra.privyClientId || '',
  financialExecutionEnabled: flagEnabled(envFinancialExecution),
  assistantEnabled: flagEnabled(envAssistantEnabled),
  mayaLevel2Enabled: flagEnabled(process.env.EXPO_PUBLIC_NEXA_MAYA_LEVEL2_ENABLED),
  mayaPremiumEnabled: flagEnabled(process.env.EXPO_PUBLIC_NEXA_MAYA_PREMIUM_ENABLED),
  /** Assinatura Premium no app (consentir/assinar/cancelar). OFF = só leitura de status. */
  premiumSubscriptionEnabled: flagEnabled(
    process.env.EXPO_PUBLIC_NEXA_PREMIUM_SUBSCRIPTION_ENABLED,
  ),
  /** Checkout PJ mobile (caixa/placa/link). Operar depende de QFC na Transfero. */
  checkoutPjEnabled: flagEnabled(process.env.EXPO_PUBLIC_NEXA_CHECKOUT_PJ_ENABLED),
  /** Cartão/funding de terceiro: fase 2, fora das diretrizes do Plano B. */
  fundCardEnabled: flagEnabled(process.env.EXPO_PUBLIC_NEXA_FUND_CARD_ENABLED),
  efiOpenFinanceEnabled: flagEnabled(envEfiOpenFinanceEnabled),
  efiOpenFinanceRecurringEnabled: flagEnabled(envEfiOpenFinanceRecurringEnabled),
  ecosystemEnabled: flagEnabled(envEcosystemEnabled),
  ecosystemOnboardingEnabled: flagEnabled(envEcosystemOnboardingEnabled),
  docWalletEnabled: flagEnabled(envDocWalletEnabled),
  healthWalletEnabled: flagEnabled(envHealthWalletEnabled),
  docWalletUrl:
    envDocWalletUrl || extra.docWalletUrl || 'https://trydocwallet.com',
  healthWalletUrl:
    envHealthWalletUrl || extra.healthWalletUrl || 'https://mydatamed.com/healthwallet',
  docWalletPlayStoreUrl:
    envDocWalletPlayStoreUrl ||
    extra.docWalletPlayStoreUrl ||
    'https://play.google.com/store/apps/details?id=br.com.alternativeventures.docwalletdocs',
  healthWalletPlayStoreUrl:
    envHealthWalletPlayStoreUrl ||
    extra.healthWalletPlayStoreUrl ||
    'https://play.google.com/store/apps/details?id=br.com.healthwallet.app',
  docWalletAppStoreUrl:
    envDocWalletAppStoreUrl || extra.docWalletAppStoreUrl || '',
  healthWalletAppStoreUrl:
    envHealthWalletAppStoreUrl || extra.healthWalletAppStoreUrl || '',
  ledgerOperationsEnabled: extra.ledgerOperationsEnabled !== false,
  balanceSource: extra.balanceSource || 'ledger',
  privyOptional: extra.privyOptional !== false,
  releaseChannel: envReleaseChannel || extra.releaseChannel || 'production',
  androidTargetApi: Number(extra.androidTargetApi || 36),
};

/**
 * Gate de preview: com a execução financeira desligada (perfil preview),
 * nenhuma tela move dinheiro — nem via backend, nem via provedor terceiro.
 * Cotação e leitura continuam; confirmar/assinar/pagar param aqui.
 */
export const FINANCIAL_EXECUTION_BLOCKED_MESSAGE =
  'Preview seguro: a execução financeira está desligada neste ambiente. Você pode conferir preços e telas, mas nenhuma operação é executada agora.';

export function assertPublicConfiguration() {
  if (!config.apiUrl.startsWith('https://')) {
    throw new Error('A API móvel deve usar HTTPS.');
  }
  if (!config.efiOpenFinanceApiUrl.startsWith('https://')) {
    throw new Error('A API Open Finance móvel deve usar HTTPS.');
  }
}
