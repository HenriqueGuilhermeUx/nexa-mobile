import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Badge, Card, Eyebrow, Paragraph, Title } from '@/components/ui';
import { colors, spacing } from '@/theme';
import {
  parsePhase2Capabilities, parsePhase2Catalog, verifiedYieldShare, giftOrderStatusLabel,
} from '@/lib/phase2Preview';
import type { Phase2Section } from '@/lib/phase2Qa';

interface Props {
  /** Internal preview. Real capabilities must come from the authenticated server. */
  capabilities: unknown;
  catalog: unknown;
  verifiedProviderFeeBps?: unknown;
  orderStatus?: unknown;
  section?: Phase2Section;
  /** Only the dev-gated launcher may pass synthetic fixtures. */
  illustrative?: boolean;
}
const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', {style:'currency',currency:'BRL'});

const qaStates = [
  { value: 'supplier_inflight', label: 'Processando' },
  { value: 'supplier_uncertain', label: 'Em verificação' },
  { value: 'delivered', label: 'Entregue' },
  { value: 'refunded', label: 'Estornado' },
] as const;

/** Display-only product previews; no API, PAN, purchase button or wallet actions. */
export function Phase2ProductsPreview(props: Props) {
  const c = parsePhase2Capabilities(props.capabilities);
  const items = useMemo(() => parsePhase2Catalog(props.catalog), [props.catalog]);
  const [selection, setSelection] = useState<{id:string;cents:number} | null>(null);
  const [simulatedStatus, setSimulatedStatus] = useState<string | null>(null);
  const selected = items.find(p => p.productId === selection?.id &&
    selection !== null && p.denominationCents.includes(selection.cents));
  const fee = verifiedYieldShare(c, props.verifiedProviderFeeBps);
  const show = (section: Phase2Section) => props.section === undefined || props.section === section;
  const orderStatus = props.illustrative === true ? simulatedStatus ?? props.orderStatus : props.orderStatus;
  return (
    <View style={styles.container}>
      <Eyebrow>{props.illustrative === true ? 'SIMULAÇÃO SEM VALOR REAL' : 'HOMOLOGAÇÃO INTERNA'}</Eyebrow>
      {show('giftCards') ? <>
        <Title>Loja Nexa</Title>
        <Paragraph>{props.illustrative === true
          ? 'Produtos e valores fictícios, para testar a experiência de compra. Nenhum valor será debitado.'
          : 'Catálogo em reais. Nenhum valor será debitado nesta prévia.'}</Paragraph>
        {c.catalogAvailable && items.length > 0 ? items.map(p => (
          <Card key={p.productId}>
            <Text style={styles.heading}>{p.productName}</Text>
            <Text style={styles.muted}>{p.brand}</Text>
            <View style={styles.options}>
              {p.denominationCents.map(cents => {
                const chosen = selection?.id === p.productId && selection?.cents === cents;
                return <Pressable key={cents} accessibilityRole="button"
                  accessibilityLabel={'Selecionar ' + p.productName + ' ' + money(cents)}
                  accessibilityState={{selected:chosen}}
                  onPress={() => { setSelection({id:p.productId,cents}); setSimulatedStatus(null); }}
                  style={[styles.option,chosen && styles.selected]}>
                  <Text style={styles.heading}>{money(cents)}</Text>
                </Pressable>;
              })}
            </View>
          </Card>
        )) : <Card>
          <Badge tone="warning">Catálogo indisponível</Badge>
          <Paragraph>Os produtos só aparecem depois da confirmação do fornecedor.</Paragraph>
        </Card>}
        {c.catalogAvailable && selected && selection ? <Card>
          <Text style={styles.heading}>{selected.productName}</Text>
          <Paragraph>Valor de face: {money(selection.cents)}. O preço final e a disponibilidade precisam ser confirmados pelo servidor.</Paragraph>
          <Badge tone="warning">Compra desabilitada na prévia</Badge>
          {props.illustrative === true && simulatedStatus === null ? (
            <ActionButton label="Simular acompanhamento do pedido" variant="secondary"
              onPress={() => setSimulatedStatus('supplier_inflight')} />
          ) : null}
        </Card> : null}
        {orderStatus != null ? <Card>
          <Text style={styles.heading}>{props.illustrative === true ? 'Pedido fictício' : 'Pedido'}</Text>
          <Paragraph>{giftOrderStatusLabel(orderStatus)}</Paragraph>
          {props.illustrative === true ? <>
            <Text style={styles.muted}>Testar as situações de acompanhamento:</Text>
            <View style={styles.options}>
              {qaStates.map(s => (
                <Pressable key={s.value} accessibilityRole="button"
                  accessibilityState={{selected:simulatedStatus === s.value}}
                  accessibilityLabel={'Simular status ' + s.label}
                  onPress={() => setSimulatedStatus(s.value)}
                  style={[styles.option,simulatedStatus === s.value && styles.selected]}>
                  <Text style={styles.heading}>{s.label}</Text>
                </Pressable>
              ))}
            </View>
            <Paragraph>Mesmo em “Entregue”, nenhum código real foi emitido.</Paragraph>
          </> : null}
        </Card> : null}
      </> : null}
      {show('earn') ? <>
        <Title>Nexa Rewards</Title>
        <Card>
          <Text style={styles.heading}>Rendimento variável em USDC</Text>
          <Paragraph>O rendimento não é garantido. As operações e resgates existentes continuam no Rewards atual, sem criar outra carteira.</Paragraph>
          <Paragraph>{fee === null ? 'A divisão de receita ainda precisa ser confirmada no painel do provedor.' :
            'Parcela da Nexa confirmada: ' + fee.toLocaleString('pt-BR') + '% do rendimento, não do saldo aplicado.'}</Paragraph>
          <Badge tone="info">Sem novas movimentações nesta prévia</Badge>
        </Card>
      </> : null}
      {show('virtualCard') ? <>
        <Title>Cartão virtual</Title>
        <Card>
          <View style={styles.cardPlaceholder}>
            <Text style={styles.heading}>Nexa</Text>
            <Text style={styles.cardLabel}>Cartão virtual</Text>
            <Text style={styles.muted}>Nenhum cartão emitido</Text>
          </View>
          <Paragraph>Disponibilidade, rede de pagamento, custo e verificação de identidade dependem da aprovação do emissor.</Paragraph>
          <Badge tone="warning">Emissão desabilitada na prévia</Badge>
        </Card>
      </> : null}
    </View>
  );
}
const styles = StyleSheet.create({
  container:{gap:spacing.md},
  heading:{fontSize:16,fontWeight:'700',color:colors.text},
  muted:{fontSize:14,color:colors.muted},
  options:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
  option:{minHeight:48,justifyContent:'center',paddingHorizontal:spacing.md,borderWidth:1,borderColor:colors.muted,borderRadius:12},
  selected:{borderColor:colors.cyan,backgroundColor:colors.background},
  cardPlaceholder:{minHeight:152,borderRadius:16,padding:spacing.lg,gap:spacing.sm,borderWidth:1,borderColor:colors.borderStrong,backgroundColor:colors.background,justifyContent:'space-between'},
  cardLabel:{fontSize:20,fontWeight:'800',color:colors.text},
});
