// ==============================================================================
// USER & AUTH
// ==============================================================================
export type UserRole = 'guest' | 'member' | 'contributor' | 'moderator' | 'admin'

export interface PrivacySettings {
  profile_visibility: 'public' | 'private'
  email_notifications: boolean
}

export interface UserProfile {
  bio: string
  school: string
  grade: string
  interested_subjects: string[]
  privacy_settings: PrivacySettings
}

export interface User {
  id: number
  username: string
  email: string
  display_name: string
  avatar_url: string | null
  role: UserRole
  is_email_verified: boolean
  created_at: string
  updated_at: string
  profile?: UserProfile
}

export interface PublicUser {
  id: number
  username: string
  display_name: string
  avatar_url: string | null
  role: UserRole
  is_email_verified: boolean
  created_at: string
  is_private: boolean
  bio: string
  school: string
  grade: string
  interested_subjects: string[]
}

export interface LoginHistoryItem {
  id: number
  ip_address: string | null
  user_agent: string
  login_method: 'email' | 'google'
  is_suspicious: boolean
  created_at: string
}

export interface AuthTokens {
  access: string
  refresh: string
}

// ==============================================================================
// API RESPONSE
// ==============================================================================
export interface ApiResponse<T> {
  data: T
  message?: string
}

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface ApiError {
  detail?: string
  [key: string]: string | string[] | undefined
}

// ==============================================================================
// HEALTH CHECK
// ==============================================================================
export interface HealthStatus {
  status: 'ok' | 'degraded' | 'error'
  db: string
  redis: string
  celery: string
}

// ==============================================================================
// FILE UPLOAD
// ==============================================================================
export type FileVisibility = 'public' | 'link_only' | 'private'
export type FileType = 'pdf' | 'docx' | 'image' | 'other'

export interface UploadedFile {
  id: number
  original_name: string
  file_type: FileType
  size_bytes: number
  visibility: FileVisibility
  created_at: string
}

// ==============================================================================
// ĐỀ THI
// ==============================================================================
export type ExamStatus = 'draft' | 'processing' | 'review' | 'published'
export type QuestionType = 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank' | 'essay'
export type ConfidenceLevel = 'green' | 'yellow' | 'red'

export interface Question {
  id: number
  content: string
  question_type: QuestionType
  options: QuestionOption[]
  correct_options: number[]
  explanation: string | null
  confidence: ConfidenceLevel
  image_url: string | null
  order: number
}

export interface QuestionOption {
  id: number
  label: string    // A, B, C, D
  content: string
  image_url: string | null
}

export interface Exam {
  id: number
  title: string
  description: string
  subject: string
  grade: string
  question_count: number
  duration_minutes: number | null
  status: ExamStatus
  visibility: FileVisibility
  created_by: Pick<User, 'id' | 'display_name' | 'avatar_url'>
  created_at: string
  attempt_count: number
  average_score: number | null
}

// ==============================================================================
// LÀM BÀI (xem định nghĩa đầy đủ ở mục LÀM BÀI & CHẤM ĐIỂM bên dưới)
// ==============================================================================

// ==============================================================================
// NHẬP ĐỀ
// ==============================================================================
export type ImportStatus = 'pending' | 'processing' | 'completed' | 'failed'

export type FileClassification =
  | 'pending'
  | 'pdf_text'
  | 'docx'
  | 'pdf_scanned'
  | 'invalid'

export type ImportConfidenceLevel = 'high' | 'medium' | 'low'

export type AnswerSource =
  | 'inline_format'
  | 'answer_table'
  | 'answer_file'
  | 'solution'
  | 'none'

export interface ImportLog {
  id: number
  step: string
  level: 'info' | 'warning' | 'error'
  message: string
  created_at: string
}

export interface ParsedQuestionOption {
  id: number
  label: string
  content: string
  is_correct: boolean
  order_index: number
}

export interface ParsedQuestion {
  id: number
  order_index: number
  question_number: number | null
  content: string
  question_type: 'single_choice'
  correct_answer: string
  answer_source: AnswerSource
  explanation: string
  source_page: number | null
  confidence_score: number
  confidence_level: ImportConfidenceLevel
  confidence_reasons: string[]
  is_skipped: boolean
  options: ParsedQuestionOption[]
}

export interface ImportSession {
  id: string // UUID
  title: string
  subject: DocumentSubject
  grade: DocumentGrade
  year: number | null
  source_filename: string
  source_file_size: number
  file_classification: FileClassification
  status: ImportStatus
  progress_percent: number
  total_pages: number | null
  total_questions: number
  green_count: number
  yellow_count: number
  red_count: number
  error_message: string
  error_code?: string | null
  error_stage?: string | null
  retryable?: boolean
  published_exam: string | null
  created_at: string
  updated_at: string
}

export type ExamDifficulty = 'easy' | 'medium' | 'hard' | 'mixed'
export type ExamReviewStatus = 'none' | 'pending_review' | 'approved' | 'rejected'

export interface PublishedExam {
  id: string
  title: string
  description: string
  subject: DocumentSubject
  grade: DocumentGrade
  year: number | null
  difficulty: ExamDifficulty
  duration_minutes: number
  visibility: DocumentVisibility
  status: 'draft' | 'published'
  review_status?: ExamReviewStatus
  review_note?: string
  reviewed_at?: string | null
  shuffle_questions: boolean
  shuffle_options: boolean
  show_answer_immediately: boolean
  question_count: number
  attempt_count: number
  average_score: number | null
  current_version: number
  owner: DocumentOwner
  is_owner?: boolean
  created_at: string
  updated_at: string
}

export interface ImportSessionDetail extends ImportSession {
  answer_filename: string
  raw_metadata: {
    header_lines?: string[]
    warnings?: string[]
    duration_ms?: number
  }
  logs: ImportLog[]
  source_file_url: string | null
}

// ==============================================================================
// KHO TÀI LIỆU
// ==============================================================================
export type DocumentVisibility = 'public' | 'link_only' | 'private'

export type DocumentSubject =
  | 'math'
  | 'physics'
  | 'chemistry'
  | 'biology'
  | 'literature'
  | 'history'
  | 'geography'
  | 'english'
  | 'informatics'
  | 'other'

export type DocumentGrade =
  | 'grade_6'
  | 'grade_7'
  | 'grade_8'
  | 'grade_9'
  | 'grade_10'
  | 'grade_11'
  | 'grade_12'
  | 'university'
  | 'other'

export interface DocumentOwner {
  id: number
  display_name: string
  avatar_url: string | null
}

export interface Document {
  id: number
  title: string
  description: string
  subject: DocumentSubject
  grade: DocumentGrade
  visibility: DocumentVisibility
  original_filename: string
  file_size: number
  mime_type: string
  page_count: number | null
  thumbnail_path: string
  view_count: number
  download_count: number
  owner: DocumentOwner
  created_at: string
  updated_at: string
}

export interface DocumentDetail extends Document {
  sha256_hash: string
  view_url: string
  is_owner: boolean
}

export interface DocumentVersion {
  id: number
  version_number: number
  original_filename: string
  file_size: number
  change_note: string
  uploaded_by: DocumentOwner | null
  created_at: string
}

export interface DocumentUploadResult {
  isDuplicate: boolean
  detail?: string
  document: DocumentDetail
}

export interface DocumentDownloadResponse {
  download_url: string
  filename: string
  expires_in: number
}

export interface UploadProgress {
  loaded: number
  total: number
  percent: number
}

// ==============================================================================
// LÀM BÀI & CHẤM ĐIỂM
// ==============================================================================
export type AttemptMode = 'practice' | 'exam'
export type AttemptStatus = 'in_progress' | 'submitted' | 'expired'

export interface AttemptOption {
  id: number
  label: string
  content: string
  order_index: number
  original_order_index?: number
}

export interface AttemptQuestion {
  id: number
  display_index: number
  order_index: number
  content: string
  question_type: string
  options: AttemptOption[]
  selected_answer: string
  selected_payload?: Record<string, unknown>
  is_flagged: boolean
  is_correct: boolean | null
  correct_answer: string | null
  explanation: string | null
}

export interface AttemptExamSummary {
  id: string
  title: string
  subject: DocumentSubject
  grade: DocumentGrade
  duration_minutes: number
  shuffle_questions?: boolean
  shuffle_options?: boolean
  show_answer_immediately?: boolean
  attempt_count?: number
  average_score?: number | null
}

export interface AttemptSummary {
  id: string
  exam_id: string
  exam_title: string
  exam_subject: DocumentSubject
  exam_grade: DocumentGrade
  duration_minutes: number
  mode: AttemptMode
  status: AttemptStatus
  score: number | null
  correct_count: number
  wrong_count: number
  unanswered_count: number
  total_questions: number
  time_spent_seconds: number
  is_anomaly_fast: boolean
  started_at: string
  expires_at: string | null
  submitted_at: string | null
}

export interface AttemptDetail {
  id: string
  exam: AttemptExamSummary
  mode: AttemptMode
  status: AttemptStatus
  total_questions: number
  started_at: string
  expires_at: string | null
  submitted_at: string | null
  last_synced_at: string | null
  resumed?: boolean
  questions: AttemptQuestion[]
}

export interface AttemptAnswerSyncItem {
  question_id: number
  selected_answer: string
  selected_payload?: Record<string, unknown>
  is_flagged: boolean
}

export interface CheckQuestionResult {
  question_id: number
  selected_answer: string
  is_correct: boolean
  earned_points: number
  correct_answer: string
  explanation: string
}

export interface AttemptResultQuestion extends AttemptQuestion {
  earned_points: number
  is_correct: boolean
  correct_answer: string
  explanation: string
}

export interface AttemptResult {
  id: string
  exam: AttemptExamSummary
  mode: AttemptMode
  status: AttemptStatus
  score: number
  correct_count: number
  wrong_count: number
  unanswered_count: number
  total_questions: number
  time_spent_seconds: number
  is_anomaly_fast: boolean
  started_at: string
  expires_at: string | null
  submitted_at: string | null
  questions: AttemptResultQuestion[]
}

// ==============================================================================
// THƯ VIỆN ĐỀ & TÌM KIẾM (BƯỚC 7)
// ==============================================================================
export type ExamSortOption = 'newest' | 'popular' | 'top_rated' | 'relevance'

export interface ExamLibraryParams {
  owner?: number | string
  q?: string
  subject?: DocumentSubject | ''
  grade?: DocumentGrade | ''
  difficulty?: ExamDifficulty | ''
  year?: number | ''
  has_explanation?: boolean
  in_questions?: boolean
  sort?: ExamSortOption
  page?: number
  page_size?: number
}

export interface ExamSuggestion {
  id: string
  title: string
  subject: DocumentSubject
  grade: DocumentGrade
  question_count: number
}

// ==============================================================================
// KIỂM DUYỆT & BÁO CÁO VI PHẠM (BƯỚC 8)
// ==============================================================================
export type ReportTargetType = 'document' | 'exam' | 'question' | 'user'

export type ReportReason =
  | 'spam'
  | 'inappropriate'
  | 'copyright'
  | 'misleading'
  | 'harassment'
  | 'other'

export type ReportStatus = 'pending' | 'reviewing' | 'resolved' | 'dismissed'

export type WarningSeverity = 'warning' | 'restrict_publish' | 'temp_ban' | 'permanent_ban'

export interface ModerationReport {
  id: number
  target_type: ReportTargetType
  target_type_display: string
  target_id: string
  target_summary: string
  reason: ReportReason
  reason_display: string
  description: string
  status: ReportStatus
  status_display: string
  priority: number
  auto_hidden_triggered: boolean
  previous_visibility: string
  reporter_email: string
  resolved_by_email: string | null
  resolved_at: string | null
  resolution_note: string
  created_at: string
}

export interface ModerationStats {
  pending_exams: number
  oldest_report_at: string | null
  as_of: string
  finished_attempts: number
  in_progress_attempts: number
  pending_reports: number
  resolved_reports_7d: number
  auto_hidden_reports: number
  active_warnings: number
  total_users: number
  public_documents: number
  public_exams: number
  total_attempts: number
}

export interface AdminLogItem {
  id: number
  actor_email: string
  action: string
  target_type: string
  target_id: string
  target_repr: string
  details: Record<string, unknown>
  ip_address: string | null
  created_at: string
}

export interface AdminUserItem {
  id: number
  email: string
  username: string
  display_name: string
  role: UserRole
  is_email_verified: boolean
  is_active: boolean
  date_joined: string
  last_login: string | null
}

// ==============================================================================
// TRỢ LÝ AI (WAVE 1)
// ==============================================================================
export type AIExplanationSource = 'question_db' | 'cache' | 'ai'

export interface AIQuotaStatus {
  daily_limit: number
  used_today: number
  remaining: number
  is_email_verified: boolean
}

export interface AIExplainResponse {
  question_id: number
  explanation: string
  source: AIExplanationSource
  model: string
  cache_hit: boolean
  quota: AIQuotaStatus
}
