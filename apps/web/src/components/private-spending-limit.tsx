import { useState, type FormEvent } from "react"
import { ShieldCheck } from "lucide-react"
import api from "@/services/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Month = {
  year: number
  month: number
  income: string | null
  fixed_bills: string
  card_expenses: string
  balance: string | null
  spending_limit: string | null
  funding_gap: string | null
  missing: { year: number; month: number; fields: string[] }[]
}

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const fmt = (value: string) => money.format(Number(value))
const monthLabel = ({ year, month }: Pick<Month, "year" | "month">) =>
  new Date(year, month - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })

export function PrivateSpendingLimit() {
  const [income, setIncome] = useState("")
  const [months, setMonths] = useState<Month[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const last = months.at(-1)

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError("")
    setMonths([])
    try {
      const { data } = await api.post<{ months: Month[] }>("/finance/forecast/spending-limit", {
        ...(income !== "" && { remaining_income: income }),
      })
      setMonths(data.months)
    } catch {
      setError("Não foi possível calcular. Tente novamente.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <details className="rounded-lg border border-border bg-bg px-3 py-2 text-sm">
      <summary className="cursor-pointer font-semibold text-link">Calcular quanto posso gastar</summary>
      <div className="mt-3 space-y-3">
        <p className="flex items-start gap-2 text-xs text-muted">
          <ShieldCheck className="size-4 shrink-0 text-income" aria-hidden="true" />
          A Provisão faz este cálculo sem enviar seus valores financeiros ao Gemini.
        </p>
        <form onSubmit={calculate} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-56">
            <label htmlFor="spending-remaining-income" className="mb-1 block text-xs text-text">
              Receita que ainda vou receber neste mês (opcional)
            </label>
            <Input id="spending-remaining-income" type="number" inputMode="decimal" min="0" max="999999999999.99"
              step="0.01" value={income} disabled={loading} placeholder="R$ 0,00"
              onChange={event => { setIncome(event.target.value); setMonths([]) }} />
          </div>
          <Button type="submit" disabled={loading}>{loading ? "Calculando…" : "Calcular limite"}</Button>
        </form>
        <p className="text-xs text-muted">
          Informe apenas o que ainda falta receber. Nos meses seguintes, entram as receitas estimadas salvas. O cálculo reserva as contas e faturas em aberto antes de contar a receita de cada mês.
        </p>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        {last && (
          <div className="space-y-2 border-t border-border pt-3" aria-live="polite">
            <h4 className="text-xs font-semibold text-text">Quanto você pode gastar hoje</h4>
            {last.spending_limit == null ? (
              <p className="text-sm font-semibold text-warning">Preencha o planejamento para calcular o limite dos seis meses.</p>
            ) : (
              <p className="text-xl font-bold text-text">
                {fmt(last.spending_limit)} <span className="text-xs font-normal text-muted">até {monthLabel(last)}</span>
              </p>
            )}
            {last.funding_gap != null && Number(last.funding_gap) > 0 && (
              <p className="text-xs text-warning">Pode faltar até {fmt(last.funding_gap)} antes do recebimento da receita no período.</p>
            )}
            {last.missing.length > 0 && (
              <ul className="space-y-1 text-xs text-muted">
                {last.missing.map(item => (
                  <li key={`${item.year}-${item.month}`}>{monthLabel(item)} · {item.fields.join(", ")}</li>
                ))}
              </ul>
            )}
            <dl className="divide-y divide-border rounded-md border border-border bg-surface px-3 text-xs">
              {months.map(row => (
                <div className="flex items-center justify-between gap-3 py-2" key={`${row.year}-${row.month}`}>
                  <dt>Até {monthLabel(row)}</dt>
                  <dd className="text-right font-semibold tabular-nums">{row.spending_limit == null ? "Incompleto" : fmt(row.spending_limit)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-muted">Os limites são alternativas para um gasto feito hoje, considerando os compromissos cadastrados em cada período.</p>
          </div>
        )}
      </div>
    </details>
  )
}
