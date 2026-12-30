package in.group2.exam.admin;

import in.group2.exam.common.ApiException;
import in.group2.exam.config.AppProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.UUID;

/**
 * Stores uploads on the local filesystem (development) or any S3-compatible bucket.
 * Database rows in uploaded_files keep a provider-independent storage key.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class StorageService {
    private final AppProperties properties;
    private final UploadedFileRepository uploadedFileRepository;

    private boolean useS3() {
        return "s3".equalsIgnoreCase(properties.getStorage().getProvider());
    }

    private Path localBase() {
        return Path.of(properties.getStorage().getLocalDir()).toAbsolutePath().normalize();
    }

    private S3Client s3() {
        var builder = S3Client.builder()
                .region(Region.of(properties.getStorage().getS3Region()))
                .credentialsProvider(DefaultCredentialsProvider.create())
                .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build());
        if (properties.getStorage().getS3Endpoint() != null && !properties.getStorage().getS3Endpoint().isBlank()) {
            builder.endpointOverride(URI.create(properties.getStorage().getS3Endpoint()));
        }
        return builder.build();
    }

    public UploadedFile store(UUID userId, String purpose, String originalName, String contentType, byte[] bytes) {
        if (bytes == null || bytes.length == 0) throw ApiException.badRequest("EMPTY_FILE", "The uploaded file is empty.");
        String ext = "";
        int dot = originalName.lastIndexOf('.');
        if (dot >= 0) ext = originalName.substring(dot).toLowerCase().replaceAll("[^.a-z0-9]", "");
        String key = userId + "/" + purpose.toLowerCase() + "/" + UUID.randomUUID() + ext;
        UploadedFile record = new UploadedFile();
        record.setUserId(userId);
        record.setPurpose(purpose);
        record.setOriginalName(originalName.length() > 250 ? originalName.substring(originalName.length() - 250) : originalName);
        record.setContentType(contentType);
        record.setSizeBytes(bytes.length);
        record.setStorageKey(key);
        record.setCreatedAt(Instant.now());
        if (useS3()) {
            String bucket = properties.getStorage().getS3Bucket();
            if (bucket == null || bucket.isBlank()) throw ApiException.badRequest("STORAGE_NOT_CONFIGURED", "S3_BUCKET is not configured.");
            try (S3Client client = s3()) {
                client.putObject(PutObjectRequest.builder().bucket(bucket).key(key).contentType(contentType == null ? "application/octet-stream" : contentType).build(),
                        RequestBody.fromBytes(bytes));
            } catch (Exception ex) {
                log.error("S3 upload failed: {}", ex.getMessage());
                throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, "STORAGE_ERROR", "The file could not be stored. Please try again.");
            }
            record.setStorageProvider("S3");
        } else {
            try {
                Path base = localBase();
                Path target = base.resolve(key).normalize();
                if (!target.startsWith(base)) throw new IllegalArgumentException("Invalid storage path");
                Files.createDirectories(target.getParent());
                Files.write(target, bytes);
            } catch (Exception ex) {
                log.error("Local file storage failed: {}", ex.getMessage());
                throw new ApiException(org.springframework.http.HttpStatus.INTERNAL_SERVER_ERROR, "STORAGE_ERROR", "The file could not be stored. Please try again.");
            }
            record.setStorageProvider("LOCAL");
        }
        return uploadedFileRepository.save(record);
    }

    public byte[] load(UploadedFile file) {
        if ("S3".equalsIgnoreCase(file.getStorageProvider())) {
            String bucket = properties.getStorage().getS3Bucket();
            try (S3Client client = s3()) {
                return client.getObjectAsBytes(GetObjectRequest.builder().bucket(bucket).key(file.getStorageKey()).build()).asByteArray();
            } catch (Exception ex) {
                log.error("S3 download failed: {}", ex.getMessage());
                throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, "STORAGE_ERROR", "The file could not be loaded.");
            }
        }
        try {
            Path base = localBase();
            Path target = base.resolve(file.getStorageKey()).normalize();
            if (!target.startsWith(base)) throw new IllegalArgumentException("Invalid storage path");
            return Files.readAllBytes(target);
        } catch (Exception ex) {
            log.error("Local file read failed: {}", ex.getMessage());
            throw new ApiException(org.springframework.http.HttpStatus.NOT_FOUND, "FILE_NOT_FOUND", "The stored file could not be found.");
        }
    }
}
