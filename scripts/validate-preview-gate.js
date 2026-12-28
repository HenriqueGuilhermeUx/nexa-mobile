// Gate de preview (auditoria go-live 28/12/2026): com a execução
// financeira desligada, nenhuma rota Expo move dinheiro — nem via
// backend, nem via provedor terceiro (fund-card). Cotação/leitura pode.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let failures = 0;
function check(label, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  if (!ok) failures += 1;
}

check(
  'config exporta mensagem única do gate',
  read('src/config.ts').includes('FINANCIAL_EXECUTION_BLOCKED_MESSAGE'),
);

const gated = [
  ['app/(app)/new-order.tsx', 'submit Pix'],
  ['app/(app)/fund-card.tsx', 'funding cartão terceiro'],
  ['app/(app)/send-nexa.tsx', 'envio @'],
  ['app/(app)/cash-out.tsx', 'saque Pix'],
  ['app/(app)/buy-crypto.tsx', 'swap WBTC/WETH/PAXG'],
  ['app/(app)/rewards.tsx', 'Rewards/Earn'],
];
for (const [file, label] of gated) {
  const src = read(file);
  check(
    `${label} respeita financialExecutionEnabled`,
    src.includes('!config.financialExecutionEnabled') &&
      src.includes('FINANCIAL_EXECUTION_BLOCKED_MESSAGE'),
  );
}

const legacy = read('src/components/AlignedLegacyApp.tsx');
check('legado depósito mostra preço/mínimo', legacy.includes('mínimo de R$ 150'));
check(
  'legado saque mostra custo sem jargão de liquidez',
  legacy.includes('conversionCostLine()') &&
    !legacy.includes('proteção de liquidez já consideradas'),
);
check(
  'home exibe WBTC/WETH, não BTC/ETH solto',
  legacy.includes("displaySymbol: 'WBTC'") &&
    legacy.includes("displaySymbol: 'WETH'"),
);
check(
  'waitlist anuncia erro (live region)',
  read('app/waitlist.tsx').includes('accessibilityLiveRegion="assertive"'),
);

if (failures) {
  console.error(`validate-preview-gate: ${failures} falha(s)`);
  process.exit(1);
}
console.log('validate-preview-gate: OK');
