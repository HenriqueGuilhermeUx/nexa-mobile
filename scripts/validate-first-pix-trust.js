#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ui = fs.readFileSync('app/(app)/new-order.tsx', 'utf8');
const api = fs.readFileSync('src/lib/api.ts', 'utf8');

assert.match(api, /createWalletFirstPixCharge\(\s*accessToken:\s*string,\s*amountBrl:\s*number,\s*clientRequestId\?:\s*string/);
assert.match(api, /JSON\.stringify\(\{\s*amountBrl,\s*clientRequestId\s*\}\)/);

assert.match(ui, /const submittingRef = useRef\(false\)/);
assert.match(ui, /if \(submittingRef\.current \|\| entryBlocked\) return/);
assert.match(ui, /chargeRequestRef\.current = \{ amountBrl: parsed, clientRequestId \}/);
assert.match(ui, /previous\?\.amountBrl === parsed\s*\?\s*previous\.clientRequestId/);
assert.match(ui, /createWalletFirstPixCharge\(\s*session\.accessToken,\s*parsed,\s*clientRequestId/);
assert.match(ui, /submittingRef\.current = false/);

assert.match(ui, /entryReadiness\?\.success !== true \|\| entryReadiness\?\.ready !== true/);
assert.match(ui, /setEntryReadiness\(\{\s*success: false,\s*ready: false/);
assert.match(ui, /deliveryMayTakeLonger/);
assert.match(ui, /safePixChargeError\(caught\)/);
assert.match(ui, /'Não foi possível confirmar/);
assert.match(ui, /label="Central Nexa · preciso de ajuda"/);
const ownership = fs.readFileSync('app/wallet-ownership.tsx', 'utf8');
assert.match(ownership, /label="Conferir Pix e adicionar reais"/);
assert.match(ownership, /router\.replace\('\/\(app\)\/new-order' as any\)/);
assert.match(ownership, /resgate para reais tem configuração independente/);
assert.match(ownership, /createOwnershipChallenge/);
assert.match(ownership, /verifyOwnershipSignature/);
assert.match(ownership, /method: 'personal_sign'/);

assert.match(ui, /getWalletFirstPixStatus/);
assert.match(ui, /reconcileWalletFirstPixCharge/);
assert.match(ui, /label="Revisar valor"/);
assert.match(ui, /label="Gerar Pix"/);
assert.match(ui, /copyFeedback \|\| 'Copiar código Pix'/);
assert.match(ui, /\[10, 25, 50, 100\]\.map/);
assert.match(ui, /Pix estiver disponível/);
assert.match(ui, /router\.push\(activationAction\.route as any\)/);

for (const s of ['sendTransaction', 'eth_sendTransaction', 'setPremium', 'resetPrivyIdentity']) {
  assert.equal(ui.includes(s), false, 'Unexpected financial/provider behavior in Pix UX');
}
console.log('FIRST_PIX_SAFE_IDEMPOTENCY_CONTRACT=PASS');
