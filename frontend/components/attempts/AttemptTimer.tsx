'use client'

import { useEffect, useRef, useState } from 'react'
import { Clock } from 'lucide-react'
import { formatDurationSeconds } from '@/lib/attempts'

interface AttemptTimerProps {
  expiresAt: string
  onExpire: () => void
}

export function AttemptTimer({ expiresAt, onExpire }: AttemptTimerProps) {
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() => {
    const diff = Math.floor((Date.parse(expiresAt) - Date.now()) / 1000)
    return Math.max(0, diff)
  })
  const expiredCalledRef = useRef(false)

  useEffect(() => {
    const update = () => {
      const diff = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000))
      setRemainingSeconds(diff)
      if (diff <= 0 && !expiredCalledRef.current) {
        expiredCalledRef.current = true
        onExpire()
      }
    }

    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [expiresAt, onExpire])

  const isLowTime = remainingSeconds > 0 && remainingSeconds <= 300

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 font-mono text-sm font-bold tabular-nums ${
        isLowTime
          ? 'animate-pulse border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
          : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
      }`}
      aria-label="Thời gian còn lại"
    >
      <Clock className="h-4 w-4" />
      <span>{formatDurationSeconds(remainingSeconds)}</span>
    </div>
  )
}
