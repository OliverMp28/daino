-- T14.1: los fósiles que ha encontrado cada persona. Tres por nivel, en una máscara de
-- bits (resources/js/game/systems/fossils.js). Con ellos se consigue ropa para el Dino.
--
-- Aparte de `progress` a propósito: una marca se borra cuando cambia el chart o la escala
-- de los puntos, y lo encontrado no. Por lo mismo, `level_id` no es clave ajena: borrar
-- un nivel no le quita a nadie los que sacó de él (los ids no se reutilizan).

CREATE TABLE fossils (
    user_id     BIGINT UNSIGNED NOT NULL,
    level_id    BIGINT UNSIGNED NOT NULL,
    found       TINYINT UNSIGNED NOT NULL,
    updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, level_id),
    CONSTRAINT fk_fossils_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT chk_fossils_found CHECK (found BETWEEN 1 AND 7)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
