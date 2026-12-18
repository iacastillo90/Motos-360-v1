<?php
/**
 * Cambios que el dueño hizo sobre el catálogo publicado.
 *
 *   GET  (público)  → { productos: { id: cambios }, motos: { id: cambios } }
 *   POST (admin)    → { tipo: "producto"|"moto", id, cambios: {...} }  guarda
 *                     { tipo, id, restaurar: true }                    vuelve al original
 *
 * Campos que se pueden cambiar: nombre (título), precio, precioOferta, descripcion, foto, oculto.
 * Solo se guarda lo que cambió; el resto sigue saliendo del catálogo del sitio.
 */
declare(strict_types=1);
require __DIR__ . '/_comun.php';

const MAX_PRECIO = 500000000;
const MAX_DESCRIPCION = 3000;
const MIN_TITULO = 3;
const MAX_TITULO = 120;
const MAX_ENTRADAS = 2000;
const PATRON_FOTO = '#^/api/foto\.php\?f=[a-f0-9]{24}(-480)?\.(webp|jpg)$#';

function vacio(): array
{
    return ['productos' => new stdClass(), 'motos' => new stdClass()];
}

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($metodo === 'GET') {
    $datos = is_dir(dir_privado()) ? leer_privado('cambios.json', []) : [];
    responder(200, [
        'productos' => (object) ($datos['productos'] ?? []),
        'motos' => (object) ($datos['motos'] ?? []),
        'actualizado' => $datos['actualizado'] ?? null,
    ]);
}
if ($metodo !== 'POST') {
    responder(405, ['error' => 'Método no permitido']);
}

exigir_admin();
$body = leer_json_body();

$tipo = $body['tipo'] ?? '';
$grupo = $tipo === 'producto' ? 'productos' : ($tipo === 'moto' ? 'motos' : null);
$id = is_string($body['id'] ?? null) ? $body['id'] : '';
if ($grupo === null || !preg_match('/^[a-z0-9][a-z0-9-]{0,79}$/', $id)) {
    responder(400, ['error' => 'Producto no válido']);
}

$datos = leer_privado('cambios.json', []);
$datos['productos'] = $datos['productos'] ?? [];
$datos['motos'] = $datos['motos'] ?? [];

if (!empty($body['restaurar'])) {
    unset($datos[$grupo][$id]);
} else {
    $c = is_array($body['cambios'] ?? null) ? $body['cambios'] : [];
    $limpio = [];

    if (array_key_exists('nombre', $c)) {
        if (!is_string($c['nombre'])) {
            responder(400, ['error' => 'Título no válido']);
        }
        $t = trim(preg_replace('/\s+/u', ' ', strip_tags($c['nombre'])) ?? '');
        if (mb_strlen($t) < MIN_TITULO || mb_strlen($t) > MAX_TITULO) {
            responder(400, ['error' => 'El título debe tener entre ' . MIN_TITULO . ' y ' . MAX_TITULO . ' caracteres']);
        }
        $limpio['nombre'] = $t;
    }
    if (array_key_exists('precio', $c)) {
        if (!is_int($c['precio']) || $c['precio'] < 0 || $c['precio'] > MAX_PRECIO) {
            responder(400, ['error' => 'El precio debe ser un número entero en pesos']);
        }
        $limpio['precio'] = $c['precio'];
    }
    if (array_key_exists('precioOferta', $c) && $grupo === 'productos') {
        $o = $c['precioOferta'];
        if ($o !== null && (!is_int($o) || $o <= 0 || $o > MAX_PRECIO)) {
            responder(400, ['error' => 'El precio de oferta debe ser un número entero en pesos']);
        }
        if ($o !== null && isset($limpio['precio']) && $o >= $limpio['precio']) {
            responder(400, ['error' => 'La oferta debe ser menor que el precio normal']);
        }
        $limpio['precioOferta'] = $o;
    }
    if (array_key_exists('descripcion', $c)) {
        if (!is_string($c['descripcion'])) {
            responder(400, ['error' => 'Descripción no válida']);
        }
        $d = trim(strip_tags($c['descripcion']));
        if (mb_strlen($d) > MAX_DESCRIPCION) {
            responder(400, ['error' => 'La descripción es muy larga (máximo ' . MAX_DESCRIPCION . ' caracteres)']);
        }
        $limpio['descripcion'] = $d;
    }
    if (array_key_exists('foto', $c)) {
        $f = $c['foto'];
        if ($f !== null) {
            if (!is_array($f) || !is_string($f['grande'] ?? null) || !is_string($f['chica'] ?? null)
                || !preg_match(PATRON_FOTO, $f['grande']) || !preg_match(PATRON_FOTO, $f['chica'])) {
                responder(400, ['error' => 'Foto no válida']);
            }
            $limpio['foto'] = ['grande' => $f['grande'], 'chica' => $f['chica']];
        }
    }
    if (array_key_exists('oculto', $c)) {
        $limpio['oculto'] = (bool) $c['oculto'];
    }

    if ($limpio === []) {
        unset($datos[$grupo][$id]);
    } else {
        if (!isset($datos[$grupo][$id]) && count($datos['productos']) + count($datos['motos']) >= MAX_ENTRADAS) {
            responder(400, ['error' => 'Demasiados cambios guardados']);
        }
        $limpio['editado'] = date('c');
        $datos[$grupo][$id] = $limpio;
    }
}

$datos['actualizado'] = date('c');
escribir_privado('cambios.json', $datos);
responder(200, [
    'ok' => true,
    'productos' => (object) $datos['productos'],
    'motos' => (object) $datos['motos'],
    'actualizado' => $datos['actualizado'],
]);
