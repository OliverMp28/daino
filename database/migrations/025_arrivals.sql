-- La primera canción (T21.4): un nivel que no sale en el catálogo hasta que quien juega lo
-- encuentra, y cómo iban quienes han llegado al final de un nivel.
--
-- `is_secret`: fuera de las listas públicas y del ranking global (que nadie quede por detrás por
-- no haberlo encontrado). Su dirección y su propio ranking funcionan como los de cualquiera.
--
-- `skin`, `outfit`, `finished_at`: el color y la ropa de la última vez que se superó. Se enseñan
-- sin nombre, y solo eso.

ALTER TABLE levels
    ADD COLUMN is_secret BOOLEAN NOT NULL DEFAULT FALSE AFTER is_official;

ALTER TABLE progress
    ADD COLUMN skin VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER points,
    ADD COLUMN outfit VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER skin,
    ADD COLUMN finished_at TIMESTAMP NULL AFTER outfit,
    ADD INDEX idx_progress_arrivals (level_id, finished_at);
