package in.group2.exam.admin;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PlatformSettingRepository extends JpaRepository<PlatformSetting, String> {
    List<PlatformSetting> findByPublicSettingTrueOrderByKeyAsc();

    List<PlatformSetting> findAllByOrderByCategoryAscKeyAsc();
}
