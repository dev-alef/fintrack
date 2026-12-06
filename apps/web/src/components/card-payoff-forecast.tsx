import { useQuery } from '@tanstack/react-query'
import { LoadingState } from '@/components/loading-state'
import { CalendarCheck } from 'lucide-react'
import api from '@/services/api'
import { Button } from '@/components/ui/button'

type Period = { month: number; year: number }
interface PayoffMonth extends Period { amount: string; invoice_count: number }
interface PayoffResponse {
  months: PayoffMonth[]
  timeline: (Period & { total: string; missing_count: number })[]
}
const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const label = (p: Period) => `${months[p.month - 1]} de ${p.year}`
const monthIndex = (p: Period) => p.year * 12 + p.month - 1
const fmt = (value: string | number) => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export function CardPayoffForecast({ userId }: { userId: string }) {
  const now = new Date()
  const month = now.getMonth() + 1, year = now.getFullYear()
  const query = useQuery({ queryKey: ['cardPayoff', userId, year, month], enabled: !!userId, queryFn: () => api.get<PayoffResponse>(`/finance/cards/payoff/projection?month=${month}&year=${year}`).then(response => response.data) })
  const entries = query.data?.months ?? []
  const timeline = query.data?.timeline ?? []
  const last = entries.at(-1)
  const currentMonth = monthIndex({ year, month })
  const totalInvoices = entries.reduce((sum, entry) => sum + entry.invoice_count, 0)
  const total = entries.reduce((sum, entry) => sum + Math.round(Number(entry.amount) * 100), 0) / 100
  const onlyOlder = last && monthIndex(last) < currentMonth

  return <section className="space-y-3 min-w-0" aria-labelledby="card-payoff-title">
    <h3 id="card-payoff-title" className="flex items-center gap-2 text-sm font-semibold text-text"><CalendarCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> Previsão de quitação dos cartões</h3>
    <p className="text-xs text-muted">Todos os cartões e anos cadastrados, independentemente do mês selecionado no Dashboard.</p>
    {query.isPending ? <LoadingState variant="inline" title="Calculando previsão…" /> : query.isError ? (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-danger">
        Não foi possível carregar a previsão.
        <Button size="sm" variant="outline" onClick={() => query.refetch()}>Tentar novamente</Button>
      </div>
    ) : !last ? <p className="text-sm text-muted">Nenhuma fatura em aberto cadastrada.</p> : <>
      <p className="text-xl font-bold text-primary">{onlyOlder ? 'Regularize as faturas pendentes' : label(last)}</p>
      <p className="text-sm text-muted">{fmt(total)} em {totalInvoices} {totalInvoices === 1 ? 'fatura em aberto' : 'faturas em aberto'}.</p>
      <p className="text-xs text-muted">{onlyOlder ? 'Só há faturas de meses anteriores em aberto.' : 'Pelas faturas cadastradas, esse é o último mês com valor a quitar, se você pagar todas elas.'}</p>
      {timeline.length > 0 && <div className="space-y-2">
        <h4 className="text-sm font-semibold text-text">Faturas mensais dos cartões</h4>
        <ol className="grid grid-cols-[repeat(auto-fit,minmax(125px,1fr))] gap-2">
          {timeline.map(period => <li key={`${period.year}-${period.month}`} className="min-w-0 rounded-lg border border-border bg-surface px-3 py-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
              <span className="text-xs text-muted">{months[period.month - 1].slice(0, 3)} {period.year}</span>
              <span className="text-sm font-semibold tabular-nums text-text">{fmt(period.total)}</span>
            </div>
            {period.missing_count > 0 && <p className="mt-1 text-xs text-warning">Falta fatura de {period.missing_count} {period.missing_count === 1 ? 'cartão' : 'cartões'}</p>}
          </li>)}
        </ol>
      </div>}
    </>}
    <p className="text-xs text-muted">Inclua todas as parcelas futuras no Planejamento do ano. Novas compras alteram a previsão.</p>
    <a href="#annual-planning" className="inline-block text-xs text-primary underline underline-offset-2">Ir para o planejamento</a>
  </section>
}
