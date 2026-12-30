package in.group2.exam.payment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;
import java.util.Collection;

public interface CouponRedemptionRepository extends JpaRepository<CouponRedemption, Long> {
    long countByCouponIdAndUserId(UUID couponId, UUID userId);

    long countByCouponId(UUID couponId);

    boolean existsByPurchaseIdIn(Collection<UUID> purchaseIds);

    void deleteByPurchaseId(UUID purchaseId);
}
