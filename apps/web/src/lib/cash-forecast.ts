/** fixedBills/invoices contain only unpaid commitments, including future prepayments. */
export type CashMonth = { month: number; income: number | null; fixedBills: number | null; invoices: number | null }
export function forecastCash(currentBalance: number | null, startMonth: number, months: CashMonth[], { includeStartIncome = false } = {}) {
  let balance = currentBalance == null ? null : Math.round(currentBalance * 100)
  const projected = months.filter(m => m.month >= startMonth).sort((a,b) => a.month-b.month).map(m => {
    const openingBalance = balance === null ? null : balance / 100
    const income = m.month === startMonth && !includeStartIncome ? 0 : m.income
    const missing = [income == null ? 'receita estimada' : '', m.fixedBills == null ? 'contas fixas em aberto' : '', m.invoices == null ? 'faturas' : ''].filter(Boolean)
    const flow = missing.length ? null : Math.round(income! * 100) - Math.round(m.fixedBills! * 100) - Math.round(m.invoices! * 100)
    balance = balance == null || flow == null ? null : balance + flow
    return {...m, income, openingBalance, missing, flow: flow == null ? null : flow / 100, balance: balance == null ? null : balance / 100}
  })
  return {currentBalance, months: projected, balance: projected.at(-1)?.balance ?? null}
}
