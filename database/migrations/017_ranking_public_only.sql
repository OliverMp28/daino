-- El ranking global cuenta solo niveles publicados (oficiales o no). Lo mantiene
-- Ranking::recompute; aquí se corrigen los totales que ya había.

UPDATE rankings AS r
LEFT JOIN (
    SELECT p.user_id,
           SUM(p.points)             AS total_points,
           ROUND(AVG(p.percentage))  AS avg_percentage,
           COUNT(*)                  AS levels_played
    FROM progress AS p
    JOIN levels AS l ON l.id = p.level_id
    WHERE l.is_public = TRUE
    GROUP BY p.user_id
) AS agg ON agg.user_id = r.user_id
SET r.total_points   = COALESCE(agg.total_points, 0),
    r.avg_percentage = COALESCE(agg.avg_percentage, 0),
    r.levels_played  = COALESCE(agg.levels_played, 0);
