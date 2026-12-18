import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DocumentCard } from '@/components/documents/DocumentCard'
import type { Document } from '@/types'

const sampleDocument: Document = {
  id: 42,
  title: 'Đề thi thử THPT Quốc Gia môn Toán 2026',
  description: 'Bộ đề chuẩn cấu trúc Bộ GD&ĐT kèm đáp án chi tiết.',
  subject: 'math',
  grade: 'grade_12',
  visibility: 'public',
  original_filename: 'de-toan-2026.pdf',
  file_size: 1_572_864,
  mime_type: 'application/pdf',
  page_count: 6,
  thumbnail_path: '',
  view_count: 120,
  download_count: 35,
  owner: {
    id: 1,
    display_name: 'Cô Lan Toán',
    avatar_url: null,
  },
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

describe('DocumentCard', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders document title, metadata, stats and detail link', () => {
    render(<DocumentCard document={sampleDocument} />)

    const titleLink = screen.getByRole('link', { name: sampleDocument.title })
    expect(titleLink).toHaveAttribute('href', '/documents/42')
    const authorLink = screen.getByRole('link', { name: 'Cô Lan Toán' })
    expect(authorLink).toHaveAttribute('href', '/users/1')
    expect(screen.getByText('Toán')).toBeInTheDocument()
    expect(screen.getByText('Lớp 12')).toBeInTheDocument()
    expect(screen.getByText('1.5 MB')).toBeInTheDocument()
    expect(screen.getByText('6 trang')).toBeInTheDocument()
    expect(screen.getByText('120')).toBeInTheDocument()
    expect(screen.getByText('35')).toBeInTheDocument()
    expect(screen.queryByText('Công khai')).not.toBeInTheDocument()
  })

  it('shows visibility badge when showVisibility is true', () => {
    render(
      <DocumentCard
        document={{ ...sampleDocument, visibility: 'private' }}
        showVisibility
      />
    )

    expect(screen.getByText('Riêng tư')).toBeInTheDocument()
  })
})
