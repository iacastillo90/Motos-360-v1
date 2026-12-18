<?php
/**
 * Sirve una foto subida desde el panel (las fotos viven en la carpeta privada,
 * así no se pierden al volver a publicar el sitio).
 */
declare(strict_types=1);
require __DIR__ . '/_comun.php';

$f = is_string($_GET['f'] ?? null) ? $_GET['f'] : '';
if (!preg_match('/^[a-f0-9]{24}(-480)?\.(webp|jpg)$/', $f)) {
    http_response_code(404);
    exit;
}
$ruta = dir_privado() . '/fotos/' . $f;
if (!is_file($ruta)) {
    http_response_code(404);
    exit;
}
header_remove('Cache-Control');
header('Content-Type: ' . (str_ends_with($f, '.webp') ? 'image/webp' : 'image/jpeg'));
header('Content-Length: ' . filesize($ruta));
// El nombre es único y nunca cambia: se puede guardar en caché un año.
header('Cache-Control: public, max-age=31536000, immutable');
header('X-Content-Type-Options: nosniff');
readfile($ruta);
