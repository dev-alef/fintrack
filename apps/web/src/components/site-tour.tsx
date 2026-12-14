import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { useLocation, useNavigate } from "react-router-dom"
import { Button } from "@/components/ui/button"

const dashboard = "/dashboard"

const steps = [
  { path: dashboard, target: "period", title: "Escolha o mês", text: "Use os seletores para consultar outro mês ou ano. A previsão acompanha o período selecionado." },
  { path: dashboard, target: "summary", title: "Confira o resumo do mês", text: "Veja a receita e as despesas deste mês. Para cada um dos próximos cinco meses, o resumo mostra o Saldo Atual somado à receita estimada daquele mês e o total de contas e faturas." },
  { path: dashboard, target: "month-settings", title: "Atualize seu Saldo Atual", text: "Informe quanto dinheiro você tem disponível hoje. Os valores registrados em Transações atualizam este campo ao salvar. Use o campo para corrigir o saldo quando precisar. Use Aplicar alterações para guardar o valor." },
  { path: dashboard, target: "invoices", title: "Organize as faturas", text: "Cadastre seus cartões e informe as faturas do mês. Faturas vazias valem R$ 0,00. Ao marcar uma fatura como paga, ela sai da lista de pendências." },
  { path: dashboard, target: "bills", title: "Acompanhe as contas fixas", text: "Cadastre os gastos recorrentes e marque os pagamentos feitos. O status atualiza os compromissos em aberto. Marcar uma conta como paga atualiza o planejamento. Ajuste o Saldo Atual ou registre a despesa em Transações." },
  { path: dashboard, target: "forecast", title: "Veja quanto pode sobrar", text: "A sobra do mês atual é o saldo disponível menos contas e faturas em aberto. Nos meses futuros, a previsão soma a receita estimada ao saldo previsto anterior e desconta os compromissos em aberto." },
  { path: dashboard, target: "wealth", title: "Confira seu patrimônio", text: "Acompanhe o valor dos investimentos e o patrimônio total, que reúne o Saldo Atual, os investimentos e as metas marcados como guardados à parte." },
  { path: dashboard, target: "charts", title: "Entenda para onde foi o dinheiro", text: "Compare receitas e despesas ao longo do ano e confira os grupos de gastos do mês selecionado." },
  { path: dashboard, target: "annual-planning", title: "Planeje o ano", text: "Preencha receitas e faturas mês a mês e acompanhe o saldo previsto até dezembro. Use Aplicar alterações para gravar o planejamento." },
  { path: "/transactions", title: "Registre transações", text: "Lance entradas e saídas que já aconteceram, com uma categoria se quiser. O valor atualiza o Saldo Atual e aparece nos gráficos pela data que você informou." },
  { path: "/investments", title: "Acompanhe investimentos", text: "Cadastre os ativos da carteira e acompanhe o valor aplicado, o valor atual e a distribuição por categoria." },
  { path: "/emprestimos", title: "Acompanhe empréstimos", text: "Registre o que você deve e o que tem a receber. Anote pagamentos parciais ou quitações para acompanhar o valor pendente." },
  { path: "/profissional", title: "Organize seu trabalho", text: "Cadastre clientes e assinaturas, registre despesas e confirme os recebimentos. O caixa profissional tem seu próprio acompanhamento." },
  { path: "/goals", title: "Crie suas metas", text: "Defina um objetivo e registre os valores guardados para acompanhar seu progresso." },
  { path: "/insights", title: "Peça uma análise", text: "Gere uma leitura dos dados cadastrados e veja sugestões para revisar seu planejamento." },
  { path: "/configuracoes", title: "Gerencie sua conta", text: "Revise a segurança da sua conta, reabra o assistente inicial ou fale com o suporte. O Tutorial fica disponível no cabeçalho do Dashboard." },
]

const StartTour = createContext<((dashboardOnly: boolean) => void) | null>(null)
const pageHeading = '[data-tour-page] h1, [data-tour-page] h2'

export function TutorialButton({ className, dashboardOnly = false }: { className?: string; dashboardOnly?: boolean }) {
  const start = useContext(StartTour)
  if (!start) return null

  return (
    <Button type="button" variant="outline" onClick={() => start(dashboardOnly)} className={className} data-tour-launcher aria-haspopup="dialog">
      <GlowingPoint />
      Tutorial
    </Button>
  )
}

function GlowingPoint() {
  return (
    <span aria-hidden="true" className="relative inline-flex size-2.5 shrink-0">
      <span className="absolute inset-0 rounded-full bg-primary/70 motion-safe:animate-ping" />
      <span className="relative size-full rounded-full bg-primary shadow-[0_0_12px_var(--primary)]" />
    </span>
  )
}

export function SiteTour({ children }: { children: ReactNode }) {
  const [dashboardOnly, setDashboardOnly] = useState(false)
  const [index, setIndex] = useState<number | null>(null)
  const [spot, setSpot] = useState<{ top: number; left: number; width: number; height: number } | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const step = index == null ? null : steps[index]
  const total = dashboardOnly ? steps.findIndex(item => item.path !== dashboard) : steps.length

  function goTo(next: number) {
    setSpot(null)
    setIndex(next)
    const path = steps[next].path
    if (path !== pathname) void navigate(path, { replace: pathname !== dashboard || path === dashboard })
  }

  useEffect(() => {
    if (!step) return
    const onBack = () => setIndex(null)
    window.addEventListener("popstate", onBack)
    return () => window.removeEventListener("popstate", onBack)
  }, [step])

  useEffect(() => {
    if (!step || step.path !== pathname) return
    const page = document.querySelector("[data-tour-page]")
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const targetSelector = step.target ? `[data-tour="${step.target}"]` : pageHeading
    let target: HTMLElement | null = null
    let frame = 0
    const resize = new ResizeObserver(schedule)

    function place() {
      const nextTarget = document.querySelector<HTMLElement>(targetSelector) ?? document.querySelector<HTMLElement>(pageHeading)
      if (nextTarget !== target) {
        if (target) resize.unobserve(target)
        target = nextTarget
        if (target) {
          resize.observe(target)
          window.scrollTo({
            top: Math.max(0, window.scrollY + target.getBoundingClientRect().top - 76),
            behavior: reducedMotion ? "instant" : "smooth",
          })
        }
      }

      const box = target?.getBoundingClientRect()
      if (!box || !box.height || !box.width) {
        setSpot(null)
        return
      }

      const top = Math.max(8, box.top - 6)
      const left = Math.max(8, box.left - 6)
      const bottom = Math.min(box.bottom + 6, (panel.current?.getBoundingClientRect().top ?? window.innerHeight) - 12)
      const right = Math.min(box.right + 6, window.innerWidth - 8)
      setSpot(bottom > top && right > left ? { top, left, width: right - left, height: bottom - top } : null)
    }

    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(place)
    }

    const mutation = new MutationObserver(schedule)
    if (page) mutation.observe(page, { childList: true, subtree: true })
    if (panel.current) resize.observe(panel.current)
    window.addEventListener("scroll", schedule, true)
    window.addEventListener("resize", schedule)
    schedule()

    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      mutation.disconnect()
      window.removeEventListener("scroll", schedule, true)
      window.removeEventListener("resize", schedule)
    }
  }, [step, pathname])

  useEffect(() => {
    if (step) title.current?.focus({ preventScroll: true })
  }, [step])

  return (
    <StartTour.Provider value={onlyDashboard => { setDashboardOnly(onlyDashboard); goTo(0) }}>
      {children}
      {step && <div aria-hidden="true" className="h-72" />}
      <Dialog.Root open={step !== null} onOpenChange={open => { if (!open) { setIndex(null); setSpot(null) } }}>
        {step && index != null && (
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[200] overflow-hidden">
              {spot ? (
                <div aria-hidden="true" className="absolute rounded-xl border-2 border-primary shadow-[0_0_0_9999px_rgb(0_0_0/65%)]" style={spot}>
                  <div className="absolute -top-2.5 left-3 flex size-5 items-center justify-center rounded-full bg-bg">
                    <GlowingPoint />
                  </div>
                </div>
              ) : <div className="absolute inset-0 bg-black/65" />}
            </Dialog.Overlay>
            <Dialog.Content
              ref={panel}
              className="fixed inset-x-0 bottom-0 z-[201] mx-auto max-h-[58dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-border bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-text shadow-xl sm:bottom-6 sm:w-[calc(100%_-_2rem)] sm:rounded-2xl sm:p-5"
              onOpenAutoFocus={event => { event.preventDefault(); title.current?.focus({ preventScroll: true }) }}
              onCloseAutoFocus={event => {
                event.preventDefault()
                const launcher = document.querySelector<HTMLElement>("[data-tour-launcher]")
                if (launcher) launcher.focus()
                else {
                  const heading = document.querySelector<HTMLElement>(pageHeading)
                  heading?.setAttribute("tabindex", "-1")
                  heading?.focus({ preventScroll: true })
                }
              }}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-medium text-primary"><GlowingPoint /> Tutorial · {index + 1} de {total}</span>
                <Dialog.Close asChild><Button variant="ghost" size="sm" type="button" className="h-7 px-2 text-xs">Sair do tutorial</Button></Dialog.Close>
              </div>
              <Dialog.Title ref={title} tabIndex={-1} className="text-lg font-semibold outline-none">{step.title}</Dialog.Title>
              <Dialog.Description className="mt-2 text-sm leading-relaxed text-muted">{step.text}</Dialog.Description>
              {dashboardOnly && index === total - 1 && <p className="mt-2 text-xs text-muted">Aplique suas alterações e abra o tutorial novamente para visitar as outras páginas.</p>}
              <div className="mt-4 flex justify-between gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => goTo(index - 1)} disabled={index === 0}>Anterior</Button>
                {index === total - 1
                  ? <Dialog.Close asChild><Button type="button" size="sm">Concluir</Button></Dialog.Close>
                  : <Button type="button" size="sm" onClick={() => goTo(index + 1)}>Próximo</Button>}
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </StartTour.Provider>
  )
}
