package in.group2.exam.catalog;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExaminationRepository extends JpaRepository<Examination, UUID> {
    Optional<Examination> findByCodeIgnoreCaseAndDeletedAtIsNull(String code);

    Optional<Examination> findByIdAndDeletedAtIsNull(UUID id);

    List<Examination> findByDeletedAtIsNullOrderByNameAsc();

    List<Examination> findByActiveTrueAndDeletedAtIsNullOrderByNameAsc();

    @Query("select count(e) from Examination e where e.deletedAt is null")
    long countActive();

    boolean existsByCodeIgnoreCase(String code);
}
