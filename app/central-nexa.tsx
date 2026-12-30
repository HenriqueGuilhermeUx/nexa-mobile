import { router, useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet, Text } from 'react-native';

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
import {
  NEXA_TELEGRAM_SUPPORT_URL,
  nexaWhatsAppSupportUrl,
} from '@/lib/nexaSupportLinks';
import { colors, spacing } from '@/theme';

/**
 * Central Nexa única (30/12/2026): Maya dentro do app + pessoas da equipe
 * (WhatsApp/Theo) num lugar só. Links públicos sem dado sensível — nunca
 * anexar conta, saldo, documento ou código. Theo segue externo por ora;
 * a decisão de trazê-lo para dentro do app é do Henrique.
 */
export default function CentralNexaScreen() {
  const params = useLocalSearchParams<{ topic?: string }>();
  const topic = String(params.topic || '').trim();

  return (
    <Screen>
      <Eyebrow>CENTRAL NEXA</Eyebrow>
      <Title>Ajuda num lugar só.</Title>
      <Paragraph>
        Dentro do app, quem ajuda é a Maya — ela orienta e prepara, e quem
        confirma e assina é sempre você. Pessoas falam com a equipe Nexa
        pelos canais abaixo.
      </Paragraph>
      {topic ? (
        <Card>
          <Badge tone="info">SOBRE ESTA OPERAÇÃO</Badge>
          <Text style={styles.text}>
            Você veio do histórico. Ao falar com a equipe, conte a data e o
            tipo da operação — nunca envie senha, código ou documento por
            chat.
          </Text>
        </Card>
      ) : null}

      <Card>
        <Text style={styles.title}>Maya, no app</Text>
        <Text style={styles.text}>
          Dúvidas de preço, prazos e próximos passos, sem sair da Nexa.
        </Text>
        <ActionButton
          label="Falar com a Maya"
          onPress={() => router.push('/assistant' as any)}
        />
        {config.mayaLevel2Enabled ? (
          <ActionButton
            label="Maya · Controle e conselheira"
            variant="secondary"
            onPress={() => router.push('/maya-controle' as any)}
          />
        ) : null}
      </Card>

      <Card>
        <Text style={styles.title}>Equipe Nexa</Text>
        <Text style={styles.text}>
          Atendimento humano no WhatsApp e no Telegram (Theo). Confira o
          número/canal antes de enviar qualquer informação.
        </Text>
        <ActionButton
          label="WhatsApp da equipe Nexa"
          variant="secondary"
          onPress={() => Linking.openURL(nexaWhatsAppSupportUrl('general'))}
        />
        <ActionButton
          label="Theo no Telegram"
          variant="secondary"
          onPress={() => Linking.openURL(NEXA_TELEGRAM_SUPPORT_URL)}
        />
      </Card>

      <Card>
        <Text style={styles.title}>Segurança</Text>
        <Text style={styles.text}>
          A Nexa nunca pede Pix, senha, código ou documento para liberar
          verificação, saque ou convite. Oferta de rendimento fora do app em
          nome da Nexa é golpe: desconfie e reporte aqui.
        </Text>
        <ActionButton
          label="Termos de interface"
          variant="secondary"
          onPress={() => router.push('/termos-interface' as any)}
        />
      </Card>

      <ActionButton label="Voltar" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontSize: 17, fontWeight: '900', marginBottom: spacing.sm },
  text: { color: colors.muted, lineHeight: 21, marginBottom: spacing.sm },
});
