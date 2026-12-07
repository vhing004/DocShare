'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { isAxiosError } from 'axios'
import {
  ArrowLeft,
  Clock,
  Download,
  Edit,
  Eye,
  FileText,
  History,
  Loader2,
  User,
} from 'lucide-react'
import {
  MIME_PDF,
  getDocument,
  getDownloadUrl,
  getGradeLabel,
  getSubjectLabel,
  getVisibilityLabel,
  listDocumentVersions,
} from '@/lib/documents'
import { ReportButton } from '@/components/moderation/ReportModal'
import { formatDateTime, formatFileSize } from '@/lib/utils'
import type { DocumentDetail, DocumentVersion } from '@/types'

const PDFViewer = dynamic(
  () => import('@/components/documents/PDFViewer').then((mod) => mod.PDFViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-gray-200 bg-white text-sm text-gray-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-blue-600" />
        Đang khởi tạo trình xem PDF...
      </div>
    ),
  }
)

export default function DocumentDetailPage() {
  const params = useParams<{ id: string }>()
  const docId = params?.id

  const [doc, setDoc] = useState<DocumentDetail | null>(null)
  const [versions, setVersions] = useState<DocumentVersion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (!docId) return
    let active = true

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const detail = await getDocument(docId)
        if (!active) return
        setDoc(detail)

        try {
          const verRes = await listDocumentVersions(docId)
          if (active) setVersions(verRes.results)
        } catch {
          // Không chặn hiển thị tài liệu chính nếu tải lịch sử phiên bản thất bại
        }
      } catch (err) {
        if (!active) return
        if (isAxiosError(err) && err.response?.status === 403) {
          setError('Bạn không có quyền xem tài liệu riêng tư này.')
        } else if (isAxiosError(err) && err.response?.status === 404) {
          setError('Không tìm thấy tài liệu hoặc tài liệu đã bị xóa.')
        } else {
          setError('Không thể tải thông tin tài liệu lúc này.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    load()
    return () => {
      active = false
    }
  }, [docId])

  const handleDownload = async () => {
    if (!doc || downloading) return
    setDownloading(true)
    try {
      const res = await getDownloadUrl(doc.id)
      setDoc((prev) => (prev ? { ...prev, download_count: prev.download_count + 1 } : prev))
      window.open(res.download_url, '_blank', 'noopener,noreferrer')
    } catch {
      alert('Không thể tạo liên kết tải xuống lúc này. Vui lòng thử lại.')
    } finally {
      setDownloading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
        <span>Đang tải chi tiết tài liệu...</span>
      </div>
    )
  }

  if (error || !doc) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <h1 className="text-lg font-semibold text-gray-900">Không thể truy cập tài liệu</h1>
        <p className="mt-2 text-sm text-gray-600">{error || 'Tài liệu không tồn tại.'}</p>
        <Link
          href="/documents"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại kho tài liệu</span>
        </Link>
      </div>
    )
  }

  const isPdf = doc.mime_type === MIME_PDF

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/documents"
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kho tài liệu</span>
        </Link>

        <div className="rounded-2xl border border-gray-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                  {getSubjectLabel(doc.subject)}
                </span>
                <span className="rounded-md bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">
                  {getGradeLabel(doc.grade)}
                </span>
                <span className="rounded-md bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                  {getVisibilityLabel(doc.visibility)}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-gray-900">{doc.title}</h1>
              {doc.description && <p className="text-sm text-gray-600">{doc.description}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {doc.is_owner && (
                <Link
                  href={`/documents/${doc.id}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  <Edit className="h-4 w-4" />
                  <span>Chỉnh sửa</span>
                </Link>
              )}
              {!doc.is_owner && (
                <ReportButton
                  targetType="document"
                  targetId={String(doc.id)}
                  targetLabel={doc.title}
                />
              )}
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                <span>{downloading ? 'Đang tạo liên kết...' : 'Tải xuống'}</span>
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-gray-100 pt-4 text-xs text-gray-500">
            <span className="inline-flex items-center gap-1.5">
              <User className="h-3.5 w-3.5" />
              {doc.owner.display_name || 'Thành viên'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5" />
              {doc.original_filename} ({formatFileSize(doc.file_size)})
              {doc.page_count !== null && ` · ${doc.page_count} trang`}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5" />
              {doc.view_count} lượt xem
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Download className="h-3.5 w-3.5" />
              {doc.download_count} lượt tải
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Cập nhật: {formatDateTime(doc.updated_at)}
            </span>
          </div>
        </div>
      </div>

      {isPdf ? (
        <PDFViewer url={doc.view_url} title={doc.title} />
      ) : (
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-blue-600" />
          <h2 className="text-base font-semibold text-gray-900">Tài liệu định dạng DOCX</h2>
          <p className="mt-1 text-sm text-gray-500">
            Xem trước trực tiếp file DOCX sẽ được hỗ trợ ở giai đoạn tiếp theo. Bạn có thể tải file
            về máy để xem đầy đủ.
          </p>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>Tải xuống DOCX</span>
          </button>
        </div>
      )}

      {versions.length > 0 && (
        <section className="rounded-2xl border border-gray-200 bg-white p-6">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-gray-900">
            <History className="h-4 w-4 text-gray-500" />
            <span>Lịch sử phiên bản ({versions.length})</span>
          </h2>
          <div className="divide-y divide-gray-100">
            {versions.map((ver) => (
              <div
                key={ver.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <span className="font-medium text-gray-900">Phiên bản v{ver.version_number}</span>
                  <span className="ml-2 text-xs text-gray-500">
                    ({ver.original_filename} · {formatFileSize(ver.file_size)})
                  </span>
                  {ver.change_note && (
                    <p className="mt-0.5 text-xs text-gray-600">{ver.change_note}</p>
                  )}
                </div>
                <span className="text-xs text-gray-400">{formatDateTime(ver.created_at)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
