-- T18: lo que ha encontrado cada persona que no es de un nivel (resources/js/game/finds.js).
-- Sin puntos ni ventaja. `find_id` es una de las que conoce App\Models\Find.

CREATE TABLE finds (
    user_id     BIGINT UNSIGNED NOT NULL,
    find_id     VARCHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    found_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, find_id),
    CONSTRAINT fk_finds_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
