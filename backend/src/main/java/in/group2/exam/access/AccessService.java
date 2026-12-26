package in.group2.exam.access;

import in.group2.exam.catalog.Course;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.EntitlementSource;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AccessService {
    private final CourseEntitlementRepository entitlementRepository;

    public Optional<CourseEntitlement> find(UUID userId, UUID courseId) {
        return entitlementRepository.findByUserIdAndCourseId(userId, courseId);
    }

    public boolean hasAccess(UUID userId, UUID courseId) {
        return find(userId, courseId).map(e -> e.isUsableAt(Instant.now())).orElse(false);
    }

    public CourseEntitlement requireAccess(UUID userId, UUID courseId) {
        CourseEntitlement entitlement = find(userId, courseId)
                .filter(e -> e.isUsableAt(Instant.now()))
                .orElseThrow(() -> ApiException.forbidden("COURSE_ACCESS_REQUIRED", "You need active access to this course to continue. Purchase or renew the course to unlock it."));
        return entitlement;
    }

    public List<CourseEntitlement> listForUser(UUID userId) {
        return entitlementRepository.findByUserIdOrderByCreatedAtDesc(userId);
    }

    /**
     * Activates or extends access after a verified payment. Renewals extend from the current expiry.
     * A lifetime entitlement is never shortened by a later purchase.
     */
    @Transactional
    public CourseEntitlement grantFromPurchase(UUID userId, Course course, UUID purchaseId) {
        Instant now = Instant.now();
        CourseEntitlement entitlement = entitlementRepository.findByUserIdAndCourseId(userId, course.getId()).orElse(null);
        boolean existingUsable = entitlement != null && entitlement.isUsableAt(now);
        boolean existingLifetime = entitlement != null && entitlement.isActive() && entitlement.getRevokedAt() == null && entitlement.getExpiresAt() == null;
        if (entitlement == null) {
            entitlement = new CourseEntitlement();
            entitlement.setUserId(userId);
            entitlement.setCourseId(course.getId());
            entitlement.setCreatedAt(now);
        }
        Instant termStart = now;
        if (existingUsable && entitlement.getExpiresAt() != null && entitlement.getExpiresAt().isAfter(now)) {
            termStart = entitlement.getExpiresAt();
        }
        Instant expiry = (course.isLifetimeAccess() || existingLifetime) ? null : termStart.plus(Duration.ofDays(course.getAccessDays()));
        entitlement.setPurchaseId(purchaseId);
        entitlement.setSource(EntitlementSource.PURCHASE);
        entitlement.setStartsAt(existingUsable ? entitlement.getStartsAt() : now);
        entitlement.setExpiresAt(expiry);
        entitlement.setActive(true);
        entitlement.setRevokedAt(null);
        entitlement.setRevokedBy(null);
        entitlement.setNotes(existingUsable ? "Renewed after a verified payment" : "Activated after a verified payment");
        entitlement.setUpdatedAt(now);
        return entitlementRepository.save(entitlement);
    }

    @Transactional
    public CourseEntitlement grantByAdmin(UUID userId, Course course, Instant expiresAt, boolean lifetime, String notes, UUID actorId, EntitlementSource source) {
        Instant now = Instant.now();
        CourseEntitlement entitlement = entitlementRepository.findByUserIdAndCourseId(userId, course.getId()).orElse(null);
        if (entitlement == null) {
            entitlement = new CourseEntitlement();
            entitlement.setUserId(userId);
            entitlement.setCourseId(course.getId());
            entitlement.setCreatedAt(now);
        }
        Instant resolvedExpiry = lifetime ? null : (expiresAt != null ? expiresAt : now.plus(Duration.ofDays(course.getAccessDays())));
        if (resolvedExpiry != null && !resolvedExpiry.isAfter(now)) {
            throw ApiException.badRequest("INVALID_EXPIRY", "The access expiry must be in the future.");
        }
        entitlement.setSource(source == null ? EntitlementSource.ADMIN : source);
        entitlement.setStartsAt(now);
        entitlement.setExpiresAt(resolvedExpiry);
        entitlement.setActive(true);
        entitlement.setRevokedAt(null);
        entitlement.setRevokedBy(null);
        entitlement.setNotes(notes);
        entitlement.setUpdatedAt(now);
        return entitlementRepository.save(entitlement);
    }

    @Transactional
    public CourseEntitlement revoke(UUID userId, UUID courseId, UUID actorId, String note) {
        CourseEntitlement entitlement = entitlementRepository.findByUserIdAndCourseId(userId, courseId)
                .orElseThrow(() -> ApiException.notFound("ENTITLEMENT_NOT_FOUND", "This student has no entitlement for that course."));
        entitlement.setActive(false);
        entitlement.setRevokedAt(Instant.now());
        entitlement.setRevokedBy(actorId);
        if (note != null && !note.isBlank()) entitlement.setNotes(note);
        entitlement.setUpdatedAt(Instant.now());
        return entitlementRepository.save(entitlement);
    }
}
