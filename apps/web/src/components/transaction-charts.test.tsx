// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'
import { DonutCategorias } from './donut-categorias'
import { GraficoAno } from './grafico-ano'

it('mostra receitas por categoria e valores registrados sem misturá-los ao planejado', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const formata = (value: number) => `R$ ${value.toFixed(2)}`
  const onMesChange = () => {}
  try {
    await act(async () => root.render(
      <>
        <GraficoAno dados={[{ mes: 1, entrou: 2000, saiu: 800 }]}
          registrado={[{ mes: 1, entrou: 100, saiu: 30 }]}
          carregandoRegistrado={false} erroRegistrado={false}
          mesAtual={1} onMesChange={onMesChange} formata={formata} />
        <DonutCategorias ano={2026} mes={1} meses={['Janeiro']} onMesChange={onMesChange}
          receitas={[{ nome: 'Freelance', valor: 100 }]} despesas={[{ nome: 'Mercado', valor: 30 }]}
          carregando={false} erro={false} formata={formata} />
      </>,
    ))
    const anual = container.querySelector('[aria-label="Entradas e saídas no ano"]')!
    const categorias = container.querySelector('[aria-label="Para onde foi"]')!
    expect(anual.textContent).toContain('R$ 2000.00')
    expect(categorias.textContent).toContain('Mercado')
    expect(categorias.textContent).not.toContain('Freelance')

    const button = (scope: Element, name: string) =>
      Array.from(scope.querySelectorAll('button')).find(item => item.textContent === name)!
    await act(async () => {
      button(anual, 'Registrado').click()
      button(categorias, 'Receitas').click()
    })
    expect(anual.textContent).toContain('R$ 100.00')
    expect(anual.textContent).toContain('R$ 30.00')
    expect(anual.textContent).not.toContain('R$ 2000.00')
    expect(categorias.textContent).toContain('Freelance')
    expect(categorias.textContent).not.toContain('Mercado')
  } finally {
    await act(async () => root.unmount())
    container.remove()
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  }
})
