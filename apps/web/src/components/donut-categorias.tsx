import { useState } from "react"
import { LoadingState } from "@/components/loading-state"

const CORES = ["var(--cat-1)", "var(--cat-2)", "var(--cat-3)", "var(--cat-4)", "var(--cat-5)", "var(--cat-6)"]
const PERCENTUAL = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 })

export type FatiaCategoria = { nome: string; valor: number }

type Props = {
  despesas: FatiaCategoria[]
  receitas: FatiaCategoria[]
  ano: number
  mes: number
  meses: string[]
  onMesChange: (mes: number) => void
  carregando: boolean
  erro: boolean
  formata: (valor: number) => string
}

export function DonutCategorias({ despesas, receitas, ano, mes, meses, onMesChange, carregando, erro, formata }: Props) {
  const [tipo, setTipo] = useState<"despesas" | "receitas">("despesas")
  const fatias = tipo === "receitas" ? receitas : despesas
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6" aria-label="Para onde foi">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl text-text" style={{ fontFamily: "var(--font-heading)" }}>Para onde foi</h2>
        <select
          aria-label="Mês das categorias"
          className="rounded-lg border border-border bg-field px-2 py-1.5 text-sm text-text focus-visible:outline-2 focus-visible:outline-ring"
          value={mes}
          onChange={event => onMesChange(Number(event.target.value))}
        >
          {meses.map((nome, i) => <option key={nome} value={i + 1}>{nome}</option>)}
        </select>
      </div>

      <div className="mt-2 flex gap-2" role="group" aria-label="Tipo de movimento por categoria">
        <button type="button" aria-pressed={tipo === "despesas"} onClick={() => setTipo("despesas")}
          className="rounded-md px-2 py-1 text-xs text-muted aria-pressed:bg-surface-2 aria-pressed:text-text">Despesas</button>
        <button type="button" aria-pressed={tipo === "receitas"} onClick={() => setTipo("receitas")}
          className="rounded-md px-2 py-1 text-xs text-muted aria-pressed:bg-surface-2 aria-pressed:text-text">Receitas</button>
      </div>
      {erro ? (
        <p role="alert" className="mt-4 text-sm text-muted">Não foi possível carregar as categorias do mês.</p>
      ) : carregando ? (
        <LoadingState title="Carregando categorias do mês…" variant="inline" className="mt-4" />
      ) : (
        <Distribuicao key={`${ano}-${mes}-${tipo}`} fatias={fatias} tipo={tipo} formata={formata} />
      )}
    </section>
  )
}

function Distribuicao({ fatias, tipo, formata }: { fatias: FatiaCategoria[]; tipo: "despesas" | "receitas"; formata: Props["formata"] }) {
  const [nomeSelecionado, selecionar] = useState<string>()
  const ordenadas = [...fatias].sort((a, b) => b.valor - a.valor)
  const total = ordenadas.reduce((soma, fatia) => soma + fatia.valor, 0)
  const selecionada = ordenadas.find(fatia => fatia.nome === nomeSelecionado) ?? ordenadas[0]

  if (!selecionada || total <= 0) {
    return <p className="mt-4 text-sm text-muted">Nenhuma {tipo === "receitas" ? "receita" : "despesa"} para este mês.</p>
  }

  let inicio = 0
  const segmentos = ordenadas.map((fatia, i) => {
    const tamanho = 100 * fatia.valor / total
    const espaco = ordenadas.length > 1 ? Math.min(1.2, tamanho / 4) : 0
    const segmento = { ...fatia, tamanho: tamanho - espaco, inicio: inicio + espaco / 2, cor: CORES[i % CORES.length] }
    inicio += tamanho
    return segmento
  })
  const percentual = PERCENTUAL.format(selecionada.valor / total)

  return (
    <>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
        <strong className="text-xl font-bold tabular-nums text-text">{formata(total)}</strong>
        {tipo === "receitas" ? "em receitas registradas" : "em despesas, contas fixas e faturas"}
      </p>

      <div className="mt-3 grid grid-cols-[minmax(5rem,7rem)_minmax(0,1fr)] items-start gap-3 sm:grid-cols-[minmax(7rem,9rem)_minmax(0,1fr)] sm:gap-4">
        <div className="relative aspect-square" aria-hidden="true">
          <svg viewBox="0 0 120 120" className="size-full">
            <g transform="rotate(-90 60 60)">
              {segmentos.map(({ nome, inicio, tamanho, cor }) => (
                <circle
                  key={nome} cx="60" cy="60" r="46" pathLength="100" fill="none" stroke={cor}
                  strokeDasharray={`${tamanho} 100`} strokeDashoffset={-inicio}
                  strokeWidth={nome === selecionada.nome ? 19 : 15}
                  opacity={nome === selecionada.nome ? 1 : 0.72}
                  onClick={() => selecionar(nome)}
                  className="cursor-pointer transition-[opacity,stroke-width] motion-reduce:transition-none"
                />
              ))}
            </g>
          </svg>
          <div className="pointer-events-none absolute inset-0 grid content-center justify-items-center">
            <strong className="text-base tabular-nums sm:text-xl">{percentual}</strong>
            <span className="text-[10px] text-muted">do mês</span>
          </div>
        </div>

        <ul className="grid min-w-0 gap-1">
          {segmentos.map(({ nome, valor, cor }) => (
            <li key={nome} className="min-w-0">
              <button
                type="button"
                onClick={() => selecionar(nome)}
                aria-pressed={nome === selecionada.nome}
                className="grid w-full min-w-0 cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-surface-2"
              >
                <span className="size-2.5 rounded-full" style={{ background: cor }} aria-hidden="true" />
                <span className="break-words">{nome}</span>
                <span className="font-semibold tabular-nums">{PERCENTUAL.format(valor / total)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-3 flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-border pt-2 text-xs"
        aria-live="polite" aria-atomic="true">
        <div className="min-w-0 break-words">
          <p>{selecionada.nome}</p>
          <p className="text-[11px] text-muted">{percentual} do mês</p>
        </div>
        <strong className="tabular-nums">{formata(selecionada.valor)}</strong>
      </div>
    </>
  )
}
