import axios, { type AxiosProgressEvent } from 'axios'
import apiClient from '@/lib/api'
import type {
  AnswerSource,
  DocumentGrade,
  DocumentSubject,
  DocumentVisibility,
  ExamDifficulty,
  ImportConfidenceLevel,
  ImportSession,
  ImportSessionDetail,
  ImportStatus,
  PaginatedResponse,
  ParsedQuestion,
  PublishedExam,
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

export interface QuestionOptionInput {
  label: string
  content: string
}

export interface ParsedQuestionWritePayload {
  content?: string
  explanation?: string
  correct_answer?: string
  is_skipped?: boolean
  source_page?: number | null
  options?: QuestionOptionInput[]
  after_question_id?: number | null
}

export interface PublishExamPayload {
  title: string
  description?: string
  subject: DocumentSubject
  grade: DocumentGrade
  year?: number | null
  difficulty: ExamDifficulty
  duration_minutes: number
  visibility: DocumentVisibility
  shuffle_questions: boolean
  shuffle_options: boolean
  show_answer_immediately: boolean
  request_public_review?: boolean
}

export async function getImportPreviewHtml(id: string): Promise<string> {
  const res = await apiClient.get<{ html: string }>(`/imports/${id}/preview-html/`)
  return res.data.html
}

export async function createImportQuestion(
  sessionId: string,
  payload: ParsedQuestionWritePayload
): Promise<ParsedQuestion> {
  const res = await apiClient.post<ParsedQuestion>(`/imports/${sessionId}/questions/`, payload)
  return res.data
}

export async function updateImportQuestion(
  sessionId: string,
  questionId: number,
  payload: ParsedQuestionWritePayload
): Promise<ParsedQuestion> {
  const res = await apiClient.patch<ParsedQuestion>(
    `/imports/${sessionId}/questions/${questionId}/`,
    payload
  )
  return res.data
}

export async function deleteImportQuestion(sessionId: string, questionId: number): Promise<void> {
  await apiClient.delete(`/imports/${sessionId}/questions/${questionId}/`)
}

export async function mergeNextImportQuestion(
  sessionId: string,
  questionId: number
): Promise<ParsedQuestion> {
  const res = await apiClient.post<ParsedQuestion>(
    `/imports/${sessionId}/questions/${questionId}/merge-next/`
  )
  return res.data
}

export async function reorderImportQuestions(
  sessionId: string,
  questionIds: number[]
): Promise<ParsedQuestion[]> {
  const res = await apiClient.post<ParsedQuestion[]>(`/imports/${sessionId}/questions/reorder/`, {
    question_ids: questionIds,
  })
  return res.data
}

export async function publishImportSession(
  sessionId: string,
  payload: PublishExamPayload
): Promise<PublishedExam> {
  const res = await apiClient.post<PublishedExam>(`/imports/${sessionId}/publish/`, payload)
  return res.data
}

export interface AnswerFileUploadResult {
  dry_run: boolean
  extracted_total: number
  matched_count: number
  fill_missing_count?: number
  overwrite_count?: number
  updated_count?: number
  answer_filename?: string
  preview?: Array<{
    question_id: number
    question_number: number
    current_answer: string
    new_answer: string
    will_update: boolean
  }>
}

export async function uploadImportAnswerFile(
  sessionId: string,
  file: File,
  options: { mode?: 'fill_missing' | 'overwrite'; dryRun?: boolean } = {}
): Promise<AnswerFileUploadResult> {
  const form = new FormData()
  form.append('answer_file', file)
  form.append('mode', options.mode ?? 'fill_missing')
  form.append('dry_run', options.dryRun ? 'true' : 'false')
  const res = await apiClient.post<AnswerFileUploadResult>(
    `/imports/${sessionId}/answer-file/`,
    form,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
    }
  )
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

export function getImportStageLabel(stage?: string | null): string {
  const map: Record<string, string> = {
    validation: 'Kiểm tra tệp',
    storage: 'Đọc tệp từ lưu trữ',
    extraction: 'Trích xuất nội dung',
    question_parsing: 'Nhận diện câu hỏi',
    answer_matching: 'Ghép đáp án',
    saving: 'Lưu kết quả',
  }
  return (stage && map[stage]) || 'Xử lý tệp'
}

export function getImportErrorHint(code?: string | null): string | null {
  if (!code) return null
  const map: Record<string, string> = {
    ENCRYPTED_FILE: 'Hãy mở file và tắt mật khẩu bảo vệ trước khi tải lên lại.',
    CORRUPT_FILE: 'Kiểm tra file có mở được bình thường trên máy tính hoặc xuất lại PDF/DOCX mới.',
    SCANNED_PDF_UNSUPPORTED: 'Hãy dùng bản PDF có thể chọn/sao chép chữ hoặc chuyển sang file DOCX.',
    LIMIT_EXCEEDED: 'Chia nhỏ đề thi thành các phần dưới 50 trang (PDF) hoặc dưới 10MB (DOCX).',
    NO_QUESTIONS_FOUND: 'Đảm bảo các câu bắt đầu bằng "Câu 1." / "1." và phương án ghi rõ A., B., C., D.',
    TRANSIENT_STORAGE_ERROR: 'Sự cố kết nối lưu trữ tạm thời — bạn có thể tải lên lại sau ít phút.',
    WORKER_ERROR: 'Hệ thống gặp sự cố tạm thời khi phân tích. Vui lòng thử lại.',
  }
  return map[code] ?? null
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
