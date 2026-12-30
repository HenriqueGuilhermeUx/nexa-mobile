// Validador dos gaps 30/12/2026 (app inteiro pronto gated, sem OTA).
// Somente leitura de texto: perfis EAS fail-closed, Plano B, copy proibida
// nas telas novas/alteradas e mínimos aprovados. Sem rede, sem segredo.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
let failures = 0;
function check(name, ok) {
  console.log(`${ok ? 'ok' : 'FAIL'} - ${name}`);
  if (!ok) failures += 1;
}
function read(rel) {
  const p = path.join(root, rel);
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
}

const eas = JSON.parse(read('eas.json'));
const build = eas.build || {};
const env = (profile) => (build[profile] && build[profile].env) || {};

// 1. Preview seguro que prova o app atual
for (const profile of ['preview', 'production-safe-preview', 'production-apk']) {
  const e = env(profile);
  check(`${profile}: execução financeira OFF`, e.EXPO_PUBLIC_NEXA_FINANCIAL_EXECUTION_ENABLED === 'false');
  check(`${profile}: Maya Nível 2 visível`, e.EXPO_PUBLIC_NEXA_MAYA_LEVEL2_ENABLED === 'true');
  check(`${profile}: API de produção (waitlist/Maya/Premium reais)`, String(e.EXPO_PUBLIC_NEXA_API_URL || '').includes('nexa-backend-p2u0'));
  check(`${profile}: Open Finance/Efí OFF explícito`, e.EXPO_PUBLIC_NEXA_EFI_OPEN_FINANCE_ENABLED === 'false');
  check(`${profile}: ecossistema OFF explícito`, e.EXPO_PUBLIC_NEXA_ECOSYSTEM_ENABLED === 'false');
  check(`${profile}: fund-card OFF explícito`, e.EXPO_PUBLIC_NEXA_FUND_CARD_ENABLED === 'false');
  check(`${profile}: distribuição interna`, build[profile].distribution === 'internal');
}
check('production-apk fora do canal production', build['production-apk'].channel !== 'production');

// 2. Production Plano B registrado: superfícies fora das diretrizes OFF
const prod = env('production');
for (const key of [
  'EXPO_PUBLIC_NEXA_EFI_OPEN_FINANCE_ENABLED',
  'EXPO_PUBLIC_NEXA_EFI_OPEN_FINANCE_RECURRING_ENABLED',
  'EXPO_PUBLIC_NEXA_ECOSYSTEM_ENABLED',
  'EXPO_PUBLIC_NEXA_DOCWALLET_ENABLED',
  'EXPO_PUBLIC_NEXA_HEALTHWALLET_ENABLED',
  'EXPO_PUBLIC_NEXA_FUND_CARD_ENABLED',
  'EXPO_PUBLIC_NEXA_MAYA_LEVEL2_ENABLED',
  'EXPO_PUBLIC_NEXA_PREMIUM_SUBSCRIPTION_ENABLED',
  'EXPO_PUBLIC_NEXA_CHECKOUT_PJ_ENABLED',
]) {
  check(`production Plano B: ${key}=false`, prod[key] === 'false');
}

// 3. config fail-closed: extra não liga flag
const config = read('src/config.ts');
check('config: sem fallback extra p/ assistente', !config.includes('extra.assistantEnabled === true'));
check('config: sem fallback extra p/ Open Finance', !config.includes('extra.efiOpenFinanceEnabled === true'));
check('config: flagEnabled exige true explícito', config.includes("=== 'true'"));
const appJson = JSON.parse(read('app.json'));
check('app.json extra: assistente false', appJson.expo.extra.assistantEnabled === false);
check('app.json extra: Open Finance false', appJson.expo.extra.efiOpenFinanceEnabled === false);

// 4. Saque mínimo R$ 150 líquido + placeholder coerente
const pricing = read('src/lib/nexaPricing.ts');
check('pricing: saque mínimo líquido 150', pricing.includes('cashOutMinNetBrl: 150'));
check('pricing: limites swap US$10/1.000/10 ops', pricing.includes('swapMinUsd: 10') && pricing.includes('swapMaxPerOpUsd: 1000') && pricing.includes('swapMaxOpsPerDay: 10'));
check('pricing: mínimo Premium swap R$ 300', pricing.includes('swapPremiumMinBrl: 300'));
const cashOut = read('app/(app)/cash-out.tsx');
check('cash-out: sem placeholder 10 USDC', !cashOut.includes('Ex.: 10,00 USDC'));
check('cash-out: exibe mínimo líquido', cashOut.includes('cashOutMinNetBrl') || cashOut.includes('R$ 150'));
const legacy = read('src/components/AlignedLegacyApp.tsx');
check('legado: sem mínimo R$ 10', !legacy.includes("value < 10"));

// 5. Copy proibida nas superfícies dos gaps (sem promessa)
const banned = [/pix na hora/i, /rendimento garantido/i, /turbinar/i];
for (const rel of [
  'app/waitlist.tsx',
  'app/sign-up.tsx',
  'app/premium-info.tsx',
  'app/termos-interface.tsx',
  'app/central-nexa.tsx',
  'app/(app)/checkout-pj.tsx',
  'app/(app)/rewards.tsx',
  'app/(app)/buy-crypto.tsx',
]) {
  const text = read(rel);
  if (!text) continue;
  for (const re of banned) {
    // "não promete Pix na hora" / "rendimento não é garantido" são negações honestas
    const hits = text.split('\n').filter((l) => re.test(l) && !/não|nunca|sem promessa/i.test(l));
    check(`${rel}: sem "${re.source}" como promessa`, hits.length === 0);
  }
}

// 6. Termos nomeiam Transfero e marcam rascunho
const termos = read('app/termos-interface.tsx');
if (termos) {
  check('termos: nomeia Transfero', termos.includes('Transfero'));
  check('termos: Nexa não é banco', /não é banco/.test(termos));
  check('termos: rascunho p/ revisão', /rascunho/i.test(termos));
}

// 7. Maya gate na rota
const maya = read('app/maya-controle.tsx');
check('maya-controle: gate na rota', maya.includes('mayaLevel2Enabled'));

if (failures) {
  console.error(`validate-gaps-30-12: ${failures} falha(s)`);
  process.exit(1);
}
console.log('validate-gaps-30-12: tudo ok');
