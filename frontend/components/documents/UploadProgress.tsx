'use client'

import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import { formatFileSize } from '@/lib/utils'
import type { UploadProgress as UploadProgressData } from '@/types'

export type UploadStatus = 'idle' | 'uploading' | 'success' | 'duplicate' | 'error'

interface UploadProgressProps {
  status: UploadStatus
  progress: UploadProgressData
  fileName: string
  message?: string
}

export function UploadProgress({ status, progress, fileName, message }: UploadProgressProps) {
  if (status === 'idle') return null

  const isUploading = status === 'uploading'
  const isSuccess = status === 'success'
  const isDuplicate = status === 'duplicate'
  const isError = status === 'error'

  return (
    <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-4">
      <div className="flex items-center justify-between gap-2 text-sm">
        <div className="flex min-w-0 items-center gap-2 font-medium text-gray-800">
          {isUploading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" />}
          {isSuccess && <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />}
          {(isDuplicate || isError) && (
            <AlertTriangle
              className={`h-4 w-4 shrink-0 ${isDuplicate ? 'text-amber-600' : 'text-red-600'}`}
            />
          )}
          <span className="truncate">{fileName}</span>
        </div>
        {isUploading && (
          <span className="shrink-0 text-xs font-medium text-blue-700">{progress.percent}%</span>
        )}
      </div>

      {isUploading && (
        <>
          <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
            <div
              className="h-full bg-blue-600 transition-all duration-200"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <p className="text-xs text-gray-500">
            {progress.total > 0
              ? `Đang tải lên: ${formatFileSize(progress.loaded)} / ${formatFileSize(progress.total)}`
              : 'Đang tải file lên máy chủ...'}
          </p>
        </>
      )}

      {message && (
        <p
          className={`text-xs ${
            isError ? 'text-red-700' : isDuplicate ? 'text-amber-800' : 'text-green-700'
          }`}
        >
          {message}
        </p>
      )}
    </div>
  )
}
