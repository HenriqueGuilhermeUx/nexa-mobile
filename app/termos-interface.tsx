import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  ActionButton,
  Badge,
  Card,
  Eyebrow,
  Paragraph,
  Screen,
  Title,
} from '@/components/ui';
import { config } from '@/config';
import { nexaApi } from '@/lib/api';
import { loadNexaSession } from '@/lib/session';
import { colors, radius, spacing } from '@/theme';

/**
 * Termos de interface (condição do parecer de 28/12/2026).
 * TEXTO RASCUNHO versionado, para revisão do Henrique/advogado — não é
 * termo vigente e o aceite só é registrado com a flag de assinatura/
 * execução ligada no gate. Nomear a Transfero e a posição de interface
 * da Nexa é o ponto central; nada aqui promete rendimento ou prazo.
 */
export const INTERFACE_TERMS_VERSION = 'rascunho-2026-12-30-v1';

const SECTIONS: Array<{ title: string; body: string }> = [
  {
    title: '1. Quem é quem',
    body: 'A Nexa é uma interface tecnológica: apresenta telas, cotações e fluxos e conecta você aos prestadores. A Nexa não é banco, instituição de pagamento, corretora nem custodiante, não capta depósitos e não guarda seu dinheiro ou seus ativos.',
  },
  {
    title: '2. O parceiro regulado: Transfero',
    body: 'Os serviços regulados em reais e de conversão — conta/saldo em reais, Pix, conversão reais ↔ dólar digital (USDC/BRZ), verificação de identidade (KYC) e os limites e tributos dessa conversão — são prestados pela Transfero, instituição regulada, nos termos próprios dela, que você aceita ao abrir e usar a conta. Sobre a parte regulada, vale o contrato com a Transfero.',
  },
  {
    title: '3. Seu cofre é seu',
    body: 'O cofre em dólar digital fica em carteira do próprio cliente (via Privy). Só você tem acesso às credenciais e só você assina cada operação. A Nexa nunca assina por você e não consegue mover, bloquear ou recuperar ativos da sua carteira.',
  },
  {
    title: '4. WBTC/WETH e PAXG',
    body: 'Quando exibidos no app, WBTC (Bitcoin embrulhado) e WETH (Ether embrulhado) são tokens que acompanham o preço do ativo de referência — não são BTC/ETH nativos e têm emissor/custodiante e riscos próprios. A operação só existe se você assinar na sua carteira.',
  },
  {
    title: '5. Earn só dentro do app',
    body: 'Aplicar saldo (Earn), quando disponível, é apresentado exclusivamente dentro do app, com riscos e a remuneração da Nexa antes de qualquer assinatura. Rendimento não é garantido e pode haver perda. A Nexa não faz publicidade de Earn fora do app (push, e-mail e WhatsApp contam como fora do app).',
  },
  {
    title: '6. Preço na cara',
    body: 'Conversão: 3,99% nos dois sentidos (Premium: 2,99%, assinatura de R$ 19,90/mês), mínimo de R$ 150 por conversão e saque mínimo de R$ 150 líquidos. Troca WBTC/WETH/PAXG: spread exibido na cotação antes de assinar. No Earn, a fatia da Nexa sobre o rendimento aparece na tela antes de participar.',
  },
  {
    title: '7. Limite de R$ 10 mil e IR',
    body: 'WBTC, WETH, PAXG e Earn somam um limite de R$ 10.000 nas regras da Nexa (exposição e acumulado bruto do mês). O limite só sobe com imposto de renda apresentado e analisado. A Nexa publica as informações de IR no app para você declarar.',
  },
  {
    title: '8. Prazos honestos',
    body: 'Confirmação não é liquidação. A conversão pode levar até 2 horas em horário comercial depois da confirmação do Pix, e você acompanha cada etapa no app.',
  },
];

export default function TermosInterfaceScreen() {
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Aceite registrado só no gate: flag de assinatura + execução ligadas.
  // Fora disso, a tela é leitura/revisão e nada é gravado como aceite.
  const acceptanceEnabled =
    config.premiumSubscriptionEnabled && config.financialExecutionEnabled;

  async function registerAcceptance() {
    setError('');
    setMessage('');
    if (!accepted) {
      setError('Marque que você leu e concorda para registrar o aceite.');
      return;
    }
    if (!acceptanceEnabled) {
      setMessage(
        'Este texto ainda é rascunho em revisão. O aceite só será registrado quando a versão final for publicada no gate de abertura — nada foi gravado agora.',
      );
      return;
    }
    setLoading(true);
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Entre na sua conta para registrar o aceite.');
      await nexaApi.acceptInterfaceTerms(session.accessToken, INTERFACE_TERMS_VERSION);
      setMessage('Aceite registrado nesta versão dos termos de interface.');
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Não foi possível registrar o aceite agora.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Eyebrow>TERMOS DE INTERFACE</Eyebrow>
      <Title>A Nexa é a interface. A Transfero é o parceiro regulado.</Title>
      <Badge tone="warning">RASCUNHO EM REVISÃO · {INTERFACE_TERMS_VERSION}</Badge>
      <Paragraph>
        Versão em revisão pelo Henrique e pelo advogado. Leia com calma:
        este texto explica quem faz o quê antes de qualquer operação.
      </Paragraph>

      {SECTIONS.map((section) => (
        <Card key={section.title}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <Text style={styles.body}>{section.body}</Text>
        </Card>
      ))}

      <Pressable
        style={styles.consentRow}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: accepted }}
        accessibilityLabel="Li e concordo com os termos de interface nesta versão"
        disabled={loading}
        onPress={() => setAccepted(!accepted)}
      >
        <View style={[styles.checkbox, accepted && styles.checkboxChecked]}>
          <Text style={styles.checkmark}>{accepted ? '✓' : ''}</Text>
        </View>
        <Text style={styles.consentLabel}>
          Li e concordo com os termos de interface ({INTERFACE_TERMS_VERSION}).
        </Text>
      </Pressable>

      {message ? (
        <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>
      ) : null}
      {error ? (
        <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text>
      ) : null}

      <ActionButton
        label={acceptanceEnabled ? 'Registrar aceite' : 'Aceite abre no gate de abertura'}
        loading={loading}
        onPress={registerAcceptance}
      />
      <ActionButton label="Voltar" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '900', marginBottom: spacing.sm },
  body: { color: colors.muted, lineHeight: 21 },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.sm,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: colors.primary },
  checkmark: { color: colors.white, fontWeight: '900' },
  consentLabel: { color: colors.text, flex: 1, lineHeight: 20 },
  message: {
    color: colors.text,
    backgroundColor: colors.panel,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  error: {
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
});
