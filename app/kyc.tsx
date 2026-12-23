import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import {
  AppState,
  Linking,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  ActionButton,
  Badge,
  Brand,
  Card,
  Paragraph,
  Screen,
  Title,
} from '@/components/ui';
import { BrazilKycStatus, nexaApi } from '@/lib/api';
import { NEXA_TELEGRAM_SUPPORT_URL, nexaWhatsAppSupportUrl } from '@/lib/nexaSupportLinks';
import { shouldShowEcosystemWelcome } from '@/lib/ecosystemOnboarding';
import { resolveAuthenticatedRoute } from '@/lib/onboarding';
import { loadNexaSession } from '@/lib/session';
import { colors, radius, spacing } from '@/theme';

function statusLabel(status?: BrazilKycStatus | null) {
  if (status?.kycStatus === 'approved') return 'Identidade verificada';
  if (status?.nextAction === 'manual_review') return 'Em revisão';
  if (status?.nextAction === 'document_fallback') {
    return 'Verificação adicional necessária';
  }
  if (status?.nextAction === 'retry_selfie') return 'Nova selfie necessária';
  if (status?.diditSessionStatus) return status.diditSessionStatus;
  return 'Pendente';
}

function actionLabel(status?: BrazilKycStatus | null) {
  if (status?.nextAction === 'resume_verification') return 'Continuar verificação';
  if (status?.nextAction === 'document_fallback') {
    return 'Continuar com documento';
  }
  if (status?.nextAction === 'retry_selfie') return 'Refazer selfie';
  return 'Começar verificação';
}

function friendlyKycError(caught: unknown) {
  const raw = caught instanceof Error ? caught.message : '';
  if (!raw) return 'Não conseguimos atualizar sua verificação agora.';
  if (/Didit|request|fetch|500|502|503|504/i.test(raw)) {
    return 'Não conseguimos concluir esta etapa agora. Seus dados enviados não foram apagados; tente novamente em alguns instantes.';
  }
  return raw;
}

export default function KycScreen() {
  const [status, setStatus] = useState<BrazilKycStatus | null>(null);
  const [countryCode, setCountryCode] = useState('BR');
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  async function continueAfterApproval(accessToken: string) {
    const profile = await nexaApi.me(accessToken);

    if (await shouldShowEcosystemWelcome(profile)) {
      router.replace('/ecosystem-welcome' as any);
      return;
    }

    const target = await resolveAuthenticatedRoute(profile, accessToken);
    router.replace(target as any);
  }

  const refreshStatus = useCallback(async () => {
    const session = await loadNexaSession();
    if (!session) {
      router.replace('/sign-in' as any);
      return;
    }

    try {
      const profile = await nexaApi.me(session.accessToken);
      const country = String(profile?.residenceCountry || 'BR')
        .trim()
        .toUpperCase();
      setCountryCode(country);

      const next =
        country === 'BR'
          ? await nexaApi.getMyKycStatus(session.accessToken)
          : await nexaApi.getMyGlobalKycStatus(session.accessToken);
      setStatus(next);
      setError('');
      if (next.kycStatus === 'approved' || next.nextAction === 'approved') {
        await continueAfterApproval(session.accessToken);
      }
    } catch (caught) {
      setError(friendlyKycError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void refreshStatus();
    });
    return () => subscription.remove();
  }, [refreshStatus]);

  async function startVerification() {
    const session = await loadNexaSession();
    if (!session) {
      router.replace('/sign-in' as any);
      return;
    }

    setStarting(true);
    setError('');
    try {
      // O toque neste botão representa consentimento explícito informado para
      // iniciar a verificação de identidade descrita na própria tela.
      const profile = await nexaApi.me(session.accessToken);
      const country = String(profile?.residenceCountry || countryCode || 'BR')
        .trim()
        .toUpperCase();
      setCountryCode(country);

      const next =
        country === 'BR'
          ? await nexaApi.startBrazilKyc(session.accessToken, true)
          : await nexaApi.startGlobalKyc(session.accessToken, true);
      setStatus(next);

      if (next.kycStatus === 'approved' || next.nextAction === 'approved') {
        await continueAfterApproval(session.accessToken);
        return;
      }

      if (next.nextAction === 'manual_review') return;

      if (!next.verificationUrl) {
        throw new Error('A Didit não retornou o link de verificação.');
      }

      await Linking.openURL(next.verificationUrl);
    } catch (caught) {
      setError(friendlyKycError(caught));
    } finally {
      setStarting(false);
    }
  }

  async function openSupport(channel: 'whatsapp' | 'telegram') {
    const destination = channel === 'whatsapp'
      ? nexaWhatsAppSupportUrl('kyc')
      : NEXA_TELEGRAM_SUPPORT_URL;
    try {
      await Linking.openURL(destination);
    } catch {
      setError('Não foi possível abrir o atendimento. Acesse trynexa.com.br/suporte no navegador.');
    }
  }

  const manualReview = status?.nextAction === 'manual_review';
  const approved = status?.kycStatus === 'approved';

  return (
    <Screen>
      <Brand />
      <Badge tone="info">PASSO 1 DE 4</Badge>
      <Title>Sua conta Nexa está quase pronta</Title>
      <Paragraph>
        Para começar a usar os serviços financeiros da Nexa, precisamos confirmar sua identidade. Isso ajuda a prevenir fraudes e proteger sua conta. A verificação é realizada pela Didit, nossa parceira de identidade.
      </Paragraph>

      <Card>
        <Badge
          tone={
            approved
              ? 'success'
              : manualReview
                ? 'warning'
                : 'info'
          }
        >
          {loading ? 'Consultando...' : statusLabel(status)}
        </Badge>

        <View style={styles.steps}>
          <View style={styles.stepRow}>
            <Text style={styles.stepIndex}>1</Text>
            <View style={styles.stepBody}>
              <Text style={styles.stepTitle}>Identificação</Text>
              <Text style={styles.step}>Confirmamos os dados básicos do seu cadastro.</Text>
            </View>
          </View>
          <View style={styles.stepRow}>
            <Text style={styles.stepIndex}>2</Text>
            <View style={styles.stepBody}>
              <Text style={styles.stepTitle}>
                {countryCode === 'BR' ? 'Selfie e documento quando necessário' : 'Documento e prova de vida'}
              </Text>
              <Text style={styles.step}>
                Siga as instruções na tela da Didit. Dependendo do resultado, poderá ser necessário apresentar um documento.
              </Text>
            </View>
          </View>
          <View style={styles.stepRow}>
            <Text style={styles.stepIndex}>3</Text>
            <View style={styles.stepBody}>
              <Text style={styles.stepTitle}>Validação</Text>
              <Text style={styles.step}>Depois da aprovação, você poderá conhecer as opções de depósito disponíveis na Nexa.</Text>
            </View>
          </View>
        </View>
      </Card>

      {manualReview ? (
        <Card>
          <Text style={styles.warningTitle}>Verificação em análise</Text>
          <Text style={styles.helper}>
            Encontramos um resultado que precisa de revisão. Não é necessário
            repetir o processo nem enviar outro documento por conta própria.
          </Text>
          <Text style={styles.helper}>
            Você pode fechar o app. Quando voltar, a Nexa consulta o resultado
            automaticamente e continua o onboarding do ponto certo.
          </Text>
        </Card>
      ) : (
        <Card>
          <Text style={styles.consentTitle}>Como funciona e por que é necessário?</Text>
          <Text style={styles.helper}>
            Você será direcionado à Didit para concluir a identificação. Use apenas o aplicativo e os links oficiais. A Nexa nunca pede senhas ou códigos de acesso pelo WhatsApp.
          </Text>
          <Text style={styles.helper}>
            Ao tocar em “{actionLabel(status)}”, você autoriza o tratamento dos dados necessários para confirmar sua identidade e prova de vida. A Nexa usa o fluxo hospedado do provedor para manter essa etapa separada da experiência financeira sempre que possível.
          </Text>
          <ActionButton
            label={actionLabel(status)}
            loading={starting}
            disabled={loading || approved}
            onPress={startVerification}
          />
        </Card>
      )}

      <ActionButton
        label="Atualizar status"
        variant="secondary"
        disabled={starting}
        onPress={refreshStatus}
      />

      <Card>
        <Text style={styles.consentTitle}>Precisa de ajuda com a verificação?</Text>
        <Text style={styles.helper}>
          A equipe Nexa pode orientar você por WhatsApp ou Telegram. Dentro do app, quem ajuda é a Maya. O chat não autentica sua conta, não aprova o KYC e não exige depósitos. Nunca envie CPF, documentos, selfies, senhas ou códigos pelo chat.
        </Text>
        <View style={styles.supportActions}>
          <ActionButton
            label="Falar com a equipe Nexa no WhatsApp"
            variant="secondary"
            onPress={() => void openSupport('whatsapp')}
          />
          <ActionButton
            label="Falar com a equipe Nexa no Telegram"
            variant="secondary"
            onPress={() => void openSupport('telegram')}
          />
        </View>
      </Card>

      {status?.outcomeCode ? (
        <Text style={styles.code}>Referência: {status.outcomeCode}</Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  steps: { marginTop: spacing.md, gap: spacing.md },
  supportActions: { marginTop: spacing.md, gap: spacing.sm },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start' },
  stepIndex: {
    width: 28,
    height: 28,
    borderRadius: 14,
    textAlign: 'center',
    textAlignVertical: 'center',
    backgroundColor: colors.primarySoft,
    color: colors.cyan,
    fontWeight: '900',
    marginRight: spacing.sm,
  },
  stepBody: { flex: 1 },
  stepTitle: { color: colors.text, fontSize: 15, fontWeight: '800', marginBottom: 3 },
  step: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  consentTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '900',
    marginBottom: spacing.sm,
  },
  warningTitle: {
    color: colors.warning,
    fontSize: 17,
    fontWeight: '900',
    marginBottom: spacing.sm,
  },
  helper: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  code: {
    color: colors.muted,
    fontSize: 11,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  error: {
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
  },
});
