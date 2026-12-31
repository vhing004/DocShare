'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { PaginatedResponse } from '@/types'

export function useAdminList<T>(load: (page: number) => Promise<PaginatedResponse<T>>) {
  const router = useRouter()
  const query = useSearchParams().toString()
  const rawPage = Number(new URLSearchParams(query).get('page'))
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const [revision, setRevision] = useState(0)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<{
    query: string
    revision: number
    data?: PaginatedResponse<T>
  } | null>(null)

  const navigate = useCallback(
    (values: Record<string, string>, replace = false) => {
      const params = new URLSearchParams(query)
      params.delete('page')
      for (const [key, value] of Object.entries(values)) {
        if (value) params.set(key, value)
        else params.delete(key)
      }
      const url = '/admin?' + params.toString()
      if (replace) router.replace(url, { scroll: false })
      else router.push(url, { scroll: false })
    },
    [router, query]
  )

  useEffect(() => {
    let current = true
    load(page)
      .then((data) => {
        if (current) setResult({ query, revision, data })
      })
      .catch((err) => {
        if (!current) return
        // DRF returns 404 when a decision removed the last item on this page.
        if (page > 1 && err?.response?.status === 404) {
          navigate({ page: '1' }, true)
          return
        }
        setResult({ query, revision })
      })
    return () => {
      current = false
    }
  }, [load, page, query, revision, navigate])

  function reload(removed = 0) {
    setError('')
    if (page > 1 && result?.data && result.data.results.length <= removed) {
      navigate({ page: String(page - 1) }, true)
    } else {
      setRevision((v) => v + 1)
    }
  }

  const state = result?.query === query && result.revision === revision ? result : null
  return { state, navigate, reload, page, notice, setNotice, error, setError }
}

export function AdminList<T>({
  list,
  children,
}: {
  list: ReturnType<typeof useAdminList<T>>
  children: (rows: T[]) => ReactNode
}) {
  const { state, page, notice, error, reload, navigate } = list
  const data = state?.data
  return (
    <div className="space-y-4">
      {notice && (
        <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {!state ? (
        <p role="status">Đang tải danh sách…</p>
      ) : !data ? (
        <p role="alert">
          Không tải được danh sách.{' '}
          <button className="underline" onClick={() => reload()}>
            Thử lại
          </button>
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span aria-live="polite">
              Tổng cộng <strong>{data.count}</strong>
            </span>
            <nav aria-label="Phân trang" className="flex items-center gap-3">
              <button
                className="rounded-lg border border-line px-3 py-2 disabled:opacity-40"
                disabled={!data.previous}
                onClick={() => navigate({ page: String(page - 1) })}
              >
                Trước
              </button>
              <span>Trang {page}</span>
              <button
                className="rounded-lg border border-line px-3 py-2 disabled:opacity-40"
                disabled={!data.next}
                onClick={() => navigate({ page: String(page + 1) })}
              >
                Sau
              </button>
            </nav>
          </div>
          {data.results.length ? (
            children(data.results)
          ) : (
            <p className="rounded-xl border border-dashed border-line p-8 text-center text-ink-muted">
              Không có kết quả phù hợp.
            </p>
          )}
        </>
      )}
    </div>
  )
}
