package in.group2.exam.access;

import in.group2.exam.catalog.Course;
import in.group2.exam.common.ApiException;
import in.group2.exam.common.Enums.EntitlementSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccessServiceTest {

    @Mock
    private CourseEntitlementRepository entitlementRepository;

    @InjectMocks
    private AccessService accessService;

    private final UUID userId = UUID.randomUUID();

    private Course course(int accessDays, boolean lifetime) {
        Course c = new Course();
        c.setId(UUID.randomUUID());
        c.setAccessDays(accessDays);
        c.setLifetimeAccess(lifetime);
        return c;
    }

    private CourseEntitlement entitlement(Course course, Instant startsAt, Instant expiresAt) {
        CourseEntitlement e = new CourseEntitlement();
        e.setId(UUID.randomUUID());
        e.setUserId(userId);
        e.setCourseId(course.getId());
        e.setStartsAt(startsAt);
        e.setExpiresAt(expiresAt);
        e.setActive(true);
        e.setCreatedAt(Instant.now().minus(Duration.ofDays(200)));
        return e;
    }

    @Test
    void hasAccessIsTrueOnlyForAnActiveUnrevokedUnexpiredEntitlement() {
        Course c = course(180, false);
        Instant now = Instant.now();

        when(entitlementRepository.findByUserIdAndCourseId(userId, c.getId()))
                .thenReturn(Optional.of(entitlement(c, now.minus(Duration.ofDays(1)), now.plus(Duration.ofDays(10)))));
        assertTrue(accessService.hasAccess(userId, c.getId()));

        CourseEntitlement expired = entitlement(c, now.minus(Duration.ofDays(200)), now.minus(Duration.ofSeconds(1)));
        when(entitlementRepository.findByUserIdAndCourseId(userId, c.getId())).thenReturn(Optional.of(expired));
        assertFalse(accessService.hasAccess(userId, c.getId()));

        CourseEntitlement revoked = entitlement(c, now.minus(Duration.ofDays(1)), now.plus(Duration.ofDays(10)));
        revoked.setRevokedAt(now);
        when(entitlementRepository.findByUserIdAndCourseId(userId, c.getId())).thenReturn(Optional.of(revoked));
        assertFalse(accessService.hasAccess(userId, c.getId()));

        Course otherCourse = course(180, false);
        when(entitlementRepository.findByUserIdAndCourseId(userId, otherCourse.getId())).thenReturn(Optional.empty());
        assertFalse(accessService.hasAccess(userId, otherCourse.getId()), "access to one course must not unlock another course");
    }

    @Test
    void requireAccessThrowsCourseAccessRequiredWhenNoUsableEntitlementExists() {
        Course c = course(180, false);
        when(entitlementRepository.findByUserIdAndCourseId(userId, c.getId())).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class, () -> accessService.requireAccess(userId, c.getId()));
        assertEquals("COURSE_ACCESS_REQUIRED", ex.getCode());
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
    }

    @Test
    void grantFromPurchaseCreatesNewEntitlementForCourseDuration() {
        Course c = course(180, false);
        when(entitlementRepository.findByUserIdAndCourseId(userId, c.getId())).thenReturn(Optional.empty());
        when(entitlementRepository.save(any(CourseEntitlement.class))).thenAnswer(inv -> inv.getArgument(0));
        UUID purchaseId = UUID.randomUUID();

        Instant before = Instant.now();
        CourseEntitlement result = accessService.grantFromPurchase(userId, c, purchaseId);
        Instant after = Instant.now();

        assertEquals(userId, result.getUserId());
        assertEquals(c.getId(), result.getCourseId());
        assertEquals(purchaseId, result.getPurchaseId());
        assertEquals(EntitlementSource.PURCHASE, result.getSource());
        assertTrue(result.isActive());
        assertNotNull(result.getExpiresAt());
        assertTrue(!result.getExpiresAt().isBefore(before.plus(Duration.ofDays(180)))
                && !result.getExpiresAt().isAfter(after.plus(Duration.ofDays(180))));
        assertTrue(result.isUsableAt(after));
    }

    @Test
    void renewalExtendsFromCurrentExpiryAndKeepsOriginalStart() {
        Course c = course(180, false);
        Instant now = Instant.now();
        Instant originalStart = now.minus(Duration.ofDays(170));
        Instant currentExpiry = now.plus(Duration.ofDays(10));
        CourseEntitlement existing = entitlement(c, originalStart, currentExpiry);
        when(entitlementRepository.findByUserIdAndCourseId(userId, c.getId())).thenReturn(Optional.of(existing));
        when(entitlementRepository.save(any(CourseEntitlement.class))).thenAnswer(inv -> inv.getArgument(0));

        CourseEntitlement renewed = accessService.grantFromPurchase(userId, c, UUID.randomUUID());

        assertEquals(originalStart, renewed.getStartsAt());
        assertEquals(currentExpiry.plus(Duration.ofDays(180)), renewed.getExpiresAt());
        assertTrue(renewed.isActive());
    }

    @Test
    void lifetimeAccessIsNeverShortened() {
        Course lifetimeCourse = course(180, true);
        when(entitlementRepository.findByUserIdAndCourseId(userId, lifetimeCourse.getId())).thenReturn(Optional.empty());
        when(entitlementRepository.save(any(CourseEntitlement.class))).thenAnswer(inv -> inv.getArgument(0));
        CourseEntitlement life = accessService.grantFromPurchase(userId, lifetimeCourse, UUID.randomUUID());
        assertNull(life.getExpiresAt());
        assertTrue(life.isUsableAt(Instant.now().plus(Duration.ofDays(3650))));

        Course regularCourse = course(180, false);
        CourseEntitlement existingLifetime = entitlement(lifetimeCourse, Instant.now().minus(Duration.ofDays(30)), null);
        when(entitlementRepository.findByUserIdAndCourseId(userId, regularCourse.getId())).thenReturn(Optional.of(existingLifetime));
        CourseEntitlement afterPurchase = accessService.grantFromPurchase(userId, regularCourse, UUID.randomUUID());
        assertNull(afterPurchase.getExpiresAt());
    }

    @Test
    void revokeDisablesEntitlementWithAuditFields() {
        Course c = course(180, false);
        Instant now = Instant.now();
        CourseEntitlement existing = entitlement(c, now.minus(Duration.ofDays(1)), now.plus(Duration.ofDays(10)));
        UUID actorId = UUID.randomUUID();
        when(entitlementRepository.findByUserIdAndCourseId(userId, c.getId())).thenReturn(Optional.of(existing));
        when(entitlementRepository.save(any(CourseEntitlement.class))).thenAnswer(inv -> inv.getArgument(0));

        CourseEntitlement revoked = accessService.revoke(userId, c.getId(), actorId, "Chargeback");
        assertFalse(revoked.isActive());
        assertNotNull(revoked.getRevokedAt());
        assertEquals(actorId, revoked.getRevokedBy());
        assertEquals("Chargeback", revoked.getNotes());
        assertFalse(revoked.isUsableAt(Instant.now()));

        UUID otherCourse = UUID.randomUUID();
        when(entitlementRepository.findByUserIdAndCourseId(userId, otherCourse)).thenReturn(Optional.empty());
        ApiException ex = assertThrows(ApiException.class, () -> accessService.revoke(userId, otherCourse, actorId, null));
        assertEquals("ENTITLEMENT_NOT_FOUND", ex.getCode());
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }
}
