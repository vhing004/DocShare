import axios, { type AxiosProgressEvent } from 'axios'
import apiClient from '@/lib/api'
import type {
  AnswerSource,
  DocumentGrade,
  DocumentSubject,
  ImportConfidenceLevel,
  ImportSession,
  ImportSessionDetail,
  ImportStatus,
  PaginatedResponse,
  ParsedQuestion,
  UploadProgress,
} from '@/types'

export interface CreateImportSessionPayload {
  file: File
  answer_file?: File | null
  title?: string
  subject?: DocumentSubject
  grade?: DocumentGrade
  year?: number | null
}

export async function listImportSessions(page = 1): Promise<PaginatedResponse<ImportSession>> {
  const res = await apiClient.get<PaginatedResponse<ImportSession>>('/imports/', {
    params: { page },
  })
  return res.data
}

export async function getImportSession(id: string): Promise<ImportSessionDetail> {
  const res = await apiClient.get<ImportSessionDetail>(`/imports/${id}/`)
  return res.data
}

export async function createImportSession(
  payload: CreateImportSessionPayload,
  onProgress?: (progress: UploadProgress) => void
): Promise<ImportSessionDetail> {
  const formData = new FormData()
  formData.append('file', payload.file)
  if (payload.answer_file) {
    formData.append('answer_file', payload.answer_file)
  }
  if (payload.title) {
    formData.append('title', payload.title)
  }
  if (payload.subject) {
    formData.append('subject', payload.subject)
  }
  if (payload.grade) {
    formData.append('grade', payload.grade)
  }
  if (payload.year) {
    formData.append('year', String(payload.year))
  }

  const res = await apiClient.post<ImportSessionDetail>('/imports/', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (evt: AxiosProgressEvent) => {
      if (!onProgress || !evt.total) return
      onProgress({
        loaded: evt.loaded,
        total: evt.total,
        percent: Math.round((evt.loaded * 100) / evt.total),
      })
    },
  })
  return res.data
}

export async function deleteImportSession(id: string): Promise<void> {
  await apiClient.delete(`/imports/${id}/`)
}

export async function listImportQuestions(
  id: string,
  params?: { confidence_level?: ImportConfidenceLevel; page?: number }
): Promise<PaginatedResponse<ParsedQuestion>> {
  const res = await apiClient.get<PaginatedResponse<ParsedQuestion>>(`/imports/${id}/questions/`, {
    params,
  })
  return res.data
}

export function getImportStatusLabel(status: ImportStatus): string {
  const map: Record<ImportStatus, string> = {
    pending: 'Chờ xử lý',
    processing: 'Đang phân tích',
    completed: 'Hoàn thành',
    failed: 'Thất bại',
  }
  return map[status] ?? status
}

export function getConfidenceBadge(level: ImportConfidenceLevel): {
  label: string
  className: string
} {
  const map: Record<ImportConfidenceLevel, { label: string; className: string }> = {
    high: {
      label: 'Tin cậy cao (Xanh)',
      className: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    },
    medium: {
      label: 'Cần kiểm tra (Vàng)',
      className: 'bg-amber-100 text-amber-800 border-amber-200',
    },
    low: {
      label: 'Cần sửa (Đỏ)',
      className: 'bg-red-100 text-red-800 border-red-200',
    },
  }
  return map[level]
}

export function getAnswerSourceLabel(source: AnswerSource): string {
  const map: Record<AnswerSource, string> = {
    answer_file: 'Tệp đáp án riêng',
    answer_table: 'Bảng đáp án cuối đề',
    inline_format: 'Đánh dấu trong phương án',
    solution: 'Lời giải',
    none: 'Chưa có đáp án',
  }
  return map[source] ?? source
}

export function extractImportError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { detail?: string; file?: string[]; answer_file?: string[] } | undefined
    if (data?.detail) return data.detail
    if (Array.isArray(data?.file) && data.file[0]) return data.file[0]
    if (Array.isArray(data?.answer_file) && data.answer_file[0]) return data.answer_file[0]
  }
  return 'Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại.'
}
