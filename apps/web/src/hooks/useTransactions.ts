import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import api from '../services/api'
import { useSession } from '../lib/auth-client'
import { clearInsightsCache } from '../lib/insights-cache'

interface TransactionFilters {
  page?: number
  type?: string
  month?: string
  year?: string
}

export function useTransactions(filters: TransactionFilters = {}) {
  const { data: session } = useSession()
  return useQuery({
    queryKey: ['transactions', session?.user.id, filters],
    enabled: !!session?.user.id,
    queryFn: async () => {
      const params = new URLSearchParams()
      Object.entries(filters).forEach(([k, v]) => { if (v) params.set(k, String(v)) })
      const { data } = await api.get(`/transactions?${params}`)
      return data
    },
  })
}

export function useSummary(month?: string, year?: string) {
  const { data: session } = useSession()
  return useQuery({
    queryKey: ['summary', session?.user.id, month, year],
    enabled: !!session?.user.id,
    queryFn: async () => {
      const params = new URLSearchParams()
      if (month) params.set('month', month)
      if (year) params.set('year', year)
      const { data } = await api.get(`/transactions/summary?${params}`)
      return data
    },
  })
}

export function useTransactionCategories() {
  const { data: session } = useSession()
  return useQuery({
    queryKey: ['transactionCategories', session?.user.id],
    enabled: !!session?.user.id,
    queryFn: async () => (await api.get<string[]>('/transactions/categories')).data,
  })
}

function useRefreshTransactionData() {
  const queryClient = useQueryClient()
  return () => {
    clearInsightsCache()
    return Promise.all(['transactions', 'transactionCategories', 'summary', 'config', 'annualSummary', 'cardPayoff', 'threeMonthForecast']
      .map(key => queryClient.invalidateQueries({ queryKey: [key] })))
  }
}

export function useCreateTransaction() {
  return useMutation({
    mutationFn: (data: unknown) => api.post('/transactions', data).then(r => r.data),
    onSuccess: useRefreshTransactionData(),
  })
}

export function useDeleteTransaction() {
  return useMutation({
    mutationFn: (id: string) => api.delete(`/transactions/${id}`),
    onSuccess: useRefreshTransactionData(),
  })
}
