'use client'

import { ExternalLink, FileText, Loader2 } from 'lucide-react'

interface DocxPreviewProps {
  html: string
  loading?: boolean
  error?: string
  filename?: string
  sourceUrl?: string | null
}

export function DocxPreview({
  html,
  loading = false,
  error = '',
  filename,
  sourceUrl,
}: DocxPreviewProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
          <FileText className="h-4 w-4 text-blue-600" />
          <span className="truncate">{filename || 'Nội dung tệp Word (DOCX)'}</span>
        </div>

        {sourceUrl && (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
          >
            <span>Tải tệp gốc</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      <div className="max-h-[72vh] min-h-[480px] overflow-y-auto bg-white p-5 text-sm">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-gray-500">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Đang tải nội dung tài liệu Word...</span>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        ) : (
          <div
            className="prose prose-sm max-w-none"
            // Nội dung HTML đã được escape ở backend bằng html.escape()
            dangerouslySetInnerHTML={{ __html: html }}
          />
        )}
      </div>
    </div>
  )
}
