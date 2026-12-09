import { useEffect, useState } from 'react';
import { useEmbeddedEthereumWallet } from '@privy-io/expo';
import { router } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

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
import { loadNexaSession } from '@/lib/session';
import {
  loadTransferContacts,
  recordTransferContact,
  toggleTransferContactFavorite,
  type TransferContact,
} from '@/lib/transferContacts';
import {
  confirmDirectTransfer,
  isInsufficientGasError,
  lookupUserByUsername,
  normalizeWalletAddress,
  prepareDirectTransfer,
  readGasSponsorship,
  sendPreparedWalletTransaction,
  truncateWalletAddress,
} from '@/lib/walletFirstActions';
import { colors, spacing } from '@/theme';

function parseUsdc(value: string) {
  const parsed = Number(value.trim().replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatUsdc(value: unknown) {
  return `${Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  })} USDC`;
}

function friendlyTransferError(error: unknown, username?: string) {
  const message = error instanceof Error ? error.message : String(error || '');
  if (message.includes('RECEIVER_WALLET_REQUIRED')) {
    return `@${String(username || '').replace(/^@/, '')} ainda precisa ativar a wallet da Nexa para receber USDC.`;
  }
  if (message.includes('RECEIVER_KYC_REQUIRED')) {
    return 'A conta destinatária ainda precisa concluir a verificação de identidade.';
  }
  if (message.includes('SENDER_WALLET_REQUIRED')) {
    return 'Sua wallet ainda não está pronta para enviar.';
  }
  if (message.includes('INSUFFICIENT_ONCHAIN_USDC')) {
    return 'Seu saldo USDC disponível não é suficiente para este envio.';
  }
  if (isInsufficientGasError(error)) {
    return 'Você não tem POL suficiente para o gas desta transferência na rede Polygon. Adicione um pouco de POL na sua carteira e tente novamente.';
  }
  return message || 'Não foi possível preparar a transferência.';
}

interface ResolvedRecipient {
  username: string;
  fullName?: string;
  handle?: string;
}

export default function SendNexaScreen() {
  const embedded = useEmbeddedEthereumWallet() as any;
  const wallets = (embedded.wallets || []) as any[];
  const [username, setUsername] = useState('');
  const [amount, setAmount] = useState('');
  const [prepared, setPrepared] = useState<any>(null);
  const [recipient, setRecipient] = useState<ResolvedRecipient | null>(null);
  const [recipientNeedsWallet, setRecipientNeedsWallet] =
    useState<ResolvedRecipient | null>(null);
  const [contacts, setContacts] = useState<TransferContact[]>([]);
  const [txHash, setTxHash] = useState('');
  const [confirmation, setConfirmation] = useState<any>(null);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadTransferContacts()
      .then(setContacts)
      .catch(() => undefined);
  }, []);

  const gasSponsorship = prepared ? readGasSponsorship(prepared) : null;
  const receiverAddress = truncateWalletAddress(prepared?.receiver?.walletAddress);
  const receiverFullName =
    recipient?.fullName || prepared?.receiver?.fullName || '';
  const receiverUsername =
    prepared?.receiver?.username || recipient?.username || username.trim().replace(/^@/, '');

  async function providerFor(address: string) {
    const expected = normalizeWalletAddress(address);
    const wallet = wallets.find(
      (candidate) => normalizeWalletAddress(candidate?.address) === expected,
    );
    if (!wallet) {
      throw new Error('A carteira vinculada à Nexa não está disponível neste dispositivo.');
    }
    if (typeof wallet.getProvider === 'function') return wallet.getProvider();
    if (typeof wallet.getEthereumProvider === 'function') {
      return wallet.getEthereumProvider();
    }
    throw new Error('A carteira deste dispositivo não expôs o provedor de assinatura.');
  }

  function resetRecipient() {
    setRecipientNeedsWallet(null);
    setUsername('');
    setPrepared(null);
    setConfirmation(null);
    setError('');
  }

  async function shareInvite() {
    if (!recipientNeedsWallet) return;
    try {
      await Share.share({
        message:
          `Oi! Quero te enviar USDC pela Nexa, mas você ainda precisa ativar a wallet no app. ` +
          `Abre a Nexa e ativa a wallet para receber — aí eu envio de novo, sem custo.`,
      });
    } catch {
      // Compartilhar é opcional; o usuário pode avisar por outro canal.
    }
  }

  async function toggleFavorite(contactUsername: string) {
    try {
      const updated = await toggleTransferContactFavorite(contactUsername);
      setContacts(updated);
    } catch {
      // Favorito é local e opcional; não bloqueia o envio.
    }
  }

  function pickContact(contact: TransferContact) {
    setUsername(`@${contact.username}`);
    setPrepared(null);
    setConfirmation(null);
    setRecipientNeedsWallet(null);
    setError('');
  }

  async function review() {
    setError('');
    setPrepared(null);
    setConfirmation(null);
    setTxHash('');
    setRecipient(null);
    setRecipientNeedsWallet(null);
    const amountUsdc = parseUsdc(amount);
    const receiverUsername = username.trim().replace(/^@/, '').toLowerCase();
    if (!receiverUsername) {
      setError('Informe o @username do destinatário.');
      return;
    }
    if (!(amountUsdc > 0)) {
      setError('Informe uma quantidade de USDC maior que zero.');
      return;
    }

    setWorking(true);
    let resolvedFullName: string | undefined;
    try {
      const session = await loadNexaSession();
      if (!session) throw new Error('Sua sessão Nexa expirou.');
      // Resolve o nome completo antes do prepare: a revisão mostra nome + @ +
      // endereço, e o erro de wallet não ativada já vem com o nome.
      try {
        const lookup = await lookupUserByUsername(session.accessToken, receiverUsername);
        const found = lookup?.user;
        if (!found) throw new Error('Usuário Nexa não encontrado. Confira o @username.');
        resolvedFullName = found.fullName || undefined;
        setRecipient({
          username: String(found.username || receiverUsername),
          fullName: resolvedFullName,
          handle: found.handle,
        });
      } catch (lookupError) {
        // Se a busca falhar, o prepare continua sendo a autoridade: ele falha
        // com o erro correto quando o usuário não existe.
        if (
          lookupError instanceof Error &&
          lookupError.message.includes('não encontrado')
        ) {
          throw lookupError;
        }
      }
      const response = await prepareDirectTransfer(
        session.accessToken,
        receiverUsername,
        amountUsdc,
      );
      if (response?.route !== 'ONCHAIN_DIRECT' || !response?.transactionRequest) {
        throw new Error('A transferência direta não está disponível para este destinatário.');
      }
      setPrepared(response);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught || '');
      if (message.includes('RECEIVER_WALLET_REQUIRED')) {
        setRecipientNeedsWallet({
          username: receiverUsername,
          fullName: resolvedFullName,
        });
      } else {
        setError(friendlyTransferError(caught, receiverUsername));
      }
    } finally {
      setWorking(false);
    }
  }

  async function verify(hash: string) {
    const session = await loadNexaSession();
    if (!session) throw new Error('Sua sessão Nexa expirou.');
    const result = await confirmDirectTransfer(
      session.accessToken,
      prepared.receiver.username,
      Number(prepared.amountUsdc),
      hash,
    );
    setConfirmation(result);
    if (result?.completed === true) {
      // Guarda o destinatário nos contatos (só no aparelho).
      recordTransferContact({
        username: String(
          result.receiver?.username || prepared.receiver?.username || username,
        ),
        fullName: recipient?.fullName || prepared.receiver?.fullName,
        walletAddress: prepared.receiver?.walletAddress,
      })
        .then(setContacts)
        .catch(() => undefined);
    }
    return result;
  }

  async function assertPolForGas(provider: any, address: string) {
    try {
      const balance = await provider.request({
        method: 'eth_getBalance',
        params: [address, 'latest'],
      });
      if (typeof balance === 'string' && BigInt(balance) === 0n) {
        throw new Error('NO_POL_FOR_GAS');
      }
    } catch (caught) {
      if (caught instanceof Error && caught.message === 'NO_POL_FOR_GAS') throw caught;
      // Não foi possível consultar o saldo de POL: deixa a wallet tentar e
      // mostra o erro dela com texto amigável.
    }
  }

  async function signAndSend() {
    if (!prepared?.transactionRequest) return;
    setError('');
    setWorking(true);
    try {
      const provider = await providerFor(prepared.sender.walletAddress);
      if (!readGasSponsorship(prepared).sponsored) {
        await assertPolForGas(provider, prepared.sender.walletAddress);
      }
      const hash = await sendPreparedWalletTransaction(
        provider,
        prepared.transactionRequest,
      );
      setTxHash(hash);
      await verify(hash);
    } catch (caught) {
      setError(friendlyTransferError(caught, prepared?.receiver?.username || username));
    } finally {
      setWorking(false);
    }
  }

  async function checkAgain() {
    if (!txHash) return;
    setError('');
    setWorking(true);
    try {
      await verify(txHash);
    } catch (caught) {
      setError(friendlyTransferError(caught, prepared?.receiver?.username || username));
    } finally {
      setWorking(false);
    }
  }

  async function favoriteRecipient() {
    if (!receiverUsername) return;
    try {
      const updated = await recordTransferContact({
        username: receiverUsername,
        fullName: receiverFullName || undefined,
        walletAddress: prepared?.receiver?.walletAddress,
        favorite: true,
      });
      setContacts(updated);
    } catch {
      // Favorito é local e opcional; não bloqueia o envio.
    }
  }

  const completed = confirmation?.completed === true;
  const isFavorite = contacts.some(
    (contact) => contact.username === receiverUsername && contact.favorite,
  );

  return (
    <Screen>
      <Brand />
      <Eyebrow>ENVIAR</Eyebrow>
      <Title>Enviar</Title>
      <Paragraph>
        Envie para outro usuário Nexa pelo @username ou abra as opções avançadas para enviar a uma wallet externa.
      </Paragraph>

      <View style={styles.destinationRow}>
        <View style={[styles.destinationCard, styles.destinationCardActive]}>
          <Text style={styles.destinationTitle}>Usuário Nexa</Text>
          <Text style={styles.destinationText}>Use @username. A Nexa localiza a wallet correta.</Text>
        </View>
        <Pressable
          style={styles.destinationCard}
          onPress={() =>
            router.push({
              pathname: '/legacy' as any,
              params: { open: 'custody' },
            } as any)
          }
        >
          <Text style={styles.destinationTitle}>Wallet externa</Text>
          <Text style={styles.destinationText}>Endereço 0x e rede compatível.</Text>
        </Pressable>
      </View>

      <Card>
        <Field
          label="Para quem?"
          value={username}
          onChangeText={(value) => {
            setUsername(value);
            setPrepared(null);
            setConfirmation(null);
          }}
          placeholder="@username"
          autoCapitalize="none"
        />
        <Field
          label="Quanto USDC?"
          value={amount}
          onChangeText={(value) => {
            setAmount(value);
            setPrepared(null);
            setConfirmation(null);
          }}
          keyboardType="decimal-pad"
          placeholder="Ex.: 1,00"
        />
        <ActionButton
          label="Revisar envio"
          onPress={review}
          loading={working && !prepared}
        />
      </Card>

      {contacts.length > 0 ? (
        <Card>
          <Text style={styles.kicker}>CONTATOS</Text>
          {contacts.map((contact) => (
            <View key={contact.username} style={styles.contactRow}>
              <Pressable
                style={styles.contactMain}
                onPress={() => pickContact(contact)}
              >
                <Text style={styles.contactName}>
                  {contact.fullName ? `${contact.fullName} · ` : ''}@{contact.username}
                </Text>
              </Pressable>
              <Pressable
                style={styles.starButton}
                onPress={() => toggleFavorite(contact.username)}
                accessibilityLabel={
                  contact.favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'
                }
              >
                <Text style={styles.star}>{contact.favorite ? '★' : '☆'}</Text>
              </Pressable>
            </View>
          ))}
          <Text style={styles.note}>
            Toque em um contato para preencher o @. A estrela marca favoritos — tudo fica só neste aparelho.
          </Text>
        </Card>
      ) : null}

      {recipientNeedsWallet ? (
        <Card style={styles.reviewCard}>
          <Text style={styles.kicker}>DESTINATÁRIO SEM WALLET</Text>
          <Text style={styles.value}>@{recipientNeedsWallet.username}</Text>
          <Text style={styles.note}>
            {recipientNeedsWallet.fullName
              ? `${recipientNeedsWallet.fullName} ainda precisa ativar a wallet da Nexa para receber USDC.`
              : 'Essa pessoa ainda precisa ativar a wallet da Nexa para receber USDC.'}
            {' '}A transferência não pode ser concluída agora — avise a pessoa para abrir a
            Nexa e ativar a wallet, aí você envia de novo, sem custo.
          </Text>
          <ActionButton label="Avisar no WhatsApp" onPress={shareInvite} />
          <ActionButton
            label="Escolher outro destinatário"
            variant="secondary"
            onPress={resetRecipient}
          />
        </Card>
      ) : null}

      {prepared ? (
        <Card style={styles.reviewCard}>
          <Text style={styles.kicker}>REVISÃO</Text>
          <Text style={styles.amount}>{formatUsdc(prepared.amountUsdc)}</Text>
          <Text style={styles.label}>Destinatário</Text>
          {receiverFullName ? (
            <Text style={styles.value}>{receiverFullName}</Text>
          ) : null}
          <Text style={styles.username}>@{receiverUsername}</Text>
          {receiverAddress ? (
            <Text style={styles.address}>Wallet {receiverAddress}</Text>
          ) : null}
          <Pressable onPress={favoriteRecipient} disabled={isFavorite}>
            <Text style={styles.favoriteAction}>
              {isFavorite ? '★ Favorito' : '☆ Adicionar aos favoritos'}
            </Text>
          </Pressable>
          <Text style={styles.label}>Gas</Text>
          <Text style={styles.value}>
            {gasSponsorship?.sponsored ? 'Gas por conta da Nexa' : 'Você paga o gas em POL'}
          </Text>
          <Text style={styles.note}>
            {gasSponsorship?.sponsored
              ? 'A Nexa cobre o gas desta transferência na rede Polygon. Você não paga nada pelo envio.'
              : 'O envio roda na rede Polygon e precisa de um pouco de POL na sua carteira para o gas. A transferência em USDC continua gratuita.'}
          </Text>
          <Text style={styles.note}>
            A Nexa já confirmou que a conta destinatária está apta a receber. O envio sai da sua própria wallet somente depois da sua autorização.
          </Text>
          <Text style={styles.warning}>
            Confira o nome, o @username e o valor antes de continuar. Operações confirmadas na blockchain podem ser irreversíveis.
          </Text>
          {!txHash ? (
            <ActionButton
              label="Confirmar envio"
              onPress={signAndSend}
              loading={working}
            />
          ) : null}
        </Card>
      ) : null}

      {txHash ? (
        <Card>
          <Badge tone={completed ? 'success' : 'warning'}>
            {completed ? 'ENVIO CONCLUÍDO' : 'CONFIRMANDO ENVIO'}
          </Badge>
          {completed ? (
            <Text style={styles.success}>
              {formatUsdc(confirmation.amountUsdc)} enviado para @{confirmation.receiver?.username}.
            </Text>
          ) : (
            <>
              <Text style={styles.note}>
                A operação já foi enviada. Não repita enquanto a Nexa confirma o resultado.
              </Text>
              <ActionButton
                label="Atualizar status"
                variant="secondary"
                onPress={checkAgain}
                loading={working}
              />
            </>
          )}
        </Card>
      ) : null}

      <Card>
        <Text style={styles.note}>
          Contas antigas da Nexa precisam ativar a wallet antes de receber transferências Wallet‑First.
        </Text>
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <ActionButton label="Voltar" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  reviewCard: { backgroundColor: colors.panel, borderColor: colors.borderStrong },
  destinationRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  destinationCard: {
    flex: 1,
    minHeight: 112,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.panel,
    padding: spacing.md,
  },
  destinationCardActive: {
    borderColor: colors.cyan,
    backgroundColor: colors.primarySoft,
  },
  destinationTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  destinationText: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 6 },
  kicker: { color: colors.cyan, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  amount: { color: colors.text, fontSize: 32, fontWeight: '900', marginTop: spacing.md },
  label: { color: colors.muted, fontSize: 12, marginTop: spacing.md },
  value: { color: colors.text, fontSize: 18, fontWeight: '800', marginTop: 4 },
  username: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 4 },
  address: { color: colors.muted, fontSize: 13, marginTop: 4 },
  favoriteAction: { color: colors.cyan, fontSize: 13, fontWeight: '700', marginTop: spacing.md },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
  },
  contactMain: { flex: 1 },
  contactName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  starButton: { paddingHorizontal: spacing.sm, paddingVertical: 4 },
  star: { color: colors.cyan, fontSize: 20 },
  note: { color: colors.muted, lineHeight: 20, marginVertical: spacing.md },
  warning: {
    color: colors.warning,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: spacing.md,
    backgroundColor: colors.warningSoft,
    borderRadius: 14,
    padding: spacing.md,
  },
  success: { color: colors.success, fontWeight: '800', marginTop: spacing.md },
  error: { color: colors.danger, fontWeight: '700', marginBottom: spacing.md },
});
