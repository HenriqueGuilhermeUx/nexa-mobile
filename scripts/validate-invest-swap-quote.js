// Prova em teste do fluxo WBTC/WETH gated (24/12/2026), sem dinheiro real:
// transpila src/lib/investSwapQuote.ts (a mesma lib que a tela usa) e roda
// cotação -> revisão -> assinatura do cliente (mock) -> confirmação, além
// dos bloqueios fail-closed. Nenhuma rede, nenhuma flag ligada.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const libSource = read('src/lib/investSwapQuote.ts');
const compiled = ts.transpileModule(libSource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const libModule = { exports: {} };
new Function('module', 'exports', compiled)(libModule, libModule.exports);
const { summarizeInvestQuote, runInvestSwapStateMachine } = libModule.exports;

const buyCrypto = read('app/(app)/buy-crypto.tsx');

const now = Date.parse('2026-12-24T12:00:00Z');
const baseQuote = {
  from: { asset: 'USDC', amount: 100 },
  to: { estimatedAmount: 0.00096, minimumAmount: 0.00095 },
  nexaSpreadPercent: 3.99,
  estimatedNexaFeeUsdc: 3.99,
  feeCollectionConfigured: true,
  estimatedAmountNetOfNexaFee: true,
  executionEnabled: true,
  validForSeconds: 30,
  generatedAt: new Date(now).toISOString(),
};
const buy = (quote) =>
  summarizeInvestQuote({
    quote,
    direction: 'buy',
    asset: 'WBTC',
    assetDisplayName: 'WBTC (Bitcoin embrulhado)',
    now,
  });

let failures = 0;
function check(name, condition) {
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}`);
  if (!condition) failures += 1;
}

async function main() {
  const standard = buy(baseQuote);
  check('compra padrão: revisão liberada só com executionEnabled=true', standard.canReview);
  check(
    'preço na cara: sai, custa % e USDC, chega, mínimo, destino, quando, validade, risco',
    standard.lines.out.includes('100,00 USDC') &&
      standard.lines.cost.includes('3,99%') &&
      standard.lines.cost.includes('3,99 USDC') &&
      standard.lines.cost.includes('1% Premium') &&
      standard.lines.arrives.includes('WBTC') &&
      standard.lines.minimum.includes('Mínimo que chega') &&
      standard.lines.destination.includes('sua própria carteira') &&
      standard.lines.when.includes('sem prazo garantido') &&
      standard.lines.validity.includes('30s') &&
      standard.lines.risk.includes('pode cair') &&
      standard.lines.risk.includes('Sem promessa de valorização'),
  );

  const premium = buy({ ...baseQuote, nexaSpreadPercent: 1, estimatedNexaFeeUsdc: 1 });
  check('Premium: spread 1% e taxa em USDC na tela', premium.lines.cost.includes('1,00%') && premium.lines.cost.includes('1,00 USDC'));

  const sell = summarizeInvestQuote({
    quote: {
      from: { amount: 0.01 },
      to: { estimatedAmount: 960.1, minimumAmount: 952.9 },
      nexaSpreadPercent: 3.99,
      estimatedNexaFeeUsdc: 39.9,
      feeCollectionConfigured: true,
      executionEnabled: true,
      validForSeconds: 30,
      generatedAt: new Date(now).toISOString(),
    },
    direction: 'sell',
    asset: 'WETH',
    assetDisplayName: 'WETH (Ether embrulhado)',
    now,
  });
  check(
    'venda: sai WETH, chega USDC Polygon, mínimo e risco',
    sell.canReview &&
      sell.lines.out.includes('WETH') &&
      sell.lines.destination.includes('USDC na Polygon') &&
      sell.lines.risk.includes('Ether'),
  );

  check('gated: executionEnabled=false bloqueia revisão', !buy({ ...baseQuote, executionEnabled: false }).canReview);
  check('gated: executionEnabled ausente (ex.: PAXG hoje) bloqueia revisão', !buy({ ...baseQuote, executionEnabled: undefined }).canReview);
  check('taxa não configurada bloqueia (valor bruto não é líquido)', !buy({ ...baseQuote, feeCollectionConfigured: false, estimatedAmountNetOfNexaFee: false }).canReview);
  check('sem spread/mínimo bloqueia', !buy({ ...baseQuote, nexaSpreadPercent: 0 }).canReview && !buy({ ...baseQuote, to: { estimatedAmount: 1, minimumAmount: 0 } }).canReview);
  check(
    'cotação vencida bloqueia',
    !summarizeInvestQuote({
      quote: baseQuote,
      direction: 'buy',
      asset: 'WBTC',
      assetDisplayName: 'WBTC (Bitcoin embrulhado)',
      now: now + 31_000,
    }).canReview,
  );

  // Fluxo simulado completo, assinatura mock do cliente, sem rede/dinheiro.
  let signedBy = null;
  const flow = await runInvestSwapStateMachine({
    summary: standard,
    signByClient: async () => {
      signedBy = 'cliente-mock';
      return `0x${'a'.repeat(64)}`;
    },
    confirm: async (txHash) => ({ completed: /^0x[a-f0-9]{64}$/.test(txHash) }),
  });
  check(
    'fluxo simulado quote->revisão->assinatura do cliente->confirmado',
    flow.state === 'CONFIRMED' &&
      signedBy === 'cliente-mock' &&
      flow.history.join('>') === 'QUOTED>REVIEWED>SIGNING_BY_CLIENT>SUBMITTED>CONFIRMED',
  );

  let gatedSigned = false;
  const gatedFlow = await runInvestSwapStateMachine({
    summary: buy({ ...baseQuote, executionEnabled: false }),
    signByClient: async () => {
      gatedSigned = true;
      return `0x${'b'.repeat(64)}`;
    },
    confirm: async () => ({ completed: true }),
  });
  check('fluxo gated nunca assina', gatedFlow.state === 'BLOCKED_GATED' && !gatedSigned);

  check(
    'tela usa o resumo e só oferece revisão quando canReview',
    buyCrypto.includes('summarizeInvestQuote') && buyCrypto.includes('summary.canReview'),
  );
  check(
    'refresh da venda usa endpoint de venda (não o de compra)',
    buyCrypto.includes("direction === 'sell'\n          ? await confirmInvestSell"),
  );
  check(
    'venda confere a carteira vinculada (sem wallets[0] solto)',
    buyCrypto.includes('expectedWallet') && !buyCrypto.includes('wallets?.[0]'),
  );
  check(
    'rotulagem honesta e sem promessa proibida',
    buyCrypto.includes("label: 'WBTC'") &&
      buyCrypto.includes("label: 'WETH'") &&
      !/Pix na hora|rendimento garantido|valorização garantida/i.test(buyCrypto + libSource),
  );
  check(
    'acessibilidade: seletores, erro e resumo anunciados',
    buyCrypto.includes('accessibilityState={{ selected: asset === item.value }}') &&
      buyCrypto.includes('accessibilityLiveRegion="polite"') &&
      buyCrypto.includes('accessibilityLiveRegion="assertive"'),
  );

  if (failures > 0) {
    console.error(`validate-invest-swap-quote: ${failures} FAIL`);
    process.exit(1);
  }
  console.log('validate-invest-swap-quote: ALL PASS');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
