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
// LÀM BÀI
// ==============================================================================
export type AttemptMode = 'practice' | 'test' | 'review_wrong'
export type AttemptStatus = 'in_progress' | 'submitted' | 'timed_out'

export interface Attempt {
  id: number
  exam_id: number
  exam_version: number
  mode: AttemptMode
  status: AttemptStatus
  started_at: string
  submitted_at: string | null
  time_spent_seconds: number | null
  score: number | null
  total_questions: number
  correct_count: number | null
}

export interface AttemptAnswer {
  question_id: number
  selected_options: number[]
  fill_answer: string | null
  is_marked_review: boolean
  answered_at: string | null
}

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
  published_exam: string | null
  created_at: string
  updated_at: string
}

export type ExamDifficulty = 'easy' | 'medium' | 'hard' | 'mixed'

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
