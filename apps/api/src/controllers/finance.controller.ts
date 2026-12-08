import { Request, Response } from 'express'
import { z } from 'zod'
import * as S from '../services/finance.service'

const uid = (req: Request) => req.user!.userId
const isNotFound = (err: unknown) => err instanceof Error && /não encontrad[oa]$/.test(err.message)

// CARTÕES
export async function getCards(req: Request, res: Response) {
  try { res.json(await S.listCards(uid(req))) }
  catch { res.status(500).json({ error: 'Erro interno' }) }
}
export async function addCard(req: Request, res: Response) {
  try { res.status(201).json(await S.createCard(uid(req), req.body)) }
  catch { res.status(500).json({ error: 'Erro interno' }) }
}
export async function editCard(req: Request, res: Response) {
  try { res.json(await S.updateCard(req.params.id, uid(req), req.body)) }
  catch (err) { res.status(400).json({ error: err instanceof Error ? err.message : 'Erro' }) }
}
export async function removeCard(req: Request, res: Response) {
  try { await S.deleteCard(req.params.id, uid(req)); res.json({ ok: true }) }
  catch { res.status(500).json({ error: 'Erro interno' }) }
}

// FATURAS
export async function getExpenses(req: Request, res: Response) {
  try {
    const { month, year } = req.query
    res.json(await S.getCardExpenses(uid(req), Number(month), Number(year)))
  } catch { res.status(500).json({ error: 'Erro interno' }) }
}
export async function setExpense(req: Request, res: Response) {
  try {
    const { cardId, month, year, amount } = req.body
    res.json(await S.upsertCardExpense(uid(req), cardId, Number(month), Number(year), Number(amount)))
  } catch (err) {
    if (isNotFound(err)) { res.status(404).json({ error: (err as Error).message }); return }
    console.error(err)
    res.status(500).json({ error: 'Erro interno' })
  }
}
export async function getCardAnnual(req: Request, res: Response) {
  try {
    const { year } = req.query
    res.json(await S.getCardAnnualTotal(uid(req), Number(year)))
  } catch { res.status(500).json({ error: 'Erro interno' }) }
}
export async function getCardPayoff(req: Request, res: Response) {
  try { res.json(await S.getCardPayoffMonths(uid(req))) }
  catch { res.status(500).json({ error: 'Erro interno' }) }
}

export async function getPayoffProjection(req: Request, res: Response) {
  const parsed = z.object({
    month: z.coerce.number().int().min(1).max(12),
    year: z.coerce.number().int().min(2000).max(2100),
  }).safeParse(req.query)
  if (!parsed.success) { res.status(400).json({ error: 'Mês e ano inválidos' }); return }
  try { res.json(await S.getCardPayoffProjection(uid(req), parsed.data)) }
  catch { res.status(500).json({ error: 'Não foi possível calcular a projeção' }) }
}

// DESPESAS FIXAS
export async function getBills(req: Request, res: Response) {
  try { res.json(await S.listBills(uid(req))) }
  catch { res.status(500).json({ error: 'Erro interno' }) }
}
export async function addBill(req: Request, res: Response) {
  try { res.status(201).json(await S.createBill(uid(req), req.body)) }
  catch { res.status(500).json({ error: 'Erro interno' }) }
}
export async function editBill(req: Request, res: Response) {
  try { res.json(await S.updateBill(req.params.id, uid(req), req.body)) }
  catch (err) { res.status(400).json({ error: err instanceof Error ? err.message : 'Erro' }) }
}
export async function removeBill(req: Request, res: Response) {
  try { await S.deleteBill(req.params.id, uid(req)); res.json({ ok: true }) }
  catch { res.status(500).json({ error: 'Erro interno' }) }
}

// PAGAMENTOS
export async function getPayments(req: Request, res: Response) {
  try {
    const { month, year } = req.query
    res.json(await S.getBillPayments(uid(req), Number(month), Number(year)))
  } catch { res.status(500).json({ error: 'Erro interno' }) }
}
export async function togglePayment(req: Request, res: Response) {
  try {
    const { billId, month, year, paid } = req.body
    res.json(await S.toggleBillPayment(uid(req), billId, Number(month), Number(year), Boolean(paid)))
  } catch (err) {
    if (isNotFound(err)) { res.status(404).json({ error: (err as Error).message }); return }
    console.error(err)
    res.status(500).json({ error: 'Erro interno' })
  }
}

// CONFIG MENSAL
export async function getConfig(req: Request, res: Response) {
  try {
    const { month, year } = req.query
    res.json(await S.getMonthlyConfig(uid(req), Number(month), Number(year)))
  } catch { res.status(500).json({ error: 'Erro interno' }) }
}
export async function setConfig(req: Request, res: Response) {
  try {
    const { month, year, ...data } = req.body
    res.json(await S.upsertMonthlyConfig(uid(req), Number(month), Number(year), data))
  } catch { res.status(500).json({ error: 'Erro interno' }) }
}
export async function getAnnual(req: Request, res: Response) {
  try {
    const { year } = req.query
    res.json(await S.getAnnualSummary(uid(req), Number(year)))
  } catch { res.status(500).json({ error: 'Erro interno' }) }
}

// PLANEJAMENTO DO ANO
export async function toggleCardExpense(req: Request, res: Response) {
  try {
    const { cardId, month, year, paid } = req.body
    res.json(
      await S.toggleCardExpensePayment(uid(req), cardId, Number(month), Number(year), Boolean(paid)),
    )
  } catch (err) {
    if (isNotFound(err)) { res.status(404).json({ error: (err as Error).message }); return }
    console.error(err)
    res.status(500).json({ error: 'Erro interno' })
  }
}

/**
 * Validação com Zod aqui, e não no estilo solto dos endpoints vizinhos.
 *
 * O corpo é uma lista aninhada vinda de uma tela que edita doze meses de uma
 * vez: um `Number(undefined)` virando NaN no meio disso grava sujeira em massa,
 * e o erro só apareceria semanas depois, num mês que ninguém estava olhando.
 */
const planejamentoSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  meses: z
    .array(
      z.object({
        month: z.number().int().min(1).max(12),
        estimated_income: z.number().min(0).nullable().optional(),
        balance: z.number().nullable().optional(),
        cards: z
          .array(z.object({ cardId: z.string().uuid(), amount: z.number().min(0) }))
          .optional(),
      }),
    )
    .min(1),
})

export async function salvarPlanejamento(req: Request, res: Response) {
  try {
    const dados = planejamentoSchema.parse(req.body)
    res.json(await S.salvaPlanejamento(uid(req), dados.year, dados.meses))
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues[0].message })
      return
    }
    if (isNotFound(err)) { res.status(404).json({ error: (err as Error).message }); return }
    console.error(err)
    res.status(500).json({ error: 'Erro interno' })
  }
}

export async function getThreeMonthForecast(req: Request, res: Response) {
  const parsed = z.object({ month: z.coerce.number().int().min(1).max(12), year: z.coerce.number().int().min(2000).max(2099) }).safeParse(req.query)
  if (!parsed.success) { res.status(400).json({ error: 'Mês e ano inválidos' }); return }
  try { res.json(await S.getThreeMonthForecast(uid(req), parsed.data)) }
  catch { res.status(500).json({ error: 'Não foi possível calcular a previsão' }) }
}

const monthDay = z.number().int().min(1).max(31)
const spendingRequest = z.object({
  remaining_income: z.string().regex(/^\d{1,12}(\.\d{1,2})?$/).optional(),
  salary_day: monthDay.nullable().optional(),
  remaining_income_day: monthDay.optional(),
}).strict()

export async function getSalaryDay(req: Request, res: Response) {
  try { res.json({ salary_day: await S.getSalaryDay(uid(req)) }) }
  catch { res.status(500).json({ error: 'Não foi possível carregar o dia do salário.' }) }
}

export async function getSpendingLimit(req: Request, res: Response) {
  const parsed = spendingRequest.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: 'Confira o valor e os dias de recebimento.' }); return }
  const { remaining_income, salary_day, remaining_income_day } = parsed.data
  try { res.json(await S.getSpendingLimit(uid(req), remaining_income, { salaryDay: salary_day, remainingIncomeDay: remaining_income_day })) }
  catch { res.status(500).json({ error: 'Não foi possível calcular o limite de gastos.' }) }
}
