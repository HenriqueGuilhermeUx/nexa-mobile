// Contrato app <-> backend do status Premium (24/12/2026).
// Fixtures do formato já consumido pelo app: GET /user/me ->
// { premium: { isPremium: boolean } }, com premiumUntil opcional.
// Fail-closed: formato inesperado nunca vira Premium ativo.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  parsePremiumStatus,
  premiumStatusCopy,
} from '../src/lib/premiumStatus.ts';

const now = new Date('2026-12-24T12:00:00.000Z');
const future = '2027-01-23T12:00:00.000Z'; // +30 dias
const past = '2026-12-01T12:00:00.000Z';

// Ativo com data válida (dentro de premium ou na raiz da resposta)
assert.deepEqual(
  parsePremiumStatus({ premium: { isPremium: true, premiumUntil: future } }, now),
  { kind: 'active', premiumUntil: future, daysRemaining: 30 },
);
assert.equal(
  parsePremiumStatus({ premium: { isPremium: true }, premiumUntil: future }, now).kind,
  'active',
);
// Ativo legado sem data: ativo, sem inventar vencimento
assert.deepEqual(parsePremiumStatus({ premium: { isPremium: true } }, now), {
  kind: 'active',
  premiumUntil: null,
  daysRemaining: null,
});
// Inativo explícito
assert.equal(parsePremiumStatus({ premium: { isPremium: false } }, now).kind, 'inactive');
// isPremium true mas vencimento já passou: expirado, sem prometer 2,99%
assert.deepEqual(
  parsePremiumStatus({ premium: { isPremium: true, premiumUntil: past } }, now),
  { kind: 'expired', premiumUntil: past, daysRemaining: 0 },
);

// Fail-closed: tudo que não é boolean estrito vira unknown
for (const bad of [
  null,
  undefined,
  'premium',
  42,
  [],
  {},
  { premium: null },
  { premium: true },
  { premium: {} },
  { premium: { isPremium: 'true' } },
  { premium: { isPremium: 1 } },
  { premium: { isPremium: null } },
  { isPremium: true }, // sem o objeto premium do contrato
  { premiumStatus: 'premium' },
]) {
  assert.equal(
    parsePremiumStatus(bad, now).kind,
    'unknown',
    `esperava unknown para ${JSON.stringify(bad)}`,
  );
}

// Data inválida não derruba o ativo nem é exibida
const invalidDate = parsePremiumStatus(
  { premium: { isPremium: true, premiumUntil: 'não é data' } },
  now,
);
assert.deepEqual(invalidDate, { kind: 'active', premiumUntil: null, daysRemaining: null });
assert.equal(
  parsePremiumStatus({ premium: { isPremium: true, premiumUntil: 12345 } }, now)
    .premiumUntil,
  null,
);

// Copy: unknown/erro/sem sessão nunca afirmam Premium ativo
for (const copy of [
  premiumStatusCopy(parsePremiumStatus({}, now)),
  premiumStatusCopy(parsePremiumStatus({}, now), 'error'),
  premiumStatusCopy(parsePremiumStatus({}, now), 'no-session'),
]) {
  assert.ok(!copy.title.includes('está ativo'), copy.title);
  assert.ok(copy.body.includes('3,99%'), copy.body);
}
const activeCopy = premiumStatusCopy(
  parsePremiumStatus({ premium: { isPremium: true, premiumUntil: future } }, now),
);
assert.ok(activeCopy.body.includes('2,99%'));
assert.ok(activeCopy.body.includes('Não há renovação automática'));
const inactiveCopy = premiumStatusCopy(
  parsePremiumStatus({ premium: { isPremium: false } }, now),
);
assert.ok(inactiveCopy.body.includes('3,99%'));

// Números da copy cruzados com a fonte única de preço do app
const pricing = readFileSync(new URL('../src/lib/nexaPricing.ts', import.meta.url), 'utf8');
assert.ok(pricing.includes('standardPercent: 3.99'));
assert.ok(pricing.includes('premiumPercent: 2.99'));
assert.ok(pricing.includes('premiumMonthlyBrl: 19.9'));

// Tela consome o contrato e não dispara cobrança/depósito
const screen = readFileSync(new URL('../app/premium-info.tsx', import.meta.url), 'utf8');
assert.ok(screen.includes('nexaApi.me(session.accessToken)'));
assert.ok(screen.includes('parsePremiumStatus(me)'));
assert.ok(!/Pix na hora|rendimento garantido/i.test(screen));

console.log('Premium status contract assertions passed (fail-closed).');
