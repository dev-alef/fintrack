// Bump when cached analyses would describe an obsolete financial formula.
export const INSIGHTS_CACHE_KEY = 'provisao:insights:cash-v4'

export function clearInsightsCache() {
  sessionStorage.removeItem(INSIGHTS_CACHE_KEY)
  sessionStorage.removeItem('provisao:insights:cash-v3')
  sessionStorage.removeItem('provisao:insights:cash-v2')
  sessionStorage.removeItem('provisao:insights')
}
