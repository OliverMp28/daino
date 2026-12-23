-- T11.3: hasta dónde llega la gente en cada nivel, para saber si un cambio engancha.
--
-- Solo cuentas: por nivel, día y decena de porcentaje, cuántas partidas acabaron ahí
-- (10 = superado), y aparte las de práctica. Ni quién, ni desde dónde, ni cuándo
-- exactamente: con esto no se puede saber nada de una persona.

CREATE TABLE level_runs (
    level_id    BIGINT UNSIGNED NOT NULL,
    day         DATE NOT NULL,
    practice    BOOLEAN NOT NULL,
    bucket      TINYINT UNSIGNED NOT NULL,
    runs        INT UNSIGNED NOT NULL DEFAULT 0,
    PRIMARY KEY (level_id, day, practice, bucket),
    KEY idx_level_runs_day (day),
    CONSTRAINT fk_level_runs_level FOREIGN KEY (level_id) REFERENCES levels(id) ON DELETE CASCADE,
    CONSTRAINT chk_level_runs_bucket CHECK (bucket <= 10)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
