'use client'

import Link from 'next/link'
import { Download, Eye, FileSpreadsheet, FileText, Globe, Link2, Lock, User } from 'lucide-react'
import { MIME_PDF, getGradeLabel, getSubjectLabel, getVisibilityLabel } from '@/lib/documents'
import { formatFileSize, formatRelativeTime } from '@/lib/utils'
import type { Document } from '@/types'

interface DocumentCardProps {
  document: Document
  showVisibility?: boolean
  actions?: React.ReactNode
}

function VisibilityBadge({ visibility }: { visibility: Document['visibility'] }) {
  if (visibility === 'public') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700">
        <Globe className="h-3 w-3" />
        {getVisibilityLabel(visibility)}
      </span>
    )
  }
  if (visibility === 'link_only') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
        <Link2 className="h-3 w-3" />
        {getVisibilityLabel(visibility)}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
      <Lock className="h-3 w-3" />
      {getVisibilityLabel(visibility)}
    </span>
  )
}

export function DocumentCard({ document, showVisibility = false, actions }: DocumentCardProps) {
  const isPdf = document.mime_type === MIME_PDF

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-surface p-5 transition-shadow hover:shadow-sm dark:border-slate-800">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isPdf
                  ? 'bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-400'
                  : 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
              }`}
            >
              {isPdf ? <FileText className="h-5 w-5" /> : <FileSpreadsheet className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                  {getSubjectLabel(document.subject)}
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {getGradeLabel(document.grade)}
                </span>
                {showVisibility && <VisibilityBadge visibility={document.visibility} />}
              </div>
              <Link
                href={`/documents/${document.id}`}
                className="block truncate text-base font-semibold text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-400"
              >
                {document.title}
              </Link>
            </div>
          </div>
        </div>

        {document.description && (
          <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
            {document.description}
          </p>
        )}
      </div>

      <div className="mt-4 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" />
            <span>{document.owner.display_name || 'Thành viên'}</span>
            <span>·</span>
            <span>{formatRelativeTime(document.created_at)}</span>
          </div>

          <div className="flex items-center gap-3">
            <span>{formatFileSize(document.file_size)}</span>
            {document.page_count !== null && <span>{document.page_count} trang</span>}
            <span className="inline-flex items-center gap-1" title="Lượt xem">
              <Eye className="h-3.5 w-3.5" />
              {document.view_count}
            </span>
            <span className="inline-flex items-center gap-1" title="Lượt tải">
              <Download className="h-3.5 w-3.5" />
              {document.download_count}
            </span>
          </div>
        </div>

        {actions && <div className="flex flex-wrap items-center gap-2 pt-1">{actions}</div>}
      </div>
    </article>
  )
}
