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
  month_end_spending_limit?: string | null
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
            <h4 className="text-sm font-semibold text-text">Quanto posso gastar hoje?</h4>
            {last.spending_limit == null ? (
              <p className="text-sm font-semibold text-warning">Complete o planejamento para calcular o limite.</p>
            ) : (
              <div>
                <p className="text-xl font-bold text-text">{fmt(last.spending_limit)}</p>
                <p className="text-xs text-muted">Contas reservadas até {monthLabel(last)}</p>
              </div>
            )}
            {last.funding_gap != null && Number(last.funding_gap) > 0 && (
              <p className="text-xs text-warning">Pode faltar até {fmt(last.funding_gap)} se as contas vencerem antes da receita.</p>
            )}
            <table className="w-full table-fixed border-collapse text-xs">
              <thead className="border-b border-border text-muted">
                <tr>
                  <th scope="col" className="py-2 text-left font-medium">Mês</th>
                  <th scope="col" className="py-2 pl-1 text-right font-medium">Saldo previsto</th>
                  <th scope="col" className="py-2 pl-1 text-right font-medium">Limite de gasto no fim do mês</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {months.map(row => {
                  const deficit = row.balance != null && Number(row.balance) < 0
                  const value = row.balance == null ? "Incompleto"
                    : deficit ? `Faltam ${money.format(-Number(row.balance))}` : fmt(row.balance)
                  return (
                    <tr key={`${row.year}-${row.month}`}>
                      <th scope="row" className="py-2 pr-1 text-left font-normal first-letter:uppercase">{monthLabel(row)}</th>
                      <td className={`break-words py-2 pl-1 text-right tabular-nums ${deficit ? "text-expense" : "text-muted"}`}>{value}</td>
                      <td className="break-words py-2 pl-1 text-right font-semibold tabular-nums">
                        {row.month_end_spending_limit == null ? "Indisponível" : fmt(row.month_end_spending_limit)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {last.missing.length > 0 && (
              <ul className="space-y-1 text-xs text-muted">
                {last.missing.map(item => (
                  <li key={`${item.year}-${item.month}`}>{monthLabel(item)} · {item.fields.join(", ")}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted">O limite de cada mês vale depois de receber e pagar as contas daquele mês. Ele preserva as contas dos meses seguintes, reservadas antes dos recebimentos previstos. Os limites são alternativas para um único gasto. Se gastar, atualize o Saldo Atual e recalcule.</p>
          </div>
        )}
      </div>
    </details>
  )
}
