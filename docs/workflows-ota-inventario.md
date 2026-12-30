# Inventário de workflows OTA/build (30/12/2026) — nada disparado

Levantamento somente leitura de `.github/workflows/` na main (86 arquivos).
**Nenhum workflow foi disparado, editado ou desarmado nesta rodada** — o
GitHub App não tem permissão `workflows` (403 já provado em rodadas
anteriores), então desarmar é passo do Henrique no GitHub (Actions →
workflow → Disable) ou via push com credencial dele. Regra vigente: **sem
OTA** até o fluxo fechar (homologação Transfero + compra real).

## Risco principal

Vários workflows publicam OTA/build de produção e alguns disparam por push
em paths/branches específicos (ex.: `activation-v148-ota.yml`,
`maya-actions-v148-ota-promotion.yml`,
`wallet-first-v135-cashout-ota.yml`,
`publish-v124-purchase-auth-hotfix.yml`). Um push na branch/path errado pode
publicar OTA sem ninguém pedir. Antes do go-live, desabilitar os de OTA
legados e manter só `mobile-ci.yml` + o caminho de release decidido.

## Categorias (por nome, conferido na listagem da main)

- **CI/validação (manter):** `mobile-ci.yml`,
  `assistant-preview-ci.yml`, `assistant-open-finance-release-ci.yml`,
  `nexa-privy-onboarding-gate.yml`,
  `nexa-signup-communication-consent-ci.yml`, `sovereignty-ecosystem-ci.yml`,
  `eas-preview-status.yml`, `production-safe-preview-status.yml`,
  `ios-certificate-check.yml`, `maya-prod-source-inspection.yml`.
- **OTA (desarmar até o go-live):** `activation-v148-ota.yml`,
  `maya-actions-v148-ota-promotion.yml`, `maya-actions-v148-qa-ota.yml`,
  `maya-actions-v148-qa-wave-b-ota.yml`,
  `maya-actions-v148-qa-wave-c-ota.yml`,
  `maya-actions-v148-qa-wave-d-ota.yml`, `maya-premium-ota-pr.yml`,
  `maya-premium-ota-preview.yml`, `wallet-first-v123-ota-hotfix.yml`,
  `wallet-first-v135-cashout-ota.yml`,
  `publish-v124-purchase-auth-hotfix.yml`,
  `maya-v148-production-canary-from-qa.yml`.
- **Build/APK/AAB legados (revisar um a um):** dezenas de
  `wallet-first-v12x/v13x-*-apk.yml`, `assistant-*-apk/aab.yml`,
  `build-android-*.yml`, `release-android-*.yml`, `nexa-v115-production-aab.yml`,
  `sovereignty-v145-store-builds.yml`, `ios-*.yml` de assinatura/TestFlight,
  `eas-build.yml`, `eas-preview-on-push.yml` (build em push: atenção ao
  custo de cota EAS), `production-safe-preview-apk.yml`,
  `production-safe-preview-cloud.yml`, `maya-premium-apk-pr.yml`,
  `ecosystem-profile-pilot-apk.yml`, `nexa-pay-pilot-apk.yml`,
  `aave-v148-internal-apk.yml`, `final-preview-local-apk.yml`.
- **Manutenção pontual (provavelmente mortos):**
  `fix-correct-mobile-app-path.yml`, `prepare-mobile-1-4-7.yml`,
  `repair-expo-patches.yml`, `upgrade-expo57-branch.yml`,
  `maya-v148-agentics-qa-dispatch.yml`.

## Passo do Henrique (quando decidir, ~10 min no GitHub)

1. Actions → cada workflow da lista OTA → `···` → **Disable workflow**.
2. Conferir `eas-preview-on-push.yml`: se dispara build em push, desabilitar
   também (cota EAS).
3. Manter `mobile-ci.yml` ativo; release/OTA novos só pelo caminho decidido
   no go-live, com aprovação dele.
