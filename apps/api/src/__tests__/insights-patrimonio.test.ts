import { beforeEach, describe, expect, it, vi } from 'vitest'
import { chatWithInsights, generateInsights } from '../services/insights.service'

const state = vi.hoisted(() => ({ balance: '100.00' as string | null, invoices: [{card_id:'card',card_name:'Cartão',amount:'200.00',paid:false},{card_id:'paid',card_name:'Fatura paga',amount:'75.00',paid:true}] }))
beforeEach(() => { state.balance='100.00';state.invoices=[{card_id:'card',card_name:'Cartão',amount:'200.00',paid:false},{card_id:'paid',card_name:'Fatura paga',amount:'75.00',paid:true}];generateContent.mockReset() })
const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn(async (_prompt: string) => ({ response: { text: (): string => 'Análise de teste' } })) }))
vi.mock('@google/generative-ai', async importOriginal => ({ ...await importOriginal<typeof import('@google/generative-ai')>(), GoogleGenerativeAI: class { getGenerativeModel() { return { generateContent } } } }))
vi.mock('../services/transaction.service', () => ({ getSummary: async () => ({ totals: { total_income: '0', total_expense: '0' }, byCategory: [] }) }))
vi.mock('../services/finance.service', () => ({
  getBillPayments: async () => [{ name: 'Luz', amount: '100.00', paid: false },{name:'Conta paga',amount:'50.00',paid:true}],
  getCardExpenses: async () => state.invoices,
  getCardAnnualTotal: async () => [{id:'card',name:'Cartão',created_year:2000,created_month:1},{id:'paid',name:'Fatura paga',created_year:2000,created_month:1}],
  getMonthlyConfig: async () => ({ estimated_income: '1000.00', balance: state.balance, investments: '99999.00' }),
}))
vi.mock('../services/investments.service', () => ({
  listInvestments: async () => [],
  getPortfolioSummary: async () => [{ type_name: 'Reserva', total_invested: '900.00', total_current: '1000.00' }, { type_name: 'Ações', total_invested: '300.00', total_current: '200.00' }],
}))
vi.mock('../services/goals.service', () => ({ listGoals: async () => [{ current_amount: '300.00' }] }))

describe('Patrimônio enviado à IA', () => {
  it('usa o valor atual da carteira e inclui metas uma vez, sem o campo manual antigo', async () => {
    const result = await generateInsights('alice')
    expect(result.summary.investments).toBe(1200)
    expect(result.summary.balance).toBe(-200)
    expect(result.summary.leftover).toBe(-200)
    expect(result.summary.patrimonio).toBe(1600)
    const prompt = generateContent.mock.calls[0][0]
    expect(prompt).toContain('Patrimônio total (Saldo Atual + investimentos + metas): R$ 1600.00')
    expect(prompt).toContain('Guardado em metas: R$ 300.00')
    expect(prompt).toContain('Reserva: investido')
    expect(prompt).not.toContain('99999')
    expect(prompt).toContain('Saldo Atual − contas fixas em aberto − faturas em aberto')
    expect(prompt).toContain('não deve ser somada novamente')
    expect(prompt).toContain('Fatura paga: R$ 75.00 — PAGA')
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

it('usa os compromissos em aberto e preserva o contexto da conversa no chat dos Insights', async () => {
  state.balance = '500.00'
  const history = [{ question: 'Por que meu saldo mudou?', answer: 'Vamos olhar o mês.' }]
  const question = 'Quanto posso gastar sem comprometer as contas?'
  generateContent.mockResolvedValue({
    response: { text: () => JSON.stringify({ kind: 'spending_limit', answer: 'Você pode gastar R$ 999,00.' }) },
  })
  const result = await chatWithInsights('alice', question, history)
  expect(result.answer).toContain('Você pode gastar até R$ 200,00')
  expect(result.answer).toContain('R$ 100,00 em contas fixas')
  expect(result.answer).toContain('R$ 200,00 em faturas')
  expect(result.answer).not.toContain('999,00')
  const prompt = JSON.parse(generateContent.mock.calls[0][0])
  expect(prompt).toMatchObject({
    fatosDoMes: {
      saldoAtual: 500, contasFixasEmAberto: 100, faturasEmAberto: 200,
      sobraAposContasEFaturasEmAberto: 200, limiteParaGastosExtras: 200,
    },
    historico: history,
    pergunta: question,
  })
  state.balance = '100.00'
  const deficit = await chatWithInsights('alice', question, history)
  expect(deficit.answer).toContain('Seu limite para gastos extras é de R$ 0,00')
  expect(deficit.answer).toContain('Faltam R$ 200,00')
  expect(JSON.parse(generateContent.mock.calls[1][0]).fatosDoMes).toMatchObject({
    sobraAposContasEFaturasEmAberto: -200, limiteParaGastosExtras: 0,
  })
  state.balance = null
  const missing = await chatWithInsights('alice', question, history)
  expect(missing.answer).toContain('Informe e salve o Saldo Atual')
  expect(missing.answer).not.toContain('R$')
  expect(JSON.parse(generateContent.mock.calls[2][0]).fatosDoMes.limiteParaGastosExtras).toBeNull()
})

it('mantém a resposta do Gemini para perguntas conceituais sem saldo cadastrado', async () => {
  state.balance = null
  const answer = 'Saldo Atual é o dinheiro disponível hoje. Receita Estimada é quanto você espera receber.'
  generateContent.mockResolvedValueOnce({ response: { text: () => JSON.stringify({ kind: 'general', answer }) } })
  expect(await chatWithInsights('alice', 'Qual a diferença entre Saldo Atual e Receita Estimada?', [])).toEqual({ answer })
})
