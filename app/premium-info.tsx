import { router } from 'expo-router';
import { Text, StyleSheet } from 'react-native';

import {
  ActionButton,
  Card,
  Eyebrow,
  Paragraph,
  Screen,
  Title,
} from '@/components/ui';
import { colors, spacing } from '@/theme';

export default function PremiumInfoScreen() {
  return (
    <Screen>
      <Eyebrow>NEXA PREMIUM</Eyebrow>
      <Title>Premium, sem mudar sua autonomia.</Title>
      <Paragraph>
        O Premium baixa sua taxa de conversão de 3,99% para 2,99%, nos dois sentidos. Preço na cara, sem clube e sem letra miúda.
      </Paragraph>

      <Card style={styles.priceCard}>
        <Text style={styles.goldLabel}>ASSINATURA</Text>
        <Text style={styles.price}>R$ 19,90/mês</Text>
        <Text style={styles.text}>
          Pré-pago: você paga o mês e usa o mês. Não há vencimento escondido nem multa para cancelar — o período já pago continua valendo até o fim. A economia de 1 ponto percentual empata a mensalidade ao converter cerca de R$ 1.990 no mês.
        </Text>
      </Card>

      <Card>
        <Text style={styles.title}>Como a cobrança funciona</Text>
        <Text style={styles.text}>
          A cobrança é em USDC, pela cotação do momento, e precisa ser autorizada por você. A Nexa não movimenta o seu cofre sem a sua autorização.
        </Text>
      </Card>

      <Card>
        <Text style={styles.title}>Benefícios</Text>
        <Text style={styles.text}>• Taxa de conversão de 2,99% (padrão: 3,99%), mínimo de R$ 150 por conversão</Text>
        <Text style={styles.text}>• Rewards: você recebe até 80% dos Rewards gerados (o número que o sistema cumpre)</Text>
        <Text style={styles.text}>• Atendimento prioritário</Text>
        <Text style={styles.text}>• Recursos Premium identificados no próprio app</Text>
      </Card>

      <Card>
        <Text style={styles.title}>Identidade visual</Text>
        <Text style={styles.text}>
          O dourado é reservado ao Premium. Clientes Standard usam a identidade roxa da Nexa.
        </Text>
      </Card>

      <ActionButton label="Voltar" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  priceCard: {
    backgroundColor: '#15130E',
    borderColor: '#8A6B2D',
  },
  goldLabel: {
    color: '#D8BC7A',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: spacing.sm,
  },
  price: {
    color: '#D8BC7A',
    fontSize: 30,
    fontWeight: '900',
    marginBottom: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '900',
    marginBottom: spacing.sm,
  },
  text: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 4,
  },
});
