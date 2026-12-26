package in.group2.exam.auth;

import in.group2.exam.common.Enums.VerificationPurpose;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface VerificationCodeRepository extends JpaRepository<VerificationCode, UUID> {
    Optional<VerificationCode> findTopByUserIdAndPurposeAndChannelOrderByCreatedAtDesc(UUID userId, VerificationPurpose purpose, in.group2.exam.common.Enums.VerificationChannel channel);

    Optional<VerificationCode> findTopByUserIdAndPurposeOrderByCreatedAtDesc(UUID userId, VerificationPurpose purpose);

    long countByUserIdAndPurposeAndCreatedAtAfter(UUID userId, VerificationPurpose purpose, java.time.Instant after);
}
