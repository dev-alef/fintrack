import { Request, Response } from 'express'
import { z } from 'zod'
import { chatWithInsights, generateInsights } from '../services/insights.service'

export async function getInsights(req: Request, res: Response): Promise<void> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: 'API de IA não configurada. Adicione GEMINI_API_KEY no .env' })
      return
    }
    const userId = req.user!.userId
    const result = await generateInsights(userId)
    res.json(result)
  } catch (err) {
    console.error('Erro nos insights:', err)
    res.status(500).json({ error: 'Erro ao gerar insights' })
  }
}

const question = z.string().trim().min(1).max(1000)
const chatInput = z.object({
  question,
  history: z.array(z.object({ question, answer: z.string().trim().min(1).max(4000) }).strict()).max(4).default([]),
}).strict()

export async function postInsightsChat(req: Request, res: Response): Promise<void> {
  const input = chatInput.safeParse(req.body)
  if (!input.success) {
    res.status(400).json({ error: 'Envie uma pergunta de até 1.000 caracteres.' })
    return
  }
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({ error: 'O chat com IA está indisponível no momento.' })
    return
  }
  try {
    res.json(await chatWithInsights(req.user!.userId, input.data.question, input.data.history))
  } catch {
    res.status(502).json({ error: 'A IA não conseguiu responder. Tente enviar a pergunta novamente.' })
  }
}
