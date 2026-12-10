import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Dashboard from './Dashboard'

const auth = vi.hoisted(() => ({ userId: 'alice' }))
vi.mock('@/lib/auth-client', () => ({ useSession: () => ({ data: { user: { id: auth.userId, name: 'Alice' } } }) }))

const fmt = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const clients: QueryClient[] = []
afterEach(() => { clients.splice(0).forEach(client => client.clear()); auth.userId = 'alice' })

function fixture() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  clients.push(client)
  const now = new Date()
  const month = now.getMonth() + 1, year = now.getFullYear()
  const seed = (key: string, suffix: unknown[], data: unknown) => {
    client.setQueryData([key, 'alice', ...suffix], data)
  }
  seed('cards', [], [])
  seed('payments', [month, year], [{ id: 'bill', name: 'Luz', amount: '100.00' }])
  seed('expenses', [month, year], [{ card_id: 'card', card_name: 'Cartão', amount: '200.00' }])
  seed('config', [month, year], { estimated_income: '1000.00', balance: '100.00', investments: '99999.00' })
  seed('annual', [year], [{id:'card',name:'Cartão',color:'#000',monthly_breakdown:[{month,amount:'200.00'}]}])
  seed('annualSummary', [year], [])
  seed('summary', [String(month), String(year)], { byCategory: [] })
  seed('goals', [], [{ id: 'goal', title: 'Reserva', current_amount: '300.00', target_amount: '600.00', progress_pct: '50' }])
  seed('portfolio', [], [{ total_current: '1000.00' }, { total_current: '200.00' }])
  seed('loans', [], [])
  return client
}

function render(client: QueryClient) {
  return renderToStaticMarkup(<StaticRouter location="/dashboard"><QueryClientProvider client={client}><Dashboard /></QueryClientProvider></StaticRouter>)
}

function cardValue(html: string, label: string) {
  return html.slice(html.indexOf(label)).match(/<p[^>]*>(.*?)<\/p>/)?.[1]
}

describe('Patrimônio no Dashboard', () => {
  it('soma Saldo Atual, carteira e metas sem descontar despesas futuras', () => {
    const html = render(fixture())
    expect(cardValue(html, 'Patrimônio total')).toBe(fmt(1600))
    expect(cardValue(html, '> Investimentos')).toBe(fmt(1200))
    expect(html).toContain('Saldo Atual')
    expect(cardValue(html, 'Sobra prevista no mês')).toBe(fmt(-200))
    expect(html).not.toContain('Saldo estimado ao fim do mês')
    expect(html).toContain('Sobra prevista no mês')
    expect(html).not.toContain('id="dash-investments"')
  })

  it('exclui valores já contabilizados e mantém o total completo da carteira e a meta em foco', () => {
    const client = fixture()
    client.setQueryData(['portfolio', 'alice'], [{ total_current: '1200.00', wealth_current: '0.00' }])
    client.setQueryData(['goals', 'alice'], [
      { id: 'linked', title: 'Reserva para viagem', current_amount: '75.00', target_amount: '250.00', progress_pct: '30', wealth_location: 'balance' },
      { id: 'invested', title: 'Meta investida', current_amount: '20.00', target_amount: '100.00', progress_pct: '20', wealth_location: 'investments' },
      { id: 'separate', title: 'Meta à parte', current_amount: '300.00', target_amount: '3000.00', progress_pct: '10', wealth_location: 'separate' },
    ])
    const html = render(client)
    expect(cardValue(html, 'Patrimônio total')).toBe(fmt(400))
    expect(cardValue(html, '> Investimentos')).toBe(fmt(1200))
    expect(html).toContain('Reserva para viagem')
  })

  it('destaca previsão negativa no único card mensal', () => {
    const client = fixture()
    const now = new Date()
    client.setQueryData(['config', 'alice', now.getMonth() + 1, now.getFullYear()], { estimated_income: '100.00', balance: '100.00' })
    const html = render(client)
    expect(cardValue(html, 'Sobra prevista no mês')).toBe(fmt(-200))
    expect(html).toContain('Previsão de fechar o mês no negativo.')
    expect(html).not.toContain('Saldo estimado ao fim do mês')
  })

  it('carteira vazia vale zero mesmo quando existe valor manual antigo', () => {
    const client = fixture()
    client.setQueryData(['portfolio', 'alice'], [])
    expect(cardValue(render(client), 'Patrimônio total')).toBe(fmt(400))
  })

  it('aguarda metas e carteira para não apresentar um patrimônio incompleto', () => {
    const client = fixture()
    client.removeQueries({ queryKey: ['goals', 'alice'] })
    expect(render(client)).not.toContain('Patrimônio total')
  })

  it('falha na carteira não se transforma em patrimônio calculado com zero', () => {
    const client = fixture()
    client.getQueryCache().find({ queryKey: ['portfolio', 'alice'] })!.setState({ status: 'error', error: new Error('offline') })
    const html = render(client)
    expect(html).toContain('Erro ao carregar dados do dashboard')
    expect(html).not.toContain('Patrimônio total')
  })

  it('agrupa quitação e empréstimos dentro da Leitura da IA', () => {
    const html = render(fixture())
    const section = html.slice(html.indexOf('aria-labelledby="ai-reading-title"'))
    expect(section).toContain('id="card-payoff-title"')
    expect(section).toContain('id="loans-summary-title"')
    expect(html.slice(0, html.indexOf('aria-labelledby="ai-reading-title"'))).not.toContain('id="loans-summary-title"')
  })

  it('trocar de conta não reutiliza os valores financeiros da sessão anterior', () => {
    const client = fixture()
    auth.userId = 'bob'
    const html = render(client)
    expect(html).not.toContain(fmt(1600))
    expect(html).not.toContain('Patrimônio total')
  })
})

describe('Saldo de dezembro e meses seguintes', () => {
  it('usa o exemplo informado sem somar receita ou descontar novamente valores pagos', () => {
    vi.useFakeTimers();vi.setSystemTime(new Date('2031-12-05T15:00:00Z'))
    try {
      const client=fixture(), month=12, year=2031
      client.setQueryData(['config','alice',month,year],{estimated_income:'3390.00',balance:'5231.00'})
      client.setQueryData(['payments','alice',month,year],[{id:'open',name:'Contas',amount:'2273.80',paid:false},{id:'paid',name:'Já paga',amount:'100.00',paid:true}])
      client.setQueryData(['annual','alice',year],[
        {id:'card',name:'Cartão',color:'#000',monthly_breakdown:[{month,amount:'1901.00',paid:false}]},
        {id:'paid-card',name:'Já pago',color:'#000',monthly_breakdown:[{month,amount:'150.00',paid:true}]},
      ])
      let html=render(client)
      expect(cardValue(html,'Sobra prevista no mês')).toBe(fmt(1056.20))
      expect(cardValue(html,'Saldo previsto em dezembro')).toBe(fmt(1056.20))
      expect(html).toContain('Resultado do orçamento')
      expect(html).toContain('− Contas em aberto')
      client.setQueryData(['config','alice',month,year],{estimated_income:null,balance:'5231.00'})
      html=render(client)
      expect(cardValue(html,'Sobra prevista no mês')).toBe(fmt(1056.20))
      expect(cardValue(html,'Saldo previsto em dezembro')).toBe(fmt(1056.20))
    } finally {vi.useRealTimers()}
  })

  it('considera fatura não lançada como zero e ainda exige o saldo atual', () => {
    const client=fixture(),month=new Date().getMonth()+1,year=new Date().getFullYear()
    client.setQueryData(['annual','alice',year],[{id:'card',name:'Cartão',color:'#000',monthly_breakdown:[]}])
    expect(cardValue(render(client),'Sobra prevista no mês')).toBe(fmt(0))
    client.setQueryData(['annual','alice',year],[])
    client.setQueryData(['config','alice',month,year],{estimated_income:'1000.00',balance:null})
    expect(cardValue(render(client),'Sobra prevista no mês')).toBe('Planejamento incompleto')
  })

  it('exclui investimentos/metas e recalcula ao alterar Saldo Atual', () => {
    const client=fixture(), now=new Date(), month=now.getMonth()+1, year=now.getFullYear()
    client.setQueryData(['annualSummary','alice',year],Array.from({length:12},(_,i)=>({month:i+1,estimated_income:'1000.00',total_fixed_bills:'100.00',open_fixed_bills:'100.00',total_card_expenses:'200.00'})))
    client.setQueryData(['annual','alice',year],[{id:'card',name:'Teste',color:'#000',monthly_breakdown:Array.from({length:12},(_,i)=>({month:i+1,amount:'200.00'}))}])
    const expected=100-300+(12-month)*700
    let html=render(client)
    expect(cardValue(html,'Saldo previsto em dezembro')).toBe(fmt(expected))
    expect(html).not.toContain('Patrimônio previsto em dezembro')
    expect(html).toContain('Saldo acumulado previsto')
    client.setQueryData(['config','alice',month,year],{estimated_income:'1000.00',balance:'350.00'})
    html=render(client)
    expect(cardValue(html,'Saldo previsto em dezembro')).toBe(fmt(expected+250))
  })
})

it('não apresenta projeção monetária quando as faturas anuais falham ou carregam',()=>{
  const client=fixture(),year=new Date().getFullYear()
  client.getQueryCache().find({queryKey:['annual','alice',year]})!.setState({status:'error',error:new Error('offline')})
  expect(render(client)).not.toContain('Saldo previsto em dezembro')
  expect(render(client)).not.toContain('Saldo acumulado previsto')
  client.removeQueries({queryKey:['annual','alice',year]})
  expect(render(client)).not.toContain('Saldo previsto em dezembro')
  expect(render(client)).not.toContain('Saldo acumulado previsto')
})

describe('Próximos cinco meses no resumo do Dashboard', () => {
  afterEach(() => vi.useRealTimers())

  it('soma o mesmo Saldo Atual à receita de cada mês e preserva os totais mensais na virada do ano', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2031, 10, 15))
    const client = fixture()
    const row = (month: number, income: string | null, invoices: string) => ({
      month, estimated_income: income, total_fixed_bills: '100.10', total_card_expenses: invoices,
    })
    client.setQueryData(['annual', 'alice', 2031], [{
      id: 'card', name: 'Cartão', color: '#000',
      monthly_breakdown: [{ month: 11, amount: '200.00' }, { month: 12, amount: '50.20' }],
    }])
    client.setQueryData(['annualSummary', 'alice', 2031], [row(12, '1004', '50.20')])
    client.setQueryData(['annualSummary', 'alice', 2032], [
      row(1, '2001', '70.11'), row(2, null, '0'), row(3, '0', '40'), row(4, '2004', '90.30'), row(5, '2005', '100'),
    ])

    const html = render(client)
    expect(cardValue(html, 'Receita estimada')).toBe(fmt(1000))
    expect(cardValue(html, 'Contas e faturas')).toBe(fmt(300))
    expect(html).toContain('<dt>Contas fixas</dt>')
    expect(html).toContain('<dt>Faturas dos cartões</dt>')
    expect(html).not.toContain('Cinco meses anteriores')
    for (const label of ['Dezembro de 2031', 'Janeiro de 2032', 'Fevereiro de 2032', 'Março de 2032', 'Abril de 2032']) {
      expect(html.split(`<dt>${label}</dt>`)).toHaveLength(3)
    }
    expect(html).not.toContain('<dt>Novembro de 2031</dt>')
    expect(html).not.toContain('<dt>Maio de 2032</dt>')
    expect(html).toContain(`<dt>Janeiro de 2032</dt><dd class="shrink-0 tabular-nums">${fmt(2101)}</dd>`)
    expect(html).toContain(`<dt>Janeiro de 2032</dt><dd class="shrink-0 tabular-nums">${fmt(170.21)}</dd>`)
    expect(html).toContain('<dt>Fevereiro de 2032</dt><dd class="shrink-0 tabular-nums">Não informada</dd>')
    expect(html).toContain(`<dt>Março de 2032</dt><dd class="shrink-0 tabular-nums">${fmt(100)}</dd>`)
    expect(html).toContain(`<dt>Abril de 2032</dt><dd class="shrink-0 tabular-nums">${fmt(2104)}</dd>`)
    expect(html).not.toContain('<dt>Total dos cinco meses</dt>')
    expect(html).not.toContain('Saldo Atual + receitas dos cinco meses')

    client.setQueryData(['config', 'alice', 11, 2031], { estimated_income: '1000.00', balance: null })
    expect(render(client)).toContain('<dt>Janeiro de 2032</dt><dd class="shrink-0 tabular-nums">Saldo não informado</dd>')
  })

  it('preserva os totais atuais se a consulta do próximo ano falhar', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2031, 11, 15))
    const client = fixture()
    const key = ['annualSummary', 'alice', 2032]
    client.setQueryData(key, [])
    client.getQueryCache().find({ queryKey: key })!.setState({ status: 'error', error: new Error('offline') })

    const html = render(client)
    expect(cardValue(html, 'Contas e faturas')).toBe(fmt(300))
    expect(html).toContain('<dt>Janeiro de 2032</dt><dd class="shrink-0 tabular-nums">Indisponível</dd>')
    expect(html).not.toContain('<dt>Total dos cinco meses</dt>')
  })
})
