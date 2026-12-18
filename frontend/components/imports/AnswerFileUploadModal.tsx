'use client'

import { useState } from 'react'
import { CheckCircle2, FileKey2, Loader2, Upload, X } from 'lucide-react'
import {
  extractImportError,
  uploadImportAnswerFile,
  type AnswerFileUploadResult,
} from '@/lib/imports'

interface AnswerFileUploadModalProps {
  isOpen: boolean
  sessionId: string
  onClose: () => void
  onApplied: (result: AnswerFileUploadResult) => Promise<void> | void
}

export function AnswerFileUploadModal({
  isOpen,
  sessionId,
  onClose,
  onApplied,
}: AnswerFileUploadModalProps) {
  const [file, setFile] = useState<File | null>(null)
  const [mode, setMode] = useState<'fill_missing' | 'overwrite'>('fill_missing')
  const [preview, setPreview] = useState<AnswerFileUploadResult | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState('')

  if (!isOpen) return null

  const handleFilePick = async (picked: File | null) => {
    setFile(picked)
    setPreview(null)
    setError('')
    if (!picked) return

    setLoadingPreview(true)
    try {
      const res = await uploadImportAnswerFile(sessionId, picked, { mode, dryRun: true })
      setPreview(res)
    } catch (err) {
      setError(extractImportError(err))
    } finally {
      setLoadingPreview(false)
    }
  }

  const handleApply = async () => {
    if (!file) return
    setApplying(true)
    setError('')
    try {
      const res = await uploadImportAnswerFile(sessionId, file, { mode, dryRun: false })
      await onApplied(res)
      onClose()
    } catch (err) {
      setError(extractImportError(err))
    } finally {
      setApplying(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            <FileKey2 className="h-5 w-5 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-gray-900">Tải file đáp án bổ sung</h2>
              <p className="text-xs text-gray-500">
                Chọn file đáp án (PDF/DOCX) để hệ thống tự động ghép vào các câu hỏi.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-6 text-center hover:border-blue-400 hover:bg-blue-50/40">
            <Upload className="mb-2 h-6 w-6 text-blue-600" />
            <span className="text-sm font-medium text-gray-700">
              {file ? file.name : 'Nhấn để chọn file đáp án (.pdf, .docx)'}
            </span>
            <input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => void handleFilePick(e.target.files?.[0] ?? null)}
            />
          </label>

          {loadingPreview && (
            <div className="flex items-center gap-2 text-xs text-blue-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Đang đọc và đối chiếu đáp án...</span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {preview && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  Tìm thấy {preview.extracted_total} đáp án · Khớp {preview.matched_count} câu hỏi
                </span>
              </div>
              <div className="text-emerald-700">
                • Điền mới cho câu chưa có đáp án: <strong>{preview.fill_missing_count ?? 0}</strong> câu
                <br />• Khác với đáp án hiện tại: <strong>{preview.overwrite_count ?? 0}</strong> câu
              </div>

              <div className="space-y-1.5 pt-1 text-gray-700">
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="answer-merge-mode"
                    checked={mode === 'fill_missing'}
                    onChange={() => setMode('fill_missing')}
                  />
                  <span>Chỉ điền vào các câu chưa có đáp án (khuyên dùng)</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="answer-merge-mode"
                    checked={mode === 'overwrite'}
                    onChange={() => setMode('overwrite')}
                  />
                  <span>Ghi đè cả những câu đã có đáp án</span>
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-200 px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!file || !preview || preview.matched_count === 0 || applying}
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {applying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Áp dụng đáp án</span>
          </button>
        </div>
      </div>
    </div>
  )
}
