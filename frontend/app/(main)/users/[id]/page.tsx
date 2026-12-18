'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import { DocumentCard } from '@/components/documents/DocumentCard'
import { ExamCard } from '@/components/exams/ExamCard'
import { fetchPublicUser } from '@/lib/auth'
import { listDocuments } from '@/lib/documents'
import { listPublicExams } from '@/lib/exams'
import type { Document, PublicUser, PublishedExam } from '@/types'

export default function PublicProfilePage() {
  const params = useParams<{ id: string }>()
  const userId = params?.id

  const [profile, setProfile] = useState<PublicUser | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const [exams, setExams] = useState<PublishedExam[]>([])
  const [totalExams, setTotalExams] = useState(0)
  const [examPage, setExamPage] = useState(1)
  const [examHasNext, setExamHasNext] = useState(false)
  const [examHasPrev, setExamHasPrev] = useState(false)
  const [examsLoading, setExamsLoading] = useState(true)
  const [examsError, setExamsError] = useState('')

  const [documents, setDocuments] = useState<Document[]>([])
  const [totalDocs, setTotalDocs] = useState(0)
  const [docPage, setDocPage] = useState(1)
  const [docHasNext, setDocHasNext] = useState(false)
  const [docHasPrev, setDocHasPrev] = useState(false)
  const [docsLoading, setDocsLoading] = useState(true)
  const [docsError, setDocsError] = useState('')

  useEffect(() => {
    if (!userId) return
    let active = true
    setLoading(true)
    setError('')
    setExamPage(1)
    setDocPage(1)

    const loadProfile = async () => {
      try {
        const data = await fetchPublicUser(userId)
        if (active) setProfile(data)
      } catch {
        if (active) setError('Không tìm thấy người dùng này.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadProfile()
    return () => {
      active = false
    }
  }, [userId])

  const loadAuthorExams = useCallback(async () => {
    if (!userId) return
    setExamsLoading(true)
    setExamsError('')
    try {
      const data = await listPublicExams({ owner: userId, page: examPage })
      setExams(data.results)
      setTotalExams(data.count)
      setExamHasNext(Boolean(data.next))
      setExamHasPrev(Boolean(data.previous))
    } catch {
      setExamsError('Không thể tải danh sách đề thi của tác giả lúc này.')
    } finally {
      setExamsLoading(false)
    }
  }, [userId, examPage])

  const loadAuthorDocuments = useCallback(async () => {
    if (!userId) return
    setDocsLoading(true)
    setDocsError('')
    try {
      const data = await listDocuments({ owner: userId, page: docPage })
      setDocuments(data.results)
      setTotalDocs(data.count)
      setDocHasNext(Boolean(data.next))
      setDocHasPrev(Boolean(data.previous))
    } catch {
      setDocsError('Không thể tải danh sách tài liệu của tác giả lúc này.')
    } finally {
      setDocsLoading(false)
    }
  }, [userId, docPage])

  useEffect(() => {
    if (!profile) return
    loadAuthorExams()
  }, [profile, loadAuthorExams])

  useEffect(() => {
    if (!profile) return
    loadAuthorDocuments()
  }, [profile, loadAuthorDocuments])

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-12 text-sm text-ink-muted">
        <Loader2 className="h-4 w-4 animate-spin text-ink" />
        <span>Đang tải thông tin tác giả...</span>
      </div>
    )
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-line bg-surface p-8 text-center">
        <p className="text-sm text-ink-muted">{error || 'Không có dữ liệu.'}</p>
        <Link
          href="/documents"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-hover"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại kho tài liệu</span>
        </Link>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <Link
          href="/documents"
          className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kho tài liệu</span>
        </Link>

        <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-accent text-xl font-bold text-accent-ink">
              {(profile.display_name || profile.username).slice(0, 1).toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-ink">
                  {profile.display_name || profile.username}
                </h1>
                {profile.is_email_verified && (
                  <span title="Đã xác thực email" className="text-green-600">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                )}
              </div>
              <p className="text-sm text-ink-muted">@{profile.username}</p>
            </div>
          </div>

          {profile.is_private ? (
            <div className="mt-6 flex items-center gap-2 rounded-lg border border-line bg-subtle p-4 text-sm text-ink-muted">
              <Lock className="h-4 w-4 shrink-0" />
              <span>Người dùng này đang đặt hồ sơ cá nhân ở chế độ riêng tư.</span>
            </div>
          ) : (
            <div className="mt-6 space-y-3 text-sm text-ink">
              {profile.bio && <p className="text-ink-muted">{profile.bio}</p>}
              {(profile.school || profile.grade) && (
                <div className="flex flex-wrap gap-4 text-ink-muted">
                  {profile.school && <span>Trường: {profile.school}</span>}
                  {profile.grade && <span>Lớp: {profile.grade}</span>}
                </div>
              )}
              {profile.interested_subjects.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {profile.interested_subjects.map((sub) => (
                    <span
                      key={sub}
                      className="rounded-full bg-subtle px-3 py-1 text-xs font-medium text-ink"
                    >
                      {sub}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Đề thi công khai của tác giả */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">Đề thi đã chia sẻ công khai</h2>
          {!examsLoading && !examsError && (
            <span className="text-sm text-ink-muted">{totalExams} đề thi</span>
          )}
        </div>

        {examsLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-48 animate-pulse rounded-2xl border border-line bg-surface p-5"
              />
            ))}
          </div>
        ) : examsError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            <p>{examsError}</p>
            <button
              type="button"
              onClick={loadAuthorExams}
              className="mt-3 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              Thử lại
            </button>
          </div>
        ) : exams.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
            <GraduationCap className="mx-auto h-10 w-10 text-ink-muted" />
            <p className="mt-3 text-sm font-medium text-ink">
              Tác giả này chưa chia sẻ đề thi công khai nào.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {exams.map((exam) => (
                <ExamCard key={exam.id} exam={exam} />
              ))}
            </div>

            {(examHasPrev || examHasNext) && (
              <div className="flex items-center justify-between border-t border-line pt-4 text-sm">
                <span className="text-ink-muted">Trang {examPage}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!examHasPrev}
                    onClick={() => setExamPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 font-medium text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    disabled={!examHasNext}
                    onClick={() => setExamPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 font-medium text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span>Sau</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Tài liệu công khai của tác giả */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-ink">Tài liệu đã chia sẻ công khai</h2>
          {!docsLoading && !docsError && (
            <span className="text-sm text-ink-muted">{totalDocs} tài liệu</span>
          )}
        </div>

        {docsLoading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-2xl border border-line bg-surface p-5"
              />
            ))}
          </div>
        ) : docsError ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
            <p>{docsError}</p>
            <button
              type="button"
              onClick={loadAuthorDocuments}
              className="mt-3 rounded-lg bg-red-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              Thử lại
            </button>
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center">
            <BookOpen className="mx-auto h-10 w-10 text-ink-muted" />
            <p className="mt-3 text-sm font-medium text-ink">
              Tác giả này chưa chia sẻ tài liệu công khai nào.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {documents.map((doc) => (
                <DocumentCard key={doc.id} document={doc} />
              ))}
            </div>

            {(docHasPrev || docHasNext) && (
              <div className="flex items-center justify-between border-t border-line pt-4 text-sm">
                <span className="text-ink-muted">Trang {docPage}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!docHasPrev}
                    onClick={() => setDocPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 font-medium text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    disabled={!docHasNext}
                    onClick={() => setDocPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-3 py-1.5 font-medium text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span>Sau</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  )
}
