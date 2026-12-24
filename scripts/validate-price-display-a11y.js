// Preço na cara + acessibilidade nas telas que movem dinheiro (24/12/2026).
// Só exibição: nenhum trilho financeiro é ligado por estas telas além dos
// que já existiam; depósitos/cadastros seguem fechados (lista de espera).
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const pricing = read('src/lib/nexaPricing.ts');
const cashOut = read('app/(app)/cash-out.tsx');
const buyCrypto = read('app/(app)/buy-crypto.tsx');
const newOrder = read('app/(app)/new-order.tsx');
const sendNexa = read('app/(app)/send-nexa.tsx');
const legacyShell = read('src/components/AlignedLegacyApp.tsx');
const ui = read('src/components/ui.tsx');

const touched = [pricing, cashOut, buyCrypto, newOrder, sendNexa, legacyShell].join('\n');

const checks = [
  [
    'pricing source has no unverified Rewards percent',
    !pricing.includes('rewardsClientPercent') &&
      !touched.includes('80%') &&
      !legacyShell.includes('rendimento variável'),
  ],
  [
    'cash-out shows fee, quote validity, destination and timing before authorizing',
    cashOut.includes('conversionCostLine()') &&
      cashOut.includes('quoteValidityLine({') &&
      cashOut.includes('chave Pix verificada') &&
      cashOut.includes('até 1 dia útil') &&
      cashOut.includes('Confirmação não é liquidação'),
  ],
  [
    'cash-out final review repeats price before the confirm button',
    cashOut.indexOf('2 DE 2') < cashOut.indexOf('Confirmar saque') &&
      cashOut.slice(cashOut.indexOf('2 DE 2')).includes('conversionCostLine()'),
  ],
  [
    'converter shows cost, minimum received, destination and timing',
    buyCrypto.includes('summarizeInvestQuote') &&
      buyCrypto.includes('summary.lines.cost') &&
      buyCrypto.includes('summary.lines.minimum') &&
      buyCrypto.includes('summary.lines.destination') &&
      buyCrypto.includes('summary.lines.when'),
  ],
  [
    'converter keeps honest wrapped-asset labels',
    buyCrypto.includes("label: 'WBTC'") &&
      buyCrypto.includes("label: 'WETH'") &&
      !buyCrypto.includes("label: 'BTC'") &&
      !buyCrypto.includes("label: 'ETH'"),
  ],
  [
    'raw pressable targets on touched screens carry accessibility labels',
    buyCrypto.includes("accessibilityLabel={\n                item.value === 'buy'") &&
      buyCrypto.includes('accessibilityState={{ selected: asset === item.value }}') &&
      newOrder.includes('accessibilityLabel="Quer adicionar todo mês?') &&
      sendNexa.includes('accessibilityLabel="Enviar para wallet externa'),
  ],
  [
    'shared button and field keep accessibility label, role and state',
    ui.includes('accessibilityLabel={label}') &&
      ui.includes('accessibilityRole="button"') &&
      ui.includes('accessibilityState={{ disabled: disabled || loading, busy: loading }}'),
  ],
  [
    'errors are announced on touched money screens',
    [cashOut, buyCrypto, newOrder, sendNexa].every((screen) =>
      screen.includes('accessibilityLiveRegion="assertive"'),
    ),
  ],
  [
    'no yield, instant-Pix or go-live promise on touched screens',
    !/Pix na hora|rendimento garantido|go-live/i.test(
      [cashOut, buyCrypto, newOrder, sendNexa, legacyShell].join('\n'),
    ),
  ],
];

let failed = 0;
for (const [name, ok] of checks) {
  if (ok) console.log(`PASS ${name}`);
  else {
    failed += 1;
    console.error(`FAIL ${name}`);
  }
}

if (failed) {
  console.error(`\n${failed} price-display/a11y check(s) failed.`);
  process.exit(1);
}

console.log('\nPrice display and accessibility on money screens validated.');
