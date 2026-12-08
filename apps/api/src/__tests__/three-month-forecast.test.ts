import { describe,it,expect } from 'vitest'
import { projectSpendingLimit, projectThreeMonths,type ForecastSnapshot } from '../services/three-month-forecast'
function fixture():ForecastSnapshot {
  const periods=[{year:2031,month:11},{year:2031,month:12},{year:2032,month:1},{year:2032,month:2}]
  return {configs:periods.map((p,i)=>({...p,balance:i===0?'100.00':'9999.00',estimated_income:'1000.00'})),cards:[{id:'a',name:'Cartão',created_year:2030,created_month:1}],expenses:periods.map((p,i)=>({...p,card_id:'a',amount:String((4-i)*100)+'.00',paid:i===0})),fixed_bills:[{id:'b',amount:'200.00'}],bill_payments:[]}
}
describe('Previsão dos próximos três meses',()=>{
  it('carrega o saldo uma vez, incluindo o mês base e cruzando o ano',()=>{
    const r=projectThreeMonths(fixture(),{year:2031,month:11})
    expect(r.months.map(m=>[m.year,m.month,m.balance])).toEqual([[2031,12,'400.00'],[2032,1,'1000.00'],[2032,2,'1700.00']])
    expect(r.months[0].opening_balance).toBe('-100.00')
  })
  it('considera faturas sem lançamento como zero após a virada do ano',()=>{
    const f=fixture();f.expenses.splice(2,1)
    const r=projectThreeMonths(f,{year:2031,month:11})
    expect(r.months.map(m=>m.balance)).toEqual(['400.00','1200.00','1900.00'])
    expect(r.months[2].missing).toEqual([])
  })
  it('saldo e receita ausentes diferem de zero explícito',()=>{
    const f=fixture();f.configs[0].balance=null;f.configs[1].estimated_income=null
    expect(projectThreeMonths(f,{year:2031,month:11}).months.every(m=>m.balance===null)).toBe(true)
    f.configs[0].balance='0.00';f.configs[1].estimated_income='0.00'
    expect(projectThreeMonths(f,{year:2031,month:11}).months[0].balance).toBe('-700.00')
  })
  it('ignora receita do mês base e pagamentos já incluídos no saldo em todos os períodos',()=>{
    const f=fixture()
    f.configs[0].estimated_income=null
    f.bill_payments=[{bill_id:'b',year:2031,month:11,paid:true},{bill_id:'b',year:2031,month:12,paid:true}]
    f.expenses[1].paid=true
    const r=projectThreeMonths(f,{year:2031,month:11})
    expect(r.months.map(m=>m.balance)).toEqual(['1100.00','1700.00','2400.00'])
    expect(r.months[0]).toMatchObject({opening_balance:'100.00',fixed_bills:'0.00',card_expenses:'0.00',income:'1000.00'})
  })
  it('sem cartões ou contas, mantém centavos e não exige faturas inexistentes',()=>{
    const f=fixture();f.cards=[];f.expenses=[];f.fixed_bills=[];f.configs.forEach(c=>{c.estimated_income='0.01';c.balance='0.01'})
    expect(projectThreeMonths(f,{year:2031,month:11}).months.map(m=>m.balance)).toEqual(['0.02','0.03','0.04'])
  })
})

describe('Limite privado para gastos hoje', () => {
  const start = { year: 2031, month: 12 }
  const periods = [start, ...Array.from({ length: 5 }, (_, i) => ({ year: 2032, month: i + 1 }))]
  function plan(): ForecastSnapshot {
    return {
      ...fixture(),
      configs: periods.map((p, i) => ({ ...p, balance: i === 0 ? '1000.00' : '9999.00', estimated_income: '400.00' })),
      expenses: [
        { ...periods[0], card_id: 'a', amount: '700.00', paid: true },
        { ...periods[1], card_id: 'a', amount: '200.30', paid: false },
        { ...periods[2], card_id: 'a', amount: '500.20', paid: false },
      ],
      bill_payments: [{ ...periods[0], bill_id: 'b', paid: true }],
    }
  }

  it('reserva as despesas antes da receita, carrega o saldo e usa o ponto de menor folga', () => {
    const result = projectSpendingLimit(plan(), start)
    expect(result.months.map(row => row.spending_limit)).toEqual([
      '1000.00', '599.70', '299.50', '299.50', '299.50', '299.50',
    ])
    expect(result.months[0]).toMatchObject({ income: '0.00', fixed_bills: '0.00', card_expenses: '0.00', balance: '1000.00' })
    expect(result.months[5]).toMatchObject({ year: 2032, month: 5, spending_limit: '299.50' })
    expect(projectSpendingLimit(plan(), start, '250.20').months[5].spending_limit).toBe('549.70')
    expect(result.months.map(row => row.month_end_spending_limit)).toEqual([
      '299.50', '299.50', '499.50', '699.50', '899.50', '1299.50',
    ])
  })

  it('protege janeiro quando a estimativa de dezembro deixa uma sobra maior que o limite de gasto', () => {
    const data = plan()
    data.expenses[1].amount = '1000.00'
    const { months } = projectSpendingLimit(data, start)
    expect(months[0]).toMatchObject({ balance: '1000.00', month_end_spending_limit: '0.00' })
    expect(months[1]).toMatchObject({ balance: '200.00', month_end_spending_limit: '0.00' })
    expect(months.at(-1)?.spending_limit).toBe('0.00')
  })

  it('libera margem quando o salário entra antes das contas e faturas', () => {
    const data = plan()
    data.fixed_bills[0].due_day = 15
    data.cards[0].due_day = 20
    data.expenses = [{ ...periods[1], card_id: 'a', amount: '1000.00', paid: false }]
    const early = projectSpendingLimit(data, start, '0', { salaryDay: 5, day: 8 })
    const late = projectSpendingLimit(data, start, '0', { salaryDay: 20, day: 8 })

    expect(early.months[5].spending_limit).toBe('200.00')
    expect(early.months[0].month_end_spending_limit).toBe('200.00')
    expect(late.months[5]).toMatchObject({ spending_limit: '0.00', funding_gap: '200.00' })
    expect(early.months[1].days).toEqual([
      { date: '2032-01-05', income: '400.00', fixed_bills: '0.00', card_expenses: '0.00', balance_before_receipt: '1000.00', balance: '1400.00' },
      { date: '2032-01-15', income: '0.00', fixed_bills: '200.00', card_expenses: '0.00', balance_before_receipt: '1200.00', balance: '1200.00' },
      { date: '2032-01-20', income: '0.00', fixed_bills: '0.00', card_expenses: '1000.00', balance_before_receipt: '200.00', balance: '200.00' },
    ])
    expect(late.months[1].days.at(-1)).toMatchObject({ balance_before_receipt: '-200.00', balance: '200.00' })
  })

  it('reserva vencimentos passados hoje, ajusta o dia 31 e usa somente a receita ainda a receber no mês atual', () => {
    const data = plan()
    data.bill_payments = []
    data.fixed_bills[0].due_day = 2
    data.cards[0].due_day = 31
    const timed = projectSpendingLimit(data, start, '50.75', { salaryDay: 31, day: 8, remainingIncomeDay: 18 })

    expect(timed.months[0].days).toEqual([
      { date: '2031-12-08', income: '0.00', fixed_bills: '200.00', card_expenses: '0.00', balance_before_receipt: '800.00', balance: '800.00' },
      { date: '2031-12-18', income: '50.75', fixed_bills: '0.00', card_expenses: '0.00', balance_before_receipt: '800.00', balance: '850.75' },
    ])
    expect(timed.months[2].days.at(-1)).toMatchObject({ date: '2032-02-29', card_expenses: '500.20', income: '400.00' })
    const fallback = projectSpendingLimit(data, start, '50.75', { salaryDay: 5, day: 8 })
    expect(fallback.months[0].days.at(-1)).toMatchObject({ date: '2031-12-31', income: '50.75' })
  })

  it('separa déficit de receita ausente e respeita receita estimada de zero', () => {
    const data = plan()
    data.configs[2].estimated_income = '0.00'
    data.expenses[2].amount = '1000.00'
    const result = projectSpendingLimit(data, start)
    expect(result.months[2]).toMatchObject({ spending_limit: '0.00', funding_gap: '200.30' })
    data.configs[3].estimated_income = null
    const incomplete = projectSpendingLimit(data, start)
    expect(incomplete.months[2].spending_limit).toBe('0.00')
    expect(incomplete.months[0].month_end_spending_limit).toBeNull()
    expect(incomplete.months[5]).toMatchObject({
      spending_limit: null, missing: [{ year: 2032, month: 3, fields: ['Receita estimada'] }],
    })
    data.configs[0].balance = null
    expect(projectSpendingLimit(data, start).months[0]).toMatchObject({
      spending_limit: null, missing: [{ ...start, fields: ['Saldo Atual'] }],
    })
  })
})
