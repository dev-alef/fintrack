import type { AnnualPlanning } from '@/hooks/useAnnualPlanning'
import { cn } from '@/lib/utils'

const monthName = (month: number) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, month - 1, 1))

export function YearCashForecast({ forecast, year, formata }: { forecast: AnnualPlanning['previsao']; year: number; formata: (value: number) => string }) {
  const december = forecast.months.find(month => month.month === 12)
  if (!december) return null

  const missing = forecast.missing.map(({ month, year, field }) => `${monthName(month)} de ${year}: ${field}`)
  if (forecast.currentBalance == null) missing.unshift(`Saldo Atual de ${monthName(forecast.start.month)} de ${forecast.start.year}`)
  const balanceText = (value: number | null) => value == null ? 'Planejamento incompleto' : formata(value)
  const balanceTone = (value: number | null) => value == null ? 'text-muted' : value < 0 ? 'text-expense' : 'text-income'

  return (
    <section aria-labelledby="year-cash-title" data-tour="forecast">
      <h3 id="year-cash-title" className="font-semibold text-text">Sobra prevista até dezembro</h3>
      <p className="mt-1 text-sm text-muted">A previsão parte do Saldo Atual e desconta contas e faturas em aberto. Nos meses futuros, soma a receita estimada ao saldo previsto anterior.</p>

      <div className="my-4 rounded-xl border border-primary/40 bg-surface p-4 sm:p-5">
        <p className="text-sm font-semibold text-text">Saldo previsto em dezembro de {year}</p>
        <p className={cn('mt-1 break-words text-3xl font-bold tabular-nums sm:text-4xl', balanceTone(december.balance))}>
          {balanceText(december.balance)}
        </p>
        {missing.length > 0 && <p className="mt-2 text-xs text-muted">Preencha: {missing.join(' · ')}.</p>}
      </div>

      {forecast.months.length > 1 && (
        <ol aria-label="Saldo previsto por mês" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2">
          {forecast.months.filter(month => month.month !== 12).map(month => (
            <li key={month.month} className="min-w-0 rounded-lg border border-border bg-surface p-3">
              <p className="text-sm text-muted first-letter:uppercase">{monthName(month.month)} de {year}</p>
              <p className={cn('mt-1 break-words font-semibold tabular-nums', balanceTone(month.balance))}>{balanceText(month.balance)}</p>
            </li>
          ))}
        </ol>
      )}
      <details className="mt-3 text-xs text-muted">
        <summary className="cursor-pointer">Ver cálculo por mês</summary>
        <dl className="mt-2 space-y-2">
          <div>
            <dt>Saldo Atual de {monthName(forecast.start.month)} de {forecast.start.year}</dt>
            <dd>{forecast.currentBalance == null ? 'Não informado' : formata(forecast.currentBalance)}</dd>
          </div>
          {forecast.months.map(month => (
            <div key={month.month}>
              <dt className="font-medium first-letter:uppercase">{monthName(month.month)}</dt>
              <dd>
                {month.income == null ? 'Receita não informada' : `Receita na previsão: ${formata(month.income)}`}
                {' · '}
                {month.fixedBills == null || month.invoices == null
                  ? 'Despesas não informadas'
                  : `Contas: ${formata(month.fixedBills)} · Faturas: ${formata(month.invoices)}`}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  )
}
