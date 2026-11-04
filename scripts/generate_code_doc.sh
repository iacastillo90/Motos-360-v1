#!/usr/bin/env bash
# ============================================================================
# generate_code_doc.sh
# Genera un documento .txt con la documentación completa del código fuente.
# Para cada archivo: ruta, nombre del archivo, tipo de entidad, línea,
# código fuente, estilos CSS y descripciones.
# ============================================================================

set -euo pipefail

# Rutas
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SRC_DIR="$ROOT_DIR/src"
OUTPUT_FILE="$ROOT_DIR/DOCUMENTACION_CODIGO.txt"

# Limpiar archivo de salida
> "$OUTPUT_FILE"

# Encabezado del documento
cat > "$OUTPUT_FILE" << 'HEADER'
================================================================================
        DOCUMENTACIÓN COMPLETA DE CÓDIGO FUENTE - PROYECTO TODO MOTO
        Generado el: DATE
================================================================================

INDICE DE ARCHIVOS:
  - Mapeo de rutas y nombres de cada entidad (componentes, páginas, modelos)
  - Código fuente completo con numeración de líneas
  - Estilos CSS y configuraciones de diseño
  - Descripciones y comentarios técnicos

================================================================================
HEADER

# Reemplazar fecha
sed -i "s/DATE/$(date '+%Y-%m-%d %H:%M:%S')/" "$OUTPUT_FILE"

# Función para documentar un archivo
document_file() {
    local file_path="$1"
    local relative_path="${file_path#$ROOT_DIR/}"
    local file_name="$(basename "$file_path")"
    local entity_type=""

    # Determinar tipo de entidad por la ruta
    if [[ "$relative_path" == *"/models/"* ]]; then
        entity_type="MODELO DE DATOS"
    elif [[ "$relative_path" == *"/application/"* ]]; then
        entity_type="CASO DE USO / HOOK"
    elif [[ "$relative_path" == *"/pages/"* ]]; then
        entity_type="PÁGINA"
    elif [[ "$relative_path" == *"/templates/"* ]]; then
        entity_type="LAYOUT"
    elif [[ "$relative_path" == *"/organisms/"* ]]; then
        entity_type="ORGANISMO (Componente Complejo)"
    elif [[ "$relative_path" == *"/molecules/"* ]]; then
        entity_type="MOLECULA (Componente)"
    elif [[ "$relative_path" == *"/atoms/"* ]]; then
        entity_type="ATOMO (Componente Base)"
    elif [[ "$relative_path" == *"/components/"* ]]; then
        entity_type="COMPONENTE"
    elif [[ "$relative_path" == *"/router"* ]]; then
        entity_type="ENRUTAMIENTO"
    else
        entity_type="OTRO"
    fi

    # Escribir sección del archivo
    {
        echo ""
        echo "================================================================================"
        echo "ARCHIVO: $relative_path"
        echo "NOMBRE: $file_name"
        echo "TIPO DE ENTIDAD: $entity_type"
        echo "RUTA ABSOLUTA: $file_path"
        echo "LÍNEAS: $(wc -l < "$file_path")"
        echo "================================================================================"
        echo ""
        echo "CODIGO FUENTE:"
        echo "----------------------------------------"

        # Mostrar código con numeración de líneas
        local line_num=1
        while IFS= read -r line; do
            printf "%4d | %s\n" "$line_num" "$line"
            ((line_num++))
        done < "$file_path"

        echo "----------------------------------------"
        echo ""
    } >> "$OUTPUT_FILE"
}

# Buscar y documentar todos los archivos .ts y .tsx
echo "Buscando archivos TypeScript/React en: $SRC_DIR"
find "$SRC_DIR" -type f \( -name "*.ts" -o -name "*.tsx" \) | sort | while read -r file; do
    echo "  Documentando: ${file#$ROOT_DIR/}"
    document_file "$file"
done

# Agregar sección de estilos CSS globales si existen
if [ -f "$ROOT_DIR/src/index.css" ]; then
    {
        echo ""
        echo "================================================================================"
        echo "ARCHIVO: src/index.css"
        echo "NOMBRE: index.css"
        echo "TIPO: ESTILOS GLOBALES"
        echo "================================================================================"
        echo ""
        cat "$ROOT_DIR/src/index.css"
        echo ""
    } >> "$OUTPUT_FILE"
fi

# Agregar información de configuración de rutas
if [ -f "$ROOT_DIR/src/ui/components/Router.tsx" ]; then
    {
        echo ""
        echo "================================================================================"
        echo "CONFIGURACIÓN DE RUTAS (Router.tsx)"
        echo "================================================================================"
        echo ""
        echo "Las rutas definidas en la aplicación son:"
        echo ""
        grep -E "Route|path=" "$ROOT_DIR/src/ui/components/Router.tsx" | head -40
        echo ""
    } >> "$OUTPUT_FILE"
fi

# Estadísticas finales
TOTAL_FILES=$(find "$SRC_DIR" -type f \( -name "*.ts" -o -name "*.tsx" \) | wc -l)
TOTAL_LINES=$(find "$SRC_DIR" -type f \( -name "*.ts" -o -name "*.tsx" \) -exec cat {} + | wc -l)

{
    echo ""
    echo "================================================================================"
    echo "RESUMEN ESTADÍSTICO"
    echo "================================================================================"
    echo "Total de archivos TypeScript/React: $TOTAL_FILES"
    echo "Total de líneas de código: $TOTAL_LINES"
    echo "Fecha de generación: $(date '+%Y-%m-%d %H:%M:%S')"
    echo "================================================================================"
} >> "$OUTPUT_FILE"

echo ""
echo "✅ Documentación generada exitosamente en:"
echo "   $OUTPUT_FILE"
echo ""
echo "📊 Estadísticas:"
echo "   - Archivos documentados: $TOTAL_FILES"
echo "   - Líneas de código: $TOTAL_LINES"
echo "   - Tamaño del archivo: $(du -h "$OUTPUT_FILE" | cut -f1)"