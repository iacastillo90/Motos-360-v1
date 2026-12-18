<?php
/**
 * Instalación del panel (se usa una sola vez).
 *
 * 1. En el Administrador de archivos de Hostinger, crea la carpeta  motos360-privado
 *    AL LADO de public_html (no dentro).
 * 2. Dentro, crea el archivo  codigo-instalacion.txt  y escribe en él un código cualquiera
 *    (por ejemplo, 8 letras o números). Ese código prueba que tienes acceso al hosting.
 * 3. Abre https://motos360.cl/api/instalar.php, escribe ese código y la clave del panel.
 *
 * El script guarda solo el hash de la clave en motos360-privado/config.php, borra el código
 * y deja de funcionar. Para cambiar la clave después, borra config.php y repite los pasos.
 */
declare(strict_types=1);
require __DIR__ . '/_comun.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');

$dir = dir_privado();
$archivoCodigo = $dir . '/codigo-instalacion.txt';
$mensaje = '';
$listo = false;

function pagina(string $cuerpo): never
{
    echo '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="robots" content="noindex"><title>Instalar panel · Motos 360</title><style>'
        . 'body{background:#0A0A0C;color:#F4F4F6;font-family:system-ui,sans-serif;max-width:440px;margin:40px auto;padding:0 20px}'
        . 'h1{font-size:22px;text-transform:uppercase;letter-spacing:.04em}h1 span{color:#F05212}'
        . 'label{display:block;margin:16px 0 6px;font-size:13px;color:#8A8AA3}'
        . 'input{width:100%;box-sizing:border-box;padding:12px;background:#140B06;border:1px solid #333;color:#F4F4F6;border-radius:8px;font-size:16px}'
        . 'button{margin-top:20px;width:100%;padding:14px;background:#F05212;border:0;color:#fff;font-weight:700;border-radius:8px;font-size:15px;cursor:pointer}'
        . '.msg{padding:12px;border-radius:8px;background:#2a1208;border:1px solid #F05212;margin-top:16px}'
        . 'a{color:#FF6900}code{color:#FF6900}</style></head><body>' . $cuerpo . '</body></html>';
    exit;
}

if (config() !== null) {
    pagina('<h1>Panel <span>instalado</span></h1><p>El panel ya tiene clave. Entra en <a href="/admin">/admin</a>.</p>'
        . '<p style="color:#8A8AA3;font-size:14px">Para cambiar la clave, borra <code>motos360-privado/config.php</code> y vuelve a instalar.</p>');
}

if (!is_file($archivoCodigo)) {
    pagina('<h1>Instalar <span>panel</span></h1><p>Falta el código de instalación.</p><ol style="line-height:1.6">'
        . '<li>En el Administrador de archivos de Hostinger, crea la carpeta <code>motos360-privado</code> al lado de <code>public_html</code> (no dentro).</li>'
        . '<li>Dentro, crea el archivo <code>codigo-instalacion.txt</code> con un código cualquiera.</li>'
        . '<li>Vuelve a cargar esta página.</li></ol>');
}

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $espera = bloqueado();
    $codigo = trim((string) file_get_contents($archivoCodigo));
    $dado = trim((string) ($_POST['codigo'] ?? ''));
    $clave = (string) ($_POST['clave'] ?? '');
    $clave2 = (string) ($_POST['clave2'] ?? '');
    if ($espera > 0) {
        $mensaje = 'Demasiados intentos. Espera ' . ceil($espera / 60) . ' minutos.';
    } elseif ($codigo === '' || !hash_equals($codigo, $dado)) {
        registrar_intento(false);
        $mensaje = 'El código no coincide con codigo-instalacion.txt.';
    } elseif (mb_strlen($clave) < 10) {
        $mensaje = 'La clave debe tener al menos 10 caracteres.';
    } elseif ($clave !== $clave2) {
        $mensaje = 'Las dos claves no coinciden.';
    } else {
        $hash = password_hash($clave, PASSWORD_DEFAULT);
        $php = "<?php\n// Generado por instalar.php. Solo contiene el hash de la clave del panel.\nreturn " . var_export(['clave_hash' => $hash, 'creado' => date('c')], true) . ";\n";
        if (file_put_contents($dir . '/config.php', $php) === false) {
            $mensaje = 'No se pudo escribir config.php. Revisa los permisos de la carpeta motos360-privado.';
        } else {
            @chmod($dir . '/config.php', 0640);
            @unlink($archivoCodigo);
            registrar_intento(true);
            $listo = true;
        }
    }
}

if ($listo) {
    pagina('<h1>Panel <span>listo</span></h1><p>La clave quedó guardada. Ya puedes entrar en <a href="/admin">/admin</a>.</p>');
}

pagina('<h1>Instalar <span>panel</span></h1>'
    . '<p style="color:#8A8AA3;font-size:14px">Crea la clave con la que el dueño entrará a /admin.</p>'
    . ($mensaje ? '<div class="msg">' . htmlspecialchars($mensaje) . '</div>' : '')
    . '<form method="post" autocomplete="off">'
    . '<label for="codigo">Código de codigo-instalacion.txt</label><input id="codigo" name="codigo" required>'
    . '<label for="clave">Clave del panel (mínimo 10 caracteres)</label><input id="clave" name="clave" type="password" minlength="10" required autocomplete="new-password">'
    . '<label for="clave2">Repite la clave</label><input id="clave2" name="clave2" type="password" minlength="10" required autocomplete="new-password">'
    . '<button type="submit">Guardar clave</button></form>');
