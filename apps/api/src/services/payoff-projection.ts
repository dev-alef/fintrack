/** Monthly cash-flow forecast. Money stays in integer cents until serialization. */
export type Period = { year: number; month: number }
type Config = Period & { balance: string | null }
type Expense = Period & { card_id: string; amount: string; paid: boolean | null }
export type PayoffSnapshot = {
  configs: Config[]
  cards: { id: string; name: string; created_year: number | null; created_month: number | null; due_day?: number | null }[]
  expenses: Expense[]
  fixed_bills: { id: string; amount: string; due_day?: number | null }[]
  bill_payments: (Period & { bill_id: string; paid: boolean | null })[]
}
const index = (p: Period) => p.year * 12 + p.month - 1
const period = (i: number): Period => ({ year: Math.floor(i / 12), month: i % 12 + 1 })
function cents(value: string): bigint {
  if (!/^-?\d+(\.\d{1,2})?$/.test(value)) throw new Error('Invalid monetary value')
  const [whole, fraction = ''] = value.replace('-', '').split('.')
  return (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))) * (value.startsWith('-') ? -1n : 1n)
}
function money(value: bigint) {
  const absolute = value < 0n ? -value : value
  return `${value < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`
}

export function projectCardPayoff(data: PayoffSnapshot, start: Period) {
  const grouped = new Map<number, { amount: bigint; invoice_count: number }>()
  for (const expense of data.expenses) {
    const amount = cents(expense.amount)
    if (expense.paid || amount <= 0n) continue
    const entry = grouped.get(index(expense)) ?? { amount: 0n, invoice_count: 0 }
    entry.amount += amount
    entry.invoice_count++
    grouped.set(index(expense), entry)
  }
  const months = [...grouped.entries()].sort(([a], [b]) => a - b).map(([i, entry]) => ({ ...period(i), amount: money(entry.amount), invoice_count: entry.invoice_count }))
  const last = months.at(-1)
  const end = last ? { year: last.year, month: last.month } : null
  const base = { start, end }
  if (!end) return { months, timeline: [], projection: { ...base, status: 'not_applicable' as const } }
  if (end.year > 2100) return { months, timeline: [], projection: { ...base, status: 'out_of_range' as const } }

  const groupedAll = new Map<number, { total: bigint; paid: bigint; open: bigint; invoice_count: number }>()
  for (const expense of data.expenses) {
    const i = index(expense)
    const entry = groupedAll.get(i) ?? { total: 0n, paid: 0n, open: 0n, invoice_count: 0 }
    const amount = cents(expense.amount)
    entry.total += amount
    if (expense.paid) entry.paid += amount
    else entry.open += amount
    entry.invoice_count++
    groupedAll.set(i, entry)

  }
  const timelineStart = index(start)
  const timelineEnd = Math.max(index(end), timelineStart)
  const timeline = Array.from({ length: timelineEnd - timelineStart + 1 }, (_, offset) => {
    const p = period(timelineStart + offset)
    const aggregate = groupedAll.get(index(p)) ?? { total: 0n, paid: 0n, open: 0n, invoice_count: 0 }
    return {
      ...p,
      total: money(aggregate.total),
      paid: money(aggregate.paid),
      open: money(aggregate.open),
      invoice_count: aggregate.invoice_count,
      missing_count: 0,
    }
  })
  if (months.some(p => index(p) < index(start))) return { months, timeline, projection: { ...base, status: 'past_due' as const } }
  const configs = new Map(data.configs.map(c => [index(c), c]))
  const currentBalance = configs.get(index(start))?.balance
  const missingBalance = currentBalance == null
  const cardExpenses = data.expenses.filter(e => !e.paid && index(e) >= timelineStart && index(e) <= timelineEnd)
    .reduce((sum, expense) => sum + cents(expense.amount), 0n)
  let fixedBills = 0n
  const paymentStatus = new Map(data.bill_payments.map(p => [`${index(p)}:${p.bill_id}`, Boolean(p.paid)]))
  for (let i = index(start); i <= index(end); i++) {
    for (const bill of data.fixed_bills) {
      if (!paymentStatus.get(`${i}:${bill.id}`)) fixedBills += cents(bill.amount)
    }
  }
  if (missingBalance) return { months, timeline, projection: { ...base, status: 'incomplete' as const, missingBalance, missingMonths: [] } }

  const balanceAtStart = cents(currentBalance!)
  return { months, timeline, projection: {
    ...base, status: 'ready' as const,
    current_balance: money(balanceAtStart), fixed_bills: money(fixedBills), card_expenses: money(cardExpenses),
    balance: money(balanceAtStart - fixedBills - cardExpenses),
  } }
}
