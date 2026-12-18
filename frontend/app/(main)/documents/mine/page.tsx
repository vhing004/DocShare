'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, FolderOpen, Search, Upload } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { DocumentActions } from '@/components/documents/DocumentActions'
import { DocumentCard } from '@/components/documents/DocumentCard'
import { SUBJECT_OPTIONS, VISIBILITY_OPTIONS, listMyDocuments } from '@/lib/documents'
import type { Document, DocumentSubject, DocumentVisibility } from '@/types'

export default function MyDocumentsPage() {
  const { user, isLoading: authLoading } = useAuth()

  const [documents, setDocuments] = useState<Document[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [hasNext, setHasNext] = useState(false)
  const [hasPrev, setHasPrev] = useState(false)

  const [searchInput, setSearchInput] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [visibility, setVisibility] = useState<DocumentVisibility | ''>('')
  const [subject, setSubject] = useState<DocumentSubject | ''>('')
  const [page, setPage] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const fetchMyDocs = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError('')
    try {
      const data = await listMyDocuments({
        visibility,
        subject,
        search: searchQuery,
        page,
      })
      setDocuments(data.results)
      setTotalCount(data.count)
      setHasNext(Boolean(data.next))
      setHasPrev(Boolean(data.previous))
    } catch {
      setError('Không thể tải danh sách tài liệu của bạn.')
    } finally {
      setLoading(false)
    }
  }, [user, visibility, subject, searchQuery, page])

  useEffect(() => {
    if (!authLoading && user) {
      fetchMyDocs()
    } else if (!authLoading && !user) {
      setLoading(false)
    }
  }, [authLoading, user, fetchMyDocs])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setPage(1)
    setSearchQuery(searchInput.trim())
  }

  const handleDeleted = (deletedId: number) => {
    setDocuments((prev) => prev.filter((doc) => doc.id !== deletedId))
    setTotalCount((prev) => Math.max(0, prev - 1))
  }

  if (authLoading) {
    return <p className="text-sm text-gray-500">Đang kiểm tra phiên đăng nhập...</p>
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-gray-900">Đăng nhập để quản lý tài liệu</h1>
        <p className="mt-2 text-sm text-gray-600">
          Xem, chỉnh sửa quyền chia sẻ và cập nhật phiên bản cho các tài liệu bạn đã tải lên.
        </p>
        <Link
          href="/login"
          className="mt-5 inline-block rounded-lg bg-accent px-5 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover"
        >
          Đăng nhập
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tài liệu của tôi</h1>
          <p className="text-sm text-gray-500">
            Quản lý toàn bộ tài liệu công khai, chia sẻ qua liên kết và riêng tư của bạn.
          </p>
        </div>

        <Link
          href="/documents/upload"
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover"
        >
          <Upload className="h-4 w-4" />
          <span>Tải lên tài liệu</span>
        </Link>
      </div>

      <form
        onSubmit={handleSearchSubmit}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-gray-200 bg-white p-4 md:grid-cols-12"
      >
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Tìm trong tài liệu của tôi..."
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Lọc theo mức hiển thị"
            value={visibility}
            onChange={(e) => {
              setPage(1)
              setVisibility(e.target.value as DocumentVisibility | '')
            }}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">Tất cả hiển thị</option>
            {VISIBILITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            aria-label="Lọc theo môn học"
            value={subject}
            onChange={(e) => {
              setPage(1)
              setSubject(e.target.value as DocumentSubject | '')
            }}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="">Tất cả môn</option>
            {SUBJECT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
          >
            Tìm kiếm
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2].map((item) => (
            <div
              key={item}
              className="h-44 animate-pulse rounded-2xl border border-gray-200 bg-white p-5"
            />
          ))}
        </div>
      ) : documents.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-gray-200 bg-white px-6 py-14 text-center">
          <FolderOpen className="mb-3 h-10 w-10 text-gray-300" />
          <h2 className="text-base font-semibold text-gray-800">Bạn chưa có tài liệu nào</h2>
          <p className="mt-1 text-sm text-gray-500">
            Hãy tải lên file PDF hoặc DOCX đầu tiên của bạn để lưu trữ và chia sẻ.
          </p>
          <Link
            href="/documents/upload"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover"
          >
            <Upload className="h-4 w-4" />
            <span>Tải lên ngay</span>
          </Link>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-gray-500">
            <span>Tổng cộng {totalCount} tài liệu</span>
            <span>Trang {page}</span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {documents.map((doc) => (
              <DocumentCard
                key={doc.id}
                document={doc}
                showVisibility
                actions={<DocumentActions document={doc} onDeleted={handleDeleted} />}
              />
            ))}
          </div>

          {(hasPrev || hasNext) && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={!hasPrev}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Trang trước</span>
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={!hasNext}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
              >
                <span>Trang sau</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
