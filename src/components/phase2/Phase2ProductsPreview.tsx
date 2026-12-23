import { useMemo,useState } from 'react';
import { Pressable,StyleSheet,Text,View } from 'react-native';
import { Badge,Card,Eyebrow,Paragraph,Title } from '@/components/ui';
import { colors,spacing } from '@/theme';
import {
  parsePhase2Capabilities,parsePhase2Catalog,verifiedYieldShare,giftOrderStatusLabel,
} from '@/lib/phase2Preview';

interface Props {
  /** Internal QA/operator preview only; do not pass from a client-generated flag. */
  capabilities:unknown;
  catalog:unknown;
  verifiedProviderFeeBps?:unknown;
  orderStatus?:unknown;
}
const money=(cents:number)=> (cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});

/**
 * Reusable preview, intentionally NOT registered as an Expo Router route or mounted
 * in the legacy home. No API, PAN, purchase button, wallet actions or new deposits.
 * Mount only in a separately reviewed internal QA navigation after backend contract is ready.
 */
export function Phase2ProductsPreview(props:Props) {
  const c=parsePhase2Capabilities(props.capabilities);
  const items=useMemo(()=>parsePhase2Catalog(props.catalog),[props.catalog]);
  const [selection,setSelection]=useState<{id:string;cents:number}|null>(null);
  const selected=items.find(p=>p.productId===selection?.id&&
    selection!==null&&p.denominationCents.includes(selection.cents));
  const fee=verifiedYieldShare(c,props.verifiedProviderFeeBps);
  return (
    <View style={styles.container}>
      <Eyebrow>HOMOLOGAÇÃO INTERNA</Eyebrow>
      <Title>Loja Nexa</Title>
      <Paragraph>Catálogo em reais. Nenhum valor será debitado nesta prévia.</Paragraph>
      {c.catalogAvailable && items.length>0 ? items.map(p=>(
        <Card key={p.productId}>
          <Text style={styles.heading}>{p.productName}</Text>
          <Text style={styles.muted}>{p.brand}</Text>
          <View style={styles.options}>
            {p.denominationCents.map(cents=>{
              const chosen=selection?.id===p.productId&&selection?.cents===cents;
              return <Pressable key={cents} accessibilityRole="button"
                accessibilityLabel={'Selecionar '+p.productName+' '+money(cents)}
                accessibilityState={{selected:chosen}}
                onPress={()=>setSelection({id:p.productId,cents})}
                style={[styles.option,chosen&&styles.selected]}>
                <Text style={styles.heading}>{money(cents)}</Text>
              </Pressable>;
            })}
          </View>
        </Card>
      )) : <Card><Badge tone="warning">Catálogo indisponível</Badge>
        <Paragraph>Os produtos só aparecem depois da confirmação do fornecedor.</Paragraph></Card>}
      {c.catalogAvailable&&selected&&selection ? <Card>
        <Text style={styles.heading}>{selected.productName}</Text>
        <Paragraph>Valor de face: {money(selection.cents)}. O preço final e a disponibilidade precisam ser confirmados pelo servidor.</Paragraph>
        <Badge tone="warning">Compra desabilitada na prévia</Badge>
      </Card>:null}
      {props.orderStatus!==undefined ? <Card>
        <Text style={styles.heading}>Pedido</Text>
        <Paragraph>{giftOrderStatusLabel(props.orderStatus)}</Paragraph>
      </Card>:null}
      <Title>Rewards</Title>
      <Card>
        <Text style={styles.heading}>Rendimento variável</Text>
        <Paragraph>O rendimento não é garantido. As operações existentes seguem no Rewards atual.</Paragraph>
        <Paragraph>{fee===null?'Divisão de receita ainda não verificada.':
          'Parcela da Nexa confirmada: '+fee.toLocaleString('pt-BR')+'% do rendimento, não do saldo aplicado.'}</Paragraph>
        <Badge tone="info">Sem novas movimentações nesta prévia</Badge>
      </Card>
      <Title>Cartão virtual</Title>
      <Card>
        <Text style={styles.heading}>Cartão de débito virtual</Text>
        <Paragraph>Disponibilidade, rede, custo e verificação de identidade dependem da aprovação do emissor.</Paragraph>
        <Badge tone="warning">Emissão desabilitada na prévia</Badge>
      </Card>
    </View>
  );
}
const styles=StyleSheet.create({
  container:{gap:spacing.md},
  heading:{fontSize:16,fontWeight:'700',color:colors.text},
  muted:{fontSize:14,color:colors.muted},
  options:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
  option:{minHeight:48,justifyContent:'center',paddingHorizontal:spacing.md,borderWidth:1,borderColor:colors.muted,borderRadius:12},
  selected:{borderColor:colors.text,backgroundColor:colors.background},
});
