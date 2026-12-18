<?php
/**
 * Sesión del panel.
 *   GET                       → { autenticado, configurado }
 *   POST { accion: "login", clave } → entra
 *   POST { accion: "logout" }       → sale
 */
declare(strict_types=1);
require __DIR__ . '/_comun.php';

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($metodo === 'GET') {
    responder(200, ['autenticado' => autenticado(), 'configurado' => config() !== null]);
}
if ($metodo !== 'POST') {
    responder(405, ['error' => 'Método no permitido']);
}

exigir_mismo_origen();
$body = leer_json_body();
$accion = $body['accion'] ?? '';

if ($accion === 'logout') {
    iniciar_sesion();
    $_SESSION = [];
    session_destroy();
    responder(200, ['autenticado' => false]);
}

if ($accion !== 'login') {
    responder(400, ['error' => 'Acción no válida']);
}

$config = config();
if ($config === null) {
    responder(503, ['error' => 'El panel todavía no está instalado. Abre /api/instalar.php.']);
}

$espera = bloqueado();
if ($espera > 0) {
    responder(429, ['error' => 'Demasiados intentos. Espera ' . ceil($espera / 60) . ' minutos.']);
}

$clave = is_string($body['clave'] ?? null) ? $body['clave'] : '';
// Pausa fija para frenar ataques de fuerza bruta.
usleep(400000);
if ($clave === '' || !password_verify($clave, $config['clave_hash'])) {
    registrar_intento(false);
    responder(401, ['error' => 'Clave incorrecta']);
}

registrar_intento(true);
iniciar_sesion();
session_regenerate_id(true);
$_SESSION['admin'] = true;
$_SESSION['desde'] = time();
responder(200, ['autenticado' => true]);
