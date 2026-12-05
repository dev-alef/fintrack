// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import api from '@/services/api'
import { PlanejamentoAnual } from './planejamento-anual'
import { useAnnualPlanning } from '@/hooks/useAnnualPlanning'
import type { CartaoDoAno, LinhaDoAno } from './planejamento-anual'

let container: HTMLDivElement, root: Root, client: QueryClient
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  client.clear()
  vi.restoreAllMocks()
})

async function mount(forecastStart?: Parameters<typeof useAnnualPlanning>[0]['forecastStart'], selectedMonth = 10) {
  client.setQueryData(['annualSummary', 'alice', 2031], Array.from({ length: 12 }, (_, i) => ({ month: i + 1, estimated_income: '1000', total_fixed_bills: '100', open_fixed_bills:'100', total_card_expenses: '200' })))
  client.setQueryData(['annual', 'alice', 2031], [{ id: 'card', name: 'Teste', color: '#000', monthly_breakdown: Array.from({ length: 12 }, (_, i) => ({ month: i + 1, amount: '200' })) }])
  function TestPlanning() {
    const { data: linhas = [] } = useQuery<LinhaDoAno[]>({ queryKey: ['annualSummary', 'alice', 2031], queryFn: async () => client.getQueryData(['annualSummary', 'alice', 2031])!, staleTime: Infinity })
    const { data: cartoes = [] } = useQuery<CartaoDoAno[]>({ queryKey: ['annual', 'alice', 2031], queryFn: async () => client.getQueryData(['annual', 'alice', 2031])!, staleTime: Infinity })
    const planning = useAnnualPlanning({ userId: 'alice', ano: 2031, mesAtual: selectedMonth, forecastStart, config: { balance: '500', estimated_income: linhas.find(row => row.month === selectedMonth)?.estimated_income ?? null }, linhas, cartoes, fixedBills: 100, openFixedBills: 100 })
    return <><button onClick={() => planning.removeCard('card')}>Confirmar exclusão do cartão</button><button onClick={() => planning.confirmaFatura(2031,10,'card',300,planning.faturaEmRascunho(10,'card'))}>Confirmar edição mensal</button><button onClick={() => planning.salvarFatura(10,'card',planning.valorAtual(10).cartoes.card)}>Salvar fatura mensal</button><PlanejamentoAnual ano={2031} mesAtual={selectedMonth} linhas={linhas} cartoes={cartoes} planning={planning} formata={value => String(value)} /></>
  }
  await act(async () => root.render(
    <QueryClientProvider client={client}>
      <TestPlanning />
    </QueryClientProvider>,
  ))
}
function field(label: string) {
  return container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!
}
async function change(label: string, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(label), value)
    field(label).dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function apply() {
  await act(async () => {
    const button = [...container.querySelectorAll('button')].find(el => /Salvar o ano|Aplicar alterações/.test(el.textContent ?? ''))!
    button.click()
  })
}

it('recalcula a receita de outubro até dezembro sem alterar meses anteriores nem faturas', async () => {
  await mount()
  await change('Receita estimada de Out', '2500')
  expect(field('Receita estimada de Set').value).toBe('1000')
  expect(field('Receita estimada de Nov').value).toBe('2500')
  expect(field('Receita estimada de Dez').value).toBe('2500')
  expect(field('Fatura Teste de Dez').value).toBe('200')
  const balance=(month:string)=>field(`Receita estimada de ${month}`).closest('tr')!.cells[6].textContent
  expect(balance('Out')).toBe('200')
  expect(balance('Nov')).toBe('2400')
  expect(balance('Dez')).toBe('4600')
})

it('recalcula o caixa ao pagar/desmarcar faturas atuais e futuras sem mudar o orçamento', async () => {
  await mount()
  const balance=(month:string)=>field(`Receita estimada de ${month}`).closest('tr')!.cells[6].textContent
  const budget=(month:string)=>field(`Receita estimada de ${month}`).closest('tr')!.cells[5].textContent
  expect(balance('Out')).toBe('200');expect(balance('Dez')).toBe('1600')
  const original=client.getQueryData<CartaoDoAno[]>(['annual','alice',2031])!
  await act(async()=>{
    client.setQueryData(['annual','alice',2031],original.map(card=>({...card,monthly_breakdown:card.monthly_breakdown!.map(row=>({...row,paid:row.month===10||row.month===11}))})))
    await new Promise(resolve=>setTimeout(resolve,10))
  })
  expect(balance('Out')).toBe('400');expect(balance('Dez')).toBe('2000')
  expect(budget('Out')).toBe('700')
  await act(async()=>{
    client.setQueryData(['annual','alice',2031],original)
    await new Promise(resolve=>setTimeout(resolve,10))
  })
  expect(balance('Out')).toBe('200');expect(balance('Dez')).toBe('1600')
})

it('não perde uma edição feita enquanto a gravação anterior está em andamento', async () => {
  let finish!: (value: unknown) => void
  vi.spyOn(api, 'post').mockImplementation(() => new Promise(resolve => { finish = resolve }))
  await mount()
  await change('Fatura Teste de Out', '350')
  await apply()
  await change('Fatura Teste de Out', '450')
  await act(async () => {
    finish({ data: { meses: 1, faturas: 1 } })
    await new Promise(resolve => setTimeout(resolve, 10))
  })
  expect(field('Fatura Teste de Out').value).toBe('450')
  expect(container.textContent).toContain('Alterações ainda não aplicadas')
})

it('aplica os meses alterados e só anuncia sucesso após a confirmação', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { meses: 3, faturas: 0 } })
  await mount()
  await change('Receita estimada de Out', '2500')
  expect(post).not.toHaveBeenCalled()
  await apply()
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
  expect(post).toHaveBeenCalledWith('/finance/planejamento', { year: 2031, meses: [
    { month: 10, estimated_income: 2500 }, { month: 11, estimated_income: 2500 }, { month: 12, estimated_income: 2500 },
  ] })
  expect(field('Receita estimada de Dez').value).toBe('2500')
  expect(container.textContent).toContain('Alterações salvas')
  expect(container.textContent).not.toContain('Alterações ainda não aplicadas')
})

it('mantém o rascunho após falha de conexão e permite reaplicar', async () => {
  const post = vi.spyOn(api, 'post').mockRejectedValueOnce(Object.assign(new Error('offline'), { isAxiosError: true })).mockResolvedValue({ data: {} })
  await mount()
  await change('Fatura Teste de Out', '450')
  await apply()
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
  expect(container.textContent).toContain('Não foi possível confirmar o salvamento')
  expect(container.textContent).not.toContain('Alterações salvas')
  expect(field('Fatura Teste de Out').value).toBe('450')
  await apply()
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
  expect(post).toHaveBeenCalledTimes(2)
  expect(field('Fatura Teste de Out').value).toBe('450')
  expect(container.textContent).toContain('Alterações salvas')
})

it('grava zero ao limpar uma fatura anteriormente preenchida', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
  await mount()
  await change('Fatura Teste de Out', '')
  await apply()
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
  expect(post).toHaveBeenCalledWith('/finance/planejamento', { year: 2031, meses: [{ month: 10, cards: [{ cardId: 'card', amount: 0 }] }] })
  expect(field('Fatura Teste de Out').value).toBe('0')
})

it('mostra zero sem lançar faturas e não copia zeros implícitos sobre valores futuros', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
  await mount()
  const cards = client.getQueryData<CartaoDoAno[]>(['annual', 'alice', 2031])!
  await act(async () => {
    client.setQueryData(['annual', 'alice', 2031], cards.map(card => ({
      ...card, monthly_breakdown: card.monthly_breakdown!.filter(row => row.month !== 10),
    })))
    await new Promise(resolve => setTimeout(resolve, 10))
  })
  expect(field('Fatura Teste de Out').value).toBe('0')
  expect(post).not.toHaveBeenCalled()
  const repeat = container.querySelector<HTMLButtonElement>('button[aria-label="Repetir os valores de Out até dezembro"]')!
  await act(async () => repeat.click())
  expect(field('Fatura Teste de Nov').value).toBe('200')
  expect(field('Fatura Teste de Dez').value).toBe('200')
})

it('remove o rascunho de um cartão excluído sem bloquear o restante do planejamento', async () => {
  const post = vi.spyOn(api, 'post').mockResolvedValue({ data: {} })
  await mount()
  await change('Fatura Teste de Out', '450')
  await change('Receita estimada de Nov', '2700')
  await act(async () => [...container.querySelectorAll('button')].find(button => button.textContent === 'Confirmar exclusão do cartão')!.click())
  await apply()
  expect(post).toHaveBeenCalledWith('/finance/planejamento', { year: 2031, meses: [{ month: 11, estimated_income: 2700 }, { month: 12, estimated_income: 2700 }] })
})

it('não exige fatura anterior à criação do cartão e mantém lançamentos retroativos reais', async () => {
  await mount()
  const card:CartaoDoAno={id:'card',name:'Teste',color:'#000',created_year:2031,created_month:12,monthly_breakdown:[{month:12,amount:'200'}]}
  const balance=(month:string)=>field(`Receita estimada de ${month}`).closest('tr')!.cells[6].textContent
  await act(async()=>{client.setQueryData(['annual','alice',2031],[card]);await new Promise(resolve=>setTimeout(resolve,10))})
  expect(balance('Out')).toBe('400');expect(balance('Dez')).toBe('2000')
  await act(async()=>{client.setQueryData(['annual','alice',2031],[{...card,monthly_breakdown:[...card.monthly_breakdown!,{month:10,amount:'50'}]}]);await new Promise(resolve=>setTimeout(resolve,10))})
  expect(balance('Out')).toBe('350');expect(balance('Dez')).toBe('1950')
})

it('não marca como paga uma fatura que só existe no rascunho', async () => {
  const post=vi.spyOn(api,'post').mockResolvedValue({data:{}})
  await mount()
  await act(async()=>{client.setQueryData(['annual','alice',2031],[{id:'card',name:'Teste',color:'#000',monthly_breakdown:[]}]);await new Promise(resolve=>setTimeout(resolve,10))})
  await change('Fatura Teste de Out','200')
  const payment=container.querySelector<HTMLButtonElement>('[aria-label="Fatura Teste de Out paga"]')!
  expect(payment.disabled).toBe(true)
  await act(async()=>payment.click())
  expect(post).not.toHaveBeenCalled()
})

it('reconcilia o valor confirmado no campo mensal sem sobrescrever os outros rascunhos', async () => {
  const post=vi.spyOn(api,'post').mockResolvedValue({data:{}})
  await mount()
  await change('Fatura Teste de Out','450')
  await change('Receita estimada de Dez','2000')
  await act(async()=>[...container.querySelectorAll('button')].find(b=>b.textContent==='Confirmar edição mensal')!.click())
  expect(field('Fatura Teste de Out').value).toBe('300')
  await apply()
  expect(post).toHaveBeenCalledWith('/finance/planejamento',{year:2031,meses:[{month:12,estimated_income:2000}]})
})

it('bloqueia escritas simultâneas, publica o valor confirmado e conserva a edição posterior',async()=>{
  let finish!:(value:unknown)=>void
  const post=vi.spyOn(api,'post').mockImplementation(()=>new Promise(resolve=>{finish=resolve}))
  await mount()
  await change('Fatura Teste de Out','300')
  const send=()=>[...container.querySelectorAll('button')].find(b=>b.textContent==='Salvar fatura mensal')!.click()
  await act(async()=>{send();send();await new Promise(resolve=>setTimeout(resolve,10))})
  expect(post).toHaveBeenCalledTimes(1)
  expect([...container.querySelectorAll('button')].find(b=>b.textContent?.includes('Aplicando'))?.disabled).toBe(true)
  expect(post).toHaveBeenCalledTimes(1)
  await change('Fatura Teste de Out','100')
  await act(async()=>{finish({data:{}});await new Promise(resolve=>setTimeout(resolve,10))})
  expect(client.getQueryData<CartaoDoAno[]>(['annual','alice',2031])![0].monthly_breakdown!.find(r=>r.month===10)?.amount).toBe('300')
  expect(field('Fatura Teste de Out').value).toBe('100')
  expect(container.textContent).toContain('Alterações ainda não aplicadas')
  post.mockResolvedValue({data:{}})
  await apply()
  expect(post).toHaveBeenLastCalledWith('/finance/planejamento',{year:2031,meses:[{month:10,cards:[{cardId:'card',amount:100}]}]})
})

it('mantém o bloqueio quando o Dashboard é remontado antes de confirmar a escrita',async()=>{
  let finish!:(value:unknown)=>void
  const post=vi.spyOn(api,'post').mockImplementation(()=>new Promise(resolve=>{finish=resolve}))
  const send=()=>[...container.querySelectorAll('button')].find(b=>b.textContent==='Salvar fatura mensal')!.click()
  await mount();await change('Fatura Teste de Out','300')
  await act(async()=>send())
  await act(async()=>root.render(null))
  await mount()
  await act(async()=>send())
  expect(post).toHaveBeenCalledTimes(1)
  await act(async()=>{finish({data:{}});await new Promise(resolve=>setTimeout(resolve,10))})
  expect(field('Fatura Teste de Out').value).toBe('300')
  post.mockResolvedValue({data:{}})
  await change('Fatura Teste de Out','100')
  await act(async()=>send())
  expect(post).toHaveBeenLastCalledWith('/finance/cards/expenses',{year:2031,month:10,cardId:'card',amount:100})
})

it('limpa o erro da fatura após recuperar o salvamento pelo lote',async()=>{
  vi.spyOn(api,'post').mockRejectedValueOnce(new Error('offline')).mockResolvedValue({data:{}})
  await mount();await change('Fatura Teste de Out','300')
  await act(async()=>[...container.querySelectorAll('button')].find(b=>b.textContent==='Salvar fatura mensal')!.click())
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,10))})
  expect(container.textContent).toContain('Não foi possível salvar a fatura')
  await apply()
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,10))})
  expect(container.textContent).toContain('Alterações salvas')
  expect(container.textContent).not.toContain('Não foi possível salvar a fatura')
})

it('carrega a sobra de dezembro e soma a receita de janeiro ao selecionar o ano seguinte', async () => {
  await mount({
    year: 2030, month: 12,
    priorYears: [{
      year: 2030,
      linhas: [{ month: 12, balance: '5231', estimated_income: '3390', total_fixed_bills: '2273.80', open_fixed_bills: '2273.80', total_card_expenses: '1901' }],
      cartoes: [{ id: 'card', name: 'Teste', color: '#000', monthly_breakdown: [{ month: 12, amount: '1901' }] }],
    }],
  }, 1)
  const balance = (month: string) => field(`Receita estimada de ${month}`).closest('tr')!.cells[6].textContent
  expect(balance('Jan')).toBe('1756.2')
  expect(balance('Fev')).toBe('2456.2')
  expect(balance('Dez')).toBe('9456.2')
  await change('Receita estimada de Jan', '2000')
  expect(balance('Jan')).toBe('2756.2')
  expect(balance('Fev')).toBe('4456.2')
})

it('continua acumulando os meses intermediários ao selecionar um mês futuro no mesmo ano', async () => {
  await mount({ year: 2031, month: 10, priorYears: [] }, 12)
  await act(async () => {
    client.setQueryData<LinhaDoAno[]>(['annualSummary', 'alice', 2031], rows =>
      rows?.map(row => row.month === 10 ? { ...row, balance: '500' } : row))
    await new Promise(resolve => setTimeout(resolve, 10))
  })
  const balance = () => field('Receita estimada de Dez').closest('tr')!.cells[6].textContent
  expect(balance()).toBe('1600')
  await change('Receita estimada de Nov', '')
  expect(balance()).toBe('Incompleto')
})
