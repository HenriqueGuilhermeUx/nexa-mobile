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
  /** Checkout PJ: cobrança mínima e taxa mínima por cobrança. */
  checkoutMinBrl: 50,
  checkoutMinFeeBrl: 4.99,
  /** Rewards: número real que o backend cumpre (cliente recebe até 80%). */
  rewardsClientPercent: 80,
} as const;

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
