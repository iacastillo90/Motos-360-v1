<?php
/**
 * Servidor MCP de Motos 360 (Model Context Protocol, transporte Streamable HTTP, sin sesión).
 *
 *   POST https://motos360.cl/api/mcp   ← mensajes JSON-RPC 2.0
 *
 * Solo lectura: busca en el catálogo publicado y entrega los datos de contacto. No vende,
 * no reserva ni guarda nada. El catálogo sale de api/_catalogo.json (lo genera el build) con los
 * cambios que el dueño hizo en /admin (cambios.json de la carpeta privada) aplicados al vuelo.
 */
declare(strict_types=1);
require __DIR__ . '/_comun.php';

const MCP_VERSIONES = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const MCP_SERVIDOR = ['name' => 'motos360', 'title' => 'Motos 360 Importadora', 'version' => '1.0.0'];

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id');
header('X-Robots-Tag: noindex');

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($metodo === 'OPTIONS') {
    http_response_code(204);
    exit;
}
if ($metodo !== 'POST') {
    // Este servidor no abre un canal SSE: solo responde a POST.
    header('Allow: POST, OPTIONS');
    responder(405, ['error' => 'Usa POST con JSON-RPC 2.0. Ficha del servidor: /.well-known/mcp/server-card.json']);
}

/* ---------- Catálogo vigente ---------- */

function catalogo(): array
{
    static $c = null;
    if ($c !== null) {
        return $c;
    }
    $base = json_decode((string) @file_get_contents(__DIR__ . '/_catalogo.json'), true);
    if (!is_array($base)) {
        $base = ['productos' => [], 'motos' => [], 'contacto' => [], 'sitio' => ['url' => 'https://motos360.cl']];
    }
    $cambios = leer_privado('cambios.json', ['productos' => [], 'motos' => []]);
    $base['productos'] = aplicar_cambios($base['productos'] ?? [], $cambios['productos'] ?? [], true);
    $base['motos'] = aplicar_cambios($base['motos'] ?? [], $cambios['motos'] ?? [], false);
    return $c = $base;
}

function precio_valido(mixed $n): bool
{
    return (is_int($n) || is_float($n)) && is_finite((float) $n) && $n >= 0;
}

/** Misma lógica que src/data/cambios-servidor.ts. */
function aplicar_cambios(array $items, mixed $cambios, bool $esProducto): array
{
    $cambios = is_array($cambios) ? $cambios : [];
    $salida = [];
    foreach ($items as $it) {
        $c = $cambios[$it['id'] ?? ''] ?? null;
        if (is_array($c)) {
            if (!empty($c['oculto'])) {
                continue;
            }
            if (precio_valido($c['precio'] ?? null)) {
                $it['precio'] = $c['precio'];
            }
            if ($esProducto) {
                if (array_key_exists('precioOferta', $c) && $c['precioOferta'] === null) {
                    unset($it['precioOferta']);
                } elseif (precio_valido($c['precioOferta'] ?? null)) {
                    $it['precioOferta'] = $c['precioOferta'];
                }
                if (isset($it['precioOferta']) && $it['precioOferta'] >= $it['precio']) {
                    unset($it['precioOferta']);
                }
            }
            foreach (['nombre', 'descripcion'] as $campo) {
                if (is_string($c[$campo] ?? null) && trim($c[$campo]) !== '') {
                    $it[$campo] = trim($c[$campo]);
                }
            }
            if (is_array($c['foto'] ?? null) && is_string($c['foto']['grande'] ?? null)) {
                $it[$esProducto ? 'imagenLg' : 'imagenPrincipal'] = $c['foto']['grande'];
            }
        }
        $salida[] = $it;
    }
    return $salida;
}

function url_sitio(string $ruta): string
{
    return rtrim((string) (catalogo()['sitio']['url'] ?? 'https://motos360.cl'), '/') . $ruta;
}

function normalizar(string $t): string
{
    $t = mb_strtolower($t, 'UTF-8');
    return strtr($t, ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n']);
}

function resumen_producto(array $p): array
{
    $precio = $p['precioOferta'] ?? $p['precio'] ?? 0;
    return [
        'id' => $p['id'],
        'nombre' => $p['nombre'],
        'marca' => $p['marca'] ?? '',
        'familia' => $p['categoria'] ?? '',
        'subcategoria' => $p['subcategoria'] ?? '',
        'precioCLP' => $precio ?: null,
        'disponible' => ($p['stock'] ?? 0) > 0,
        'url' => url_sitio('/producto/' . $p['id']),
    ];
}

/* ---------- Herramientas ---------- */

function herramientas(): array
{
    $familias = array_column(catalogo()['familias'] ?? [], 'id');
    $soloLectura = ['readOnlyHint' => true, 'destructiveHint' => false, 'openWorldHint' => false];
    return [
        [
            'name' => 'buscar_productos',
            'title' => 'Buscar productos',
            'description' => 'Busca repuestos, lubricantes y accesorios del catálogo de Motos 360 por texto (nombre, marca o tipo). Devuelve nombre, precio en pesos chilenos (CLP), disponibilidad y enlace a la ficha.',
            'inputSchema' => [
                'type' => 'object',
                'properties' => [
                    'texto' => ['type' => 'string', 'description' => 'Palabras a buscar, por ejemplo "pastillas de freno" o "casco"'],
                    'familia' => ['type' => 'string', 'enum' => $familias, 'description' => 'Limita la búsqueda a una familia'],
                    'limite' => ['type' => 'integer', 'minimum' => 1, 'maximum' => 30, 'description' => 'Máximo de resultados (por defecto 10)'],
                ],
            ],
            'annotations' => $soloLectura,
        ],
        [
            'name' => 'ver_producto',
            'title' => 'Ver ficha de producto',
            'description' => 'Ficha completa de un producto por su id (el que devuelve buscar_productos): descripción, precio, oferta, disponibilidad y enlace para cotizar por WhatsApp.',
            'inputSchema' => [
                'type' => 'object',
                'properties' => ['id' => ['type' => 'string', 'description' => 'Id del producto, por ejemplo "repuestos-frenos-01"']],
                'required' => ['id'],
            ],
            'annotations' => $soloLectura,
        ],
        [
            'name' => 'listar_motos',
            'title' => 'Listar motos 0 km',
            'description' => 'Motos 0 km del showroom de Motos 360 con marca, modelo, año, cilindrada, precio (null = a consultar) y enlace.',
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass()],
            'annotations' => $soloLectura,
        ],
        [
            'name' => 'datos_contacto',
            'title' => 'Datos de contacto',
            'description' => 'Dirección del local, horario, WhatsApp, teléfono, correo e Instagram de Motos 360.',
            'inputSchema' => ['type' => 'object', 'properties' => new stdClass()],
            'annotations' => $soloLectura,
        ],
    ];
}

function ejecutar(string $nombre, array $args): array
{
    $cat = catalogo();
    switch ($nombre) {
        case 'buscar_productos':
            $palabras = array_values(array_filter(preg_split('/\s+/', normalizar((string) ($args['texto'] ?? ''))) ?: []));
            $familia = is_string($args['familia'] ?? null) ? $args['familia'] : '';
            $limite = max(1, min(30, (int) ($args['limite'] ?? 10)));
            $hallados = [];
            foreach ($cat['productos'] as $p) {
                if ($familia !== '' && ($p['categoria'] ?? '') !== $familia) {
                    continue;
                }
                $donde = normalizar(implode(' ', [$p['nombre'] ?? '', $p['marca'] ?? '', $p['subcategoria'] ?? '', $p['descripcion'] ?? '', $p['sku'] ?? '']));
                foreach ($palabras as $w) {
                    if (!str_contains($donde, $w)) {
                        continue 2;
                    }
                }
                $hallados[] = $p;
            }
            return ['total' => count($hallados), 'productos' => array_map('resumen_producto', array_slice($hallados, 0, $limite))];

        case 'ver_producto':
            foreach ($cat['productos'] as $p) {
                if (($p['id'] ?? '') === ($args['id'] ?? null)) {
                    return resumen_producto($p) + [
                        'sku' => $p['sku'] ?? null,
                        'descripcion' => $p['descripcion'] ?? '',
                        'precioNormalCLP' => $p['precio'] ?? null,
                        'especificaciones' => $p['specs'] ?? [],
                        'imagen' => url_sitio($p['imagenLg'] ?? $p['imagen'] ?? ''),
                        'cotizarPorWhatsApp' => 'https://wa.me/' . preg_replace('/\D/', '', (string) ($cat['contacto']['whatsapp'][0]['enlace'] ?? '')) . '?text=' . rawurlencode('Hola Motos 360, quiero cotizar "' . $p['nombre'] . '"'),
                    ];
                }
            }
            throw new InvalidArgumentException('No hay un producto con ese id. Usa buscar_productos para encontrarlo.');

        case 'listar_motos':
            return ['motos' => array_map(fn ($m) => [
                'id' => $m['id'],
                'nombre' => $m['nombre'],
                'marca' => $m['marca'] ?? '',
                'modelo' => $m['modelo'] ?? '',
                'anio' => $m['anio'] ?? null,
                'tipo' => $m['tipo'] ?? '',
                'cilindradaCC' => $m['cilindrada'] ?? null,
                'potencia' => $m['potencia'] ?? '',
                'precioCLP' => ($m['precio'] ?? 0) ?: null,
                'descripcion' => $m['descripcion'] ?? '',
                'url' => url_sitio('/motos/' . $m['id']),
            ], $cat['motos'])];

        case 'datos_contacto':
            return ['nombre' => $cat['sitio']['nombre'] ?? 'Motos 360 Importadora', 'web' => url_sitio('/')] + ($cat['contacto'] ?? []);
    }
    throw new DomainException('Herramienta desconocida: ' . $nombre);
}

/* ---------- JSON-RPC ---------- */

function rpc_error(mixed $id, int $codigo, string $mensaje): array
{
    return ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $codigo, 'message' => $mensaje]];
}

function atender(mixed $msg): ?array
{
    if (!is_array($msg) || ($msg['jsonrpc'] ?? '') !== '2.0' || !is_string($msg['method'] ?? null)) {
        return rpc_error(is_array($msg) ? ($msg['id'] ?? null) : null, -32600, 'Solicitud JSON-RPC inválida');
    }
    $tieneId = array_key_exists('id', $msg);
    $id = $msg['id'] ?? null;
    $params = is_array($msg['params'] ?? null) ? $msg['params'] : [];
    if (!$tieneId) {
        return null; // notificación (por ejemplo notifications/initialized): no lleva respuesta
    }
    switch ($msg['method']) {
        case 'initialize':
            $pedida = (string) ($params['protocolVersion'] ?? '');
            return ['jsonrpc' => '2.0', 'id' => $id, 'result' => [
                'protocolVersion' => in_array($pedida, MCP_VERSIONES, true) ? $pedida : MCP_VERSIONES[0],
                'capabilities' => ['tools' => ['listChanged' => false]],
                'serverInfo' => MCP_SERVIDOR,
                'instructions' => 'Catálogo público de Motos 360 Importadora (Lira 683, Santiago, Chile). Precios en pesos chilenos. Las compras se cotizan por WhatsApp o en el local; este servidor solo consulta.',
            ]];
        case 'ping':
            return ['jsonrpc' => '2.0', 'id' => $id, 'result' => new stdClass()];
        case 'tools/list':
            return ['jsonrpc' => '2.0', 'id' => $id, 'result' => ['tools' => herramientas()]];
        case 'tools/call':
            $nombre = (string) ($params['name'] ?? '');
            if (!in_array($nombre, array_column(herramientas(), 'name'), true)) {
                return rpc_error($id, -32602, 'Herramienta desconocida: ' . $nombre);
            }
            try {
                $datos = ejecutar($nombre, is_array($params['arguments'] ?? null) ? $params['arguments'] : []);
                return ['jsonrpc' => '2.0', 'id' => $id, 'result' => [
                    'content' => [['type' => 'text', 'text' => json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]],
                    'structuredContent' => $datos,
                    'isError' => false,
                ]];
            } catch (Throwable $e) {
                return ['jsonrpc' => '2.0', 'id' => $id, 'result' => [
                    'content' => [['type' => 'text', 'text' => $e->getMessage()]],
                    'isError' => true,
                ]];
            }
        default:
            return rpc_error($id, -32601, 'Método no disponible: ' . $msg['method']);
    }
}

$cuerpo = json_decode((string) file_get_contents('php://input', false, null, 0, 64 * 1024), true);
if ($cuerpo === null) {
    responder(400, rpc_error(null, -32700, 'JSON inválido'));
}
$lote = is_array($cuerpo) && array_is_list($cuerpo);
$respuestas = array_values(array_filter(array_map('atender', $lote ? array_slice($cuerpo, 0, 20) : [$cuerpo])));
if (!$respuestas) {
    http_response_code(202); // solo notificaciones
    exit;
}
responder(200, $lote ? $respuestas : $respuestas[0]);
