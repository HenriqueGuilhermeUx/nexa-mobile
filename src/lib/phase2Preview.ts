/**
 * Phase 2 UI contract v1 (isolated preview).
 * Server is authoritative for eligibility. Unknown, missing or malformed capabilities
 * are unavailable. This module never calls an API or initiates an operation.
 */
const record=(x:unknown):Record<string,unknown> =>
  typeof x==='object'&&x!==null&&!Array.isArray(x)?x as Record<string,unknown>:{};
export interface Phase2Capabilities {
  catalogAvailable:boolean;
  purchaseAvailable:boolean;
  earnFeeVerified:boolean;
  earnNewDepositsAvailable:boolean;
  cardIssuanceAvailable:boolean;
}
export function parsePhase2Capabilities(raw:unknown):Phase2Capabilities {
  const v=record(raw);
  const gift=record(v.giftCards),earn=record(v.earn),card=record(v.virtualCard);
  const current=v.schemaVersion===1;
  const catalogAvailable=current&&gift.catalogAvailable===true;
  return {
    catalogAvailable,purchaseAvailable:catalogAvailable&&gift.purchaseAvailable===true,
    earnFeeVerified:current&&earn.feeVerified===true,
    earnNewDepositsAvailable:current&&earn.feeVerified===true&&earn.newDepositsAvailable===true,
    cardIssuanceAvailable:current&&card.issuanceAvailable===true,
  };
}
export interface CatalogPreviewItem {
  productId:string;productName:string;brand:string;
  denominationCents:number[];
}
const present=(s:unknown):s is string=>typeof s==='string'&&s.trim().length>0&&s.length<=200;
const brlCents=(v:unknown):number|null=>{
  if(typeof v!=='number'||!Number.isFinite(v)||v<=0||
    Math.abs(v*100-Math.round(v*100))>=1e-7||!Number.isSafeInteger(Math.round(v*100)))return null;
  return Math.round(v*100);
};
/** Parse only server-filtered BRL sandbox fixed catalog. No discounts are shown to users. */
export function parsePhase2Catalog(raw:unknown):CatalogPreviewItem[] {
  if(!Array.isArray(raw))return [];
  const items:CatalogPreviewItem[]=[],ids=new Set<string>();
  for(const entry of raw){
    const p=record(entry);
    if(!present(p.productId)||!present(p.productName)||!present(p.brand)||
       p.currency!=='BRL'||!Array.isArray(p.fixedDenominationsBrl)||p.fixedDenominationsBrl.length===0)continue;
    const denominations=p.fixedDenominationsBrl.map(brlCents);
    if(denominations.some(d=>d===null))continue;
    if(ids.has(p.productId))return []; // reject inconsistent duplicate response
    ids.add(p.productId);
    items.push({productId:p.productId,productName:p.productName,brand:p.brand,
      denominationCents:[...new Set(denominations.filter((d):d is number=>d!==null))].sort((a,b)=>a-b)});
  }
  return items;
}
export function giftOrderStatusLabel(raw:unknown):string {
  switch(raw){
    case 'created':case 'debit_inflight':case 'paid':case 'supplier_inflight':return 'Em processamento';
    case 'payment_uncertain':case 'supplier_uncertain':case 'refund_uncertain':return 'Em verificação — não repita a compra';
    case 'delivery_ready':return 'Aguardando entrega';
    case 'delivered':return 'Entregue';
    case 'refund_ready':case 'refund_inflight':return 'Estorno em processamento';
    case 'refunded':return 'Estornado';
    case 'cancelled':return 'Cancelado';
    default:return 'Status indisponível';
  }
}
export function verifiedYieldShare(capabilities:Phase2Capabilities,feeBps:unknown):number|null{
  if(!capabilities.earnFeeVerified||typeof feeBps!=='number'||!Number.isInteger(feeBps)||feeBps<0||feeBps>5000)return null;
  return feeBps/100;
}
