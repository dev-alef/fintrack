import type { PayoffSnapshot, Period } from './payoff-projection'

export type ForecastSnapshot = Omit<PayoffSnapshot, 'configs'> & {
  configs: (Period & { balance: string | null; estimated_income: string | null })[]
}
const key = (p: Period) => p.year * 12 + p.month - 1
const period = (i: number): Period => ({ year: Math.floor(i / 12), month: i % 12 + 1 })
const cents = (v: string) => {
  if (!/^-?\d+(\.\d{1,2})?$/.test(v)) throw new Error('Invalid money')
  const [whole, fraction = ''] = v.replace('-', '').split('.')
  return (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))) * (v.startsWith('-') ? -1n : 1n)
}
const money = (v: bigint) => `${v < 0n ? '-' : ''}${(v < 0n ? -v : v) / 100n}.${String((v < 0n ? -v : v) % 100n).padStart(2, '0')}`

/** Anchor once in the current balance; future manual balances never accumulate. */
function projectMonths(data: ForecastSnapshot, start: Period, monthsAhead: number, remainingIncome = '0') {
  const base = data.configs.find(c => key(c) === key(start))?.balance
  let balance: bigint | null = base == null ? null : cents(base)
  const missing: { year: number; month: number; fields: string[] }[] = []
  const paidBills = new Set(data.bill_payments.filter(p => p.paid).map(p => `${key(p)}:${p.bill_id}`))
  const months = []
  for (let offset = 0; offset <= monthsAhead; offset++) {
    const p = period(key(start) + offset)
    const config = data.configs.find(c => key(c) === key(p))
    const expenses = data.expenses.filter(e => key(e) === key(p))
    const fields: string[] = []
    if (offset === 0 && base == null) fields.push('Saldo Atual')
    if (offset > 0 && config?.estimated_income == null) fields.push('Receita estimada')
    if (fields.length) { missing.push({ ...p, fields }); balance = null }
    const invoices = expenses.filter(e => !e.paid).reduce((s, e) => s + cents(e.amount), 0n)
    const fixed = data.fixed_bills.filter(b => !paidBills.has(`${key(p)}:${b.id}`)).reduce((s, b) => s + cents(b.amount), 0n)
    const income = offset === 0 ? cents(remainingIncome) : config?.estimated_income == null ? null : cents(config.estimated_income)
    const opening = balance
    if (balance !== null && income !== null) balance += income - fixed - invoices
    months.push({ ...p, opening_balance: opening == null ? null : money(opening), income: offset === 0 ? money(cents(remainingIncome)) : config?.estimated_income ?? null,
      fixed_bills: money(fixed), card_expenses: money(invoices), balance: balance == null ? null : money(balance),
      missing: missing.map(m => ({ ...m, fields: [...m.fields] })) })
  }
  return { start, current_balance: base ?? null, months }
}

export function projectThreeMonths(data: ForecastSnapshot, start: Period) {
  const result = projectMonths(data, start, 3)
  return { ...result, months: result.months.slice(1) }
}

/** Reserve each month's commitments before counting income with an unknown receipt date. */
export function projectSpendingLimit(data: ForecastSnapshot, start: Period, remainingIncome = '0') {
  const result = projectMonths(data, start, 5, remainingIncome)
  const beforeIncome = result.months.map(row => row.opening_balance == null
    ? null : cents(row.opening_balance) - cents(row.fixed_bills) - cents(row.card_expenses))
  const limit = (value: bigint | null) => value == null ? null : money(value < 0n ? 0n : value)
  let minimum: bigint | null = result.current_balance == null ? null : cents(result.current_balance)
  const months = result.months.map((row, i) => {
    const before = beforeIncome[i]
    if (before == null || row.balance == null) minimum = null
    else if (minimum != null && before < minimum) minimum = before
    return {
      ...row,
      spending_limit: limit(minimum),
      funding_gap: minimum == null ? null : money(minimum < 0n ? -minimum : 0n),
      month_end_spending_limit: null as string | null,
    }
  })

  // A purchase at month end reduces every later balance. Keep enough cash
  // for the lowest point after the purchase, before each future receipt.
  const lastBalance = months.at(-1)?.balance
  let futureMinimum = lastBalance == null ? null : cents(lastBalance)
  for (let i = months.length - 1; i >= 0 && futureMinimum != null; i--) {
    const row = months[i]
    const before = beforeIncome[i]
    if (row.balance == null || before == null) break
    const closing = cents(row.balance)
    if (closing < futureMinimum) futureMinimum = closing
    row.month_end_spending_limit = limit(futureMinimum)
    if (before < futureMinimum) futureMinimum = before
  }
  return { start, months }
}
