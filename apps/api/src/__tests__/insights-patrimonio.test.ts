import { beforeEach, describe, expect, it, vi } from 'vitest'
import { chatWithInsights, generateInsights } from '../services/insights.service'

const { getSpendingLimit, getWealthPortfolio, getWealthGoals } = vi.hoisted(() => ({
  getSpendingLimit: vi.fn(), getWealthPortfolio: vi.fn(), getWealthGoals: vi.fn(),
}))
beforeEach(() => {
  getWealthPortfolio.mockReset().mockResolvedValue([
    { type_name: 'Reserva', total_invested: '900.00', total_current: '1000.00', wealth_current: '1000.00' },
    { type_name: 'Ações', total_invested: '300.00', total_current: '200.00', wealth_current: '200.00' },
  ])
  getWealthGoals.mockReset().mockResolvedValue([{ current_amount: '300.00', wealth_location: 'separate' }])
})
const state = vi.hoisted(() => ({ balance: '100.00' as string | null, invoices: [{card_id:'card',card_name:'Cartão',amount:'200.00',paid:false},{card_id:'paid',card_name:'Fatura paga',amount:'75.00',paid:true}] }))
beforeEach(() => { state.balance='100.00';state.invoices=[{card_id:'card',card_name:'Cartão',amount:'200.00',paid:false},{card_id:'paid',card_name:'Fatura paga',amount:'75.00',paid:true}];generateContent.mockReset();getSpendingLimit.mockReset() })
const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn(async (_prompt: string) => ({ response: { text: (): string => 'Análise de teste' } })) }))
vi.mock('@google/generative-ai', async importOriginal => ({ ...await importOriginal<typeof import('@google/generative-ai')>(), GoogleGenerativeAI: class { getGenerativeModel() { return { generateContent } } } }))
vi.mock('../services/transaction.service', () => ({ getSummary: async () => ({ totals: { total_income: '0', total_expense: '0' }, byCategory: [] }) }))
vi.mock('../services/finance.service', () => ({
  getSpendingLimit,
  getBillPayments: async () => [{ name: 'Luz', amount: '100.00', paid: false },{name:'Conta paga',amount:'50.00',paid:true}],
  getCardExpenses: async () => state.invoices,
  getCardAnnualTotal: async () => [{id:'card',name:'Cartão',created_year:2000,created_month:1},{id:'paid',name:'Fatura paga',created_year:2000,created_month:1}],
  getMonthlyConfig: async () => ({ estimated_income: '1000.00', balance: state.balance, investments: '99999.00' }),
}))
vi.mock('../services/investments.service', () => ({
  listInvestments: async () => [],
  getPortfolioSummary: getWealthPortfolio,
}))
vi.mock('../services/goals.service', () => ({ listGoals: getWealthGoals }))

describe('Patrimônio enviado à IA', () => {
  it('usa o valor atual da carteira e inclui metas uma vez, sem o campo manual antigo', async () => {
    const result = await generateInsights('alice')
    expect(result.summary.investments).toBe(1200)
    expect(result.summary.balance).toBe(-200)
    expect(result.summary.leftover).toBe(-200)
    expect(result.summary.patrimonio).toBe(1600)
    const prompt = generateContent.mock.calls[0][0]
    expect(prompt).toContain('Patrimônio total (Saldo Atual + valores à parte): R$ 1600.00')
    expect(prompt).toContain('Guardado em metas: R$ 300.00')
    expect(prompt).toContain('Reserva: investido')
    expect(prompt).not.toContain('99999')
    expect(prompt).toContain('Saldo Atual − contas fixas em aberto − faturas em aberto')
    expect(prompt).toContain('não deve ser somada novamente')
    expect(prompt).toContain('Fatura paga: R$ 75.00 — PAGA')
  })

  it('desconta os valores já representados e mantém os totais individuais', async () => {
    getWealthPortfolio.mockResolvedValueOnce([
      { type_name: 'Reserva', total_invested: '500.00', total_current: '500.00', wealth_current: '200.00' },
    ])
    getWealthGoals.mockResolvedValueOnce([
      { current_amount: '80.00', wealth_location: 'balance' },
      { current_amount: '200.00', wealth_location: 'investments' },
      { current_amount: '400.00', wealth_location: 'separate' },
    ])
    const result = await generateInsights('alice')
    expect(result.summary).toMatchObject({ patrimonio: 700, investments: 500, goals: 680 })
    expect(generateContent.mock.calls[0][0]).toContain('Metas contabilizadas à parte no patrimônio: R$ 400.00')
  })
})

it('informa dados ausentes à IA sem inventar saldo zero ou fatura inexistente', async () => {
  state.balance=null
  let result=await generateInsights('alice')
  expect(result.summary.balance).toBeNull()
  expect(result.summary.missing).toEqual(['Saldo Atual'])
  expect(generateContent.mock.calls[0][0]).toContain('Planejamento incompleto. Faltam: Saldo Atual')
  state.balance='500.00';state.invoices=[]
  result=await generateInsights('alice')
  expect(result.summary.balance).toBe(400)
  expect(result.summary.missing).toEqual([])
  expect(generateContent.mock.calls[1][0]).toContain('sem assumir zero nem afirmar um saldo previsto')
})

it('calcula o limite no servidor sem enviar valores financeiros ou respostas anteriores ao Gemini', async () => {
  const history = [{ question: 'Quanto posso gastar?', answer: 'Saldo pessoal: R$ 999,00.' }]
  const question = 'Quanto sobra pra gastar nos próximos meses?'
  getSpendingLimit.mockResolvedValue({
    months: [
      { year: 2031, month: 12, balance: '2846.00', month_end_spending_limit: '0.00', spending_limit: '2846.00', funding_gap: '0.00', missing: [] },
      { year: 2032, month: 1, balance: '825.40', spending_limit: '0.00', funding_gap: '2174.60', missing: [] },
      { year: 2032, month: 2, balance: '-50.10', spending_limit: '0.00', funding_gap: '2174.60', missing: [] },
      { year: 2032, month: 3, balance: null, spending_limit: null, funding_gap: null, missing: [{ month: 3, year: 2032, fields: ['Receita estimada'] }] },
    ],
  })
  generateContent.mockResolvedValue({
    response: { text: () => JSON.stringify({ kind: 'spending_limit', answer: 'Você pode gastar R$ 999,00.' }) },
  })

  const result = await chatWithInsights('alice', question, history)
  expect(result.answer).toContain('dezembro de 2031: R$ 2.846,00 de saldo previsto. Limite de gasto no fim do mês: R$ 0,00.')
  expect(result.answer).toContain('janeiro de 2032: R$ 825,40')
  expect(result.answer).toContain('fevereiro de 2032: faltam R$ 50,10')
  expect(result.answer).toContain('março de 2032: planejamento incompleto')
  expect(result.answer).not.toContain('999,00')
  expect(getSpendingLimit).toHaveBeenCalledWith('alice')
  expect(JSON.parse(generateContent.mock.calls[0][0])).toEqual({ perguntasAnteriores: [history[0].question], pergunta: question })
})

it('mantém a resposta do Gemini para perguntas conceituais sem consultar o orçamento', async () => {
  state.balance = null
  const answer = 'Saldo Atual é o dinheiro disponível hoje. Receita Estimada é quanto você espera receber.'
  generateContent.mockResolvedValueOnce({ response: { text: () => JSON.stringify({ kind: 'general', answer }) } })
  expect(await chatWithInsights('alice', 'Qual a diferença entre Saldo Atual e Receita Estimada?', [])).toEqual({ answer })
  expect(getSpendingLimit).not.toHaveBeenCalled()
})
