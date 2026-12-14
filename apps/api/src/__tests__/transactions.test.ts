import { describe, it, expect, beforeAll } from 'vitest'
import request from 'supertest'
import app from '../index'
import { query } from '../db/client'
import { businessToday } from '../services/business-calendar'

// A autenticacao virou sessao em cookie, entao os testes deixam de anexar
// Authorization: Bearer e passam a reaproveitar o cookie devolvido no login,
// que e exatamente o que o navegador faz.
describe('Transacoes', () => {
  let cookie: string
  let userId: string
  const today = businessToday()
  const [year, month] = today.split('-').map(Number)
  const user = {
    name: 'Teste Transacoes',
    email: `tx_${Date.now()}@teste.com`,
    password: 'senhaDeTeste123',
  }

  beforeAll(async () => {
    const res = await request(app).post('/api/auth/sign-up/email').send(user)
    cookie = String(res.headers['set-cookie'])
    userId = res.body.user.id
  })

  it('sem sessao responde 401', async () => {
    const res = await request(app).get('/transactions')
    expect(res.status).toBe(401)
  })

  it('com sessao lista transacoes', async () => {
    const res = await request(app).get('/transactions').set('Cookie', cookie)
    expect(res.status).toBe(200)
  })

  it('cria uma transacao', async () => {
    const res = await request(app)
      .post('/transactions')
      .set('Cookie', cookie)
      .send({
        title: 'Compra de teste',
        amount: 42.5,
        type: 'expense',
        date: new Date().toISOString().slice(0, 10),
      })

    expect(res.status).toBe(201)
    expect(res.body.title).toBe('Compra de teste')
    const config = await request(app).get(`/finance/config?year=${year}&month=${month}`).set('Cookie', cookie)
    expect(config.body).toMatchObject({ balance: '-42.50', estimated_income: null })
  })

  it('soma e desconta no saldo atual uma única vez, reaproveita categoria e organiza registros pela data', async () => {
    await query(
      `UPDATE monthly_config SET balance = 1000, estimated_income = 2500
       WHERE user_id = $1 AND month = $2 AND year = $3`,
      [userId, month, year],
    )
    const previousYear = year - 1
    const create = (data: { amount: number; type: string; category_name: string }) =>
      request(app).post('/transactions').set('Cookie', cookie)
        .send({ title: 'Lançamento avulso', date: `${previousYear}-01-10`, ...data })
    const responses = await Promise.all([
      create({ amount: 100.12, type: 'income', category_name: 'Freelance' }),
      create({ amount: 32.23, type: 'expense', category_name: 'freelance' }),
    ])
    expect(responses.map(response => response.status)).toEqual([201, 201])
    const [income, expense] = responses.map(response => response.body)
    expect(income.category_id).toBe(expense.category_id)
    const categories = await request(app).get('/transactions/categories').set('Cookie', cookie)
    expect(categories.body.map((name: string) => name.toLowerCase())).toEqual(['freelance'])
    const state = () => request(app).get(`/finance/config?year=${year}&month=${month}`).set('Cookie', cookie)
    expect((await state()).body).toMatchObject({ balance: '1067.89', estimated_income: '2500.00' })

    const summary = await request(app).get(`/transactions/summary?year=${previousYear}&month=12`).set('Cookie', cookie)
    expect(summary.body.byMonth).toContainEqual({ month: `${previousYear}-01`, income: '100.12', expense: '32.23' })
    expect(summary.body.totals).toMatchObject({ total_income: '0', total_expense: '0' })

    const wrongCategory = await request(app).post('/transactions').set('Cookie', cookie)
      .send({ title: 'Categoria inexistente', amount: 50, type: 'income', date: today, category_id: '7590bdfd-b964-4f80-a849-2c9a6f015677' })
    expect(wrongCategory.status).toBe(404)
    expect((await state()).body.balance).toBe('1067.89')

    const update = await request(app).put(`/transactions/${income.id}`).set('Cookie', cookie).send({ amount: 110.12 })
    expect(update.status).toBe(200)
    expect((await state()).body.balance).toBe('1077.89')

    for (const id of [income.id, expense.id]) {
      expect((await request(app).delete(`/transactions/${id}`).set('Cookie', cookie)).status).toBe(200)
    }
    expect((await state()).body).toMatchObject({ balance: '1000.00', estimated_income: '2500.00' })
  })

  it('excluir registro anterior à migração não movimenta saldo', async () => {
    const row = await query(
      `INSERT INTO transactions (user_id, title, amount, type, date)
       VALUES ($1, 'Histórico', 30, 'expense', $2) RETURNING id`,
      [userId, today],
    )
    const config = () => request(app).get(`/finance/config?year=${year}&month=${month}`).set('Cookie', cookie)
    const before = (await config()).body.balance
    const result = await request(app).delete(`/transactions/${row.rows[0].id}`).set('Cookie', cookie)
    expect(result.status).toBe(200)
    expect((await config()).body.balance).toBe(before)
  })

  it('recusa transacao invalida', async () => {
    const res = await request(app)
      .post('/transactions')
      .set('Cookie', cookie)
      .send({ title: '', amount: -1, type: 'invalido', date: 'nao-e-data' })

    expect(res.status).toBe(400)
  })
})
