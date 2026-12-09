'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useCallback, useEffect, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { FileDropzone } from '@/components/documents/FileDropzone'
import { UploadProgress as UploadProgressBar } from '@/components/documents/UploadProgress'
import { GRADE_OPTIONS, SUBJECT_OPTIONS } from '@/lib/documents'
import {
  createImportSession,
  deleteImportSession,
  extractImportError,
  getImportStageLabel,
  getImportStatusLabel,
  listImportSessions,
} from '@/lib/imports'
import { formatFileSize } from '@/lib/utils'
import type {
  DocumentGrade,
  DocumentSubject,
  ImportSession,
  UploadProgress,
} from '@/types'

export default function ImportPage() {
  const { user, isLoading: authLoading } = useAuth()
  const router = useRouter()

  const [file, setFile] = useState<File | null>(null)
  const [answerFile, setAnswerFile] = useState<File | null>(null)
  const [title, setTitle] = useState('')
  const [subject, setSubject] = useState<DocumentSubject>('other')
  const [grade, setGrade] = useState<DocumentGrade>('other')
  const [year, setYear] = useState('')

  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [sessions, setSessions] = useState<ImportSession[]>([])
  const [loadingSessions, setLoadingSessions] = useState(false)

  const loadSessions = useCallback(async () => {
    if (!user) return
    setLoadingSessions(true)
    try {
      const data = await listImportSessions(1)
      setSessions(data.results)
    } catch {
      // Bỏ qua lỗi tải danh sách ban đầu
    } finally {
      setLoadingSessions(false)
    }
  }, [user])

  useEffect(() => {
    if (!authLoading && user) {
      loadSessions()
    }
  }, [authLoading, user, loadSessions])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!file) {
      setError('Vui lòng chọn tệp đề thi (PDF hoặc DOCX).')
      return
    }
    setError('')
    setSubmitting(true)
    setUploadProgress({ loaded: 0, total: file.size, percent: 0 })

    try {
      const created = await createImportSession(
        {
          file,
          answer_file: answerFile,
          title: title.trim() || undefined,
          subject,
          grade,
          year: year ? Number(year) : null,
        },
        setUploadProgress
      )
      router.push(`/import/${created.id}`)
    } catch (err) {
      setError(extractImportError(err))
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteImportSession(id)
      setSessions((prev) => prev.filter((item) => item.id !== id))
    } catch (err) {
      setError(extractImportError(err))
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-center text-gray-500">
        Đang kiểm tra đăng nhập...
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <h1 className="text-2xl font-bold text-gray-900">Nhập đề thi tự động</h1>
        <p className="mt-2 text-sm text-gray-600">
          Vui lòng đăng nhập để tải lên đề thi PDF hoặc DOCX và tách câu hỏi tự động.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
        >
          Đăng nhập ngay
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Nhập đề thi từ file</h1>
        <p className="mt-1 text-sm text-gray-600">
          Hỗ trợ PDF văn bản chuẩn (≤ 50MB, ≤ 50 trang) và DOCX (≤ 10MB). Hệ thống sẽ tự động tách
          câu hỏi, ghép đáp án và đánh giá độ tin cậy.
        </p>
      </div>

      {!user.is_email_verified && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Bạn cần xác thực email trước khi sử dụng chức năng nhập đề. Hãy kiểm tra hộp thư hoặc bấm{' '}
            <strong>Gửi lại email xác thực</strong> ở thanh trên cùng.
          </span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
      >
        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-800">
            Tệp đề thi (bắt buộc)
          </label>
          <FileDropzone
            selectedFile={file}
            onFileSelect={(f) => {
              setFile(f)
              if (f && !title) {
                setTitle(f.name.replace(/\.[^.]+$/, ''))
              }
            }}
            disabled={submitting || !user.is_email_verified}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="import-title" className="mb-1 block text-sm font-medium text-gray-700">
              Tiêu đề đề thi
            </label>
            <input
              id="import-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Đề thi thử THPT Toán 2026"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              disabled={submitting}
            />
          </div>

          <div>
            <label
              htmlFor="import-answer-file"
              className="mb-1 block text-sm font-medium text-gray-700"
            >
              Tệp đáp án riêng (tùy chọn)
            </label>
            <input
              id="import-answer-file"
              type="file"
              accept=".pdf,.docx"
              onChange={(e) => setAnswerFile(e.target.files?.[0] ?? null)}
              disabled={submitting || !user.is_email_verified}
              className="block w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1 file:text-xs file:font-medium file:text-blue-700"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="import-subject" className="mb-1 block text-sm font-medium text-gray-700">
              Môn học
            </label>
            <select
              id="import-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value as DocumentSubject)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              disabled={submitting}
            >
              {SUBJECT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="import-grade" className="mb-1 block text-sm font-medium text-gray-700">
              Khối lớp
            </label>
            <select
              id="import-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value as DocumentGrade)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              disabled={submitting}
            >
              {GRADE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="import-year" className="mb-1 block text-sm font-medium text-gray-700">
              Năm thi
            </label>
            <input
              id="import-year"
              type="number"
              min={1990}
              max={2100}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder="2026"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              disabled={submitting}
            />
          </div>
        </div>

        {uploadProgress && file && (
          <UploadProgressBar
            status={submitting ? 'uploading' : 'idle'}
            progress={uploadProgress}
            fileName={file.name}
          />
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting || !file || !user.is_email_verified}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Đang tải lên...</span>
              </>
            ) : (
              <>
                <Upload className="h-4 w-4" />
                <span>Bắt đầu phân tích đề</span>
              </>
            )}
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-gray-900">Lịch sử nhập đề của tôi</h2>
        {loadingSessions ? (
          <p className="text-sm text-gray-500">Đang tải danh sách...</p>
        ) : sessions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-500">
            Bạn chưa có phiên nhập đề nào.
          </div>
        ) : (
          <div className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
            {sessions.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-gray-50"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/import/${item.id}`}
                    className="flex items-center gap-2 font-medium text-gray-900 hover:text-blue-600"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                    <span className="truncate">{item.title}</span>
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-gray-500">
                    <span>{item.source_filename}</span>
                    <span>•</span>
                    <span>{formatFileSize(item.source_file_size)}</span>
                    <span>•</span>
                    <span>{item.total_questions} câu</span>
                  </div>
                  {item.status === 'failed' && item.error_message && (
                    <p className="mt-1 text-xs text-red-600">
                      [{item.error_code || getImportStageLabel(item.error_stage)}] {item.error_message}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700">
                    {item.status === 'completed' && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    {item.status === 'failed' && <XCircle className="h-3.5 w-3.5 text-red-600" />}
                    {(item.status === 'pending' || item.status === 'processing') && (
                      <Clock className="h-3.5 w-3.5 text-blue-600" />
                    )}
                    {getImportStatusLabel(item.status)} ({item.progress_percent}%)
                  </span>

                  <Link
                    href={`/import/${item.id}`}
                    className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                  >
                    Xem
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    aria-label={`Xóa ${item.title}`}
                    className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
