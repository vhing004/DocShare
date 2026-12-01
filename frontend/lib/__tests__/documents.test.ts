import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AxiosRequestConfig } from 'axios'
import {
  deleteDocument,
  getDocument,
  getDownloadUrl,
  getGradeLabel,
  getSubjectLabel,
  getVisibilityLabel,
  listDocumentVersions,
  listDocuments,
  listMyDocuments,
  updateDocument,
  uploadDocument,
  uploadNewVersion,
} from '@/lib/documents'
import type { DocumentDetail, DocumentVersion } from '@/types'

const mockedApi = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
  default: mockedApi,
}))

const sampleDetail: DocumentDetail = {
  id: 1,
  title: 'Đề thi Toán 12',
  description: 'Đề minh họa',
  subject: 'math',
  grade: 'grade_12',
  visibility: 'public',
  original_filename: 'toan12.pdf',
  file_size: 2048,
  mime_type: 'application/pdf',
  page_count: 4,
  thumbnail_path: '',
  view_count: 10,
  download_count: 3,
  owner: { id: 1, display_name: 'Giáo viên A', avatar_url: null },
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  sha256_hash: 'a'.repeat(64),
  view_url: 'https://minio.local/presigned-inline',
  is_owner: true,
}

describe('documents API client', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('listDocuments filters out empty params and returns paginated list', async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: { count: 1, next: null, previous: null, results: [sampleDetail] },
    })

    const res = await listDocuments({ subject: 'math', grade: '', search: 'Toán' })

    expect(mockedApi.get).toHaveBeenCalledWith('/documents/', {
      params: { subject: 'math', search: 'Toán' },
    })
    expect(res.count).toBe(1)
  })

  it('listMyDocuments calls /documents/mine/ with visibility filter', async () => {
    mockedApi.get.mockResolvedValueOnce({
      data: { count: 0, next: null, previous: null, results: [] },
    })

    await listMyDocuments({ visibility: 'private' })

    expect(mockedApi.get).toHaveBeenCalledWith('/documents/mine/', {
      params: { visibility: 'private' },
    })
  })

  it('getDocument fetches detail by id', async () => {
    mockedApi.get.mockResolvedValueOnce({ data: sampleDetail })

    const doc = await getDocument(1)

    expect(mockedApi.get).toHaveBeenCalledWith('/documents/1/')
    expect(doc.view_url).toBe('https://minio.local/presigned-inline')
  })

  it('uploadDocument sends FormData, reports progress and handles new upload (201)', async () => {
    const file = new File([new Uint8Array([37, 80, 68, 70])], 'de-thi.pdf', {
      type: 'application/pdf',
    })
    const onProgress = vi.fn()

    mockedApi.post.mockImplementationOnce(
      async (_url: string, _body: unknown, config?: AxiosRequestConfig) => {
        config?.onUploadProgress?.({ loaded: 50, total: 100 } as never)
        return { data: sampleDetail }
      }
    )

    const result = await uploadDocument(
      { file, title: 'Đề thi', subject: 'math', visibility: 'public' },
      onProgress
    )

    expect(mockedApi.post).toHaveBeenCalledTimes(1)
    const [url, body, config] = mockedApi.post.mock.calls[0]
    expect(url).toBe('/documents/')
    expect(body).toBeInstanceOf(FormData)
    expect(config?.headers).toEqual({ 'Content-Type': 'multipart/form-data' })
    expect(onProgress).toHaveBeenCalledWith({ loaded: 50, total: 100, percent: 50 })
    expect(result.isDuplicate).toBe(false)
    expect(result.document.id).toBe(1)
  })

  it('uploadDocument detects duplicate response (200)', async () => {
    const file = new File(['abc'], 'dup.pdf', { type: 'application/pdf' })
    mockedApi.post.mockResolvedValueOnce({
      data: {
        duplicate: true,
        detail: 'Tài liệu đã tồn tại.',
        document: sampleDetail,
      },
    })

    const result = await uploadDocument({ file })

    expect(result.isDuplicate).toBe(true)
    expect(result.detail).toBe('Tài liệu đã tồn tại.')
    expect(result.document.id).toBe(1)
  })

  it('updateDocument, deleteDocument and getDownloadUrl call expected endpoints', async () => {
    mockedApi.patch.mockResolvedValueOnce({ data: { ...sampleDetail, title: 'Mới' } })
    const updated = await updateDocument(1, { title: 'Mới' })
    expect(mockedApi.patch).toHaveBeenCalledWith('/documents/1/', { title: 'Mới' })
    expect(updated.title).toBe('Mới')

    mockedApi.delete.mockResolvedValueOnce({})
    await deleteDocument(1)
    expect(mockedApi.delete).toHaveBeenCalledWith('/documents/1/')

    mockedApi.get.mockResolvedValueOnce({
      data: { download_url: 'https://minio.local/dl', filename: 'toan12.pdf', expires_in: 3600 },
    })
    const dl = await getDownloadUrl(1)
    expect(mockedApi.get).toHaveBeenCalledWith('/documents/1/download/')
    expect(dl.download_url).toBe('https://minio.local/dl')
  })

  it('listDocumentVersions and uploadNewVersion call versions endpoint', async () => {
    const version: DocumentVersion = {
      id: 2,
      version_number: 2,
      original_filename: 'v2.pdf',
      file_size: 4096,
      change_note: 'Sửa câu 5',
      uploaded_by: { id: 1, display_name: 'Giáo viên A', avatar_url: null },
      created_at: '2026-12-01T11:00:00Z',
    }
    mockedApi.get.mockResolvedValueOnce({
      data: { count: 1, next: null, previous: null, results: [version] },
    })
    const versions = await listDocumentVersions(1)
    expect(versions.results[0].version_number).toBe(2)

    const file = new File(['v2'], 'v2.pdf', { type: 'application/pdf' })
    mockedApi.post.mockResolvedValueOnce({ data: version })
    const uploaded = await uploadNewVersion(1, file, 'Sửa câu 5')
    expect(mockedApi.post).toHaveBeenCalledWith(
      '/documents/1/versions/',
      expect.any(FormData),
      expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
    )
    expect(uploaded.change_note).toBe('Sửa câu 5')
  })

  it('label helpers resolve Vietnamese labels with fallback', () => {
    expect(getSubjectLabel('math')).toBe('Toán')
    expect(getSubjectLabel('unknown')).toBe('Khác')
    expect(getGradeLabel('grade_12')).toBe('Lớp 12')
    expect(getVisibilityLabel('link_only')).toBe('Chỉ có liên kết')
  })
})
