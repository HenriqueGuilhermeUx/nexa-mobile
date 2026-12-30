import { useState } from 'react';
import { useEmbeddedEthereumWallet } from '@privy-io/expo';
import { useFundWallet } from '@privy-io/expo/ui';
import { router } from 'expo-router';
import { Text } from 'react-native';
import { polygon } from 'viem/chains';

import { ActionButton, Badge, Brand, Card, Eyebrow, Paragraph, Screen, Title } from '@/components/ui';
import { config, FINANCIAL_EXECUTION_BLOCKED_MESSAGE } from '@/config';
import { colors, radius, spacing } from '@/theme';

export default function FundCardScreen() {
  const embedded = useEmbeddedEthereumWallet() as any;
  const wallets = (embedded.wallets || []) as any[];
  const { fundWallet } = useFundWallet();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  async function startFunding() {
    // Plano B (30/12): cartão/funding de terceiro é fase 2 e fica atrás de
    // flag própria OFF em todos os perfis atuais — nem deep link executa.
    if (!config.fundCardEnabled) {
      setError('Pagamento por cartão ainda não está disponível na Nexa. Use o Pix no fluxo Nexa quando a abertura chegar à sua vez.');
      return;
    }
    if (!config.financialExecutionEnabled) {
      setError(FINANCIAL_EXECUTION_BLOCKED_MESSAGE);
      return;
    }
    setError('');
    setWorking(true);
    try {
      const wallet = wallets.length === 1 ? wallets[0] : wallets.find((candidate) => Boolean(candidate?.address));
      const address = String(wallet?.address || '').trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
        router.push('/wallet-recovery' as any);
        throw new Error('Confirme sua identidade para usar a mesma carteira Nexa.');
      }

      // This screen is card / digital-wallet only. Pix remains on the native
      // Nexa + Woovi flow. Do not pin MoonPay: Privy/Meld may choose the best
      // enabled card provider for the customer's region and payment method.
      await fundWallet({
        address,
        asset: 'USDC',
        chain: polygon as any,
        defaultPaymentMethod: 'card',
      } as any);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught || '');
      if (!message.toLowerCase().includes('cancel')) {
        setError(message || 'Não foi possível abrir o pagamento por cartão agora.');
      }
    } finally {
      setWorking(false);
    }
  }

  return (
    <Screen>
      <Brand />
      <Eyebrow>ADICIONAR DINHEIRO</Eyebrow>
      <Title>Cartão, Apple Pay ou Google Pay.</Title>
      <Paragraph>
        Escolha a forma de pagamento disponível para você. O valor é convertido e entregue em USDC diretamente na sua carteira Nexa.
      </Paragraph>

      <Card>
        <Badge tone="info">CARTÃO E CARTEIRAS DIGITAIS</Badge>
        <Text style={{ color: colors.text, fontWeight: '900', fontSize: 17, marginTop: spacing.md }}>
          Funding Nexa
        </Text>
        <Text style={{ color: colors.muted, lineHeight: 21, marginTop: spacing.sm }}>
          A Nexa usa os provedores de cartão habilitados para sua região e pode selecionar automaticamente a melhor rota disponível, sem prender sua compra a um único parceiro.
        </Text>
        <Text style={{ color: colors.muted, lineHeight: 21, marginTop: spacing.sm }}>
          Pix continua separado no fluxo Nexa e não é roteado por esta tela.
        </Text>
        <Text style={{ color: colors.muted, lineHeight: 21, marginTop: spacing.sm }}>
          Preço: quem cobra nesta rota é o provedor de cartão, com taxa e
          cotação próprias — o custo final aparece na tela do provedor antes
          de você confirmar, e não é a taxa Pix da Nexa (3,99%, Premium
          2,99%, mínimo de R$ 150). Confira o total antes de pagar.
        </Text>
      </Card>

      {error ? (
        <Text style={{ color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md }}>
          {error}
        </Text>
      ) : null}

      <ActionButton label={config.fundCardEnabled && config.financialExecutionEnabled ? 'Continuar' : 'Ainda não disponível'} loading={working} disabled={!config.fundCardEnabled || !config.financialExecutionEnabled} onPress={startFunding} />
      <ActionButton label="Voltar" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}
