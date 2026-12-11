# SUBLI-INCA

**Plataforma web full-stack en producción para catálogo, personalización y gestión operativa de productos sublimados.** SUBLI-INCA integra una tienda pública de alto contraste desplegada en **Vercel**, un backend REST en **Java 21 / Spring Boot** contenedorizado en **Railway** con persistencia en **MySQL 8**, un panel administrativo protegido y envío directo de pedidos por **WhatsApp**.

## Arquitectura y stack tecnológico

| Capa | Tecnologías y plataforma |
| --- | --- |
| Frontend (Producción) | HTML5, CSS3, JavaScript Vanilla y Three.js (visor 3D de tazas), desplegado en **Vercel** |
| Backend (Producción) | Java 21, Spring Boot 4.1, Spring Web MVC, Spring Security y Spring Data JPA/Hibernate, desplegado con Docker en **Railway** |
| Base de datos | **MySQL 8** (gestionada en Railway para producción y local para desarrollo) |
| Integración comercial | Cotización y envío de pedidos formateados hacia asesores de **WhatsApp** |
| Herramientas locales | Maven Wrapper (`mvnw` / `mvnw.cmd`), PowerShell (`iniciar-backend.ps1`) y Live Server |

```mermaid
flowchart LR
    C["Cliente (Tienda Pública)"] -->|HTTPS| V["Vercel (Frontend HTML/CSS/JS)"]
    A["Administrador"] -->|HTTPS + Sesión/CSRF| V
    V -->|"API REST (/api/*)"| R["Railway (Backend Java / Spring Boot)"]
    R -->|Spring Data JPA / JDBC| M[("MySQL 8")]
    V -->|"Pedido / Cotización"| W["WhatsApp (Asesores)"]
```

## Funcionalidades actuales

### Tienda pública (`frontend/index.html`)
- **Catálogo con Vistas Rápidas 4:5**: tarjetas de producto con relación de aspecto `4:5` sin franjas, galería multi-toma (principal + hasta 3 tomas adicionales), productos destacados controlados dinámicamente, buscador y filtros por categoría/subcategoría.
- **Precios dinámicos por bloque de tallas y capacidades**:
  - **Bloque Niños**: tallas `2, 4, 6, 8, 10, 12, 14` con precio unificado.
  - **Bloque Adultos**: base (`16, S, M, L`), `XL` y `XXL` con precios diferenciados.
  - **Capacidades de taza**: `11 oz` (Estándar) y `15 oz` (Grande).
  - La configuración se serializa en `precios_tallas_json` y actualiza el precio al instante en Vista rápida y en el carrito.
- **Carrito persistente**: almacena productos, variantes/tallas formateadas (`Talla 10`, `Talla M`, `11 oz`, etc.), cantidades y notas de personalización en `localStorage`, con resumen listo para enviar por **WhatsApp**.
- **Favoritos**: lista persistente en `localStorage` con acceso flotante, total estimado y opción de agregar al carrito.
- **Experiencia visual**: comparador antes/después y visor interactivo 3D de tazas (`mug-3d.js`).

### Panel administrativo (`frontend/admin.html` y `frontend/login.html`)
- **Protección con Spring Security**: autenticación mediante sesión segura, token administrativo (`AdminTokenService`), protección CSRF, control de intentos fallidos (`LoginAttemptService`) y credenciales gestionadas fuera del código vía variables de entorno.
- **Gestión de catálogo**: alta, edición, activación/desactivación y eliminación de productos, precios por bloque de tallas o capacidad de taza, galería de hasta 4 fotos con límite de 5 MB y validación de extensión, MIME, firma binaria real y contenido decodificable (nombres UUID).
- **Gestión operativa del taller**: registro y seguimiento de pedidos (`PedidoController`), gastos (`GastoController`), inventario de insumos y recetas de descuento automático (`InventarioController`, `MovimientoInventarioController`) y configuración general del taller (`ConfiguracionTallerController`).
- **Estabilidad y seguridad API**: respuestas de error uniformes en JSON (`@RestControllerAdvice`), migración segura de columnas (`ProductoSchemaMigration`) y escape de contenido dinámico en frontend para mitigar XSS.

## Estructura real del repositorio

```text
Subli-inca/
├── assets/                                   # Recursos gráficos generales del proyecto
├── backend/
│   ├── .env.example                          # Plantilla de variables locales (sin secretos reales)
│   ├── Dockerfile                            # Build multi-stage Maven + Temurin 21 JRE (Railway)
│   ├── mvnw, mvnw.cmd                        # Maven Wrapper
│   ├── pom.xml                               # Spring Boot 4.1, Java 21, MySQL Connector/J
│   └── src/
│       ├── main/java/com/subliinca/backend/
│       │   ├── AdminTokenService.java
│       │   ├── ApiError.java
│       │   ├── ApiExceptionHandler.java
│       │   ├── AuthController.java
│       │   ├── BackendApplication.java
│       │   ├── ConfiguracionTaller.java / Controller / Repository
│       │   ├── Gasto.java / Controller / Repository
│       │   ├── Insumo.java / Repository / InventarioController.java
│       │   ├── LoginAttemptService.java
│       │   ├── MovimientoInventario.java / Controller / Repository
│       │   ├── Pedido.java / Controller / Repository
│       │   ├── Producto.java / Controller / Repository / ProductoSchemaMigration.java
│       │   └── SecurityConfig.java
│       ├── main/resources/                   # Configuración local de Spring
│       └── test/java/                        # Pruebas del backend
├── database/                                 # Directorio reservado para scripts SQL
├── frontend/
│   ├── index.html                            # Tienda pública y catálogo
│   ├── admin.html                            # Panel administrativo
│   ├── login.html                            # Acceso administrativo
│   ├── assets/                               # Imágenes, banners y recursos del estudio
│   ├── css/
│   │   ├── studio.css                        # Estilos principales de la tienda pública
│   │   ├── responsive.css                    # Ajustes responsivos y móviles
│   │   ├── admin.css                         # Estilos del panel administrativo
│   │   └── login.css                         # Estilos de inicio de sesión
│   └── js/
│       ├── config.js                         # Detección de API (local vs. Railway) y asesores WhatsApp
│       ├── script.js                         # Catálogo, Vista rápida, bloques de tallas, carrito y favoritos
│       ├── mug-3d.js                         # Visor 3D interactivo de taza (Three.js)
│       ├── admin.js                          # Lógica del panel administrativo
│       ├── auth.js                           # Sesión y manejo de autenticación/CSRF
│       ├── login.js                          # Flujo de inicio de sesión
│       └── proteger-admin.js                 # Guardia de acceso a admin.html
├── .gitignore                                # Exclusión de .env, compilados y archivos locales
├── iniciar-backend.ps1                       # Carga .env local e inicia Spring Boot
└── README.md
```

## Requisitos e instalación local

### Requisitos
- **Java 21** disponible en `PATH` (`java -version`).
- **MySQL 8** en ejecución.
- **Windows PowerShell** para ejecutar `iniciar-backend.ps1`.
- Navegador moderno y **Live Server** (o servidor estático equivalente).

### 1. Crear la base de datos local

```sql
CREATE DATABASE subli_inca
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;
```

### 2. Configurar variables de entorno

Copia la plantilla desde la raíz del repositorio y completa tus credenciales locales:

```powershell
Copy-Item backend/.env.example backend/.env
```

Variables principales en `backend/.env`:
- `SUBLI_ADMIN_USERNAME`: usuario administrador.
- `SUBLI_ADMIN_PASSWORD`: contraseña administrativa (mínimo 16 caracteres).
- `SPRING_DATASOURCE_URL`: por ejemplo `jdbc:mysql://localhost:3306/subli_inca`.
- `SPRING_DATASOURCE_USERNAME` y `SPRING_DATASOURCE_PASSWORD`: credenciales de MySQL.
- `SPRING_DATASOURCE_DRIVER_CLASS_NAME`: `com.mysql.cj.jdbc.Driver`.
- `SUBLI_CORS_ALLOWED_ORIGINS` *(opcional)*: orígenes exactos separados por comas (nunca `*`, ya que se usan credenciales de sesión).

### 3. Iniciar el backend y abrir el frontend

```powershell
.\iniciar-backend.ps1
```

La API quedará disponible en `http://localhost:8080`. Para el frontend, abre `frontend/index.html` con **Live Server** (`http://localhost:5500`); `config.js` detecta automáticamente el entorno local y apunta a `http://localhost:8080/api`. En producción (Vercel), la URL de Railway se resuelve mediante `<meta name="subli-api-url" ...>`.

Para verificar compilación del backend:

```powershell
cd backend
.\mvnw.cmd test-compile
```

## Soporte TI y Troubleshooting

### 1. Versionado de caché (`?v=`)
Los navegadores móviles y el CDN de Vercel cachean agresivamente archivos CSS y JS. Cada vez que modifiques `studio.css`, `responsive.css`, `script.js`, `admin.css` o `admin.js`:
- Incrementa el parámetro `?v=...` en las etiquetas `<link>` y `<script>` correspondientes dentro de `frontend/index.html` y `frontend/admin.html` (por ejemplo, `?v=20261211-ninos-10-12`).
- Si un usuario reporta que no ve un cambio recién desplegado, verifica que el `?v=` del archivo modificado haya sido actualizado en el HTML y realiza una recarga limpia.

### 2. Control de scroll en móviles (iOS Safari / Android Chrome)
- **Modales del panel administrativo y tienda**: el proyecto usa bloqueo de scroll de fondo (`admin-modal-open` en el admin y bloqueo dedicado en menú móvil/modales) combinado con `overscroll-behavior: contain` para evitar el desplazamiento accidental del fondo detrás del modal.
- **Vista rápida móvil**: utiliza alturas controladas y `dvh` para evitar saltos cuando aparece o desaparece la barra de direcciones en Safari iOS. Si se agregan nuevos campos dentro de un modal, verifica que el contenedor interno mantenga `overflow-y: auto` y `-webkit-overflow-scrolling: touch`.
- **Bloqueo de cookies en navegadores embebidos**: si un administrador intenta iniciar sesión desde el navegador interno de WhatsApp/Instagram y falla el token CSRF, debe abrir el enlace directamente en Chrome o Safari.

### 3. Seguridad de credenciales y despliegues
- **`.env` siempre fuera de Git**: `.gitignore` excluye `.env`, `**/.env`, `**/.env.*` (excepto `backend/.env.example`) y `application-local.properties`. Nunca coloques contraseñas reales, tokens ni cadenas de conexión con credenciales en `README.md`, `config.js` ni commits.
- **Variables en Railway**: configura `SUBLI_ADMIN_USERNAME`, `SUBLI_ADMIN_PASSWORD` (≥ 16 caracteres), `SPRING_DATASOURCE_*` y `SUBLI_CORS_ALLOWED_ORIGINS` (dominio exacto de Vercel) directamente en el panel de variables de entorno de Railway.
- **Auditoría antes de cada commit**: ejecuta siempre `git status` y revisa `git diff` para confirmar que no hay archivos `.env` ni secretos rastreados antes de hacer `git push`.
