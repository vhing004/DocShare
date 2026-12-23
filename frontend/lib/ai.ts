import api from '@/lib/api'
import type { AIExplainResponse, AIQuotaStatus } from '@/types'

export async function explainQuestion(payload: {
  question_id: number
  attempt_id?: string
}): Promise<AIExplainResponse> {
  const { data } = await api.post<AIExplainResponse>('/ai/explain-question/', payload)
  return data
}

export async function getAIQuota(): Promise<AIQuotaStatus> {
  const { data } = await api.get<AIQuotaStatus>('/ai/quota/')
  return data
}
