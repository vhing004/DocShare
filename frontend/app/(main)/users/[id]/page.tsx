'use client'

import { useParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Lock, ShieldCheck } from 'lucide-react'
import { fetchPublicUser } from '@/lib/auth'
import type { PublicUser } from '@/types'

export default function PublicProfilePage() {
  const params = useParams<{ id: string }>()
  const [profile, setProfile] = useState<PublicUser | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!params?.id) return
    const load = async () => {
      try {
        const data = await fetchPublicUser(params.id)
        setProfile(data)
      } catch {
        setError('Không tìm thấy người dùng này.')
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [params?.id])

  if (loading) return <p className="text-sm text-gray-500">Đang tải...</p>
  if (error || !profile) {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-600">
        {error || 'Không có dữ liệu.'}
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-gray-200 bg-white p-8">
      <div className="flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-100 text-xl font-bold text-blue-700">
          {(profile.display_name || profile.username).slice(0, 1).toUpperCase()}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">
              {profile.display_name || profile.username}
            </h1>
            {profile.is_email_verified && (
              <span title="Đã xác thực email" className="text-green-600">
                <ShieldCheck className="h-5 w-5" />
              </span>
            )}
          </div>
          <p className="text-sm text-gray-500">@{profile.username}</p>
        </div>
      </div>

      {profile.is_private ? (
        <div className="mt-6 flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
          <Lock className="h-4 w-4" />
          <span>Người dùng này đang đặt hồ sơ ở chế độ riêng tư.</span>
        </div>
      ) : (
        <div className="mt-6 space-y-3 text-sm text-gray-700">
          {profile.bio && <p>{profile.bio}</p>}
          <div className="flex flex-wrap gap-4 text-gray-600">
            {profile.school && <span>Trường: {profile.school}</span>}
            {profile.grade && <span>Lớp: {profile.grade}</span>}
          </div>
          {profile.interested_subjects.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {profile.interested_subjects.map((sub) => (
                <span
                  key={sub}
                  className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700"
                >
                  {sub}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
