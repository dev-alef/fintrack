// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import api from '@/services/api'
import Insights from './Insights'
import Sidebar from '@/components/layout/Sidebar'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '@/components/theme-provider'
import { INSIGHTS_CACHE_KEY } from '@/lib/insights-cache'

vi.mock('@/lib/auth-client',()=>({useSession:()=>({data:{user:{id:'alice'}}}),signOut:vi.fn(async()=>({}))}))

it('descarta análise da fórmula antiga e mostra dados faltantes sem converter saldo null em zero',async()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
  const container=document.createElement('div');document.body.appendChild(container)
  const root=createRoot(container), client=new QueryClient()
  sessionStorage.setItem('provisao:insights',JSON.stringify({userId:'alice',geradoEm:new Date().toISOString(),resultado:{insights:'Fórmula antiga',summary:{total_income:'0',total_expense:'0',balance:'4446.20'}}}))
  const get=vi.spyOn(api,'get').mockResolvedValue({data:{insights:'Confira os campos faltantes.',summary:{total_income:'0',total_expense:'0',balance:null,missing:['Saldo Atual','Fatura de Teste']}}})
  try {
    await act(async()=>root.render(<QueryClientProvider client={client}><Insights/></QueryClientProvider>))
    expect(container.textContent).not.toContain('Fórmula antiga')
    await act(async()=>container.querySelector('button')!.click())
    const card=[...container.querySelectorAll('p')].find(p=>p.textContent==='Sobra prevista no mês')!.nextElementSibling!
    expect(card.textContent).toBe('Planejamento incompleto')
    expect(container.textContent).toContain('preencha: Saldo Atual, Fatura de Teste')
  } finally {
    await act(async()=>root.unmount());container.remove();client.clear();sessionStorage.clear();get.mockRestore()
  }
})

it('apaga as análises atual e legada quando a pessoa sai da conta',async()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
  vi.stubGlobal('matchMedia',()=>({matches:false,addEventListener(){},removeEventListener(){}}))
  const container=document.createElement('div');document.body.appendChild(container)
  const root=createRoot(container)
  sessionStorage.setItem(INSIGHTS_CACHE_KEY,'análise financeira')
  sessionStorage.setItem('provisao:insights','análise antiga')
  try {
    await act(async()=>root.render(<MemoryRouter><ThemeProvider><Sidebar/></ThemeProvider></MemoryRouter>))
    await act(async()=>[...container.querySelectorAll('button')].find(b=>b.textContent?.trim()==='Sair')!.click())
    expect(sessionStorage.getItem(INSIGHTS_CACHE_KEY)).toBeNull()
    expect(sessionStorage.getItem('provisao:insights')).toBeNull()
  } finally {
    await act(async()=>root.unmount());container.remove();sessionStorage.clear();localStorage.clear();vi.unstubAllGlobals()
  }
})
