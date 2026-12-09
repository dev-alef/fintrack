import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { expect, it } from 'vitest'
import app from '../index'

it('salva a classificação por registro e soma somente os investimentos guardados à parte', async () => {
  const signup = await request(app).post('/api/auth/sign-up/email')
    .set('Origin', 'http://localhost:5173')
    .send({ email: `wealth_${randomUUID()}@example.test`, name: 'Patrimônio', password: 'TestOnlyPassword123!' })
    .expect(200)
  const cookie = signup.headers['set-cookie']
  const goal = await request(app).post('/goals').set('Cookie', cookie)
    .send({ title: 'Viagem', target_amount: 500, current_amount: 100, wealth_location: 'investments' }).expect(201)
  expect(goal.body.wealth_location).toBe('investments')
  await request(app).put(`/goals/${goal.body.id}`).set('Cookie', cookie).send({ wealth_location: 'goals' }).expect(400)
  await request(app).put(`/goals/${goal.body.id}`).set('Cookie', cookie).send({ wealth_location: 'balance' }).expect(200)
  await request(app).put(`/goals/${goal.body.id}`).set('Cookie', cookie).send({ current_amount: 120 }).expect(200)
  const goals = await request(app).get('/goals').set('Cookie', cookie).expect(200)
  expect(goals.body[0]).toMatchObject({ wealth_location: 'balance', current_amount: '120.00' })

  const type = await request(app).post('/investments/types').set('Cookie', cookie).send({ name: 'Renda fixa' }).expect(201)
  const investmentData = { type_id: type.body.id, name: 'Tesouro', invested_amount: 200 }
  const separate = await request(app).post('/investments').set('Cookie', cookie).send(investmentData).expect(201)
  expect(separate.body.wealth_location).toBe('separate')
  await request(app).post('/investments').set('Cookie', cookie)
    .send({ ...investmentData, name: 'CDB', wealth_location: 'goals' }).expect(201)
  await request(app).post('/investments').set('Cookie', cookie)
    .send({ ...investmentData, wealth_location: 'investments' }).expect(400)
  const portfolio = await request(app).get('/investments/portfolio').set('Cookie', cookie).expect(200)
  expect(portfolio.body[0]).toMatchObject({ total_current: '400.00', wealth_current: '200.00' })
  await request(app).put(`/investments/${separate.body.id}`).set('Cookie', cookie)
    .send({ wealth_location: 'balance' }).expect(200)
  const updated = await request(app).get('/investments/portfolio').set('Cookie', cookie).expect(200)
  expect(updated.body[0]).toMatchObject({ total_current: '400.00', wealth_current: '0' })
})
