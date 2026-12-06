import { useEffect, useRef, useState, type FormEvent } from "react"
import { Send, Sparkles } from "lucide-react"
import api from "@/services/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

const EXEMPLO = "Pergunte à IA quanto você pode gastar sem comprometer as contas que você tem que pagar"
const PERGUNTA = "Quanto posso gastar sem comprometer as contas que tenho que pagar?"

type Turno = { question: string; answer: string }

export function DashboardAiChat() {
  const [texto, setTexto] = useState("")
  const [turnos, setTurnos] = useState<Turno[]>([])
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState("")
  const entrada = useRef<HTMLTextAreaElement>(null)
  const conversa = useRef<HTMLDivElement>(null)
  const emCurso = useRef(false)

  useEffect(() => {
    if (conversa.current) conversa.current.scrollTop = conversa.current.scrollHeight
  }, [turnos, enviando])

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = texto.trim()
    if (!question || emCurso.current) return

    emCurso.current = true
    setEnviando(true)
    setErro("")
    try {
      const { data } = await api.post<{ answer: string }>("/insights/chat", { question, history: turnos.slice(-4) })
      setTurnos(atual => [...atual, { question, answer: data.answer }])
      setTexto("")
    } catch (error: unknown) {
      const mensagem = (error as { response?: { data?: { error?: string } } })?.response?.data?.error
      setErro(mensagem || "Não foi possível enviar sua pergunta. Tente novamente.")
    } finally {
      emCurso.current = false
      setEnviando(false)
    }
  }

  return (
    <Card className="min-w-0" role="region" aria-labelledby="dashboard-chat-title">
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-link">
            <Sparkles className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h3 id="dashboard-chat-title" className="text-sm font-semibold text-text">Converse com a IA</h3>
            <p className="text-xs text-muted">O Gemini usa os dados salvos do mês atual para responder.</p>
          </div>
        </div>

        <div ref={conversa} role="log" aria-label="Conversa com a IA"
          className={turnos.length ? "max-h-72 space-y-3 overflow-y-auto rounded-lg border border-border bg-bg p-3" : "sr-only"}>
          {turnos.map(({ question, answer }, index) => (
            <div key={index} className="flex flex-col gap-2 text-sm [overflow-wrap:anywhere]">
              <p className="max-w-[95%] self-end whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-text sm:max-w-[80%]">
                <span className="sr-only">Você. </span>{question}
              </p>
              <p className="max-w-[95%] self-start whitespace-pre-wrap rounded-lg border border-border bg-surface px-3 py-2 text-text sm:max-w-[85%]">
                <span className="sr-only">Provisão. </span>{answer}
              </p>
            </div>
          ))}
        </div>

        <button type="button" disabled={enviando}
          className="cursor-pointer rounded-lg border border-border px-2.5 py-1.5 text-left text-xs text-link transition-colors enabled:hover:border-primary enabled:hover:bg-surface-2 disabled:opacity-50 motion-reduce:transition-none"
          onClick={() => { setTexto(PERGUNTA); entrada.current?.focus() }}>
          {EXEMPLO}
        </button>

        <form onSubmit={enviar} className="flex flex-wrap items-end gap-2">
          <label htmlFor="dashboard-chat-question" className="sr-only">Sua pergunta para a IA</label>
          <textarea
            ref={entrada} id="dashboard-chat-question" rows={2} maxLength={1000} value={texto} readOnly={enviando}
            onChange={event => setTexto(event.target.value)}
            placeholder="Digite sua pergunta"
            className="min-h-12 min-w-0 flex-1 resize-y rounded-lg border border-border bg-field px-3 py-2 text-sm text-text placeholder:text-muted"
          />
          <Button type="submit" className="gap-2" disabled={enviando || !texto.trim()}>
            <Send className="size-4" aria-hidden="true" /> Enviar
          </Button>
        </form>
        {enviando && <p role="status" className="text-xs text-muted">A IA está preparando a resposta…</p>}
        {erro && <p role="alert" className="text-xs text-danger">{erro}</p>}
      </CardContent>
    </Card>
  )
}
