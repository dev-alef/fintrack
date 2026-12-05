import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ArrowDownToLine } from "lucide-react"
import api from "../services/api"
import { PlanningActions } from "@/components/planning-actions"
import type { AnnualPlanning } from "@/hooks/useAnnualPlanning"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

const separator = "border-l border-border"
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]

export type CartaoDoAno = {
  id: string
  name: string
  color: string
  created_year?: number | null
  created_month?: number | null
  monthly_breakdown?: { month: number; amount: string | number; paid?: boolean }[]
}

export type LinhaDoAno = {
  month: number
  estimated_income: string | null
  balance?: string | null
  total_fixed_bills: string
  open_fixed_bills?: string
  total_card_expenses: string
}

/**
 * Planejamento do ano inteiro numa tela só.
 *
 * # Por que existe
 *
 * Para saber onde o ano termina, é preciso ter receita e fatura de cada mês
 * até dezembro. Antes disso só dava para preencher um mês de cada vez,
 * trocando o seletor e recarregando a tela a cada um — doze vezes. Ninguém faz
 * isso, e sem isso a visão anual fica pela metade.
 *
 * A tabela anual já existia aqui, só que apenas para leitura. Torná-la
 * editável foi de propósito, em vez de criar uma tela nova: é a mesma tabela
 * que a pessoa já usa para olhar o ano, no mesmo lugar.
 *
 * # Duas naturezas de dado, dois comportamentos
 *
 * **Valores** (receita, fatura) são planejamento: mudam em rascunho e só vão
 * ao servidor quando você confirma. Dá para preencher doze meses e revisar
 * antes de gravar.
 *
 * **Pago** é fato consumado, como nas contas fixas: marcou, gravou. Segurar
 * isso num rascunho faria a pessoa marcar a fatura, sair da tela e descobrir
 * depois que não tinha salvo.
 */
export function PlanejamentoAnual({
  ano,
  mesAtual,
  cartoes,
  linhas,
  formata,
  planning,
}: {
  ano: number
  mesAtual: number
  cartoes: CartaoDoAno[]
  linhas: LinhaDoAno[]
  formata: (valor: number) => string
  planning: AnnualPlanning
}) {
  const qc = useQueryClient()
  const { valorAtual, editaReceita, editaCartao, repetirParaBaixo } = planning

  // Contas fixas valem para todos os meses - o resumo anual as soma sem filtro
  // de mês. Por isso não há coluna editável para elas aqui: mexer numa conta
  // fixa muda o ano inteiro, e isso se faz na lista acima, não célula a célula.
  const fixasPorMes = Number(linhas[0]?.total_fixed_bills || 0)

  const acumulado = planning.previsao

  const marcarFatura = useMutation({
    mutationFn: (d: { cardId: string; month: number; paid: boolean }) =>
      api.post("/finance/cards/expenses/toggle", { ...d, year: ano }),
    onSuccess: () => {
      for (const k of ["annual", "expenses", "annualSummary", "cardPayoff", "threeMonthForecast"]) {
        qc.invalidateQueries({ queryKey: [k] })
      }
    },
  })

  const totalReceita = MESES.reduce((s, _, i) => s + Number(valorAtual(i + 1).receita || 0), 0)

  // So os meses planejados, igual as linhas acima: mes sem receita mostra "—"
  // e nao entra nos totais. Fatura preenchida sem receita estimada continua
  // visivel no campo, mas nao entra no acumulado de meses planejados.
  const mesesPlanejados = MESES.filter((_, i) => valorAtual(i + 1).receita !== "").length
  const totalFixas = fixasPorMes * mesesPlanejados
  const totalGastos = MESES.reduce((s, _, i) => {
    const v = valorAtual(i + 1)
    if (v.receita === "") return s
    const cart = cartoes.reduce((a, c) => a + Number(v.cartoes[c.id] || 0), 0)
    return s + cart + fixasPorMes
  }, 0)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Alterar a receita de um mês repete o valor até dezembro. As faturas continuam individuais;
          use <ArrowDownToLine className="inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" /> para repetir também as faturas preenchidas.
        </p>
        <p className="basis-full text-xs text-muted">
          “Resultado do orçamento” é receita menos todas as contas fixas e faturas daquele mês. O “Saldo acumulado previsto” parte do Saldo Atual e desconta somente os valores em aberto; a receita entra apenas nos meses seguintes. Faturas vazias valem R$ 0,00. Preencha o saldo e as receitas futuras para completar a previsão. Confira a prévia e clique em Aplicar alterações para salvar.
        </p>

        <PlanningActions planning={planning} />
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        <Table className="[&_td]:px-3 [&_th]:px-3" aria-label={`Planejamento do ano de ${ano}`}>
          <TableHeader className="bg-surface-2">
            <TableRow className="whitespace-nowrap text-xs">
              <TableHead scope="col" rowSpan={2} className="sticky left-0 z-10 bg-surface-2">Mês</TableHead>
              <TableHead scope="col" rowSpan={2} className={cn(separator, "text-right")}>Receita estimada</TableHead>
              {cartoes.length > 0 && <TableHead scope="colgroup" colSpan={cartoes.length} className={cn(separator, "h-9 text-center")}>Faturas por cartão</TableHead>}
              <TableHead scope="colgroup" colSpan={2} className={cn(separator, "h-9 text-center")}>Despesas</TableHead>
              <TableHead scope="colgroup" colSpan={2} className={cn(separator, "h-9 text-center")}>Resultados</TableHead>
              <TableHead scope="col" rowSpan={2} className={separator}>Repetir</TableHead>
            </TableRow>
            <TableRow className="whitespace-nowrap">
              {cartoes.map(card => (
                <TableHead scope="col" key={card.id} className={cn(separator, "h-10 text-right text-text")}>
                  <span className="inline-block h-2 w-2 rounded-full align-middle" style={{ backgroundColor: card.color }} aria-hidden="true" /> {card.name}
                </TableHead>
              ))}
              <TableHead scope="col" className={cn(separator, "h-10 text-right")}>Contas fixas</TableHead>
              <TableHead scope="col" className={cn(separator, "h-10 text-right")}>Gastos</TableHead>
              <TableHead scope="col" className={cn(separator, "h-10 whitespace-normal text-right")}>Resultado do orçamento</TableHead>
              <TableHead scope="col" className={cn(separator, "h-10 whitespace-normal text-right")}>Saldo acumulado previsto</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {MESES.map((nome, i) => {
              const mes = i + 1
              const v = valorAtual(mes)
              const receita = Number(v.receita || 0)
              const cart = cartoes.reduce((a, c) => a + Number(v.cartoes[c.id] || 0), 0)
              // Sem receita, o mês ainda não foi planejado: mostrar "sobra
              // negativa" das contas fixas assustaria sem significar nada.
              const sobra = v.receita ? receita - cart - fixasPorMes : 0
              const ehAtual = mes === mesAtual
              const editado = planning.editado(mes)

              return (
                <TableRow
                  key={nome}
                  className={cn("odd:bg-surface-2/35 [&>td]:py-2", ehAtual && "bg-primary/10 odd:bg-primary/10", editado && "bg-warning/5 odd:bg-warning/5")}
                >
                  <th scope="row" className={cn("sticky left-0 z-10 bg-surface px-4 py-2 text-left font-medium", ehAtual ? "font-bold text-primary" : "text-text")}>
                    {nome}
                  </th>

                  <TableCell className="border-l border-border text-right">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      inputMode="decimal"
                      value={v.receita}
                      onChange={(e) => editaReceita(mes, e.target.value)}
                      placeholder="—"
                      aria-label={`Receita estimada de ${nome}`}
                      className="w-24 rounded-md border border-border bg-field px-2 py-1 text-right text-sm text-text tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </TableCell>

                  {cartoes.map((c) => {
                    const persisted = c.monthly_breakdown?.find((x) => x.month === mes)
                    const pago = persisted?.paid ?? false
                    const temValor = Number(v.cartoes[c.id] || 0) > 0
                    const valorSalvo = persisted != null && Number(persisted.amount) === Number(v.cartoes[c.id])
                    return (
                      <TableCell key={c.id} className="border-l border-border text-right">
                        <div className="flex items-center justify-end gap-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            inputMode="decimal"
                            value={v.cartoes[c.id] ?? "0"}
                            onChange={(e) => editaCartao(mes, c.id, e.target.value)}
                            onBlur={e => { if (!e.target.value) editaCartao(mes, c.id, "0") }}
                            placeholder="0"
                            aria-label={`Fatura ${c.name} de ${nome}`}
                            className="w-20 rounded-md border border-border bg-field px-2 py-1 text-right text-sm text-text tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                          />
                          {/* Só aparece com fatura lançada: marcar "pago" numa
                              fatura vazia não quer dizer nada.

                              Mesmo ponto redondo das contas fixas no painel -
                              é a mesma ação, e um controle de aparência
                              diferente pareceria outra coisa. */}
                          {temValor && (
                            <button
                              type="button"
                              disabled={!valorSalvo || marcarFatura.isPending}
                              title={!valorSalvo ? 'Aplique o valor da fatura antes de marcar o pagamento' : undefined}
                              onClick={() => marcarFatura.mutate({ cardId: c.id, month: mes, paid: !pago })}
                              aria-pressed={pago}
                              aria-label={`Fatura ${c.name} de ${nome} paga`}
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40"
                              style={{ background: pago ? "var(--success)" : "transparent" }}
                            >
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ background: pago ? "var(--surface)" : "transparent" }}
                              />
                            </button>
                          )}
                        </div>
                      </TableCell>
                    )
                  })}

                  <TableCell className="border-l border-border text-right text-muted tabular-nums">
                    {v.receita ? formata(fixasPorMes) : "—"}
                  </TableCell>

                  <TableCell className="border-l border-border text-right text-expense tabular-nums">
                    {v.receita ? formata(cart + fixasPorMes) : "—"}
                  </TableCell>

                  <TableCell
                    className={cn("border-l border-border text-right tabular-nums", sobra >= 0 ? "text-income" : "text-expense")}
                  >
                    {v.receita ? formata(sobra) : "—"}
                  </TableCell>

                  <TableCell className="border-l border-border text-right tabular-nums" style={{color:(acumulado.months.find(m=>m.month===mes)?.balance ?? 0)<0?"var(--expense)":"var(--income)"}}>
                    {mes < mesAtual ? "—" : acumulado.months.find(m=>m.month===mes)?.balance == null ? "Incompleto" : formata(acumulado.months.find(m=>m.month===mes)!.balance!)}
                  </TableCell>
                  <TableCell className="border-l border-border text-right">
                    {mes < 12 && (
                      <button
                        type="button"
                        onClick={() => repetirParaBaixo(mes)}
                        title={`Repetir ${nome} até dezembro`}
                        aria-label={`Repetir os valores de ${nome} até dezembro`}
                        className="rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-text"
                      >
                        <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}

          </TableBody>
          <TableFooter>
            <TableRow className="font-bold whitespace-nowrap">
              <th scope="row" className="sticky left-0 z-10 bg-surface-2 px-4 text-left text-text">Total planejado</th>
              <TableCell className="border-l border-border text-right text-income tabular-nums">{formata(totalReceita)}</TableCell>
              {cartoes.map((c) => (
                <TableCell key={c.id} className="border-l border-border text-right tabular-nums" style={{ color: c.color }}>
                  {formata(MESES.reduce((s, _, i) => {
                    const v = valorAtual(i + 1)
                    return v.receita === "" ? s : s + Number(v.cartoes[c.id] || 0)
                  }, 0))}
                </TableCell>
              ))}
              <TableCell className="border-l border-border text-right text-muted tabular-nums">{formata(totalFixas)}</TableCell>
              <TableCell className="border-l border-border text-right text-expense tabular-nums">{formata(totalGastos)}</TableCell>
              <TableCell
                className={cn(
                  "border-l border-border text-right tabular-nums",
                  totalReceita - totalGastos >= 0 ? "text-income" : "text-expense",
                )}
              >
                {formata(totalReceita - totalGastos)}
              </TableCell>
              <TableCell />
              <TableCell />
            </TableRow>
          </TableFooter>
        </Table>
      </div>
      <PlanningActions planning={planning} />
    </div>
  )
}
