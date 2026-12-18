'use client'

import { useEffect, useRef, useState } from 'react'
import { renderAsync } from 'docx-preview'
import { Download, ExternalLink, FileText, Loader2, ZoomIn, ZoomOut } from 'lucide-react'

interface DocxViewerProps {
  url: string
  title?: string
  onDownload?: () => void
}

export function DocxViewer({ url, title, onDownload }: DocxViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState<number>(1.0)
  const [loading, setLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<boolean>(false)

  useEffect(() => {
    if (!url) {
      setLoading(false)
      setLoadError(true)
      return
    }

    const controller = new AbortController()
    let active = true

    const renderDocx = async () => {
      setLoading(true)
      setLoadError(false)

      try {
        const res = await fetch(url, { signal: controller.signal })
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }
        const buffer = await res.arrayBuffer()
        if (!active || !containerRef.current) return

        containerRef.current.innerHTML = ''
        await renderAsync(buffer, containerRef.current, undefined, {
          className: 'docshare-docx',
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: false,
        })
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setLoadError(true)
      } finally {
        if (active) setLoading(false)
      }
    }

    void renderDocx()

    return () => {
      active = false
      controller.abort()
    }
  }, [url])

  const handleZoomOut = () => setScale((prev) => Math.max(0.75, Number((prev - 0.25).toFixed(2))))
  const handleZoomIn = () => setScale((prev) => Math.min(1.5, Number((prev + 0.25).toFixed(2))))

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-subtle px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm font-medium text-ink">
          <FileText className="h-4 w-4 text-ink-muted" />
          <span>Xem trước tài liệu Word (.docx)</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scale <= 0.75 || loadError || loading}
            className="rounded-lg border border-line bg-surface p-1.5 text-ink hover:bg-canvas disabled:opacity-40"
            title="Thu nhỏ"
            aria-label="Thu nhỏ"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[48px] text-center font-mono text-xs font-medium text-ink-muted">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scale >= 1.5 || loadError || loading}
            className="rounded-lg border border-line bg-surface p-1.5 text-ink hover:bg-canvas disabled:opacity-40"
            title="Phóng to"
            aria-label="Phóng to"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          {onDownload ? (
            <button
              type="button"
              onClick={onDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-hover"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Tải xuống</span>
            </button>
          ) : (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-canvas"
            >
              <span>Mở tab mới</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      <div className="relative min-h-[520px] max-h-[80vh] overflow-auto bg-canvas p-4">
        {loading && (
          <div className="flex min-h-[460px] items-center justify-center text-sm text-ink-muted">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-ink" />
            <span>Đang tải và dựng bản xem trước Word...</span>
          </div>
        )}

        {loadError ? (
          <div className="mx-auto flex min-h-[420px] max-w-md flex-col items-center justify-center text-center">
            <FileText className="mb-3 h-10 w-10 text-ink-muted" />
            <p className="text-sm font-semibold text-ink">
              Không thể hiển thị bản xem trước Word trực tiếp{title ? ` cho "${title}"` : ''}.
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Bạn vẫn có thể tải file về máy để xem đầy đủ định dạng.
            </p>
            {onDownload ? (
              <button
                type="button"
                onClick={onDownload}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-ink hover:bg-accent-hover"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Tải xuống DOCX</span>
              </button>
            ) : (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-medium text-accent-ink hover:bg-accent-hover"
              >
                <span>Mở hoặc tải file</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        ) : (
          <div
            ref={containerRef}
            style={{ zoom: scale }}
            className={loading ? 'hidden' : 'mx-auto w-full'}
          />
        )}
      </div>
    </div>
  )
}
