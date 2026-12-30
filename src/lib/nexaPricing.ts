// Preço na cara da nova Nexa (decisões de 22–23/12/2026).
// Fonte única de copy de preço no app: tela e backend dizem o mesmo número.
// Nada aqui liga depósito/cadastro nem promete data, rendimento ou Pix na hora.

export const NEXA_PRICING = {
  /** Taxa de conversão padrão, nos dois sentidos. */
  standardPercent: 3.99,
  /** Taxa de conversão Premium, nos dois sentidos. */
  premiumPercent: 2.99,
  /** Premium é pré-pago: paga o mês, usa o mês. Sem "dia 10". */
  premiumMonthlyBrl: 19.9,
  /** Mínimo por conversão para pessoa física. */
  minPersonalBrl: 150,
  /** Saque Pix: mínimo de R$ 150 LÍQUIDO (o que chega), decisão 29/12.
   *  Exceção só para resíduo/encerramento confirmado pela Nexa. */
  cashOutMinNetBrl: 150,
  /** Limites do swap WBTC/WETH/PAXG aprovados 29/12 (exibidos antes da cotação). */
  swapMinUsd: 10,
  swapMaxPerOpUsd: 1000,
  swapMaxPerDayUsd: 1000,
  swapMaxOpsPerDay: 10,
  /** Swap no Premium: operação mínima de R$ 300. */
  swapPremiumMinBrl: 300,
  /** Checkout PJ: cobrança mínima e taxa mínima por cobrança. */
  checkoutMinBrl: 50,
  checkoutMinFeeBrl: 4.99,
  // Rewards não tem percentual nesta fonte de preço: sem número verificado
  // que o backend cumpra, a copy não promete parcela nem rendimento.
  /**
   * Limite do parecer de 28/12/2026 para BTC/ETH/PAXG/Earn (Rewards):
   * R$ 10 mil, e só sobe com IR apresentado e analisado. Base/período
   * exatos são confirmados pelo backend — a tela não inventa período.
   */
  investLimitBrl: 10000,
} as const;

/** Linha de limite exibida antes de operar BTC/ETH/PAXG/Earn. */
export function investLimitLine(): string {
  return `Limite atual: ${formatBrl(NEXA_PRICING.investLimitBrl)} para WBTC, WETH, PAXG e Rewards (Earn), somados nas regras da Nexa. O limite só sobe com imposto de renda apresentado e analisado. A Nexa publica as informações de IR no app para você declarar.`;
}

/** Posição da Nexa: interface, nunca banco. */
export function interfaceLine(): string {
  return 'A Nexa é a interface da sua conta — não é banco. Os serviços regulados ficam com o parceiro financeiro (Transfero); o cofre em dólar digital é seu e a Nexa não move esse dinheiro sem você.';
}

/** Mínimo de saque exibido antes da cotação (regra 29/12). */
export function cashOutMinLine(): string {
  return `Saque mínimo: ${formatBrl(NEXA_PRICING.cashOutMinNetBrl)} líquidos — é o valor que precisa chegar na sua chave Pix, já sem a taxa. Abaixo disso, o saque não é processado; a única exceção é resíduo ou encerramento de conta confirmado pela Nexa.`;
}

/** Limites do swap exibidos antes da cotação (regras 29/12). */
export function swapLimitsLine(): string {
  return `Limites por operação: mínimo de US$ ${NEXA_PRICING.swapMinUsd}, máximo de US$ ${NEXA_PRICING.swapMaxPerOpUsd.toLocaleString('pt-BR')} por operação e US$ ${NEXA_PRICING.swapMaxPerDayUsd.toLocaleString('pt-BR')} por dia, até ${NEXA_PRICING.swapMaxOpsPerDay} operações por dia. No Premium, a operação mínima é de ${formatBrl(NEXA_PRICING.swapPremiumMinBrl)}.`;
}

/** Taxa do checkout PJ: maior entre 3,99% e o piso de R$ 4,99. */
export function checkoutFeeBrl(amountBrl: number): number {
  if (!Number.isFinite(amountBrl) || amountBrl <= 0) return 0;
  return Math.max(
    (amountBrl * NEXA_PRICING.standardPercent) / 100,
    NEXA_PRICING.checkoutMinFeeBrl,
  );
}

export function conversionPercent(isPremium: boolean): number {
  return isPremium ? NEXA_PRICING.premiumPercent : NEXA_PRICING.standardPercent;
}

export function conversionFeeBrl(amountBrl: number, isPremium: boolean): number {
  if (!Number.isFinite(amountBrl) || amountBrl <= 0) return 0;
  return (amountBrl * conversionPercent(isPremium)) / 100;
}

/** Quanto o Premium economizaria nesta conversão, em R$. */
export function premiumSavingBrl(amountBrl: number): number {
  if (!Number.isFinite(amountBrl) || amountBrl <= 0) return 0;
  return (
    (amountBrl *
      (NEXA_PRICING.standardPercent - NEXA_PRICING.premiumPercent)) /
    100
  );
}

export function formatBrl(value: number): string {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatPercent(value: number): string {
  return `${value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

/**
 * As respostas de preço que toda tela que move dinheiro mostra antes do
 * botão de confirmar. Cotação/chegada só entram quando a operação tem
 * cotação real; sem cotação, dizemos isso em vez de inventar estimativa.
 */
export function priceAnswers(input: {
  amountBrl: number;
  /** null quando a tela não sabe o plano: mostramos os dois números. */
  isPremium: boolean | null;
  fromPocket: string;
  toPocket: string;
}): string[] {
  const feeLine =
    input.isPremium === null
      ? `Custa: taxa Nexa de ${formatPercent(NEXA_PRICING.standardPercent)} = ${formatBrl(conversionFeeBrl(input.amountBrl, false))} no padrão, ou ${formatPercent(NEXA_PRICING.premiumPercent)} = ${formatBrl(conversionFeeBrl(input.amountBrl, true))} no Premium. A sua aparece na confirmação, antes de pagar.`
      : `Custa: taxa Nexa de ${formatPercent(conversionPercent(input.isPremium))} = ${formatBrl(conversionFeeBrl(input.amountBrl, input.isPremium))}${input.isPremium ? ' (Premium).' : ' (padrão).'}`;
  const lines = [
    `Sai: ${formatBrl(input.amountBrl)} de ${input.fromPocket}.`,
    feeLine,
    'Cotação: a final é travada na confirmação da operação; sem cotação travada, não mostramos estimativa como se fosse valor garantido.',
    `Chega: o valor convertido, já sem a taxa, em ${input.toPocket}. O valor exato aparece na confirmação, antes de você pagar.`,
    'Quando: em até 2 horas em horário comercial, depois da confirmação do Pix. Confirmação não é liquidação — você acompanha cada etapa.',
  ];
  return lines;
}

/**
 * Linha de custo quando a tela não sabe o plano do cliente: os dois preços,
 * sem fingir que um deles já é o dele. O valor em R$ da taxa só entra onde a
 * base em reais é conhecida (priceAnswers); em cotação de saída a estimativa
 * já considera as condições apresentadas e o final é confirmado antes do Pix.
 */
export function conversionCostLine(): string {
  return `Custa: taxa de conversão Nexa de ${formatPercent(NEXA_PRICING.standardPercent)} no padrão, ou ${formatPercent(NEXA_PRICING.premiumPercent)} no Premium, já considerada nesta estimativa. O valor final em reais é confirmado durante o processamento, antes do Pix.`;
}

/**
 * Validade da cotação a partir do que o backend informou. Sem expiresAt nem
 * validForSeconds, dizemos que ela pode atualizar — nunca inventamos prazo.
 */
export function quoteValidityLine(input: {
  expiresAt?: string | null;
  validForSeconds?: number | null;
  indicative?: boolean | null;
}): string {
  const indicative = input.indicative
    ? 'Cotação indicativa: '
    : 'Cotação: ';
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  if (expiresAt && Number.isFinite(expiresAt.getTime())) {
    const time = expiresAt.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    return `${indicative}válida até ${time}. Depois disso, gere uma nova estimativa antes de continuar.`;
  }
  if (
    typeof input.validForSeconds === 'number' &&
    Number.isFinite(input.validForSeconds) &&
    input.validForSeconds > 0
  ) {
    return `${indicative}válida por aproximadamente ${Math.round(input.validForSeconds)}s. Depois disso, gere uma nova estimativa antes de continuar.`;
  }
  return `${indicative}sujeita a atualização até a confirmação. Se mudar, o novo valor aparece antes de você autorizar.`;
}
