-- Retar a un amigo (T20): un enlace, un nivel y la mejor carrera de cada quien.
--
-- challenges         Un reto. `code` es lo que va en el enlace: con él se entra, así que no se
--                    puede adivinar. `chart_hash`: el nivel tal como era; si cambia, las
--                    carreras ya no se comparan. `active_at`: la última vez que alguien dejó
--                    una; pasado un tiempo sin ninguna, se borra (ChallengeService).
-- challenge_entries  Una fila por persona y reto: con cuenta (`user_id`) o sin ella
--                    (`guest_key`, el hash de un número al azar que guarda su navegador; no
--                    dice quién es). `tape` es la carrera: qué se pulsó y cuándo, para que el
--                    otro la vea repetirse (resources/js/game/systems/tape.js).
-- rate_limits        Cuántas veces ha pedido algo una misma conexión en un rato. Guarda un
--                    hash con clave, no la dirección, y caduca solo (RateLimiter).

CREATE TABLE challenges (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    code            CHAR(12) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    level_id        BIGINT UNSIGNED NOT NULL,
    chart_hash      CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    active_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_challenges_code (code),
    KEY idx_challenges_active (active_at),
    CONSTRAINT fk_challenges_level FOREIGN KEY (level_id) REFERENCES levels(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE challenge_entries (
    id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    challenge_id    BIGINT UNSIGNED NOT NULL,
    user_id         BIGINT UNSIGNED NULL,
    guest_key       CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
    guest_no        TINYINT UNSIGNED NULL,
    is_host         BOOLEAN NOT NULL DEFAULT FALSE,
    points          INT UNSIGNED NOT NULL,
    percentage      TINYINT UNSIGNED NOT NULL,
    reached_ms      INT UNSIGNED NOT NULL,
    skin            VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    outfit          VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL,
    tape            BLOB NOT NULL,
    set_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    UNIQUE KEY uq_challenge_entries_user (challenge_id, user_id),
    UNIQUE KEY uq_challenge_entries_guest (challenge_id, guest_key),
    KEY idx_challenge_entries_user (user_id),
    KEY idx_challenge_entries_guest (guest_key),
    CONSTRAINT fk_challenge_entries_challenge FOREIGN KEY (challenge_id) REFERENCES challenges(id) ON DELETE CASCADE,
    CONSTRAINT fk_challenge_entries_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT chk_challenge_entries_who CHECK ((user_id IS NULL) <> (guest_key IS NULL)),
    CONSTRAINT chk_challenge_entries_percentage CHECK (percentage <= 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE rate_limits (
    bucket          CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    hits            INT UNSIGNED NOT NULL,
    resets_at       DATETIME NOT NULL,
    PRIMARY KEY (bucket),
    KEY idx_rate_limits_resets (resets_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
