# Nexa — primeiro Pix, clareza e proteção de tentativa (08/12/2026)

Base: versão Android Expo 2.0.43, branch de OTA já auditada `release/nexa-android-pix-next-step-ota-20261202` (commit `fea7b7a`).

## Razão
Em 8/12, havia 94 usuários com KYC aprovado (38 desses com vínculo Privy completo), mas sem novas cobranças fiat bem-sucedidas nos últimos dias. O último erro explícito de criação de Pix foi HTTP 503 em 05/12, sem confirmação de que a Woovi criara ou não uma cobrança. Esse sintoma **não prova** a causa do erro.

## Alterações
- A tela de primeiro Pix exige resultado afirmativo do `GET /fiat-deposit/wallet-first/entry-readiness` antes de habilitar o botão. Indisponibilidade de rede ou backend não é confundida com aprovação.
- Quando o resultado é positivo, explica que KYC e carteira passaram nas verificações iniciais e informa eventuais atrasos de entrega em função da tesouraria.
- Quando está pendente, mostra a próxima etapa (Didit, vínculo Privy, prova EIP-191), rota interna e botão para verificar novamente.
- Proteção anti-duplo-toque com `submittingRef` e `clientRequestId` estável para **a mesma intenção/valor** após timeout ou erro incerto. O backend repassa a referência à Woovi com `return_existing=true`; o Pix nunca é pago sem consentimento no banco.
- Avisos objetivos em linguagem não técnica para erro do provedor; nunca expor CPF, payload da Woovi, chave privada ou dados do cliente.
- Acesso à Central Nexa em caso de erro. Nenhum disparo de push, e-mail ou WhatsApp automático.

## Fora do escopo
Sem alteração de KYC/Didit, Privy, tesouraria, contratos inteligentes, backend, ledger, Woovi subaccounts, regras de liberação, iOS ou arquivos nativos. **Nenhuma cobrança financeira é disparada por CI ou OTA**.

## Publicação
A PR é uma etapa de QA. Antes de uma OTA em production, validar o SHA fonte mais recente na Expo, publicar primeiro em branch de QA isolada, conferir o mesmo commit e executar canário com rollback disponível. Não usar o workflow antigo que bloqueia qualquer alteração em `src/lib/api.ts` ou tem SHA de produção congelado. Não forçar atualização caso exista OTA mais recente.

## Risco residual
O fluxo do aplicativo não corrige indisponibilidade do provedor Woovi, DNS, CPF divergente ou falta de autorização da instituição. O idempotency key evita novas referências quando a mesma intenção é reenviada, mas não autoriza reexecutar operações financeiras nem comprova que um Pix tenha sido pago.

## Continuação imediata depois da prova EIP-191
- A conclusão de titularidade não afirma mais que o Pix de resgate esteja pronto: a subconta Woovi D+1 é independente do ingresso de BRL.
- Mostra CTA opcional «Conferir Pix e adicionar reais», que abre a tela com check de readiness; mantém «Ir para minha Nexa» como alternativa.
- O código de assinatura `personal_sign`, validação do desafio e armazenamento de perfil não foi modificado. O CI confere igualdade byte a byte de todo o arquivo original fora do único bloco de sucesso.
