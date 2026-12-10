export const CARD_DETAILS_EVENT = 'ck:card-details'

/** Ask the card details popup to open for a card instance (optionally with live numbers). */
export function openCardDetails(inst, values) {
  window.dispatchEvent(new CustomEvent(CARD_DETAILS_EVENT, { detail: { inst, values } }))
}
