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
  MIME_DOCX,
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
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-line bg-surface text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-ink" />
        Đang khởi tạo trình xem PDF...
      </div>
    ),
  }
)

const DocxViewer = dynamic(
  () => import('@/components/documents/DocxViewer').then((mod) => mod.DocxViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-line bg-surface text-sm text-ink-muted">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-ink" />
        Đang khởi tạo trình xem Word...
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
      <div className="flex items-center gap-2 py-12 text-sm text-ink-muted">
        <Loader2 className="h-4 w-4 animate-spin text-ink" />
        <span>Đang tải chi tiết tài liệu...</span>
      </div>
    )
  }

  if (error || !doc) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-8 text-center">
        <h1 className="text-lg font-semibold text-ink">Không thể truy cập tài liệu</h1>
        <p className="mt-2 text-sm text-ink-muted">{error || 'Tài liệu không tồn tại.'}</p>
        <Link
          href="/documents"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại kho tài liệu</span>
        </Link>
      </div>
    )
  }

  const isPdf = doc.mime_type === MIME_PDF
  const isDocx = doc.mime_type === MIME_DOCX

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/documents"
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kho tài liệu</span>
        </Link>

        <div className="rounded-2xl border border-line bg-surface p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-ink">
                  {getSubjectLabel(doc.subject)}
                </span>
                <span className="rounded-md bg-subtle px-2.5 py-0.5 text-xs font-medium text-ink">
                  {getGradeLabel(doc.grade)}
                </span>
                <span className="rounded-md border border-line bg-canvas px-2.5 py-0.5 text-xs font-medium text-ink-muted">
                  {getVisibilityLabel(doc.visibility)}
                </span>
              </div>
              <h1 className="text-2xl font-bold text-ink">{doc.title}</h1>
              {doc.description && <p className="text-sm text-ink-muted">{doc.description}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {doc.is_owner && (
                <Link
                  href={`/documents/${doc.id}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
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
                className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                <span>{downloading ? 'Đang tạo liên kết...' : 'Tải xuống'}</span>
              </button>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-4 text-xs text-ink-muted">
            <Link
              href={`/users/${doc.owner.id}`}
              className="inline-flex items-center gap-1.5 font-medium text-ink-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
            >
              <User className="h-3.5 w-3.5" />
              <span>{doc.owner.display_name || 'Thành viên'}</span>
            </Link>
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
      ) : isDocx ? (
        <DocxViewer url={doc.view_url} title={doc.title} onDownload={handleDownload} />
      ) : (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-ink" />
          <h2 className="text-base font-semibold text-ink">Không hỗ trợ xem trước trực tiếp</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Bạn có thể tải tài liệu về máy để xem đầy đủ nội dung.
          </p>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>Tải xuống</span>
          </button>
        </div>
      )}

      {versions.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-6">
          <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-ink">
            <History className="h-4 w-4 text-ink-muted" />
            <span>Lịch sử phiên bản ({versions.length})</span>
          </h2>
          <div className="divide-y divide-line">
            {versions.map((ver) => (
              <div
                key={ver.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <span className="font-medium text-ink">Phiên bản v{ver.version_number}</span>
                  <span className="ml-2 text-xs text-ink-muted">
                    ({ver.original_filename} · {formatFileSize(ver.file_size)})
                  </span>
                  {ver.change_note && (
                    <p className="mt-0.5 text-xs text-ink-muted">{ver.change_note}</p>
                  )}
                </div>
                <span className="text-xs text-ink-muted">{formatDateTime(ver.created_at)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
