<?php
// Ficha de un producto o una moto que todavía no tiene página dibujada: se creó o se mostró en el panel después
// de la última publicación. Llega aquí desde _paginas/.htaccess, solo cuando falta el archivo.
// Le pregunta a la API si existe: si existe, entrega la app con su título, descripción y foto (para Google y para
// la vista previa de WhatsApp); si no, 404 real. En la próxima publicación la página queda dibujada y esto no corre.
// Se prueba con Apache real en tests/fichas-nuevas.mjs.

/** GET a la API. Devuelve [código, cuerpo]; código 0 si no respondió. */
function consultar(string $url): array
{
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 3, CURLOPT_TIMEOUT => 5, CURLOPT_HTTPHEADER => ['Accept: application/json']]);
        $cuerpo = curl_exec($c);
        return [(int) curl_getinfo($c, CURLINFO_RESPONSE_CODE), is_string($cuerpo) ? $cuerpo : ''];
    }
    $ctx = stream_context_create(['http' => ['timeout' => 5, 'ignore_errors' => true, 'header' => 'Accept: application/json']]);
    $cuerpo = @file_get_contents($url, false, $ctx);
    $codigo = preg_match('~^HTTP/\S+ (\d{3})~', $http_response_header[0] ?? '', $m) ? (int) $m[1] : 0;
    return [$codigo, is_string($cuerpo) ? $cuerpo : ''];
}

/** Igual que resumen() de src/ui/hooks/usePageMeta.ts: ~155 caracteres sin cortar palabras. */
function resumen(string $texto): string
{
    $limpio = trim((string) preg_replace('/\s+/u', ' ', $texto));
    if (!preg_match('/^.{156}/us', $limpio)) return $limpio;
    preg_match('/^.{155}/us', $limpio, $m);
    return preg_replace('/\s+\S*$/u', '', $m[0]) . '…';
}

$esc = fn(string $t): string => htmlspecialchars($t, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$ruta = (string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
$html = is_file(__DIR__ . '/spa.html') ? (string) file_get_contents(__DIR__ . '/spa.html') : '';

// La dirección de la API y la del sitio las deja el build en spa.html
$api = preg_match('/<meta name="motos360:api" content="([^"]+)"/', $html, $m) ? rtrim(html_entity_decode($m[1]), '/') : '';
$sitio = preg_match('/<meta name="motos360:sitio" content="([^"]+)"/', $html, $m) ? html_entity_decode($m[1]) : '';

if (!preg_match('~^/(producto|motos)/([a-z0-9][a-z0-9-]*)$~', $ruta, $partes) || $api === '' || $sitio === '') {
    require __DIR__ . '/404.php';
    exit;
}
[, $tipo, $slug] = $partes;
[$codigo, $cuerpo] = consultar("$api/v1/" . ($tipo === 'motos' ? 'motos' : 'productos') . "/$slug");
$item = $codigo === 200 ? json_decode($cuerpo, true) : null;

if ($codigo === 404 || $codigo === 400) {
    require __DIR__ . '/404.php';
    exit;
}

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');

if (!is_array($item) || !is_string($item['nombre'] ?? null)) {
    // La API no respondió: la app carga igual y reintenta; el 503 le dice a Google que vuelva después
    http_response_code(503);
    header('Retry-After: 300');
    echo $html;
    exit;
}

// Título y descripción: los mismos que pone la app en ProductDetailPage y MotosPages
$marca = ($item['marca'] ?? '') === 'Genérico' ? '' : (string) ($item['marca'] ?? '');
$titulo = ($tipo === 'motos' ? trim($marca . ' ' . ($item['modelo'] ?? '')) : $item['nombre']) . ' | Motos 360';
$descripcion = resumen((string) (($item['descripcion'] ?? '') ?: trim("{$item['nombre']} $marca") . ' en Motos 360, con despacho a todo Chile y retiro en el local.'));
$foto = (string) ($item['imagenLg'] ?? $item['imagen'] ?? $item['imagenPrincipal'] ?? '/brand/og-image.jpg');
if (!preg_match('~^https?://~', $foto)) $foto = $sitio . $foto;
$url = $sitio . $ruta;

$poner = function (string $patron, string $valor) use (&$html, $esc): void {
    $html = (string) preg_replace_callback($patron, fn($m) => $m[1] . $esc($valor) . $m[2], $html, 1);
};
$poner('/(<title>)[^<]*(<\/title>)/', $titulo);
$poner('/(<meta name="description" content=")[^"]*(")/', $descripcion);
$poner('/(<meta property="og:title" content=")[^"]*(")/', $titulo);
$poner('/(<meta property="og:description" content=")[^"]*(")/', $descripcion);
$poner('/(<meta property="og:image" content=")[^"]*(")/', $foto);
// spa.html parte con noindex; en staging se queda así (el build no pone data-indexar)
if (strpos($html, 'data-indexar') !== false) $poner('/(<meta name="robots" content=")[^"]*(")/', 'index, follow');
$enlaces = '<link rel="canonical" href="' . $esc($url) . "\" />\n    <meta property=\"og:url\" content=\"" . $esc($url) . '" />';
echo str_replace('</head>', "    $enlaces\n  </head>", $html);
