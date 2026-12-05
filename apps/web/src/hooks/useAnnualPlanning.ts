import { useState } from 'react'
import { useIsMutating, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import api from '@/services/api'
import type { CartaoDoAno, LinhaDoAno } from '@/components/planejamento-anual'
import { forecastCash } from '@/lib/cash-forecast'

type MonthDraft = { receita?: string; saldo?: string; cartoes?: Record<string, string> }
type YearDraft = Record<number, MonthDraft>
type ForecastYear = { year: number; linhas: LinhaDoAno[]; cartoes: CartaoDoAno[] }
type ForecastStart = { year: number; month: number; priorYears: ForecastYear[] }
type Config = { estimated_income: string | null; balance: string | null }
type MonthPayload = { month: number; estimated_income?: number | null; balance?: number | null; cards?: { cardId: string; amount: number }[] }
const monthName = (month: number) => new Date(2031, month - 1).toLocaleDateString('pt-BR', { month: 'long' })
const inputValue = (value: string | number | null | undefined) => value == null ? '' : String(Number(value))
// A request outlives a route unmount. Keep its lock with the QueryClient so
// navigating away and back cannot issue an overlapping write for the user.
const writes = new WeakMap<QueryClient, Set<string>>()

function toPayload(draft: YearDraft): MonthPayload[] {
  const amount = (value: string, label: string, negative = false) => {
    if (!value.trim() || !Number.isFinite(Number(value)) || (!negative && Number(value) < 0)) {
      throw new Error(`Confira ${label}. Informe um valor válido; use 0 quando não houver valor.`)
    }
    return Number(value)
  }
  return Object.entries(draft).map(([key, row]) => {
    const month = Number(key)
    return {
      month,
      ...(row.receita !== undefined && { estimated_income: row.receita === '' ? null : amount(row.receita, `a receita de ${monthName(month)}`) }),
      ...(row.saldo !== undefined && { balance: row.saldo === '' ? null : amount(row.saldo, `o saldo de ${monthName(month)}`, true) }),
      ...(row.cartoes && { cards: Object.entries(row.cartoes).map(([cardId, value]) => ({ cardId, amount: amount(value || '0', `a fatura de ${monthName(month)}`) })) }),
    }
  })
}

/** One draft for the monthly fields and annual table, retained separately for each year. */
export function useAnnualPlanning({ userId, ano, mesAtual, config, linhas, cartoes, fixedBills, openFixedBills, forecastStart }: {
  userId: string; ano: number; mesAtual: number; config?: Config | null; linhas: LinhaDoAno[]; cartoes: CartaoDoAno[]; fixedBills: number; openFixedBills: number; forecastStart?: ForecastStart
}) {
  const qc = useQueryClient()
  const [drafts, setDrafts] = useState<Record<number, YearDraft>>({})
  const [savedYear, setSavedYear] = useState<number | null>(null)
  const writeKey = ['planningWrite', userId]
  const activeWrites = useIsMutating({ mutationKey: writeKey })
  function acquireWrite() {
    const users = writes.get(qc) ?? new Set<string>()
    if (users.has(userId)) return false
    users.add(userId);writes.set(qc, users);return true
  }
  function releaseWrite() { writes.get(qc)?.delete(userId) }
  const draft = drafts[ano] ?? {}

  function edit(update: (current: YearDraft) => YearDraft) {
    setSavedYear(null)
    if (!save.isPending) save.reset()
    setDrafts(current => ({ ...current, [ano]: update(current[ano] ?? {}) }))
  }
  function editaReceita(month: number, value: string) {
    edit(current => {
      const next = { ...current }
      for (let m = month; m <= 12; m++) next[m] = { ...next[m], receita: value }
      return next
    })
  }
  function editaSaldo(month: number, value: string) {
    edit(current => ({ ...current, [month]: { ...current[month], saldo: value } }))
  }
  function editaCartao(month: number, cardId: string, value: string) {
    edit(current => ({ ...current, [month]: { ...current[month], cartoes: { ...current[month]?.cartoes, [cardId]: value } } }))
  }
  function confirmaFatura(year: number, month: number, cardId: string, amount: number, submittedDraft: string | undefined) {
    // Publish the acknowledged value before removing its draft. Keep typing
    // that happened after submission, and never edit the newly selected year.
    qc.setQueryData<CartaoDoAno[]>(['annual', userId, year], current => current?.map(card => {
      if (card.id !== cardId) return card
      const previous = card.monthly_breakdown?.find(row => row.month === month)
      return { ...card, monthly_breakdown: [...(card.monthly_breakdown ?? []).filter(row => row.month !== month), { ...previous, month, amount: String(amount) }] }
    }))
    setDrafts(current => {
      const rows = { ...current[year] }, row = { ...rows[month] }, values = { ...row.cartoes }
      if (values[cardId] !== submittedDraft) return current
      delete values[cardId]
      if (Object.keys(values).length) row.cartoes = values
      else delete row.cartoes
      if (Object.keys(row).length) rows[month] = row
      else delete rows[month]
      return { ...current, [year]: rows }
    })
  }
  function valorAtual(month: number) {
    const row = linhas.find(line => line.month === month)
    const income = month === mesAtual ? config?.estimated_income ?? row?.estimated_income : row?.estimated_income
    return {
      receita: draft[month]?.receita ?? inputValue(income),
      saldo: draft[month]?.saldo ?? inputValue(month === mesAtual ? config?.balance : row?.balance),
      cartoes: Object.fromEntries(cartoes.map(card => [card.id, draft[month]?.cartoes?.[card.id] ?? inputValue(card.monthly_breakdown?.find(b => b.month === month)?.amount ?? 0)])),
    }
  }
  function repetirParaBaixo(month: number) {
    const source = valorAtual(month)
    const filledInvoices = Object.fromEntries(cartoes.flatMap(card => {
      const value = draft[month]?.cartoes?.[card.id] ?? card.monthly_breakdown?.find(row => row.month === month)?.amount
      return value == null ? [] : [[card.id, String(value || '0')]]
    }))
    edit(current => {
      const next = { ...current }
      for (let m = month + 1; m <= 12; m++) {
        next[m] = { ...next[m], receita: source.receita,
          cartoes: { ...next[m]?.cartoes, ...filledInvoices } }
      }
      return next
    })
  }
  function removeCard(cardId: string) {
    setDrafts(current => Object.fromEntries(Object.entries(current).map(([year, rows]) => [year,
      Object.fromEntries(Object.entries(rows).flatMap(([month, values]) => {
        const row = { ...values }, cards = { ...values.cartoes }
        delete cards[cardId]
        if (Object.keys(cards).length) row.cartoes = cards
        else delete row.cartoes
        return Object.keys(row).length ? [[month, row]] : []
      })),
    ])))
  }

  const save = useMutation({
    mutationKey: writeKey,
    mutationFn: async ({ year, snapshot }: { year: number; snapshot: YearDraft }) => {
      const meses = toPayload(snapshot)
      await api.post('/finance/planejamento', { year, meses })
      return meses
    },
    onSuccess: async (meses, { year, snapshot }) => {
      // Publish the acknowledged values before refetching so slow/offline reads
      // cannot make successfully saved edits appear to revert.
      const previousAnnual = qc.getQueryData<LinhaDoAno[]>(['annualSummary', userId, year])
      qc.setQueryData<LinhaDoAno[]>(['annualSummary', userId, year], current => {
        if (!current) return current
        const next = [...current]
        for (const row of meses) {
          const index = next.findIndex(item => item.month === row.month)
          const previous = next[index] ?? { month: row.month, estimated_income: null, total_fixed_bills: String(fixedBills), total_card_expenses: '0' }
          const merged = { ...previous,
            ...(row.estimated_income !== undefined && { estimated_income: row.estimated_income == null ? null : String(row.estimated_income) }),
            ...(row.balance !== undefined && { balance: row.balance == null ? null : String(row.balance) }),
          }
          if (index < 0) next.push(merged)
          else next[index] = merged
        }
        return next.sort((a, b) => a.month - b.month)
      })
      for (const row of meses) {
        const previous = previousAnnual?.find(item => item.month === row.month)
        qc.setQueryData<Config>(['config', userId, row.month, year], current => ({
          estimated_income: current ? current.estimated_income : previous?.estimated_income ?? null,
          balance: current ? current.balance : previous?.balance ?? null,
          ...current,
          ...(row.estimated_income !== undefined && { estimated_income: row.estimated_income == null ? null : String(row.estimated_income) }),
          ...(row.balance !== undefined && { balance: row.balance == null ? null : String(row.balance) }),
        }))
      }
      qc.setQueryData<CartaoDoAno[]>(['annual', userId, year], current => current?.map(card => {
        const breakdown = [...(card.monthly_breakdown ?? [])]
        for (const row of meses) {
          const updated = row.cards?.find(item => item.cardId === card.id)
          if (!updated) continue
          const index = breakdown.findIndex(item => item.month === row.month)
          const value = { ...breakdown[index], month: row.month, amount: String(updated.amount) }
          if (index < 0) breakdown.push(value)
          else breakdown[index] = value
        }
        return { ...card, monthly_breakdown: breakdown }
      }))
      await Promise.all(['annualSummary', 'annual', 'config', 'expenses', 'cardPayoff', 'threeMonthForecast'].map(key =>
        qc.invalidateQueries({ queryKey: [key, userId] }),
      ))
      setDrafts(current => {
        const remaining = { ...current[year] }
        for (const [month, sent] of Object.entries(snapshot)) {
          const m = Number(month), row = { ...remaining[m] }
          if (row.receita === sent.receita) delete row.receita
          if (row.saldo === sent.saldo) delete row.saldo
          const cards = { ...row.cartoes }
          for (const [id, value] of Object.entries(sent.cartoes ?? {})) if (cards[id] === value) delete cards[id]
          if (Object.keys(cards).length) row.cartoes = cards
          else delete row.cartoes
          if (Object.keys(row).length) remaining[m] = row
          else delete remaining[m]
        }
        return { ...current, [year]: remaining }
      })
      setSavedYear(year)
      if (invoiceSave.isError && invoiceSave.variables?.year === year && meses.some(row => row.month === invoiceSave.variables?.month && row.cards?.some(card => card.cardId === invoiceSave.variables?.cardId))) invoiceSave.reset()
    },
    onSettled: releaseWrite,
  })

  const invoiceSave = useMutation({
    mutationKey: writeKey,
    mutationFn: async ({ year, month, cardId, value }: { year: number; month: number; cardId: string; value: string }) => {
      const row = toPayload({ [month]: { cartoes: { [cardId]: value } } })[0]
      const amount = row.cards![0].amount
      await api.post('/finance/cards/expenses', { year, month, cardId, amount })
      return amount
    },
    onSuccess: async (amount, { year, month, cardId, value }) => {
      confirmaFatura(year, month, cardId, amount, value)
      await Promise.all(['annualSummary', 'annual', 'expenses', 'cardPayoff', 'threeMonthForecast'].map(key => qc.invalidateQueries({ queryKey: [key, userId] })))
    },
    onSettled: releaseWrite,
  })

  const start = forecastStart ?? { year: ano, month: mesAtual, priorYears: [] }
  const years = [...start.priorYears, { year: ano, linhas, cartoes }]
  const startRow = years[0]?.linhas.find(row => row.month === start.month)
  const base = start.year === ano && start.month === mesAtual
    ? valorAtual(mesAtual).saldo
    : drafts[start.year]?.[start.month]?.saldo ?? inputValue(startRow?.balance)
  let carry = base === '' ? null : Number(base)
  const missing: { year: number; month: number; field: string }[] = []
  let visibleMonths: ReturnType<typeof forecastCash>['months'] = []

  for (const { year, linhas: summary, cartoes: cards } of years) {
    const inputs = Array.from({ length: 12 }, (_, i) => {
      const month = i + 1
      const savedRow = summary.find(row => row.month === month)
      const monthDraft = drafts[year]?.[month]
      const income = year === ano ? valorAtual(month).receita : monthDraft?.receita ?? inputValue(savedRow?.estimated_income)
      const invoices = cards.reduce((sum, card) => {
        const saved = card.monthly_breakdown?.find(row => row.month === month)
        if (saved?.paid) return sum
        const amount = monthDraft?.cartoes?.[card.id] ?? saved?.amount ?? 0
        return sum + Math.round(Number(amount) * 100)
      }, 0) / 100
      return {
        month, income: income === '' ? null : Number(income),
        fixedBills: year === ano && month === mesAtual ? openFixedBills
          : savedRow?.open_fixed_bills == null ? null : Number(savedRow.open_fixed_bills),
        invoices,
      }
    })
    const forecast = forecastCash(carry, year === start.year ? start.month : 1, inputs, { includeStartIncome: year > start.year })
    carry = forecast.balance
    missing.push(...forecast.months.flatMap(row => row.missing.map(field => ({ year, month: row.month, field }))))
    if (year === ano) visibleMonths = forecast.months.filter(row => row.month >= mesAtual)
  }
  const previsao = {
    currentBalance: base === '' ? null : Number(base),
    start, missing, months: visibleMonths, balance: carry,
  }

  return {
    valorAtual, editaReceita, editaSaldo, editaCartao, repetirParaBaixo, removeCard, previsao, confirmaFatura,
    faturaEmRascunho: (month: number, cardId: string) => draft[month]?.cartoes?.[cardId],
    editado: (month: number) => draft[month] !== undefined,
    mexeu: Object.keys(draft).length > 0,
    salvo: savedYear === ano,
    salvando: activeWrites > 0 || save.isPending || invoiceSave.isPending,
    erro: save.isError && save.variables?.year === ano
      ? save.error instanceof Error && !('isAxiosError' in save.error) ? save.error.message : 'Não foi possível confirmar o salvamento. Suas alterações continuam aqui; tente aplicar novamente.'
      : invoiceSave.isError && invoiceSave.variables?.year === ano ? 'Não foi possível salvar a fatura. O valor continua no rascunho; use Aplicar alterações para tentar novamente.' : null,
    aplicar: () => { if (acquireWrite()) save.mutate({ year: ano, snapshot: draft }) },
    salvarFatura: (month: number, cardId: string, value: string) => {
      if (acquireWrite()) invoiceSave.mutate({ year: ano, month, cardId, value })
    },
  }
}

export type AnnualPlanning = ReturnType<typeof useAnnualPlanning>
