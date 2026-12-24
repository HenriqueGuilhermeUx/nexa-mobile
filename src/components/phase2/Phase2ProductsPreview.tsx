import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Badge, Card, Eyebrow, Paragraph, Title } from '@/components/ui';
import { colors, spacing } from '@/theme';
import {
  parsePhase2Capabilities, parsePhase2Catalog, verifiedYieldShare, giftOrderStatusLabel,
} from '@/lib/phase2Preview';
import { advanceGiftQa, giftQaNextObservations, giftQaQuoteMessage, isGiftQaTerminal, newGiftQaJourney, type GiftQaOrder } from '@/lib/phase2GiftQa';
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

const qaObservationLabel:Record<GiftQaOrder,string> = {
  debit_inflight:'Pagamento em processamento', payment_uncertain:'Pagamento em verificação',
  paid:'Pagamento confirmado', supplier_inflight:'Pedido enviado', supplier_uncertain:'Fornecedor em verificação',
  delivery_ready:'Código pronto', delivered:'Entrega confirmada', refund_ready:'Ausência de pedido e cobrança confirmada',
  refund_inflight:'Estorno em processamento', refund_uncertain:'Estorno em verificação',
  refunded:'Estorno confirmado', cancelled:'Ausência de débito confirmada',
};

/** Display-only product previews; no API, PAN, purchase button or wallet actions. */
export function Phase2ProductsPreview(props: Props) {
  const c = parsePhase2Capabilities(props.capabilities);
  const items = useMemo(() => parsePhase2Catalog(props.catalog), [props.catalog]);
  const [selection, setSelection] = useState<{id:string;cents:number} | null>(null);
  const [journey,setJourney] = useState(newGiftQaJourney);
  const selected = items.find(p => p.productId === selection?.id &&
    selection !== null && p.denominationCents.includes(selection.cents));
  const fee = verifiedYieldShare(c, props.verifiedProviderFeeBps);
  const show = (section: Phase2Section) => props.section === undefined || props.section === section;
  const orderStatus = props.illustrative === true ? journey.order ?? props.orderStatus : props.orderStatus;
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
                  disabled={props.illustrative === true && journey.order !== null}
                  accessibilityState={{selected:chosen,disabled:props.illustrative === true && journey.order !== null}}
                  onPress={() => { if (props.illustrative === true && journey.order !== null) return;
                    setSelection({id:p.productId,cents}); setJourney(s => advanceGiftQa(s,{type:'select'})); }}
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
          {props.illustrative === true && journey.order === null ? <>
            <Paragraph>{giftQaQuoteMessage(journey.quote)}</Paragraph>
            <View style={styles.options}>
              {([
                ['ready','Cotação fictícia válida'],['expired','Cotação vencida'],
                ['insufficient_balance','Saldo insuficiente'],['supplier_unavailable','Fornecedor indisponível'],
              ] as const).map(([outcome,label]) => (
                <Pressable key={outcome} accessibilityRole="button"
                  accessibilityState={{selected:journey.quote===outcome}}
                  onPress={()=>setJourney(s=>advanceGiftQa(s,{type:'quote',outcome}))}
                  style={[styles.option,journey.quote===outcome&&styles.selected]}>
                  <Text style={styles.heading}>{label}</Text>
                </Pressable>
              ))}
            </View>
            {journey.quote==='ready' ? <>
              <Paragraph>Total fictício: {money(selection.cents)}. Taxas e saldo reais não consultados.</Paragraph>
              <ActionButton label="Simular acompanhamento (sem débito)" variant="secondary"
                onPress={()=>setJourney(s=>advanceGiftQa(s,{type:'start_simulation'}))} />
            </> : null}
          </> : null}
        </Card> : null}
        {orderStatus != null ? <Card>
          <Text style={styles.heading}>{props.illustrative === true ? 'Pedido fictício' : 'Pedido'}</Text>
          <Paragraph>{giftOrderStatusLabel(orderStatus)}</Paragraph>
          {props.illustrative === true && journey.order !== null ? <>
            <Text style={styles.muted}>Estado simulado: {qaObservationLabel[journey.order]}</Text>
            {!isGiftQaTerminal(journey) ? <Text style={styles.muted}>Observe o próximo estado possível:</Text> : null}
            <View style={styles.options}>
              {giftQaNextObservations(journey).map(status => (
                <Pressable key={status} accessibilityRole="button"
                  accessibilityLabel={'Simular observação: '+qaObservationLabel[status]}
                  onPress={()=>setJourney(s=>advanceGiftQa(s,{type:'observe',status}))}
                  style={styles.option}>
                  <Text style={styles.heading}>{qaObservationLabel[status]}</Text>
                </Pressable>
              ))}
            </View>
            {isGiftQaTerminal(journey) ? <ActionButton label="Encerrar simulação" variant="secondary"
              onPress={()=>{setJourney(s=>advanceGiftQa(s,{type:'reset_terminal'}));setSelection(null);}} /> : null}
            <Paragraph>Nenhum pedido real, código, débito ou estorno foi executado.</Paragraph>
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
