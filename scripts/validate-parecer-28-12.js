// Parecer 28/12/2026 + blueprint dois bolsos: trava regressão de copy.
// Limite R$ 10 mil BTC/ETH/PAXG/Earn (sobe só com IR analisado), Earn só
// in-app, rotulagem WBTC/WETH, waitlist coerente, Nexa interface/não banco.
const fs = require('fs');
const read = (p) => fs.readFileSync(p, 'utf8');
let fail = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) fail++; };

const pricing = read('src/lib/nexaPricing.ts');
check('limite 10k na fonte única', /investLimitBrl:\s*10000/.test(pricing));
check('limite sobe só com IR analisado', pricing.includes('só sobe com imposto de renda apresentado e analisado'));
check('publicação IR no app', pricing.includes('publica as informações de IR no app'));
check('interface/não banco', pricing.includes('não é banco') && pricing.includes('parceiro financeiro'));
check('preços intactos', pricing.includes('standardPercent: 3.99') && pricing.includes('premiumPercent: 2.99') && pricing.includes('premiumMonthlyBrl: 19.9') && pricing.includes('minPersonalBrl: 150'));

const buy = read('app/(app)/buy-crypto.tsx');
check('buy-crypto mostra limite', buy.includes('investLimitLine()'));
check('buy-crypto cliente assina/interface', buy.includes('Você assina a operação') && buy.includes('interfaceLine()'));
check('rotulagem WBTC/WETH/PAXG', buy.includes("'WBTC'") && buy.includes("'WETH'") && buy.includes('OURO (PAXG)'));

const rewards = read('app/(app)/rewards.tsx');
const rewardsInfo = read('app/rewards-info.tsx');
check('rewards mostra limite', rewards.includes('investLimitLine()') && rewardsInfo.includes('investLimitLine()'));
check('Earn só dentro do app', rewards.includes('apresentado só dentro do app'));
check('sem turbinar', !/turbin/i.test(rewards + rewardsInfo + buy));

const signIn = read('app/sign-in.tsx');
check('sign-in não fura waitlist', !signIn.includes('sign-up-country') && signIn.includes("'/waitlist'"));
const intro = read('app/index.tsx');
check('intro dois bolsos/preço', intro.includes('DOIS BOLSOS') && intro.includes('3,99%') && intro.includes('lista de espera'));
check('intro sem criar conta/depósito', !intro.includes('Crie sua conta') && !intro.includes('depósito por Pix'));

const home = read('src/components/TwoPocketsCard.tsx');
check('home dois bolsos + interface', home.includes('CONTA EM REAIS') && home.includes('COFRE EM DÓLAR DIGITAL') && home.includes('interfaceLine()'));

if (fail) { console.error(`${fail} FAIL`); process.exit(1); }
console.log('validate-parecer-28-12: OK');
