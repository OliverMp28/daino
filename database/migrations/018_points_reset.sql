-- T09: un punto deja de ser un segundo × 100 y pasa a ser una acción superada más
-- la precisión de su pulsación (app/Services/Scoring.php). Las marcas de antes no se
-- pueden comparar con las nuevas, y los oficiales cambian de chart en el mismo
-- despliegue (charter 16): el ranking empieza de cero.
--
-- Las marcas de antes no se pierden: quedan en `progress_before_points`, que
-- nadie lee. Se puede borrar a mano cuando ya no haga falta.

CREATE TABLE IF NOT EXISTS progress_before_points AS SELECT * FROM progress;

DELETE FROM progress;

UPDATE rankings SET total_points = 0, avg_percentage = 0, levels_played = 0;
