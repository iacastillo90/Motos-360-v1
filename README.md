# 🏍️ Todo Moto — Catálogo de Repuestos y Accesorios

Aplicación web de e-commerce de alto rendimiento para motocicletas, con catálogo dinámico de repuestos, lubricantes y accesorios. Construida con React 19, Vite y un diseño de alta competición en tonos oscuros y neón naranja.

---

## 🚀 Tecnologías

- **React 19** — Librería de interfaz de usuario
- **Vite** — Herramienta de desarrollo y build de última generación
- **TypeScript** — Tipado estático en todo el proyecto
- **React Router DOM** — Enrutamiento dinámico de páginas
- **Lucide React** — Iconos vectoriales
- **Motion (Framer Motion)** — Animaciones de alta gama

---

## 📁 Estructura del Proyecto

```
src/
├── core/
│   ├── application/          # Hooks y lógica de negocio (useProducts, useNeonFlicker)
│   └── domain/               # Modelos de datos (Product, Catalog, Metric, Review)
└── ui/
    ├── components/
    │   ├── atoms/            # Componentes base (Button, Icon, Badge, NeonText)
    │   ├── molecules/        # Componentes compuestos (ProductCard, CartDrawer, ReviewCard)
    │   ├── organisms/        # Componentes complejos (Navbar, Footer, HeroSection, CatalogSidebar)
    │   ├── templates/        # Layouts (PageLayout, LandingTemplate)
    │   └── Router.tsx        # Configuración de rutas
    └── pages/                # Vistas (HomePage, CatalogPage, ProductDetailPage, etc.)
```

---

## 📦 Cómo Ejecutar

1. **Instalar dependencias:**
   ```bash
   npm install
   ```

2. **Estar en modo desarrollo:**
   ```bash
   npm run dev
   ```

3. **Construir para producción:**
   ```bash
   npm run build
 ```

4. **Vista previa de producción:**
   ```bash
   npm run preview
   ```

---

## 🗂️ Categorías del Catálogo

| Categoría | Subcategorías |
|-----------|--------------|
| **Motos** | Deportivas, Naked, Trail, Custom, Scooter, Clásicas |
| **Repuestos** | Reloj Velocímetro, Neumáticos, Frenos, Focos Traseros, Focos Delanteros, Empaquetaduras, Cercha de Partida, Bujías, Baterías |
| **Lubricantes y Fluidos** | Aceites de Motor, Líquidos de Frenos, Refrigerantes, Grasas |
| **Accesorios** | Maletas, Cascos, Otros |

---

## 📝 Documentación

El archivo `DOCUMENTACION_CODIGO.txt` contiene la documentación completa del código fuente con numeración de líneas, rutas, tipos de entidad y estilos.

Puedes regenerarlo en cualquier momento ejecutando:
```bash
./scripts/generate_code_doc.sh
```

---

## 🛠️ Mantenimiento

- **Nombre del proyecto:** Prototipo-TodoMoto3
- **Autor:** Todo Moto
- **Año:** 2026

---

*Desarrollado con 🏍️ para la comunidad de motociclistas.*