import { PaymentCheck } from "@/components/payment-check"
import { TutorialButton } from "@/components/site-tour"
import { OnboardingInvitation } from "@/components/onboarding-invitation"
import { Link } from "react-router-dom"
import { ColorPicker } from "@/components/color-picker"
import { YearCashForecast } from "@/components/year-cash-forecast"
import { CardPayoffForecast } from "@/components/card-payoff-forecast"
import { LoansSummary } from "@/components/loans-summary"
import { usePortfolio } from "@/hooks/usePortfolio"
import { useMemo, useRef, useState } from "react"
import { useQuery, useQueries, useMutation, useQueryClient } from "@tanstack/react-query"
import { CartaoIA } from "@/components/cartao-ia"
import { GraficoAno } from "@/components/grafico-ano"
import { DashboardAiChat } from "@/components/dashboard-ai-chat"
import { DonutCategorias } from "@/components/donut-categorias"
import { Settings, CreditCard, Receipt, Calendar, Wallet, TrendingUp, AlertCircle, Pencil, Trash2 } from "lucide-react"
import api from "../services/api"
import { useSession } from "../lib/auth-client"
import { useSummary } from "../hooks/useTransactions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { calculateMonthlyCashflow } from "@/lib/monthly-cashflow"
import { PlanejamentoAnual, type CartaoDoAno, type LinhaDoAno } from "@/components/planejamento-anual"
import { useAnnualPlanning } from "@/hooks/useAnnualPlanning"
import { PlanningActions } from "@/components/planning-actions"
import { LoadingState } from '@/components/loading-state'

const fmt = (v: string | number) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
// Dois formatos, dois usos. Por extenso onde o mes e lido como texto - o
// titulo e o seletor -, e abreviado na tabela anual, onde sao 12 linhas numa
// coluna estreita e "Setembro" empurraria as colunas de valor.
const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
]
function saudacao() {
  const h = new Date().getHours()
  return h < 6 ? "Boa madrugada" : h < 12 ? "Bom dia" : h < 19 ? "Boa tarde" : "Boa noite"
}

interface Card { id: string; name: string; due_day: number; color: string }
interface Bill { id: string; name: string; amount: string; due_day: number; paid?: boolean }
interface CardExpense { card_id: string; card_name: string; color: string; amount: string; paid?: boolean }
interface Config { estimated_income: string | null; balance: string | null }
interface Goal { id: string; title: string; target_amount: string; current_amount: string; progress_pct: string }
// monthly_breakdown carrega valor e status de pago por mes - e o que a
// tabela editavel do ano consome.
type AnnualCard = CartaoDoAno & { annual_total: string }

export default function Dashboard() {
  const { data: session } = useSession()
  return session?.user ? <DashboardPage key={session.user.id} userId={session.user.id} name={session.user.name} /> : null
}

function DashboardPage({ userId, name }: { userId: string; name: string }) {
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [editingCard, setEditingCard] = useState<Card | null>(null)
  const [newCard, setNewCard] = useState({ name: "", due_day: "", color: "#c67139" })
  const [newBill, setNewBill] = useState({ name: "", amount: "", due_day: "" })
  const [editingBill, setEditingBill] = useState<Bill | null>(null)
  const [showNewCard, setShowNewCard] = useState(false)
  const [showNewBill, setShowNewBill] = useState(false)
  const qc = useQueryClient()
  const monthlyEdited = useRef(new Set<string>())

  const inv = (keys: string[]) => [...keys, "threeMonthForecast"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))

  const { data: cards = [], isLoading: cardsLoading, isError: cardsError } = useQuery<Card[]>({ queryKey: ["cards", userId], queryFn: () => api.get("/finance/cards").then((r) => r.data) })
  const { data: bills = [], isLoading: billsLoading, isError: billsError } = useQuery<Bill[]>({ queryKey: ["payments", userId, month, year], queryFn: () => api.get(`/finance/payments?month=${month}&year=${year}`).then((r) => r.data) })
  const { data: expenses = [], isLoading: expensesLoading, isError: expensesError } = useQuery<CardExpense[]>({ queryKey: ["expenses", userId, month, year], queryFn: () => api.get(`/finance/cards/expenses?month=${month}&year=${year}`).then((r) => r.data) })
  const { data: savedConfig, isLoading: configLoading, isError: configError } = useQuery<Config>({ queryKey: ["config", userId, month, year], queryFn: () => api.get(`/finance/config?month=${month}&year=${year}`).then((r) => r.data) })
  const { data: annual = [], isLoading: annualCardsLoading, isError: annualCardsError } = useQuery<AnnualCard[]>({ queryKey: ["annual", userId, year], queryFn: () => api.get(`/finance/cards/annual?year=${year}`).then((r) => r.data) })
  const { data: savedAnnualSummary = [], isLoading: annualLoading, isError: annualError } = useQuery<LinhaDoAno[]>({ queryKey: ["annualSummary", userId, year], queryFn: () => api.get(`/finance/annual?year=${year}`).then((r) => r.data) })

  const todayYear = now.getFullYear()
  const todayMonth = now.getMonth() + 1
  const future = year * 12 + month > todayYear * 12 + todayMonth
  const selectedToday = year === todayYear && month === todayMonth
  const todayConfig = useQuery<Config>({
    queryKey: ["config", userId, todayMonth, todayYear],
    queryFn: () => api.get(`/finance/config?month=${todayMonth}&year=${todayYear}`).then(r => r.data),
    enabled: !selectedToday,
  })
  const bridgeYears = Array.from({ length: Math.max(0, year - todayYear) }, (_, index) => todayYear + index)
  const bridgeSummaries = useQueries({ queries: bridgeYears.map(bridgeYear => ({
    queryKey: ["annualSummary", userId, bridgeYear],
    queryFn: () => api.get<LinhaDoAno[]>(`/finance/annual?year=${bridgeYear}`).then(r => r.data),
  })) })
  const bridgeCards = useQueries({ queries: bridgeYears.map(bridgeYear => ({
    queryKey: ["annual", userId, bridgeYear],
    queryFn: () => api.get<AnnualCard[]>(`/finance/cards/annual?year=${bridgeYear}`).then(r => r.data),
  })) })
  const bridgeQueries = [...bridgeSummaries, ...bridgeCards]
  const bridgeLoading = bridgeQueries.some(query => query.isPending)
  const bridgeError = bridgeQueries.some(query => query.isError)
  const forecastStart = future ? {
    year: todayYear, month: todayMonth,
    priorYears: bridgeYears.map((bridgeYear, index) => ({
      year: bridgeYear, linhas: bridgeSummaries[index].data ?? [], cartoes: bridgeCards[index].data ?? [],
    })),
  } : undefined

  const planning = useAnnualPlanning({ userId, ano: year, mesAtual: month, config: savedConfig, linhas: savedAnnualSummary, cartoes: annual, forecastStart,
    fixedBills: bills.reduce((sum, bill) => sum + Number(bill.amount), 0),
    openFixedBills: bills.filter(bill => !bill.paid).reduce((sum, bill) => sum + Math.round(Number(bill.amount) * 100), 0) / 100 })
  const currentDraft = planning.valorAtual(month)
  const config: Config = { estimated_income: currentDraft.receita === "" ? null : currentDraft.receita, balance: currentDraft.saldo === "" ? null : currentDraft.saldo }
  const annualSummary = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1, saved = savedAnnualSummary.find(row => row.month === m)
    const draft = planning.valorAtual(m)
    return { ...saved, month: m, estimated_income: draft.receita === "" ? null : draft.receita,
      total_fixed_bills: saved?.total_fixed_bills ?? savedAnnualSummary[0]?.total_fixed_bills ?? String(bills.reduce((sum, bill) => sum + Number(bill.amount), 0)),
      total_card_expenses: String(annual.reduce((sum, card) => sum + Number(draft.cartoes[card.id] || 0), 0)) }
  })

  const nextPeriods = Array.from({ length: 5 }, (_, i) => {
    const date = new Date(year, month + i, 1)
    return { month: date.getMonth() + 1, year: date.getFullYear() }
  })
  const nextYearSummary = useQuery<LinhaDoAno[]>({
    queryKey: ["annualSummary", userId, year + 1],
    queryFn: () => api.get(`/finance/annual?year=${year + 1}`).then(r => r.data),
    enabled: nextPeriods.some(period => period.year > year),
  })
  const upcomingMonths = nextPeriods.map(period => {
    const nextYear = period.year > year
    const rows = nextYear ? nextYearSummary.data : annualSummary
    const row = rows?.find(row => row.month === period.month)
    const expensesCents = row?.total_fixed_bills != null && row.total_card_expenses != null
      ? Math.round(Number(row.total_fixed_bills) * 100) + Math.round(Number(row.total_card_expenses) * 100)
      : null
    return {
      ...period,
      income: row?.estimated_income ?? null,
      expensesCents,
      loading: nextYear && nextYearSummary.isPending,
      unavailable: nextYear && nextYearSummary.isError,
    }
  })
  const upcomingTotal = upcomingMonths.every(period => period.expensesCents != null && !period.unavailable)
    ? upcomingMonths.reduce((sum, period) => sum + (period.expensesCents ?? 0), 0) / 100
    : null
  const availableBalance = selectedToday ? config.balance : todayConfig.data?.balance
  const upcomingIncome = upcomingMonths.every(period => period.income != null && !period.unavailable)
    ? upcomingMonths.reduce((sum, period) => sum + Math.round(Number(period.income) * 100), 0)
    : null
  const incomeWithBalance = availableBalance == null || upcomingIncome == null
    ? null
    : (Math.round(Number(availableBalance) * 100) + upcomingIncome) / 100
  const incomeTotalStatus = (!selectedToday && todayConfig.isError) || upcomingMonths.some(period => period.unavailable)
    ? "Indisponível"
    : (!selectedToday && todayConfig.isPending) || upcomingMonths.some(period => period.loading)
      ? "Carregando…"
      : availableBalance == null ? "Saldo não informado"
        : incomeWithBalance == null ? "Receitas incompletas" : fmt(incomeWithBalance)
  const { data: goals = [], isLoading: goalsLoading, isError: goalsError } = useQuery<Goal[]>({ queryKey: ["goals", userId], queryFn: () => api.get("/goals").then((r) => r.data) })

  const { data: portfolio = [], isLoading: portfolioLoading, isError: portfolioError } = usePortfolio(userId)

  const { data: chartData, isLoading: chartLoading, isError: chartError } = useSummary(String(month), String(year))

  const createCard = useMutation({ mutationFn: (d: unknown) => api.post("/finance/cards", d), onSuccess: () => { inv(["cards", "annual", "cardPayoff"]); setShowNewCard(false); setNewCard({ name: "", due_day: "", color: "#c67139" }) } })
  const updateCard = useMutation({ mutationFn: ({ id, ...d }: { id: string; name?: string; due_day?: number; color?: string }) => api.put(`/finance/cards/${id}`, d), onSuccess: () => { inv(["cards", "annual", "cardPayoff"]); setEditingCard(null) } })
  const deleteCard = useMutation({ mutationFn: (id: string) => api.delete(`/finance/cards/${id}`), onSuccess: (_, id) => { planning.removeCard(id); inv(["cards", "expenses", "annual", "annualSummary", "cardPayoff"]) } })
  const createBill = useMutation({ mutationFn: (d: unknown) => api.post("/finance/bills", d), onSuccess: () => { inv(["payments", "annualSummary", "cardPayoff"]); setShowNewBill(false); setNewBill({ name: "", amount: "", due_day: "" }) } })
  const updateBill = useMutation({ mutationFn: ({ id, ...d }: { id: string; name?: string; amount?: number; due_day?: number }) => api.put(`/finance/bills/${id}`, d), onSuccess: () => { inv(["payments", "annualSummary", "cardPayoff"]); setEditingBill(null) } })
  const deleteBill = useMutation({ mutationFn: (id: string) => api.delete(`/finance/bills/${id}`), onSuccess: () => inv(["payments", "annualSummary", "cardPayoff"]) })
  const togglePayment = useMutation({ mutationFn: (d: unknown) => api.post("/finance/payments/toggle", d), onSuccess: () => inv(["payments", "annualSummary", "cardPayoff"]) })
  const toggleCardExpense = useMutation({ mutationFn: (d: unknown) => api.post("/finance/cards/expenses/toggle", d), onSuccess: () => inv(["expenses", "annual", "cardPayoff"]) })

  const previewExpenses = annual.map(card => ({
    card_id: card.id, card_name: card.name, color: card.color,
    amount: currentDraft.cartoes[card.id],
    paid: card.monthly_breakdown?.find(row => row.month === month)?.paid ?? false,
  }))
  const monthlyCashflow = calculateMonthlyCashflow({
    currentBalance: config?.balance,
    fixedBills: bills,
    cardInvoices: previewExpenses,
  })
  const totalBills = monthlyCashflow.fixedBills
  const totalPaid = bills.filter((b) => b.paid).reduce((s, b) => s + Number(b.amount), 0)
  const totalCards = monthlyCashflow.cardInvoices
  // Faturas entram na mesma conta das contas fixas no cartao da IA. So conta
  // fatura com valor: cartao cadastrado sem lancamento no mes nao e um
  // compromisso em aberto, e contaria como "faltando pagar" sem nada a pagar.
  const faturasLancadas = previewExpenses.filter((e) => Number(e.amount) > 0)
  const faturasPagasLista = faturasLancadas.filter((e) => e.paid)
  const faturasPagasValor = faturasPagasLista.reduce((s, e) => s + Number(e.amount), 0)
  const estimatedIncome = Number(config?.estimated_income || 0)
  const investments = portfolio.reduce((sum, entry) => sum + Math.round(Number(entry.total_current) * 100), 0) / 100
  const leftover = planning.previsao.months[0]?.balance ?? null
  // Metas são um bolso separado neste produto; cada parcela aparece no total.
  const guardadoEmMetas = goals.reduce((s, g) => s + Number(g.current_amount || 0), 0)

  const currentBalance = Number(config?.balance || 0)
  const patrimonio = currentBalance + investments + guardadoEmMetas

  // O grafico passou de "ultimos 6 meses" para o ano inteiro. A serie vem do
  // annualSummary, que a tela ja buscava para a tabela do fim da pagina - nao
  // ha requisicao nova. Meses sem lancamento entram zerados para as 12 colunas
  // existirem sempre: um ano com buracos deixaria o eixo mentiroso.
  const dadosDoAno = Array.from({ length: 12 }, (_, i) => {
    const linha = annualSummary.find((r) => Number(r.month) === i + 1)
    return {
      mes: i + 1,
      entrou: Number(linha?.estimated_income || 0),
      saiu: Number(linha?.total_fixed_bills || 0) + Number(linha?.total_card_expenses || 0),
    }
  })

  // So o primeiro nome: "Boa noite, Alerson Ferreira da Silva" ocupa a linha
  // inteira e soa como cobranca de banco, nao como saudacao.
  const primeiroNome = name.trim().split(/\s+/)[0] ?? ""

  // A meta em destaque e a mais adiantada que ainda nao fechou E ja teve algum
  // aporte. O progresso zero fica de fora de proposito: uma barra vazia parece
  // defeito de renderizacao, e "0%" nao e leitura nenhuma - e a ausencia de
  // uma. Sem nenhuma meta comecada, o cartao convida a comecar em vez de
  // exibir um trilho vazio com um nome em cima.
  const metaEmFoco = [...goals]
    .filter((g) => Number(g.progress_pct) > 0 && Number(g.progress_pct) < 100)
    .sort((a, b) => Number(b.progress_pct) - Number(a.progress_pct))[0]

  const byCategory = chartData?.byCategory || []

  /**
   * "Para onde foi" soma as TRES origens de gasto do mes, nao so as transacoes.
   *
   * Antes vinha apenas de `byCategory`, que existe somente para lancamentos
   * avulsos. Quem organiza o mes por contas fixas e fatura de cartao - a maior
   * parte das pessoas - via a rosca vazia, ou mostrando uma fatia de farmacia
   * ao lado de um aluguel invisivel. O grafico dizia menos que nada: dizia
   * errado.
   *
   * A chave e o NOME: conta fixa entra pelo nome dela, fatura pelo nome do
   * cartao. Nomes iguais viram uma fatia so - o que tambem significa que
   * lancar "Aluguel" como transacao AVULSA tendo uma conta fixa "Aluguel"
   * soma os dois. E o comportamento certo para quem usa um registro ou outro,
   * e some sozinho quando a importacao de extrato entrar e a duplicidade
   * passar a ser tratada na origem.
   */
  const fatiasPorCategoria = useMemo(() => {
    const porNome = new Map<string, number>()

    const soma = (nome: string | undefined, valor: number) => {
      const limpo = nome?.trim()
      if (!limpo || !Number.isFinite(valor) || valor <= 0) return
      porNome.set(limpo, (porNome.get(limpo) ?? 0) + valor)
    }

    for (const c of byCategory as { category: string; total: string }[]) {
      soma(c.category, Number(c.total))
    }
    for (const b of bills) soma(b.name, Number(b.amount))
    for (const e of expenses) soma(e.card_name, Number(e.amount))

    return [...porNome].map(([nome, valor]) => ({ nome, valor }))
  }, [byCategory, bills, expenses])

  const isInitialLoading = bridgeLoading || cardsLoading || billsLoading || expensesLoading || configLoading || annualLoading || annualCardsLoading || chartLoading || goalsLoading || portfolioLoading
  const hasCriticalError = bridgeError || annualError || annualCardsError || cardsError || billsError || expensesError || configError || chartError || goalsError || portfolioError

  return (
    <div className="space-y-6">
      <OnboardingInvitation userId={userId} />
      {/* Header */}
      <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto] xl:grid-cols-[1fr_auto_1fr]">
        <div className="min-w-0">
          {/* O nome vem da sessao do servidor, nao da store: depois de um
              recarregamento a store ainda esta vazia por um instante, e o
              cabecalho piscaria "Boa noite," sem ninguem. */}
          <p className="text-lg text-text" style={{ fontFamily: "var(--font-heading)" }}>
            {saudacao()}
            {primeiroNome ? `, ${primeiroNome}` : ""}
          </p>
          {/* O titulo acompanha o seletor de mes: dizer "Dashboard" enquanto a
              tela mostra outro mes esconde justamente o que mudou. */}
          <h2 className="mt-1 text-2xl text-text" style={{ fontFamily: "var(--font-heading)" }}>
            {MESES[month - 1]} em uma olhada
          </h2>
        </div>
        <TutorialButton dashboardOnly={planning.mexeu || planning.salvando} className="w-fit justify-self-start xl:justify-self-center" />
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2 xl:col-span-1 xl:justify-self-end" data-tour="period">
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {MESES.map((m, i) => <SelectItem key={i} value={String(i + 1)}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
            <SelectTrigger className="w-[110px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              {[year - 1, year, year + 1].map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <DashboardAiChat />

      {hasCriticalError && (
        <Card className="border-danger/30 bg-danger/10">
          <CardContent className="flex items-center gap-3 p-4 text-sm text-danger">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Erro ao carregar dados do dashboard. Tente recarregar a página.
          </CardContent>
        </Card>
      )}

      {isInitialLoading ? (
        <div className="space-y-4">
          <LoadingState title="Carregando seu resumo financeiro…" description="Estamos reunindo suas receitas, contas e previsões." />
          <div aria-hidden="true" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="animate-pulse motion-reduce:animate-none"><CardContent className="h-[88px] bg-surface-2/50 p-4" /></Card>
            ))}
          </div>
        </div>
      ) : hasCriticalError ? null : (
        <>
          {/* Cards de resumo */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-tour="summary">
            {[
              { label: "Receita estimada", value: config.estimated_income == null ? null : estimatedIncome, tone: "text-income" as const, detail: "income" },
              { label: "Contas e faturas", value: totalBills + totalCards, tone: "text-expense" as const, detail: "expenses" },
              { label: "Sobra prevista no mês", value: leftover, tone: leftover == null ? "text-muted" as const : leftover >= 0 ? "text-income" as const : "text-expense" as const, breakdown: true },
            ].map((item) => (
              <Card key={item.label}>
                <CardContent className="p-4">
                  <p className="mb-1 text-xs text-muted">{item.label}</p>
                  <p className={cn("text-base font-bold", item.tone)}>{item.value == null ? item.detail === "income" ? "Não informada" : "Planejamento incompleto" : fmt(item.value)}</p>
                  {item.detail === "expenses" && <dl className="mt-3 space-y-1 border-t border-border pt-2 text-xs text-muted">
                    <div className="flex justify-between gap-2"><dt>Contas fixas</dt><dd className="tabular-nums">{fmt(totalBills)}</dd></div>
                    <div className="flex justify-between gap-2"><dt>Faturas dos cartões</dt><dd className="tabular-nums">{fmt(totalCards)}</dd></div>
                  </dl>}
                  {item.detail && <div className="mt-3 border-t border-border pt-2 text-xs text-muted">
                    <p className="mb-1.5 font-medium">Próximos cinco meses</p>
                    <dl className="space-y-1">
                      {upcomingMonths.map(period => {
                        const value = item.detail === "income"
                          ? period.income == null ? "Não informada" : fmt(period.income)
                          : period.expensesCents == null ? "Indisponível" : fmt(period.expensesCents / 100)
                        return <div key={`${period.year}-${period.month}`} className="flex justify-between gap-2">
                          <dt>{MESES[period.month - 1]} de {period.year}</dt>
                          <dd className="shrink-0 tabular-nums">{period.loading ? "Carregando…" : period.unavailable ? "Indisponível" : value}</dd>
                        </div>
                      })}
                      {item.detail === "income" && (
                        <div className="mt-2 flex justify-between gap-2 border-t border-border pt-2 font-semibold text-text">
                          <dt>Saldo Atual + receitas dos cinco meses</dt>
                          <dd className="shrink-0 tabular-nums">{incomeTotalStatus}</dd>
                        </div>
                      )}
                      {item.detail === "expenses" && upcomingTotal != null && (
                        <div className="mt-2 flex justify-between gap-2 border-t border-border pt-2 font-semibold text-text">
                          <dt>Total dos cinco meses</dt><dd className="shrink-0 tabular-nums">{fmt(upcomingTotal)}</dd>
                        </div>
                      )}
                    </dl>
                  </div>}
                  {"breakdown" in item && <dl className="mt-2 space-y-1 text-[11px] leading-tight text-muted">
                    <div className="flex justify-between gap-1">
                      <dt>{future ? "Saldo previsto anterior" : "Saldo Atual"}</dt>
                      <dd className="shrink-0 tabular-nums">{planning.previsao.months[0]?.openingBalance == null ? "Não informado" : fmt(planning.previsao.months[0].openingBalance)}</dd>
                    </div>
                    {future && <div className="flex justify-between gap-1"><dt>+ Receita estimada</dt><dd className="shrink-0 tabular-nums">{config.estimated_income == null ? "Não informada" : fmt(estimatedIncome)}</dd></div>}
                    <div className="flex justify-between gap-1"><dt>− Contas em aberto</dt><dd className="shrink-0 tabular-nums">{fmt(monthlyCashflow.openFixedBills)}</dd></div>
                    <div className="flex justify-between gap-1"><dt>− Faturas em aberto</dt><dd className="shrink-0 tabular-nums">{fmt(monthlyCashflow.openCardInvoices)}</dd></div>
                  </dl>}
                  {"breakdown" in item && <p className={cn("mt-2 text-xs", item.tone)}>{leftover == null ? future ? "Confira o saldo do mês atual e os dados que faltam na previsão até dezembro." : "Informe o Saldo Atual para calcular." : leftover < 0 ? "Previsão de fechar o mês no negativo." : leftover > 0 ? "Previsão de fechar o mês com saldo positivo." : "Previsão de fechar o mês sem sobra."}</p>}
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Patrimônio */}
          <div className="grid gap-3 md:grid-cols-2" data-tour="wealth">
            <Card>
              <CardContent className="p-5">
                <div className="mb-1 flex items-center gap-2 text-xs text-muted">
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" /> Investimentos
                </div>
                <p className="text-xl font-bold text-income">{fmt(investments)}</p>
                <p className="mt-1 text-xs text-muted">Valor atual da carteira cadastrada</p>
                <Link to="/investments" className="mt-1 inline-block text-xs text-primary underline underline-offset-2">Ver investimentos</Link>
              </CardContent>
            </Card>
            <Card className="border-primary/20 bg-surface">
              <CardContent className="p-5">
                <div className="mb-1 flex items-center gap-2 text-xs text-muted">
                  <TrendingUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Patrimônio total
                </div>
                <p className="text-xl font-bold text-primary">{fmt(patrimonio)}</p>
              <p className="mt-1 text-xs text-muted">Saldo Atual + Investimentos + Metas</p>
                {guardadoEmMetas > 0 && (
                  <p className="mt-0.5 text-xs text-text-3">
                    {fmt(currentBalance)} + {fmt(investments)} + {fmt(guardadoEmMetas)} em metas
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Logo abaixo dos numeros: a leitura da IA comenta justamente o que
              a pessoa acabou de ler, e nao teria sentido antes deles. */}
          <CartaoIA
            sobrou={leftover}
            contasFixas={totalBills}
            faturas={totalCards}
            contasPagas={bills.filter((b) => b.paid).length}
            totalContas={bills.length}
            faturasPagas={faturasPagasLista.length}
            totalFaturas={faturasLancadas.length}
            faturasPagasValor={faturasPagasValor}
            investimentos={investments}
            patrimonio={patrimonio}
            temMetas={goals.length > 0}
            contasFixasPagas={totalPaid}
            meta={
              metaEmFoco
                ? {
                    titulo: metaEmFoco.title,
                    atual: Number(metaEmFoco.current_amount),
                    alvo: Number(metaEmFoco.target_amount),
                  }
                : undefined
            }
            formata={fmt}
          >
            <YearCashForecast forecast={planning.previsao} year={year} formata={fmt} />
            <CardPayoffForecast userId={userId} />
            <LoansSummary userId={userId} />
          </CartaoIA>
        </>
      )}

      {/* Configuração do mês + Faturas dos cartões */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card data-tour="month-settings">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <Settings className="h-4 w-4 text-muted" aria-hidden="true" /> Configuração do mês
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {configError ? <p role="alert" className="text-sm text-danger">Não foi possível carregar a configuração do mês. Recarregue para tentar novamente.</p> : configLoading ? <LoadingState variant="inline" title="Carregando a configuração…" /> : <>
            {[
              { label: "Receita estimada (R$)", key: "estimated_income", val: config?.estimated_income ?? "" },
              { label: "Saldo Atual (R$)", key: "balance", val: config?.balance ?? "" },
            ].filter(f => !future || f.key !== "balance").map((f) => (
              <div key={`${f.key}-${month}-${year}`}>
                <Label htmlFor={`dash-${f.key}`} className="mb-1.5 block text-xs">{f.label}</Label>
                <Input
                  id={`dash-${f.key}`}
                  type="number"
                  step="0.01"
                  min={f.key === "estimated_income" ? 0 : undefined}
                  value={f.val}
                  onChange={(e) => f.key === "estimated_income" ? planning.editaReceita(month, e.target.value) : planning.editaSaldo(month, e.target.value)}
                />
              </div>
            ))}
            <p className="text-xs leading-relaxed text-muted">
              {future
                ? "Este mês usa o saldo previsto anterior e soma a receita estimada. Altere o Saldo Atual na configuração do mês atual."
                : "Informe o dinheiro disponível hoje, já considerando o que recebeu e pagou. A sobra deste mês desconta apenas contas e faturas em aberto."} Ao alterar a receita, o valor se repete até dezembro do ano selecionado. Clique em Aplicar alterações para salvar.
            </p>
            <PlanningActions planning={planning} />
            </>}
          </CardContent>
        </Card>

        <Card data-tour="invoices">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-medium">
              <CreditCard className="h-4 w-4 text-muted" aria-hidden="true" /> Faturas dos cartões
            </CardTitle>
            <Button size="sm" onClick={() => setShowNewCard(true)}>+ Cartão</Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {showNewCard && (
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-bg p-3">
                <Input placeholder="Nome do cartão" value={newCard.name} onChange={(e) => setNewCard((n) => ({ ...n, name: e.target.value }))} />
                <Input type="number" placeholder="Dia vencimento" value={newCard.due_day} onChange={(e) => setNewCard((n) => ({ ...n, due_day: e.target.value }))} />
                <ColorPicker value={newCard.color} onChange={color => setNewCard(card => ({ ...card, color }))} />
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => createCard.mutate({ name: newCard.name, due_day: Number(newCard.due_day), color: newCard.color })}>Salvar</Button>
                  <Button size="sm" variant="outline" onClick={() => setShowNewCard(false)}>Cancelar</Button>
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              {cardsLoading || expensesLoading ? <LoadingState variant="inline" title="Carregando suas faturas…" /> : cardsError || expensesError ? <p role="alert" className="text-sm text-danger">Não foi possível carregar suas faturas.</p> : <>
              {cards.map((c: Card) => {
                const exp = expenses.find((e: CardExpense) => e.card_id === c.id)
                const val = exp ? Number(exp.amount) : 0
                return editingCard?.id === c.id ? (
                  <div key={c.id} className="flex flex-col gap-2 rounded-lg border border-border bg-bg p-3">
                    <Input value={editingCard.name} onChange={(e) => setEditingCard((ec) => (ec ? { ...ec, name: e.target.value } : ec))} />
                    <Input type="number" value={editingCard.due_day} onChange={(e) => setEditingCard((ec) => (ec ? { ...ec, due_day: Number(e.target.value) } : ec))} />
                    <ColorPicker value={editingCard.color} onChange={color => setEditingCard(card => card ? { ...card, color } : card)} />
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => updateCard.mutate({ id: editingCard.id, name: editingCard.name, due_day: editingCard.due_day, color: editingCard.color })}>Salvar</Button>
                      <Button size="sm" variant="outline" onClick={() => setEditingCard(null)}>Cancelar</Button>
                    </div>
                  </div>
                ) : (
                  <div key={`${c.id}-${month}-${year}`} className="flex items-center gap-2.5">
                    <PaymentCheck
                      disabled={val <= 0 || Number(currentDraft.cartoes[c.id]) !== val || toggleCardExpense.isPending || planning.salvando}
                      onClick={() => toggleCardExpense.mutate({ cardId: c.id, month, year, paid: !exp?.paid })}
                      checked={!!exp?.paid}
                      aria-label={`Marcar fatura ${c.name} como ${exp?.paid ? "em aberto" : "paga"}`}
                      title={val <= 0 ? "Lance o valor da fatura primeiro" : undefined}
                    />
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden="true" />
                    <div className="flex-1 min-w-0">
                      <p className={cn("truncate text-sm font-medium", exp?.paid ? "text-muted line-through" : "text-text")}>
                        {c.name} <span className="text-xs font-normal text-muted">dia {c.due_day}</span>
                      </p>
                    </div>
                    {/* Both editors share the same draft. Monthly blur saves
                        that value and reconciles only the acknowledged field. */}
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={planning.salvando}
                      placeholder="0"
                      aria-label={`Valor da fatura ${c.name}`}
                      value={currentDraft.cartoes[c.id] ?? "0"}
                      onChange={e => {
                        monthlyEdited.current.add(`${year}:${month}:${c.id}`)
                        planning.editaCartao(month, c.id, e.target.value)
                      }}
                      onBlur={(e) => {
                        if (!monthlyEdited.current.delete(`${year}:${month}:${c.id}`)) return
                        const value = e.target.value || "0"
                        if (!e.target.value) planning.editaCartao(month, c.id, value)
                        planning.salvarFatura(month, c.id, value)
                      }}
                      className="w-[110px] text-right"
                    />
                    <Button variant="ghost" size="icon" aria-label={`Editar cartão ${c.name}`} onClick={() => setEditingCard(c)}>
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Excluir cartão ${c.name}`} onClick={() => deleteCard.mutate(c.id)}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                )
              })}
              {planning.erro && <p role="alert" className="text-sm text-danger">{planning.erro}</p>}
              {cards.length === 0 && <p className="text-sm text-muted">Nenhum cartão cadastrado</p>}
              {/* Mesmo rodape das despesas fixas, logo abaixo: pago, total e o
                  que falta. So o total dizia quanto as faturas somam, nao
                  quanto ainda vai sair do bolso - que e a pergunta de quem
                  olha no meio do mes. */}
              {totalCards > 0 && (
                <div className="mt-1 flex flex-wrap justify-between gap-2 border-t border-border pt-2.5 text-sm">
                  <span className="text-muted">
                    Pagas: {fmt(faturasPagasValor)} / Total: {fmt(totalCards)}
                  </span>
                  <span className="font-bold text-warning">
                    Pendente: {fmt(totalCards - faturasPagasValor)}
                  </span>
                </div>
              )}
              </>}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Despesas fixas */}
      <Card data-tour="bills">
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2 text-sm font-medium">
            <Receipt className="h-4 w-4 text-muted" aria-hidden="true" /> Despesas fixas
          </CardTitle>
          <Button size="sm" onClick={() => setShowNewBill(true)}>+ Conta</Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {showNewBill && (
            <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-bg p-3">
              <div className="min-w-[140px] flex-1">
                <Label htmlFor="newBillName" className="mb-1 block text-xs">Nome</Label>
                <Input id="newBillName" value={newBill.name} onChange={(e) => setNewBill((n) => ({ ...n, name: e.target.value }))} />
              </div>
              <div>
                <Label htmlFor="newBillAmount" className="mb-1 block text-xs">Valor (R$)</Label>
                <Input id="newBillAmount" type="number" step="0.01" value={newBill.amount} onChange={(e) => setNewBill((n) => ({ ...n, amount: e.target.value }))} />
              </div>
              <div>
                <Label htmlFor="newBillDue" className="mb-1 block text-xs">Dia venc.</Label>
                <Input id="newBillDue" type="number" className="w-[90px]" value={newBill.due_day} onChange={(e) => setNewBill((n) => ({ ...n, due_day: e.target.value }))} />
              </div>
              <Button size="sm" onClick={() => createBill.mutate({ name: newBill.name, amount: Number(newBill.amount), due_day: Number(newBill.due_day) || undefined })}>Salvar</Button>
              <Button size="sm" variant="outline" onClick={() => setShowNewBill(false)}>Cancelar</Button>
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {billsLoading ? <LoadingState variant="inline" title="Carregando suas contas fixas…" /> : billsError ? <p role="alert" className="text-sm text-danger">Não foi possível carregar suas contas fixas.</p> : <>
            {bills.map((b: Bill) =>
              editingBill?.id === b.id ? (
                <div key={b.id} className="col-span-full flex flex-wrap items-end gap-2 rounded-lg border border-border bg-bg p-3">
                  <Input className="min-w-[120px] flex-1" value={editingBill.name} onChange={(e) => setEditingBill((eb) => (eb ? { ...eb, name: e.target.value } : eb))} />
                  <Input className="w-[110px]" type="number" step="0.01" value={editingBill.amount} onChange={(e) => setEditingBill((eb) => (eb ? { ...eb, amount: e.target.value } : eb))} />
                  <Input className="w-[80px]" type="number" value={editingBill.due_day || ""} onChange={(e) => setEditingBill((eb) => (eb ? { ...eb, due_day: Number(e.target.value) } : eb))} />
                  <Button size="sm" onClick={() => updateBill.mutate({ id: editingBill.id, name: editingBill.name, amount: Number(editingBill.amount), due_day: editingBill.due_day })}>✓</Button>
                  <Button size="sm" variant="outline" onClick={() => setEditingBill(null)}>✕</Button>
                </div>
              ) : (
                <div className={cn("flex items-center gap-2.5 rounded-lg border bg-bg p-3", b.paid ? "border-success/30" : "border-border")} key={b.id}>
                  <PaymentCheck
                    onClick={() => togglePayment.mutate({ billId: b.id, month, year, paid: !b.paid })}
                    checked={!!b.paid}
                    aria-label={`Marcar ${b.name} como ${b.paid ? "pendente" : "paga"}`}
                  />
                  <div className="flex-1 min-w-0">
                    <p className={cn("truncate text-sm font-medium", b.paid ? "text-muted" : "text-text")}>{b.name}</p>
                    {b.due_day ? <p className="text-xs text-muted">vence dia {b.due_day}</p> : null}
                  </div>
                  <span className={cn("shrink-0 text-sm font-semibold tabular-nums", b.paid ? "text-muted" : "text-text")}>{fmt(b.amount)}</span>
                  <Button variant="ghost" size="icon" aria-label={`Editar conta ${b.name}`} onClick={() => setEditingBill(b)}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Excluir conta ${b.name}`} onClick={() => deleteBill.mutate(b.id)}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              )
            )}
            {bills.length === 0 && <p className="text-sm text-muted">Nenhuma conta fixa cadastrada</p>}
            </>}
          </div>
          {bills.length > 0 && (
            <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-3 text-sm">
              <span className="text-muted">Pagas: {fmt(totalPaid)} / Total: {fmt(totalBills)}</span>
              <span className="font-bold text-warning">Pendente: {fmt(totalBills - totalPaid)}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Gráficos */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2" data-tour="charts">
        {annualError || annualCardsError ? (
          <p role="alert" className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted">Não foi possível carregar o gráfico anual.</p>
        ) : annualLoading || annualCardsLoading ? (
          <LoadingState title="Carregando o gráfico anual…" description="Organizando as entradas e saídas do ano." />
        ) : (
          <GraficoAno dados={dadosDoAno} mesAtual={month} onMesChange={setMonth} formata={fmt} />
        )}
        <DonutCategorias
          fatias={fatiasPorCategoria} ano={year} mes={month} meses={MESES} onMesChange={setMonth}
          carregando={chartLoading || billsLoading || expensesLoading}
          erro={chartError || billsError || expensesError} formata={fmt}
        />
      </div>

      {/* Planejamento do ano: a mesma tabela anual que ja existia aqui, agora
          editavel. Trocada no lugar em vez de virar tela nova - e onde a
          pessoa ja olha o ano, e onde ela ja configura o mes logo acima. */}
      <Card id="annual-planning" data-tour="annual-planning" className="scroll-mt-20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <Calendar className="h-4 w-4 text-muted" aria-hidden="true" /> Planejamento do ano — {year}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {bridgeError || annualError || annualCardsError || configError || billsError ? (
            <p role="alert" className="text-sm text-muted">Não foi possível carregar os dados do planejamento. Recarregue a página para tentar novamente.</p>
          ) : bridgeLoading || annualLoading || annualCardsLoading || configLoading || billsLoading ? (
            <LoadingState title="Carregando o planejamento do ano…" description="Reunindo os valores de cada mês para montar sua previsão." />
          ) : (
            <PlanejamentoAnual
              key={year}
              planning={planning}
              ano={year}
              mesAtual={month}
              cartoes={annual}
              linhas={annualSummary}
              formata={fmt}
            />
          )}
        </CardContent>
      </Card>

    </div>
  )
}
