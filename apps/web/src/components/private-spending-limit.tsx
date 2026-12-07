import { useState, type FormEvent } from "react"
import { ShieldCheck } from "lucide-react"
import api from "@/services/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type Month = {
  year: number
  month: number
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
          Informe apenas o que ainda falta receber neste mês. Para os meses seguintes, a Provisão usa as receitas estimadas salvas no planejamento.
        </p>
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
        {last && (
          <div className="space-y-2 border-t border-border pt-3" aria-live="polite">
            <h4 className="text-sm font-semibold text-text">Sobra prevista mês a mês</h4>
            <p className="text-xs text-muted">Saldo anterior + receita do mês − contas e faturas em aberto.</p>
            <dl className="divide-y divide-border rounded-md border border-border bg-surface px-3 text-xs">
              {months.map(row => {
                const deficit = row.balance != null && Number(row.balance) < 0
                const value = row.balance == null ? "Incompleto"
                  : deficit ? `Faltam ${money.format(-Number(row.balance))}` : fmt(row.balance)
                return (
                  <div className="flex items-center justify-between gap-3 py-2" key={`${row.year}-${row.month}`}>
                    <dt className="first-letter:uppercase">{monthLabel(row)}</dt>
                    <dd className={`text-right font-semibold tabular-nums ${deficit ? "text-expense" : ""}`}>{value}</dd>
                  </div>
                )
              })}
            </dl>
            {last.missing.length > 0 && (
              <ul className="space-y-1 text-xs text-muted">
                {last.missing.map(item => (
                  <li key={`${item.year}-${item.month}`}>{monthLabel(item)} · {item.fields.join(", ")}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted">Cada mês carrega a sobra do anterior. Se você gastar parte dela, o saldo dos próximos meses diminui.</p>
            <details className="rounded-md border border-border px-3 py-2 text-xs">
              <summary className="cursor-pointer font-semibold text-link">E se eu gastar hoje?</summary>
              <p className="mt-2 text-muted">
                {last.spending_limit == null
                  ? "Complete o planejamento para calcular o limite de hoje até o fim do período."
                  : <>Limite conservador até {monthLabel(last)} · <strong className="text-text">{fmt(last.spending_limit)}</strong>. Ele reserva as contas antes do recebimento da receita de cada mês.</>}
              </p>
              {last.funding_gap != null && Number(last.funding_gap) > 0 && (
                <p className="mt-1 text-warning">Pode faltar até {fmt(last.funding_gap)} se as contas vencerem antes da receita.</p>
              )}
            </details>
          </div>
        )}
      </div>
    </details>
  )
}
