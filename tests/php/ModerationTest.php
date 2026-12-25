<?php
declare(strict_types=1);

/**
 * T07: publicar las canciones de los jugadores y moderarlas. Bloqueos y cupos, el
 * interruptor "Revisar antes de publicar", aprobar, retirar, permitir de nuevo,
 * bloquear autores, borrar y cambiar el nombre de un nivel propio.
 */

use App\Controllers\Api\LevelApiController;
use App\Controllers\Api\MeApiController;
use App\Controllers\Api\ModerationApiController;
use App\Controllers\Api\ProgressApiController;
use App\Core\AuthContext;
use App\Core\Database;
use App\Core\Request;
use App\Core\Response;
use App\Core\Router;
use App\Core\ValidationException;
use App\Middleware\ModeratorMiddleware;
use App\Models\AnalysisJob;
use App\Models\AppSetting;
use App\Models\AudioBlock;
use App\Models\Level;
use App\Models\Progress;
use App\Models\Ranking;
use App\Models\User;
use App\Services\LevelPresenter;
use App\Services\ModerationService;
use App\Services\Moderators;
use App\Services\PublishDenied;
use App\Services\PublishPolicy;
use App\Services\PublishService;

require_once __DIR__ . '/fixtures.php';

// --------------------------- Ayudas ---------------------------

/** @param array<string, string> $vars */
function withEnv(array $vars, callable $fn): void
{
    $previous = [];
    foreach ($vars as $name => $value) {
        $previous[$name] = $_ENV[$name] ?? null;
        $_ENV[$name] = $value;
    }
    try {
        $fn();
    } finally {
        foreach ($previous as $name => $value) {
            if ($value === null) {
                unset($_ENV[$name]);
            } else {
                $_ENV[$name] = $value;
            }
        }
    }
}

/** Ejecuta con alguien que modera. */
function asModerator(callable $fn): void
{
    $moderator = makeUser('mod');
    $moderator->setModerator(true);
    $fn($moderator);
}

function draftLevel(User $author, string $seed, string $title = 'Canción de prueba'): Level
{
    AuthContext::set($author);
    $id = decode(store(storeBody(sha($seed), ['title' => $title])))['id'];
    return Level::findById($id);
}

function publicLevel(User $author, string $seed, string $title = 'Canción de prueba'): Level
{
    $level = draftLevel($author, $seed, $title);
    makePublic($level, "levels/{$level->id}.mp3");
    return Level::findById($level->id);
}

/** Nivel analizado por el servidor y a la espera de que su autor confirme. */
function confirmableLevel(User $author, string $seed, string $title = 'Canción de prueba'): Level
{
    $level = draftLevel($author, $seed, $title);
    $level->setFilePath("levels/{$level->id}.mp3");
    Database::getInstance()->prepare("UPDATE levels SET chart_variants_json = '{}', difficulty_ceiling = 3 WHERE id = :id")
        ->execute(['id' => $level->id]);
    return Level::findById($level->id);
}

/** @param array<string, mixed> $body */
function visibility(Level $level, User $as, bool $public): Response
{
    AuthContext::set($as);
    return (new LevelApiController())->visibility(Request::make('POST', '/', ['is_public' => $public]), ['id' => (string) $level->id]);
}

/** @param array<string, string> $query */
function moderationItems(User $as, array $query): array
{
    AuthContext::set($as);
    return decode((new ModerationApiController())->items(Request::make('GET', '/', [], $query)));
}

function moderate(User $as, string $action, array $params, array $body = []): Response
{
    AuthContext::set($as);
    return (new ModerationApiController())->{$action}(Request::make('POST', '/', $body), $params);
}

function shapeFor(Level $level, ?User $viewer): array
{
    return LevelPresenter::one(Level::findById($level->id), $viewer);
}

function communityIds(): array
{
    return array_map(static fn (Level $l): int => $l->id, Level::findByScope(Level::SCOPE_COMMUNITY, 50));
}

// --------------------------- Quién modera ---------------------------

test('el permiso se da y se quita por nombre o por vout_id, y queda ligado a la persona', function (): void {
    $user = makeUser('Persona');
    $ok = Moderators::set('  @' . strtoupper($user->username) . ' ', true);
    assertSame([$user->id, true], [$ok['user']?->id, $ok['changed']], 'por nombre: sin arroba, sin distinguir mayúsculas');
    $fresh = User::findById($user->id);
    assertTrue(Moderators::includes($fresh) && in_array($user->id, array_map(static fn (User $u) => $u->id, User::moderators()), true), 'modera');
    assertSame(false, Moderators::set($user->username, true)['changed'], 'repetirlo no cambia nada');

    $fresh->update(['username' => 'otro-nombre-' . random_int(1000, 9999)]);
    assertTrue(Moderators::includes(User::findById($user->id)), 'cambiar de nombre no se lo quita');
    $heir = makeUser('x');
    $heir->update(['username' => $user->username]);
    assertSame(false, Moderators::includes(User::findById($heir->id)), 'ni se lo da a quien coja el suyo');

    assertSame(true, Moderators::set($user->voutId, false)['changed'], 'por vout_id');
    assertSame(false, Moderators::includes(User::findById($user->id)));
    assertSame(false, Moderators::includes(null));
});

test('con un nombre que no está, o que tienen dos fichas, no se le da a nadie', function (): void {
    $none = Moderators::set('nadie-se-llama-asi', true);
    assertSame([null, []], [$none['user'], $none['candidates']]);
    assertSame([], Moderators::set('', true)['candidates']);

    $a = makeUser('repe');
    $b = makeUser('y');
    $b->update(['username' => $a->username]);
    $two = Moderators::set($a->username, true);
    assertSame([null, 2], [$two['user'], count($two['candidates'])]);
    assertSame([false, false], [Moderators::includes(User::findById($a->id)), Moderators::includes(User::findById($b->id))]);
    assertSame($b->id, Moderators::set($b->voutId, true)['user']->id, 'el vout_id desempata');
});

test('GET /api/me dice si quien pregunta puede moderar; el perfil público de los demás, no', function (): void {
    asModerator(function (User $moderator): void {
        AuthContext::set($moderator);
        assertSame(true, decode((new MeApiController())->show(Request::make('GET', '/')))['user']['can_moderate']);
        AuthContext::set(makeUser());
        assertSame(false, decode((new MeApiController())->show(Request::make('GET', '/')))['user']['can_moderate']);
        assertTrue(!array_key_exists('can_moderate', $moderator->publicProfile()), 'no se publica quién modera');
    });
});

test('a quien no modera, las rutas de moderación no existen', function (): void {
    asModerator(function (User $moderator): void {
        $next = static fn (): Response => Response::json(['ok' => true]);
        AuthContext::clear();
        assertSame(404, (new ModeratorMiddleware())(Request::make('GET', '/'), $next)->status());
        AuthContext::set(makeUser());
        assertSame(404, (new ModeratorMiddleware())(Request::make('GET', '/'), $next)->status());
        AuthContext::set($moderator);
        assertSame(200, (new ModeratorMiddleware())(Request::make('GET', '/'), $next)->status());
    });
});

// --------------------------- Revisar antes de publicar ---------------------------

test('con la revisión apagada, confirmar publica y queda como nueva sin revisar', function (): void {
    asModerator(function (User $moderator): void {
        AppSetting::setBool(AppSetting::REVIEW_BEFORE_PUBLISH, false);
        $author = makeUser();
        $level = confirmableLevel($author, 'rev-off');
        $body = decode(visibility($level, $author, true));
        assertSame([true, null], [$body['is_public'], $body['moderation']]);
        $fresh = Level::findById($level->id);
        assertTrue($fresh->publishedAt !== null && $fresh->reviewedAt === null, 'publicada y sin revisar');
        assertTrue(in_array($level->id, array_column(moderationItems($moderator, ['filter' => 'new', 'limit' => '50'])['items'], 'id'), true), 'sale en nuevas');
    });
});

test('con la revisión encendida, confirmar la deja esperando: no está en el catálogo hasta aprobarla', function (): void {
    asModerator(function (User $moderator): void {
        AppSetting::setBool(AppSetting::REVIEW_BEFORE_PUBLISH, true);
        $author = makeUser();
        $level = confirmableLevel($author, 'rev-on');
        $body = decode(visibility($level, $author, true));
        assertSame([false, 'review', false], [$body['is_public'], $body['moderation']['state'], $body['publish_ready']]);
        assertTrue(!in_array($level->id, communityIds(), true), 'no sale en el catálogo');
        assertSame(404, (new LevelApiController())->show(
            (static function () { AuthContext::set(makeUser()); return Request::make('GET', '/'); })(),
            ['id' => (string) $level->id],
        )->status(), 'para los demás no existe');

        AuthContext::set($moderator);
        assertSame(200, (new LevelApiController())->show(Request::make('GET', '/'), ['id' => (string) $level->id])->status(), 'quien modera la puede escuchar');
        $first = moderationItems($moderator, ['filter' => 'new'])['items'][0];
        assertSame([$level->id, true], [$first['id'], $first['review_pending']], 'lo que espera va primero');

        $res = decode(moderate($moderator, 'approve', ['id' => (string) $level->id]));
        assertSame([true, false], [$res['level']['is_public'], $res['level']['review_pending']]);
        $fresh = Level::findById($level->id);
        assertTrue($fresh->publishedAt !== null && $fresh->reviewedAt !== null, 'publicada y revisada');
        assertTrue(in_array($level->id, communityIds(), true), 'y en el catálogo');
    });
});

test('sin analizador también se respeta la revisión, y lo de quien modera sale ya y visto', function (): void {
    asModerator(function (User $moderator): void {
        AppSetting::setBool(AppSetting::REVIEW_BEFORE_PUBLISH, true);
        withEnv(['ANALYZER_ENABLED' => 'false'], function () use ($moderator): void {
            $level = draftLevel(makeUser(), 'rev-sin-analizador');
            $result = PublishService::requestPublish($level, "levels/{$level->id}.mp3", (string) $level->audioSha256);
            assertSame(false, $result['analyzing']);
            $fresh = Level::findById($level->id);
            assertSame([false, true], [$fresh->isPublic, $fresh->reviewPending]);

            $own = draftLevel($moderator, 'rev-mod');
            PublishService::requestPublish($own, "levels/{$own->id}.mp3", (string) $own->audioSha256);
            $own = Level::findById($own->id);
            assertTrue($own->isPublic && $own->reviewedAt !== null, 'no se revisa a sí mismo');
        });
    });
});

test('esperando revisión: la dificultad ya está fijada, confirmar otra vez no cambia nada y su autor puede retirarla', function (): void {
    AppSetting::setBool(AppSetting::REVIEW_BEFORE_PUBLISH, true);
    $author = makeUser();
    $level = confirmableLevel($author, 'rev-fija');
    visibility($level, $author, true);
    assertThrows(\DomainException::class, fn () => PublishService::changeDifficulty(Level::findById($level->id), 1));
    assertSame('review', decode(visibility(Level::findById($level->id), $author, true))['moderation']['state']);
    $body = decode(visibility(Level::findById($level->id), $author, false));
    assertSame([false, null, false], [$body['is_public'], $body['moderation'], $body['has_audio']]);
});

test('aprobar una publicada la da por vista sin cambiar cuándo salió; aprobar una retirada dice que ya no está', function (): void {
    asModerator(function (User $moderator): void {
        $author = makeUser();
        $level = publicLevel($author, 'vista');
        Database::getInstance()->exec("UPDATE levels SET published_at = '2026-01-01 10:00:00' WHERE id = {$level->id}");
        moderate($moderator, 'approve', ['id' => (string) $level->id]);
        $fresh = Level::findById($level->id);
        assertSame('2026-01-01 10:00:00', $fresh->publishedAt);
        assertTrue($fresh->reviewedAt !== null, 'vista');

        PublishService::unpublish($fresh);
        assertSame(409, moderate($moderator, 'approve', ['id' => (string) $level->id])->status());
    });
});

// --------------------------- Retirar ---------------------------

test('retirar: fuera del catálogo, audio bloqueado, y su autor ve el motivo y no puede volver a publicarla', function (): void {
    asModerator(function (User $moderator): void {
        $author = makeUser();
        $level = publicLevel($author, 'retirar-mod');
        $res = moderate($moderator, 'remove', ['id' => (string) $level->id], ['reason' => 'copyright']);
        assertSame([200, 1], [$res->status(), decode($res)['removed']]);

        $fresh = Level::findById($level->id);
        assertSame([false, null, null], [$fresh->isPublic, $fresh->filePath, $fresh->publishedAt]);
        assertSame(['state' => 'removed', 'reason' => 'copyright'], shapeFor($fresh, $author)['moderation']);
        assertSame(null, shapeFor($fresh, $moderator)['moderation'], 'a los demás no se les dice nada');

        assertThrows(PublishDenied::class, fn () => PublishPolicy::assertCanStart($author, $fresh, $fresh->audioSha256),
            fn (PublishDenied $e) => assertSame(['audio_blocked', 403], [$e->error, $e->status]));
    });
});

test('el bloqueo es del audio: ni borrar el nivel y resubirlo ni otra cuenta con el mismo archivo lo esquivan', function (): void {
    asModerator(function (User $moderator): void {
        $author = makeUser();
        $other = makeUser('otro');
        $level = publicLevel($author, 'mismo-archivo');
        $copy = publicLevel($other, 'mismo-archivo');
        $res = decode(moderate($moderator, 'remove', ['id' => (string) $level->id], ['reason' => 'content']));
        assertSame(2, $res['removed'], 'la copia de la otra cuenta sale también');
        assertSame(false, Level::findById($copy->id)->isPublic);

        PublishService::delete(Level::findById($level->id));
        $again = draftLevel($author, 'mismo-archivo');
        assertThrows(PublishDenied::class, fn () => PublishPolicy::assertCanStart($author, $again, $again->audioSha256));
        $removed = moderationItems($moderator, ['filter' => 'removed'])['items'];
        assertSame([sha('mismo-archivo'), 'content', $author->username],
            [$removed[0]['audio_sha256'], $removed[0]['reason'], $removed[0]['author']['username']], 'el bloqueo sobrevive al nivel');
    });
});

test('retirar mientras se analiza o espera confirmación: nada llega al catálogo después', function (): void {
    asModerator(function (User $moderator): void {
        withEnv(['ANALYZER_ENABLED' => 'true'], function () use ($moderator): void {
            $author = makeUser();
            $public = publicLevel(makeUser(), 'en-marcha');
            $analyzing = draftLevel($author, 'en-marcha');
            $job = PublishService::requestPublish($analyzing, "levels/{$analyzing->id}.mp3", (string) $analyzing->audioSha256)['job'];
            moderate($moderator, 'remove', ['id' => (string) $public->id], ['reason' => 'other']);
            assertSame('cancelled', AnalysisJob::findById($job->id)->status);
            assertSame(null, Level::findById($analyzing->id)->filePath);
        });

        // Bloqueado entre que quedó lista y que su autor confirma.
        $author = makeUser();
        $ready = confirmableLevel($author, 'bloqueada-antes');
        AudioBlock::add(sha('bloqueada-antes'), 'other', $ready, $moderator);
        assertSame(403, visibility($ready, $author, true)->status());
        assertSame(false, Level::findById($ready->id)->isPublic);
    });
});

test('retirar exige un motivo conocido, y no vale para privados ni oficiales', function (): void {
    asModerator(function (User $moderator): void {
        $level = publicLevel(makeUser(), 'motivo');
        assertThrows(ValidationException::class, fn () => moderate($moderator, 'remove', ['id' => (string) $level->id], ['reason' => 'porque sí']));
        assertThrows(ValidationException::class, fn () => moderate($moderator, 'remove', ['id' => (string) $level->id]));
        $private = draftLevel(makeUser(), 'privado');
        assertSame(409, moderate($moderator, 'remove', ['id' => (string) $private->id], ['reason' => 'other'])->status());
        assertSame(404, moderate($moderator, 'remove', ['id' => '999999999'], ['reason' => 'other'])->status());

        Database::getInstance()->exec("UPDATE levels SET is_official = TRUE, official_slug = 'prueba-mod' WHERE id = {$level->id}");
        assertSame('official', decode(moderate($moderator, 'remove', ['id' => (string) $level->id], ['reason' => 'other']))['error']);
        assertSame(true, Level::findById($level->id)->isPublic);
    });
});

test('permitir de nuevo: su autor puede volver a publicarla, y empieza sin revisar', function (): void {
    asModerator(function (User $moderator): void {
        $author = makeUser();
        $level = publicLevel($author, 'permitir');
        moderate($moderator, 'remove', ['id' => (string) $level->id], ['reason' => 'quality']);
        assertSame(200, moderate($moderator, 'allow', ['sha' => sha('permitir')])->status());
        assertSame(404, moderate($moderator, 'allow', ['sha' => sha('permitir')])->status(), 'ya no estaba');
        $fresh = Level::findById($level->id);
        PublishPolicy::assertCanStart($author, $fresh, $fresh->audioSha256);
        assertSame(null, shapeFor($fresh, $author)['moderation']);
        makePublic($fresh, "levels/{$fresh->id}.mp3");
        assertSame(null, Level::findById($level->id)->reviewedAt);
    });
});

// --------------------------- Autores ---------------------------

test('bloquear a un autor retira lo suyo y no le deja publicar; desbloquearlo le devuelve el permiso', function (): void {
    asModerator(function (User $moderator): void {
        $author = makeUser('spam');
        $a = publicLevel($author, 'spam-1', 'Uno');
        $b = publicLevel($author, 'spam-2', 'Dos');
        $private = draftLevel($author, 'spam-3', 'Tres');
        $res = decode(moderate($moderator, 'block', ['vout' => $author->voutId], ['blocked' => true]));
        assertSame(2, $res['removed']);
        assertSame([false, false], [Level::findById($a->id)->isPublic, Level::findById($b->id)->isPublic]);

        $blocked = User::findById($author->id);
        assertThrows(PublishDenied::class, fn () => PublishPolicy::assertCanStart($blocked, $private, $private->audioSha256),
            fn (PublishDenied $e) => assertSame('author_blocked', $e->error));
        assertSame('author_blocked', shapeFor($private, $blocked)['moderation']['state']);
        assertSame([$author->username], array_column(moderationItems($moderator, ['filter' => 'authors', 'q' => $author->username])['items'], 'username'));

        moderate($moderator, 'block', ['vout' => $author->voutId], ['blocked' => false]);
        PublishPolicy::assertCanStart(User::findById($author->id), $private, $private->audioSha256);
    });
});

test('no se puede bloquear a quien modera ni a quien no existe', function (): void {
    asModerator(function (User $moderator): void {
        assertSame(409, moderate($moderator, 'block', ['vout' => $moderator->voutId], ['blocked' => true])->status());
        assertSame(404, moderate($moderator, 'block', ['vout' => 'nadie'], ['blocked' => true])->status());
    });
});

// --------------------------- Cupos ---------------------------

test('cupos: canciones en el servidor y análisis a la vez por jugador; 0 es sin límite y quien modera no tiene', function (): void {
    asModerator(function (User $moderator): void {
        withEnv(['PUBLISH_MAX_PER_USER' => '2', 'PUBLISH_MAX_ANALYZING' => '1', 'ANALYZER_ENABLED' => 'true'], function () use ($moderator): void {
            $author = makeUser();
            publicLevel($author, 'cupo-1', 'Uno');
            $second = confirmableLevel($author, 'cupo-2', 'Dos');
            $third = draftLevel($author, 'cupo-3', 'Tres');
            assertThrows(PublishDenied::class, fn () => PublishPolicy::assertCanStart($author, $third, $third->audioSha256),
                fn (PublishDenied $e) => assertSame(['quota_levels', 409], [$e->error, $e->status]));
            PublishPolicy::assertCanStart($author, $second, $second->audioSha256);   // volver a subir una suya no cuenta dos veces
            withEnv(['PUBLISH_MAX_PER_USER' => '0'], fn () => PublishPolicy::assertCanStart($author, $third, $third->audioSha256));

            $busy = makeUser();
            $one = draftLevel($busy, 'cola-1', 'Uno');
            PublishService::requestPublish($one, "levels/{$one->id}.mp3", (string) $one->audioSha256);
            $two = draftLevel($busy, 'cola-2', 'Dos');
            assertThrows(PublishDenied::class, fn () => PublishPolicy::assertCanStart($busy, $two, $two->audioSha256),
                fn (PublishDenied $e) => assertSame('quota_analyzing', $e->error));

            publicLevel($moderator, 'mod-1', 'Uno');
            publicLevel($moderator, 'mod-2', 'Dos');
            $own = draftLevel($moderator, 'mod-3', 'Tres');
            PublishPolicy::assertCanStart($moderator, $own, $own->audioSha256);
        });
    });
});

test('T23: lo que se guarda en «Míos» tiene un tope, y una canción que ya estaba no cuenta como nueva', function (): void {
    asModerator(function (User $moderator): void {
        withEnv(['LEVELS_MAX_PER_USER' => '2'], function () use ($moderator): void {
            $author = makeUser();
            draftLevel($author, 'tope-1', 'Uno');
            draftLevel($author, 'tope-2', 'Dos');
            $third = store(storeBody(sha('tope-3'), ['title' => 'Tres']));
            assertSame(409, $third->status());
            assertSame('quota_mine', decode($third)['error']);
            assertSame(200, store(storeBody(sha('tope-1'), ['title' => 'Uno']))->status());
            withEnv(['LEVELS_MAX_PER_USER' => '0'], fn () => assertSame(201, store(storeBody(sha('tope-3')))->status()));

            foreach (['a', 'b', 'c'] as $n) {
                draftLevel($moderator, "tope-mod-{$n}", $n);
            }
        });
    });
});

test('T23: una canción más larga de lo que aguanta el analizador no se publica, y su autor lo sabe antes de subirla', function (): void {
    withEnv(['PUBLISH_MAX_MINUTES' => '7'], function (): void {
        $author = makeUser();
        $level = draftLevel($author, 'larga', 'Larga');
        assertSame(null, LevelPresenter::one($level, $author)['publish_max_minutes']);
        $db = Database::getInstance();
        foreach ([420_000 => null, 420_500 => 7] as $ms => $expected) {
            $db->prepare('UPDATE levels SET duration_ms = :ms WHERE id = :id')->execute(['ms' => $ms, 'id' => $level->id]);
            $fresh = Level::findById($level->id);
            assertSame($expected, LevelPresenter::one($fresh, $author)['publish_max_minutes']);
        }
        assertSame(null, LevelPresenter::one($fresh, makeUser())['publish_max_minutes'], 'a los demás no les dice nada');
        assertThrows(PublishDenied::class, fn () => PublishPolicy::assertCanStart($author, $fresh, $fresh->audioSha256),
            fn (PublishDenied $e) => assertSame(['too_long', 409], [$e->error, $e->status]));
        withEnv(['PUBLISH_MAX_MINUTES' => '0'], fn () => PublishPolicy::assertCanStart($author, $fresh, $fresh->audioSha256));
    });
});

// --------------------------- Listas ---------------------------

test('las listas de moderación solo traen lo que pasó por publicar: ni oficiales ni privados de otros', function (): void {
    asModerator(function (User $moderator): void {
        $author = makeUser('lista');
        $public = publicLevel($author, 'lista-pub', 'Zarzuela 100%');
        $private = draftLevel($author, 'lista-priv', 'Secreta');
        $ready = confirmableLevel($author, 'lista-ready', 'Casi');
        foreach (['new', 'public'] as $filter) {
            $ids = array_column(moderationItems($moderator, ['filter' => $filter, 'limit' => '50'])['items'], 'id');
            assertTrue(in_array($public->id, $ids, true), "{$filter}: la publicada");
            assertTrue(!in_array($private->id, $ids, true) && !in_array($ready->id, $ids, true), "{$filter}: nada privado");
        }
        foreach (moderationItems($moderator, ['filter' => 'public', 'limit' => '50'])['items'] as $item) {
            assertSame(false, $item['is_official']);
        }
        // Por título, por autor, y los comodines de LIKE son texto.
        assertSame([$public->id], array_column(moderationItems($moderator, ['filter' => 'public', 'q' => 'zarzuela 100%'])['items'], 'id'));
        assertSame([$public->id], array_column(moderationItems($moderator, ['filter' => 'public', 'q' => $author->username])['items'], 'id'));
        assertSame(0, moderationItems($moderator, ['filter' => 'public', 'q' => '10_%%'])['total']);
        assertThrows(ValidationException::class, fn () => moderationItems($moderator, ['filter' => 'private']));
    });
});

test('el resumen cuenta lo nuevo, dice el interruptor y lo que ocupan los audios; cambiarlo lo devuelve cambiado', function (): void {
    asModerator(function (User $moderator): void {
        AuthContext::set($moderator);
        $before = ModerationService::summary();
        publicLevel(makeUser(), 'resumen');
        AuthContext::set($moderator);
        assertSame($before['counts']['new'] + 1, ModerationService::summary()['counts']['new']);
        assertTrue(is_int($before['storage']['files']) && is_int($before['storage']['bytes']), 'disco');
        assertSame(true, decode(moderate($moderator, 'settings', [], ['review_before_publish' => true]))['summary']['review_before_publish']);
        assertSame(false, decode(moderate($moderator, 'settings', [], ['review_before_publish' => false]))['summary']['review_before_publish']);
    });
});

// --------------------------- Nivel propio: borrar y nombre ---------------------------

test('borrar un nivel propio sin publicar se lleva sus marcas y recalcula el ranking; el de otro no existe', function (): void {
    $author = makeUser();
    $level = draftLevel($author, 'borrar');
    Progress::upsert($author->id, $level->id, 80, 4000);
    Ranking::recompute($author->id);
    $controller = new LevelApiController();

    AuthContext::set(makeUser());
    assertSame(404, $controller->destroy(Request::make('DELETE', '/'), ['id' => (string) $level->id])->status());
    AuthContext::set($author);
    assertSame(204, $controller->destroy(Request::make('DELETE', '/'), ['id' => (string) $level->id])->status());
    assertSame(null, Level::findById($level->id));
    assertSame(0, Ranking::findByUser($author->id)->totalPoints);
});

test('uno publicado o esperando revisión no se borra: se retira primero', function (): void {
    $author = makeUser();
    $level = publicLevel($author, 'borrar-publico');
    AuthContext::set($author);
    assertSame(409, (new LevelApiController())->destroy(Request::make('DELETE', '/'), ['id' => (string) $level->id])->status());
    PublishService::unpublish($level);
    assertSame(204, (new LevelApiController())->destroy(Request::make('DELETE', '/'), ['id' => (string) $level->id])->status());
});

test('nombre y artista se cambian antes de publicar, con sus límites; publicado ya no', function (): void {
    $author = makeUser();
    $level = draftLevel($author, 'nombre', '01 - track');
    $controller = new LevelApiController();
    $change = static fn (array $body) => $controller->changeDetails(Request::make('POST', '/', $body), ['id' => (string) $level->id]);

    AuthContext::set($author);
    $body = decode($change(['title' => '  La buena ', 'artist' => ' Alguien ']))['level'];
    assertSame(['La buena', 'Alguien'], [$body['title'], $body['artist']]);
    assertSame(null, decode($change(['title' => 'La buena', 'artist' => '']))['level']['artist']);
    assertThrows(ValidationException::class, fn () => $change(['title' => '   ']));
    assertThrows(ValidationException::class, fn () => $change(['title' => str_repeat('a', 121)]));

    AuthContext::set(makeUser());
    assertSame(404, $change(['title' => 'Ajena'])->status());

    makePublic(Level::findById($level->id), "levels/{$level->id}.mp3");
    AuthContext::set($author);
    assertSame(409, $change(['title' => 'Otra cosa'])->status());
});

// --------------------------- Marcas y HEAD ---------------------------

test('solo se guardan marcas de un nivel que quien juega puede ver', function (): void {
    $author = makeUser();
    $level = draftLevel($author, 'marcas');
    $post = static function (User $as) use ($level): int {
        AuthContext::set($as);
        return (new ProgressApiController())->store(Request::make('POST', '/', ['level_id' => $level->id, 'percentage' => 50, 'points' => 100, 'scoring' => \App\Services\Scoring::VERSION]))->status();
    };
    assertSame(200, $post($author));
    assertSame(404, $post(makeUser()), 'el privado de otro no existe');
    makePublic($level, "levels/{$level->id}.mp3");
    assertSame(200, $post(makeUser()));
    PublishService::unpublish(Level::findById($level->id));
    assertSame(404, $post(makeUser()), 'retirado');
});

test('el ranking global cuenta solo lo publicado: entra al publicar o aprobar y sale al retirar', function (): void {
    $author = makeUser();
    $player = makeUser();
    $total = static fn (User $u): array => [Ranking::findByUser($u->id)->totalPoints, Ranking::findByUser($u->id)->levelsPlayed];
    $listed = static fn (User $u): bool => in_array($u->id, array_map(static fn (Ranking $r): int => $r->userId, Ranking::topN(50)), true);
    $post = static function (User $who, Level $level, int $points): void {
        AuthContext::set($who);
        $status = (new ProgressApiController())->store(Request::make('POST', '/', ['level_id' => $level->id, 'percentage' => 50, 'points' => $points, 'scoring' => \App\Services\Scoring::VERSION]))->status();
        assertSame(200, $status);
    };

    $level = draftLevel($author, 'justo');
    $post($author, $level, 600);
    assertSame([0, 0], $total($author), 'su nivel privado no suma');
    assertSame(false, $listed($author), 'ni sale en la lista con cero');

    makePublic($level, "levels/{$level->id}.mp3");
    assertSame([600, 1], $total($author), 'publicado, sí');
    assertSame(true, $listed($author));
    $post($player, $level, 400);

    $other = publicLevel($author, 'justo-2', 'Otra canción');
    $post($player, $other, 30);
    assertSame([430, 2], $total($player));

    PublishService::unpublish(Level::findById($level->id));
    assertSame([30, 1], $total($player), 'retirado por su autor deja de contar, y solo ese');
    assertSame([0, 0], $total($author));
    assertSame(400, Progress::findByUserAndLevel($player->id, $level->id)->points, 'la marca se guarda');

    asModerator(function (User $moderator) use ($other, $player, $total): void {
        ModerationService::remove(Level::findById($other->id), 'other', $moderator);
        assertSame([0, 0], $total($player), 'retirado por moderación, tampoco');
    });

    $waiting = confirmableLevel($author, 'justo-3', 'Tercera canción');
    $post($author, $waiting, 500);
    $waiting->goPublic(awaitReview: true, reviewed: false);
    assertSame([0, 0], $total($author), 'esperando revisión aún no');
    $waiting->approve();
    assertSame([500, 1], $total($author), 'aprobado, sí');
});

test('HEAD responde como su GET', function (): void {
    $router = new Router();
    $router->get('/hola', static fn (): Response => Response::json(['ok' => true]));
    $router->post('/solo-post', static fn (): Response => Response::json(['ok' => true]));
    assertSame(200, $router->dispatch(Request::make('HEAD', '/hola'))->status());
    assertSame(405, $router->dispatch(Request::make('HEAD', '/solo-post'))->status());
});

test('la BD impide un nivel esperando revisión sin audio o ya público', function (): void {
    $level = publicLevel(makeUser(), 'check-review');
    $pdo = Database::getInstance();
    assertThrows(\PDOException::class, fn () => $pdo->exec("UPDATE levels SET review_pending = TRUE WHERE id = {$level->id}"));
    $private = draftLevel(makeUser(), 'check-review-2');
    assertThrows(\PDOException::class, fn () => $pdo->exec("UPDATE levels SET review_pending = TRUE WHERE id = {$private->id}"));
});
