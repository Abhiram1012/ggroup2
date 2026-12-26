package in.group2.exam.payment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, UUID> {
    boolean existsByIdempotencyKey(String idempotencyKey);

    List<PaymentTransaction> findByPurchaseIdOrderByCreatedAtDesc(UUID purchaseId);
}
