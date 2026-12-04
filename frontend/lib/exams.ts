import apiClient from '@/lib/api'
import type { ExamDifficulty, PaginatedResponse, PublishedExam } from '@/types'

export async function listMyExams(page = 1): Promise<PaginatedResponse<PublishedExam>> {
  const res = await apiClient.get<PaginatedResponse<PublishedExam>>('/exams/mine/', {
    params: { page },
  })
  return res.data
}

export async function getExamDetail(id: string): Promise<PublishedExam> {
  const res = await apiClient.get<PublishedExam>(`/exams/${id}/`)
  return res.data
}

export function getDifficultyLabel(difficulty: ExamDifficulty): string {
  const map: Record<ExamDifficulty, string> = {
    easy: 'Cơ bản',
    medium: 'Trung bình',
    hard: 'Nâng cao',
    mixed: 'Tổng hợp',
  }
  return map[difficulty] ?? difficulty
}
