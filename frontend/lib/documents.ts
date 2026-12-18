import type { AxiosProgressEvent } from 'axios'
import apiClient from '@/lib/api'
import type {
  Document,
  DocumentDetail,
  DocumentDownloadResponse,
  DocumentGrade,
  DocumentSubject,
  DocumentUploadResult,
  DocumentVersion,
  DocumentVisibility,
  PaginatedResponse,
  UploadProgress,
} from '@/types'

// ==============================================================================
// HẰNG SỐ & LỰA CHỌN HIỂN THỊ
// ==============================================================================
export const MIME_PDF = 'application/pdf'
export const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export const MAX_PDF_SIZE_BYTES = 50 * 1024 * 1024
export const MAX_DOCX_SIZE_BYTES = 10 * 1024 * 1024

export const SUBJECT_OPTIONS: Array<{ value: DocumentSubject; label: string }> = [
  { value: 'math', label: 'Toán' },
  { value: 'physics', label: 'Vật lý' },
  { value: 'chemistry', label: 'Hóa học' },
  { value: 'biology', label: 'Sinh học' },
  { value: 'literature', label: 'Ngữ văn' },
  { value: 'history', label: 'Lịch sử' },
  { value: 'geography', label: 'Địa lý' },
  { value: 'english', label: 'Tiếng Anh' },
  { value: 'informatics', label: 'Tin học' },
  { value: 'other', label: 'Khác' },
]

export const GRADE_OPTIONS: Array<{ value: DocumentGrade; label: string }> = [
  { value: 'grade_6', label: 'Lớp 6' },
  { value: 'grade_7', label: 'Lớp 7' },
  { value: 'grade_8', label: 'Lớp 8' },
  { value: 'grade_9', label: 'Lớp 9' },
  { value: 'grade_10', label: 'Lớp 10' },
  { value: 'grade_11', label: 'Lớp 11' },
  { value: 'grade_12', label: 'Lớp 12' },
  { value: 'university', label: 'Đại học' },
  { value: 'other', label: 'Khác' },
]

export const VISIBILITY_OPTIONS: Array<{
  value: DocumentVisibility
  label: string
  description: string
}> = [
  {
    value: 'public',
    label: 'Công khai',
    description: 'Hiển thị trên thư viện chung, mọi người đều xem và tải được.',
  },
  {
    value: 'link_only',
    label: 'Chỉ có liên kết',
    description: 'Không xuất hiện ở trang công khai, chỉ ai có đường dẫn mới xem được.',
  },
  {
    value: 'private',
    label: 'Riêng tư',
    description: 'Chỉ mình bạn xem và tải được tài liệu này.',
  },
]

export const SUBJECT_LABELS = Object.fromEntries(SUBJECT_OPTIONS.map((o) => [o.value, o.label]))
export const GRADE_LABELS = Object.fromEntries(GRADE_OPTIONS.map((o) => [o.value, o.label]))
const VISIBILITY_LABELS = Object.fromEntries(VISIBILITY_OPTIONS.map((o) => [o.value, o.label]))

export function getSubjectLabel(subject: string): string {
  return SUBJECT_LABELS[subject] || 'Khác'
}

export function getGradeLabel(grade: string): string {
  return GRADE_LABELS[grade] || 'Khác'
}

export function getVisibilityLabel(visibility: string): string {
  return VISIBILITY_LABELS[visibility] || visibility
}

// ==============================================================================
// PAYLOAD & QUERY PARAMS
// ==============================================================================
export interface ListDocumentsParams {
  owner?: number | string
  subject?: DocumentSubject | ''
  grade?: DocumentGrade | ''
  search?: string
  page?: number
}

export interface ListMyDocumentsParams extends ListDocumentsParams {
  visibility?: DocumentVisibility | ''
}

export interface UploadDocumentPayload {
  file: File
  title?: string
  description?: string
  subject?: DocumentSubject
  grade?: DocumentGrade
  visibility?: DocumentVisibility
}

export interface UpdateDocumentPayload {
  title?: string
  description?: string
  subject?: DocumentSubject
  grade?: DocumentGrade
  visibility?: DocumentVisibility
}

// ==============================================================================
// HELPERS NỘI BỘ
// ==============================================================================
function buildUploadConfig(onProgress?: (progress: UploadProgress) => void) {
  return {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
    onUploadProgress: onProgress
      ? (event: AxiosProgressEvent) => {
          const total = event.total || event.loaded || 1
          const percent = Math.min(100, Math.round((event.loaded / total) * 100))
          onProgress({
            loaded: event.loaded,
            total: event.total || 0,
            percent,
          })
        }
      : undefined,
  }
}

function cleanQueryParams(params?: Record<string, string | number | undefined>) {
  if (!params) return undefined
  const cleaned: Record<string, string | number> = {}
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      cleaned[key] = value
    }
  }
  return cleaned
}

// ==============================================================================
// API CLIENT FUNCTIONS
// ==============================================================================
export async function listDocuments(
  params?: ListDocumentsParams
): Promise<PaginatedResponse<Document>> {
  const { data } = await apiClient.get<PaginatedResponse<Document>>('/documents/', {
    params: cleanQueryParams(params as Record<string, string | number | undefined>),
  })
  return data
}

export async function listMyDocuments(
  params?: ListMyDocumentsParams
): Promise<PaginatedResponse<Document>> {
  const { data } = await apiClient.get<PaginatedResponse<Document>>('/documents/mine/', {
    params: cleanQueryParams(params as Record<string, string | number | undefined>),
  })
  return data
}

export async function getDocument(id: number | string): Promise<DocumentDetail> {
  const { data } = await apiClient.get<DocumentDetail>(`/documents/${id}/`)
  return data
}

export async function uploadDocument(
  payload: UploadDocumentPayload,
  onProgress?: (progress: UploadProgress) => void
): Promise<DocumentUploadResult> {
  const formData = new FormData()
  formData.append('file', payload.file)
  if (payload.title !== undefined) formData.append('title', payload.title)
  if (payload.description !== undefined) formData.append('description', payload.description)
  if (payload.subject) formData.append('subject', payload.subject)
  if (payload.grade) formData.append('grade', payload.grade)
  if (payload.visibility) formData.append('visibility', payload.visibility)

  const response = await apiClient.post<
    DocumentDetail | { duplicate: boolean; detail: string; document: DocumentDetail }
  >('/documents/', formData, buildUploadConfig(onProgress))

  const body = response.data
  if ('duplicate' in body && body.duplicate) {
    return {
      isDuplicate: true,
      detail: body.detail,
      document: body.document,
    }
  }

  return {
    isDuplicate: false,
    document: body as DocumentDetail,
  }
}

export async function updateDocument(
  id: number | string,
  payload: UpdateDocumentPayload
): Promise<DocumentDetail> {
  const { data } = await apiClient.patch<DocumentDetail>(`/documents/${id}/`, payload)
  return data
}

export async function deleteDocument(id: number | string): Promise<void> {
  await apiClient.delete(`/documents/${id}/`)
}

export async function getDownloadUrl(id: number | string): Promise<DocumentDownloadResponse> {
  const { data } = await apiClient.get<DocumentDownloadResponse>(`/documents/${id}/download/`)
  return data
}

export async function listDocumentVersions(
  id: number | string
): Promise<PaginatedResponse<DocumentVersion>> {
  const { data } = await apiClient.get<PaginatedResponse<DocumentVersion>>(
    `/documents/${id}/versions/`
  )
  return data
}

export async function uploadNewVersion(
  id: number | string,
  file: File,
  changeNote = '',
  onProgress?: (progress: UploadProgress) => void
): Promise<DocumentVersion> {
  const formData = new FormData()
  formData.append('file', file)
  if (changeNote) formData.append('change_note', changeNote)

  const { data } = await apiClient.post<DocumentVersion>(
    `/documents/${id}/versions/`,
    formData,
    buildUploadConfig(onProgress)
  )
  return data
}
