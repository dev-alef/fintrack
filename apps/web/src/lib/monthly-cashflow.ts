type Amount = string | number | null | undefined
type Payment = { amount: Amount; paid?: boolean | null }

const cents = (amount: Amount) => {
  const value = Number(amount ?? 0)
  return Number.isFinite(value) ? Math.round(value * 100) : 0
}
const totalCents = (items: Payment[]) => items.reduce((sum, item) => sum + cents(item.amount), 0)

/** The current balance already includes received income and completed payments. */
export function calculateMonthlyCashflow({
  currentBalance,
  fixedBills,
  cardInvoices,
}: {
  currentBalance: Amount
  fixedBills: Payment[]
  cardInvoices: Payment[]
}) {
  const currentBalanceCents = cents(currentBalance)
  const fixedBillsCents = totalCents(fixedBills)
  const cardInvoicesCents = totalCents(cardInvoices)
  const openFixedBillsCents = totalCents(fixedBills.filter(item => !item.paid))
  const openCardInvoicesCents = totalCents(cardInvoices.filter(item => !item.paid))
  const toAmount = (value: number) => value / 100

  return {
    fixedBills: toAmount(fixedBillsCents),
    cardInvoices: toAmount(cardInvoicesCents),
    openFixedBills: toAmount(openFixedBillsCents),
    openCardInvoices: toAmount(openCardInvoicesCents),
    monthEndBalance: toAmount(currentBalanceCents - openFixedBillsCents - openCardInvoicesCents),
  }
}
