-- Quién modera las canciones de los jugadores (T07). Antes era una variable de
-- entorno con ids de Vout; ahora se concede con un comando (`php scripts/moderator.php
-- add <usuario>`), sin copiar ids ni volver a desplegar. Queda ligado a la ficha, o sea
-- al vout_id: cambiar de nombre de usuario no da ni quita el permiso.
--
-- NULL = no modera; si no, desde cuándo.

ALTER TABLE users
    ADD COLUMN moderator_since DATETIME NULL;
