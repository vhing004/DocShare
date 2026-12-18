import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DocxViewer } from '@/components/documents/DocxViewer'

const mockRenderAsync = vi.hoisted(() => vi.fn())

vi.mock('docx-preview', () => ({
  renderAsync: mockRenderAsync,
}))

describe('DocxViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('tải file docx, gọi renderAsync và hỗ trợ phóng to / thu nhỏ', async () => {
    const buffer = new ArrayBuffer(8)
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: async () => buffer,
      })
    )
    mockRenderAsync.mockImplementation(async (_buf: ArrayBuffer, el: HTMLElement) => {
      el.innerHTML = '<p>Nội dung đề thi Word</p>'
    })

    render(<DocxViewer url="https://minio.local/test.docx" title="Đề mẫu" />)

    expect(screen.getByText(/Đang tải và dựng bản xem trước Word/i)).toBeInTheDocument()

    await waitFor(() => {
      expect(mockRenderAsync).toHaveBeenCalledTimes(1)
    })

    expect(screen.getByText('Nội dung đề thi Word')).toBeInTheDocument()
    expect(screen.getByText('100%')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Phóng to' }))
    expect(screen.getByText('125%')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Thu nhỏ' }))
    expect(screen.getByText('100%')).toBeInTheDocument()
  })

  it('hiển thị fallback tải xuống khi không tải được file', async () => {
    const onDownload = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
      })
    )

    render(
      <DocxViewer url="https://minio.local/fail.docx" title="Tài liệu lỗi" onDownload={onDownload} />
    )

    await waitFor(() => {
      expect(
        screen.getByText(/Không thể hiển thị bản xem trước Word trực tiếp cho "Tài liệu lỗi"/i)
      ).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Tải xuống DOCX/i }))
    expect(onDownload).toHaveBeenCalledTimes(1)
  })
})
