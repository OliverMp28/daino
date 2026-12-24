-- La tonalidad de cada canción, a mano (T15.2, doc 14).
--
-- Al clavar un golpe suena una nota, y tiene que ser de la canción. El análisis del
-- servidor ya sabe en qué tonalidad está, cómo de afinada y si modula, pero son 100 KB
-- por nivel: aquí se saca solo eso, en un JSON de unas letras.
--     {"key":"D minor","from":"D minor","confidence":0.83,"cents":0.0,"mods":[]}
--   from  la del principio (`key` es la que más dura, y no siempre son la misma).
--
-- Columna GENERADA: la mantiene la base de datos cada vez que cambia el análisis. Nadie
-- la escribe, así que no hay nada que volver a repartir ni que se pueda quedar viejo, y
-- los niveles que ya existen la tienen desde esta migración. NULL: sin análisis del
-- servidor, o de uno que no medía la armonía (resources/js/game/audio/tone.js).

ALTER TABLE levels
    ADD COLUMN tone TEXT GENERATED ALWAYS AS (
        IF(JSON_EXTRACT(analysis_json, '$.tonal.key') IS NULL, NULL, JSON_OBJECT(
            'key',        JSON_EXTRACT(analysis_json, '$.tonal.key'),
            'from',       JSON_EXTRACT(analysis_json, '$.sections[0].key'),
            'confidence', JSON_EXTRACT(analysis_json, '$.tonal.keyConfidence'),
            'cents',      JSON_EXTRACT(analysis_json, '$.tonal.tuningCents'),
            'mods',       JSON_EXTRACT(analysis_json, '$.tonal.modulations')
        ))
    ) STORED;
