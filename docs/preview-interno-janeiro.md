# Preview interno — prontidão de janeiro (sem OTA)

Roteiro de instalação e checklist de validação do app Nexa antes do
go-live. **Nada aqui dispara OTA, build público ou gasto**: o build é
interno, disparado manualmente pelo Henrique quando decidir, e nenhuma
operação financeira é ativada por este preview.

## Travas que continuam valendo

- Sem OTA: não rodar `eas update` em nenhum canal (inclusive
  `primeiros-nexa-preview` e `production`) até o fluxo fechar.
- Depósitos/cadastros fechados, lista de espera; nenhuma operação
  financeira ativada pelo preview.
- Preço na cara (3,99% padrão / 2,99% Premium, mínimo R$ 150 PF),
  rotulagem honesta WBTC/WETH (tokenizado, não nativo), sem promessa de
  rendimento nem de Pix na hora.

## Perfil de build (eas.json, corrigido em 30/12/2026)

Perfil `preview`: distribuição interna (APK Android, canal
`primeiros-nexa-preview`), **API de produção**
(`nexa-backend-p2u0`) para provar o app atual de verdade — lista de
espera/posição, status Premium e Maya respondem como em produção — com
`EXPO_PUBLIC_NEXA_FINANCIAL_EXECUTION_ENABLED=false`: nenhuma tela move
dinheiro, depósitos/cadastros seguem fechados no backend e a assinatura
Premium/checkout PJ param no gate de execução. Maya Nível 2 visível
(`EXPO_PUBLIC_NEXA_MAYA_LEVEL2_ENABLED=true`; o backend continua recusando
sem as flags dele). Open Finance/Efí, ecossistema/DocWallet/HealthWallet e
cartão (fund-card) desligados explicitamente — flag ausente não liga mais
nada pelo `extra` do app.json (fail-closed em `src/config.ts`).

Correções da mesma rodada: `production-safe-preview` não tem mais execução
financeira `true` (era o nome prometendo mais que a config) e
`production-apk` saiu do canal `production` (canal
`production-apk-internal`, execução desligada) — APK interno não recebe OTA
de produção. No perfil `production` (Plano B registrado): Efí/Open
Finance, ecossistema, fund-card, Maya Nível 2, assinatura Premium e
checkout PJ ficam `false` explícitos até decisão do Henrique; execução e
assistente seguem como estavam (o gate de depósito é o backend +
homologação Transfero).

## Instalação (passo do Henrique, quando decidir)

1. No computador, na raiz do `nexa-mobile` atualizado:
   `eas build --profile preview --platform android`
   (build interno; consome cota do plano EAS — por isso é decisão dele).
2. Ao terminar, o EAS mostra link/QR do APK. Abrir no Android de teste
   e instalar (permitir instalação pelo navegador, se o aparelho pedir).
3. iOS: exige aparelho registrado (UDID) na conta Apple e build
   `--platform ios` no mesmo perfil; sem registro, não instala.
4. Conferir no app que é o build de preview (execução desligada: telas de
   dinheiro mostram o aviso de preview seguro) antes de qualquer login.
   Conta de teste apenas; nada de cliente real. A API é a de produção só
   para leitura/status — não tentar depósito/cadastro, que seguem fechados.

Alternativa sem build: `npx expo start --dev-client` com um dev client
já instalado no aparelho de teste, na mesma rede — serve para conferir
telas, mas não valida o pacote final.

## Checklist de validação

### Dois bolsos (home)
- [ ] Home mostra "Conta em reais" e "Cofre em dólar digital" com
      saldos/estados honestos (zerado, carregando, erro).
- [ ] Copy de conversão entre bolsos mostra 3,99% (Premium: 2,99%) e
      mínimo de R$ 150, sem prometer rendimento/Pix na hora.
- [ ] Ações Adicionar/Converter/Enviar/Sacar levam às telas certas e
      nenhuma executa operação financeira no preview.

### Preço na cara
- [ ] Converter: taxa, total, mínimo recebido, destino e prazo antes do
      botão de confirmar; revisão final repete o preço.
- [ ] Sacar: taxa, validade da cotação, chave Pix verificada e prazo
      antes de autorizar; "confirmação não é liquidação".
- [ ] Mínimo de saque exibido bate com o backend (se divergir, parar e
      registrar — não ajustar copy no chute).

### BTC/ETH/PAXG/Earn (parecer 28/12/2026)
- [ ] Rótulos WBTC/WETH em toda a tela, com aviso de que é tokenizado,
      não o ativo nativo; nenhum "BTC"/"ETH" solto como se fosse nativo.
- [ ] Preço completo, risco e pausa fail-closed quando a cotação não
      está disponível (sem botão de compra ativo sem preço válido).
- [ ] Limite de R$ 10.000 (WBTC/WETH/PAXG/Rewards-Earn) visível antes de
      operar, com "só sobe com IR apresentado e analisado" e publicação
      de IR no app; conferir que o backend impõe o mesmo limite (a tela
      sozinha não é a trava).
- [ ] Earn/Rewards aparece só dentro do app (nada na intro/waitlist),
      sem "turbinar" e sem promessa de rendimento.
- [ ] Linha de interface visível (home e converter): Nexa não é banco,
      regulado com o parceiro financeiro, cliente assina.
- [ ] Intro e login coerentes com a pausa: dois bolsos/preço na cara,
      "lista de espera" (nenhum "Criar conta" furando a fila).

### Premium real na tela
- [ ] Conta Premium de teste: selo "PREMIUM ATIVO", taxa 2,99% e data
      de validade quando o backend informa.
- [ ] Conta padrão: "PLANO PADRÃO", taxa atual 3,99%.
- [ ] Sem sessão / backend fora: "NÃO CONFIRMADO" ou "SEM SESSÃO",
      sem afirmar Premium nem prometer 2,99%.
- [ ] Nenhum botão desta tela cobra ou movimenta o cofre.

### Estados e acessibilidade
- [ ] Lista de espera e telas fechadas dizem que está fechado, sem
      prometer data.
- [ ] TalkBack/VoiceOver: botões da home, navegação inferior (abas com
      estado selecionado), menu do perfil, assistente (voz/mic/enviar)
      e filtros anunciam nome e estado.
- [ ] Alvos tocáveis principais com pelo menos 44px (voltar, ações
      rápidas, "Ver todos"/"Ver histórico", bancos, chips).
- [ ] Erros e avisos são anunciados (live region) e dá para fechar o
      aviso tocando nele.

## Registro

Anotar aparelho, versão/build, conta de teste usada e cada item que
falhar (print + tela). Falha em preço, rótulo WBTC/WETH ou estado
Premium = bloquear o avanço e corrigir antes de qualquer OTA.
