'use client'

import { useRef, useState } from 'react'
import { AlertCircle, FileText, UploadCloud, X } from 'lucide-react'
import { MAX_DOCX_SIZE_BYTES, MAX_PDF_SIZE_BYTES, MIME_DOCX, MIME_PDF } from '@/lib/documents'
import { cn, formatFileSize } from '@/lib/utils'

interface FileDropzoneProps {
  selectedFile: File | null
  onFileSelect: (file: File | null) => void
  disabled?: boolean
}

function validateSelectedFile(file: File): string | null {
  if (file.size <= 0) {
    return 'File tải lên đang rỗng.'
  }

  const lowerName = file.name.toLowerCase()
  const isPdf = file.type === MIME_PDF || lowerName.endsWith('.pdf')
  const isDocx = file.type === MIME_DOCX || lowerName.endsWith('.docx')

  if (!isPdf && !isDocx) {
    return 'Định dạng không hỗ trợ. Vui lòng chọn file PDF hoặc DOCX.'
  }

  if (isPdf && file.size > MAX_PDF_SIZE_BYTES) {
    return 'File PDF vượt quá giới hạn cho phép (tối đa 50 MB).'
  }

  if (isDocx && file.size > MAX_DOCX_SIZE_BYTES) {
    return 'File DOCX vượt quá giới hạn cho phép (tối đa 10 MB).'
  }

  return null
}

export function FileDropzone({ selectedFile, onFileSelect, disabled = false }: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState('')

  const handleFile = (file: File | undefined) => {
    if (!file) return
    const validationError = validateSelectedFile(file)
    if (validationError) {
      setError(validationError)
      onFileSelect(null)
      return
    }
    setError('')
    onFileSelect(file)
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFile(e.target.files?.[0])
    e.target.value = ''
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    if (disabled) return
    handleFile(e.dataTransfer.files?.[0])
  }

  const handleClear = () => {
    setError('')
    onFileSelect(null)
  }

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        aria-label="Chọn file tài liệu"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={handleInputChange}
        disabled={disabled}
        className="hidden"
      />

      {selectedFile ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-gray-900">{selectedFile.name}</p>
              <p className="text-xs text-gray-500">{formatFileSize(selectedFile.size)}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClear}
            disabled={disabled}
            aria-label="Bỏ chọn file"
            className="rounded-lg p-1.5 text-gray-500 hover:bg-blue-100 hover:text-gray-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          onClick={() => !disabled && inputRef.current?.click()}
          onKeyDown={(e) => {
            if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault()
              inputRef.current?.click()
            }
          }}
          onDragOver={(e) => {
            e.preventDefault()
            if (!disabled) setIsDragging(true)
          }}
          onDragLeave={(e) => {
            e.preventDefault()
            setIsDragging(false)
          }}
          onDrop={handleDrop}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors',
            isDragging
              ? 'border-blue-500 bg-blue-50'
              : 'border-gray-300 bg-gray-50/60 hover:border-blue-400 hover:bg-blue-50/40',
            disabled && 'cursor-not-allowed opacity-60'
          )}
        >
          <UploadCloud className="mb-3 h-10 w-10 text-blue-600" />
          <p className="text-sm font-medium text-gray-800">
            Kéo thả tài liệu vào đây hoặc <span className="text-blue-600 underline">chọn file</span>
          </p>
          <p className="mt-1 text-xs text-gray-500">Hỗ trợ PDF (tối đa 50 MB) và DOCX (tối đa 10 MB)</p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
