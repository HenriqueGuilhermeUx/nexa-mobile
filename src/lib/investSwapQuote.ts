// Resumo de preço/risco da conversão USDC <-> WBTC/WETH/PAXG (24/12/2026).
//
// Só apresentação + máquina de estados pura: nenhuma rota, flag ou preço é
// ligado aqui. A revisão (prepare/assinatura) só é oferecida quando o
// backend afirma executionEnabled=true, a carteira da taxa está configurada
// e a cotação traz spread e mínimo que chega — fail-closed enquanto a
// operação estiver gated (parecer jurídico + homologação pendentes).

export type InvestDirection = 'buy' | 'sell';
export type InvestAssetCode = 'WBTC' | 'WETH' | 'PAXG';

export type InvestQuoteSummary = {
  canReview: boolean;
  pausedReason: string | null;
  spreadPercent: number;
  feeUsdc: number | null;
  lines: {
    out: string;
    cost: string;
    arrives: string;
    minimum: string;
    destination: string;
    when: string;
    validity: string;
    risk: string;
  };
};

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function fmt(value: unknown, maxDigits: number): string {
  return num(value).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDigits,
  });
}

export function investRiskLine(asset: InvestAssetCode): string {
  if (asset === 'PAXG') {
    return 'Risco: PAXG acompanha o preço do ouro e pode oscilar; há risco de emissor e regras de resgate. Sem promessa de valorização.';
  }
  const underlying = asset === 'WBTC' ? 'Bitcoin' : 'Ether';
  return `Risco: ${asset} acompanha o preço do ${underlying} e pode cair — inclusive abaixo do que você pagou, já contando o spread de ida e volta. Sem promessa de valorização.`;
}

export function summarizeInvestQuote(input: {
  quote: any;
  direction: InvestDirection;
  asset: InvestAssetCode;
  assetDisplayName: string;
  now?: number;
}): InvestQuoteSummary {
  const { quote, direction, asset } = input;
  const spreadPercent = num(quote?.nexaSpreadPercent);
  const feeUsdc =
    quote?.estimatedNexaFeeUsdc != null ? num(quote.estimatedNexaFeeUsdc) : null;
  const minimum = num(quote?.to?.minimumAmount);
  const estimated = num(quote?.to?.estimatedAmount);
  const outAmount = num(quote?.from?.amount);
  const validForSeconds = num(quote?.validForSeconds);
  const generatedAt = Date.parse(String(quote?.generatedAt || ''));
  const now = input.now ?? Date.now();
  const expired =
    validForSeconds > 0 &&
    Number.isFinite(generatedAt) &&
    now > generatedAt + validForSeconds * 1000;

  const feeConfigured = quote?.feeCollectionConfigured !== false;
  const netOfFee = quote?.estimatedAmountNetOfNexaFee !== false;

  let pausedReason: string | null = null;
  if (quote?.executionEnabled !== true) {
    pausedReason =
      'Operação ainda não liberada: esta cotação é só indicativa e nenhuma conversão será preparada ou assinada agora. Cadastros e depósitos seguem pausados (lista de espera) até a homologação.';
  } else if (!feeConfigured || !netOfFee) {
    pausedReason =
      'Operação pausada: a cobrança do spread ainda não está configurada, então o valor que chega não é líquido. Nada será assinado nesses termos.';
  } else if (!(spreadPercent > 0) || !(minimum > 0) || !(estimated > 0)) {
    pausedReason =
      'Operação pausada: a cotação não informou spread, valor estimado e mínimo que chega. Sem preço completo na tela, nada é autorizado.';
  } else if (expired) {
    pausedReason =
      'Cotação vencida: peça uma nova cotação antes de revisar. Nada foi assinado.';
  }

  const destinationNetwork =
    direction === 'sell'
      ? 'USDC na Polygon'
      : asset === 'PAXG'
        ? 'PAXG na Ethereum'
        : `${asset} na Polygon`;
  const estimatedTimeSeconds = num(quote?.estimatedTimeSeconds);

  return {
    canReview: pausedReason === null,
    pausedReason,
    spreadPercent,
    feeUsdc,
    lines: {
      out:
        direction === 'sell'
          ? `Sai: ${fmt(outAmount, 8)} ${asset} da sua carteira.`
          : `Sai: ${fmt(outAmount, 6)} USDC da sua carteira.`,
      cost:
        spreadPercent > 0
          ? `Custa: spread Nexa de ${fmt(spreadPercent, 2)}%${
              feeUsdc != null ? ` (≈ ${fmt(feeUsdc, 6)} USDC estimados)` : ''
            }, já incluído nesta cotação — o valor que chega já é líquido desse custo. O spread é o mesmo na compra e na venda (3,99% padrão; 1% Premium).`
          : 'Custa: o custo da conversão não veio nesta cotação. Sem esse número na tela, nada é autorizado.',
      arrives:
        direction === 'sell'
          ? `Chega: aproximadamente ${fmt(estimated, 6)} USDC.`
          : `Chega: aproximadamente ${fmt(estimated, 8)} ${asset} (${input.assetDisplayName}).`,
      minimum:
        minimum > 0
          ? `Mínimo que chega nesta cotação: ${
              direction === 'sell'
                ? `${fmt(minimum, 6)} USDC`
                : `${fmt(minimum, 8)} ${asset}`
            }. Se a rede não entregar pelo menos isso, a conversão não conclui nesses termos.`
          : 'Mínimo que chega: não informado nesta cotação.',
      destination: `Para quem: ${destinationNetwork}, na sua própria carteira. A Nexa não assina por você.`,
      when:
        estimatedTimeSeconds > 0
          ? `Quando: estimativa da rota de aproximadamente ${Math.round(estimatedTimeSeconds)}s após a sua assinatura, sem prazo garantido. Acompanhe nesta tela e não repita a operação enquanto ela estiver confirmando.`
          : 'Quando: depois da confirmação na rede, sem prazo garantido. Acompanhe nesta tela e não repita a operação enquanto ela estiver confirmando.',
      validity:
        validForSeconds > 0
          ? `Cotação válida por aproximadamente ${validForSeconds}s; depois disso, peça uma nova antes de assinar.`
          : 'Cotação sujeita à atualização até a confirmação da conversão.',
      risk: investRiskLine(asset),
    },
  };
}

export type InvestSwapState =
  | 'QUOTED'
  | 'REVIEWED'
  | 'SIGNING_BY_CLIENT'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'BLOCKED_GATED'
  | 'FAILED';

/**
 * Máquina de estados pura do fluxo cotação -> revisão -> assinatura do
 * cliente -> confirmação. sign/confirm são injetados (em produção, a
 * carteira Privy do cliente e o backend; em teste, mocks sem dinheiro
 * real). Se a cotação estiver gated, sign nunca é chamado.
 */
export async function runInvestSwapStateMachine(input: {
  summary: InvestQuoteSummary;
  signByClient: () => Promise<string>;
  confirm: (txHash: string) => Promise<{ completed?: boolean } | null>;
}): Promise<{ state: InvestSwapState; history: InvestSwapState[]; txHash?: string }> {
  const history: InvestSwapState[] = ['QUOTED'];
  if (!input.summary.canReview) {
    history.push('BLOCKED_GATED');
    return { state: 'BLOCKED_GATED', history };
  }
  history.push('REVIEWED');
  try {
    history.push('SIGNING_BY_CLIENT');
    const txHash = await input.signByClient();
    if (!/^0x[a-fA-F0-9]{64}$/.test(String(txHash || ''))) {
      history.push('FAILED');
      return { state: 'FAILED', history };
    }
    history.push('SUBMITTED');
    const result = await input.confirm(txHash);
    const state: InvestSwapState = result?.completed === true ? 'CONFIRMED' : 'SUBMITTED';
    if (state === 'CONFIRMED') history.push('CONFIRMED');
    return { state, history, txHash };
  } catch {
    history.push('FAILED');
    return { state: 'FAILED', history };
  }
}
