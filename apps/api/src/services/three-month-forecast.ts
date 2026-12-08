import type { PayoffSnapshot, Period } from './payoff-projection'

export type ForecastSnapshot = Omit<PayoffSnapshot, 'configs'> & {
  salary_day?: number | null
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
    const expenses = data.expenses.filter(e => key(e) === key(p) && !e.paid)
    const bills = data.fixed_bills.filter(b => !paidBills.has(`${key(p)}:${b.id}`))
    const fields: string[] = []
    if (offset === 0 && base == null) fields.push('Saldo Atual')
    if (offset > 0 && config?.estimated_income == null) fields.push('Receita estimada')
    if (fields.length) { missing.push({ ...p, fields }); balance = null }
    const invoices = expenses.reduce((s, e) => s + cents(e.amount), 0n)
    const fixed = bills.reduce((s, b) => s + cents(b.amount), 0n)
    const income = offset === 0 ? cents(remainingIncome) : config?.estimated_income == null ? null : cents(config.estimated_income)
    const opening = balance
    if (balance !== null && income !== null) balance += income - fixed - invoices
    const row = {
      ...p, opening_balance: opening == null ? null : money(opening),
      income: offset === 0 ? money(income!) : config?.estimated_income ?? null,
      fixed_bills: money(fixed), card_expenses: money(invoices), balance: balance == null ? null : money(balance),
      missing: missing.map(m => ({ ...m, fields: [...m.fields] })),
    }
    months.push({ row, opening, balance, bills, expenses, income })

  }
  return { start, current_balance: base ?? null, months }
}

export function projectThreeMonths(data: ForecastSnapshot, start: Period) {
  const result = projectMonths(data, start, 3)
  return { ...result, months: result.months.slice(1).map(({ row }) => row) }
}

type Timing = { day?: number; salaryDay?: number | null; remainingIncomeDay?: number }
type ProjectedMonth = ReturnType<typeof projectMonths>['months'][number]
type DailyAmounts = { fixed_bills: bigint; card_expenses: bigint; income: bigint }

function dailyCashFlow(month: ProjectedMonth, firstDay: number, receiptDay?: number | null, daysOfCards?: Map<string, number | null | undefined>) {
  const { row, bills, expenses, income } = month
  const lastDay = new Date(Date.UTC(row.year, row.month, 0)).getUTCDate()
  const entries = new Map<number, DailyAmounts>()
  function add(day: number, field: keyof DailyAmounts, amount: bigint) {
    if (amount === 0n) return
    const effectiveDay = Math.max(firstDay, Math.min(lastDay, day))
    const entry = entries.get(effectiveDay) ?? { fixed_bills: 0n, card_expenses: 0n, income: 0n }
    entry[field] += amount
    entries.set(effectiveDay, entry)
  }
  for (const bill of bills) add(bill.due_day ?? firstDay, 'fixed_bills', cents(bill.amount))
  for (const expense of expenses) add(daysOfCards?.get(expense.card_id) ?? firstDay, 'card_expenses', cents(expense.amount))
  if (income != null) {
    const receipt = Math.min(lastDay, receiptDay ?? lastDay)
    add(receipt >= firstDay ? receipt : lastDay, 'income', income)
  }

  let running = month.opening
  let minimum = running
  const days = [...entries.entries()].sort(([a], [b]) => a - b).map(([day, amounts]) => {
    if (running != null) {
      // Without hours, payments on the same day take priority.
      running -= amounts.fixed_bills + amounts.card_expenses
      if (minimum == null || running < minimum) minimum = running
    }
    const beforeReceipt = running
    if (running != null) running += amounts.income
    const date = `${row.year}-${String(row.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    return {
      date,
      fixed_bills: money(amounts.fixed_bills), card_expenses: money(amounts.card_expenses), income: money(amounts.income),
      balance_before_receipt: beforeReceipt == null ? null : money(beforeReceipt),
      balance: running == null ? null : money(running),
    }
  })
  return { days, minimum }
}

/** The lowest dated balance sets the limit for an extra purchase. */
export function projectSpendingLimit(data: ForecastSnapshot, start: Period, remainingIncome = '0', timing: Timing = {}) {
  const result = projectMonths(data, start, 5, remainingIncome)
  const dueDays = new Map(data.cards.map(card => [card.id, card.due_day]))
  const flow = result.months.map((month, i) => dailyCashFlow(
    month,
    i === 0 ? timing.day ?? 1 : 1,
    i === 0 ? timing.remainingIncomeDay ?? timing.salaryDay : timing.salaryDay,
    dueDays,
  ))
  const limit = (value: bigint | null) => value == null ? null : money(value < 0n ? 0n : value)
  let minimum: bigint | null = result.current_balance == null ? null : cents(result.current_balance)
  const months = result.months.map(({ row }, i) => {
    const trough = flow[i].minimum
    if (trough == null || row.balance == null) minimum = null
    else if (minimum != null && trough < minimum) minimum = trough
    return {
      ...row,
      days: flow[i].days,
      spending_limit: limit(minimum),
      funding_gap: minimum == null ? null : money(minimum < 0n ? -minimum : 0n),
      month_end_spending_limit: null as string | null,
    }
  })

  // A purchase at month end reduces every later balance, including the
  // lowest point of each later month before or after the scheduled receipt.
  const lastBalance = result.months.at(-1)?.balance
  let futureMinimum = lastBalance ?? null
  for (let i = months.length - 1; i >= 0 && futureMinimum != null; i--) {
    const closing = result.months[i].balance
    const trough = flow[i].minimum
    if (closing == null || trough == null) break
    if (closing < futureMinimum) futureMinimum = closing
    months[i].month_end_spending_limit = limit(futureMinimum)
    if (trough < futureMinimum) futureMinimum = trough
  }
  return { start, salary_day: timing.salaryDay ?? null, months }
}
