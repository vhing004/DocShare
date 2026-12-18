'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, ChevronUp, Loader2, MessageSquare, Reply, Send, ThumbsUp } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import {
  createQuestionComment,
  listQuestionComments,
  toggleAuthorLikeComment,
  type QuestionCommentItem,
  type QuestionCommentReply,
} from '@/lib/exams'

interface QuestionCommentsProps {
  examId: string
  questionOrder: number
  questionId?: number | null
  isExamOwner?: boolean
}

/**
 * Khối thảo luận & giải thích học thuật dưới mỗi câu hỏi sau khi nộp bài.
 * Mặc định thu gọn để giữ giao diện chấm điểm sạch sẽ.
 */
export function QuestionComments({
  examId,
  questionOrder,
  questionId,
  isExamOwner = false,
}: QuestionCommentsProps) {
  const { user } = useAuth()
  const [expanded, setExpanded] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [loading, setLoading] = useState(false)
  const [comments, setComments] = useState<QuestionCommentItem[]>([])
  const [newContent, setNewContent] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [replyingTo, setReplyingTo] = useState<number | null>(null)
  const [replyContent, setReplyContent] = useState('')
  const [likingId, setLikingId] = useState<number | null>(null)
  const [error, setError] = useState('')

  const handleToggleLike = async (commentId: number) => {
    if (!isExamOwner || likingId !== null) return
    setLikingId(commentId)
    setError('')
    try {
      const updated = await toggleAuthorLikeComment(examId, commentId)
      setComments((prev) =>
        prev.map((item) =>
          item.id === commentId
            ? {
                ...item,
                author_liked: updated.author_liked,
                author_liked_at: updated.author_liked_at,
              }
            : item
        )
      )
    } catch {
      setError('Không thể cập nhật lượt thích bình luận.')
    } finally {
      setLikingId(null)
    }
  }

  const fetchComments = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await listQuestionComments(examId, questionOrder)
      setComments(data)
      setLoaded(true)
    } catch {
      setError('Không thể tải bình luận cho câu hỏi này.')
    } finally {
      setLoading(false)
    }
  }, [examId, questionOrder])

  useEffect(() => {
    if (expanded && !loaded) {
      void fetchComments()
    }
  }, [expanded, loaded, fetchComments])

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newContent.trim()
    if (!trimmed || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const created = (await createQuestionComment(examId, {
        question_order: questionOrder,
        question_id: questionId ?? null,
        content: trimmed,
      })) as QuestionCommentItem
      setComments((prev) => [...prev, { ...created, replies: created.replies ?? [] }])
      setNewContent('')
    } catch {
      setError('Không thể gửi bình luận. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmitReply = async (parentId: number) => {
    const trimmed = replyContent.trim()
    if (!trimmed || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const created = (await createQuestionComment(examId, {
        question_order: questionOrder,
        question_id: questionId ?? null,
        parent_id: parentId,
        content: trimmed,
      })) as QuestionCommentReply
      setComments((prev) =>
        prev.map((item) =>
          item.id === parentId
            ? { ...item, replies: [...item.replies, created] }
            : item
        )
      )
      setReplyContent('')
      setReplyingTo(null)
    } catch {
      setError('Không thể gửi phản hồi. Vui lòng thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mt-4 border-t border-gray-100 pt-3">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-gray-600 transition hover:bg-gray-100 hover:text-gray-900"
      >
        <MessageSquare className="h-3.5 w-3.5 text-blue-600" />
        <span>
          Giải thích &amp; Thảo luận
          {loaded && comments.length > 0 ? ` (${comments.length})` : ''}
        </span>
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" />
        )}
      </button>

      {expanded && (
        <div className="mt-3 space-y-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4">
          {loading ? (
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span>Đang tải thảo luận...</span>
            </div>
          ) : comments.length === 0 ? (
            <p className="text-xs text-gray-500">
              Chưa có câu hỏi hoặc giải thích nào cho câu này. Hãy để lại nhận xét đầu tiên.
            </p>
          ) : (
            <div className="space-y-3">
              {comments.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-gray-200 bg-white p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-gray-900">
                      {item.author.display_name || 'Thành viên'}
                    </span>
                    {item.is_author_reply && (
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-800">
                        Tác giả
                      </span>
                    )}
                    {item.author_liked && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                        <ThumbsUp className="h-2.5 w-2.5 fill-current" />
                        Tác giả đã thích
                      </span>
                    )}
                    <span className="text-[11px] text-gray-400">
                      {new Date(item.created_at).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-gray-700">{item.content}</p>

                  {item.replies.length > 0 && (
                    <div className="mt-2.5 space-y-2 border-l-2 border-blue-200 pl-3">
                      {item.replies.map((reply) => (
                        <div key={reply.id} className="rounded-md bg-blue-50/50 p-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-gray-900">
                              {reply.author.display_name || 'Thành viên'}
                            </span>
                            {reply.is_author_reply && (
                              <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                                Tác giả
                              </span>
                            )}
                            <span className="text-[11px] text-gray-400">
                              {new Date(reply.created_at).toLocaleString('vi-VN')}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap text-gray-700">{reply.content}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {user && (
                    <div className="mt-2">
                      {replyingTo === item.id ? (
                        <div className="mt-2 flex gap-2">
                          <input
                            type="text"
                            value={replyContent}
                            onChange={(e) => setReplyContent(e.target.value)}
                            placeholder="Nhập phản hồi hoặc giải thích..."
                            className="flex-1 rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={submitting || !replyContent.trim()}
                            onClick={() => void handleSubmitReply(item.id)}
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            Gửi
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingTo(null)
                              setReplyContent('')
                            }}
                            className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-600 hover:bg-gray-100"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          {isExamOwner && (
                            <button
                              type="button"
                              disabled={likingId === item.id}
                              onClick={() => void handleToggleLike(item.id)}
                              className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline disabled:opacity-50 ${
                                item.author_liked ? 'text-rose-600' : 'text-gray-600'
                              }`}
                            >
                              <ThumbsUp
                                className={`h-3 w-3 ${item.author_liked ? 'fill-current' : ''}`}
                              />
                              <span>{item.author_liked ? 'Đã thích' : 'Thích'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReplyingTo(item.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                          >
                            <Reply className="h-3 w-3" />
                            <span>Trả lời</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-red-600">{error}</p>
          )}

          {user && (
            <form onSubmit={handleSubmitNew} className="flex gap-2 pt-1">
              <input
                type="text"
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Đặt câu hỏi hoặc góp ý cách giải cho câu này..."
                className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting || !newContent.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Gửi</span>
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
