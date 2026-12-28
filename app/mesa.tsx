import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, Paragraph, Screen, Title } from '@/components/ui';
import { ApiError, nexaApi, type MesaRequest } from '@/lib/api';
import { loadNexaSession } from '@/lib/session';
import { colors, spacing } from '@/theme';

const ASSETS = ['USDC', 'BTC', 'ETH', 'PAXG'] as const;
const SIDES = [{ value: 'buy', label: 'Comprar' }, { value: 'sell', label: 'Vender' }] as const;
const decimal = (s: string) => s.trim().replace(',', '.');

export default function NexaMesa() {
  const [asset, setAsset] = useState<MesaRequest['asset']>('USDC');
  const [side, setSide] = useState<MesaRequest['side']>('buy');
  const [quantity, setQuantity] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('Verificando disponibilidade…');
  const [items, setItems] = useState<MesaRequest[]>([]);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const inFlight = useRef(false);
  const q = decimal(quantity);
  const valid = /^\d{1,12}(?:\.\d{1,8})?$/.test(q) && Number(q) > 0;
  useEffect(() => {
    let live = true;
    async function check() {
      try {
        const session = await loadNexaSession();
        if (!session) { if (live) setMessage('Entre na sua conta para consultar a Mesa.'); return; }
        const result = await nexaApi.mesaRequests(session.accessToken);
        if (live && Array.isArray(result.items)) {
          setItems(result.items); setReady(true); setMessage('');
        } else if (live) setMessage('Mesa indisponível no momento.');
      } catch { if (live) setMessage('Mesa indisponível no momento.'); }
    }
    void check();
    return () => { live = false; };
  }, []);
  async function submit() {
    if (!ready || !valid || inFlight.current) return;
    inFlight.current = true; setBusy(true); setMessage('');
    try {
      const session = await loadNexaSession();
      if (!session) { setReady(false); setMessage('Entre na sua conta para continuar.'); return; }
      const payload = JSON.stringify({ asset, side, quantity: q });
      if (attempt.current?.payload !== payload) attempt.current = { payload, key: randomUUID() };
      const item = await nexaApi.requestMesaQuote(session.accessToken, { asset, side, quantity: q, idempotencyKey: attempt.current.key });
      if (!item?.id || item.status !== 'pending_review') throw new Error('unverified_confirmation');
      setItems((prior) => [item, ...prior.filter((row) => row.id !== item.id)]);
      attempt.current = null; setQuantity(''); setMessage('Pedido registrado para análise. Nenhuma ordem foi enviada.');
    } catch (error) {
      if (error instanceof ApiError && [401, 403, 404, 503].includes(error.status)) setReady(false);
      setMessage('Não foi possível confirmar o pedido. Nenhuma compra ou venda foi executada.');
    } finally { inFlight.current = false; setBusy(false); }
  }
  return <Screen>
    <Title>Nexa Mesa</Title>
    <Paragraph>Pedido de cotação para revisão. Não reserva preço nem movimenta saldo.</Paragraph>
    {ready && <Card>
      <View style={styles.row}>{ASSETS.map((item) => <Pressable accessibilityRole="button" accessibilityState={{ selected: item === asset }} disabled={busy} key={item} style={[styles.button, item === asset && styles.selected]} onPress={() => setAsset(item)}><Text style={styles.text}>{item}</Text></Pressable>)}</View>
      <View style={styles.row}>{SIDES.map((item) => <Pressable accessibilityRole="button" accessibilityState={{ selected: item.value === side }} disabled={busy} key={item.value} style={[styles.button, item.value === side && styles.selected]} onPress={() => setSide(item.value)}><Text style={styles.text}>{item.label}</Text></Pressable>)}</View>
      <TextInput accessibilityLabel="Quantidade do ativo" editable={!busy} keyboardType="decimal-pad" placeholder="Quantidade" placeholderTextColor={colors.text} maxLength={21} style={styles.button} value={quantity} onChangeText={setQuantity} />
      <Pressable accessibilityRole="button" disabled={busy || !valid} onPress={() => void submit()} style={[styles.button, (!valid || busy) && styles.dim]}><Text style={styles.text}>{busy ? 'Registrando…' : 'Solicitar cotação'}</Text></Pressable>
    </Card>}
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.text}>{message}</Text>}
    {ready && <Card>
      <Text style={styles.text}>Meus pedidos</Text>
      {items.length === 0 ? <Paragraph>Nenhum pedido registrado.</Paragraph> : items.map((item) => <Paragraph key={item.id}>{item.side === 'buy' ? 'Compra' : 'Venda'} · {item.quantity} {item.asset} · {item.status === 'pending_review' ? 'A revisar' : 'Consulte a Mesa'}</Paragraph>)}
    </Card>}
  </Screen>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  text: { color: colors.text },
  button: { borderWidth: 1, borderColor: colors.text, borderRadius: 8, padding: 10, marginVertical: 4, color: colors.text },
  selected: { borderWidth: 2 },
  dim: { opacity: 0.5 },
});
