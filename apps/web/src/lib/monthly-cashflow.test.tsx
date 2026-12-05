import { describe, expect, it } from 'vitest'
import { calculateMonthlyCashflow } from './monthly-cashflow'

describe('calculateMonthlyCashflow', () => {
  it('parte do saldo disponível e desconta apenas compromissos em aberto', () => {
    const data = {
      currentBalance: '1250.50', estimatedIncome: '4000.00',
      fixedBills: [{ amount: '200.00', paid: true }, { amount: '1200.00', paid: false }],
      cardInvoices: [{ amount: '600.00', paid: true }, { amount: '1000.00', paid: false }],
    }
    expect(calculateMonthlyCashflow(data)).toMatchObject({
      fixedBills: 1400, cardInvoices: 1600, openFixedBills: 1200, openCardInvoices: 1000,
      monthEndBalance: -949.5,
    })
  })
  it('não soma novamente a receita já incluída no Saldo Atual', () => {
    const data = { currentBalance: '5231.00', estimatedIncome: '3390.00', fixedBills: [{ amount: '2273.80' }], cardInvoices: [{ amount: '1901.00' }] }
    expect(calculateMonthlyCashflow(data).monthEndBalance).toBe(1056.20)
    const changedIncome={...data,estimatedIncome:'9999.00'}
    expect(calculateMonthlyCashflow(changedIncome).monthEndBalance).toBe(1056.20)
  })
  it('preserva previsão negativa e centavos, tratando status ausente como em aberto', () => {
    expect(calculateMonthlyCashflow({ currentBalance: '0.10', fixedBills: [{ amount: '0.40' }], cardInvoices: [{ amount: '0.20' }] }).monthEndBalance).toBe(-0.50)
  })
})
