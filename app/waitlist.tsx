import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  ActionButton,
  Badge,
  Brand,
  Card,
  Field,
  Paragraph,
  Screen,
  Title,
} from '@/components/ui';
import { config } from '@/config';
import { colors, radius, spacing } from '@/theme';

/**
 * Porta única enquanto a abertura está pausada: lista de espera.
 * Não cria conta, não pede CPF/senha/documentos e não envolve depósito.
 * Mesmo contrato do site: POST /waitlist {fullName, email, phone?, consent,
 * consentVersion, origin}. Sucesso é genérico (anti-enumeração).
 */
export default function WaitlistScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  // Posição/convite (prontidão 28/12, sem OTA): consulta opcional pós-join.
  const [position, setPosition] = useState<number | null>(null);
  const [invited, setInvited] = useState(false);
  const [wave, setWave] = useState('');
  const [checking, setChecking] = useState(false);

  // Consultar a posição depois (30/12): o e-mail fica só no aparelho para
  // reabrir a consulta sem redigitar. Nada de conta/senha é guardado.
  useEffect(() => {
    AsyncStorage.getItem('nexa_waitlist_email')
      .then((saved) => {
        if (saved) setEmail(saved);
      })
      .catch(() => {});
  }, []);

  async function checkPosition(rawEmail: string) {
    const normalizedEmail = rawEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Informe o e-mail usado na lista para consultar sua posição.');
      return;
    }
    setChecking(true);
    setError('');
    try {
      const pos = await fetch(`${config.apiUrl}/waitlist/position`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      if (!pos.ok) throw new Error('Não foi possível consultar agora. Tente de novo em instantes.');
      const data = await pos.json();
      setPosition(typeof data?.position === 'number' ? data.position : null);
      setInvited(data?.invited === true);
      setWave(String(data?.wave || data?.inviteWave || ''));
      setDone(true);
      AsyncStorage.setItem('nexa_waitlist_email', normalizedEmail).catch(() => {});
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível consultar agora.');
    } finally {
      setChecking(false);
    }
  }

  async function join() {
    setError('');
    const name = fullName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    if (name.length < 2) {
      setError('Informe seu nome.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Informe um e-mail válido.');
      return;
    }
    if (!consent) {
      setError('É preciso autorizar o uso dos seus dados para entrar na lista.');
      return;
    }
    setLoading(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: name,
        email: normalizedEmail,
        consent: true,
        consentVersion: 'waitlist-lgpd-v1',
        origin: 'app-lista-espera',
      };
      const digits = phone.replace(/\D/g, '');
      if (digits) payload.phone = digits;
      const response = await fetch(`${config.apiUrl}/waitlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        if (response.status === 429) {
          throw new Error('Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente de novo.');
        }
        throw new Error('Não foi possível entrar na lista agora. Tente de novo em instantes.');
      }
      setDone(true);
      try {
        const pos = await fetch(`${config.apiUrl}/waitlist/position`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: normalizedEmail }),
        });
        if (pos.ok) {
          const data = await pos.json();
          if (typeof data?.position === 'number') setPosition(data.position);
          if (data?.invited === true) setInvited(true);
          setWave(String(data?.wave || data?.inviteWave || ''));
          AsyncStorage.setItem('nexa_waitlist_email', normalizedEmail).catch(() => {});
        }
      } catch {
        // Posição é informativa: falha não desfaz a entrada na lista.
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Não foi possível entrar na lista agora. Tente de novo em instantes.',
      );
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <Screen>
        <Brand />
        <View style={styles.topSpace} />
        <Badge tone="success">LISTA DE ESPERA</Badge>
        <View style={styles.badgeGap} />
        <Title>Você está na lista.</Title>
        <Paragraph>
          Avisamos quando a abertura chegar à sua vez. Nenhuma conta foi
          criada, nada precisa ser depositado e nenhuma data está prometida.
          Quando abrir, a verificação de identidade continua sendo exigida
          antes de operar.
        </Paragraph>
        {invited ? (
          <Card>
            <Text style={styles.cardTitle}>Seu convite chegou.</Text>
            <Text style={styles.cardText}>
              A abertura chegou à sua vez{wave ? ` (onda ${wave})` : ''}. A
              verificação de identidade continua sendo exigida antes de
              operar, e nenhum depósito é pedido para começar.
            </Text>
            <ActionButton
              label="Começar meu cadastro"
              onPress={() =>
                router.push(
                  `/sign-up?invite=1&email=${encodeURIComponent(email.trim().toLowerCase())}${wave ? `&wave=${encodeURIComponent(wave)}` : ''}` as any,
                )
              }
            />
          </Card>
        ) : position !== null ? (
          <Card>
            <Text style={styles.cardTitle}>Sua posição: {position}</Text>
            <Text style={styles.cardText}>
              A posição é só uma referência da fila — sem data prometida.
            </Text>
          </Card>
        ) : null}
        <Card>
          <Text style={styles.cardTitle}>Dois bolsos. Uma conta. Preço na cara.</Text>
          <Text style={styles.cardText}>
            Conta em reais para o dia a dia e Cofre em dólar digital guardado
            por você. Converter custa 3,99% (Premium: 2,99%), mínimo de
            R$ 150 — o preço completo aparece antes de confirmar.
          </Text>
        </Card>
        <ActionButton
          label="Atualizar minha posição"
          variant="secondary"
          loading={checking}
          onPress={() => checkPosition(email)}
        />
        <ActionButton label="Já tenho uma conta" onPress={() => router.replace('/sign-in')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Brand />
      <View style={styles.topSpace} />
      <Badge tone="info">LISTA DE ESPERA</Badge>
      <View style={styles.badgeGap} />
      <Title>A abertura está pausada. Entre na lista.</Title>
      <Paragraph>
        Estamos concluindo a integração com nosso parceiro financeiro e
        pausamos a abertura de novas contas, sem data prometida. Entrar na
        lista não cria conta, não pede CPF, senha ou documentos e não
        envolve depósito.
      </Paragraph>

      <Field
        label="Nome"
        value={fullName}
        onChangeText={setFullName}
        autoCapitalize="words"
        placeholder="Seu nome"
      />
      <Field
        label="E-mail"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        placeholder="voce@email.com"
      />
      <Field
        label="Telefone (opcional)"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        placeholder="11999999999"
      />

      <Pressable
        style={styles.consentRow}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: consent }}
        accessibilityLabel="Autorizar o uso dos meus dados para entrar na lista de espera"
        disabled={loading}
        onPress={() => setConsent(!consent)}
      >
        <View style={[styles.checkbox, consent && styles.checkboxChecked]}>
          <Text style={styles.checkmark}>{consent ? '✓' : ''}</Text>
        </View>
        <Text style={styles.consentLabel}>
          Autorizo o uso dos meus dados para entrar na lista e ser avisado da
          abertura.
        </Text>
      </Pressable>

      {error ? <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text> : null}
      <ActionButton label="Entrar na lista de espera" loading={loading} onPress={join} />
      <ActionButton
        label="Já estou na lista — ver minha posição"
        variant="secondary"
        loading={checking}
        disabled={loading}
        onPress={() => checkPosition(email)}
      />
      <ActionButton
        label="Já tenho uma conta"
        variant="secondary"
        disabled={loading}
        onPress={() => router.replace('/sign-in')}
      />
      <Text style={styles.microcopy}>
        A Nexa nunca pede Pix, senha ou código para liberar sua verificação.
        Dentro do app, quem ajuda é a Maya; pessoas falam com a equipe Nexa.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topSpace: { height: spacing.lg },
  badgeGap: { height: spacing.md },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: '900', marginBottom: spacing.sm },
  cardText: { color: colors.muted, lineHeight: 21 },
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
  error: {
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  microcopy: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: spacing.md },
});
