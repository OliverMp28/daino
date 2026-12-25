-- Con qué nombre sale en los retos quien juega sin cuenta (T20.9).
--
-- Lo escribe esa persona, si quiere, y lo ve quien tenga el enlace. Con cuenta sale siempre el
-- de la cuenta: por eso no puede haber los dos. Se borra con el reto (30 días sin jugarlo).
-- Qué se admite y cómo se limpia: App\Services\GuestName.

ALTER TABLE challenge_entries
    ADD COLUMN guest_name VARCHAR(16) NULL AFTER guest_no,
    ADD CONSTRAINT chk_challenge_entries_name CHECK (guest_name IS NULL OR user_id IS NULL);
