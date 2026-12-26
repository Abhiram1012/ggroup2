package in.group2.exam.payment;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PurchaseRepository extends JpaRepository<Purchase, UUID> {
    List<Purchase> findByUserIdOrderByCreatedAtDesc(UUID userId);

    Optional<Purchase> findByIdAndUserId(UUID id, UUID userId);

    Optional<Purchase> findByProviderOrderId(String providerOrderId);

    List<Purchase> findByStatusOrderByCreatedAtDesc(in.group2.exam.common.Enums.PurchaseStatus status);

    List<Purchase> findAllByOrderByCreatedAtDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Purchase p where p.id = :id")
    Optional<Purchase> findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Purchase p where p.providerOrderId = :orderId")
    Optional<Purchase> findByProviderOrderIdForUpdate(@Param("orderId") String orderId);

    List<Purchase> findByStatusAndCreatedAtBefore(in.group2.exam.common.Enums.PurchaseStatus status, java.time.Instant cutoff);

    Optional<Purchase> findByProviderPaymentId(String providerPaymentId);
}
