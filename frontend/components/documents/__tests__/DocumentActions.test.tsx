import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DocumentActions } from '@/components/documents/DocumentActions'
import type { Document } from '@/types'

const mockDeleteDocument = vi.hoisted(() => vi.fn())

vi.mock('@/lib/documents', () => ({
  deleteDocument: mockDeleteDocument,
}))

const baseDoc: Document = {
  id: 99,
  title: 'Tài liệu ôn tập',
  description: '',
  subject: 'math',
  grade: 'grade_12',
  visibility: 'public',
  original_filename: 'on-tap.pdf',
  file_size: 1024,
  mime_type: 'application/pdf',
  page_count: 2,
  thumbnail_path: '',
  view_count: 5,
  download_count: 1,
  owner: { id: 1, display_name: 'Tester', avatar_url: null },
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}

describe('DocumentActions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('renders view, edit, copy link and delete controls for public doc', () => {
    render(<DocumentActions document={baseDoc} />)

    expect(screen.getByRole('link', { name: /Xem/i })).toHaveAttribute('href', '/documents/99')
    expect(screen.getByRole('link', { name: /Chỉnh sửa/i })).toHaveAttribute(
      'href',
      '/documents/99/edit'
    )
    expect(screen.getByRole('button', { name: /Chép link/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Xóa/i })).toBeInTheDocument()
  })

  it('hides copy link button when document is private', () => {
    render(<DocumentActions document={{ ...baseDoc, visibility: 'private' }} />)

    expect(screen.queryByRole('button', { name: /Chép link/i })).not.toBeInTheDocument()
  })

  it('requires two-step confirmation and calls deleteDocument + onDeleted', async () => {
    mockDeleteDocument.mockResolvedValueOnce(undefined)
    const onDeleted = vi.fn()

    render(<DocumentActions document={baseDoc} onDeleted={onDeleted} />)

    fireEvent.click(screen.getByRole('button', { name: /^Xóa$/i }))
    const confirmBtn = screen.getByRole('button', { name: /Xác nhận xóa/i })
    fireEvent.click(confirmBtn)

    await waitFor(() => {
      expect(mockDeleteDocument).toHaveBeenCalledWith(99)
      expect(onDeleted).toHaveBeenCalledWith(99)
    })
  })
})
