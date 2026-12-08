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
const cp = require('node:child_process');
const ownershipBaseline = cp.execFileSync('git', ['show', 'fea7b7a68006352867370ac05d5e54322d031a23:app/wallet-ownership.tsx'], {encoding:'utf8'});
const originalVerifiedView = "  if (verified) {\n    return (\n      <Screen>\n        <Brand />\n        <View style={styles.topSpace} />\n        <Badge tone=\"success\">PRONTO</Badge>\n        <Title>Sua Nexa está pronta.</Title>\n        <Paragraph>\n          Sua identidade, seu Pix de resgate e sua wallet estão configurados. Agora você pode adicionar reais e usar os ativos disponíveis na Nexa.\n        </Paragraph>\n        <Card>\n          <Text style={styles.readyTitle}>Sua wallet. Seus ativos.</Text>\n          <Text style={styles.item}>\n            A parte técnica fica nos bastidores. Autorizações sensíveis continuam sob seu controle.\n          </Text>\n        </Card>\n        <ActionButton\n          label=\"Começar\"\n          onPress={() => router.replace('/legacy' as any)}\n        />\n      </Screen>\n    );\n  }\n";
const improvedVerifiedView = "  if (verified) {\n    return (\n      <Screen>\n        <Brand />\n        <View style={styles.topSpace} />\n        <Badge tone=\"success\">PRONTO</Badge>\n        <Title>Identidade e wallet confirmadas!</Title>\n        <Paragraph>\n          Sua identidade e o controle da carteira foram confirmados. Você já pode conferir se o Pix está disponível e escolher quanto deseja adicionar.\n        </Paragraph>\n        <Card>\n          <Text style={styles.readyTitle}>O próximo passo é seu</Text>\n          <Text style={styles.item}>\n            A Nexa verifica os requisitos de cada Pix antes de gerar a cobrança. O resgate para reais tem configuração independente e não é obrigatório para adicionar fundos.\n          </Text>\n        </Card>\n        <ActionButton\n          label=\"Conferir Pix e adicionar reais\"\n          onPress={() => router.replace('/(app)/new-order' as any)}\n        />\n        <ActionButton\n          label=\"Ir para minha Nexa\"\n          variant=\"secondary\"\n          onPress={() => router.replace('/legacy' as any)}\n        />\n      </Screen>\n    );\n  }\n";
assert.ok(ownershipBaseline.includes(originalVerifiedView), 'Approved wallet success flow changed at base');
assert.equal(fs.readFileSync('app/wallet-ownership.tsx','utf8'), ownershipBaseline.replace(originalVerifiedView,improvedVerifiedView), 'Wallet identity/signature code changed unexpectedly');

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
