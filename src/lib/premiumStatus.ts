// Status Premium real da conta (24/12/2026).
//
// Contrato existente e já consumido pelo app (Rewards e shell legado):
//   GET /user/me -> { premium: { isPremium: boolean } }
// Campos opcionais (premiumUntil / expiryNotice) só são exibidos quando
// vêm no formato esperado; qualquer desvio cai em "unknown" (fail-closed):
// a tela nunca inventa Premium ativo nem promete a taxa de 2,99% sem
// confirmação do backend. Nada aqui liga cobrança, depósito ou cadastro.

// Sem import de nexaPricing para o parser rodar também em Node puro nos
// testes de contrato; scripts/validate-premium-status-contract.mjs cruza
// estes números com src/lib/nexaPricing.ts e falha se divergirem.
const STANDARD_PERCENT = 3.99;
const PREMIUM_PERCENT = 2.99;

function formatPercent(value: number): string {
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

export type PremiumStatusKind = 'active' | 'inactive' | 'expired' | 'unknown';

export interface PremiumStatus {
  kind: PremiumStatusKind;
  /** Data de expiração confirmada pelo backend (ISO), quando válida. */
  premiumUntil: string | null;
  /** Dias restantes calculados a partir de premiumUntil, quando válido. */
  daysRemaining: number | null;
}

const UNKNOWN: PremiumStatus = {
  kind: 'unknown',
  premiumUntil: null,
  daysRemaining: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Aceita só string de data parseável; qualquer outra coisa vira null. */
function validDateIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString();
}

/**
 * Interpreta a resposta de GET /user/me de forma fail-closed.
 * - premium.isPremium === true  -> ativo (ou expirado, se premiumUntil
 *   válido já passou: contradição não vira promessa de taxa Premium)
 * - premium.isPremium === false -> inativo
 * - qualquer outro formato      -> unknown (taxa padrão presumida)
 */
export function parsePremiumStatus(
  meResponse: unknown,
  now: Date = new Date(),
): PremiumStatus {
  if (!isRecord(meResponse)) return UNKNOWN;
  const premium = meResponse.premium;
  if (!isRecord(premium)) return UNKNOWN;

  const premiumUntil =
    validDateIso(premium.premiumUntil) ??
    validDateIso(meResponse.premiumUntil);

  if (premium.isPremium === false) {
    return { kind: 'inactive', premiumUntil, daysRemaining: null };
  }
  if (premium.isPremium !== true) return UNKNOWN;

  if (premiumUntil) {
    const msRemaining = new Date(premiumUntil).getTime() - now.getTime();
    if (msRemaining <= 0) {
      return { kind: 'expired', premiumUntil, daysRemaining: 0 };
    }
    return {
      kind: 'active',
      premiumUntil,
      daysRemaining: Math.ceil(msRemaining / 86_400_000),
    };
  }
  // Premium ativo sem data (legado): ativo, sem inventar vencimento.
  return { kind: 'active', premiumUntil: null, daysRemaining: null };
}

export function premiumDateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
  });
}

export interface PremiumStatusCopy {
  badge: string;
  title: string;
  body: string;
}

/** Copy honesta por estado; unknown nunca afirma plano nem taxa Premium. */
export function premiumStatusCopy(
  status: PremiumStatus,
  context: 'loading' | 'no-session' | 'error' | 'ready' = 'ready',
): PremiumStatusCopy {
  const standard = formatPercent(STANDARD_PERCENT);
  const premium = formatPercent(PREMIUM_PERCENT);

  if (context === 'loading') {
    return {
      badge: 'VERIFICANDO',
      title: 'Verificando seu plano…',
      body: 'Consultando o status Premium da sua conta.',
    };
  }
  if (context === 'no-session') {
    return {
      badge: 'SEM SESSÃO',
      title: 'Entre para ver seu plano',
      body: `Sem sessão ativa não dá para confirmar seu Premium. A taxa padrão de conversão é ${standard}; a Premium é ${premium}.`,
    };
  }
  if (context === 'error' || status.kind === 'unknown') {
    return {
      badge: 'NÃO CONFIRMADO',
      title: 'Não foi possível confirmar seu plano',
      body: `Não recebemos uma confirmação válida do servidor, então não afirmamos que o Premium está ativo. Considere a taxa padrão de ${standard} até confirmar.`,
    };
  }
  if (status.kind === 'active') {
    const until = status.premiumUntil
      ? ` Vale até ${premiumDateLabel(status.premiumUntil)}${
          status.daysRemaining !== null
            ? ` (${status.daysRemaining} dia(s))`
            : ''
        }. Não há renovação automática: sem nova assinatura, volta à taxa padrão.`
      : '';
    return {
      badge: 'PREMIUM ATIVO',
      title: 'Seu Premium está ativo.',
      body: `Sua taxa de conversão é ${premium} nos dois sentidos (padrão: ${standard}).${until}`,
    };
  }
  if (status.kind === 'expired') {
    const when = status.premiumUntil
      ? ` em ${premiumDateLabel(status.premiumUntil)}`
      : '';
    return {
      badge: 'PREMIUM EXPIRADO',
      title: 'Seu Premium expirou.',
      body: `O período pago terminou${when} e não há cobrança automática. Sua taxa atual é a padrão, de ${standard}.`,
    };
  }
  return {
    badge: 'PLANO PADRÃO',
    title: 'Você está no plano padrão.',
    body: `Sua taxa de conversão atual é ${standard} nos dois sentidos. O Premium baixa para ${premium} por R$ 19,90/mês pré-pago.`,
  };
}
