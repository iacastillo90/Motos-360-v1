<?php
// Página no encontrada: responde 404 real (los agentes y buscadores toman un 200 como "esta página existe").
http_response_code(404);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
header('X-Robots-Tag: noindex');
$pagina = __DIR__ . '/404.html';
if (is_file($pagina)) {
    readfile($pagina);
} else {
    echo '<!doctype html><meta charset="utf-8"><title>Página no encontrada | Motos 360</title><h1>Página no encontrada</h1><p><a href="/">Volver al inicio</a></p>';
}
