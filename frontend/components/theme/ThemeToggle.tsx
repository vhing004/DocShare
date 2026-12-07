'use client'

import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type ThemeMode } from '@/components/theme/ThemeProvider'

const THEME_META: Record<ThemeMode, { label: string; icon: typeof Sun }> = {
  light: { label: 'Giao diện sáng', icon: Sun },
  dark: { label: 'Giao diện tối', icon: Moon },
  system: { label: 'Theo hệ thống', icon: Monitor },
}

export function ThemeToggle() {
  const { theme, cycleTheme } = useTheme()
  const meta = THEME_META[theme]
  const Icon = meta.icon

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={`Đổi giao diện (hiện tại: ${meta.label})`}
      title={meta.label}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
    >
      <Icon className="h-4 w-4 text-amber-500 dark:text-blue-400" />
      <span className="hidden lg:inline">{meta.label}</span>
    </button>
  )
}
