/** Egyptian pound is the default currency of the single medical center. */
export function currencyLabel(currencyCode: string): string {
  return currencyCode === 'EGP' ? 'ج.م' : currencyCode
}

/** Formats minor units with the currency label used across the center UI. */
export function formatMoney(minor: number, currencyCode: string): string {
  const amount = new Intl.NumberFormat('en-US').format(minor / 100)
  return `${amount} ${currencyLabel(currencyCode)}`
}
