package in.group2.exam.analytics;

import in.group2.exam.catalog.CatalogService;
import in.group2.exam.catalog.CourseRepository;
import in.group2.exam.catalog.ExaminationRepository;
import in.group2.exam.catalog.MockTestRepository;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.AttemptStatus;
import in.group2.exam.exam.TestAttempt;
import in.group2.exam.exam.TestAttemptRepository;
import in.group2.exam.exam.TestResultRepository;
import in.group2.exam.student.StudentDtos.LeaderboardResponse;
import in.group2.exam.student.StudentDtos.LeaderboardRow;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;

@Service
@RequiredArgsConstructor
public class LeaderboardService {
    private final JdbcTemplate jdbc;
    private final CatalogService catalogService;
    private final ExaminationRepository examinationRepository;
    private final CourseRepository courseRepository;
    private final MockTestRepository mockTestRepository;

    public LeaderboardResponse leaderboard(UUID userId, String scope, UUID scopeId, String period, int limit) {
        if (!"true".equalsIgnoreCase(catalogService.setting("leaderboard.enabled", "true"))) {
            throw ApiException.forbidden("LEADERBOARD_DISABLED", "Leaderboards are currently turned off.");
        }
        String scopeType = scope == null ? "OVERALL" : scope.trim().toUpperCase();
        if (!List.of("OVERALL", "EXAM", "COURSE", "TEST").contains(scopeType)) {
            throw ApiException.badRequest("INVALID_SCOPE", "Scope must be OVERALL, EXAM, COURSE or TEST.");
        }
        String periodType = period == null ? "ALL" : period.trim().toUpperCase();
        if (!List.of("ALL", "WEEKLY", "MONTHLY").contains(periodType)) {
            throw ApiException.badRequest("INVALID_PERIOD", "Period must be ALL, WEEKLY or MONTHLY.");
        }
        String scopeName = "All students";
        UUID resolvedScopeId = null;
        if (!"OVERALL".equals(scopeType)) {
            if (scopeId == null) throw ApiException.badRequest("SCOPE_ID_REQUIRED", "Choose a scope to view this leaderboard.");
            resolvedScopeId = scopeId;
            scopeName = switch (scopeType) {
                case "EXAM" -> examinationRepository.findByIdAndDeletedAtIsNull(scopeId).map(e -> e.getName())
                        .orElseThrow(() -> ApiException.notFound("SCOPE_NOT_FOUND", "Examination not found."));
                case "COURSE" -> courseRepository.findByIdAndDeletedAtIsNull(scopeId).map(c -> c.getName())
                        .orElseThrow(() -> ApiException.notFound("SCOPE_NOT_FOUND", "Course not found."));
                case "TEST" -> mockTestRepository.findByIdAndDeletedAtIsNull(scopeId).map(t -> t.getTitle())
                        .orElseThrow(() -> ApiException.notFound("SCOPE_NOT_FOUND", "Mock test not found."));
                default -> "All students";
            };
        }
        Instant periodStart = periodStart(periodType);
        int safeLimit = Math.max(1, Math.min(limit, 100));

        StringBuilder sql = new StringBuilder("""
                WITH filtered AS (
                  SELECT tr.user_id, u.display_name, tr.attempt_id, tr.mock_test_id, tr.course_id, tr.score,
                         tr.max_marks, tr.accuracy, tr.time_taken_seconds, tr.calculated_at
                  FROM test_results tr
                  JOIN users u ON u.id = tr.user_id
                  JOIN courses c ON c.id = tr.course_id
                  WHERE u.deleted_at IS NULL AND u.enabled = TRUE AND tr.total_questions > 0
                """);
        List<Object> params = new ArrayList<>();
        if ("EXAM".equals(scopeType)) {
            sql.append(" AND c.examination_id = ?");
            params.add(resolvedScopeId);
        } else if ("COURSE".equals(scopeType)) {
            sql.append(" AND tr.course_id = ?");
            params.add(resolvedScopeId);
        } else if ("TEST".equals(scopeType)) {
            sql.append(" AND tr.mock_test_id = ?");
            params.add(resolvedScopeId);
        }
        if (periodStart != null) {
            sql.append(" AND tr.calculated_at >= ?");
            params.add(Timestamp.from(periodStart));
        }
        sql.append("""
                ), best AS (
                  SELECT DISTINCT ON (user_id) *
                  FROM filtered
                  ORDER BY user_id, score DESC, accuracy DESC, time_taken_seconds ASC, calculated_at ASC
                )
                SELECT * FROM best
                ORDER BY score DESC, accuracy DESC, time_taken_seconds ASC, calculated_at ASC
                LIMIT 5000
                """);
        List<Map<String, Object>> rows = jdbc.queryForList(sql.toString(), params.toArray());
        List<LeaderboardRow> all = new ArrayList<>();
        int rank = 0;
        for (Map<String, Object> row : rows) {
            rank++;
            UUID rowUser = (UUID) row.get("user_id");
            Timestamp ts = (Timestamp) row.get("calculated_at");
            all.add(new LeaderboardRow(rank, String.valueOf(row.get("display_name")),
                    (BigDecimal) row.get("score"), (BigDecimal) row.get("max_marks"), (BigDecimal) row.get("accuracy"),
                    ((Number) row.get("time_taken_seconds")).intValue(), ts == null ? null : ts.toInstant(), rowUser.equals(userId)));
        }
        LeaderboardRow mine = all.stream().filter(LeaderboardRow::me).findFirst().orElse(null);
        List<LeaderboardRow> entries = all.stream().limit(safeLimit).toList();
        String rules = "Ranked by highest score, then higher accuracy, then lower time taken, then earliest submission. Each student appears once with their best eligible result.";
        return new LeaderboardResponse(scopeType, resolvedScopeId, scopeName, periodType, periodStart, Instant.now(), rules, entries, mine);
    }

    private Instant periodStart(String periodType) {
        ZoneOffset utc = ZoneOffset.UTC;
        LocalDate today = LocalDate.now(utc);
        return switch (periodType) {
            case "WEEKLY" -> today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).atStartOfDay(utc).toInstant();
            case "MONTHLY" -> today.withDayOfMonth(1).atStartOfDay(utc).toInstant();
            default -> null;
        };
    }
}
