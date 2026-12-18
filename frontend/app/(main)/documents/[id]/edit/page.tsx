'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeft, Loader2, Save, Trash2, Upload } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { ConfirmLeaveModal } from '@/components/common/ConfirmLeaveModal'
import { FileDropzone } from '@/components/documents/FileDropzone'
import { useLeaveGuard } from '@/hooks/useLeaveGuard'
import { UploadProgress, type UploadStatus } from '@/components/documents/UploadProgress'
import {
  GRADE_OPTIONS,
  SUBJECT_OPTIONS,
  VISIBILITY_OPTIONS,
  deleteDocument,
  getDocument,
  listDocumentVersions,
  updateDocument,
  uploadNewVersion,
} from '@/lib/documents'
import { formatDateTime, formatFileSize } from '@/lib/utils'
import type {
  DocumentDetail,
  DocumentGrade,
  DocumentSubject,
  DocumentVersion,
  DocumentVisibility,
  UploadProgress as UploadProgressData,
} from '@/types'

export default function EditDocumentPage() {
  const params = useParams<{ id: string }>()
  const docId = params?.id
  const router = useRouter()
  const { user, isLoading: authLoading } = useAuth()

  const [doc, setDoc] = useState<DocumentDetail | null>(null)
  const [versions, setVersions] = useState<DocumentVersion[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  // Form metadata
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [subject, setSubject] = useState<DocumentSubject>('other')
  const [grade, setGrade] = useState<DocumentGrade>('other')
  const [visibility, setVisibility] = useState<DocumentVisibility>('private')
  const [savingMeta, setSavingMeta] = useState(false)
  const [metaMessage, setMetaMessage] = useState('')
  const [metaError, setMetaError] = useState('')

  // Form upload phiên bản mới
  const [newFile, setNewFile] = useState<File | null>(null)
  const [changeNote, setChangeNote] = useState('')
  const [verStatus, setVerStatus] = useState<UploadStatus>('idle')
  const [verProgress, setVerProgress] = useState<UploadProgressData>({
    loaded: 0,
    total: 0,
    percent: 0,
  })
  const [verMessage, setVerMessage] = useState('')

  // Xác nhận xóa mềm
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const isDirty = Boolean(
    doc &&
      (title !== doc.title ||
        description !== doc.description ||
        subject !== doc.subject ||
        grade !== doc.grade ||
        visibility !== doc.visibility ||
        newFile !== null)
  )

  const leaveGuard = useLeaveGuard({
    when: isDirty && !savingMeta && !deleting,
  })

  useEffect(() => {
    if (!docId || authLoading) return
    if (!user) {
      setLoading(false)
      return
    }

    let active = true
    const load = async () => {
      setLoading(true)
      setLoadError('')
      try {
        const [detail, verRes] = await Promise.all([
          getDocument(docId),
          listDocumentVersions(docId),
        ])
        if (!active) return
        setDoc(detail)
        setVersions(verRes.results)
        setTitle(detail.title)
        setDescription(detail.description)
        setSubject(detail.subject)
        setGrade(detail.grade)
        setVisibility(detail.visibility)
      } catch {
        if (active) setLoadError('Không tìm thấy tài liệu hoặc bạn không có quyền truy cập.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [docId, authLoading, user])

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!doc || !title.trim()) return

    setSavingMeta(true)
    setMetaMessage('')
    setMetaError('')
    try {
      const updated = await updateDocument(doc.id, {
        title: title.trim(),
        description: description.trim(),
        subject,
        grade,
        visibility,
      })
      setDoc(updated)
      setMetaMessage('Đã cập nhật thông tin tài liệu.')
    } catch {
      setMetaError('Không thể lưu thay đổi. Vui lòng kiểm tra lại dữ liệu.')
    } finally {
      setSavingMeta(false)
    }
  }

  const handleUploadVersion = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!doc || !newFile) return

    setVerStatus('uploading')
    setVerProgress({ loaded: 0, total: newFile.size, percent: 0 })
    setVerMessage('')

    try {
      const created = await uploadNewVersion(doc.id, newFile, changeNote.trim(), setVerProgress)
      setVersions((prev) => [created, ...prev])
      setVerStatus('success')
      setVerMessage(`Đã cập nhật lên phiên bản v${created.version_number}.`)
      setNewFile(null)
      setChangeNote('')
    } catch {
      setVerStatus('error')
      setVerMessage('Không thể tải lên phiên bản mới. Vui lòng kiểm tra file và thử lại.')
    }
  }

  const handleDelete = async () => {
    if (!doc) return
    setDeleting(true)
    try {
      await deleteDocument(doc.id)
      router.push('/documents/mine')
    } catch {
      setDeleting(false)
      setConfirmDelete(false)
      alert('Không thể xóa tài liệu lúc này.')
    }
  }

  if (authLoading || loading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
        <span>Đang tải thông tin chỉnh sửa...</span>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <h1 className="text-lg font-bold text-gray-900">Vui lòng đăng nhập</h1>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Đăng nhập
        </Link>
      </div>
    )
  }

  if (loadError || !doc || !doc.is_owner) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <h1 className="text-lg font-semibold text-gray-900">Không thể chỉnh sửa tài liệu</h1>
        <p className="mt-2 text-sm text-gray-600">
          {loadError || 'Chỉ chủ sở hữu tài liệu mới có quyền chỉnh sửa.'}
        </p>
        <Link
          href="/documents/mine"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Về tài liệu của tôi</span>
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => leaveGuard.requestLeave(() => router.push(`/documents/${doc.id}`))}
            className="mb-2 inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại trang chi tiết</span>
          </button>
          <h1 className="text-2xl font-bold text-gray-900">Chỉnh sửa tài liệu</h1>
        </div>
      </div>

      <form
        onSubmit={handleSaveMetadata}
        className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6"
      >
        <h2 className="text-base font-semibold text-gray-900">Thông tin & Quyền hiển thị</h2>

        {metaMessage && (
          <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
            {metaMessage}
          </div>
        )}
        {metaError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {metaError}
          </div>
        )}

        <div>
          <label htmlFor="edit-title" className="mb-1 block text-sm font-medium text-gray-700">
            Tiêu đề <span className="text-red-500">*</span>
          </label>
          <input
            id="edit-title"
            type="text"
            required
            maxLength={255}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="edit-desc" className="mb-1 block text-sm font-medium text-gray-700">
            Mô tả
          </label>
          <textarea
            id="edit-desc"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-subject" className="mb-1 block text-sm font-medium text-gray-700">
              Môn học
            </label>
            <select
              id="edit-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value as DocumentSubject)}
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
            <label htmlFor="edit-grade" className="mb-1 block text-sm font-medium text-gray-700">
              Khối lớp
            </label>
            <select
              id="edit-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value as DocumentGrade)}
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

        <div className="space-y-2">
          <span className="block text-sm font-medium text-gray-700">Mức hiển thị</span>
          {VISIBILITY_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${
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
                className="mt-1"
              />
              <div>
                <p className="text-sm font-medium text-gray-900">{opt.label}</p>
                <p className="text-xs text-gray-500">{opt.description}</p>
              </div>
            </label>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingMeta}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{savingMeta ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
          </button>
        </div>
      </form>

      <form
        onSubmit={handleUploadVersion}
        className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6"
      >
        <h2 className="text-base font-semibold text-gray-900">Tải lên phiên bản mới</h2>
        <FileDropzone
          selectedFile={newFile}
          onFileSelect={(file) => {
            setNewFile(file)
            setVerStatus('idle')
            setVerMessage('')
          }}
          disabled={verStatus === 'uploading'}
        />

        <div>
          <label htmlFor="change-note" className="mb-1 block text-sm font-medium text-gray-700">
            Ghi chú thay đổi
          </label>
          <input
            id="change-note"
            type="text"
            value={changeNote}
            onChange={(e) => setChangeNote(e.target.value)}
            placeholder="Ví dụ: Bổ sung lời giải chi tiết câu 15-20"
            disabled={verStatus === 'uploading'}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <UploadProgress
          status={verStatus}
          progress={verProgress}
          fileName={newFile?.name || 'Phiên bản mới'}
          message={verMessage}
        />

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!newFile || verStatus === 'uploading'}
            className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            <span>{verStatus === 'uploading' ? 'Đang tải lên...' : 'Cập nhật phiên bản'}</span>
          </button>
        </div>

        {versions.length > 0 && (
          <div className="border-t border-gray-100 pt-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Lịch sử phiên bản ({versions.length})
            </h3>
            <ul className="space-y-2 text-xs text-gray-600">
              {versions.map((ver) => (
                <li key={ver.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong className="text-gray-900">v{ver.version_number}</strong> ·{' '}
                    {ver.original_filename} ({formatFileSize(ver.file_size)})
                    {ver.change_note ? ` — ${ver.change_note}` : ''}
                  </span>
                  <span className="text-gray-400">{formatDateTime(ver.created_at)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>

      <div className="rounded-2xl border border-red-200 bg-red-50/50 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-red-900">Xóa tài liệu</h2>
            <p className="text-xs text-red-700">
              Tài liệu sẽ bị ẩn khỏi mọi danh sách và không thể truy cập từ liên kết chia sẻ.
            </p>
          </div>

          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Đang xóa...' : 'Xác nhận xóa vĩnh viễn'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs text-gray-700 hover:bg-gray-50"
              >
                Hủy
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
              <span>Xóa tài liệu</span>
            </button>
          )}
        </div>
      </div>
      <ConfirmLeaveModal
        isOpen={leaveGuard.isModalOpen}
        title="Rời khỏi trang chỉnh sửa tài liệu?"
        description="Bạn có thay đổi chưa được lưu trên tài liệu này. Nếu thoát ngay, các thay đổi sẽ bị mất."
        leaveLabel="Thoát không lưu"
        onStay={leaveGuard.handleStay}
        onLeave={leaveGuard.handleLeave}
      />
    </div>
  )
}
