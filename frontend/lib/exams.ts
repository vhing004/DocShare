import apiClient, { getServerApiBaseUrl } from '@/lib/api'
import type {
  DocumentGrade,
  DocumentSubject,
  DocumentVisibility,
  ExamDifficulty,
  ExamLibraryParams,
  ExamSortOption,
  ExamSuggestion,
  PaginatedResponse,
  PublishedExam,
} from '@/types'

export const DIFFICULTY_LABELS: Record<ExamDifficulty, string> = {
  easy: 'Cơ bản',
  medium: 'Trung bình',
  hard: 'Nâng cao',
  mixed: 'Tổng hợp',
}

export const DIFFICULTY_OPTIONS: Array<{ value: ExamDifficulty; label: string }> = [
  { value: 'easy', label: 'Cơ bản' },
  { value: 'medium', label: 'Trung bình' },
  { value: 'hard', label: 'Nâng cao' },
  { value: 'mixed', label: 'Tổng hợp' },
]

export const EXAM_SORT_OPTIONS: Array<{ value: ExamSortOption; label: string }> = [
  { value: 'newest', label: 'Mới nhất' },
  { value: 'popular', label: 'Nhiều lượt làm nhất' },
  { value: 'top_rated', label: 'Điểm TB cao nhất' },
  { value: 'relevance', label: 'Liên quan nhất' },
]

function buildLibraryQueryParams(params: ExamLibraryParams = {}): Record<string, string | number | boolean> {
  const query: Record<string, string | number | boolean> = {}
  if (params.owner !== undefined && params.owner !== '') query.owner = params.owner
  if (params.q && params.q.trim()) query.q = params.q.trim()
  if (params.subject) query.subject = params.subject
  if (params.grade) query.grade = params.grade
  if (params.difficulty) query.difficulty = params.difficulty
  if (params.year) query.year = params.year
  if (params.has_explanation) query.has_explanation = 'true'
  if (params.in_questions === false) query.in_questions = 'false'
  if (params.sort) query.sort = params.sort
  if (params.page && params.page > 1) query.page = params.page
  if (params.page_size) query.page_size = params.page_size
  return query
}

export async function listPublicExams(
  params: ExamLibraryParams = {}
): Promise<PaginatedResponse<PublishedExam>> {
  const res = await apiClient.get<PaginatedResponse<PublishedExam>>('/exams/', {
    params: buildLibraryQueryParams(params),
  })
  return res.data
}

export async function getExamSuggestions(q: string): Promise<ExamSuggestion[]> {
  const trimmed = q.trim()
  if (trimmed.length < 2) return []
  const res = await apiClient.get<ExamSuggestion[]>('/exams/suggestions/', {
    params: { q: trimmed },
  })
  return res.data
}

export async function getExamDetail(id: string): Promise<PublishedExam> {
  const res = await apiClient.get<PublishedExam>(`/exams/${id}/`)
  return res.data
}

export async function getRelatedExams(id: string): Promise<PublishedExam[]> {
  const res = await apiClient.get<PublishedExam[]>(`/exams/${id}/related/`)
  return res.data
}

export async function listMyExams(
  page = 1,
  filters?: { visibility?: DocumentVisibility | ''; review_status?: string }
): Promise<PaginatedResponse<PublishedExam>> {
  const res = await apiClient.get<PaginatedResponse<PublishedExam>>('/exams/mine/', {
    params: {
      page,
      ...(filters?.visibility ? { visibility: filters.visibility } : {}),
      ...(filters?.review_status ? { review_status: filters.review_status } : {}),
    },
  })
  return res.data
}

export interface ExamEditorOption {
  id?: number
  label: string
  content: string
  is_correct?: boolean
  order_index?: number
}

export interface ExamEditorQuestion {
  id?: number
  order_index?: number
  content: string
  question_type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank'
  correct_answer: string
  explanation: string
  source_page?: number | null
  options: ExamEditorOption[]
}

export interface ExamEditorPayload {
  exam: PublishedExam
  version: number
  questions: ExamEditorQuestion[]
  regrade_queued?: boolean
  regrade_blocked?: boolean
  answer_changes_count?: number
}

export interface ExamEditorSavePayload {
  title: string
  description: string
  subject: DocumentSubject
  grade: DocumentGrade
  year: number | null
  difficulty: ExamDifficulty
  duration_minutes: number
  shuffle_questions: boolean
  shuffle_options: boolean
  show_answer_immediately: boolean
  change_note?: string
  regrade_previous_attempts?: boolean
  questions: ExamEditorQuestion[]
}

export async function getExamEditor(id: string): Promise<ExamEditorPayload> {
  const res = await apiClient.get<ExamEditorPayload>(`/exams/${id}/editor/`)
  return res.data
}

export async function saveExamEditor(
  id: string,
  payload: ExamEditorSavePayload
): Promise<ExamEditorPayload> {
  const res = await apiClient.put<ExamEditorPayload>(`/exams/${id}/editor/`, payload)
  return res.data
}

export interface ExamEditorAnswerFileResult {
  extracted_total: number
  matched_count: number
  fill_missing_count: number
  overwrite_count: number
  answers: Record<string, string>
  matched_answers: Record<string, string>
}

export async function parseExamEditorAnswerFile(
  id: string,
  file: File
): Promise<ExamEditorAnswerFileResult> {
  const form = new FormData()
  form.append('answer_file', file)
  const res = await apiClient.post<ExamEditorAnswerFileResult>(
    `/exams/${id}/editor/answer-file/`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  )
  return res.data
}

export async function submitExamReview(
  id: string,
  action: 'submit' | 'cancel' = 'submit'
): Promise<PublishedExam> {
  const res = await apiClient.post<PublishedExam>(`/exams/${id}/submit-review/`, { action })
  return res.data
}

export interface QuestionCommentReply {
  id: number
  question_order: number
  author: {
    id: number
    display_name: string
    avatar_url: string | null
  }
  content: string
  is_author_reply: boolean
  author_liked: boolean
  author_liked_at: string | null
  parent: number | null
  created_at: string
}

export interface QuestionCommentItem extends QuestionCommentReply {
  replies: QuestionCommentReply[]
}

export async function listQuestionComments(
  examId: string,
  questionOrder?: number
): Promise<QuestionCommentItem[]> {
  const res = await apiClient.get<QuestionCommentItem[]>(`/exams/${examId}/comments/`, {
    params: questionOrder ? { question_order: questionOrder } : undefined,
  })
  return res.data
}

export async function createQuestionComment(
  examId: string,
  payload: {
    question_order: number
    question_id?: number | null
    parent_id?: number | null
    content: string
  }
): Promise<QuestionCommentItem | QuestionCommentReply> {
  const res = await apiClient.post<QuestionCommentItem | QuestionCommentReply>(
    `/exams/${examId}/comments/`,
    payload
  )
  return res.data
}

export async function toggleAuthorLikeComment(
  examId: string,
  commentId: number
): Promise<{ id: number; author_liked: boolean; author_liked_at: string | null }> {
  const res = await apiClient.post<{
    id: number
    author_liked: boolean
    author_liked_at: string | null
  }>(`/exams/${examId}/comments/${commentId}/author-like/`)
  return res.data
}

export interface ExamUpdatePayload {
  title?: string
  description?: string
  duration_minutes?: number
  visibility?: DocumentVisibility
  shuffle_questions?: boolean
  shuffle_options?: boolean
  show_answer_immediately?: boolean
}

export async function updateExam(
  id: string,
  payload: ExamUpdatePayload
): Promise<PublishedExam> {
  const res = await apiClient.patch<PublishedExam>(`/exams/${id}/`, payload)
  return res.data
}

export async function deleteExam(id: string): Promise<void> {
  await apiClient.delete(`/exams/${id}/`)
}

// ==============================================================================
// SERVER-SIDE FETCH HELPERS (dùng trong Next.js Server Components)
// ==============================================================================

export async function fetchPublicExamsServer(
  params: ExamLibraryParams = {}
): Promise<PaginatedResponse<PublishedExam> | null> {
  try {
    const queryObj = buildLibraryQueryParams(params)
    const searchParams = new URLSearchParams()
    Object.entries(queryObj).forEach(([k, v]) => searchParams.set(k, String(v)))
    const qs = searchParams.toString()
    const url = `${getServerApiBaseUrl()}/api/exams/${qs ? `?${qs}` : ''}`
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (!res.ok) return null
    return (await res.json()) as PaginatedResponse<PublishedExam>
  } catch {
    return null
  }
}

export async function fetchFeaturedExamsServer(): Promise<PublishedExam[]> {
  try {
    const res = await fetch(`${getServerApiBaseUrl()}/api/exams/featured/`, {
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return []
    return (await res.json()) as PublishedExam[]
  } catch {
    return []
  }
}

export async function fetchExamDetailServer(id: string): Promise<PublishedExam | null> {
  try {
    const res = await fetch(`${getServerApiBaseUrl()}/api/exams/${id}/`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return null
    return (await res.json()) as PublishedExam
  } catch {
    return null
  }
}

export async function fetchRelatedExamsServer(id: string): Promise<PublishedExam[]> {
  try {
    const res = await fetch(`${getServerApiBaseUrl()}/api/exams/${id}/related/`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return []
    return (await res.json()) as PublishedExam[]
  } catch {
    return []
  }
}
