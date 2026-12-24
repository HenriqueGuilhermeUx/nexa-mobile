/** Synthetic local QA only. No API, wallet, identity, clock or real payment.
 * Backend #431 remains authoritative for the actual intent state machine.
 */
export type GiftQaQuote = 'not_requested' | 'ready' | 'expired' | 'insufficient_balance' | 'supplier_unavailable';
export type GiftQaOrder = 'debit_inflight' | 'payment_uncertain' | 'paid' | 'supplier_inflight' |
  'supplier_uncertain' | 'delivery_ready' | 'delivered' | 'refund_ready' |
  'refund_inflight' | 'refund_uncertain' | 'refunded' | 'cancelled';
export type GiftQaJourney = { quote:GiftQaQuote; order:GiftQaOrder|null };
export const newGiftQaJourney = ():GiftQaJourney => ({quote:'not_requested',order:null});
export type GiftQaAction = {type:'select'} | {type:'quote';outcome:Exclude<GiftQaQuote,'not_requested'>}
  | {type:'start_simulation'} | {type:'observe';status:GiftQaOrder} | {type:'reset_terminal'};

/** Synthetic observations, not commands. Uncertainty is only resolved by observing a confirmed outcome. */
const transitions:Record<GiftQaOrder, readonly GiftQaOrder[]> = {
  debit_inflight:['payment_uncertain','paid','cancelled'],
  payment_uncertain:['paid','cancelled'],
  paid:['supplier_inflight'],
  supplier_inflight:['supplier_uncertain','delivery_ready','refund_ready'],
  supplier_uncertain:['delivery_ready','refund_ready'],
  delivery_ready:['delivered'],
  delivered:[],
  refund_ready:['refund_inflight'],
  refund_inflight:['refund_uncertain','refunded'],
  refund_uncertain:['refunded'],
  refunded:[],
  cancelled:[],
};
export const isGiftQaTerminal = (s:GiftQaJourney) =>
  s.order==='delivered'||s.order==='refunded'||s.order==='cancelled';
export const giftQaNextObservations = (s:GiftQaJourney):readonly GiftQaOrder[] =>
  s.order===null?[]:transitions[s.order];
export function advanceGiftQa(s:GiftQaJourney,a:GiftQaAction):GiftQaJourney {
  switch(a.type){
    case 'select':return s.order===null?newGiftQaJourney():s;
    case 'quote':return s.order===null?{quote:a.outcome,order:null}:s;
    case 'start_simulation':return s.order===null&&s.quote==='ready'?{...s,order:'debit_inflight'}:s;
    case 'observe':return s.order!==null&&giftQaNextObservations(s).includes(a.status)?{...s,order:a.status}:s;
    case 'reset_terminal':return isGiftQaTerminal(s)?newGiftQaJourney():s;
  }
}
export function giftQaQuoteMessage(q:GiftQaQuote):string {
  switch(q){
    case 'not_requested':return 'Simule a consulta de preço antes de acompanhar um pedido.';
    case 'ready':return 'Cotação fictícia confirmada. Nenhum saldo real será consultado.';
    case 'expired':return 'Cotação vencida. Consulte um preço novo antes de continuar.';
    case 'insufficient_balance':return 'Saldo em reais insuficiente na simulação. Nenhum débito foi feito.';
    case 'supplier_unavailable':return 'Fornecedor indisponível na simulação. Nenhum débito foi feito.';
  }
}
