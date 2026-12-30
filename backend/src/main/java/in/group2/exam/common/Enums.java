package in.group2.exam.common;

public final class Enums {
    private Enums() {
    }

    public enum VerificationChannel { EMAIL, SMS }

    public enum VerificationPurpose { REGISTRATION, PASSWORD_RESET, LOGIN }

    public enum QuestionStatus { DRAFT, PENDING_REVIEW, APPROVED, ARCHIVED }

    public enum Difficulty { EASY, MEDIUM, HARD }

    public enum AttemptStatus { IN_PROGRESS, SUBMITTED, AUTO_SUBMITTED }

    public enum AnswerStatus { NOT_VISITED, NOT_ANSWERED, ANSWERED, MARKED, ANSWERED_MARKED }

    public enum PurchaseStatus { PENDING, PAID, FAILED, REFUNDED, CANCELLED }

    public enum EntitlementSource { PURCHASE, ADMIN, COMPLIMENTARY }

    public enum ExplanationKind { OFFICIAL, AI, ADMIN }

    public enum ReviewStatus { DRAFT, APPROVED, REJECTED }

    public enum DiscountType { PERCENT, FIXED }

    public enum ImportStatus { PREVIEW, COMMITTED, DISCARDED }

    public enum TicketStatus { OPEN, IN_PROGRESS, RESOLVED, CLOSED }

    public enum AudienceType { ALL, COURSE, USERS }

    public enum TimeEvent { VIEW, HEARTBEAT, SWITCH, ANSWER, CLEAR, MARK }

    public enum IssueStatus { OPEN, UNDER_REVIEW, RESOLVED, REJECTED }

    public enum IssueCategory { INCORRECT_QUESTION, INCORRECT_ANSWER, INCORRECT_EXPLANATION, MISSING_OPTION, DUPLICATE_QUESTION, SUBJECT_TOPIC_MISMATCH, OTHER }
}
