<?php
/**
 * Código común de la API del panel (Hostinger, PHP 8).
 *
 * Todo lo que el dueño guarda vive en una carpeta PRIVADA fuera de public_html,
 * para que no se pueda leer desde la web y no se pierda al volver a publicar el sitio:
 *
 *   ~/domains/motos360.cl/
 *     public_html/          ← el sitio (se reemplaza en cada publicación)
 *       api/                ← estos archivos
 *     motos360-privado/     ← lo crea instalar.php
 *       config.php          ← hash de la clave (nunca la clave en texto)
 *       cambios.json        ← precios, descripciones y fotos editadas
 *       fotos/              ← fotos subidas desde el panel
 *       intentos.json       ← bloqueo por intentos fallidos
 *
 * Si la carpeta privada está en otro lugar, define la variable de entorno MOTOS360_PRIVADO.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    http_response_code(404);
    exit;
}

const MAX_FOTO_BYTES = 5 * 1024 * 1024;
const MAX_INTENTOS = 5;
const BLOQUEO_SEGUNDOS = 15 * 60;
const SESION_SEGUNDOS = 8 * 60 * 60;

function dir_privado(): string
{
    $env = getenv('MOTOS360_PRIVADO');
    if ($env) {
        return rtrim($env, '/');
    }
    // public_html/api → ../../motos360-privado
    return dirname(__DIR__, 2) . '/motos360-privado';
}

function responder(int $codigo, array $datos): never
{
    http_response_code($codigo);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function config(): ?array
{
    $archivo = dir_privado() . '/config.php';
    if (!is_file($archivo)) {
        return null;
    }
    $c = require $archivo;
    return is_array($c) && !empty($c['clave_hash']) ? $c : null;
}

function es_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

function iniciar_sesion(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_name('m360_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/api/',
        'secure' => es_https(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();
    if (!empty($_SESSION['desde']) && time() - $_SESSION['desde'] > SESION_SEGUNDOS) {
        $_SESSION = [];
        session_regenerate_id(true);
    }
}

function autenticado(): bool
{
    iniciar_sesion();
    return !empty($_SESSION['admin']);
}

/** Las acciones que cambian algo solo se aceptan desde el mismo sitio (protección CSRF). */
function exigir_mismo_origen(): void
{
    $host = $_SERVER['HTTP_HOST'] ?? '';
    $origen = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origen !== '' && parse_url($origen, PHP_URL_HOST) !== parse_url('//' . $host, PHP_URL_HOST)) {
        responder(403, ['error' => 'Origen no permitido']);
    }
    if (($_SERVER['HTTP_X_MOTOS360'] ?? '') !== '1') {
        responder(403, ['error' => 'Solicitud no permitida']);
    }
}

function exigir_admin(): void
{
    exigir_mismo_origen();
    if (!autenticado()) {
        responder(401, ['error' => 'Sesión vencida. Vuelve a ingresar.']);
    }
}

function leer_json_body(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 64 * 1024);
    $datos = json_decode($raw ?: '', true);
    return is_array($datos) ? $datos : [];
}

/** Lee un JSON de la carpeta privada. */
function leer_privado(string $nombre, array $porDefecto): array
{
    $archivo = dir_privado() . '/' . $nombre;
    if (!is_file($archivo)) {
        return $porDefecto;
    }
    $datos = json_decode((string) file_get_contents($archivo), true);
    return is_array($datos) ? $datos : $porDefecto;
}

/** Escribe un JSON en la carpeta privada de forma atómica (archivo temporal + rename). */
function escribir_privado(string $nombre, array $datos): void
{
    $dir = dir_privado();
    $tmp = tempnam($dir, '.tmp');
    if ($tmp === false) {
        responder(500, ['error' => 'No se pudo guardar']);
    }
    file_put_contents($tmp, json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
    chmod($tmp, 0640);
    if (!rename($tmp, $dir . '/' . $nombre)) {
        @unlink($tmp);
        responder(500, ['error' => 'No se pudo guardar']);
    }
}

/** Bloqueo simple por IP después de varios intentos fallidos. */
function ip_cliente(): string
{
    return hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'desconocida');
}

function bloqueado(): int
{
    $intentos = leer_privado('intentos.json', []);
    $r = $intentos[ip_cliente()] ?? null;
    if (!$r || ($r['n'] ?? 0) < MAX_INTENTOS) {
        return 0;
    }
    $resta = ($r['t'] ?? 0) + BLOQUEO_SEGUNDOS - time();
    return max(0, $resta);
}

function registrar_intento(bool $ok): void
{
    $intentos = leer_privado('intentos.json', []);
    $ahora = time();
    // Limpia registros viejos
    foreach ($intentos as $k => $r) {
        if (($r['t'] ?? 0) + BLOQUEO_SEGUNDOS < $ahora) {
            unset($intentos[$k]);
        }
    }
    $ip = ip_cliente();
    if ($ok) {
        unset($intentos[$ip]);
    } else {
        $n = ($intentos[$ip]['n'] ?? 0) + 1;
        $intentos[$ip] = ['n' => $n, 't' => $ahora];
    }
    escribir_privado('intentos.json', $intentos);
}
