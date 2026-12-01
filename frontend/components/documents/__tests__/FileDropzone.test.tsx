import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FileDropzone } from '@/components/documents/FileDropzone'

describe('FileDropzone', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders dropzone instructions', () => {
    render(<FileDropzone selectedFile={null} onFileSelect={vi.fn()} />)

    expect(screen.getByText(/Kéo thả tài liệu vào đây/i)).toBeInTheDocument()
    expect(screen.getByText(/PDF \(tối đa 50 MB\) và DOCX \(tối đa 10 MB\)/i)).toBeInTheDocument()
  })

  it('calls onFileSelect when a valid PDF file is chosen', () => {
    const onFileSelect = vi.fn()
    render(<FileDropzone selectedFile={null} onFileSelect={onFileSelect} />)

    const input = screen.getByLabelText('Chọn file tài liệu')
    const pdf = new File(['%PDF-1.4 sample'], 'de-thi.pdf', { type: 'application/pdf' })
    fireEvent.change(input, { target: { files: [pdf] } })

    expect(onFileSelect).toHaveBeenCalledWith(pdf)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows error and clears selection for unsupported file type', () => {
    const onFileSelect = vi.fn()
    render(<FileDropzone selectedFile={null} onFileSelect={onFileSelect} />)

    const input = screen.getByLabelText('Chọn file tài liệu')
    const txt = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    fireEvent.change(input, { target: { files: [txt] } })

    expect(onFileSelect).toHaveBeenCalledWith(null)
    expect(screen.getByRole('alert')).toHaveTextContent(/Định dạng không hỗ trợ/i)
  })

  it('shows error when DOCX exceeds 10 MB limit', () => {
    const onFileSelect = vi.fn()
    render(<FileDropzone selectedFile={null} onFileSelect={onFileSelect} />)

    const input = screen.getByLabelText('Chọn file tài liệu')
    const bigDocx = new File(['x'], 'big.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
    Object.defineProperty(bigDocx, 'size', { value: 11 * 1024 * 1024 })
    fireEvent.change(input, { target: { files: [bigDocx] } })

    expect(onFileSelect).toHaveBeenCalledWith(null)
    expect(screen.getByRole('alert')).toHaveTextContent(/tối đa 10 MB/i)
  })

  it('displays selected file info and allows clearing', () => {
    const onFileSelect = vi.fn()
    const file = new File(['%PDF-1.4'], 'tai-lieu.pdf', { type: 'application/pdf' })
    render(<FileDropzone selectedFile={file} onFileSelect={onFileSelect} />)

    expect(screen.getByText('tai-lieu.pdf')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Bỏ chọn file'))
    expect(onFileSelect).toHaveBeenCalledWith(null)
  })
})
