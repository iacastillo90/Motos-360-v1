<?php
/**
 * Sube una foto desde el panel (solo admin).
 * POST multipart con el campo "foto" (jpg, png o webp, máximo 5 MB).
 * La imagen se vuelve a dibujar con GD (se descarta cualquier contenido extra del archivo)
 * y se guarda en dos tamaños: 1200 px (ficha) y 480 px (tarjetas).
 * Responde { grande, chica } con las URLs para usar en cambios.php.
 */
declare(strict_types=1);
require __DIR__ . '/_comun.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    responder(405, ['error' => 'Método no permitido']);
}
exigir_admin();

$archivo = $_FILES['foto'] ?? null;
if (!$archivo || !is_array($archivo) || ($archivo['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    $err = $archivo['error'] ?? UPLOAD_ERR_NO_FILE;
    $msg = in_array($err, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? 'La foto pesa más de 5 MB' : 'No llegó la foto';
    responder(400, ['error' => $msg]);
}
if ($archivo['size'] > MAX_FOTO_BYTES) {
    responder(400, ['error' => 'La foto pesa más de 5 MB']);
}
if (!is_uploaded_file($archivo['tmp_name'])) {
    responder(400, ['error' => 'No llegó la foto']);
}

$info = @getimagesize($archivo['tmp_name']);
$tipos = [IMAGETYPE_JPEG => 'imagecreatefromjpeg', IMAGETYPE_PNG => 'imagecreatefrompng', IMAGETYPE_WEBP => 'imagecreatefromwebp'];
if (!$info || !isset($tipos[$info[2]])) {
    responder(400, ['error' => 'Formato no válido. Usa JPG, PNG o WEBP.']);
}
[$ancho, $alto] = $info;
if ($ancho < 200 || $alto < 200 || $ancho > 10000 || $alto > 10000) {
    responder(400, ['error' => 'La foto debe medir entre 200 y 10.000 píxeles por lado']);
}
if (!function_exists('imagecreatetruecolor') || !function_exists($tipos[$info[2]])) {
    responder(500, ['error' => 'El servidor no puede procesar imágenes (falta GD)']);
}

$origen = @($tipos[$info[2]])($archivo['tmp_name']);
if (!$origen) {
    responder(400, ['error' => 'No se pudo leer la foto']);
}

$dir = dir_privado() . '/fotos';
if (!is_dir($dir) && !mkdir($dir, 0750, true)) {
    responder(500, ['error' => 'No se pudo guardar la foto']);
}

$usaWebp = function_exists('imagewebp');
$ext = $usaWebp ? 'webp' : 'jpg';
$nombre = bin2hex(random_bytes(12));

/** Redimensiona sin agrandar y guarda. Fondo blanco para PNG con transparencia en JPG. */
function guardar($origen, int $ancho, int $alto, int $max, string $destino, bool $webp): bool
{
    $escala = min(1, $max / max($ancho, $alto));
    $w = max(1, (int) round($ancho * $escala));
    $h = max(1, (int) round($alto * $escala));
    $lienzo = imagecreatetruecolor($w, $h);
    if ($webp) {
        imagealphablending($lienzo, false);
        imagesavealpha($lienzo, true);
        imagefill($lienzo, 0, 0, imagecolorallocatealpha($lienzo, 0, 0, 0, 127));
    } else {
        imagefill($lienzo, 0, 0, imagecolorallocate($lienzo, 255, 255, 255));
    }
    imagecopyresampled($lienzo, $origen, 0, 0, 0, 0, $w, $h, $ancho, $alto);
    $ok = $webp ? imagewebp($lienzo, $destino, 82) : imagejpeg($lienzo, $destino, 85);
    imagedestroy($lienzo);
    return $ok;
}

$okG = guardar($origen, $ancho, $alto, 1200, "$dir/$nombre.$ext", $usaWebp);
$okC = guardar($origen, $ancho, $alto, 480, "$dir/$nombre-480.$ext", $usaWebp);
imagedestroy($origen);
if (!$okG || !$okC) {
    responder(500, ['error' => 'No se pudo guardar la foto']);
}

responder(200, [
    'grande' => "/api/foto.php?f=$nombre.$ext",
    'chica' => "/api/foto.php?f=$nombre-480.$ext",
]);
