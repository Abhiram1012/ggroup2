export interface User {
  id: string
  fullName: string
  displayName: string
  email: string
  phone: string
  emailVerified: boolean
  phoneVerified: boolean
  enabled: boolean
  roles: string[]
  permissions: string[]
  admin: boolean
  createdAt: string
}

export interface AuthResponse {
  accessToken: string
  tokenType: string
  expiresIn: number
  user: User
  devMode: boolean
}

export interface RegisterResponse {
  message: string
  email: string
  phone: string
  devOtpEmail?: string
  devOtpSms?: string
  devMode: boolean
}

export interface OtpResponse {
  message: string
  devCode?: string
  devMode: boolean
}

export type SettingsMap = Record<string, string>

export interface ExamView {
  id: string
  code: string
  name: string
  description?: string
  active: boolean
}

export interface CourseCard {
  id: string
  examinationId: string
  examName: string
  examCode: string
  code: string
  slug: string
  name: string
  level: string
  summary?: string
  description?: string
  price: number
  originalPrice?: number
  currency: string
  accessDays: number
  lifetimeAccess: boolean
  purchaseEnabled: boolean
  published: boolean
  featured: boolean
  badge?: string
  highlights: string[]
  sortOrder: number
  subjectCount: number
  testCount: number
  createdAt: string
}

export type AdminCourse = CourseCard

export interface TopicView {
  id: string
  name: string
}

export interface SubjectView {
  id: string
  courseId: string
  name: string
  description?: string
  color?: string
  sortOrder: number
  topics: TopicView[]
  questionCount: number
}

export interface TestCard {
  id: string
  courseId: string
  testSeriesId?: string
  seriesTitle?: string
  title: string
  description?: string
  durationMinutes: number
  questionCount: number
  assignedQuestions: number
  marksPerCorrect: number
  negativeMarks: number
  randomizeQuestions: boolean
  randomizeOptions: boolean
  maxAttempts: number
  availableFrom?: string
  availableUntil?: string
  published: boolean
  attemptsUsed: number
  hasInProgressAttempt: boolean
  configuredQuestionCount?: number
  sectionTargets?: Record<string, number>
}

export interface CourseDetail {
  course: CourseCard
  exam: ExamView
  subjects: SubjectView[]
  tests: TestCard[]
}

export interface AnnouncementView {
  id: string
  title: string
  body: string
  publishedAt?: string
}

export interface Overview {
  settings: SettingsMap
  stats: { students: number; courses: number; mockTests: number; questions: number }
  courses: CourseCard[]
  exams: ExamView[]
  announcements: AnnouncementView[]
}

export interface MyCourse {
  id: string
  slug: string
  name: string
  examName: string
  level: string
  badge?: string
  summary?: string
  description?: string
  price: number
  currency: string
  accessDays: number
  lifetimeAccess: boolean
  highlights: string[]
  entitlementId: string
  startsAt: string
  expiresAt?: string
  lifetime: boolean
  usable: boolean
  expired: boolean
  revoked: boolean
  daysRemaining: number
  source: string
  totalTests: number
  completedTests: number
  inProgressTests: number
}

export interface AvailableCourse {
  course: CourseCard
  owned: boolean
  usable: boolean
  expired: boolean
  expiresAt?: string
}

export interface PendingTestView {
  testId: string
  courseId: string
  courseSlug: string
  courseName: string
  title: string
  description?: string
  durationMinutes: number
  questionCount: number
  attemptsUsed: number
  maxAttempts: number
  inProgress: boolean
  inProgressAttemptId?: string
  availableFrom?: string
  availableUntil?: string
  ready: boolean
}

export interface ResultSummary {
  attemptId: string
  mockTestId: string
  testTitle: string
  courseId: string
  courseName: string
  score: number
  maxMarks: number
  accuracy: number
  correct: number
  incorrect: number
  unanswered: number
  totalQuestions: number
  timeTakenSeconds: number
  submittedAt?: string
  status: string
  rank: number
  totalParticipants: number
}

export interface SubjectAccuracy {
  name: string
  total: number
  correct: number
  incorrect: number
  unanswered: number
  accuracy: number
  timeMs: number
}

export interface TopicAccuracy {
  name: string
  subject: string
  total: number
  correct: number
  incorrect: number
  unanswered: number
  accuracy: number
  timeMs: number
}

export interface LeaderboardRow {
  rank: number
  displayName: string
  score: number
  maxMarks: number
  accuracy: number
  timeTakenSeconds: number
  calculatedAt?: string
  me: boolean
}

export interface LeaderboardResponse {
  scope: string
  scopeId?: string
  scopeName: string
  period: string
  periodStart?: string
  generatedAt: string
  rules: string
  entries: LeaderboardRow[]
  myEntry?: LeaderboardRow
}

export interface DashboardStats {
  totalTests: number
  completedTests: number
  pendingTests: number
  inProgressTests: number
  totalAttempts: number
  bookmarkedQuestions: number
  averageAccuracy: number
  bestScorePercent: number
  studyTimeSeconds: number
  avgTimePerQuestionMs: number
}

export interface Dashboard {
  user: User
  myCourses: MyCourse[]
  availableCourses: AvailableCourse[]
  stats: DashboardStats
  pendingTests: PendingTestView[]
  recentResults: ResultSummary[]
  subjectAccuracy: SubjectAccuracy[]
  weakTopics: TopicAccuracy[]
  strongTopics: TopicAccuracy[]
  topLeaderboard: LeaderboardRow[]
  announcements: AnnouncementView[]
  unreadNotifications: number
  leaderboardEnabled: boolean
  serverTime: string
}

export interface CourseAccess {
  courseId: string
  hasAccess: boolean
  owned: boolean
  startsAt?: string
  expiresAt?: string
  lifetime: boolean
  expired: boolean
  revoked: boolean
  message: string
}

export interface CourseLearn {
  detail: CourseDetail
  access: CourseAccess
}

export interface BookmarkView {
  questionId: string
  questionText: string
  questionImageUrl?: string
  options: { key: string; text: string; imageUrl?: string }[]
  correctKeys: string[]
  explanation?: string
  subjectName: string
  topicName: string
  difficulty: string
  language: string
  sourceRef?: string
  bookmarkedAt: string
}

export interface PaymentQuote {
  courseId: string
  courseTitle: string
  baseAmount: number
  originalPrice?: number
  discountAmount: number
  finalAmount: number
  currency: string
  accessDays: number
  lifetimeAccess: boolean
  couponCode?: string
  couponDescription?: string
  renewal: boolean
  currentExpiry?: string
  canPurchase: boolean
  message?: string
}

export interface CheckoutResponse {
  purchaseId: string
  provider: string
  providerOrderId: string
  gatewayKeyId?: string
  amount: number
  currency: string
  courseTitle: string
  status: string
  devMode: boolean
}

export interface Purchase {
  id: string
  courseId: string
  courseTitle: string
  courseSlug: string
  studentName: string
  studentEmail: string
  baseAmount: number
  discountAmount: number
  finalAmount: number
  currency: string
  status: string
  provider: string
  providerOrderId?: string
  providerPaymentId?: string
  couponCode?: string
  renewal: boolean
  createdAt: string
  paidAt?: string
  refundedAt?: string
  accessStartsAt?: string
  accessExpiresAt?: string
  accessLifetime: boolean
  accessActive: boolean
}

export interface OptionView {
  key: string
  text: string
  imageUrl?: string
}

export interface AttemptQuestion {
  questionId: string
  order: number
  questionText: string
  translatedQuestionText?: string
  questionImageUrl?: string
  options: OptionView[]
  translatedOptions?: OptionView[]
  marks: number
  negativeMarks: number
  subjectName: string
  topicName: string
  difficulty: string
  language: string
  sourceRef?: string
  selectedOptionKey?: string
  status: 'NOT_VISITED' | 'NOT_ANSWERED' | 'ANSWERED' | 'MARKED' | 'ANSWERED_MARKED'
  markedForReview: boolean
  timeSpentMs: number
  visitCount: number
}

export interface AttemptCounts {
  notVisited: number
  notAnswered: number
  answered: number
  marked: number
  answeredMarked: number
  total: number
}

export interface AttemptState {
  attemptId: string
  mockTestId: string
  courseId: string
  testTitle: string
  courseName: string
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'AUTO_SUBMITTED'
  startedAt: string
  deadlineAt: string
  submittedAt?: string
  serverTime: string
  remainingSeconds: number
  durationMinutes: number
  totalQuestions: number
  maxMarks: number
  counts: AttemptCounts
  submitted: boolean
  questions: AttemptQuestion[]
}

export interface AnswerSaveResponse {
  questionId: string
  selectedOptionKey?: string
  status: AttemptQuestion['status']
  markedForReview: boolean
  timeSpentMs: number
  visitCount: number
  serverTime: string
  remainingSeconds: number
  expired: boolean
  attemptStatus: string
}

export interface ReviewQuestion {
  order: number
  questionId: string
  questionText: string
  questionImageUrl?: string
  options: OptionView[]
  selectedOptionKey?: string
  correctKeys: string[]
  status: 'CORRECT' | 'INCORRECT' | 'UNANSWERED'
  marksAwarded: number
  marks: number
  negativeMarks: number
  timeSpentMs: number
  visitCount: number
  markedForReview: boolean
  explanation?: string
  subjectName: string
  topicName: string
  difficulty: string
  language: string
  sourceRef?: string
}

export interface ResultView {
  attemptId: string
  mockTestId: string
  testTitle: string
  courseId: string
  courseName: string
  status: string
  startedAt: string
  submittedAt: string
  totalQuestions: number
  attempted: number
  correct: number
  incorrect: number
  unanswered: number
  totalMarks: number
  negativeMarks: number
  score: number
  maxMarks: number
  accuracy: number
  timeTakenSeconds: number
  avgTimePerQuestionMs: number
  subjectBreakdown: Record<string, { total: number; correct: number; incorrect: number; unanswered: number; accuracy: number; timeMs: number; marksScored?: number }>
  topicBreakdown: Record<string, { total: number; correct: number; incorrect: number; unanswered: number; accuracy: number; timeMs: number }>
  timeBreakdown: {
    correctMs: number
    incorrectMs: number
    unansweredMs: number
    fastestMs: number
    slowestMs: number
    fastestQuestionId?: string
    slowestQuestionId?: string
    fastestOrder?: number
    slowestOrder?: number
    perQuestion?: { questionId: string; order: number; timeMs: number; outcome: string }[]
  }
  rank: number
  totalParticipants: number
  percentile: number
  questions: ReviewQuestion[]
}

export interface ExplanationView {
  id: string
  questionId: string
  language: string
  body: string
  provider?: string
  model?: string
  aiGenerated: boolean
  kind: string
  status: string
  cached: boolean
  createdAt: string
  updatedAt: string
}

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface TutorResponse {
  reply: string
  provider?: string
  model?: string
  aiGenerated: boolean
  fallback: boolean
  suggestions: string[]
}

export interface NotificationItem {
  id: string
  userId: string
  title: string
  message: string
  type: string
  link?: string
  readAt?: string
  createdAt: string
}

export interface NotificationList {
  items: NotificationItem[]
  unread: number
}

export interface SupportTicket {
  id: string
  ticketNumber?: number
  userId?: string
  subject: string
  category: string
  message: string
  status: string
  priority: string
  adminResponse?: string
  createdAt: string
  updatedAt: string
}

export interface RevenuePoint { month: string; revenue: number; purchases: number }
export interface CourseSale { courseId: string; courseName: string; purchases: number; revenue: number }

export interface AdminAuditLog {
  id: number
  actorId?: string
  actorEmail?: string
  action: string
  entityType: string
  entityId?: string
  details?: Record<string, unknown>
  ipAddress?: string
  createdAt: string
}

export interface AdminDashboard {
  totalUsers: number
  activeUsers: number
  paidUsers: number
  newUsersThisMonth: number
  coursePurchases: number
  paidPurchases: number
  totalRevenue: number
  revenueThisMonth: number
  examinations: number
  courses: number
  mockTests: number
  publishedMockTests: number
  questions: number
  approvedQuestions: number
  testsTaken: number
  testsTakenThisMonth: number
  aiExplanations: number
  openTickets: number
  pendingRefundReports: number
  recentTransactions: Purchase[]
  revenueByMonth: RevenuePoint[]
  salesByCourse: CourseSale[]
  recentAudit: AdminAuditLog[]
}

export interface OptionInput { key: string; text: string; imageUrl?: string; correct: boolean }

export interface AdminQuestion {
  id: string
  questionGroupId: string
  subjectId: string
  subjectName: string
  courseId?: string
  courseName?: string
  examinationId?: string
  examName?: string
  topicId?: string
  topicName?: string
  language: string
  questionText: string
  translatedQuestionText?: string
  questionImageUrl?: string
  difficulty: 'EASY' | 'MEDIUM' | 'HARD'
  marks: number
  negativeMarks: number
  sourceRef?: string
  explanation?: string
  status: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'ARCHIVED'
  currentVersion: number
  contentHash?: string
  options: OptionInput[]
  createdAt: string
  updatedAt: string
  duplicateHashExists: boolean
}

export interface Coupon {
  id: string
  code: string
  description?: string
  discountType: 'PERCENT' | 'FIXED'
  discountValue: number
  maxDiscount?: number
  courseId?: string
  courseName?: string
  maxUses: number
  usedCount: number
  remainingUses?: number
  perUserLimit: number
  validFrom: string
  validUntil?: string
  active: boolean
  createdAt: string
}

export interface QuestionVersionView {
  id: number
  versionNo: number
  changedBy?: string
  changedByName?: string
  createdAt: string
  snapshot: {
    questionText?: string
    options?: { key: string; text: string; correct?: boolean }[]
    difficulty?: string
    language?: string
    explanation?: string
    subjectId?: string
    topicId?: string
    [key: string]: unknown
  }
}

export interface QuestionIssue {
  id: string
  referenceId: string
  userId: string
  studentName: string
  studentEmail: string
  courseId?: string
  courseName?: string
  attemptId?: string
  mockTestId?: string
  mockTestTitle?: string
  mockTestNumber: string
  questionId: string
  questionRef: string
  questionText?: string
  issueCategory: string
  description: string
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'REJECTED'
  resolutionNote?: string
  resolvedAt?: string
  resolvedBy?: string
  createdAt: string
  updatedAt: string
}

export interface AdminUser {
  user: User
  locked: boolean
  lockedUntil?: string
  lastLoginAt?: string
  purchaseCount: number
  entitlementCount: number
}

export interface Entitlement {
  id: string
  userId: string
  courseId: string
  courseName: string
  source: string
  startsAt: string
  expiresAt?: string
  active: boolean
  revokedAt?: string
  notes?: string
  usable: boolean
}

export interface AdminUserDetail {
  account: AdminUser
  entitlements: Entitlement[]
  purchases: Purchase[]
  results: ResultSummary[]
}

export interface ImportRow {
  rowNumber: string
  language: string
  questionText: string
  translatedQuestionText?: string
  questionImageUrl: string
  optionA: string
  optionB: string
  optionC: string
  optionD: string
  optionE: string
  optionF: string
  translatedOptionA?: string
  translatedOptionB?: string
  translatedOptionC?: string
  translatedOptionD?: string
  translatedOptionE?: string
  translatedOptionF?: string
  correctOption: string
  difficulty: string
  marks: string
  negativeMarks: string
  explanation: string
  translatedExplanation?: string
  sourceRef: string
  topic: string
  section?: string
  subjectId?: string
  valid: boolean
  duplicate: boolean
  errors: string[]
  contentHash?: string
}

export interface ImportReportRow {
  rowNumber: string
  valid: boolean
  duplicate: boolean
  errors: string[]
  status: 'OK' | 'ERROR' | 'DUPLICATE'
}

export interface ImportSectionSummary {
  subjectId: string
  name: string
  required: number | null
  uploaded: number
  difference: number
  status: 'COMPLETE' | 'INSUFFICIENT' | 'EXCESS' | 'COUNTED'
}

export interface ImportBatch {
  id: string
  fileName: string
  status: 'PREVIEW' | 'COMMITTED' | 'DISCARDED'
  courseId?: string
  subjectId?: string
  topicId?: string
  mockTestId?: string
  totalRows: number
  validRows: number
  errorRows: number
  duplicateRows: number
  rows: ImportRow[]
  report: ImportReportRow[]
  sectionSummary?: ImportSectionSummary[]
  sectionValid?: boolean
  createdAt: string
  committedAt?: string
}

export type QuestionImageStatus = 'PENDING' | 'LINKED' | 'ERROR'

export interface QuestionImage {
  id: string
  questionId: string
  imageUrl: string
  originalName?: string
  contentType?: string
  sizeBytes: number
  associationStatus: QuestionImageStatus
  errorMessage?: string
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface QuestionImagePage {
  items: QuestionImage[]
  total: number
  page: number
  size: number
  totalPages: number
  linkedCount: number
  pendingCount: number
  errorCount: number
}

export interface PdfUploadResult {
  fileId: string
  fileName: string
  sizeBytes: number
  extractedText: string
  extractedCharacters: number
  message: string
}

export interface ExplanationAdminView {
  id: string
  questionId: string
  questionText: string
  language: string
  body: string
  provider?: string
  model?: string
  aiGenerated: boolean
  kind: string
  status: string
  reviewedBy?: string
  reviewedAt?: string
  createdAt: string
  updatedAt: string
}

export interface ExplanationReport {
  id: string
  explanationId: string
  questionId?: string
  questionText: string
  reason: string
  status: string
  resolutionNote?: string
  createdAt: string
}

export interface AiUsageLog {
  id: number
  userId?: string
  feature: string
  provider: string
  model?: string
  language?: string
  promptTokens: number
  completionTokens: number
  estimatedCostUsd: number
  success: boolean
  errorMessage?: string
  latencyMs: number
  createdAt: string
}

export interface AiUsageSummary {
  requestsLast24h: number
  requestsThisMonth: number
  totalRequests: number
  estimatedCostThisMonth: number
  promptTokensThisMonth: number
  completionTokensThisMonth: number
  recent: AiUsageLog[]
}

export interface PlatformSetting {
  key: string
  value: string
  category: string
  description?: string
  publicSetting: boolean
  updatedAt: string
}

export interface ContactMessage {
  id: string
  name: string
  email: string
  phone?: string
  subject?: string
  message: string
  status: string
  createdAt: string
}

export interface AnnouncementAdmin {
  id: string
  title: string
  body: string
  audienceType: 'ALL' | 'COURSE' | 'USERS'
  courseId?: string
  courseName?: string
  userIds?: string[]
  active: boolean
  publishedAt?: string
  createdAt: string
}

export interface Paged<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}
