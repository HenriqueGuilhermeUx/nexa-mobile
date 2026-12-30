import { useState } from 'react';
import { router } from 'expo-router';
import { Share, StyleSheet, Text, View } from 'react-native';

import {
  ActionButton,
  Badge,
  Brand,
  Card,
  Eyebrow,
  Field,
  Paragraph,
  Screen,
  Title,
} from '@/components/ui';
import { config } from '@/config';
import { nexaApi } from '@/lib/api';
import {
  checkoutFeeBrl,
  formatBrl,
  formatPercent,
  NEXA_PRICING,
} from '@/lib/nexaPricing';
import { loadNexaSession } from '@/lib/session';
import { colors, radius, spacing } from '@/theme';

/**
 * Checkout PJ mobile gated (30/12/2026): caixa (cobrar com QR), placa
 * fixa e link de pagamento sobre o motor backend (#392/#409).
 * Operar depende da Transfero habilitar QFC/Pix de terceiros — sem a
 * flag do app E a execução ligadas, nenhuma cobrança é criada; a tela
 * mostra preço e fluxo. Confirmação não é liquidação (até 2h).
 */
export default function CheckoutPjScreen() {
  const [slug, setSlug] = useState('');
  const [pin, setPin] = useState('');
  const [posToken, setPosToken] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [charge, setCharge] = useState<any>(null);
  const [link, setLink] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const enabled = config.checkoutPjEnabled && config.financialExecutionEnabled;
  const amountBrl = Number(amount.replace(',', '.')) || 0;
  const fee = checkoutFeeBrl(amountBrl);

  function gatedMessage() {
    setMessage(
      'O checkout PJ abre quando a Transfero liberar o Pix de terceiros (QFC) e a homologação fechar. Nada foi cobrado agora.',
    );
  }

  async function loginOperator() {
    setError('');
    setMessage('');
    if (!enabled) return gatedMessage();
    if (!slug.trim() || pin.length < 4) {
      setError('Informe a loja (slug) e o PIN do operador (4 a 6 dígitos).');
      return;
    }
    setBusy(true);
    try {
      const session = await nexaApi.checkoutPosAuth(slug.trim(), pin);
      const token = String(session?.token || session?.sessionToken || '');
      if (!token) throw new Error('Login do operador não confirmado.');
      setPosToken(token);
      setPin('');
      setMessage('Operador identificado. Você pode cobrar no caixa.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível entrar no caixa.');
    } finally {
      setBusy(false);
    }
  }

  async function createCharge() {
    setError('');
    setMessage('');
    if (!enabled) return gatedMessage();
    if (!posToken) {
      setError('Entre com slug + PIN do operador antes de cobrar.');
      return;
    }
    if (amountBrl < NEXA_PRICING.checkoutMinBrl) {
      setError(`Cobrança mínima do checkout: ${formatBrl(NEXA_PRICING.checkoutMinBrl)}.`);
      return;
    }
    setBusy(true);
    try {
      const created = await nexaApi.checkoutPosCreateCharge(posToken, {
        amount: amountBrl,
        description: description.trim() || undefined,
        clientRequestId: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      });
      setCharge(created?.charge || created);
      setMessage('Cobrança criada. Mostre o QR ao cliente; confirmação não é liquidação.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível criar a cobrança.');
    } finally {
      setBusy(false);
    }
  }

  async function createPaymentLink() {
    setError('');
    setMessage('');
    if (!enabled) return gatedMessage();
    if (amountBrl > 0 && amountBrl < NEXA_PRICING.checkoutMinBrl) {
      setError(`Link com valor fixo precisa ser de pelo menos ${formatBrl(NEXA_PRICING.checkoutMinBrl)}.`);
      return;
    }
    setBusy(true);
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Entre na conta do lojista para criar o link.');
      const created = await nexaApi.checkoutCreatePaymentLink(session.accessToken, {
        amountBrl: amountBrl > 0 ? amountBrl : undefined,
        description: description.trim() || undefined,
        clientRequestId: `link-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      });
      setLink(created?.paymentLink || created);
      setMessage('Link de pagamento criado.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível criar o link.');
    } finally {
      setBusy(false);
    }
  }

  const publicToken = String(charge?.publicToken || link?.publicToken || '');

  return (
    <Screen>
      <Brand />
      <Eyebrow>CHECKOUT PJ</Eyebrow>
      <Title>Caixa, placa e link — sem maquininha.</Title>
      <Paragraph>
        Cobrança mínima de {formatBrl(NEXA_PRICING.checkoutMinBrl)}. Taxa de{' '}
        {formatPercent(NEXA_PRICING.standardPercent)} com piso de{' '}
        {formatBrl(NEXA_PRICING.checkoutMinFeeBrl)} por cobrança, mostrada
        antes de cobrar. Sem mensalidade de checkout no lançamento.
      </Paragraph>
      {!enabled ? (
        <Card>
          <Badge tone="warning">EM PREPARAÇÃO</Badge>
          <Text style={styles.text}>
            O checkout abre quando a Transfero liberar o Pix de terceiros
            (QFC) e a homologação fechar. Você já pode conhecer o fluxo e o
            preço; nenhuma cobrança é criada agora.
          </Text>
        </Card>
      ) : null}

      <Card>
        <Text style={styles.title}>Caixa do operador (PIN)</Text>
        <Field label="Loja (slug)" value={slug} onChangeText={setSlug} autoCapitalize="none" placeholder="minha-loja" />
        <Field
          label="PIN do operador"
          value={pin}
          onChangeText={setPin}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
          placeholder="4 a 6 dígitos"
        />
        <ActionButton label={posToken ? 'Operador identificado' : 'Entrar no caixa'} loading={busy} disabled={Boolean(posToken)} onPress={loginOperator} />
      </Card>

      <Card>
        <Text style={styles.title}>Cobrar</Text>
        <Field label="Valor em R$" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="Ex.: 80,00" />
        <Field label="Descrição (opcional)" value={description} onChangeText={setDescription} placeholder="Ex.: mesa 4" />
        {amountBrl > 0 ? (
          <Text style={styles.text}>
            Cliente paga {formatBrl(amountBrl)} · taxa Nexa {formatBrl(fee)} ·
            você recebe o equivalente convertido, com liquidação em até 2
            horas em horário comercial depois da confirmação.
          </Text>
        ) : null}
        <ActionButton label="Cobrar no caixa (QR)" loading={busy} onPress={createCharge} />
        <ActionButton label="Criar link de pagamento" variant="secondary" loading={busy} onPress={createPaymentLink} />
        <Text style={styles.text}>
          Placa fixa: a placa da sua loja mostra espera e, quando o caixa
          lança a cobrança, o QR para o cliente pagar — o valor vem do
          caixa, nunca digitado pelo cliente.
        </Text>
      </Card>

      {publicToken ? (
        <Card>
          <Text style={styles.title}>Cobrança pronta para o cliente</Text>
          <Text selectable style={styles.text}>Código: {publicToken}</Text>
          <ActionButton
            label="Compartilhar cobrança"
            variant="secondary"
            onPress={() => {
              void Share.share({
                message: `Pague com a Nexa: código ${publicToken}. Confirmação não é liquidação; você acompanha cada etapa.`,
              });
            }}
          />
        </Card>
      ) : null}

      {message ? <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text> : null}
      {error ? <Text accessibilityLiveRegion="assertive" style={styles.error}>{error}</Text> : null}

      <View style={styles.spacer} />
      <ActionButton label="Voltar" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.text, fontSize: 17, fontWeight: '900', marginBottom: spacing.sm },
  text: { color: colors.muted, lineHeight: 21, marginBottom: spacing.sm },
  spacer: { height: spacing.md },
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
