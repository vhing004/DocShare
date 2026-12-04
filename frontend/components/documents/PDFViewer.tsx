'use client'

import { useEffect, useState } from 'react'
import { Document, Page, pdfjs } from 'react-pdf'
import { ChevronLeft, ChevronRight, ExternalLink, Loader2, ZoomIn, ZoomOut } from 'lucide-react'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`

interface PDFViewerProps {
  url: string
  title?: string
  targetPage?: number | null
}

export function PDFViewer({ url, title, targetPage }: PDFViewerProps) {
  const [numPages, setNumPages] = useState<number>(0)
  const [pageNumber, setPageNumber] = useState<number>(1)
  const [scale, setScale] = useState<number>(1.0)
  const [loadError, setLoadError] = useState<boolean>(false)

  useEffect(() => {
    if (!targetPage || targetPage < 1) return
    if (numPages > 0 && targetPage > numPages) return
    setPageNumber(targetPage)
  }, [targetPage, numPages])

  const handlePrev = () => setPageNumber((prev) => Math.max(1, prev - 1))
  const handleNext = () => setPageNumber((prev) => Math.min(numPages || 1, prev + 1))
  const handleZoomOut = () => setScale((prev) => Math.max(0.75, Number((prev - 0.25).toFixed(2))))
  const handleZoomIn = () => setScale((prev) => Math.min(1.75, Number((prev + 0.25).toFixed(2))))

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-gray-50 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrev}
            disabled={pageNumber <= 1 || loadError}
            className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-700 hover:bg-gray-100 disabled:opacity-40"
            title="Trang trước"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-medium text-gray-700">
            Trang {pageNumber} / {numPages || '—'}
          </span>
          <button
            type="button"
            onClick={handleNext}
            disabled={numPages === 0 || pageNumber >= numPages || loadError}
            className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-700 hover:bg-gray-100 disabled:opacity-40"
            title="Trang sau"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scale <= 0.75 || loadError}
            className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-700 hover:bg-gray-100 disabled:opacity-40"
            title="Thu nhỏ"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[48px] text-center text-xs font-medium text-gray-600">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scale >= 1.75 || loadError}
            className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-700 hover:bg-gray-100 disabled:opacity-40"
            title="Phóng to"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
          >
            <span>Mở tab mới</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <div className="flex min-h-[520px] justify-center overflow-auto bg-gray-100 p-4">
        {loadError ? (
          <div className="flex max-w-md flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-gray-800">
              Không thể hiển thị bản xem trước PDF trực tiếp{title ? ` cho "${title}"` : ''}.
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Liên kết có thể đã hết hạn hoặc trình duyệt chặn tải từ máy chủ lưu trữ.
            </p>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <span>Mở file PDF trong tab mới</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        ) : (
          <Document
            file={url}
            onLoadSuccess={({ numPages: total }) => {
              setNumPages(total)
              setPageNumber(1)
              setLoadError(false)
            }}
            onLoadError={() => setLoadError(true)}
            loading={
              <div className="flex items-center gap-2 py-20 text-sm text-gray-500">
                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                <span>Đang tải tài liệu PDF...</span>
              </div>
            }
          >
            <Page
              pageNumber={pageNumber}
              scale={scale}
              renderTextLayer
              renderAnnotationLayer
              className="shadow-md"
            />
          </Document>
        )}
      </div>
    </div>
  )
}
