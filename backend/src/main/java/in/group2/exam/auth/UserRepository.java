package in.group2.exam.auth;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmailIgnoreCase(String email);

    Optional<User> findByPhone(String phone);

    Optional<User> findByEmailIgnoreCaseAndDeletedAtIsNull(String email);

    Optional<User> findByPhoneAndDeletedAtIsNull(String phone);

    Optional<User> findByIdAndDeletedAtIsNull(UUID id);

    @Query("select u from User u where u.deletedAt is null and (lower(u.email) = lower(:identifier) or u.phone = :identifier)")
    Optional<User> findByLogin(@Param("identifier") String identifier);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByPhone(String phone);

    long countByDeletedAtIsNull();

    long countByDeletedAtIsNullAndEnabledTrue();

    long countByCreatedAtAfterAndDeletedAtIsNull(Instant after);

    @Query("""
            select u from User u
            where u.deletedAt is null
              and (:q = '' or lower(u.fullName) like lower(concat('%', :q, '%'))
                   or lower(u.email) like lower(concat('%', :q, '%'))
                   or u.phone like concat('%', :q, '%'))
            order by u.createdAt desc
            """)
    Page<User> search(@Param("q") String q, Pageable pageable);

    @Query("select u from User u join u.roles r where r.name = 'STUDENT' and u.deletedAt is null and u.enabled = true")
    List<User> findAllActiveStudents();
}
