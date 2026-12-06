const MES_CURTO = new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" })
const MES_LONGO = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" })
const ESCALA = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 2 })

const SERIES = [
  { campo: "entrou", titulo: "Receita estimada", cor: "var(--income)" },
  { campo: "saiu", titulo: "Contas e faturas", cor: "var(--expense)" },
] as const

export type MesDoAno = { mes: number; entrou: number; saiu: number }

type Props = {
  dados: MesDoAno[]
  mesAtual: number
  onMesChange: (mes: number) => void
  formata: (valor: number) => string
}

export function GraficoAno({ dados, mesAtual, onMesChange, formata }: Props) {
  const valores = dados.flatMap(({ entrou, saiu }) => [entrou, saiu])
  const minimo = Math.min(0, ...valores)
  const maximo = Math.max(0, ...valores)
  const intervalo = (maximo - minimo || 1000) / 4
  const magnitude = 10 ** Math.floor(Math.log10(intervalo))
  const passo = Math.ceil(intervalo / magnitude) * magnitude
  const primeiro = Math.floor(minimo / passo)
  const ultimo = Math.max(primeiro + 1, Math.ceil(maximo / passo), maximo === minimo ? 4 : 0)
  const altura = 160
  const largura = dados.length * 40
  const x = (indice: number) => indice * 40 + 20
  const y = (valor: number) => altura * (ultimo - valor / passo) / (ultimo - primeiro)
  const marcas = Array.from({ length: ultimo - primeiro + 1 }, (_, i) => (ultimo - i) * passo)
  const indiceAtual = dados.findIndex(dado => dado.mes === mesAtual)
  const atual = dados[indiceAtual]
  const diferenca = atual ? Math.round((atual.entrou - atual.saiu) * 100) / 100 : 0

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-4 sm:p-6" aria-label="Entradas e saídas no ano">
      <h2 className="text-xl text-text" style={{ fontFamily: "var(--font-heading)" }}>
        Entradas e saídas no ano
      </h2>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {SERIES.map(serie => (
          <span key={serie.campo} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: serie.cor }} aria-hidden="true" />
            {serie.titulo}
          </span>
        ))}
      </div>

      {dados.length > 0 && (
        <>
          <div className="mt-5 grid grid-cols-[2.75rem_minmax(0,1fr)]">
            <div className="relative mb-7 text-[10px] whitespace-nowrap text-muted" aria-hidden="true">
              {marcas.map(valor => (
                <span key={valor} className="absolute -translate-y-1/2" style={{ top: `${100 * y(valor) / altura}%` }}>
                  {ESCALA.format(valor)}
                </span>
              ))}
            </div>
            <div className="relative h-44 sm:h-48" role="group" aria-label="Selecione um mês. Escala em reais.">
              <div
                className="absolute inset-0 grid"
                style={{ gridTemplateColumns: `repeat(${dados.length}, minmax(0, 1fr))` }}
              >
                {dados.map(({ mes }) => {
                  const data = new Date(Date.UTC(2000, mes - 1, 1))
                  const selecionado = mes === mesAtual
                  return (
                    <button
                      key={mes}
                      type="button"
                      aria-label={MES_LONGO.format(data)}
                      aria-pressed={selecionado}
                      onClick={() => onMesChange(mes)}
                      className="flex min-w-0 cursor-pointer items-end justify-center rounded-md pb-0.5 text-[10px] text-muted transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-surface-2 aria-pressed:font-semibold aria-pressed:text-link sm:text-xs motion-reduce:transition-none"
                    >
                      {MES_CURTO.format(data).replace(".", "")}
                    </button>
                  )
                })}
              </div>
              <svg
                viewBox={`0 0 ${largura} ${altura}`}
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-x-0 top-0 h-[calc(100%-1.75rem)] w-full overflow-visible"
                aria-hidden="true"
              >
                {marcas.map(valor => (
                  <line key={valor} x1="0" x2={largura} y1={y(valor)} y2={y(valor)}
                    stroke={valor === 0 ? "var(--text-3)" : "var(--border)"}
                    strokeDasharray={valor === 0 ? undefined : "3 4"} />
                ))}
                {atual && <line x1={x(indiceAtual)} x2={x(indiceAtual)} y1="0" y2={altura}
                  stroke="var(--link)" strokeDasharray="4 4" />}
                {SERIES.map(serie => (
                  <polyline key={serie.campo} fill="none" stroke={serie.cor} strokeWidth="2.5"
                    strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"
                    points={dados.map((dado, indice) => `${x(indice)},${y(dado[serie.campo])}`).join(" ")} />
                ))}
              </svg>
              {atual && (
                <div className="pointer-events-none absolute inset-x-0 top-0 bottom-7" aria-hidden="true">
                  {SERIES.map(serie => (
                    <span key={serie.campo} className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface"
                      style={{
                        left: `${100 * x(indiceAtual) / largura}%`,
                        top: `${100 * y(atual[serie.campo]) / altura}%`,
                        backgroundColor: serie.cor,
                      }} />
                  ))}
                </div>
              )}
            </div>
          </div>

          {atual && (
            <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3" aria-live="polite" aria-atomic="true">
              {[
                ...SERIES.map(serie => ({ titulo: serie.titulo, cor: serie.cor, valor: atual[serie.campo] })),
                { titulo: "Diferença no mês", cor: diferenca >= 0 ? "var(--income)" : "var(--expense)", valor: diferenca },
              ].map(({ titulo, cor, valor }) => (
                <div key={titulo} className="min-w-0">
                  <dt className="text-[11px] text-muted">{titulo}</dt>
                  <dd className="break-words text-sm font-bold tabular-nums sm:text-base" style={{ color: cor }}>{formata(valor)}</dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
    </section>
  )
}
