import { useState, type FormEvent } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ShieldCheck } from "lucide-react"
import api from "@/services/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

type CashDay = {
  date: string
  income: string
  fixed_bills: string
  card_expenses: string
  balance: string | null
  balance_before_receipt: string | null
}

type Month = {
  year: number
  month: number
  balance: string | null
  spending_limit: string | null
  funding_gap: string | null
  month_end_spending_limit?: string | null
  days?: CashDay[]
  missing: { year: number; month: number; fields: string[] }[]
}

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
const fmt = (value: string) => money.format(Number(value))
const monthLabel = ({ year, month }: Pick<Month, "year" | "month">) =>
  new Date(year, month - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })

const dateLabel = (date: string) => date.split("-").reverse().join("/")

export function PrivateSpendingLimit({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)
  const [income, setIncome] = useState("")
  const [salaryDay, setSalaryDay] = useState<string | null>(null)
  const [remainingIncomeDay, setRemainingIncomeDay] = useState("")
  const [detailMonth, setDetailMonth] = useState(0)
  const queryClient = useQueryClient()
  const salaryKey = ["spending-salary-day", userId]
  const salarySettings = useQuery({
    queryKey: salaryKey,
    queryFn: () => api.get<{ salary_day: number | null }>("/finance/forecast/salary-day").then(response => response.data),
    enabled: open,
    retry: false,
  })
  const savedSalaryDay = salaryDay ?? String(salarySettings.data?.salary_day ?? "")
  const [months, setMonths] = useState<Month[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const last = months.at(-1)
  const dailyFlow = months[detailMonth]?.days

  async function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError("")
    setMonths([])
    try {
      const { data } = await api.post<{ months: Month[]; salary_day?: number | null }>("/finance/forecast/spending-limit", {
        ...(income !== "" && { remaining_income: income }),
        ...(salaryDay != null && { salary_day: salaryDay === "" ? null : Number(salaryDay) }),
        ...(Number(income) > 0 && remainingIncomeDay !== "" && { remaining_income_day: Number(remainingIncomeDay) }),
      })
      if (data.salary_day !== undefined) {
        queryClient.setQueryData(salaryKey, { salary_day: data.salary_day })
        setSalaryDay(null)
      }
      setDetailMonth(0)
      setMonths(data.months)
    } catch {
      setError("Não foi possível calcular. Tente novamente.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <details className="rounded-lg border border-border bg-bg px-3 py-2 text-sm" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold text-link">Calcular quanto posso gastar</summary>
      <div className="mt-3 space-y-3">
        <p className="flex items-start gap-2 text-xs text-muted">
          <ShieldCheck className="size-4 shrink-0 text-income" aria-hidden="true" />
          A Provisão faz este cálculo sem enviar seus valores financeiros ao Gemini.
        </p>
        <form onSubmit={calculate} className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-36">
            <label htmlFor="spending-salary-day" className="mb-1 block text-xs text-text">Dia mensal do salário</label>
            <Input id="spending-salary-day" type="number" inputMode="numeric" min="1" max="31" step="1"
              value={savedSalaryDay} disabled={loading || salarySettings.isLoading} placeholder="Ex.: 10"
              onChange={event => { setSalaryDay(event.target.value); setMonths([]) }} />
          </div>
          <div className="min-w-0 flex-1 basis-56">
            <label htmlFor="spending-remaining-income" className="mb-1 block text-xs text-text">
              Receita que ainda vou receber neste mês (opcional)
            </label>
            <Input id="spending-remaining-income" type="number" inputMode="decimal" min="0" max="999999999999.99"
              step="0.01" value={income} disabled={loading} placeholder="R$ 0,00"
              onChange={event => { setIncome(event.target.value); setMonths([]) }} />
          </div>
          {Number(income) > 0 && (
            <div className="min-w-0 flex-1 basis-40">
              <label htmlFor="spending-remaining-day" className="mb-1 block text-xs text-text">Dia de receber neste mês (opcional)</label>
              <Input id="spending-remaining-day" type="number" inputMode="numeric" min="1" max="31" step="1"
                value={remainingIncomeDay} disabled={loading} placeholder="Dia do salário"
                onChange={event => { setRemainingIncomeDay(event.target.value); setMonths([]) }} />
            </div>
          )}
          <Button type="submit" disabled={loading || salarySettings.isLoading}>{loading ? "Calculando…" : "Calcular limite"}</Button>
        </form>
        <p className="text-xs text-muted">
          O dia mensal do salário fica salvo ao calcular. Se deixar em branco, a receita entra no fim do mês. Neste mês, informe somente o que ainda falta receber. Se a data informada já passou, a Provisão conta o valor no fim do mês.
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
              <p className="text-xs text-warning">Pelas datas previstas, pode faltar até {fmt(last.funding_gap)} no período.</p>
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
            <p className="text-xs text-muted">Os limites são alternativas para um único gasto. O cálculo considera os vencimentos cadastrados. Contas sem data ficam no início do período. Quando entrada e saída caem no mesmo dia, as contas entram primeiro.</p>
            {dailyFlow && (
              <details className="rounded-md border border-border p-2">
                <summary className="cursor-pointer text-xs font-semibold text-link">Ver fluxo por data</summary>
                <label className="my-2 flex w-fit items-center gap-2 text-xs text-muted">
                  Mês do fluxo
                  <select className="rounded-md border border-border bg-field p-1 text-text"
                    value={detailMonth} onChange={event => setDetailMonth(Number(event.target.value))}>
                    {months.map((row, index) => <option key={`${row.year}-${row.month}`} value={index}>{monthLabel(row)}</option>)}
                  </select>
                </label>
                <ul className="divide-y divide-border text-xs">
                  {dailyFlow.map(day => (
                    <li key={day.date} className="space-y-1 py-2">
                      <div className="flex flex-wrap justify-between gap-1">
                        <span className="font-medium">{dateLabel(day.date)}</span>
                        <span className="tabular-nums">Saldo após movimentos: {day.balance == null ? "Incompleto" : fmt(day.balance)}</span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 text-muted">
                        {Number(day.income) !== 0 && <span>Receita: {fmt(day.income)}</span>}
                        {Number(day.fixed_bills) !== 0 && <span>Contas fixas: {fmt(day.fixed_bills)}</span>}
                        {Number(day.card_expenses) !== 0 && <span>Faturas: {fmt(day.card_expenses)}</span>}
                      </div>
                      {Number(day.income) > 0 && day.balance_before_receipt != null && Number(day.balance_before_receipt) < 0 && (
                        <p className="text-warning">Faltam {money.format(-Number(day.balance_before_receipt))} antes da receita deste dia.</p>
                      )}
                    </li>
                  ))}
                </ul>
                {dailyFlow.length === 0 && <p className="text-xs text-muted">Sem entradas ou saídas previstas neste mês.</p>}
              </details>
            )}
          </div>
        )}
      </div>
    </details>
  )
}
