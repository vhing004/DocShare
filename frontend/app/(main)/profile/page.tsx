'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { updateCurrentUser } from '@/lib/auth'

const ROLE_LABELS: Record<string, string> = {
  guest: 'Khách',
  member: 'Thành viên',
  contributor: 'Người đóng góp uy tín',
  moderator: 'Kiểm duyệt viên',
  admin: 'Quản trị viên',
}

export default function ProfilePage() {
  const { user, isLoading, setUser } = useAuth()
  const router = useRouter()

  const [displayName, setDisplayName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [bio, setBio] = useState('')
  const [school, setSchool] = useState('')
  const [grade, setGrade] = useState('')
  const [subjectsText, setSubjectsText] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login')
    }
  }, [isLoading, user, router])

  useEffect(() => {
    if (!user) return
    setDisplayName(user.display_name || '')
    setAvatarUrl(user.avatar_url || '')
    setBio(user.profile?.bio || '')
    setSchool(user.profile?.school || '')
    setGrade(user.profile?.grade || '')
    setSubjectsText((user.profile?.interested_subjects || []).join(', '))
  }, [user])

  if (isLoading || !user) {
    return <p className="text-sm text-gray-500">Đang tải hồ sơ...</p>
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')

    const interestedSubjects = subjectsText
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)

    try {
      const updated = await updateCurrentUser({
        display_name: displayName,
        avatar_url: avatarUrl || null,
        bio,
        school,
        grade,
        interested_subjects: interestedSubjects,
      })
      setUser(updated)
      setMessage('Đã lưu hồ sơ cá nhân.')
    } catch {
      setError('Không thể cập nhật hồ sơ. Vui lòng kiểm tra lại dữ liệu.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Hồ sơ cá nhân</h1>
          <p className="text-sm text-gray-500">
            {user.email} ·{' '}
            <span className="font-medium text-blue-700">
              {ROLE_LABELS[user.role] || user.role}
            </span>
          </p>
        </div>
        <Link
          href={`/users/${user.id}`}
          className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
        >
          <span>Trang công khai</span>
          <ExternalLink className="h-4 w-4" />
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6"
      >
        {message && (
          <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <div>
          <label htmlFor="displayName" className="mb-1 block text-sm font-medium text-gray-700">
            Tên hiển thị
          </label>
          <input
            id="displayName"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="avatarUrl" className="mb-1 block text-sm font-medium text-gray-700">
            Ảnh đại diện (URL)
          </label>
          <input
            id="avatarUrl"
            type="url"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://..."
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="school" className="mb-1 block text-sm font-medium text-gray-700">
              Trường
            </label>
            <input
              id="school"
              type="text"
              value={school}
              onChange={(e) => setSchool(e.target.value)}
              placeholder="THPT Chu Văn An"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="grade" className="mb-1 block text-sm font-medium text-gray-700">
              Lớp / Cấp học
            </label>
            <input
              id="grade"
              type="text"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              placeholder="Lớp 12"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="subjects" className="mb-1 block text-sm font-medium text-gray-700">
            Môn quan tâm (phân tách bằng dấu phẩy)
          </label>
          <input
            id="subjects"
            type="text"
            value={subjectsText}
            onChange={(e) => setSubjectsText(e.target.value)}
            placeholder="Toán, Vật lý, Tiếng Anh"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="bio" className="mb-1 block text-sm font-medium text-gray-700">
            Giới thiệu ngắn
          </label>
          <textarea
            id="bio"
            rows={3}
            maxLength={500}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
        </button>
      </form>
    </div>
  )
}
