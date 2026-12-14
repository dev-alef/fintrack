import type { PoolClient } from 'pg'
import pool, { query } from '../db/client'

interface TransactionFilters {
  userId: string
  type?: string
  category_id?: string
  month?: string
  year?: string
  page?: number
  limit?: number
}

type Tipo = 'income' | 'expense'

interface TransactionInput {
  title: string
  amount: number
  type: Tipo
  date: string
  category_id?: string
  notes?: string
}

async function withTransaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await run(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

const signed = (amount: string | number, type: Tipo) => type === 'income' ? String(amount) : '-' + amount

async function assertCategory(client: PoolClient, userId: string, id?: string) {
  if (!id) return
  const result = await client.query('SELECT id FROM categories WHERE id = $1 AND user_id = $2', [id, userId])
  if (!result.rowCount) throw new Error('Categoria não encontrada')
}

export async function listCategories(userId: string) {
  const result = await query('SELECT name FROM categories WHERE user_id = $1 GROUP BY name ORDER BY name', [userId])
  return result.rows.map(row => row.name as string)
}

export async function createTransaction(userId: string, data: TransactionInput & { category_name?: string }) {
  return withTransaction(async client => {
    await assertCategory(client, userId, data.category_id)
    const balance = await client.query(
      `WITH today AS (SELECT (NOW() AT TIME ZONE 'America/Sao_Paulo')::date AS date)
       INSERT INTO monthly_config (user_id, month, year, estimated_income, balance)
       SELECT $1, EXTRACT(MONTH FROM date), EXTRACT(YEAR FROM date), NULL, ROUND($2::numeric, 2) FROM today
       ON CONFLICT (user_id, month, year) DO UPDATE
       SET balance = COALESCE(monthly_config.balance, 0) + EXCLUDED.balance, updated_at = NOW()
       RETURNING id`,
      [userId, signed(data.amount, data.type)],
    )

    // The balance upsert serializes new entries for this user in the current month.
    let categoryId = data.category_id
    if (!categoryId && data.category_name) {
      const existing = await client.query(
        'SELECT id FROM categories WHERE user_id = $1 AND LOWER(name) = LOWER($2) ORDER BY id LIMIT 1',
        [userId, data.category_name],
      )
      const category = existing.rows[0] || (await client.query(
        'INSERT INTO categories (user_id, name) VALUES ($1, $2) RETURNING id',
        [userId, data.category_name],
      )).rows[0]
      categoryId = category.id
    }

    const result = await client.query(
      `INSERT INTO transactions (user_id, title, amount, type, date, category_id, notes, balance_config_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [userId, data.title, data.amount, data.type, data.date, categoryId ?? null, data.notes ?? null, balance.rows[0].id],
    )
    return result.rows[0]
  })
}

export async function listTransactions(filters: TransactionFilters) {
  const { userId, type, category_id, month, year, page = 1, limit = 10 } = filters
  const offset = (page - 1) * limit

  const conditions: string[] = ['t.user_id = $1']
  const params: unknown[] = [userId]
  let paramIndex = 2

  if (type) {
    conditions.push(`t.type = $${paramIndex++}`)
    params.push(type)
  }

  if (category_id) {
    conditions.push(`t.category_id = $${paramIndex++}`)
    params.push(category_id)
  }

  if (month && year) {
    conditions.push(`EXTRACT(MONTH FROM t.date) = $${paramIndex++}`)
    params.push(Number(month))
    conditions.push(`EXTRACT(YEAR FROM t.date) = $${paramIndex++}`)
    params.push(Number(year))
  } else if (year) {
    conditions.push(`EXTRACT(YEAR FROM t.date) = $${paramIndex++}`)
    params.push(Number(year))
  }

  const where = conditions.join(' AND ')

  const countResult = await query(
    `SELECT COUNT(*) FROM transactions t WHERE ${where}`,
    params
  )
  const total = Number(countResult.rows[0].count)

  const dataResult = await query(
    `SELECT t.*, c.name as category_name, c.color as category_color, c.icon as category_icon
     FROM transactions t
     LEFT JOIN categories c ON t.category_id = c.id
     WHERE ${where}
     ORDER BY t.date DESC, t.created_at DESC
     LIMIT $${paramIndex++} OFFSET $${paramIndex++}`,
    [...params, limit, offset]
  )

  return {
    data: dataResult.rows,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  }
}

export async function getTransactionById(id: string, userId: string) {
  const result = await query(
    `SELECT t.*, c.name as category_name, c.color as category_color
     FROM transactions t
     LEFT JOIN categories c ON t.category_id = c.id
     WHERE t.id = $1 AND t.user_id = $2`,
    [id, userId]
  )
  return result.rows[0] || null
}

export async function updateTransaction(id: string, userId: string, data: Partial<TransactionInput>) {
  return withTransaction(async client => {
    const previous = (await client.query(
      'SELECT amount, type, balance_config_id FROM transactions WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [id, userId],
    )).rows[0]
    if (!previous) throw new Error('Transação não encontrada')
    await assertCategory(client, userId, data.category_id)

    const result = await client.query(
      `UPDATE transactions
       SET title = COALESCE($1, title),
           amount = COALESCE($2, amount),
           type = COALESCE($3, type),
           date = COALESCE($4, date),
           category_id = COALESCE($5, category_id),
           notes = COALESCE($6, notes),
           updated_at = NOW()
       WHERE id = $7 AND user_id = $8
       RETURNING *`,
      [data.title, data.amount, data.type, data.date, data.category_id, data.notes, id, userId],
    )
    const updated = result.rows[0]
    if (previous.balance_config_id && (previous.amount !== updated.amount || previous.type !== updated.type)) {
      await adjustBalance(client, userId, previous.balance_config_id, signed(previous.amount, previous.type), signed(updated.amount, updated.type))
    }
    return updated
  })
}

async function adjustBalance(client: PoolClient, userId: string, configId: string, before: string, after: string) {
  await client.query(
    'UPDATE monthly_config SET balance = balance + $4::numeric - $3::numeric, updated_at = NOW() WHERE id = $1 AND user_id = $2 AND balance IS NOT NULL',
    [configId, userId, before, after],
  )
}

export async function deleteTransaction(id: string, userId: string) {
  return withTransaction(async client => {
    const transaction = (await client.query(
      'DELETE FROM transactions WHERE id = $1 AND user_id = $2 RETURNING amount, type, balance_config_id',
      [id, userId],
    )).rows[0]
    if (!transaction) throw new Error('Transação não encontrada')

    if (transaction.balance_config_id) {
      await adjustBalance(client, userId, transaction.balance_config_id, signed(transaction.amount, transaction.type), '0')
    }
    return true
  })
}

export async function getSummary(userId: string, month?: string, year?: string) {
  const conditions: string[] = ['t.user_id = $1']
  const params: unknown[] = [userId]
  let paramIndex = 2

  if (month && year) {
    conditions.push(`EXTRACT(MONTH FROM t.date) = $${paramIndex++}`)
    params.push(Number(month))
    conditions.push(`EXTRACT(YEAR FROM t.date) = $${paramIndex++}`)
    params.push(Number(year))
  } else if (year) {
    conditions.push(`EXTRACT(YEAR FROM t.date) = $${paramIndex++}`)
    params.push(Number(year))
  }

  const where = conditions.join(' AND ')

  // Totais gerais
  const totalsResult = await query(
    `SELECT
       COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) as total_income,
       COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) as total_expense,
       COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE -t.amount END), 0) as balance
     FROM transactions t
     WHERE ${where}`,
    params
  )

  // Por categoria
  const byCategoryResult = await query(
    `SELECT
       COALESCE(c.name, 'Sem categoria') as category,
       COALESCE(c.color, '#888888') as color,
       COALESCE(c.icon, 'tag') as icon,
       t.type,
       COALESCE(SUM(t.amount), 0) as total,
       COUNT(*) as count
     FROM transactions t
     LEFT JOIN categories c ON t.category_id = c.id
     WHERE ${where}
     GROUP BY COALESCE(c.name, 'Sem categoria'), COALESCE(c.color, '#888888'), COALESCE(c.icon, 'tag'), t.type
     ORDER BY total DESC`,
    params
  )

  // Ano inteiro para o gráfico anual. Consultas sem ano mantêm a janela anterior.
  const monthRange = year
    ? 't.date >= make_date($2, 1, 1) AND t.date < make_date($2 + 1, 1, 1)'
    : "t.date >= NOW() - INTERVAL '6 months'"
  const byMonthResult = await query(
    `SELECT
       TO_CHAR(t.date, 'YYYY-MM') as month,
       COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) as income,
       COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) as expense
     FROM transactions t
     WHERE t.user_id = $1
       AND ${monthRange}
     GROUP BY TO_CHAR(t.date, 'YYYY-MM')
     ORDER BY month ASC`,
    year ? [userId, Number(year)] : [userId]
  )

  return {
    totals: totalsResult.rows[0],
    byCategory: byCategoryResult.rows,
    byMonth: byMonthResult.rows,
  }
}
