package com.mdzvtt.shmap.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.startsWith;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.Instant;

import javax.imageio.ImageIO;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import com.mdzvtt.shmap.support.IntegrationTest;
import com.mdzvtt.shmap.support.TestUser;

import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.HeadObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;

class AvatarIT extends IntegrationTest {

    static byte[] image(String format, int width, int height) throws Exception {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        image.setRGB(0, 0, 0xff0000);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        assertThat(ImageIO.write(image, format, out)).isTrue();
        return out.toByteArray();
    }

    private String uploadKey(TestUser user, String contentType, long length) throws Exception {
        return read(post(user, "/api/v1/users/me/avatar/upload-url",
                json("contentType", contentType, "contentLength", length))
                .andExpect(status().isOk()), "$.key");
    }

    private void storedUpload(String key, String contentType, byte[] content) {
        when(s3Client.headObject(argThat((HeadObjectRequest r) -> r != null && key.equals(r.key()))))
                .thenReturn(HeadObjectResponse.builder().contentLength((long) content.length)
                        .contentType(contentType).build());
        when(s3Client.getObjectAsBytes(argThat((GetObjectRequest r) -> r != null && key.equals(r.key()))))
                .thenReturn(ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), content));
    }

    @Nested
    class UploadUrl {

        @Test
        void returnsAPresignedUrlForAKeyUnderTheUsersUploadFolder() throws Exception {
            TestUser user = register();

            post(user, "/api/v1/users/me/avatar/upload-url", json("contentType", "image/png", "contentLength", 1000))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.key").value(matchesPattern(
                            "uploads/avatars/" + user.id() + "/[0-9a-f-]{36}\\.png")))
                    .andExpect(jsonPath("$.uploadUrl").value(startsWith("http://localhost:1/test-bucket/uploads/")))
                    .andExpect(jsonPath("$.expiresAt").isNotEmpty());
        }

        @Test
        void picksTheExtensionFromTheContentType() throws Exception {
            TestUser user = register();

            assertThat(uploadKey(user, "image/jpeg", 10)).endsWith(".jpg");
            assertThat(uploadKey(user, "image/webp", 10)).endsWith(".webp");
        }

        @Test
        void expiresAfterFiveMinutes() throws Exception {
            TestUser user = register();

            String expiresAt = read(post(user, "/api/v1/users/me/avatar/upload-url",
                    json("contentType", "image/png", "contentLength", 1)), "$.expiresAt");

            assertThat(Instant.parse(expiresAt)).isBetween(Instant.now().plusSeconds(240),
                    Instant.now().plusSeconds(301));
        }

        @Test
        void rejectsOtherTypes() throws Exception {
            TestUser user = register();

            for (String type : new String[] { "image/gif", "image/svg+xml", "text/html", "IMAGE/PNG" }) {
                post(user, "/api/v1/users/me/avatar/upload-url", json("contentType", type, "contentLength", 10))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.code").value("INVALID_AVATAR"))
                        .andExpect(jsonPath("$.fieldErrors.avatar").value("Avatar must be a JPEG, PNG or WebP image"));
            }
        }

        @Test
        void rejectsFilesOverFiveMegabytes() throws Exception {
            TestUser user = register();

            post(user, "/api/v1/users/me/avatar/upload-url",
                    json("contentType", "image/png", "contentLength", 5 * 1024 * 1024 + 1))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Avatar must be at most 5 MB"));
            post(user, "/api/v1/users/me/avatar/upload-url",
                    json("contentType", "image/png", "contentLength", 5 * 1024 * 1024))
                    .andExpect(status().isOk());
        }

        @Test
        void validatesTheBody() throws Exception {
            TestUser user = register();

            post(user, "/api/v1/users/me/avatar/upload-url", json("contentType", "", "contentLength", 0))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.contentType").value("Content type is required"))
                    .andExpect(jsonPath("$.fieldErrors.contentLength").value("Content length must be positive"));
        }
    }

    @Nested
    class Confirm {

        @Test
        void copiesTheUploadToTheAvatarKeyAndDeletesTheUpload() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            storedUpload(key, "image/png", image("png", 64, 64));
            String avatarKey = key.substring("uploads/".length());

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.avatarUrl").value("https://cdn.test.shmap/" + avatarKey));

            verify(s3Client).putObject(argThat((PutObjectRequest r) -> r.key().equals(avatarKey)
                    && r.contentType().equals("image/png")), any(RequestBody.class));
            verify(s3Client).deleteObject(argThat((DeleteObjectRequest r) -> r.key().equals(key)));
            get(user, "/api/v1/users/me").andExpect(jsonPath("$.avatarUrl")
                    .value("https://cdn.test.shmap/" + avatarKey));
        }

        @Test
        void acceptsJpeg() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/jpeg", 100);
            storedUpload(key, "image/jpeg", image("jpg", 32, 32));

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key)).andExpect(status().isOk());
        }

        @Test
        void deletesThePreviousAvatar() throws Exception {
            TestUser user = register();
            String first = uploadKey(user, "image/png", 100);
            storedUpload(first, "image/png", image("png", 8, 8));
            post(user, "/api/v1/users/me/avatar/confirm", json("key", first)).andExpect(status().isOk());
            String second = uploadKey(user, "image/png", 100);
            storedUpload(second, "image/png", image("png", 8, 8));

            post(user, "/api/v1/users/me/avatar/confirm", json("key", second)).andExpect(status().isOk());

            String firstAvatar = first.substring("uploads/".length());
            verify(s3Client).deleteObject(argThat((DeleteObjectRequest r) -> r.key().equals(firstAvatar)));
        }

        @Test
        void confirmingTheCurrentAvatarAgainChangesNothing() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            storedUpload(key, "image/png", image("png", 8, 8));
            post(user, "/api/v1/users/me/avatar/confirm", json("key", key)).andExpect(status().isOk());

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key)).andExpect(status().isOk());

            verify(s3Client, org.mockito.Mockito.times(1)).putObject(any(PutObjectRequest.class),
                    any(RequestBody.class));
        }

        @Test
        void rejectsAKeyOfAnotherUser() throws Exception {
            TestUser owner = register();
            TestUser thief = register();
            String key = uploadKey(owner, "image/png", 100);

            post(thief, "/api/v1/users/me/avatar/confirm", json("key", key))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("AVATAR_UPLOAD_NOT_FOUND"));
            verify(s3Client, never()).headObject(any(HeadObjectRequest.class));
        }

        @Test
        void rejectsKeysOutsideTheUploadFolder() throws Exception {
            TestUser user = register();

            for (String key : new String[] { "avatars/" + user.id() + "/x.png",
                    "uploads/avatars/" + user.id() + "/../../etc/passwd",
                    "uploads/avatars/" + user.id() + "/00000000-0000-0000-0000-000000000000.gif" }) {
                post(user, "/api/v1/users/me/avatar/confirm", json("key", key))
                        .andExpect(status().isBadRequest())
                        .andExpect(jsonPath("$.code").value("AVATAR_UPLOAD_NOT_FOUND"));
            }
        }

        @Test
        void rejectsAMissingUpload() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            when(s3Client.headObject(any(HeadObjectRequest.class)))
                    .thenThrow((S3Exception) S3Exception.builder().statusCode(404).message("Not Found").build());

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("AVATAR_UPLOAD_NOT_FOUND"));
        }

        @Test
        void storageErrorsOtherThanNotFoundAreServerErrors() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            when(s3Client.headObject(any(HeadObjectRequest.class)))
                    .thenThrow((S3Exception) S3Exception.builder().statusCode(403).message("Denied").build());

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key))
                    .andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.code").value("INTERNAL_SERVER_ERROR"));
        }

        @Test
        void rejectsContentThatIsNotAnImageAndDeletesIt() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            storedUpload(key, "image/png", "<script>alert(1)</script>".getBytes());

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Avatar is not a valid image"));

            verify(s3Client).deleteObject(argThat((DeleteObjectRequest r) -> r.key().equals(key)));
            verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));
            get(user, "/api/v1/users/me").andExpect(jsonPath("$.avatarUrl").doesNotExist());
        }

        @Test
        void rejectsContentOfAnotherTypeThanStored() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            storedUpload(key, "image/png", image("jpg", 16, 16));

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Avatar content does not match its type"));
        }

        @Test
        void rejectsAStoredContentTypeThatIsNotAllowed() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            storedUpload(key, "image/gif", image("gif", 16, 16));

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_AVATAR"));
            verify(s3Client).deleteObject(argThat((DeleteObjectRequest r) -> r.key().equals(key)));
        }

        @Test
        void rejectsImagesLargerThan4096Pixels() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            storedUpload(key, "image/png", image("png", 4097, 1));

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Avatar must be at most 4096x4096 pixels"));
        }

        @Test
        void rejectsAnUploadThatGrewOverTheLimit() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            when(s3Client.headObject(any(HeadObjectRequest.class))).thenReturn(HeadObjectResponse.builder()
                    .contentLength(6L * 1024 * 1024).contentType("image/png").build());

            post(user, "/api/v1/users/me/avatar/confirm", json("key", key))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("Avatar must be at most 5 MB"));
        }
    }

    @Nested
    class Remove {

        @Test
        void deletesTheAvatar() throws Exception {
            TestUser user = register();
            String key = uploadKey(user, "image/png", 100);
            storedUpload(key, "image/png", image("png", 8, 8));
            post(user, "/api/v1/users/me/avatar/confirm", json("key", key)).andExpect(status().isOk());

            delete(user, "/api/v1/users/me/avatar")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.avatarUrl").doesNotExist());

            String avatarKey = key.substring("uploads/".length());
            verify(s3Client).deleteObject(argThat((DeleteObjectRequest r) -> r.key().equals(avatarKey)));
        }

        @Test
        void withoutAnAvatarDoesNothing() throws Exception {
            TestUser user = register();

            delete(user, "/api/v1/users/me/avatar").andExpect(status().isOk());

            verify(s3Client, never()).deleteObject(any(DeleteObjectRequest.class));
        }
    }
}
