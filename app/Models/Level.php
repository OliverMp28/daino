<?php
declare(strict_types=1);

namespace App\Models;

use App\Core\Database;
use RuntimeException;

/**
 * Level — nivel generado a partir de un MP3.
 *
 * Local-First por defecto: `filePath` es null y `isPublic = false`. Solo cuando
 * el usuario publica (PublishService) se sube el MP3. El CHECK del
 * schema garantiza la coherencia.
 *
 * Ola 3: un nivel guarda también su chart y la identidad de su audio
 * (`audioSha256`). El chart y el análisis son textos de varios KB, así que el
 * modelo NO los carga al hidratar: los listados solo traen metadata
 * (`LIST_COLUMNS`) y el chart se lee aparte con `findChart()` cuando alguien va
 * a jugar. Un listado de 20 niveles pasaría de ~2 KB a ~800 KB si trajera los
 * blobs sin necesidad.
 *
 * Ola 2: niveles OFICIALES. Son del juego, no de una persona: `userId` es null,
 * siempre están publicados y se identifican por `officialSlug` (la clave del
 * manifiesto `database/seeds/official/manifest.json`). Los crea y actualiza
 * `OfficialCatalogSeeder`; ningún endpoint los puede mutar (toda mutación
 * compara `userId` con el usuario, y null no coincide con nadie).
 */
final class Level
{
    /**
     * Columnas de metadata. Nunca incluir `chart_json`, `chart_variants_json` ni
     * `analysis_json` aquí: de las variantes solo interesa si existen.
     */
    private const LIST_COLUMNS = 'id, user_id, title, artist, duration_sec, duration_ms, bpm, bpm_exact, game_speed,
        difficulty, difficulty_requested, scene, scene_auto, fx_auto, tone, file_path, audio_sha256, generator_seed, is_public, pending_public, review_pending, published_at, reviewed_at, chart_status, chart_version,
        chart_hash, difficulty_ceiling, (chart_variants_json IS NOT NULL) AS has_variants, is_official, is_secret, official_slug, created_at, updated_at';

    /** Pestañas públicas del catálogo. */
    public const SCOPE_OFFICIAL  = 'official';
    public const SCOPE_COMMUNITY = 'community';
    public const SCOPE_PUBLIC    = 'public';
    /** T21.4: los que no salen en las demás. */
    public const SCOPE_SECRET    = 'secret';

    /**
     * WHERE y ORDER BY de cada pestaña pública. Los oficiales van de menos a
     * más difícil: un jugador nuevo encuentra primero lo más asequible. Los de
     * la comunidad, lo más reciente primero. Las dos primeras usan
     * `idx_levels_catalog (is_official, is_public, created_at)`.
     *
     * `public` es la vista única del catálogo (tras el playtest de la Ola 5):
     * oficiales y comunidad juntos, primero los oficiales en su orden y después
     * lo más reciente de la comunidad. Separarlos en pestañas obligaba a ir y
     * venir para, al final, jugar lo que hubiera.
     */
    private const SCOPE_SQL = [
        self::SCOPE_OFFICIAL  => ['is_official = TRUE AND is_public = TRUE AND is_secret = FALSE', 'difficulty ASC, title ASC, id ASC'],
        self::SCOPE_SECRET    => ['is_secret = TRUE AND is_public = TRUE', 'id ASC'],
        self::SCOPE_COMMUNITY => ['is_official = FALSE AND is_public = TRUE', 'created_at DESC, id DESC'],
        self::SCOPE_PUBLIC    => [
            'is_public = TRUE AND is_secret = FALSE',
            'is_official DESC, IF(is_official, difficulty, 0) ASC, IF(is_official, title, \'\') ASC, created_at DESC, id DESC',
        ],
    ];

    /**
     * Listas de quien modera (T07): solo niveles de jugadores que han pasado por
     * publicar. Los privados de los demás no salen en ninguna.
     */
    public const MODERATION_NEW    = 'new';
    public const MODERATION_PUBLIC = 'public';

    private const MODERATION_SQL = [
        // Lo que espera aprobación, primero: hay alguien esperando.
        self::MODERATION_NEW    => [
            'l.is_official = FALSE AND (l.review_pending = TRUE OR (l.is_public = TRUE AND l.reviewed_at IS NULL))',
            'l.review_pending DESC, COALESCE(l.published_at, l.updated_at) DESC, l.id DESC',
        ],
        self::MODERATION_PUBLIC => ['l.is_official = FALSE AND l.is_public = TRUE', 'l.published_at DESC, l.id DESC'],
    ];

    public function __construct(
        public readonly int $id,
        public readonly ?int $userId,
        public string $title,
        public ?string $artist,
        public int $durationSec,
        public ?int $durationMs,
        public ?int $bpm,
        public ?float $bpmExact,
        public ?int $gameSpeed,
        public int $difficulty,
        /** Ola 5: la dificultad que pidió el autor (null = Automática). `difficulty` es la efectiva. */
        public ?int $difficultyRequested,
        /** T02: escenario del nivel (id del registro de escenas del juego; null = Automático). */
        public ?string $scene,
        /**
         * T02.5: el ambiente que propone el reparto por cómo suena la canción (del
         * análisis del servidor), o null: la Cordillera. Lo usa Automático.
         */
        public ?string $sceneAuto,
        /**
         * T03.3: la identidad de los efectos de la canción (su paleta y su firma),
         * repartida por cómo suena. El texto canónico de la columna
         * (Services\FxIdentity), o null: lo de siempre.
         */
        public ?string $fxAuto,
        public ?string $tone,
        public ?string $filePath,
        public ?string $audioSha256,
        public string $generatorSeed,
        public bool $isPublic,
        public bool $pendingPublic,
        /** T07: su autor confirmó la publicación y espera que se apruebe. */
        public bool $reviewPending,
        public ?string $publishedAt,
        /** Cuándo lo miró quien modera (null en un nivel público: sin revisar). */
        public ?string $reviewedAt,
        public string $chartStatus,
        public ?int $chartVersion,
        public ?string $chartHash,
        public ?int $difficultyCeiling,
        /** Tiene los charts de cada dificultad que admite, a la espera de que su autor elija una. */
        public bool $hasVariants,
        public bool $isOfficial,
        /** T21.4: fuera del catálogo hasta que quien juega lo encuentra. */
        public bool $isSecret,
        public readonly ?string $officialSlug,
        public readonly string $createdAt,
        public string $updatedAt,
    ) {
    }

    public function hasChart(): bool
    {
        return $this->chartStatus === 'ready' && $this->chartVersion !== null;
    }

    /**
     * Quién puede verlo y jugarlo: público, cualquiera; si no, su autor; y lo que
     * espera revisión, también quien modera. Los privados de otros, nadie más.
     */
    public function visibleTo(?User $viewer, bool $moderator): bool
    {
        return $this->isPublic
            || ($viewer !== null && $viewer->id === $this->userId)
            || ($moderator && $this->reviewPending);
    }

    /**
     * Analizado por el servidor y pendiente de que su autor elija la dificultad
     * y confirme la publicación.
     */
    public function publishReady(): bool
    {
        return $this->hasVariants && !$this->isPublic && !$this->pendingPublic && !$this->reviewPending;
    }

    /**
     * Charts de cada dificultad preparados por el servidor, decodificados
     * (`auto`, `1`, …, techo). null si el nivel no tiene.
     *
     * @return array<string, mixed>|null
     */
    public function chartVariants(): ?array
    {
        $stmt = Database::getInstance()->prepare('SELECT chart_variants_json FROM levels WHERE id = :id');
        $stmt->execute(['id' => $this->id]);
        $json = $stmt->fetchColumn();
        if (!is_string($json)) {
            return null;
        }
        $decoded = json_decode($json, true);
        return is_array($decoded) ? $decoded : null;
    }

    /**
     * Fija como chart del nivel una de sus variantes (ya validada y re-codificada)
     * y la dificultad que el autor pidió. No toca las variantes: puede volver a
     * cambiar hasta que confirme la publicación.
     *
     * @param array{json: string, charterVersion: int, speedPxS: float} $chart
     */
    public function applyVariant(array $chart, int $difficulty, ?int $requested): void
    {
        $hash = hash('sha256', $chart['json']);
        Database::getInstance()->prepare(
            "UPDATE levels
             SET chart_json = :chart_json, chart_hash = :chart_hash, chart_version = :chart_version,
                 chart_status = 'ready', difficulty = :difficulty, difficulty_requested = :requested,
                 game_speed = :game_speed
             WHERE id = :id",
        )->execute([
            'chart_json'    => $chart['json'],
            'chart_hash'    => $hash,
            'chart_version' => $chart['charterVersion'],
            'difficulty'    => $difficulty,
            'requested'     => $requested,
            'game_speed'    => (int) round($chart['speedPxS']),
            'id'            => $this->id,
        ]);
        $this->chartHash = $hash;
        $this->chartVersion = $chart['charterVersion'];
        $this->chartStatus = 'ready';
        $this->difficulty = $difficulty;
        $this->difficultyRequested = $requested;
        $this->gameSpeed = (int) round($chart['speedPxS']);
    }

    /**
     * Publica el nivel con el chart que tiene, o lo deja esperando a que se
     * apruebe. Sin variantes: la dificultad queda fijada (un nivel publicado tiene
     * una sola; la BD lo exige).
     *
     * @param bool $reviewed  Ya está visto por quien modera (lo publica él mismo).
     */
    public function goPublic(bool $awaitReview, bool $reviewed): void
    {
        Database::getInstance()->prepare(
            'UPDATE levels
             SET is_public = :public, review_pending = :review, pending_public = FALSE, chart_variants_json = NULL,
                 published_at = IF(:public2, NOW(), NULL), reviewed_at = IF(:reviewed, NOW(), NULL)
             WHERE id = :id AND file_path IS NOT NULL',
        )->execute([
            'public'   => $awaitReview ? 0 : 1,
            'public2'  => $awaitReview ? 0 : 1,
            'review'   => $awaitReview ? 1 : 0,
            'reviewed' => !$awaitReview && $reviewed ? 1 : 0,
            'id'       => $this->id,
        ]);
        $this->reload();
        Ranking::recomputeForLevel($this->id);
    }

    /** Aprobado por quien modera: público (si esperaba) y revisado. */
    public function approve(): void
    {
        Database::getInstance()->prepare(
            'UPDATE levels
             SET is_public = TRUE, published_at = IF(review_pending, NOW(), published_at), review_pending = FALSE, reviewed_at = NOW()
             WHERE id = :id AND file_path IS NOT NULL',
        )->execute(['id' => $this->id]);
        $this->reload();
        Ranking::recomputeForLevel($this->id);
    }

    private function reload(): void
    {
        $fresh = self::findById($this->id) ?? throw new RuntimeException("El nivel {$this->id} ya no existe.");
        foreach (['filePath', 'isPublic', 'pendingPublic', 'reviewPending', 'publishedAt', 'reviewedAt', 'hasVariants', 'updatedAt'] as $field) {
            $this->{$field} = $fresh->{$field};
        }
    }

    /** El nivel, bloqueado hasta el final de la transacción. null si no existe. */
    public static function lock(int $id): ?self
    {
        Database::getInstance()->prepare('SELECT id FROM levels WHERE id = :id FOR UPDATE')->execute(['id' => $id]);
        return self::findById($id);
    }

    /**
     * Niveles de jugadores con ese audio en el servidor (publicados o en camino).
     *
     * @return list<self>
     */
    public static function findSubmittedByAudio(string $audioSha256): array
    {
        return self::findSubmitted('audio_sha256 = :v', $audioSha256);
    }

    /** @return list<self> */
    public static function findSubmittedByUser(int $userId): array
    {
        return self::findSubmitted('user_id = :v', $userId);
    }

    /** @return list<self> */
    private static function findSubmitted(string $condition, int|string $value): array
    {
        $stmt = Database::getInstance()->prepare(
            'SELECT ' . self::LIST_COLUMNS . " FROM levels WHERE is_official = FALSE AND file_path IS NOT NULL AND {$condition} FOR UPDATE",
        );
        $stmt->execute(['v' => $value]);
        return array_map(self::fromRow(...), $stmt->fetchAll());
    }

    /**
     * @param string $filter  Una de las constantes MODERATION_*.
     * @return list<self>
     */
    public static function findForModeration(string $filter, string $search, int $limit, int $offset): array
    {
        [$where, $order] = self::MODERATION_SQL[$filter];
        [$searchSql, $params] = self::moderationSearch($search);
        $columns = implode(', ', array_map(
            static fn (string $c): string => str_starts_with($c, '(') ? str_replace('chart_variants_json', 'l.chart_variants_json', $c) : 'l.' . $c,
            array_map('trim', explode(',', self::LIST_COLUMNS)),
        ));
        $stmt = Database::getInstance()->prepare(
            "SELECT {$columns} FROM levels l LEFT JOIN users u ON u.id = l.user_id
             WHERE {$where} {$searchSql} ORDER BY {$order} LIMIT {$limit} OFFSET {$offset}",
        );
        $stmt->execute($params);
        return array_map(self::fromRow(...), $stmt->fetchAll());
    }

    public static function countForModeration(string $filter, string $search = ''): int
    {
        [$where] = self::MODERATION_SQL[$filter];
        [$searchSql, $params] = self::moderationSearch($search);
        $stmt = Database::getInstance()->prepare(
            "SELECT COUNT(*) FROM levels l LEFT JOIN users u ON u.id = l.user_id WHERE {$where} {$searchSql}",
        );
        $stmt->execute($params);
        return (int) $stmt->fetchColumn();
    }

    /** @return array{0: string, 1: array<string, string>} */
    private static function moderationSearch(string $search): array
    {
        if ($search === '') {
            return ['', []];
        }
        $like = Database::likePattern($search);
        return ['AND (l.title LIKE :q1 OR l.artist LIKE :q2 OR u.username LIKE :q3)', ['q1' => $like, 'q2' => $like, 'q3' => $like]];
    }

    public static function findById(int $id): ?self
    {
        $stmt = Database::getInstance()->prepare('SELECT ' . self::LIST_COLUMNS . ' FROM levels WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();
        return $row === false ? null : self::fromRow($row);
    }

    public static function findOfficialBySlug(string $slug): ?self
    {
        $stmt = Database::getInstance()->prepare('SELECT ' . self::LIST_COLUMNS . ' FROM levels WHERE official_slug = :slug');
        $stmt->execute(['slug' => $slug]);
        $row = $stmt->fetch();
        return $row === false ? null : self::fromRow($row);
    }

    /**
     * Página de una pestaña pública del catálogo.
     *
     * @param string $scope  Una de las constantes SCOPE_*.
     * @return list<self>
     */
    public static function findByScope(string $scope, int $limit = 50, int $offset = 0): array
    {
        [$where, $order] = self::scopeSql($scope);
        $stmt = Database::getInstance()->prepare(
            'SELECT ' . self::LIST_COLUMNS . " FROM levels WHERE {$where} ORDER BY {$order} LIMIT :lim OFFSET :off",
        );
        $stmt->bindValue(':lim', $limit, \PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, \PDO::PARAM_INT);
        $stmt->execute();
        return array_map(self::fromRow(...), $stmt->fetchAll());
    }

    /**
     * @param string $scope  Una de las constantes SCOPE_*.
     */
    public static function countByScope(string $scope): int
    {
        [$where] = self::scopeSql($scope);
        $row = Database::getInstance()->query("SELECT COUNT(*) AS c FROM levels WHERE {$where}")->fetch();
        return $row === false ? 0 : (int) $row['c'];
    }

    public static function isScope(string $scope): bool
    {
        return isset(self::SCOPE_SQL[$scope]);
    }

    /**
     * @return array{0: string, 1: string}
     */
    private static function scopeSql(string $scope): array
    {
        // Lista cerrada: el SQL nunca se construye con texto del cliente.
        return self::SCOPE_SQL[$scope] ?? throw new \InvalidArgumentException("Scope de catálogo desconocido: {$scope}");
    }

    /**
     * Nivel de un usuario para un audio concreto. Es la clave de deduplicado:
     * rejugar la misma canción devuelve el mismo nivel en vez de crear otro.
     */
    public static function findByUserAndAudioHash(int $userId, string $audioSha256): ?self
    {
        $stmt = Database::getInstance()->prepare(
            'SELECT ' . self::LIST_COLUMNS . ' FROM levels WHERE user_id = :user_id AND audio_sha256 = :sha',
        );
        $stmt->execute(['user_id' => $userId, 'sha' => $audioSha256]);
        $row = $stmt->fetch();
        return $row === false ? null : self::fromRow($row);
    }

    /**
     * @return list<self>
     */
    public static function findByUser(int $userId, int $limit = 50, int $offset = 0): array
    {
        $stmt = Database::getInstance()->prepare(
            'SELECT ' . self::LIST_COLUMNS . ' FROM levels WHERE user_id = :user_id
             ORDER BY created_at DESC LIMIT :lim OFFSET :off',
        );
        $stmt->bindValue(':user_id', $userId, \PDO::PARAM_INT);
        $stmt->bindValue(':lim', $limit, \PDO::PARAM_INT);
        $stmt->bindValue(':off', $offset, \PDO::PARAM_INT);
        $stmt->execute();
        return array_map(self::fromRow(...), $stmt->fetchAll());
    }

    /**
     * @return list<self>
     */
    public static function findPublic(int $limit = 50, int $offset = 0): array
    {
        return self::findByScope(self::SCOPE_PUBLIC, $limit, $offset);
    }

    public static function countByUser(int $userId): int
    {
        $stmt = Database::getInstance()->prepare('SELECT COUNT(*) AS c FROM levels WHERE user_id = :user_id');
        $stmt->execute(['user_id' => $userId]);
        $row = $stmt->fetch();
        return $row === false ? 0 : (int) $row['c'];
    }

    public static function countPublic(): int
    {
        return self::countByScope(self::SCOPE_PUBLIC);
    }

    /**
     * Chart de un nivel, tal como está guardado. null si no tiene.
     *
     * @return array{json: string, version: int}|null
     */
    public static function findChart(int $id): ?array
    {
        $stmt = Database::getInstance()->prepare(
            "SELECT chart_json, chart_version FROM levels WHERE id = :id AND chart_status = 'ready'",
        );
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();
        if ($row === false || $row['chart_json'] === null || $row['chart_version'] === null) {
            return null;
        }
        return ['json' => (string) $row['chart_json'], 'version' => (int) $row['chart_version']];
    }

    /**
     * Existe ya un nivel público (o en camino de serlo) con este (user_id,
     * title)? Anti-spam para cuando un user intenta publicar dos veces el mismo
     * título. Case-insensitive gracias al collation `utf8mb4_unicode_ci`.
     */
    public static function publicTitleExistsForUser(int $userId, string $title, ?int $excludeId = null): bool
    {
        $sql = 'SELECT 1 FROM levels WHERE user_id = :user_id AND title = :title AND (is_public = TRUE OR pending_public = TRUE OR review_pending = TRUE)';
        $params = ['user_id' => $userId, 'title' => $title];
        if ($excludeId !== null) {
            $sql .= ' AND id <> :exclude';
            $params['exclude'] = $excludeId;
        }
        $sql .= ' LIMIT 1';
        $stmt = Database::getInstance()->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchColumn() !== false;
    }

    /**
     * @param array{
     *     user_id: ?int,
     *     title: string,
     *     artist?: ?string,
     *     duration_sec: int,
     *     duration_ms?: ?int,
     *     bpm?: ?int,
     *     bpm_exact?: ?float,
     *     game_speed?: ?int,
     *     difficulty: int,
     *     generator_seed: string,
     *     audio_sha256?: ?string,
     *     chart_json?: ?string,
     *     analysis_json?: ?string,
     *     chart_version?: ?int,
     *     file_path?: ?string,
     *     is_public?: bool,
     *     is_official?: bool,
     *     official_slug?: ?string,
     *     difficulty_ceiling?: ?int,
     *     scene?: ?string,
     *     scene_auto?: ?string,
     *     fx_auto?: ?string
     * } $data
     */
    public static function create(array $data): self
    {
        $chartJson = $data['chart_json'] ?? null;
        $pdo = Database::getInstance();
        $stmt = $pdo->prepare(
            'INSERT INTO levels (user_id, title, artist, duration_sec, duration_ms, bpm, bpm_exact, game_speed,
                                 difficulty, scene, scene_auto, fx_auto, file_path, audio_sha256, generator_seed, is_public,
                                 chart_json, analysis_json, chart_status, chart_version, chart_hash,
                                 difficulty_ceiling, is_official, is_secret, official_slug)
             VALUES (:user_id, :title, :artist, :duration_sec, :duration_ms, :bpm, :bpm_exact, :game_speed,
                     :difficulty, :scene, :scene_auto, :fx_auto, :file_path, :audio_sha256, :generator_seed, :is_public,
                     :chart_json, :analysis_json, :chart_status, :chart_version, :chart_hash,
                     :difficulty_ceiling, :is_official, :is_secret, :official_slug)',
        );
        $stmt->execute([
            'user_id'        => $data['user_id'],
            'title'          => $data['title'],
            'artist'         => $data['artist'] ?? null,
            'duration_sec'   => $data['duration_sec'],
            'duration_ms'    => $data['duration_ms'] ?? null,
            'bpm'            => $data['bpm'] ?? null,
            'bpm_exact'      => $data['bpm_exact'] ?? null,
            'game_speed'     => $data['game_speed'] ?? null,
            'difficulty'     => $data['difficulty'],
            'scene'          => $data['scene'] ?? null,
            'scene_auto'     => $data['scene_auto'] ?? null,
            'fx_auto'        => $data['fx_auto'] ?? null,
            'file_path'      => $data['file_path'] ?? null,
            'audio_sha256'   => $data['audio_sha256'] ?? null,
            'generator_seed' => $data['generator_seed'],
            'is_public'      => ($data['is_public'] ?? false) ? 1 : 0,
            'chart_json'     => $chartJson,
            'analysis_json'  => $data['analysis_json'] ?? null,
            'chart_status'   => $chartJson !== null ? 'ready' : 'none',
            'chart_version'  => $chartJson !== null ? ($data['chart_version'] ?? null) : null,
            'chart_hash'     => $chartJson !== null ? hash('sha256', $chartJson) : null,
            'difficulty_ceiling' => $data['difficulty_ceiling'] ?? null,
            'is_official'    => ($data['is_official'] ?? false) ? 1 : 0,
            'is_secret'      => ($data['is_secret'] ?? false) ? 1 : 0,
            'official_slug'  => $data['official_slug'] ?? null,
        ]);
        $id = (int) $pdo->lastInsertId();
        $created = self::findById($id);
        if ($created === null) {
            throw new RuntimeException("Level::create no pudo recuperar la fila recién creada (id={$id}).");
        }
        return $created;
    }

    /**
     * Guarda (o sustituye) el chart y el análisis del nivel.
     * El análisis es opcional: si no llega, se conserva el que hubiera.
     */
    public function updateChart(string $chartJson, ?string $analysisJson, int $chartVersion): void
    {
        $stmt = Database::getInstance()->prepare(
            "UPDATE levels
             SET chart_json = :chart_json,
                 analysis_json = COALESCE(:analysis_json, analysis_json),
                 chart_status = 'ready',
                 chart_version = :chart_version,
                 chart_hash = :chart_hash
             WHERE id = :id",
        );
        $stmt->execute([
            'chart_json'    => $chartJson,
            'analysis_json' => $analysisJson,
            'chart_version' => $chartVersion,
            'chart_hash'    => hash('sha256', $chartJson),
            'id'            => $this->id,
        ]);
        $this->chartStatus = 'ready';
        $this->chartVersion = $chartVersion;
        $this->chartHash = hash('sha256', $chartJson);
    }

    /**
     * Sustituye solo el análisis (hechos musicales), nunca el chart: un análisis
     * más rico del mismo audio no cambia el nivel que se juega ni sus marcas.
     *
     * @return bool true si cambió.
     */
    public function updateAnalysis(string $analysisJson): bool
    {
        $stmt = Database::getInstance()->prepare(
            'UPDATE levels SET analysis_json = :analysis_json WHERE id = :id AND NOT (analysis_json <=> :same)',
        );
        $stmt->execute(['analysis_json' => $analysisJson, 'same' => $analysisJson, 'id' => $this->id]);
        return $stmt->rowCount() > 0;
    }

    /**
     * Actualiza la metadata mostrable de un nivel (no toca audio ni chart). El
     * escenario (T02) es metadata: cambiarlo no cambia el nivel que se juega. Lo
     * mismo el Automático (`scene_auto`, T02.5) y la identidad de los efectos
     * (`fx_auto`, T03.3, ya como texto canónico: Services\FxIdentity), que solo
     * escriben el seeder de oficiales y el analizador, nunca una petición.
     *
     * @param array{title?: string, artist?: ?string, difficulty?: int, file_path?: ?string, scene?: ?string, scene_auto?: ?string, fx_auto?: ?string} $data
     * @return bool  true si cambió algo.
     */
    public function updateMetadata(array $data): bool
    {
        $map = [
            'title' => 'title', 'artist' => 'artist', 'difficulty' => 'difficulty', 'file_path' => 'filePath',
            'scene' => 'scene', 'scene_auto' => 'sceneAuto', 'fx_auto' => 'fxAuto', 'is_secret' => 'isSecret',
        ];
        $sets = [];
        $params = ['id' => $this->id];
        foreach ($map as $column => $property) {
            if (!array_key_exists($column, $data) || $data[$column] === $this->{$property}) {
                continue;
            }
            $sets[] = "{$column} = :{$column}";
            $params[$column] = is_bool($data[$column]) ? (int) $data[$column] : $data[$column];
        }
        if ($sets === []) {
            return false;
        }
        Database::getInstance()->prepare('UPDATE levels SET ' . implode(', ', $sets) . ' WHERE id = :id')->execute($params);
        foreach ($map as $column => $property) {
            if (array_key_exists($column, $params)) {
                $this->{$property} = $data[$column];
            }
        }
        return true;
    }

    /**
     * Sustituye a la vez el audio de un nivel y el chart que le corresponde.
     * Nunca uno sin el otro: un chart solo vale para el audio con el que se
     * generó. Lo usa el seed de oficiales con `--rechart`.
     *
     * @param array{audio_sha256: string, duration_sec: int, duration_ms: int, bpm: int, bpm_exact: float,
     *              game_speed: int, generator_seed: string, chart_json: string, analysis_json: ?string,
     *              chart_version: int, difficulty_ceiling?: ?int} $data
     */
    public function replaceAudioAndChart(array $data): void
    {
        $data += ['difficulty_ceiling' => null];
        Database::getInstance()->prepare(
            "UPDATE levels
             SET audio_sha256 = :audio_sha256, duration_sec = :duration_sec, duration_ms = :duration_ms,
                 bpm = :bpm, bpm_exact = :bpm_exact, game_speed = :game_speed, generator_seed = :generator_seed,
                 chart_json = :chart_json, analysis_json = :analysis_json, difficulty_ceiling = :difficulty_ceiling,
                 chart_status = 'ready', chart_version = :chart_version, chart_hash = :chart_hash
             WHERE id = :id",
        )->execute($data + ['id' => $this->id, 'chart_hash' => hash('sha256', $data['chart_json'])]);
        $this->chartHash = hash('sha256', $data['chart_json']);
        $this->difficultyCeiling = $data['difficulty_ceiling'];
        $this->audioSha256 = $data['audio_sha256'];
        $this->durationSec = $data['duration_sec'];
        $this->durationMs = $data['duration_ms'];
        $this->bpm = $data['bpm'];
        $this->bpmExact = $data['bpm_exact'];
        $this->gameSpeed = $data['game_speed'];
        $this->generatorSeed = $data['generator_seed'];
        $this->chartStatus = 'ready';
        $this->chartVersion = $data['chart_version'];
    }

    /**
     * Fija el hash del audio de un nivel que aún no lo tenía (niveles anteriores
     * a la Ola 3). No sustituye un hash existente: eso cambiaría el audio de un
     * chart ya generado.
     */
    public function setAudioHashIfMissing(string $audioSha256): void
    {
        if ($this->audioSha256 !== null) {
            return;
        }
        $stmt = Database::getInstance()->prepare(
            'UPDATE levels SET audio_sha256 = :sha WHERE id = :id AND audio_sha256 IS NULL',
        );
        $stmt->execute(['sha' => $audioSha256, 'id' => $this->id]);
        $this->audioSha256 = $audioSha256;
    }

    /** El audio del nivel ya está en el servidor, en esa ruta relativa. */
    public function setFilePath(string $filePath): void
    {
        Database::getInstance()->prepare('UPDATE levels SET file_path = :path WHERE id = :id')
            ->execute(['path' => $filePath, 'id' => $this->id]);
        $this->filePath = $filePath;
    }

    /**
     * Fuera del catálogo, de la cola de revisión y del servidor: privado y sin audio.
     * Volver a publicarlo empieza de cero (también su revisión).
     */
    public function withdraw(): void
    {
        Database::getInstance()->prepare(
            "UPDATE levels
             SET is_public = FALSE, pending_public = FALSE, review_pending = FALSE, published_at = NULL, reviewed_at = NULL,
                 file_path = NULL, chart_variants_json = NULL,
                 chart_status = IF(chart_status = 'analyzing', 'none', chart_status)
             WHERE id = :id",
        )->execute(['id' => $this->id]);
        $this->reload();
        Ranking::recomputeForLevel($this->id);
    }

    public function delete(): void
    {
        $stmt = Database::getInstance()->prepare('DELETE FROM levels WHERE id = :id');
        $stmt->execute(['id' => $this->id]);
    }

    /**
     * @param array<string, mixed> $row
     */
    private static function fromRow(array $row): self
    {
        return new self(
            id:                (int) $row['id'],
            userId:            $row['user_id'] === null ? null : (int) $row['user_id'],
            title:             (string) $row['title'],
            artist:            $row['artist'] === null ? null : (string) $row['artist'],
            durationSec:       (int) $row['duration_sec'],
            durationMs:        $row['duration_ms'] === null ? null : (int) $row['duration_ms'],
            bpm:               $row['bpm'] === null ? null : (int) $row['bpm'],
            bpmExact:          $row['bpm_exact'] === null ? null : (float) $row['bpm_exact'],
            gameSpeed:         $row['game_speed'] === null ? null : (int) $row['game_speed'],
            difficulty:        (int) $row['difficulty'],
            difficultyRequested: $row['difficulty_requested'] === null ? null : (int) $row['difficulty_requested'],
            scene:             $row['scene'] === null ? null : (string) $row['scene'],
            sceneAuto:         $row['scene_auto'] === null ? null : (string) $row['scene_auto'],
            fxAuto:            ($row['fx_auto'] ?? null) === null ? null : (string) $row['fx_auto'],
            tone:              ($row['tone'] ?? null) === null ? null : (string) $row['tone'],
            filePath:          $row['file_path'] === null ? null : (string) $row['file_path'],
            audioSha256:       $row['audio_sha256'] === null ? null : (string) $row['audio_sha256'],
            generatorSeed:     (string) $row['generator_seed'],
            isPublic:          (bool) $row['is_public'],
            pendingPublic:     (bool) $row['pending_public'],
            reviewPending:     (bool) $row['review_pending'],
            publishedAt:       $row['published_at'] === null ? null : (string) $row['published_at'],
            reviewedAt:        $row['reviewed_at'] === null ? null : (string) $row['reviewed_at'],
            chartStatus:       (string) $row['chart_status'],
            chartVersion:      $row['chart_version'] === null ? null : (int) $row['chart_version'],
            chartHash:         $row['chart_hash'] === null ? null : (string) $row['chart_hash'],
            difficultyCeiling: $row['difficulty_ceiling'] === null ? null : (int) $row['difficulty_ceiling'],
            hasVariants:       (bool) ($row['has_variants'] ?? false),
            isOfficial:        (bool) $row['is_official'],
            isSecret:          (bool) $row['is_secret'],
            officialSlug:      $row['official_slug'] === null ? null : (string) $row['official_slug'],
            createdAt:         (string) $row['created_at'],
            updatedAt:         (string) $row['updated_at'],
        );
    }
}
