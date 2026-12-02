'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Check, Edit, Eye, Link2, Trash2 } from 'lucide-react'
import { deleteDocument } from '@/lib/documents'
import type { Document } from '@/types'

interface DocumentActionsProps {
  document: Document
  onDeleted?: (id: number) => void
}

export function DocumentActions({ document, onDeleted }: DocumentActionsProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const handleCopyLink = async () => {
    try {
      const shareUrl = `${window.location.origin}/documents/${document.id}`
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Không thể sao chép liên kết.')
    }
  }

  const handleConfirmDelete = async () => {
    setDeleting(true)
    setError('')
    try {
      await deleteDocument(document.id)
      onDeleted?.(document.id)
    } catch {
      setError('Không thể xóa tài liệu lúc này.')
      setConfirmingDelete(false)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="w-full space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/documents/${document.id}`}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Xem</span>
        </Link>

        <Link
          href={`/documents/${document.id}/edit`}
          className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <Edit className="h-3.5 w-3.5" />
          <span>Chỉnh sửa</span>
        </Link>

        {document.visibility !== 'private' && (
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-green-600" />
                <span className="text-green-700">Đã chép link</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                <span>Chép link</span>
              </>
            )}
          </button>
        )}

        {confirmingDelete ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? 'Đang xóa...' : 'Xác nhận xóa'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              disabled={deleting}
              className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50"
            >
              Hủy
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingDelete(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Xóa</span>
          </button>
        )}
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
