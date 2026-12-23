/**
 * Local UI QA gate only. This is not a customer eligibility/authorization check.
 * Release bundles always disable the preview, even with the env set.
 */
export function phase2QaEnabled(input: {
  development: unknown;
  optIn: unknown;
  financialExecution: unknown;
}): boolean {
  return input.development === true && input.optIn === 'true' &&
    input.financialExecution === false;
}

export type Phase2Section = 'giftCards' | 'earn' | 'virtualCard';
/** UI-only synthetic fixtures. No merchant affiliation, network, user PII or codes. */
export const PHASE2_QA_CAPABILITIES = {
  schemaVersion: 1,
  giftCards: { catalogAvailable: true, purchaseAvailable: false },
  earn: { feeVerified: false, newDepositsAvailable: false },
  virtualCard: { issuanceAvailable: false },
} as const;
export const PHASE2_QA_CATALOG = [
  { productId: 'qa-grocery', productName: 'Mercearia demonstrativa', brand: 'Produto fictício', currency: 'BRL', fixedDenominationsBrl: [25, 50, 100] },
  { productId: 'qa-food', productName: 'Alimentação demonstrativa', brand: 'Produto fictício', currency: 'BRL', fixedDenominationsBrl: [20, 50] },
  { productId: 'qa-mobility', productName: 'Mobilidade demonstrativa', brand: 'Produto fictício', currency: 'BRL', fixedDenominationsBrl: [25, 50] },
  { productId: 'qa-entertainment', productName: 'Entretenimento demonstrativo', brand: 'Produto fictício', currency: 'BRL', fixedDenominationsBrl: [30, 60] },
] as const;
