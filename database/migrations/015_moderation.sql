-- Canciones de jugadores: publicar con (o sin) aprobación y moderarlas (T07).
--
-- levels.published_at    Cuándo salió al catálogo por última vez.
-- levels.reviewed_at     Cuándo lo miró quien modera. NULL en un nivel público =
--                        "nueva" en su lista. Volver a publicar lo deja NULL.
-- levels.review_pending  Su autor ya confirmó la publicación y espera que se
--                        apruebe (solo con "Revisar antes de publicar" encendido).
--
-- audio_blocks  Audios que no se pueden publicar. Es la ÚNICA fuente de "retirado
--               por moderación": un nivel está retirado si el hash de su audio está
--               aquí. Así ni borrar el nivel y volver a subirlo, ni otra cuenta con
--               el mismo archivo, esquivan la retirada. El título y el artista se
--               copian: el bloqueo sobrevive al nivel.
-- users.publish_blocked_at  Autor que no puede publicar (jugar, sí).
-- app_settings  Interruptores que se cambian desde el juego, sin desplegar.
--
-- Solo añade. Los niveles públicos que ya existen quedan sin revisar, a propósito.

ALTER TABLE levels
    ADD COLUMN review_pending BOOLEAN NOT NULL DEFAULT FALSE AFTER pending_public,
    ADD COLUMN published_at DATETIME NULL AFTER review_pending,
    ADD COLUMN reviewed_at DATETIME NULL AFTER published_at,
    ADD CONSTRAINT chk_levels_review_pending
        CHECK (review_pending = FALSE OR (file_path IS NOT NULL AND is_public = FALSE AND pending_public = FALSE)),
    ADD KEY idx_levels_moderation (is_official, is_public, reviewed_at),
    ADD KEY idx_levels_audio (audio_sha256);

UPDATE levels SET published_at = created_at, updated_at = updated_at WHERE is_public = TRUE;

ALTER TABLE users
    ADD COLUMN publish_blocked_at DATETIME NULL;

CREATE TABLE audio_blocks (
    audio_sha256    CHAR(64) NOT NULL,
    reason          VARCHAR(20) NOT NULL,
    title           VARCHAR(120) NOT NULL,
    artist          VARCHAR(120) NULL,
    author_id       BIGINT UNSIGNED NULL,
    blocked_by      BIGINT UNSIGNED NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (audio_sha256),
    KEY idx_audio_blocks_created (created_at),
    CONSTRAINT fk_audio_blocks_author FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_audio_blocks_by FOREIGN KEY (blocked_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_audio_blocks_sha CHECK (audio_sha256 REGEXP '^[0-9a-f]{64}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE app_settings (
    name            VARCHAR(40) NOT NULL,
    value           VARCHAR(200) NOT NULL,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
