package in.group2.exam.payment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface CouponRedemptionRepository extends JpaRepository<CouponRedemption, Long> {
    long countByCouponIdAndUserId(UUID couponId, UUID userId);

    void deleteByPurchaseId(UUID purchaseId);
}
