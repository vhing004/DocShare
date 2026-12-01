'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { isAxiosError } from 'axios'
import { AlertCircle, ArrowLeft, ExternalLink, Upload } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { FileDropzone } from '@/components/documents/FileDropzone'
import { UploadProgress, type UploadStatus } from '@/components/documents/UploadProgress'
import {
  GRADE_OPTIONS,
  SUBJECT_OPTIONS,
  VISIBILITY_OPTIONS,
  uploadDocument,
} from '@/lib/documents'
import type {
  DocumentGrade,
  DocumentSubject,
  DocumentVisibility,
  UploadProgress as UploadProgressData,
} from '@/types'

function extractApiErrorMessage(err: unknown): string {
  if (!isAxiosError(err) || !err.response?.data) {
    return 'Không thể tải tài liệu lên lúc này. Vui lòng thử lại.'
  }
  const data = err.response.data as Record<string, unknown>
  if (typeof data.detail === 'string') return data.detail
  for (const val of Object.values(data)) {
    if (Array.isArray(val) && typeof val[0] === 'string') return val[0]
    if (typeof val === 'string') return val
  }
  return 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.'
}

export default function DocumentUploadPage() {
  const { user, isLoading } = useAuth()
  const router = useRouter()

  const [file, setFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [subject, setSubject] = useState<DocumentSubject>('other')
  const [grade, setGrade] = useState<DocumentGrade>('other')
  const [visibility, setVisibility] = useState<DocumentVisibility>('private')

  const [uploadStatus, setUploadStatus] = useState<UploadStatus>('idle')
  const [progress, setProgress] = useState<UploadProgressData>({ loaded: 0, total: 0, percent: 0 })
  const [statusMessage, setStatusMessage] = useState('')
  const [duplicateDocId, setDuplicateDocId] = useState<number | null>(null)

  const handleFileSelect = (selected: File | null) => {
    setFile(selected)
    setUploadStatus('idle')
    setStatusMessage('')
    setDuplicateDocId(null)
    if (selected && !title.trim()) {
      setTitle(selected.name.replace(/\.[^.]+$/, ''))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return

    setUploadStatus('uploading')
    setProgress({ loaded: 0, total: file.size, percent: 0 })
    setStatusMessage('')
    setDuplicateDocId(null)

    try {
      const result = await uploadDocument(
        {
          file,
          title: title.trim() || undefined,
          description: description.trim(),
          subject,
          grade,
          visibility,
        },
        setProgress
      )

      if (result.isDuplicate) {
        setUploadStatus('duplicate')
        setDuplicateDocId(result.document.id)
        setStatusMessage(result.detail || 'Tài liệu này đã tồn tại trong kho của bạn.')
        return
      }

      setUploadStatus('success')
      setStatusMessage('Tải lên thành công! Đang chuyển đến trang chi tiết...')
      router.push(`/documents/${result.document.id}`)
    } catch (err) {
      setUploadStatus('error')
      setStatusMessage(extractApiErrorMessage(err))
    }
  }

  if (isLoading) {
    return <p className="text-sm text-gray-500">Đang kiểm tra phiên đăng nhập...</p>
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-gray-900">Đăng nhập để tải tài liệu lên</h1>
        <p className="mt-2 text-sm text-gray-600">
          Bạn cần đăng nhập và xác thực email trước khi tải file PDF hoặc DOCX lên hệ thống.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/login"
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Đăng nhập
          </Link>
          <Link
            href="/documents"
            className="rounded-lg border border-gray-200 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Xem kho tài liệu
          </Link>
        </div>
      </div>
    )
  }

  const isUploading = uploadStatus === 'uploading'
  const canUpload = user.is_email_verified && Boolean(file) && !isUploading

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/documents/mine"
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Tài liệu của tôi</span>
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Tải lên tài liệu mới</h1>
          <p className="text-sm text-gray-500">
            Hỗ trợ lưu trữ PDF/DOCX an toàn và chia sẻ theo quyền truy cập bạn chọn.
          </p>
        </div>
      </div>

      {!user.is_email_verified && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Tài khoản của bạn chưa xác thực email. Vui lòng xác thực email trước khi tải lên tài
            liệu mới.
          </span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-2xl border border-gray-200 bg-white p-6"
      >
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">
            Chọn file tài liệu <span className="text-red-500">*</span>
          </label>
          <FileDropzone
            selectedFile={file}
            onFileSelect={handleFileSelect}
            disabled={isUploading || !user.is_email_verified}
          />
        </div>

        <div>
          <label htmlFor="doc-title" className="mb-1 block text-sm font-medium text-gray-700">
            Tiêu đề tài liệu
          </label>
          <input
            id="doc-title"
            type="text"
            maxLength={255}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ví dụ: Đề thi thử THPT Quốc Gia môn Toán 2026"
            disabled={isUploading}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="doc-description" className="mb-1 block text-sm font-medium text-gray-700">
            Mô tả ngắn
          </label>
          <textarea
            id="doc-description"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Giới thiệu nội dung, cấu trúc đề hoặc nguồn tài liệu..."
            disabled={isUploading}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="doc-subject" className="mb-1 block text-sm font-medium text-gray-700">
              Môn học
            </label>
            <select
              id="doc-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value as DocumentSubject)}
              disabled={isUploading}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              {SUBJECT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="doc-grade" className="mb-1 block text-sm font-medium text-gray-700">
              Khối lớp / Cấp học
            </label>
            <select
              id="doc-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value as DocumentGrade)}
              disabled={isUploading}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            >
              {GRADE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className="mb-2 block text-sm font-medium text-gray-700">Mức độ hiển thị</span>
          <div className="space-y-2">
            {VISIBILITY_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                  visibility === opt.value
                    ? 'border-blue-500 bg-blue-50/50'
                    : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                <input
                  type="radio"
                  name="visibility"
                  value={opt.value}
                  checked={visibility === opt.value}
                  onChange={() => setVisibility(opt.value)}
                  disabled={isUploading}
                  className="mt-1"
                />
                <div>
                  <p className="text-sm font-medium text-gray-900">{opt.label}</p>
                  <p className="text-xs text-gray-500">{opt.description}</p>
                </div>
              </label>
            ))}
          </div>
        </div>

        <UploadProgress
          status={uploadStatus}
          progress={progress}
          fileName={file?.name || ''}
          message={statusMessage}
        />

        {duplicateDocId && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <span>Hệ thống phát hiện file có cùng mã SHA-256 trong kho của bạn.</span>
            <Link
              href={`/documents/${duplicateDocId}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
            >
              <span>Xem tài liệu cũ</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            href="/documents"
            className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Hủy
          </Link>
          <button
            type="submit"
            disabled={!canUpload}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            <span>{isUploading ? 'Đang tải lên...' : 'Tải lên'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
