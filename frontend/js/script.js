const contenedorProductos = document.getElementById("productos-container");
const catalogoContainer = document.getElementById("catalogo-container");
let productosDisponibles = [];
let productosCatalogoCargado = false;
let productosCatalogoError = false;
const CATALOGO_MENSAJE_CARGANDO = "Cargando nuestro catálogo…";
const CATALOGO_ERROR_TITULO = "No pudimos cargar los productos en este momento";
const CATALOGO_ERROR_DESCRIPCION = "Estamos teniendo una pequeña demora de conexión. Por favor, intenta nuevamente en unos segundos.";
let catalogoCargaEnCurso = false;
let buscando = false;

const IMAGEN_PLACEHOLDER = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><rect width="640" height="480" fill="#eee8dc"/><rect x="205" y="115" width="230" height="185" rx="18" fill="#fffdf9" stroke="#d8c9a8" stroke-width="8"/><circle cx="275" cy="180" r="24" fill="#e5a91a"/><path d="m225 270 72-65 45 38 36-29 42 56H225Z" fill="#0097a7"/><text x="320" y="365" text-anchor="middle" font-family="Arial,sans-serif" font-size="24" font-weight="700" fill="#784f1e">SUBLI-INCA</text></svg>'
)}`;

function resolverImagenDeEstudio(producto) {
    const categoria = `${producto?.categoria || ""} ${producto?.nombre || ""}`
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    let archivo = "regalo.svg";
    if (categoria.includes("polo") || categoria.includes("polera") || categoria.includes("pijama")) archivo = "polo.svg";
    else if (categoria.includes("taza") || categoria.includes("mug")) archivo = "taza-color.svg";
    else if (categoria.includes("tomatodo") || categoria.includes("termo") || categoria.includes("botella")) archivo = "tomatodo.svg";
    else if (categoria.includes("cojin")) archivo = "cojin.svg";
    else if (categoria.includes("llavero") || categoria.includes("regalo")) archivo = "regalo.svg";
    return new URL(`assets/studio/${archivo}`, window.location.href).href;
}

function resolverUrlImagen(producto) {
    const valorImagen = producto?.imagen;
    if (typeof valorImagen !== "string" || !valorImagen.trim()) return resolverImagenDeEstudio(producto);

    const baseBackend = String(window.SUBLI_API_BASE || "http://localhost:8080").replace(/\/+$/, "");
    const rutaImagen = typeof window.sanitizeUrl === "function"
        ? window.sanitizeUrl(valorImagen, { allowDataImage: true, allowRelative: true, fallback: "" })
        : valorImagen.trim();
    if (!rutaImagen) return resolverImagenDeEstudio(producto);

    try {
        if (/^https?:\/\//i.test(rutaImagen) || /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rutaImagen)) {
            return rutaImagen;
        }

        // El backend guarda las subidas por nombre en frontend/assets; las rutas /uploads
        // se sirven desde el backend cuando la API devuelve ese formato.
        if (/^\/?uploads?\//i.test(rutaImagen)) {
            const parsed = new URL(rutaImagen, `${baseBackend}/`);
            return (parsed.protocol === "http:" || parsed.protocol === "https:") ? parsed.href : IMAGEN_PLACEHOLDER;
        }
        if (/^\/?assets\//i.test(rutaImagen) || !rutaImagen.includes("/")) {
            const rutaNormalizada = rutaImagen.replace(/^\/+/, "");
            const rutaFrontend = /^assets\//i.test(rutaNormalizada)
                ? rutaNormalizada
                : `assets/${rutaNormalizada}`;
            const parsed = new URL(rutaFrontend, window.location.href);
            return (parsed.protocol === "http:" || parsed.protocol === "https:" || parsed.protocol === "file:")
                ? parsed.href
                : IMAGEN_PLACEHOLDER;
        }
        const parsed = new URL(rutaImagen, `${baseBackend}/`);
        return (parsed.protocol === "http:" || parsed.protocol === "https:") ? parsed.href : IMAGEN_PLACEHOLDER;
    } catch (error) {
        console.warn("La URL de imagen del producto no es válida.", error);
        return IMAGEN_PLACEHOLDER;
    }
}

function configurarImagenProducto(imagen, producto) {
    if (!imagen) return;
    imagen.loading = "lazy";
    imagen.decoding = "async";
    imagen.onerror = () => {
        if (imagen.dataset.fallbackApplied !== "true") {
            imagen.dataset.fallbackApplied = "true";
            imagen.src = resolverImagenDeEstudio(producto);
            return;
        }
        imagen.onerror = null;
        imagen.src = IMAGEN_PLACEHOLDER;
    };
    delete imagen.dataset.fallbackApplied;
    imagen.src = resolverUrlImagen(producto);
}

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let revealObserver = null;

function observarElemento(elemento) {
    if (!elemento || !elemento.classList.contains("reveal-on-scroll")) return;
    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
        elemento.classList.add("is-visible");
        return;
    }
    if (!revealObserver) {
        revealObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("is-visible");
                    revealObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12, rootMargin: "0px 0px -30px 0px" });
    }
    revealObserver.observe(elemento);
}

function mostrarSkeletons(contenedor, cantidad = 3, mostrarTextoCarga = false) {
    if (!contenedor) return;
    contenedor.setAttribute("aria-busy", "true");
    const elementos = [];
    if (mostrarTextoCarga) {
        const avisoCarga = document.createElement("p");
        avisoCarga.className = "catalog-loading-note";
        avisoCarga.setAttribute("role", "status");
        avisoCarga.setAttribute("aria-live", "polite");
        avisoCarga.textContent = CATALOGO_MENSAJE_CARGANDO;
        elementos.push(avisoCarga);
    }
    const tarjetas = Array.from({ length: cantidad }, () => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "skeleton-card";
        tarjeta.setAttribute("aria-hidden", "true");

        const imagen = document.createElement("div");
        imagen.className = "skeleton-image";
        tarjeta.appendChild(imagen);

        const contenido = document.createElement("div");
        contenido.className = "skeleton-copy";
        ["title", "description", "description", "price", "button"].forEach(tipo => {
            const linea = document.createElement("span");
            linea.className = `skeleton-line ${tipo}`;
            contenido.appendChild(linea);
        });
        tarjeta.appendChild(contenido);
        return tarjeta;
    });
    contenedor.replaceChildren(...elementos, ...tarjetas);
}

function limpiarContenedor(contenedor) {
    if (!contenedor) return;
    contenedor.replaceChildren();
    contenedor.setAttribute("aria-busy", "false");
}

function mostrarAvisoApi(contenedor) {
    if (!contenedor) return;
    limpiarContenedor(contenedor);
    const aviso = document.createElement("div");
    aviso.className = "no-products catalog-error-state";
    aviso.setAttribute("role", "alert");

    const titulo = document.createElement("strong");
    titulo.className = "catalog-error-title";
    titulo.textContent = CATALOGO_ERROR_TITULO;

    const descripcion = document.createElement("p");
    descripcion.className = "catalog-error-desc";
    descripcion.textContent = CATALOGO_ERROR_DESCRIPCION;

    const btnReintentar = document.createElement("button");
    btnReintentar.type = "button";
    btnReintentar.className = "no-products-cta";
    btnReintentar.textContent = "Reintentar";
    btnReintentar.addEventListener("click", () => {
        if (typeof cargarCatalogoProductos === "function") {
            cargarCatalogoProductos();
        }
    });

    aviso.append(titulo, descripcion, btnReintentar);
    contenedor.appendChild(aviso);
}

const COLORES_GORRO = [
    { name: "Negro", hex: "#1b1b1f" },
    { name: "Blanco", hex: "#f6f4ef" },
    { name: "Rojo", hex: "#c81e2b" },
    { name: "Azul", hex: "#2563eb" },
    { name: "Rosado", hex: "#f08cb4" }
];

const SVG_BASE_GORRO = `<svg viewBox="0 0 180 140" aria-hidden="true" focusable="false">
  <path d="M34 86 C34 42, 60 22, 90 22 C120 22, 146 42, 146 86 Z" fill="currentColor"></path>
  <path d="M22 86 C48 76, 132 76, 162 90 C166 92, 164 102, 152 104 C122 109, 54 107, 26 98 C18 95, 16 89, 22 86 Z" fill="currentColor"></path>
  <path d="M34 86 C58 79, 122 79, 146 86" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="2"></path>
  <circle cx="90" cy="20" r="5" fill="currentColor"></circle>
</svg>`;

function calcularDescuentoProducto(producto) {
    const actual = Number(producto?.precio);
    const anterior = Number(producto?.precioAnterior ?? producto?.precioOriginal);
    if (!Number.isFinite(actual) || !Number.isFinite(anterior) || anterior <= 0 || anterior <= actual || actual < 0) {
        return 0;
    }
    return Math.round(((anterior - actual) / anterior) * 100);
}

function esProductoEnOferta(producto) {
    return calcularDescuentoProducto(producto) > 0;
}

function prepararTarjetaProducto(tarjeta, producto) {
    if (!tarjeta || !producto) return;
    tarjeta.classList.add("reveal-on-scroll", "tilt-card");
    const imagenProducto = tarjeta.querySelector(".product-image");
    configurarImagenProducto(imagenProducto?.querySelector("img"), producto);
    if (imagenProducto) {
        imagenProducto.setAttribute("role", "button");
        imagenProducto.setAttribute("tabindex", "0");
        imagenProducto.setAttribute("aria-label", `Vista rápida de ${producto.nombre || "producto"}`);
    }

    const descuento = calcularDescuentoProducto(producto);
    if (descuento > 0 && imagenProducto && !imagenProducto.querySelector(".product-discount-badge")) {
        const etiquetaOferta = document.createElement("span");
        etiquetaOferta.className = "product-discount-badge";
        etiquetaOferta.textContent = `-${descuento}%`;
        imagenProducto.appendChild(etiquetaOferta);
    }
    if (esCategoriaNavidad(producto.categoria) && imagenProducto && !imagenProducto.querySelector(".navidad-edition-badge")) {
        const etiquetaNavidad = document.createElement("span");
        etiquetaNavidad.className = descuento > 0
            ? "navidad-edition-badge is-top-right"
            : "navidad-edition-badge";
        etiquetaNavidad.textContent = descuento > 0 ? "🎁 Ed. Navidad" : "🎁 Edición Navidad";
        imagenProducto.appendChild(etiquetaNavidad);
    } else if (esCategoriaAnoNuevo(producto.categoria) && imagenProducto && !imagenProducto.querySelector(".newyear-edition-badge")) {
        const etiquetaAnoNuevo = document.createElement("span");
        etiquetaAnoNuevo.className = descuento > 0
            ? "newyear-edition-badge is-top-right"
            : "newyear-edition-badge";
        etiquetaAnoNuevo.textContent = "✦ Edición 2027";
        imagenProducto.appendChild(etiquetaAnoNuevo);
    }
    if (descuento > 0) {
        const precioEl = tarjeta.querySelector(".product-price");
        if (precioEl && !precioEl.parentElement?.classList.contains("product-price-row")) {
            const filaPrecio = document.createElement("div");
            filaPrecio.className = "product-price-row";
            precioEl.before(filaPrecio);
            const precioAnteriorEl = document.createElement("span");
            precioAnteriorEl.className = "product-price-old";
            precioAnteriorEl.textContent = `S/ ${Number(producto.precioAnterior ?? producto.precioOriginal).toFixed(2)}`;
            filaPrecio.append(precioAnteriorEl, precioEl);
        }
    }

    const botonPrincipal = tarjeta.querySelector(".product-button");
    if (botonPrincipal && !tarjeta.querySelector(".product-customize")) {
        const acciones = document.createElement("div");
        acciones.className = "product-actions";
        botonPrincipal.before(acciones);
        botonPrincipal.classList.remove("product-button");
        botonPrincipal.classList.add("product-add");
        botonPrincipal.setAttribute("role", "button");
        botonPrincipal.setAttribute("aria-label", `Agregar ${producto.nombre || "producto"} al carrito`);
        botonPrincipal.innerHTML = '<i class="fa-solid fa-cart-shopping" aria-hidden="true"></i> Agregar';
        acciones.appendChild(botonPrincipal);

        const botonPersonalizar = document.createElement("button");
        botonPersonalizar.type = "button";
        botonPersonalizar.className = "product-customize";
        botonPersonalizar.dataset.id = String(producto.id);
        botonPersonalizar.textContent = "Vista rápida";
        acciones.appendChild(botonPersonalizar);
    }

    const info = tarjeta.querySelector(".product-info");
    if (info && !info.querySelector(".product-favorite")) {
        const favorito = document.createElement("button");
        favorito.type = "button";
        favorito.className = "product-favorite";
        favorito.dataset.id = String(producto.id);
        favorito.innerHTML = '<i class="fa-regular fa-heart" aria-hidden="true"></i>';
        favorito.addEventListener("click", () => {
            alternarProductoFavorito(producto.id);
        });
        info.prepend(favorito);
    }
    const botonFavorito = info?.querySelector(".product-favorite");
    if (botonFavorito) {
        botonFavorito.dataset.id = String(producto.id);
        actualizarEstadoBotonFavorito(botonFavorito, producto.id);
    }

    const badge = document.createElement("span");
    badge.className = "product-category-badge";
    const categoriaPrincipal = producto.categoria || "Personalizado";
    badge.append(document.createTextNode(categoriaPrincipal));
    if (producto.subcategoria) {
        const subPart = document.createElement("span");
        subPart.className = "product-subcategory-part";
        subPart.textContent = ` · ${producto.subcategoria}`;
        badge.append(subPart);
    }
    tarjeta.querySelector(".product-info")?.prepend(badge);

    const destacado = producto.destacado === true || producto.destacado === 1 || producto.destacado === "true";
    if (destacado) {
        const etiquetaDestacado = document.createElement("span");
        etiquetaDestacado.className = "featured-badge";
        etiquetaDestacado.textContent = "Destacado";
        badge.after(etiquetaDestacado);
    }

    observarElemento(tarjeta);
}

function renderizarCatalogoCompleto(productos) {
    limpiarContenedor(catalogoContainer);

    if (productos.length === 0) {
        const estado = document.createElement("p");
        estado.className = "no-products";
        estado.textContent = "Aún no hay productos disponibles.";
        catalogoContainer.appendChild(estado);
        return;
    }

    productos.forEach(producto => {
        const tarjeta = document.createElement("article");
        tarjeta.className = "product-card";

        const imagenContenedor = document.createElement("div");
        imagenContenedor.className = "product-image";
        const imagen = document.createElement("img");
        imagen.src = IMAGEN_PLACEHOLDER;
        imagen.alt = producto.nombre || "Producto SUBLI-INCA";
        imagenContenedor.appendChild(imagen);

        const informacion = document.createElement("div");
        informacion.className = "product-info";
        const nombre = document.createElement("h3");
        nombre.textContent = producto.nombre || "Producto personalizado";
        const descripcion = document.createElement("p");
        descripcion.textContent = producto.descripcion || "Diseñado para ti.";
        const precio = document.createElement("span");
        precio.className = "product-price";
        precio.textContent = `S/ ${Number(producto.precio || 0).toFixed(2)}`;
        const boton = document.createElement("a");
        boton.href = "#";
        boton.className = "product-button";
        boton.dataset.id = String(producto.id);
        boton.textContent = "Ver producto";

        informacion.append(nombre, descripcion, precio, boton);
        tarjeta.append(imagenContenedor, informacion);
        catalogoContainer.appendChild(tarjeta);
        prepararTarjetaProducto(tarjeta, producto);
    });
}

function normalizarCategoriaCatalogo(categoria) {
    return String(categoria || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

const ICONO_CATEGORIA_DINAMICA = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2 15 8l6 .8-4.4 4.2 1.1 6L12 16l-5.7 3 1.1-6L3 8.8 9 8l3-6Z"></path></svg>`;
const ICONO_CATEGORIA_BOX = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"></rect><path d="M12 8v13"></path><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"></path><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"></path></svg>`;
const ICONO_CATEGORIA_ANO_NUEVO = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"></path><path d="M20 3v4"></path><path d="M22 5h-4"></path><path d="M4 17v2"></path><path d="M5 18H3"></path></svg>`;

function obtenerConfigCategoriaDinamica(clave) {
    if (clave.includes("ano nuevo")) {
        return {
            iconoDock: ICONO_CATEGORIA_ANO_NUEVO,
            iconoFiltroHtml: `<span class="festive-spark" aria-hidden="true">✦</span>`,
            iconoMenuHtml: `<i class="fa-solid fa-champagne-glasses" aria-hidden="true"></i> `,
            subtituloDock: "Edición festiva",
            claseDock: "is-new-year",
            claseFiltro: "is-new-year",
            esFestiva: true,
            despuesDeNavidad: true
        };
    }
    if (clave === "box" || clave === "boxes" || clave.startsWith("box ") || clave.includes("caja")) {
        return {
            iconoDock: ICONO_CATEGORIA_BOX,
            iconoFiltroHtml: `<i class="fa-solid fa-gift" aria-hidden="true"></i>`,
            iconoMenuHtml: "",
            subtituloDock: "Cajas de regalo",
            claseDock: "",
            esFestiva: false,
            despuesDeNavidad: false
        };
    }
    return {
        iconoDock: ICONO_CATEGORIA_DINAMICA,
        iconoFiltroHtml: `<i class="fa-solid fa-tag" aria-hidden="true"></i>`,
        iconoMenuHtml: "",
        subtituloDock: "Personalizados",
        claseDock: "",
        esFestiva: false,
        despuesDeNavidad: false
    };
}

function actualizarContadoresCategoriasCatalogo(productos) {
    const activos = (Array.isArray(productos) ? productos : []).filter(p => p?.activo === true);
    document.querySelectorAll(".catalog-filter").forEach(boton => {
        const esOfertas = boton.dataset.offersFilter === "true";
        const cat = boton.dataset.categoria;
        if (!esOfertas && !cat) return;
        const cantidad = esOfertas
            ? activos.filter(p => esProductoEnOferta(p)).length
            : activos.filter(p => coincideCategoria(p, cat)).length;
        let contador = boton.querySelector(".filter-count");
        if (!contador) {
            contador = document.createElement("span");
            contador.className = "filter-count";
            contador.setAttribute("aria-hidden", "true");
            boton.appendChild(contador);
        }
        contador.textContent = `(${cantidad})`;
    });
}

function actualizarFiltrosCategoriasAdicionales(productos) {
    const contenedor = document.querySelector(".catalog-filters");
    const dropdownMenu = document.querySelector(".nav-dropdown-menu");
    const dock = document.querySelector(".category-dock");

    const categoriasOmitidas = new Set(["todos", "ofertas", "otros", "termos", "termo"]);
    const categoriasBase = new Set([
        ...Array.from(contenedor?.querySelectorAll(".catalog-filter:not([data-dynamic-category])") || []),
        ...Array.from(dock?.querySelectorAll(".category-card:not([data-dynamic-category])") || [])
    ]
        .map(boton => normalizarCategoriaCatalogo(boton.dataset.categoria))
        .filter(Boolean)
    );
    const categoriaActiva = normalizarCategoriaCatalogo(
        contenedor?.querySelector(".catalog-filter.active")?.dataset.categoria || categoriaCatalogoActiva || "Polos"
    );
    const categoriasNuevas = new Map();

    // 1. Incluir categorías registradas en el catálogo maestro (localStorage compartido con el panel admin)
    const taxonomiaMaestra = typeof window.getSubliCatalogTaxonomy === "function"
        ? window.getSubliCatalogTaxonomy()
        : (Array.isArray(window.SUBLI_CATALOG_TAXONOMY) ? window.SUBLI_CATALOG_TAXONOMY : []);
    taxonomiaMaestra.forEach(item => {
        const categoria = String(item?.name || "").trim();
        const clave = normalizarCategoriaCatalogo(categoria);
        if (clave && !categoriasOmitidas.has(clave) && !categoriasBase.has(clave) && !categoriasNuevas.has(clave)) {
            categoriasNuevas.set(clave, categoria);
        }
    });

    // 2. Combinar con categorías provenientes de productos activos
    (Array.isArray(productos) ? productos : []).forEach(producto => {
        if (producto?.activo !== true || typeof producto.categoria !== "string") return;
        const categoria = producto.categoria.trim();
        const clave = normalizarCategoriaCatalogo(categoria);
        if (clave && !categoriasOmitidas.has(clave) && !categoriasBase.has(clave) && !categoriasNuevas.has(clave)) {
            categoriasNuevas.set(clave, categoria);
        }
    });

    const ordenadas = [...categoriasNuevas.entries()]
        .sort((primera, segunda) => primera[1].localeCompare(segunda[1], "es", { sensitivity: "base" }));

    if (contenedor) {
        contenedor.querySelectorAll("[data-dynamic-category]").forEach(boton => boton.remove());
        const navidadFiltro = contenedor.querySelector('.catalog-filter[data-categoria="Especial Navidad"]');
        ordenadas.forEach(([clave, categoria]) => {
            const config = obtenerConfigCategoriaDinamica(clave);
            const boton = document.createElement("button");
            boton.type = "button";
            boton.className = config.claseFiltro ? `catalog-filter ${config.claseFiltro}` : (config.esFestiva ? "catalog-filter is-festive" : "catalog-filter");
            boton.dataset.categoria = categoria;
            boton.dataset.dynamicCategory = "true";
            boton.innerHTML = `${config.iconoFiltroHtml}<span class="filter-label">${window.escapeHTML(categoria)}</span><span class="filter-count" aria-hidden="true"></span>`;
            boton.classList.toggle("active", clave === categoriaActiva);
            if (config.despuesDeNavidad && navidadFiltro) {
                navidadFiltro.insertAdjacentElement("afterend", boton);
            } else {
                contenedor.appendChild(boton);
            }
        });
    }

    if (dropdownMenu) {
        dropdownMenu.querySelectorAll("[data-dynamic-category]").forEach(boton => boton.remove());
        const navidadMenu = dropdownMenu.querySelector('[data-nav-category="Especial Navidad"]');
        ordenadas.forEach(([clave, categoria]) => {
            const config = obtenerConfigCategoriaDinamica(clave);
            const boton = document.createElement("button");
            boton.type = "button";
            boton.setAttribute("role", "menuitem");
            if (config.esFestiva) boton.className = "is-festive";
            boton.dataset.navCategory = categoria;
            boton.dataset.dynamicCategory = "true";
            boton.innerHTML = `${config.iconoMenuHtml}${window.escapeHTML(categoria)}`;
            if (config.despuesDeNavidad && navidadMenu) {
                navidadMenu.insertAdjacentElement("afterend", boton);
            } else {
                dropdownMenu.appendChild(boton);
            }
        });
    }

    if (dock) {
        const categoriaDockActiva = normalizarCategoriaCatalogo(
            dock.querySelector(".category-card.is-active")?.dataset.categoria || categoriaPendienteDock || ""
        );
        dock.querySelectorAll("[data-dynamic-category]").forEach(boton => boton.remove());
        const navidadDock = dock.querySelector('.category-card[data-categoria="Especial Navidad"]');
        ordenadas.forEach(([clave, categoria]) => {
            const config = obtenerConfigCategoriaDinamica(clave);
            const boton = document.createElement("button");
            boton.type = "button";
            boton.className = config.claseDock ? `category-card ${config.claseDock}` : (config.esFestiva ? "category-card is-festive" : "category-card");
            boton.dataset.categoria = categoria;
            boton.dataset.dynamicCategory = "true";
            const activa = Boolean(categoriaDockActiva) && clave === categoriaDockActiva;
            boton.classList.toggle("is-active", activa);
            boton.setAttribute("aria-pressed", String(activa));
            boton.innerHTML = `<span class="category-icon" aria-hidden="true">${config.iconoDock}</span><span class="category-label">${window.escapeHTML(categoria)}<small>${window.escapeHTML(config.subtituloDock)}</small></span>`;
            if (config.despuesDeNavidad && navidadDock) {
                navidadDock.insertAdjacentElement("afterend", boton);
            } else {
                dock.appendChild(boton);
            }
        });
        actualizarControlesDockCategorias();
    }

    actualizarContadoresCategoriasCatalogo(productos);
    if (typeof reconectarPeekFiltrosCatalogo === "function") {
        reconectarPeekFiltrosCatalogo();
    }
}

const SUBCATEGORIAS_BASE_CATALOGO = [
    { name: "Especial Navidad", subcategories: ["Gorros navideños", "Polos navideños", "Tazas navideñas", "Esferas navideñas", "Pijamas"] },
    { name: "Polos", subcategories: ["Clásico", "Princesa", "Oversize", "Boxy Fit"] },
    { name: "Poleras", subcategories: ["Con capucha", "Sin capucha", "Casaca con capucha"] },
    { name: "Bodies", subcategories: ["Manga larga", "Manga corta"] },
    { name: "Gorros", subcategories: ["Niños", "Adultos"] },
    { name: "Tomatodos", subcategories: ["500 ml", "600 ml", "Aluminio"] },
    { name: "Tazas", subcategories: [] },
    { name: "Cojines", subcategories: [] }
];

function obtenerSubcategoriasPorCategoria(categoria) {
    const clave = normalizarCategoriaCatalogo(categoria);
    if (!clave || clave === "todos" || clave === "ofertas") return [];
    const taxonomia = typeof window.getSubliCatalogTaxonomy === "function"
        ? window.getSubliCatalogTaxonomy()
        : (Array.isArray(window.SUBLI_CATALOG_TAXONOMY) && window.SUBLI_CATALOG_TAXONOMY.length
            ? window.SUBLI_CATALOG_TAXONOMY
            : SUBCATEGORIAS_BASE_CATALOGO);
    const encontrada = taxonomia.find(item => normalizarCategoriaCatalogo(item.name) === clave);
    const base = Array.isArray(encontrada?.subcategories) ? [...encontrada.subcategories] : [];
    const vistas = new Set(base.map(sub => normalizarCategoriaCatalogo(sub)));
    const listaProductos = Array.isArray(productosDisponibles) ? productosDisponibles : [];
    listaProductos.forEach(producto => {
        if (producto?.activo !== true) return;
        if (normalizarCategoriaCatalogo(producto?.categoria) !== clave) return;
        const sub = String(producto?.subcategoria || "").trim();
        const subKey = normalizarCategoriaCatalogo(sub);
        if (sub && !vistas.has(subKey)) {
            vistas.add(subKey);
            base.push(sub);
        }
    });
    return base;
}

window.addEventListener("storage", event => {
    const subcatsKey = window.SUBLI_SUBCATEGORIES_STORAGE_KEY || "subli_inca_catalog_subcategories";
    const taxonomyKey = window.SUBLI_TAXONOMY_STORAGE_KEY || "subli_inca_catalog_taxonomy";
    if (event.key !== subcatsKey && event.key !== taxonomyKey) return;
    if (typeof window.getSubliCatalogTaxonomy === "function") {
        window.SUBLI_CATALOG_TAXONOMY = window.getSubliCatalogTaxonomy();
    }
    if (typeof actualizarFiltrosCategoriasAdicionales === "function" && Array.isArray(productosDisponibles)) {
        actualizarFiltrosCategoriasAdicionales(productosDisponibles);
    }
    if (typeof renderizarBarraSubcategorias === "function" && typeof categoriaCatalogoActiva === "string") {
        renderizarBarraSubcategorias(categoriaCatalogoActiva);
    }
});

function coincideCategoria(producto, categoria) {
    const clave = normalizarCategoriaCatalogo(categoria || "Todos");
    const catProducto = normalizarCategoriaCatalogo(producto?.categoria);
    if (clave === "todos") return true;
    if (clave === "ofertas") return producto?.destacado === true || producto?.destacado === 1 || producto?.destacado === "true";
    return Boolean(catProducto) && catProducto === clave;
}

function coincideSubcategoria(producto, subcategoria) {
    const claveSub = normalizarCategoriaCatalogo(subcategoria || "Todos");
    if (!claveSub || claveSub === "todos") return true;
    const subProducto = normalizarCategoriaCatalogo(producto?.subcategoria);
    if (subProducto) return subProducto === claveSub;
    const texto = `${producto?.nombre || ""} ${producto?.descripcion || ""}`
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return texto.includes(claveSub);
}

function mostrarConfirmacionCarrito() {
    document.querySelector(".cart-toast")?.remove();
    const toast = document.createElement("div");
    toast.className = "cart-toast";
    toast.setAttribute("role", "status");
    toast.textContent = "Producto agregado al carrito";
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    window.setTimeout(() => toast.remove(), 2600);
}

document.querySelectorAll(".reveal-on-scroll").forEach(observarElemento);

const showcaseItems = Array.from(document.querySelectorAll("[data-showcase-item]"));
const showcaseLabel = document.getElementById("showcase-scene-label");
const showcaseScenes = [
    { label: "01 / DISEÑO CON IDENTIDAD", scale: 1, x: "0%", y: "0%" },
    { label: "02 / COLOR PARA CADA DÍA", scale: 1.07, x: "-1.5%", y: "-1%" },
    { label: "03 / REGALOS CON HISTORIA", scale: 1.1, x: "1.5%", y: "-2%" },
    { label: "04 / HECHO A TU ESTILO", scale: 1.04, x: "0%", y: "1%" }
];
let showcaseSceneIndex = 0;
function cambiarEscaparate(desplazamiento) {
    showcaseSceneIndex = (showcaseSceneIndex + desplazamiento + showcaseScenes.length) % showcaseScenes.length;
    const escena = showcaseScenes[showcaseSceneIndex];
    if (showcaseLabel) showcaseLabel.textContent = escena.label;
    showcaseItems.forEach(item => {
        item.style.setProperty("--view-scale", String(escena.scale));
        item.style.setProperty("--view-x", escena.x);
        item.style.setProperty("--view-y", escena.y);
    });
}
document.querySelector("[data-showcase-prev]")?.addEventListener("click", () => cambiarEscaparate(-1));
document.querySelector("[data-showcase-next]")?.addEventListener("click", () => cambiarEscaparate(1));

const spinStudio = document.querySelector("[data-spin-studio]");
if (spinStudio) {
    let mugViewerLoaded = false;
    const cargarVisorTaza3D = () => {
        if (mugViewerLoaded) return;
        mugViewerLoaded = true;
        import("./mug-3d.js?v=25").then(({ mountMugViewer }) => mountMugViewer(spinStudio)).catch(error => {
            console.error("No se pudo iniciar el visor 3D de la taza.", error);
            const status = spinStudio.querySelector("[data-spin-status]");
            if (status) {
                status.textContent = "No se pudo cargar el visor 3D. Comprueba la conexión e inténtalo de nuevo.";
                status.hidden = false;
            }
        });
    };
    if ("IntersectionObserver" in window) {
        const mugObserver = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting)) {
                mugObserver.disconnect();
                cargarVisorTaza3D();
            }
        }, { rootMargin: "300px 0px" });
        mugObserver.observe(spinStudio);
    } else {
        cargarVisorTaza3D();
    }
}

const mugComparison = document.querySelector("[data-mug-comparison]");
const mugRange = mugComparison?.querySelector(".mug-range");
const mugHandle = mugComparison?.querySelector("[data-mug-handle]");
const syncMugComparison = () => {
    if (mugComparison && mugRange) {
        mugComparison.style.setProperty("--compare-position", `${mugRange.value}%`);
    }
};
let mugComparisonTouched = false;
let mugComparisonDemoPlayed = false;
let mugDemoRaf = 0;

const stopMugComparisonDemo = () => {
    mugComparisonTouched = true;
    if (mugDemoRaf) {
        window.cancelAnimationFrame(mugDemoRaf);
        mugDemoRaf = 0;
    }
    mugComparison?.classList.remove("is-demoing");
};

mugRange?.addEventListener("pointerdown", stopMugComparisonDemo, { passive: true });
mugRange?.addEventListener("touchstart", stopMugComparisonDemo, { passive: true });
mugRange?.addEventListener("keydown", stopMugComparisonDemo);
mugRange?.addEventListener("input", event => {
    if (event.isTrusted) stopMugComparisonDemo();
    syncMugComparison();
});

if (mugComparison && mugRange && mugHandle) {
    let touchDragState = null;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartPercent = 50;

    mugHandle.addEventListener("touchstart", event => {
        if (!event.touches || event.touches.length !== 1) return;
        const touch = event.touches[0];
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        touchStartPercent = Number(mugRange.value) || 50;
        touchDragState = "pending";
    }, { passive: true });

    mugHandle.addEventListener("touchmove", event => {
        if (!touchDragState || touchDragState === "cancelled" || !event.touches || event.touches.length !== 1) return;
        const touch = event.touches[0];
        const deltaX = Math.abs(touch.clientX - touchStartX);
        const deltaY = Math.abs(touch.clientY - touchStartY);

        if (touchDragState === "pending") {
            if (deltaX < 4 && deltaY < 4) return;
            if (deltaY > deltaX) {
                touchDragState = "cancelled";
                return;
            }
            touchDragState = "horizontal";
            stopMugComparisonDemo();
        }

        if (touchDragState === "horizontal") {
            event.preventDefault();
            const rect = mugComparison.getBoundingClientRect();
            if (!rect.width) return;
            const offsetPercent = ((touch.clientX - touchStartX) / rect.width) * 100;
            const isMobileComparison = window.matchMedia("(max-width: 768px)").matches;
            const minPercent = isMobileComparison ? 15 : 0;
            const maxPercent = isMobileComparison ? 85 : 100;
            const nextPercent = Math.min(maxPercent, Math.max(minPercent, touchStartPercent + offsetPercent));
            mugRange.value = nextPercent.toFixed(1);
            syncMugComparison();
        }
    }, { passive: false });

    const resetMugHandleTouch = () => {
        touchDragState = null;
    };
    mugHandle.addEventListener("touchend", resetMugHandleTouch, { passive: true });
    mugHandle.addEventListener("touchcancel", resetMugHandleTouch, { passive: true });
}
syncMugComparison();

if (mugComparison && mugRange && !prefersReducedMotion && "IntersectionObserver" in window) {
    const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const playMugComparisonDemo = () => {
        if (mugComparisonTouched || mugComparisonDemoPlayed) return;
        mugComparisonDemoPlayed = true;
        window.setTimeout(() => {
            if (mugComparisonTouched) return;
            const startValue = Number(mugRange.value) || 50;
            const peakValue = 68;
            const outDuration = 900;
            const pauseDuration = 180;
            const backDuration = 900;
            const totalDuration = outDuration + pauseDuration + backDuration;
            let startTime = 0;
            mugComparison.classList.add("is-demoing");

            const step = now => {
                if (mugComparisonTouched) {
                    mugComparison.classList.remove("is-demoing");
                    mugDemoRaf = 0;
                    return;
                }
                if (!startTime) startTime = now;
                const elapsed = Math.min(now - startTime, totalDuration);
                let value = startValue;
                if (elapsed < outDuration) {
                    value = startValue + (peakValue - startValue) * easeInOutCubic(elapsed / outDuration);
                } else if (elapsed < outDuration + pauseDuration) {
                    value = peakValue;
                } else {
                    const backProgress = Math.min((elapsed - outDuration - pauseDuration) / backDuration, 1);
                    value = peakValue + (startValue - peakValue) * easeInOutCubic(backProgress);
                }

                mugComparison.style.setProperty("--compare-position", `${value.toFixed(3)}%`);
                mugRange.value = String(Math.round(value));

                if (elapsed < totalDuration) {
                    mugDemoRaf = window.requestAnimationFrame(step);
                } else {
                    mugRange.value = String(startValue);
                    syncMugComparison();
                    mugComparison.classList.remove("is-demoing");
                    mugDemoRaf = 0;
                }
            };
            mugDemoRaf = window.requestAnimationFrame(step);
        }, 320);
    };

    const comparisonObserver = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
            comparisonObserver.disconnect();
            playMugComparisonDemo();
        }
    }, { threshold: 0.45 });
    comparisonObserver.observe(mugComparison);
}

document.querySelectorAll("[data-personalize-taza]").forEach(boton => {
    boton.addEventListener("click", event => {
        event.preventDefault();
        seleccionarCategoriaDesdeDock("Tazas", { scroll: false });
        const seccionPersonalizar = document.getElementById("personalizar");
        seccionPersonalizar?.scrollIntoView({ behavior: "smooth", block: "start" });
        const tarjeta3D = seccionPersonalizar?.querySelector(".explore-3d");
        if (tarjeta3D) {
            tarjeta3D.classList.remove("is-highlighted");
            void tarjeta3D.offsetWidth;
            tarjeta3D.classList.add("is-highlighted");
            window.setTimeout(() => tarjeta3D.classList.remove("is-highlighted"), 1400);
        }
    });
});

const mobileMenuButton = document.querySelector(".mobile-menu-toggle");
const mainNavElement = document.getElementById("main-nav");
const navDropdownElement = mainNavElement?.querySelector(".nav-dropdown");
const navDropdownTrigger = navDropdownElement?.querySelector(".nav-dropdown-trigger");

let mobileMenuScrollY = 0;
let mobileMenuScrollLocked = false;

function bloquearScrollMenuMovil() {
    if (mobileMenuScrollLocked) return;
    mobileMenuScrollY = window.scrollY || window.pageYOffset || 0;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    if (typeof window.matchMedia === "function" && window.matchMedia("(max-width: 768px)").matches) {
        document.body.style.position = "fixed";
        document.body.style.top = `-${mobileMenuScrollY}px`;
        document.body.style.left = "0";
        document.body.style.right = "0";
        document.body.style.width = "100%";
    }
    mobileMenuScrollLocked = true;
}

function desbloquearScrollMenuMovil() {
    if (!mobileMenuScrollLocked) return;
    const savedY = mobileMenuScrollY;
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    mobileMenuScrollLocked = false;
    const prevBehavior = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, savedY);
    document.documentElement.style.scrollBehavior = prevBehavior;
}

function sincronizarIconoMenuMovil(abierto) {
    if (!mobileMenuButton) return;
    mobileMenuButton.setAttribute("aria-expanded", String(abierto));
    mobileMenuButton.setAttribute("aria-label", abierto ? "Cerrar menú" : "Abrir menú");
    const icono = mobileMenuButton.querySelector("i");
    if (icono) {
        icono.classList.toggle("fa-bars", !abierto);
        icono.classList.toggle("fa-xmark", abierto);
    }
    document.documentElement.classList.toggle("menu-open", abierto);
    document.body.classList.toggle("menu-open", abierto);
    if (abierto) {
        bloquearScrollMenuMovil();
    } else {
        desbloquearScrollMenuMovil();
    }
}

function cerrarMenuMovil() {
    if (!mainNavElement) return;
    mainNavElement.classList.remove("is-open");
    sincronizarIconoMenuMovil(false);
    navDropdownElement?.classList.remove("is-open");
    navDropdownTrigger?.setAttribute("aria-expanded", "false");
    navDropdownTrigger?.blur();
}

mobileMenuButton?.addEventListener("click", event => {
    event.stopPropagation();
    const button = event.currentTarget;
    const menu = document.getElementById(button.getAttribute("aria-controls"));
    const open = button.getAttribute("aria-expanded") !== "true";
    menu?.classList.toggle("is-open", open);
    sincronizarIconoMenuMovil(open);
    if (!open) {
        navDropdownElement?.classList.remove("is-open");
        navDropdownTrigger?.setAttribute("aria-expanded", "false");
        navDropdownTrigger?.blur();
    }
});

navDropdownTrigger?.addEventListener("click", event => {
    if (!window.matchMedia("(max-width: 768px)").matches) return;
    event.preventDefault();
    event.stopPropagation();
    const isOpen = navDropdownElement?.classList.toggle("is-open");
    navDropdownTrigger.setAttribute("aria-expanded", String(Boolean(isOpen)));
    if (!isOpen) {
        navDropdownTrigger.blur();
    }
});

mainNavElement?.addEventListener("click", event => {
    const verTodos = event.target.closest?.("[data-nav-all-products]");
    if (verTodos) {
        event.preventDefault();
        cerrarMenuMovil();
        mostrarCatalogoGeneralPaginado();
        const fullCatalog = document.getElementById("catalogo-completo");
        window.setTimeout(() => fullCatalog?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
        return;
    }
    const link = event.target.closest?.("a:not(.nav-dropdown-trigger), [data-nav-category]");
    if (link && window.matchMedia("(max-width: 768px)").matches) {
        cerrarMenuMovil();
    }
});

document.addEventListener("click", event => {
    if (!mainNavElement?.classList.contains("is-open")) return;
    if (!event.target.closest?.(".site-header")) {
        cerrarMenuMovil();
    }
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && mainNavElement?.classList.contains("is-open")) {
        cerrarMenuMovil();
    }
});

const siteHeader = document.querySelector(".site-header");
function actualizarEstadoHeaderScroll() {
    if (!siteHeader) return;
    siteHeader.classList.toggle("is-scrolled", window.scrollY > 24);
}
actualizarEstadoHeaderScroll();
window.addEventListener("scroll", actualizarEstadoHeaderScroll, { passive: true });

document.querySelectorAll("[data-smooth-scroll]").forEach(enlace => {
    enlace.addEventListener("click", event => {
        const selectorDestino = enlace.getAttribute("data-smooth-scroll") || enlace.getAttribute("href");
        const destino = selectorDestino && selectorDestino.startsWith("#")
            ? document.querySelector(selectorDestino)
            : null;
        if (!destino) return;
        event.preventDefault();
        destino.scrollIntoView({ behavior: "smooth", block: "start" });
    });
});

document.querySelectorAll('a.hero-cta-primary[href="#productos"]').forEach(enlace => {
    enlace.addEventListener("click", event => {
        const destino = document.getElementById("productos");
        if (!destino || destino.hidden) return;
        event.preventDefault();
        const header = document.querySelector(".site-header, header");
        const headerHeight = header ? header.getBoundingClientRect().height : 0;
        const targetTop = window.scrollY + destino.getBoundingClientRect().top - headerHeight;
        window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
    });
});

function obtenerCategoriaInicialCatalogo(productos) {
    const activos = (Array.isArray(productos) ? productos : []).filter(p => p?.activo === true);
    if (activos.some(p => coincideCategoria(p, "Polos"))) return "Polos";
    const ordenPreferido = ["Polos", "Poleras", "Bodies", "Gorros", "Tomatodos", "Tazas", "Cojines", "Especial Navidad"];
    const conProductos = ordenPreferido.find(cat => activos.some(p => coincideCategoria(p, cat)));
    return conProductos || "Polos";
}

function obtenerEtiquetaTodosSubcategoria(categoria) {
    const clave = normalizarCategoriaCatalogo(categoria);
    if (clave === "polos") return "Todos los polos";
    if (clave === "poleras") return "Todas las poleras";
    if (clave === "bodies") return "Todos los bodies";
    if (clave === "gorros") return "Todos los gorros";
    if (clave === "tomatodos") return "Todos los tomatodos";
    if (clave === "especial navidad") return "Todo Especial Navidad";
    return `Todos en ${categoria}`;
}

let categoriaPendienteDock = null;
let categoriaCatalogoActiva = "Polos";
let subcategoriaCatalogoActiva = "Todos";
const subcategoryFiltersContainer = document.getElementById("subcategory-filters");

let subPeekCancelado = false;
let subTimerPulso = 0;
let subTimerRegreso = 0;
let subTimerSnap = 0;

function cancelarAnimacionSubcategorias() {
    subPeekCancelado = true;
    if (subTimerPulso) { window.clearTimeout(subTimerPulso); subTimerPulso = 0; }
    if (subTimerRegreso) { window.clearTimeout(subTimerRegreso); subTimerRegreso = 0; }
    if (subTimerSnap) { window.clearTimeout(subTimerSnap); subTimerSnap = 0; }
    if (subcategoryFiltersContainer) {
        subcategoryFiltersContainer.style.scrollSnapType = "";
    }
}

subcategoryFiltersContainer?.addEventListener("touchstart", cancelarAnimacionSubcategorias, { passive: true });
subcategoryFiltersContainer?.addEventListener("pointerdown", cancelarAnimacionSubcategorias, { passive: true });
subcategoryFiltersContainer?.addEventListener("wheel", cancelarAnimacionSubcategorias, { passive: true });

function animarEntradaSubcategorias(subEl) {
    if (!subEl || subEl.hidden) return;
    if (window.innerWidth > 768) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    cancelarAnimacionSubcategorias();
    subPeekCancelado = false;
    subEl.scrollLeft = 0;

    window.requestAnimationFrame(() => {
        if (subPeekCancelado || subEl.hidden) return;
        if (subEl.scrollWidth <= subEl.clientWidth) return;

        const pills = subEl.querySelectorAll(".subcategory-pill");
        pills.forEach((pill, idx) => {
            pill.style.setProperty("--sub-idx", String(idx));
            pill.classList.remove("is-stagger-enter");
        });
        void subEl.offsetWidth;
        pills.forEach(pill => pill.classList.add("is-stagger-enter"));

        subTimerPulso = window.setTimeout(() => {
            subTimerPulso = 0;
            if (subPeekCancelado || subEl.hidden || subEl.scrollLeft > 5) return;
            subEl.style.scrollSnapType = "none";
            subEl.scrollTo({ left: Math.min(45, subEl.scrollWidth - subEl.clientWidth), behavior: "smooth" });
            subTimerRegreso = window.setTimeout(() => {
                subTimerRegreso = 0;
                if (subPeekCancelado || subEl.hidden) return;
                subEl.scrollTo({ left: 0, behavior: "smooth" });
                subTimerSnap = window.setTimeout(() => {
                    subTimerSnap = 0;
                    subEl.style.scrollSnapType = "";
                }, 420);
            }, 380);
        }, 500);
    });
}

function renderizarBarraSubcategorias(categoriaSeleccionada, { animar = false } = {}) {
    if (!subcategoryFiltersContainer) return;
    cancelarAnimacionSubcategorias();
    categoriaCatalogoActiva = categoriaSeleccionada || "Polos";
    subcategoriaCatalogoActiva = "Todos";
    const subcategorias = obtenerSubcategoriasPorCategoria(categoriaCatalogoActiva);
    subcategoryFiltersContainer.replaceChildren();
    if (!subcategorias.length) {
        subcategoryFiltersContainer.hidden = true;
        return;
    }
    const productosCategoria = (Array.isArray(productosDisponibles) ? productosDisponibles : []).filter(
        p => p?.activo === true && coincideCategoria(p, categoriaCatalogoActiva)
    );
    subcategoryFiltersContainer.hidden = false;
    ["Todos", ...subcategorias].forEach((sub, idx) => {
        const cantidad = idx === 0
            ? productosCategoria.length
            : productosCategoria.filter(p => coincideSubcategoria(p, sub)).length;
        const etiquetaBase = idx === 0 ? obtenerEtiquetaTodosSubcategoria(categoriaCatalogoActiva) : sub;
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = `subcategory-pill${idx === 0 ? " is-active" : ""}`;
        pill.dataset.subcategoria = sub;
        pill.textContent = `${etiquetaBase} (${cantidad})`;
        pill.setAttribute("aria-pressed", String(idx === 0));
        subcategoryFiltersContainer.appendChild(pill);
    });

    if (animar) {
        animarEntradaSubcategorias(subcategoryFiltersContainer);
    }
}

subcategoryFiltersContainer?.addEventListener("click", event => {
    const pill = event.target.closest(".subcategory-pill");
    if (!pill || !subcategoryFiltersContainer.contains(pill)) return;
    subcategoriaCatalogoActiva = pill.dataset.subcategoria || "Todos";
    subcategoryFiltersContainer.querySelectorAll(".subcategory-pill").forEach(btn => {
        const activa = btn === pill;
        btn.classList.toggle("is-active", activa);
        btn.setAttribute("aria-pressed", String(activa));
    });
    if (productosCatalogoCargado && !productosCatalogoError) {
        renderizarProductosFiltradosEnCatalogo(productosDisponibles, categoriaCatalogoActiva, subcategoriaCatalogoActiva);
    }
});

function esCategoriaNavidad(categoria) {
    return normalizarCategoriaCatalogo(categoria).includes("navidad");
}

function esCategoriaAnoNuevo(categoria) {
    return normalizarCategoriaCatalogo(categoria).includes("ano nuevo");
}

function renderizarParticulasAnoNuevo(activar) {
    const container = document.getElementById("newyear-particles");
    if (!container) return;
    if (!activar) {
        container.replaceChildren();
        return;
    }
    container.replaceChildren();
    const tipos = [
        { glyph: "✦", cls: "is-sparkle-amber" },
        { glyph: "", cls: "is-confetti-gold" },
        { glyph: "✦", cls: "is-sparkle-gold" },
        { glyph: "", cls: "is-confetti-charcoal" },
        { glyph: "•", cls: "is-glitter-amber" },
        { glyph: "", cls: "is-confetti-amber" },
        { glyph: "✦", cls: "is-sparkle-charcoal" }
    ];
    const total = window.innerWidth <= 640 ? 22 : 34;
    for (let i = 0; i < total; i += 1) {
        const tipo = tipos[i % tipos.length];
        const span = document.createElement("span");
        span.className = `newyear-particle ${tipo.cls}`;
        if (tipo.glyph) span.textContent = tipo.glyph;
        const leftPct = 2 + ((i * 37) % 96);
        const sizePx = tipo.cls.includes("is-glitter")
            ? 10 + ((i * 2) % 6)
            : 13 + ((i * 3) % 8);
        const durSec = (11 + ((i * 1.9) % 9)).toFixed(1);
        const delaySec = -(0.8 + ((i / Math.max(1, total - 1)) * 16)).toFixed(2);
        const swayPx = i % 2 === 0 ? 18 : -18;
        const driftPx = i % 2 === 0 ? -16 : 16;
        const rotDeg = i % 2 === 0 ? 260 : -260;
        span.style.left = `${leftPct.toFixed(1)}%`;
        if (tipo.glyph) span.style.fontSize = `${sizePx}px`;
        span.style.setProperty("--ny-dur", `${durSec}s`);
        span.style.setProperty("--ny-delay", `${delaySec}s`);
        span.style.setProperty("--ny-sway", `${swayPx}px`);
        span.style.setProperty("--ny-drift", `${driftPx}px`);
        span.style.setProperty("--ny-rot", `${rotDeg}deg`);
        container.appendChild(span);
    }
}

function renderizarGuirnaldaAnoNuevo(activar) {
    const garland = document.getElementById("newyear-garland");
    if (!garland) return;
    if (!activar) {
        garland.replaceChildren();
        return;
    }
    const total = window.innerWidth <= 640 ? 12 : 22;
    garland.replaceChildren();
    const wireSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    wireSvg.setAttribute("class", "newyear-garland-wire");
    wireSvg.setAttribute("viewBox", "0 0 1200 22");
    wireSvg.setAttribute("preserveAspectRatio", "none");
    wireSvg.innerHTML = '<path d="M0 3 Q100 17 200 4 T400 4 T600 4 T800 4 T1000 4 T1200 3" fill="none" stroke="rgba(180,120,16,0.62)" stroke-width="1.6"/>';
    const track = document.createElement("div");
    track.className = "newyear-garland-track";
    const drops = [4, 9, 11, 8, 4, 8, 11, 9];
    const patrones = ["bulb-gold", "pennant-black", "bulb-champagne", "star-gold", "bulb-gold", "pennant-gold"];
    for (let i = 0; i < total; i += 1) {
        const item = document.createElement("span");
        item.className = "newyear-garland-item";
        item.style.setProperty("--ny-drop", `${drops[i % drops.length]}px`);
        const tipo = patrones[i % patrones.length];
        if (tipo === "bulb-gold" || tipo === "bulb-champagne") {
            const socket = document.createElement("span");
            socket.className = "newyear-bulb-socket";
            const led = document.createElement("span");
            led.className = `newyear-bulb-led ${tipo === "bulb-gold" ? "is-gold" : "is-champagne"}`;
            item.append(socket, led);
        } else if (tipo === "pennant-black" || tipo === "pennant-gold") {
            const pennant = document.createElement("span");
            pennant.className = `newyear-pennant ${tipo === "pennant-black" ? "is-black" : "is-gold"}`;
            item.append(pennant);
        } else {
            const stem = document.createElement("span");
            stem.className = "newyear-star-stem";
            const star = document.createElement("span");
            star.className = "newyear-star-charm";
            star.textContent = "✦";
            item.append(stem, star);
        }
        track.appendChild(item);
    }
    garland.append(wireSvg, track);
}

function actualizarAmbientacionAnoNuevo(categoriaSeleccionada = "") {
    const seccionCatalogo = document.getElementById("catalogo-completo");
    const bannerAnoNuevo = document.getElementById("newyear-banner");
    const activar = !soloOfertas && esCategoriaAnoNuevo(categoriaSeleccionada);
    document.body?.classList.remove("newyear-theme-active");
    seccionCatalogo?.classList.toggle("newyear-theme-active", activar);
    bannerAnoNuevo?.classList.toggle("is-visible", activar);
    renderizarGuirnaldaAnoNuevo(activar);
    renderizarParticulasAnoNuevo(activar);
}

function renderizarGuirnaldaNavidad(activar) {
    const garland = document.getElementById("navidad-garland");
    if (!garland) return;
    if (!activar) {
        garland.replaceChildren();
        return;
    }
    const tonos = ["is-gold", "is-ruby", "is-pearl"];
    const total = window.innerWidth <= 640 ? 12 : 24;
    garland.replaceChildren();
    const wireSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    wireSvg.setAttribute("class", "navidad-garland-wire");
    wireSvg.setAttribute("viewBox", "0 0 1200 20");
    wireSvg.setAttribute("preserveAspectRatio", "none");
    wireSvg.innerHTML = '<path d="M0 3 Q100 16 200 4 T400 4 T600 4 T800 4 T1000 4 T1200 3" fill="none" stroke="rgba(44,34,27,0.55)" stroke-width="1.6"/>';
    const track = document.createElement("div");
    track.className = "navidad-garland-track";
    const drops = [4, 9, 11, 8, 4, 8, 11, 9];
    for (let i = 0; i < total; i += 1) {
        const item = document.createElement("span");
        item.className = "navidad-bulb-item";
        item.style.setProperty("--bulb-drop", `${drops[i % drops.length]}px`);
        const socket = document.createElement("span");
        socket.className = "navidad-bulb-socket";
        const led = document.createElement("span");
        led.className = `navidad-bulb-led ${tonos[i % tonos.length]}`;
        item.append(socket, led);
        track.appendChild(item);
    }
    garland.append(wireSvg, track);
}

function renderizarNieveNavidad(activar) {
    const container = document.getElementById("navidad-snow-particles");
    if (!container) return;
    if (!activar) {
        container.replaceChildren();
        return;
    }
    container.replaceChildren();
    const tipos = [
        { glyph: "❄", cls: "is-ice" },
        { glyph: "✦", cls: "is-ruby-star" },
        { glyph: "❅", cls: "is-gold-flake" },
        { glyph: "•", cls: "is-ruby-star" },
        { glyph: "❄", cls: "is-ice" },
        { glyph: "✦", cls: "is-gold-star" }
    ];
    const total = 26;
    for (let i = 0; i < total; i += 1) {
        const tipo = tipos[i % tipos.length];
        const span = document.createElement("span");
        span.className = `navidad-particle ${tipo.cls}`;
        span.textContent = tipo.glyph;
        const leftPct = 3 + ((i * 37) % 94);
        const sizePx = 12 + ((i * 3) % 9);
        const durNum = 28 + ((i * 3.17) % 18);
        const durSec = durNum.toFixed(1);
        const delaySec = -(2 + ((i / (total - 1)) * 33)).toFixed(2);
        const swayPx = i % 2 === 0 ? 18 : -18;
        const driftPx = i % 2 === 0 ? -14 : 16;
        span.style.left = `${leftPct.toFixed(1)}%`;
        span.style.fontSize = `${sizePx}px`;
        span.style.setProperty("--fall-dur", `${durSec}s`);
        span.style.setProperty("--fall-delay", `${delaySec}s`);
        span.style.setProperty("--sway-x", `${swayPx}px`);
        span.style.setProperty("--drift-x", `${driftPx}px`);
        container.appendChild(span);
    }
}

function actualizarEncabezadoCatalogo() {
    const seccionCatalogo = document.getElementById("catalogo-completo");
    const catalogHeading = seccionCatalogo?.querySelector(".catalog-heading");
    if (!catalogHeading) return;
    const eyebrowEl = catalogHeading.querySelector(".eyebrow");
    const titleEl = catalogHeading.querySelector("#catalog-title");
    const subtitleEl = catalogHeading.querySelector("p:not(.eyebrow)");

    if (seccionCatalogo.classList.contains("ofertas-theme-active")) {
        if (eyebrowEl) eyebrowEl.textContent = "PROMOCIONES ACTIVAS";
        if (titleEl) titleEl.innerHTML = "Ofertas <em>especiales</em>";
        if (subtitleEl) subtitleEl.textContent = "Descuentos exclusivos por tiempo limitado.";
    } else if (seccionCatalogo.classList.contains("navidad-theme-active")) {
        if (eyebrowEl) eyebrowEl.textContent = "EDICIÓN DE TEMPORADA";
        if (titleEl) titleEl.innerHTML = "Especial <em>Navidad</em>";
        if (subtitleEl) subtitleEl.textContent = "Regalos personalizados para sorprender en estas fiestas.";
    } else if (seccionCatalogo.classList.contains("newyear-theme-active")) {
        if (eyebrowEl) eyebrowEl.textContent = "EDICIÓN DE TEMPORADA";
        if (titleEl) titleEl.innerHTML = "Especial <em>Año Nuevo</em>";
        if (subtitleEl) subtitleEl.textContent = "Celebra el nuevo año con diseños personalizados llenos de brillo.";
    } else {
        if (eyebrowEl) eyebrowEl.textContent = "ENCUENTRA TU FAVORITO";
        if (titleEl) titleEl.innerHTML = "Todo el <em>catálogo</em>";
        if (subtitleEl) subtitleEl.textContent = "Explora todas las opciones de personalización.";
    }
}

function actualizarAmbientacionNavidad(categoriaSeleccionada = "") {
    const seccionCatalogo = document.getElementById("catalogo-completo");
    const bannerNavidad = document.getElementById("navidad-banner");
    const activar = !soloOfertas && esCategoriaNavidad(categoriaSeleccionada);
    seccionCatalogo?.classList.toggle("navidad-theme-active", activar);
    bannerNavidad?.classList.toggle("is-visible", activar);
    renderizarGuirnaldaNavidad(activar);
    renderizarNieveNavidad(activar);
    actualizarAmbientacionAnoNuevo(categoriaSeleccionada);
    actualizarEncabezadoCatalogo();
}

let ultimoModoMovilGuirnalda = window.innerWidth <= 640;
window.addEventListener("resize", () => {
    if (document.activeElement && (document.activeElement.id === "mobileSearchInput" || document.activeElement.id === "buscador")) return;
    const esMovilAhora = window.innerWidth <= 640;
    if (esMovilAhora === ultimoModoMovilGuirnalda) return;
    ultimoModoMovilGuirnalda = esMovilAhora;
    const seccionCatalogo = document.getElementById("catalogo-completo");
    if (seccionCatalogo?.classList.contains("navidad-theme-active")) {
        renderizarGuirnaldaNavidad(true);
    }
    if (seccionCatalogo?.classList.contains("newyear-theme-active")) {
        renderizarGuirnaldaAnoNuevo(true);
    }
});

const CATALOG_PAGE_SIZE = 12;
let visibleCatalogCount = CATALOG_PAGE_SIZE;
let currentCatalogProducts = [];
const catalogLoadMoreWrap = document.getElementById("catalog-load-more-wrap");
const catalogLoadMoreCount = document.getElementById("catalog-load-more-count");
const btnCatalogLoadMore = document.getElementById("btn-catalog-load-more");

function actualizarControlesPaginacionCatalogo(mostrados, total) {
    if (!catalogLoadMoreWrap) return;
    const hayMas = total > mostrados;
    catalogLoadMoreWrap.hidden = !hayMas;
    if (catalogLoadMoreCount) {
        catalogLoadMoreCount.textContent = `Mostrando ${mostrados} de ${total} productos`;
    }
}

function crearTarjetaCatalogoHtml(producto) {
    const tarjeta = document.createElement("article");
    tarjeta.classList.add("product-card");
    tarjeta.innerHTML = `
        <div class="product-image">
            <img src="" alt="${window.escapeHTML(producto.nombre)}">
        </div>
        <div class="product-info">
            <h3>${window.escapeHTML(producto.nombre)}</h3>
            <p>${window.escapeHTML(producto.descripcion)}</p>
            <span class="product-price">S/ ${window.escapeHTML(Number(producto.precio || 0).toFixed(2))}</span>
            <a href="#" class="product-button" data-id="${window.escapeHTML(producto.id)}">Ver producto</a>
        </div>
    `;
    return tarjeta;
}

function renderizarListaPaginadaEnCatalogo(productosLista, { reset = true } = {}) {
    const lista = Array.isArray(productosLista) ? productosLista : [];
    const indiceInicio = reset ? 0 : Math.min(visibleCatalogCount - CATALOG_PAGE_SIZE, lista.length);
    if (reset) {
        visibleCatalogCount = CATALOG_PAGE_SIZE;
        currentCatalogProducts = lista;
        limpiarContenedor(catalogoContainer);
    }
    const visibles = currentCatalogProducts.slice(0, visibleCatalogCount);
    const lote = reset ? visibles : currentCatalogProducts.slice(indiceInicio, visibleCatalogCount);
    lote.forEach(producto => {
        const tarjeta = crearTarjetaCatalogoHtml(producto);
        catalogoContainer?.appendChild(tarjeta);
        prepararTarjetaProducto(tarjeta, producto);
    });
    actualizarControlesPaginacionCatalogo(visibles.length, currentCatalogProducts.length);
}

btnCatalogLoadMore?.addEventListener("click", () => {
    visibleCatalogCount += CATALOG_PAGE_SIZE;
    renderizarListaPaginadaEnCatalogo(currentCatalogProducts, { reset: false });
});

function renderizarProductosFiltradosEnCatalogo(productos, categoriaSeleccionada, subcategoriaSeleccionada = "Todos") {
    actualizarAmbientacionNavidad(categoriaSeleccionada);
    const productosFiltrados = (Array.isArray(productos) ? productos : []).filter(producto =>
        producto?.activo === true
        && coincideCategoria(producto, categoriaSeleccionada)
        && coincideSubcategoria(producto, subcategoriaSeleccionada)
    );

    if (productosFiltrados.length === 0) {
        limpiarContenedor(catalogoContainer);
        currentCatalogProducts = [];
        visibleCatalogCount = CATALOG_PAGE_SIZE;
        actualizarControlesPaginacionCatalogo(0, 0);
        const estado = document.createElement("div");
        estado.className = "no-products";
        const titulo = document.createElement("h3");
        titulo.textContent = "No hay productos disponibles";
        const descripcion = document.createElement("p");
        descripcion.textContent = "Actualmente no tenemos productos disponibles en esta categoría.";
        const btnVerDisponibles = document.createElement("button");
        btnVerDisponibles.type = "button";
        btnVerDisponibles.className = "no-products-cta";
        btnVerDisponibles.textContent = "Ver productos disponibles";
        btnVerDisponibles.addEventListener("click", () => mostrarCatalogoGeneralPaginado());
        estado.append(titulo, descripcion, btnVerDisponibles);
        catalogoContainer?.appendChild(estado);
        return;
    }

    renderizarListaPaginadaEnCatalogo(productosFiltrados, { reset: true });
}

let soloOfertas = false;
const offersActiveBar = document.getElementById("offers-active-bar");
const offersActiveCount = document.getElementById("offers-active-count");
const btnClearOffers = document.getElementById("btn-clear-offers");

function renderizarParticulasOfertas(activar) {
    const container = document.getElementById("ofertas-floating-particles");
    if (!container) return;
    if (!activar) {
        container.replaceChildren();
        return;
    }
    container.replaceChildren();
    const tipos = [
        { glyph: "✦", cls: "is-star" },
        { glyph: "%", cls: "is-percent" },
        { glyph: "◆", cls: "is-diamond" },
        { glyph: "✦", cls: "is-star-deep" }
    ];
    const total = 20;
    for (let i = 0; i < total; i += 1) {
        const tipo = tipos[i % tipos.length];
        const span = document.createElement("span");
        span.className = `ofertas-particle ${tipo.cls}`;
        span.textContent = tipo.glyph;
        const leftPct = 3 + (i * (93 / (total - 1)));
        const sizePx = 11 + ((i * 3) % 8);
        const durSec = (6.2 + ((i * 1.1) % 4.8)).toFixed(1);
        const delaySec = -((i * 0.95) % Number(durSec)).toFixed(2);
        const swayPx = i % 2 === 0 ? 14 : -14;
        const driftPx = i % 2 === 0 ? -10 : 12;
        span.style.left = `${leftPct.toFixed(1)}%`;
        span.style.fontSize = `${sizePx}px`;
        span.style.setProperty("--rise-dur", `${durSec}s`);
        span.style.setProperty("--rise-delay", `${delaySec}s`);
        span.style.setProperty("--sway-x", `${swayPx}px`);
        span.style.setProperty("--drift-x", `${driftPx}px`);
        container.appendChild(span);
    }
}

function actualizarAmbientacionOfertas(activar) {
    const seccionCatalogo = document.getElementById("catalogo-completo");
    const bannerOfertas = document.getElementById("ofertas-banner");
    const activo = Boolean(activar);
    seccionCatalogo?.classList.toggle("ofertas-theme-active", activo);
    bannerOfertas?.classList.toggle("is-visible", activo);
    renderizarParticulasOfertas(activo);
    actualizarEncabezadoCatalogo();
}

function ocultarBarraOfertas() {
    soloOfertas = false;
    if (offersActiveBar) offersActiveBar.hidden = true;
    actualizarAmbientacionOfertas(false);
}

function mostrarCatalogoGeneralPaginado() {
    ocultarBarraOfertas();
    actualizarAmbientacionNavidad("");
    const seccionCatalogo = document.getElementById("catalogo-completo");
    seccionCatalogo?.classList.add("is-visible");
    document.querySelectorAll(".catalog-filter").forEach(boton => boton.classList.remove("active"));
    document.querySelectorAll(".category-card[data-categoria]").forEach(boton => {
        boton.classList.remove("is-active");
        boton.setAttribute("aria-pressed", "false");
    });
    if (subcategoryFiltersContainer) subcategoryFiltersContainer.hidden = true;
    categoriaCatalogoActiva = "Todos";
    subcategoriaCatalogoActiva = "Todos";
    renderizarProductosFiltradosEnCatalogo(productosDisponibles, "Todos", "Todos");
}

function desactivarFiltroOfertas() {
    mostrarCatalogoGeneralPaginado();
}

function renderizarOfertasEnCatalogo() {
    soloOfertas = true;
    actualizarAmbientacionNavidad("");
    actualizarAmbientacionOfertas(true);
    const seccionCatalogo = document.getElementById("catalogo-completo");
    seccionCatalogo?.classList.add("is-visible");
    document.querySelectorAll(".catalog-filter").forEach(boton => boton.classList.remove("active"));
    document.querySelector(".catalog-filter[data-offers-filter='true']")?.classList.add("active");
    document.querySelectorAll(".category-card[data-categoria]").forEach(boton => {
        boton.classList.remove("is-active");
        boton.setAttribute("aria-pressed", "false");
    });
    if (subcategoryFiltersContainer) subcategoryFiltersContainer.hidden = true;

    const ofertas = (Array.isArray(productosDisponibles) ? productosDisponibles : [])
        .filter(producto => producto?.activo === true && esProductoEnOferta(producto));

    if (offersActiveCount) offersActiveCount.textContent = String(ofertas.length);
    if (offersActiveBar) offersActiveBar.hidden = true;

    if (ofertas.length === 0) {
        limpiarContenedor(catalogoContainer);
        currentCatalogProducts = [];
        visibleCatalogCount = CATALOG_PAGE_SIZE;
        actualizarControlesPaginacionCatalogo(0, 0);
        const estado = document.createElement("div");
        estado.className = "no-products";
        const titulo = document.createElement("h3");
        titulo.textContent = "No hay productos disponibles";
        const descripcion = document.createElement("p");
        descripcion.textContent = "Actualmente no tenemos productos disponibles en esta categoría.";
        const btnVerDisponibles = document.createElement("button");
        btnVerDisponibles.type = "button";
        btnVerDisponibles.className = "no-products-cta";
        btnVerDisponibles.textContent = "Ver productos disponibles";
        btnVerDisponibles.addEventListener("click", desactivarFiltroOfertas);
        estado.append(titulo, descripcion, btnVerDisponibles);
        catalogoContainer?.appendChild(estado);
        return;
    }

    renderizarListaPaginadaEnCatalogo(ofertas, { reset: true });
}

btnClearOffers?.addEventListener("click", desactivarFiltroOfertas);
function activarVistaOfertas({ scroll = false } = {}) {
    cerrarMenuMovil();
    const fullCatalog = document.getElementById("catalogo-completo");
    fullCatalog?.classList.add("is-visible");
    if (productosCatalogoCargado && !productosCatalogoError) {
        renderizarOfertasEnCatalogo();
    } else {
        soloOfertas = true;
        actualizarAmbientacionNavidad("");
        actualizarAmbientacionOfertas(true);
        document.querySelectorAll(".catalog-filter").forEach(boton => boton.classList.remove("active"));
        document.querySelector(".catalog-filter[data-offers-filter='true']")?.classList.add("active");
        desplazarBarraCategoriasAlActivo({ delayMs: 0 });
        if (subcategoryFiltersContainer) subcategoryFiltersContainer.hidden = true;
        if (offersActiveBar) offersActiveBar.hidden = true;
        mostrarSkeletons(catalogoContainer, 6);
    }
    if (scroll) {
        window.setTimeout(() => fullCatalog?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
}

document.getElementById("btn-ofertas-ver-todo")?.addEventListener("click", desactivarFiltroOfertas);
document.getElementById("btn-navidad-ver-todo")?.addEventListener("click", mostrarCatalogoGeneralPaginado);
document.getElementById("btn-newyear-ver-todo")?.addEventListener("click", mostrarCatalogoGeneralPaginado);

function centrarElementoHorizontalEnContenedor(container, targetEl) {
    if (!container || !targetEl || container.scrollWidth <= container.clientWidth) return;
    const containerRect = container.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();
    const targetLeft = container.scrollLeft
        + (targetRect.left - containerRect.left)
        - (container.clientWidth / 2)
        + (targetRect.width / 2);
    const maxScroll = Math.max(0, container.scrollWidth - container.clientWidth);
    const clampedLeft = Math.min(maxScroll, Math.max(0, targetLeft));
    container.scrollTo({ left: clampedLeft, behavior: "smooth" });
}

function desplazarBarraCategoriasAlActivo({ delayMs = 0 } = {}) {
    const ejecutar = () => {
        const container = document.querySelector("#catalogo-completo .catalog-filters")
            || document.querySelector(".catalog-filters");
        const activeBtn = container?.querySelector(".catalog-filter.active");
        if (!container || !activeBtn) return;
        window.requestAnimationFrame(() => {
            centrarElementoHorizontalEnContenedor(container, activeBtn);
        });
    };
    if (delayMs > 0) {
        window.setTimeout(ejecutar, delayMs);
    } else {
        ejecutar();
    }
}

function desplazarHaciaCatalogoCompleto(seccionCatalogo) {
    if (!seccionCatalogo) return;
    window.requestAnimationFrame(() => {
        const header = document.querySelector("header, .site-header, .navbar");
        const headerHeight = header ? header.getBoundingClientRect().height : 72;
        const computedMargin = parseFloat(window.getComputedStyle(seccionCatalogo).scrollMarginTop) || 0;
        const isMobile = window.matchMedia("(max-width: 768px)").matches;
        const breathingRoom = isMobile ? 22 : 16;
        const offset = Math.max(headerHeight + breathingRoom, computedMargin);
        const targetTop = window.scrollY + seccionCatalogo.getBoundingClientRect().top - offset;
        window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
    });
}

function seleccionarCategoriaDesdeDock(categoriaSeleccionada, { scroll = true } = {}) {
    if (!categoriaSeleccionada) return;
    ocultarBarraOfertas();
    actualizarAmbientacionNavidad(categoriaSeleccionada);
    const seccionCatalogo = document.getElementById("catalogo-completo");
    seccionCatalogo?.classList.add("is-visible");

    const botonesFiltro = document.querySelectorAll(".catalog-filter");
    botonesFiltro.forEach(boton => boton.classList.remove("active"));
    const filtroCorrespondiente = Array.from(botonesFiltro).find(
        boton => normalizarCategoriaCatalogo(boton.dataset.categoria) === normalizarCategoriaCatalogo(categoriaSeleccionada)
    );
    if (filtroCorrespondiente) filtroCorrespondiente.classList.add("active");

    document.querySelectorAll(".category-card[data-categoria]").forEach(boton => {
        const activa = normalizarCategoriaCatalogo(boton.dataset.categoria) === normalizarCategoriaCatalogo(categoriaSeleccionada);
        boton.classList.toggle("is-active", activa);
        boton.setAttribute("aria-pressed", String(activa));
    });
    renderizarBarraSubcategorias(categoriaSeleccionada);

    if (productosCatalogoCargado && !productosCatalogoError) {
        categoriaPendienteDock = null;
        renderizarProductosFiltradosEnCatalogo(productosDisponibles, categoriaSeleccionada, "Todos");
    } else if (!productosCatalogoCargado) {
        categoriaPendienteDock = categoriaSeleccionada;
        mostrarSkeletons(catalogoContainer, 6);
    }

    desplazarBarraCategoriasAlActivo({ delayMs: 0 });
    if (scroll) {
        desplazarHaciaCatalogoCompleto(seccionCatalogo);
    }
}

document.querySelector(".nav-dropdown-menu")?.addEventListener("click", event => {
    const boton = event.target.closest?.("[data-nav-category]");
    if (!boton) return;
    event.preventDefault();
    seleccionarCategoriaDesdeDock(boton.dataset.navCategory, { scroll: true });
    document.getElementById("main-nav")?.classList.remove("is-open");
});

document.querySelector(".category-dock")?.addEventListener("click", event => {
    const categoria = event.target.closest?.(".category-card[data-categoria]");
    if (!categoria || categoria.dataset.action === "open-special-customization") return;
    event.preventDefault();
    const dock = event.currentTarget;
    centrarElementoHorizontalEnContenedor(dock, categoria);
    seleccionarCategoriaDesdeDock(categoria.dataset.categoria, { scroll: true });
});

function actualizarEstadoBotonesDock(dock, btnPrev, btnNext) {
    if (!dock) return;
    const alInicio = dock.scrollLeft <= 2;
    const alFinal = dock.scrollLeft + dock.clientWidth >= dock.scrollWidth - 8;
    dock.classList.toggle("at-end", alFinal);
    dock.closest("#category-dock-shell")?.classList.toggle("at-end", alFinal);
    if (btnPrev && btnNext) {
        btnPrev.classList.toggle("is-disabled", alInicio);
        btnNext.classList.toggle("is-disabled", alFinal);
    }
}

function actualizarControlesDockCategorias() {
    const shell = document.getElementById("category-dock-shell");
    const dock = shell?.querySelector(".category-dock");
    const btnPrev = document.getElementById("category-dock-prev");
    const btnNext = document.getElementById("category-dock-next");
    if (!shell || !dock || !btnPrev || !btnNext) return;

    const totalTarjetas = dock.querySelectorAll(".category-card").length;
    const tieneOverflow = totalTarjetas > 8;
    shell.classList.toggle("has-overflow", tieneOverflow);
    btnPrev.setAttribute("aria-hidden", String(!tieneOverflow));
    btnNext.setAttribute("aria-hidden", String(!tieneOverflow));
    actualizarEstadoBotonesDock(dock, btnPrev, btnNext);
}

(() => {
    const shell = document.getElementById("category-dock-shell");
    const dock = shell?.querySelector(".category-dock");
    const btnPrev = document.getElementById("category-dock-prev");
    const btnNext = document.getElementById("category-dock-next");
    if (!shell || !dock || !btnPrev || !btnNext) return;

    const desplazarDock = direccion => {
        const tarjeta = dock.querySelector(".category-card");
        const paso = tarjeta ? Math.round((tarjeta.getBoundingClientRect().width + 12) * 2) : 280;
        dock.scrollBy({ left: direccion * paso, behavior: "smooth" });
    };

    btnPrev.addEventListener("click", () => desplazarDock(-1));
    btnNext.addEventListener("click", () => desplazarDock(1));
    dock.addEventListener("scroll", () => actualizarEstadoBotonesDock(dock, btnPrev, btnNext), { passive: true });

    let peekCancelado = false;
    let peekEnPantalla = false;
    let peekRafId = 0;
    let peekTimerId = 0;

    const cancelarPeekDock = () => {
        peekCancelado = true;
        if (peekTimerId) {
            window.clearTimeout(peekTimerId);
            peekTimerId = 0;
        }
        if (peekRafId) {
            window.cancelAnimationFrame(peekRafId);
            peekRafId = 0;
        }
        dock.style.scrollSnapType = "";
    };

    dock.addEventListener("touchstart", cancelarPeekDock, { passive: true });
    dock.addEventListener("pointerdown", cancelarPeekDock, { passive: true });
    dock.addEventListener("wheel", cancelarPeekDock, { passive: true });

    const ejecutarPeekDock = () => {
        if (window.innerWidth > 768) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        if (dock.scrollWidth <= dock.clientWidth + 10 || dock.scrollLeft > 5) return;

        cancelarPeekDock();
        peekCancelado = false;

        const distancia = Math.min(55, dock.scrollWidth - dock.clientWidth);
        const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

        const animarScroll = (desde, hasta, duracion, alTerminar) => {
            const inicio = performance.now();
            const paso = ahora => {
                if (peekCancelado) return;
                const progreso = Math.min(1, (ahora - inicio) / duracion);
                dock.scrollLeft = desde + (hasta - desde) * easeInOut(progreso);
                if (progreso < 1) {
                    peekRafId = window.requestAnimationFrame(paso);
                } else {
                    peekRafId = 0;
                    alTerminar?.();
                }
            };
            peekRafId = window.requestAnimationFrame(paso);
        };

        peekTimerId = window.setTimeout(() => {
            peekTimerId = 0;
            if (peekCancelado || !peekEnPantalla || dock.scrollLeft > 5) return;
            dock.style.scrollSnapType = "none";
            animarScroll(0, distancia, 480, () => {
                if (peekCancelado || !peekEnPantalla) return;
                peekTimerId = window.setTimeout(() => {
                    peekTimerId = 0;
                    if (peekCancelado || !peekEnPantalla) return;
                    animarScroll(distancia, 0, 480, () => {
                        dock.style.scrollSnapType = "";
                    });
                }, 140);
            });
        }, 420);
    };

    if ("IntersectionObserver" in window) {
        const dockObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    if (!peekEnPantalla) {
                        peekEnPantalla = true;
                        peekCancelado = false;
                        if (dock.scrollLeft <= 5) {
                            ejecutarPeekDock();
                        }
                    }
                } else {
                    peekEnPantalla = false;
                    cancelarPeekDock();
                    peekCancelado = false;
                }
            });
        }, { threshold: 0.4 });
        dockObserver.observe(shell);
    } else {
        peekEnPantalla = true;
        ejecutarPeekDock();
    }
    window.addEventListener("resize", () => {
        if (document.activeElement && (document.activeElement.id === "mobileSearchInput" || document.activeElement.id === "buscador")) return;
        actualizarControlesDockCategorias();
    });
    actualizarControlesDockCategorias();
})();

let reconectarPeekFiltrosCatalogo = null;

/* Animación 1 (solo al bajar a "Todo el catálogo"): réplica exacta del mecanismo de #category-dock-shell */
(() => {
    const shell = document.getElementById("catalog-filters-shell");
    const filters = shell?.querySelector(".catalog-filters") || document.querySelector("#catalogo-completo .catalog-filters");
    if (!shell || !filters) return;

    const actualizarEstadoFinFiltros = () => {
        if (filters.clientWidth === 0) return;
        const alFinal = filters.scrollLeft + filters.clientWidth >= filters.scrollWidth - 8;
        filters.classList.toggle("at-end", alFinal);
        shell.classList.toggle("at-end", alFinal);
    };

    filters.addEventListener("scroll", actualizarEstadoFinFiltros, { passive: true });

    let peekCancelado = false;
    let peekEnPantalla = false;
    let peekRafId = 0;
    let peekTimerId = 0;

    const limpiarTransformFiltros = () => {
        Array.from(filters.children).forEach(child => {
            child.style.transform = "";
            child.style.willChange = "";
        });
    };

    const cancelarPeekFiltros = () => {
        peekCancelado = true;
        if (peekTimerId) {
            window.clearTimeout(peekTimerId);
            peekTimerId = 0;
        }
        if (peekRafId) {
            window.cancelAnimationFrame(peekRafId);
            peekRafId = 0;
        }
        filters.style.removeProperty("scroll-snap-type");
        filters.style.removeProperty("scroll-behavior");
        filters.style.removeProperty("overflow-x");
        limpiarTransformFiltros();
    };

    filters.addEventListener("touchstart", cancelarPeekFiltros, { passive: true });
    filters.addEventListener("pointerdown", cancelarPeekFiltros, { passive: true });
    filters.addEventListener("wheel", cancelarPeekFiltros, { passive: true });

    const ejecutarPeekFiltros = () => {
        if (window.innerWidth > 768) return;
        if (filters.scrollLeft > 5) return;

        cancelarPeekFiltros();
        peekCancelado = false;

        const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

        peekTimerId = window.setTimeout(() => {
            peekTimerId = 0;
            if (peekCancelado || !peekEnPantalla || filters.scrollLeft > 5) return;

            filters.style.setProperty("scroll-snap-type", "none", "important");
            filters.style.setProperty("overflow-x", "auto", "important");
            filters.style.setProperty("scroll-behavior", "auto", "important");

            const tieneOverflow = filters.scrollWidth > filters.clientWidth + 4;
            let usarScrollLeft = tieneOverflow;
            let verificadoPrimerFrame = false;
            const distancia = tieneOverflow
                ? Math.min(65, filters.scrollWidth - filters.clientWidth)
                : 65;

            const aplicarDesplazamiento = valor => {
                if (usarScrollLeft) {
                    filters.scrollLeft = valor;
                } else {
                    const tx = `translate3d(${(-valor).toFixed(2)}px, 0, 0)`;
                    Array.from(filters.children).forEach(child => {
                        child.style.willChange = "transform";
                        child.style.transform = tx;
                    });
                }
            };

            const animarPaso = (desde, hasta, duracion, alTerminar) => {
                const inicio = performance.now();
                const paso = ahora => {
                    if (peekCancelado) {
                        limpiarTransformFiltros();
                        return;
                    }
                    const progreso = Math.min(1, (ahora - inicio) / duracion);
                    const valor = desde + (hasta - desde) * easeInOut(progreso);
                    aplicarDesplazamiento(valor);

                    if (usarScrollLeft && !verificadoPrimerFrame && hasta > desde && valor >= 4) {
                        verificadoPrimerFrame = true;
                        if (filters.scrollLeft < 1) {
                            usarScrollLeft = false;
                            aplicarDesplazamiento(valor);
                        }
                    }

                    if (progreso < 1) {
                        peekRafId = window.requestAnimationFrame(paso);
                    } else {
                        peekRafId = 0;
                        alTerminar?.();
                    }
                };
                peekRafId = window.requestAnimationFrame(paso);
            };

            animarPaso(0, distancia, 480, () => {
                if (peekCancelado || !peekEnPantalla) {
                    limpiarTransformFiltros();
                    return;
                }
                peekTimerId = window.setTimeout(() => {
                    peekTimerId = 0;
                    if (peekCancelado || !peekEnPantalla) {
                        limpiarTransformFiltros();
                        return;
                    }
                    animarPaso(distancia, 0, 480, () => {
                        filters.style.removeProperty("scroll-snap-type");
                        filters.style.removeProperty("scroll-behavior");
                        filters.style.removeProperty("overflow-x");
                        limpiarTransformFiltros();
                        actualizarEstadoFinFiltros();
                    });
                }, 140);
            });
        }, 420);
    };

    if ("IntersectionObserver" in window) {
        const filtersObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    actualizarEstadoFinFiltros();
                    if (!peekEnPantalla) {
                        peekEnPantalla = true;
                        peekCancelado = false;
                        if (filters.scrollLeft <= 5) {
                            ejecutarPeekFiltros();
                        }
                    }
                } else {
                    peekEnPantalla = false;
                    cancelarPeekFiltros();
                    peekCancelado = false;
                }
            });
        }, { threshold: 0.4 });
        filtersObserver.observe(shell);
    } else {
        peekEnPantalla = true;
        actualizarEstadoFinFiltros();
        ejecutarPeekFiltros();
    }

    reconectarPeekFiltrosCatalogo = () => {
        window.requestAnimationFrame(() => {
            actualizarEstadoFinFiltros();
            const rect = shell.getBoundingClientRect();
            const visible = rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0;
            if (visible && !peekEnPantalla && filters.scrollLeft <= 5) {
                peekEnPantalla = true;
                peekCancelado = false;
                ejecutarPeekFiltros();
            }
        });
    };

    window.addEventListener("resize", () => {
        if (document.activeElement && (document.activeElement.id === "mobileSearchInput" || document.activeElement.id === "buscador")) return;
        actualizarEstadoFinFiltros();
    });
    actualizarEstadoFinFiltros();
})();

document.querySelectorAll("[data-featured-filter]").forEach(link => link.addEventListener("click", event => {
    event.preventDefault();
    activarVistaOfertas({ scroll: true });
}));

const comparison = document.querySelector("[data-before-after]");
const comparisonRange = comparison?.querySelector(".comparison-range");
comparisonRange?.addEventListener("input", () => {
    comparison.style.setProperty("--compare-position", `${comparisonRange.value}%`);
});
if (comparison && comparisonRange) {
    comparison.style.setProperty("--compare-position", `${comparisonRange.value}%`);
    window.setTimeout(() => comparison.classList.add("is-ready"), 80);
}

mostrarSkeletons(contenedorProductos, 3, true);
mostrarSkeletons(catalogoContainer, 6, true);

document.addEventListener("pointermove", event => {
    if (prefersReducedMotion || event.pointerType !== "mouse") return;
    const tarjeta = event.target.closest?.(".tilt-card");
    if (!tarjeta) return;
    const rect = tarjeta.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    tarjeta.style.setProperty("--tilt-x", `${(x * 2.2).toFixed(2)}deg`);
    tarjeta.style.setProperty("--tilt-y", `${(-y * 2.2).toFixed(2)}deg`);
});

document.addEventListener("pointerout", event => {
    const tarjeta = event.target.closest?.(".tilt-card");
    if (tarjeta && !tarjeta.contains(event.relatedTarget)) {
        tarjeta.style.setProperty("--tilt-x", "0deg");
        tarjeta.style.setProperty("--tilt-y", "0deg");
    }
});

function cargarCatalogoProductos() {
    if (catalogoCargaEnCurso) return;
    catalogoCargaEnCurso = true;
    productosCatalogoCargado = false;
    productosCatalogoError = false;
    mostrarSkeletons(contenedorProductos, 3, true);
    mostrarSkeletons(catalogoContainer, 6, true);

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timeoutId = controller ? window.setTimeout(() => controller.abort(), 15000) : null;

    fetch(`${window.SUBLI_API_URL}/productos`, {
        method: "GET",
        headers: {
            "Accept": "application/json"
        },
        signal: controller ? controller.signal : undefined
    })
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP ${response.status} al obtener productos`);
            }
            return response.json();
        })
        .then(productos => {
            productosDisponibles = (Array.isArray(productos) ? productos : []).map(producto => {
                const cat = String(producto?.categoria || "").trim();
                if (cat.toLowerCase() === "termos" || cat.toLowerCase() === "termo") {
                    return { ...producto, categoria: "Tomatodos" };
                }
                return producto;
            });
            productosCatalogoCargado = true;
            productosCatalogoError = false;
            renderizarFavoritos();
            mostrarCarrito();
            actualizarFiltrosCategoriasAdicionales(productosDisponibles);

            limpiarContenedor(contenedorProductos);

            if (!buscando) {
                const seccionDestacados = document.getElementById("productos");
                const productosActivos = productosDisponibles.filter(producto => producto.activo === true);
                const productosDestacados = productosActivos.filter(producto =>
                    producto.destacado === true || producto.destacado === 1 || producto.destacado === "true"
                );
                if (seccionDestacados) {
                    seccionDestacados.hidden = productosDestacados.length === 0;
                }
                if (productosDestacados.length === 0) {
                    document.getElementById("catalogo-completo")?.classList.add("is-visible");
                }
                productosDestacados.forEach(producto => {
                    const tarjeta = document.createElement("article");
                    tarjeta.classList.add("product-card");
                    tarjeta.innerHTML = `
                <div class="product-image">
                    <img
                        src=""
                        alt="${window.escapeHTML(producto.nombre)}"
                    >
                </div>
                <div class="product-info">
                    <h3>${window.escapeHTML(producto.nombre)}</h3>
                    <p>${window.escapeHTML(producto.descripcion)}</p>
                    <span class="product-price">
                        S/ ${window.escapeHTML(producto.precio.toFixed(2))}
                    </span>
                    <a href="#" class="product-button" data-id="${window.escapeHTML(producto.id)}">
                        Ver producto
                    </a>
                </div>
            `;
                    contenedorProductos.appendChild(tarjeta);
                    prepararTarjetaProducto(tarjeta, producto);
                });

                const categoriaPendiente = categoriaPendienteDock;
                const categoriaInicialCatalogo = categoriaPendiente || obtenerCategoriaInicialCatalogo(productosDisponibles);
                categoriaPendienteDock = null;
                document.querySelectorAll(".catalog-filter").forEach(boton => {
                    boton.classList.toggle("active", normalizarCategoriaCatalogo(boton.dataset.categoria) === normalizarCategoriaCatalogo(categoriaInicialCatalogo));
                });
                desplazarBarraCategoriasAlActivo({ delayMs: 60 });
                document.querySelectorAll(".category-card[data-categoria]").forEach(boton => {
                    const activa = Boolean(categoriaPendiente) && normalizarCategoriaCatalogo(boton.dataset.categoria) === normalizarCategoriaCatalogo(categoriaPendiente);
                    boton.classList.toggle("is-active", activa);
                    boton.setAttribute("aria-pressed", String(activa));
                });
                if (soloOfertas) {
                    renderizarOfertasEnCatalogo();
                } else {
                    renderizarBarraSubcategorias(categoriaInicialCatalogo);
                    renderizarProductosFiltradosEnCatalogo(productosDisponibles, categoriaInicialCatalogo, "Todos");
                }
                if (buscador && document.activeElement === buscador && buscador.value.trim()) {
                    renderizarLiveSearch(buscador.value);
                }
            }
        })
        .catch(error => {
            console.error("Error al cargar el catálogo de productos:", error);
            mostrarAvisoApi(contenedorProductos);
            mostrarAvisoApi(catalogoContainer);
            productosCatalogoCargado = true;
            productosCatalogoError = true;
            renderizarFavoritos();
            if (buscador && document.activeElement === buscador && buscador.value.trim()) {
                renderizarLiveSearch(buscador.value);
            }
        })
        .finally(() => {
            if (timeoutId !== null) window.clearTimeout(timeoutId);
            catalogoCargaEnCurso = false;
        });
}

cargarCatalogoProductos();


    // =====================================================
// DETALLE DEL PRODUCTO
// =====================================================

const modal = document.getElementById("product-modal");

const modalClose = document.getElementById("modal-close");
const modalInfo = modal?.querySelector(".modal-info");
const botonFavoritosFlotante = document.getElementById("btn-favoritos-flotante");
const favoritosFlotanteContador = document.getElementById("favoritos-flotante-contador");
const wishlistModal = document.getElementById("wishlist-modal");
const wishlistClose = document.getElementById("wishlist-close");
const wishlistItems = document.getElementById("wishlist-items");
const wishlistEmptyState = document.getElementById("wishlist-empty-state");
const wishlistEmptyMessage = document.getElementById("wishlist-empty-message");
const wishlistCatalogButton = document.getElementById("btn-wishlist-catalogo");
const wishlistCountHeader = document.getElementById("wishlist-count-header");
const wishlistClearButton = document.getElementById("btn-limpiar-favoritos");
const wishlistFooter = document.getElementById("wishlist-footer");
const wishlistTotal = document.getElementById("wishlist-total");
const wishlistAddAllButton = document.getElementById("btn-agregar-todos-favoritos");
const specialCustomizationModal = document.getElementById("special-customization-modal");
const specialCustomizationClose = document.getElementById("special-customization-close");
const specialCustomizationLink = document.getElementById("special-customization-personalize");
const specialCustomizationQuote = document.getElementById("special-customization-whatsapp");
let specialCustomizationTrigger = null;

let modalImage = document.getElementById("modal-product-image");
let modalGalleryThumbnails = document.getElementById("modal-gallery-thumbnails");

const modalName = document.getElementById("modal-product-name");

const modalDescription = document.getElementById("modal-product-description");

const modalPrice = document.getElementById("modal-product-price");
const modalOldPrice = document.getElementById("modal-product-old-price");
const modalDiscountBadge = document.getElementById("modal-product-discount");
const modalCategoryBadge = document.getElementById("modal-product-category");
const modalVariante = document.getElementById("modal-variante");
const modalVariantField = document.querySelector(".modal-variant-field");
const modalVariantes = document.getElementById("modal-variantes");
const modalVarianteEtiqueta = document.getElementById("modal-variante-label");
const modalNotaPedido = document.getElementById("modal-nota-pedido");
const modalCustomization = document.getElementById("modal-customization");
const modalCustomizationToggle = document.getElementById("modal-customization-toggle");
const modalCustomizationFields = document.getElementById("modal-customization-fields");
const modalDiseno = document.getElementById("modal-diseno");
const modalDisenoCampo = document.querySelector(".design-order");
const modalDisenoPreview = document.getElementById("modal-diseno-preview");
const modalDisenoImagen = document.getElementById("modal-diseno-imagen");
const modalDisenoNombre = document.getElementById("modal-diseno-nombre");
const modalDisenoQuitar = document.getElementById("modal-diseno-quitar");
const modalDisenoEstado = document.getElementById("modal-diseno-estado");
let productoActual = null;
let elementoEnfoqueAnterior = null;
let modalDisenoObjectUrl = "";
let modalDisenoReferencia = "";
let modalOpcionesVariantes = [];
let modalIncrementoPrecio = 0;
let modalPrecioFijoVariante = null;
let modalGaleria = [];
let modalGaleriaIndice = 0;
const CLAVE_FAVORITOS = "subli_inca_favorites";
const productosFavoritos = new Set();

function normalizarIdFavorito(id) {
    if (typeof id === "number" && Number.isFinite(id)) return String(id);
    if (typeof id === "string" && id.trim()) return id.trim();
    return null;
}

function leerIdsFavoritos(valor) {
    if (!valor) return [];
    try {
        const ids = JSON.parse(valor);
        if (!Array.isArray(ids)) {
            console.warn("La lista guardada de favoritos no tiene un formato válido.");
            return [];
        }
        return [...new Set(ids.map(normalizarIdFavorito).filter(Boolean))];
    } catch (error) {
        console.warn("No se pudieron recuperar los favoritos guardados.", error);
        return [];
    }
}

try {
    leerIdsFavoritos(localStorage.getItem(CLAVE_FAVORITOS)).forEach(id => productosFavoritos.add(id));
} catch (error) {
    console.warn("No se pudo acceder a los favoritos guardados.", error);
}

const modalAgregarCarrito = document.getElementById("modal-agregar-carrito");
const modalAgregarEtiqueta = document.getElementById("modal-add-label");
const modalBotonesFavoritos = Array.from(modal?.querySelectorAll("[data-modal-favorite]") || []);
const modalCantidad = document.getElementById("modal-cantidad");

function parsearPreciosBloqueTallas(producto) {
    const vacio = { ninos: null, adultosBase: null, xl: null, xxl: null, oz11: null, oz15: null };
    const raw = producto?.preciosTallasJson;
    if (!raw) return vacio;
    let obj = raw;
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (!trimmed || trimmed === "{}") return vacio;
        try {
            obj = JSON.parse(trimmed);
        } catch {
            return vacio;
        }
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return vacio;
    const leerPrecio = val => {
        if (val === null || val === undefined || String(val).trim() === "") return null;
        const num = Number(val);
        return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : null;
    };
    return {
        ninos: leerPrecio(obj.ninos),
        adultosBase: leerPrecio(obj.adultosBase),
        xl: leerPrecio(obj.xl),
        xxl: leerPrecio(obj.xxl),
        oz11: leerPrecio(obj.oz11),
        oz15: leerPrecio(obj.oz15)
    };
}

function construirVariantesPorCapacidadTaza(producto) {
    const bloques = parsearPreciosBloqueTallas(producto);
    const opciones = [];
    if (bloques.oz11 !== null) {
        opciones.push({ valor: "11 oz", etiqueta: "11 oz", precioUnitario: bloques.oz11, incremento: 0 });
    }
    if (bloques.oz15 !== null) {
        opciones.push({ valor: "15 oz", etiqueta: "15 oz", precioUnitario: bloques.oz15, incremento: 0 });
    }
    if (!opciones.length) return null;
    const seleccionada = opciones.some(op => op.valor === "11 oz") ? "11 oz" : opciones[0].valor;
    return {
        opciones,
        grupos: null,
        etiqueta: "Capacidad",
        seleccionada
    };
}

function construirVariantesPorBloques(producto) {
    const bloques = parsearPreciosBloqueTallas(producto);
    const tieneBloques = [bloques.ninos, bloques.adultosBase, bloques.xl, bloques.xxl].some(v => v !== null);
    if (!tieneBloques) return null;

    const grupos = [];
    const opciones = [];

    if (bloques.ninos !== null) {
        const tallasNinos = ["2", "4", "6", "8", "10", "12", "14"].map(talla => ({
            valor: talla,
            etiqueta: talla,
            precioUnitario: bloques.ninos,
            incremento: 0,
            grupo: "Niños"
        }));
        grupos.push({ nombre: "Niños", opciones: tallasNinos });
        opciones.push(...tallasNinos);
    }

    const tallasAdultos = [];
    if (bloques.adultosBase !== null) {
        ["16", "S", "M", "L"].forEach(talla => {
            tallasAdultos.push({
                valor: talla,
                etiqueta: talla,
                precioUnitario: bloques.adultosBase,
                incremento: 0,
                grupo: "Adultos"
            });
        });
    }
    if (bloques.xl !== null) {
        tallasAdultos.push({
            valor: "XL",
            etiqueta: "XL",
            precioUnitario: bloques.xl,
            incremento: 0,
            grupo: "Adultos"
        });
    }
    if (bloques.xxl !== null) {
        tallasAdultos.push({
            valor: "XXL",
            etiqueta: "XXL",
            precioUnitario: bloques.xxl,
            incremento: 0,
            grupo: "Adultos"
        });
    }
    if (tallasAdultos.length) {
        grupos.push({ nombre: "Adultos", opciones: tallasAdultos });
        opciones.push(...tallasAdultos);
    }

    if (!opciones.length) return null;
    const seleccionada = opciones.some(op => op.valor === "S")
        ? "S"
        : opciones[0].valor;

    return {
        opciones,
        grupos,
        etiqueta: "Talla",
        seleccionada
    };
}

function formatearEtiquetaVarianteCarrito(variante) {
    const texto = String(variante || "Estándar").trim();
    const regexTalla = /^(2|4|6|8|10|12|14|16|s|m|l|xl|xxl)$/i;
    if (regexTalla.test(texto)) {
        return `Talla ${texto.toUpperCase()}`;
    }
    const partes = texto.split(" · ");
    if (partes.length > 1 && regexTalla.test(partes[0].trim())) {
        partes[0] = `Talla ${partes[0].trim().toUpperCase()}`;
        return partes.join(" · ");
    }
    return texto;
}

function obtenerVariantesProducto(producto) {
    const porCapacidadTaza = construirVariantesPorCapacidadTaza(producto);
    if (porCapacidadTaza) return porCapacidadTaza;
    const porBloques = construirVariantesPorBloques(producto);
    if (porBloques) return porBloques;
    const fuentes = [
        producto?.variantes,
        producto?.tallas,
        producto?.variantesDisponibles,
        producto?.tallasDisponibles,
        producto?.opciones
    ];
    const fuenteApi = fuentes.find(fuente =>
        (Array.isArray(fuente) && fuente.length > 0) ||
        (typeof fuente === "string" && fuente.trim())
    );
    const opcionesApi = Array.isArray(fuenteApi)
        ? fuenteApi
        : typeof fuenteApi === "string"
            ? fuenteApi.split(/[,;|]/)
            : [];
    let opciones = opcionesApi.map(opcion => {
        const valor = typeof opcion === "object" && opcion !== null
            ? opcion.valor ?? opcion.nombre ?? opcion.talla ?? opcion.label
            : opcion;
        if (valor === undefined || valor === null || !String(valor).trim()) return null;

        const precioRaw = typeof opcion === "object" && opcion !== null
            ? opcion.precioUnitario ?? opcion.precio
            : null;
        const incrementoRaw = typeof opcion === "object" && opcion !== null
            ? opcion.precioAdicional ?? opcion.incrementoPrecio ?? opcion.precioExtra
            : 0;
        const precio = precioRaw === null || precioRaw === undefined || precioRaw === ""
            ? null
            : Number(precioRaw);

        return {
            valor: String(valor).trim(),
            precioUnitario: precio !== null && Number.isFinite(precio) ? precio : null,
            incremento: Number.isFinite(Number(incrementoRaw)) ? Number(incrementoRaw) : 0
        };
    }).filter(Boolean);

    const normalizar = valor => String(valor || "")
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const categoria = normalizar(producto?.categoria);
    const subcategoria = normalizar(producto?.subcategoria);
    const nombreProducto = normalizar(producto?.nombre);
    const esNavidad = categoria.includes("navidad");
    const esSubcatPoloNavidad = esNavidad && (subcategoria.includes("polo") || subcategoria.includes("polera") || subcategoria.includes("pijama"));
    const esSubcatTazaNavidad = esNavidad && subcategoria.includes("taza");
    const esTaza = categoria.includes("taza") || esSubcatTazaNavidad || (!esNavidad && nombreProducto.includes("taza"));
    const esCojin = categoria.includes("cojin") || (!esNavidad && nombreProducto.includes("cojin"));
    const esPrenda = esSubcatPoloNavidad || (!esNavidad && (categoria.includes("polo") || categoria.includes("polera") || categoria.includes("bod")));
    const esTomatodo = categoria.includes("tomatodo");
    const esGorro = !esNavidad && (categoria.includes("gorro") || categoria.includes("gorra"));
    const etiquetaApi = [
        producto?.etiquetaVariante,
        producto?.labelVariante,
        producto?.nombreVariante
    ].find(etiqueta => typeof etiqueta === "string" && etiqueta.trim());
    const etiqueta = etiquetaApi || (esTomatodo
        ? "Capacidad"
        : esPrenda || esGorro
            ? "Talla"
            : "Presentación");

    const mapearOpcionTomatodo = valor => {
        const vNorm = normalizar(valor);
        if (vNorm.includes("600")) {
            return { valor, precioUnitario: null, incremento: 6 };
        }
        if (vNorm.includes("aluminio")) {
            return { valor, precioUnitario: null, incremento: 12 };
        }
        return { valor, precioUnitario: null, incremento: 0 };
    };

    if (esTaza || esCojin || (esNavidad && !esSubcatPoloNavidad)) {
        return { opciones: [], etiqueta, seleccionada: "" };
    }

    const fuenteVariantesJson = producto?.variantesJson ?? producto?.tallas;
    if (!opciones.length && typeof fuenteVariantesJson === "string" && fuenteVariantesJson.trim()) {
        const configuradas = parsearListaJsonProducto(fuenteVariantesJson);
        if (!configuradas.length) {
            return { opciones: [], etiqueta, seleccionada: "" };
        }
        opciones = configuradas.map(valor => (esTomatodo ? mapearOpcionTomatodo(valor) : { valor, precioUnitario: null, incremento: 0 }));
        const predeterminada = esPrenda && opciones.some(opcion => opcion.valor === "M")
            ? "M"
            : (opciones[0]?.valor || "");
        return {
            opciones,
            etiqueta,
            seleccionada: predeterminada
        };
    }

    if (!opciones.length) {
        if (esTomatodo) {
            opciones = ["500 ml", "600 ml", "Aluminio"].map(mapearOpcionTomatodo);
        } else if (esPrenda) {
            opciones = ["S", "M", "L", "XL"].map(valor => ({ valor, precioUnitario: null, incremento: 0 }));
        } else if (esGorro) {
            opciones = ["Niños", "Adultos"].map(valor => ({ valor, precioUnitario: null, incremento: 0 }));
        } else {
            opciones = [];
        }
    } else {
        const vistos = new Set();
        opciones = opciones.filter(opcion => {
            if (vistos.has(opcion.valor)) return false;
            vistos.add(opcion.valor);
            return true;
        });
    }

    const valorPorDefecto = producto?.variantePorDefecto ?? producto?.variantePredeterminada;
    const seleccionadaApi = opciones.find(opcion => opcion.valor === String(valorPorDefecto || ""));
    const valorPredeterminado = seleccionadaApi?.valor ||
        (esPrenda && opciones.some(opcion => opcion.valor === "M") ? "M" : (opciones[0]?.valor || ""));

    return {
        opciones,
        etiqueta,
        seleccionada: valorPredeterminado
    };
}

const COLORES_DISPONIBLES_HEX = {
    "negro": "#18181B",
    "blanco": "#FFFFFF",
    "rojo": "#DC2626",
    "azul": "#2563EB",
    "azul marino": "#2563EB",
    "rosado": "#F472B6",
    "crema": "#F5E6C8",
    "verde": "#15803D",
    "plomo": "#64748B",
    "amarillo": "#FACC15"
};

function normalizarNombreColorProducto(nombreColor) {
    const limpio = String(nombreColor || "").trim();
    if (!limpio) return "";
    const clave = limpio.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (clave === "azul marino" || clave === "azul") return "Azul";
    return limpio;
}

function parsearListaJsonProducto(valor) {
    const extraerTexto = item => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
            const candidate = item.url ?? item.src ?? item.imagen ?? item.ruta ?? item.nombre ?? item.valor ?? "";
            return typeof candidate === "string" ? candidate.trim() : "";
        }
        return String(item || "").trim();
    };
    if (Array.isArray(valor)) {
        return valor.map(extraerTexto).filter(Boolean);
    }
    if (typeof valor !== "string" || !valor.trim()) return [];
    const trimmed = valor.trim();
    if (/^data:image\//i.test(trimmed)) return [trimmed];
    try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed)
            ? parsed.map(extraerTexto).filter(Boolean)
            : (typeof parsed === "string" && parsed.trim() ? [parsed.trim()] : []);
    } catch {
        return trimmed.split(",").map(item => item.trim()).filter(Boolean);
    }
}

const modalColorField = document.getElementById("modal-color-field");
const modalColores = document.getElementById("modal-colores");
const modalColorInput = document.getElementById("modal-color");
const modalSelectedColorName = document.getElementById("qv-selected-color-name");

function obtenerHexColorProducto(nombreColor) {
    const clave = String(nombreColor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    return COLORES_DISPONIBLES_HEX[clave] || "#3a3632";
}

function seleccionarColorModal(nombreColor) {
    if (!modalColorInput) return;
    const valor = String(nombreColor || "").trim();
    modalColorInput.value = valor;
    if (modalSelectedColorName) {
        modalSelectedColorName.textContent = valor || "Elige un tono";
        modalSelectedColorName.classList.toggle("is-placeholder", !valor);
    }
    if (valor) {
        const hex = obtenerHexColorProducto(valor);
        const marcoModal = modalImage?.closest(".modal-image");
        if (marcoModal?.classList.contains("is-cap-customizable")) {
            marcoModal.style.setProperty("--cap-color", hex);
        }
    }
    modalColores?.querySelectorAll(".modal-color-swatch").forEach(boton => {
        const activo = Boolean(valor) && boton.dataset.color === valor;
        boton.classList.toggle("is-selected", activo);
        boton.setAttribute("aria-pressed", String(activo));
    });
}

function renderizarColoresModal(producto) {
    if (!modalColorField || !modalColores || !modalColorInput) return;
    const cat = normalizarCategoriaCatalogo(producto?.categoria);
    const esPrenda = ["polos", "poleras", "bodies", "gorros"].includes(cat);
    const modalColorLabelEl = document.getElementById("modal-color-label");
    const modalColorHintEl = modalColorField.querySelector(".modal-color-hint");
    if (modalColorLabelEl) {
        const prefixText = esPrenda ? "Color de prenda: " : "Color / Acabado: ";
        if (modalColorLabelEl.firstChild && modalColorLabelEl.firstChild.nodeType === Node.TEXT_NODE) {
            modalColorLabelEl.firstChild.textContent = prefixText;
        } else {
            modalColorLabelEl.prepend(document.createTextNode(prefixText));
        }
    }
    if (modalColorHintEl) {
        modalColorHintEl.textContent = esPrenda
            ? "Estampamos este diseño en el tono de prenda que elijas"
            : "Personalizamos este diseño en el tono que elijas";
    }
    const esGorro = cat === "gorros" || normalizarCategoriaCatalogo(producto?.nombre).includes("gorro");
    const fuenteColores = producto?.coloresJson ?? producto?.colores;
    const tieneColoresDefinidos = (typeof fuenteColores === "string" && fuenteColores.trim().length > 0) || Array.isArray(fuenteColores);
    const coloresSinNormalizar = tieneColoresDefinidos
        ? parsearListaJsonProducto(fuenteColores)
        : (esGorro ? ["Negro", "Blanco", "Rojo", "Azul", "Rosado"] : []);
    const colores = Array.from(new Set(coloresSinNormalizar.map(normalizarNombreColorProducto).filter(Boolean)));

    modalColores.replaceChildren();
    const marcoModal = modalImage?.closest(".modal-image");
    if (marcoModal) {
        marcoModal.querySelector(".cap-base-layer")?.remove();
        const usarCapaGorro = esGorro && colores.length > 0;
        marcoModal.classList.toggle("is-cap-customizable", usarCapaGorro);
        modalImage?.classList.toggle("cap-design-overlay", usarCapaGorro);
        if (usarCapaGorro) {
            const capaBase = document.createElement("div");
            capaBase.className = "cap-base-layer";
            capaBase.innerHTML = SVG_BASE_GORRO;
            marcoModal.prepend(capaBase);
        } else {
            marcoModal.style.removeProperty("--cap-color");
        }
    }

    if (!colores.length) {
        modalColorField.hidden = true;
        modalColorInput.value = "";
        if (modalSelectedColorName) {
            modalSelectedColorName.textContent = "";
            modalSelectedColorName.classList.remove("is-placeholder");
        }
        return;
    }

    modalColorField.hidden = false;
    modalColorInput.value = "";
    if (modalSelectedColorName) {
        modalSelectedColorName.textContent = "Elige un tono";
        modalSelectedColorName.classList.add("is-placeholder");
    }
    colores.forEach(nombre => {
        const hex = obtenerHexColorProducto(nombre);
        const esClaro = /^#ffffff$/i.test(hex) || /^#f5e6c8$/i.test(hex);
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = `modal-color-swatch${esClaro ? " is-light" : ""}`;
        boton.dataset.color = nombre;
        boton.title = nombre;
        boton.setAttribute("aria-label", `Color ${nombre}`);
        boton.setAttribute("aria-pressed", "false");
        boton.style.setProperty("--swatch-color", hex);
        modalColores.appendChild(boton);
    });
}

modalColores?.addEventListener("click", event => {
    const boton = event.target.closest?.(".modal-color-swatch");
    if (boton) seleccionarColorModal(boton.dataset.color);
});

function renderizarVariantesProducto(producto) {
    if (!modalVariantes || !modalVariantField || !modalVarianteEtiqueta) return;
    const variantes = obtenerVariantesProducto(producto);
    modalOpcionesVariantes = variantes.opciones;
    modalVariantes.replaceChildren();
    modalIncrementoPrecio = 0;
    modalPrecioFijoVariante = null;

    if (!variantes.opciones.length) {
        modalVariantField.hidden = true;
        if (modalVariante) modalVariante.value = "";
        actualizarTotalModal();
        return;
    }

    modalVariantField.hidden = false;
    modalVarianteEtiqueta.textContent = variantes.etiqueta;

    const crearBotonVariante = opcion => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "variant-pill";
        boton.dataset.variante = opcion.valor;
        const texto = document.createElement("span");
        texto.className = "variant-label";
        texto.textContent = opcion.etiqueta || opcion.valor;
        const check = document.createElement("span");
        check.className = "variant-check";
        check.setAttribute("aria-hidden", "true");
        check.textContent = "✓";
        boton.append(texto, check);
        return boton;
    };

    if (Array.isArray(variantes.grupos) && variantes.grupos.length) {
        modalVariantes.classList.add("has-size-groups");
        variantes.grupos.forEach(grupo => {
            const bloque = document.createElement("div");
            bloque.className = "variant-size-group";
            const titulo = document.createElement("span");
            titulo.className = "variant-group-heading";
            titulo.textContent = grupo.nombre;
            const fila = document.createElement("div");
            fila.className = "variant-group-pills";
            grupo.opciones.forEach(opcion => fila.appendChild(crearBotonVariante(opcion)));
            bloque.append(titulo, fila);
            modalVariantes.appendChild(bloque);
        });
    } else {
        modalVariantes.classList.remove("has-size-groups");
        variantes.opciones.forEach(opcion => modalVariantes.appendChild(crearBotonVariante(opcion)));
    }

    seleccionarVarianteModal(variantes.seleccionada);
}

function obtenerPrecioUnitarioModal() {
    const precioFijo = Number(modalPrecioFijoVariante);
    if (modalPrecioFijoVariante !== null && Number.isFinite(precioFijo)) return precioFijo;

    const precioBase = Number(productoActual?.precio || 0);
    return precioBase + (Number.isFinite(modalIncrementoPrecio) ? modalIncrementoPrecio : 0);
}

function formatearPrecioModal(precio) {
    return "S/ " + Number(precio).toFixed(2);
}

function obtenerFuentesGaleria(producto) {
    const limpiar = lista => lista
        .map(fuente => typeof fuente === "string"
            ? fuente
            : fuente?.url ?? fuente?.src ?? fuente?.imagen ?? fuente?.ruta)
        .filter(fuente => typeof fuente === "string" && fuente.trim())
        .map(fuente => resolverUrlImagen({ ...producto, imagen: fuente.trim() }));

    // 1. Si el backend ya devuelve el arreglo estructurado `imagenes` con 2+ fotos, usarlo directamente
    const arregloBackend = limpiar(parsearListaJsonProducto(producto?.imagenes));
    if (arregloBackend.length > 1) {
        return arregloBackend.slice(0, 8);
    }

    // 2. Combinar imagen principal + la fuente canónica de imágenes adicionales (sin duplicar columnas espejo)
    const principal = typeof producto?.imagen === "string" && producto.imagen.trim()
        ? resolverUrlImagen({ ...producto, imagen: producto.imagen.trim() })
        : "";

    const fuentesExtrasCandidatas = [
        parsearListaJsonProducto(producto?.imagenesAdicionales),
        parsearListaJsonProducto(producto?.imagenes_adicionales),
        parsearListaJsonProducto(producto?.galeriaJson),
        parsearListaJsonProducto(producto?.galeria_json),
        parsearListaJsonProducto(producto?.galeria),
        parsearListaJsonProducto(producto?.images),
        parsearListaJsonProducto(producto?.fotos),
        [producto?.imagen_2, producto?.imagen_3, producto?.imagen_4].filter(Boolean)
    ];
    const extrasCanonica = fuentesExtrasCandidatas.find(lista => lista.length > 0) || [];
    const extrasResueltas = limpiar(extrasCanonica);

    const resultado = [];
    if (principal) resultado.push(principal);
    extrasResueltas.forEach(url => {
        resultado.push(url);
    });

    const finalLista = resultado.slice(0, 8);
    return finalLista.length ? finalLista : [resolverUrlImagen(producto)];
}

function actualizarBotonesFavoritos(idAnimar = null) {
    document.querySelectorAll(".product-favorite").forEach(boton => {
        const clave = normalizarIdFavorito(boton.dataset.id);
        actualizarEstadoBotonFavorito(boton, clave, Boolean(clave && clave === idAnimar));
    });

    const clave = normalizarIdFavorito(productoActual?.id);
    const favorito = Boolean(clave && productosFavoritos.has(clave));
    modalBotonesFavoritos.forEach(boton => {
        actualizarEstadoBotonFavorito(boton, clave, Boolean(clave && clave === idAnimar));
        const etiqueta = boton.querySelector("[data-favorite-label]");
        if (etiqueta) etiqueta.textContent = favorito ? "En favoritos" : "Añadir a favoritos";
    });
    actualizarContadorFavoritos(Boolean(idAnimar));
}

function actualizarEstadoBotonFavorito(boton, id, animar = false) {
    if (!boton) return;
    const clave = normalizarIdFavorito(id);
    const favorito = Boolean(clave && productosFavoritos.has(clave));
    boton.classList.toggle("is-favorite", favorito);
    boton.setAttribute("aria-pressed", String(favorito));
    boton.setAttribute("aria-label", favorito ? "Quitar de favoritos" : "Añadir a favoritos");
    const icono = boton.querySelector("i");
    icono?.classList.toggle("fa-solid", favorito);
    icono?.classList.toggle("fa-regular", !favorito);
    if (animar) {
        boton.classList.remove("favorite-heartbeat");
        void boton.offsetWidth;
        boton.classList.add("favorite-heartbeat");
    }
}

function guardarProductosFavoritos() {
    try {
        localStorage.setItem(CLAVE_FAVORITOS, JSON.stringify([...productosFavoritos]));
    } catch (error) {
        console.warn("No se pudieron guardar los favoritos.", error);
    }
}

function actualizarContadorFavoritos(animar = false) {
    const cantidad = productosFavoritos.size;
    if (favoritosFlotanteContador) favoritosFlotanteContador.textContent = String(cantidad);
    botonFavoritosFlotante?.classList.toggle("is-visible", cantidad > 0);
    botonFavoritosFlotante?.setAttribute(
        "aria-label",
        `Abrir Mis Favoritos: ${cantidad} ${cantidad === 1 ? "producto" : "productos"}`
    );
    if (animar && botonFavoritosFlotante) {
        botonFavoritosFlotante.classList.remove("favorite-heartbeat");
        void botonFavoritosFlotante.offsetWidth;
        botonFavoritosFlotante.classList.add("favorite-heartbeat");
    }
}

function alternarProductoFavorito(id) {
    const clave = normalizarIdFavorito(id);
    if (!clave) return;

    if (productosFavoritos.has(clave)) productosFavoritos.delete(clave);
    else productosFavoritos.add(clave);

    guardarProductosFavoritos();
    actualizarBotonesFavoritos(clave);
    if (wishlistModal?.classList.contains("is-open")) renderizarFavoritos();
}

let wishlistClearConfirmTimer = null;

function reiniciarConfirmacionLimpiarFavoritos() {
    if (wishlistClearConfirmTimer) {
        window.clearTimeout(wishlistClearConfirmTimer);
        wishlistClearConfirmTimer = null;
    }
    if (!wishlistClearButton) return;
    wishlistClearButton.classList.remove("is-confirming");
    wishlistClearButton.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i> Limpiar';
}

function obtenerVariantePorDefectoFavorito(producto) {
    const porCapacidadTaza = construirVariantesPorCapacidadTaza(producto);
    if (porCapacidadTaza?.seleccionada) return porCapacidadTaza.seleccionada;
    const porBloques = construirVariantesPorBloques(producto);
    if (porBloques?.seleccionada) return porBloques.seleccionada;
    const catClave = normalizarCategoriaCatalogo(producto?.categoria);
    if (catClave === "tomatodos") return "500 ml";
    if (["polos", "poleras", "bodies"].includes(catClave)) return "M";
    return "Estándar";
}

function obtenerPrecioPorDefectoFavorito(producto) {
    const porCapacidadTaza = construirVariantesPorCapacidadTaza(producto);
    if (porCapacidadTaza?.seleccionada) {
        const op = porCapacidadTaza.opciones.find(item => item.valor === porCapacidadTaza.seleccionada);
        if (op && Number.isFinite(op.precioUnitario)) return op.precioUnitario;
    }
    const porBloques = construirVariantesPorBloques(producto);
    if (porBloques?.seleccionada) {
        const op = porBloques.opciones.find(item => item.valor === porBloques.seleccionada);
        if (op && Number.isFinite(op.precioUnitario)) return op.precioUnitario;
    }
    return Number(producto?.precio || 0);
}

function crearElementoFavorito(id) {
    const producto = productosDisponibles.find(item => String(item?.id) === id);
    const articulo = document.createElement("article");
    articulo.className = "wishlist-item";
    articulo.setAttribute("role", "listitem");

    const imagen = document.createElement("img");
    imagen.className = "wishlist-item-thumb";
    imagen.alt = producto?.nombre ? `${producto.nombre}, producto favorito` : "Producto favorito";
    imagen.loading = "lazy";
    configurarImagenProducto(imagen, producto || {});

    const informacion = document.createElement("div");
    informacion.className = "wishlist-item-info";

    const quitar = document.createElement("button");
    quitar.type = "button";
    quitar.className = "wishlist-remove";
    quitar.setAttribute("aria-label", `Quitar ${producto?.nombre || "producto"} de favoritos`);
    quitar.title = "Quitar de favoritos";
    quitar.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i>';
    quitar.addEventListener("click", () => alternarProductoFavorito(id));

    const categoriaTexto = String(producto?.categoria || "").trim();
    const insigniaCategoria = categoriaTexto ? document.createElement("span") : null;
    if (insigniaCategoria) {
        insigniaCategoria.className = "wishlist-category-badge";
        insigniaCategoria.textContent = categoriaTexto;
    }

    const nombre = document.createElement("h3");
    nombre.textContent = producto?.nombre || "Producto no disponible";

    const precioWrap = document.createElement("div");
    precioWrap.className = "wishlist-item-price-row";
    const precio = document.createElement("span");
    precio.className = "wishlist-item-price";
    const precioProducto = Number(producto?.precio);
    precio.textContent = Number.isFinite(precioProducto) ? formatearPrecioModal(precioProducto) : "Precio no disponible";
    const descuentoFav = producto ? calcularDescuentoProducto(producto) : 0;
    if (descuentoFav > 0) {
        const precioAnteriorEl = document.createElement("span");
        precioAnteriorEl.className = "wishlist-item-price-old";
        precioAnteriorEl.textContent = formatearPrecioModal(Number(producto.precioAnterior ?? producto.precioOriginal));
        const badgeDesc = document.createElement("span");
        badgeDesc.className = "wishlist-discount-pill";
        badgeDesc.textContent = `-${descuentoFav}%`;
        precioWrap.append(precioAnteriorEl, precio, badgeDesc);
    } else {
        precioWrap.append(precio);
    }

    const acciones = document.createElement("div");
    acciones.className = "wishlist-item-actions";

    const agregarCarrito = document.createElement("button");
    agregarCarrito.type = "button";
    agregarCarrito.className = "wishlist-add-cart";
    agregarCarrito.textContent = "+ Al carrito";
    agregarCarrito.disabled = !producto;
    agregarCarrito.addEventListener("click", () => {
        if (!producto) return;
        const varianteDefecto = obtenerVariantePorDefectoFavorito(producto);
        agregarProductoAlCarrito(producto, 1, varianteDefecto, "", "", obtenerPrecioPorDefectoFavorito(producto));
        agregarCarrito.classList.add("is-added");
        agregarCarrito.textContent = "✓ Agregado";
        window.setTimeout(() => {
            agregarCarrito.classList.remove("is-added");
            agregarCarrito.textContent = "+ Al carrito";
        }, 1500);
    });

    const personalizar = document.createElement("button");
    personalizar.type = "button";
    personalizar.className = "wishlist-customize";
    personalizar.textContent = "Personalizar";
    personalizar.disabled = !producto;
    personalizar.addEventListener("click", () => {
        if (!producto) return;
        cerrarPanelFavoritos();
        abrirVistaProducto(producto.id, personalizar);
    });

    acciones.append(agregarCarrito, personalizar);
    informacion.append(quitar);
    if (insigniaCategoria) informacion.append(insigniaCategoria);
    informacion.append(nombre, precioWrap, acciones);
    articulo.append(imagen, informacion);
    return articulo;
}

function renderizarFavoritos() {
    if (!wishlistItems || !wishlistEmptyState) return;
    const ids = [...productosFavoritos];
    wishlistItems.replaceChildren();
    const estaVacia = ids.length === 0;
    wishlistEmptyState.hidden = !estaVacia;
    wishlistItems.hidden = estaVacia;
    if (wishlistCountHeader) wishlistCountHeader.textContent = String(ids.length);
    if (wishlistClearButton) wishlistClearButton.hidden = estaVacia;

    if (estaVacia) {
        reiniciarConfirmacionLimpiarFavoritos();
        if (wishlistFooter) wishlistFooter.hidden = true;
        if (wishlistTotal) wishlistTotal.textContent = "S/ 0.00";
        if (wishlistEmptyMessage) wishlistEmptyMessage.textContent = "Aún no tienes productos favoritos";
        return;
    }
    if (!productosCatalogoCargado) {
        if (wishlistFooter) wishlistFooter.hidden = true;
        const estado = document.createElement("p");
        estado.className = "wishlist-feedback";
        estado.textContent = "Cargando tus productos favoritos…";
        wishlistItems.appendChild(estado);
        return;
    }
    if (productosCatalogoError) {
        if (wishlistFooter) wishlistFooter.hidden = true;
        const estado = document.createElement("p");
        estado.className = "wishlist-feedback is-error";
        estado.textContent = "No se pudieron cargar los productos. Inténtalo de nuevo más tarde.";
        wishlistItems.appendChild(estado);
        return;
    }

    let totalAcumulado = 0;
    let productosDisponiblesCount = 0;
    ids.forEach(id => {
        const producto = productosDisponibles.find(item => String(item?.id) === id);
        if (producto) {
            const precioNum = Number(producto.precio || 0);
            if (Number.isFinite(precioNum)) totalAcumulado += precioNum;
            productosDisponiblesCount += 1;
        }
        wishlistItems.appendChild(crearElementoFavorito(id));
    });

    if (wishlistTotal) wishlistTotal.textContent = formatearPrecioModal(totalAcumulado);
    if (wishlistFooter) wishlistFooter.hidden = productosDisponiblesCount === 0;
}

let elementoActivadorFavoritos = botonFavoritosFlotante;

function abrirPanelFavoritos(event) {
    if (!wishlistModal) return;
    elementoActivadorFavoritos = event?.currentTarget || botonFavoritosFlotante;
    wishlistModal.classList.add("is-open");
    wishlistModal.setAttribute("aria-hidden", "false");
    botonFavoritosFlotante?.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
    renderizarFavoritos();
    wishlistClose?.focus();
}

function cerrarPanelFavoritos() {
    if (!wishlistModal) return;
    reiniciarConfirmacionLimpiarFavoritos();
    wishlistModal.classList.remove("is-open");
    wishlistModal.setAttribute("aria-hidden", "true");
    botonFavoritosFlotante?.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    if (elementoActivadorFavoritos?.classList.contains("is-visible")) elementoActivadorFavoritos.focus();
    else document.getElementById("btn-carrito")?.focus();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => actualizarContadorFavoritos(), { once: true });
} else {
    actualizarContadorFavoritos();
}

botonFavoritosFlotante?.addEventListener("click", abrirPanelFavoritos);
wishlistClose?.addEventListener("click", cerrarPanelFavoritos);
wishlistModal?.addEventListener("click", event => {
    if (event.target === wishlistModal) cerrarPanelFavoritos();
});
wishlistClearButton?.addEventListener("click", () => {
    if (!wishlistClearButton.classList.contains("is-confirming")) {
        wishlistClearButton.classList.add("is-confirming");
        wishlistClearButton.textContent = "¿Confirmar?";
        wishlistClearConfirmTimer = window.setTimeout(reiniciarConfirmacionLimpiarFavoritos, 3000);
        return;
    }
    reiniciarConfirmacionLimpiarFavoritos();
    productosFavoritos.clear();
    guardarProductosFavoritos();
    actualizarBotonesFavoritos();
    renderizarFavoritos();
});
wishlistAddAllButton?.addEventListener("click", () => {
    if (wishlistAddAllButton.disabled) return;
    const ids = [...productosFavoritos];
    let encontrados = 0;
    ids.forEach(id => {
        const producto = productosDisponibles.find(item => String(item?.id) === id);
        if (!producto) return;
        encontrados += 1;
        const varianteDefecto = obtenerVariantePorDefectoFavorito(producto) || "Estándar";
        const yaEnCarrito = carrito.some(item =>
            String(item.id) === String(producto.id) &&
            (item.variante || "Estándar") === varianteDefecto
        );
        if (!yaEnCarrito) {
            agregarProductoAlCarrito(producto, 1, varianteDefecto, "", "", obtenerPrecioPorDefectoFavorito(producto));
        }
    });
    if (encontrados > 0) {
        const htmlOriginal = wishlistAddAllButton.innerHTML;
        wishlistAddAllButton.disabled = true;
        wishlistAddAllButton.textContent = "✓ Agregados al carrito";
        window.setTimeout(() => {
            wishlistAddAllButton.innerHTML = htmlOriginal;
            wishlistAddAllButton.disabled = false;
            cerrarPanelFavoritos();
            if (cartModal) {
                cartModal.classList.add("is-open");
                cartModal.setAttribute("aria-hidden", "false");
                document.documentElement.classList.add("cart-open");
                document.body.classList.add("cart-open");
                document.body.style.overflow = "hidden";
                mostrarCarrito();
            }
        }, 500);
    }
});
wishlistCatalogButton?.addEventListener("click", () => {
    cerrarPanelFavoritos();
    const seccionProductos = document.getElementById("productos") || document.getElementById("catalogo-completo");
    seccionProductos?.scrollIntoView({ behavior: "smooth", block: "start" });
});

window.addEventListener("storage", event => {
    if (event.key !== CLAVE_FAVORITOS && event.key !== null) return;
    productosFavoritos.clear();
    leerIdsFavoritos(event.newValue).forEach(id => productosFavoritos.add(id));
    actualizarBotonesFavoritos();
    if (wishlistModal?.classList.contains("is-open")) renderizarFavoritos();
});

function abrirModalPersonalizacionEspecial(event) {
    if (!specialCustomizationModal) return;
    specialCustomizationTrigger = event?.currentTarget || document.querySelector('[data-action="open-special-customization"]');
    specialCustomizationTrigger?.setAttribute("aria-expanded", "true");
    specialCustomizationModal.classList.add("is-open");
    specialCustomizationModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    specialCustomizationClose?.focus();
}

function cerrarModalPersonalizacionEspecial() {
    if (!specialCustomizationModal) return;
    specialCustomizationModal.classList.remove("is-open");
    specialCustomizationModal.setAttribute("aria-hidden", "true");
    specialCustomizationTrigger?.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    if (specialCustomizationTrigger?.isConnected) specialCustomizationTrigger.focus();
}

document.querySelector('[data-action="open-special-customization"]')
    ?.addEventListener("click", abrirModalPersonalizacionEspecial);
specialCustomizationClose?.addEventListener("click", cerrarModalPersonalizacionEspecial);
specialCustomizationModal?.addEventListener("click", event => {
    if (event.target === specialCustomizationModal) cerrarModalPersonalizacionEspecial();
});
specialCustomizationLink?.addEventListener("click", event => {
    event.preventDefault();
    cerrarModalPersonalizacionEspecial();
    window.requestAnimationFrame(() => {
        document.getElementById("personalizar")?.scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
    });
});

if (specialCustomizationQuote && window.SUBLI_WHATSAPP_NUMBER) {
    const numeroWhatsApp = String(window.SUBLI_WHATSAPP_NUMBER).replace(/\D/g, "");
    const urlWhatsApp = new URL(window.SUBLI_WHATSAPP_URL || `https://wa.me/${numeroWhatsApp}`);
    urlWhatsApp.searchParams.set(
        "text",
        "Hola, quisiera cotizar un producto personalizado especial de sublimación. ¿Podrían asesorarme con opciones y precios?"
    );
    specialCustomizationQuote.href = urlWhatsApp.toString();
}

function marcarMiniaturaGaleriaActiva(indice, marcar = true) {
    modalGalleryThumbnails?.querySelectorAll(".gallery-thumbnail").forEach((boton, indiceBoton) => {
        const seleccionada = marcar && indiceBoton === indice;
        boton.classList.toggle("is-active", seleccionada);
        boton.setAttribute("aria-pressed", String(seleccionada));
    });
}

function obtenerEstilosFijosGaleria() {
    const esDesktop = window.matchMedia("(min-width: 769px)").matches;
    const alturaPrincipal = esDesktop ? "420px" : "350px";
    const alturaMiniatura = esDesktop ? "92px" : "76px";
    return {
        contenedorPrincipal: `display:block; width:100%; height:${alturaPrincipal}; min-height:${alturaPrincipal}; max-height:${alturaPrincipal}; aspect-ratio:unset; flex:none; overflow:hidden; border-radius:18px; background:#FFFFFF; margin:0 0 10px 0; padding:0; box-sizing:border-box;`,
        imagenPrincipal: "display:block; width:100%; height:100%; max-width:none; max-height:none; object-fit:cover; object-position:center center; border-radius:18px; margin:0; padding:0;",
        contenedorMiniaturas: `display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:8px; width:100%; height:${alturaMiniatura}; min-height:${alturaMiniatura}; max-height:${alturaMiniatura}; flex:none; margin:0 0 10px 0; padding:0; overflow:hidden; box-sizing:border-box;`,
        miniatura: `display:block; width:100%; height:${alturaMiniatura}; min-height:${alturaMiniatura}; max-height:${alturaMiniatura}; aspect-ratio:unset; object-fit:cover; border-radius:12px; margin:0; padding:0; overflow:hidden; box-sizing:border-box;`,
        imagenMiniatura: "display:block; width:100%; height:100%; max-width:none; max-height:none; aspect-ratio:unset; object-fit:cover; object-position:center center; border-radius:12px; margin:0; padding:0;"
    };
}

function mostrarImagenGaleria(indice, { marcarMiniatura = true } = {}) {
    const mainImg = modal?.querySelector("#modal-product-image") || modalImage;
    if (!modalGaleria.length || !mainImg || !productoActual) return;
    modalGaleriaIndice = (indice + modalGaleria.length) % modalGaleria.length;
    const imagen = modalGaleria[modalGaleriaIndice];
    const nuevaUrl = resolverUrlImagen({ ...productoActual, imagen: imagen.src });
    const estilos = obtenerEstilosFijosGaleria();
    const contenedorPrincipal = mainImg.closest(".modal-image");
    if (contenedorPrincipal) {
        contenedorPrincipal.setAttribute("style", estilos.contenedorPrincipal);
    }
    mainImg.setAttribute("style", estilos.imagenPrincipal);
    mainImg.src = nuevaUrl;
    mainImg.alt = `${productoActual.nombre || "Producto SUBLI-INCA"}, imagen ${modalGaleriaIndice + 1}`;
    marcarMiniaturaGaleriaActiva(modalGaleriaIndice, marcarMiniatura);
}

let qvOpenToken = 0;

function renderizarGaleria(producto, { imagenInicialTarjeta = "" } = {}) {
    const fuentes = obtenerFuentesGaleria(producto);
    modalGaleria = fuentes.map(src => ({ src }));
    modalGaleriaIndice = 0;

    const quickviewVisual = modal?.querySelector(".quickview-visual");
    if (!quickviewVisual) return;

    const estilos = obtenerEstilosFijosGaleria();
    const urlPrincipal = imagenInicialTarjeta
        || (modalGaleria.length ? resolverUrlImagen({ ...producto, imagen: modalGaleria[0].src }) : IMAGEN_PLACEHOLDER);
    const altPrincipal = `${producto.nombre || "Producto SUBLI-INCA"}, imagen 1`;

    const miniaturasHtml = modalGaleria.length > 1
        ? `<div class="gallery-thumbnails" id="modal-gallery-thumbnails" role="group" aria-label="Elegir imagen del producto" style="${estilos.contenedorMiniaturas}">${
            modalGaleria.map((imagen, indice) => {
                const urlThumb = resolverUrlImagen({ ...producto, imagen: imagen.src });
                return `<button type="button" class="gallery-thumbnail${indice === 0 ? " is-active" : ""}" data-gallery-index="${indice}" aria-label="Ver imagen ${indice + 1}" aria-pressed="${indice === 0 ? "true" : "false"}" style="${estilos.miniatura}"><img src="${window.escapeHTML(urlThumb)}" alt="" loading="lazy" decoding="async" style="${estilos.imagenMiniatura}"></button>`;
            }).join("")
        }</div>`
        : "";

    quickviewVisual.innerHTML = `
        <figure class="modal-image" style="${estilos.contenedorPrincipal}">
            <img id="modal-product-image" src="${window.escapeHTML(urlPrincipal)}" alt="${window.escapeHTML(altPrincipal)}" loading="eager" decoding="async" style="${estilos.imagenPrincipal}">
        </figure>
        ${miniaturasHtml}
    `;

    modalImage = quickviewVisual.querySelector("#modal-product-image");
    modalGalleryThumbnails = quickviewVisual.querySelector("#modal-gallery-thumbnails");

    const aplicarRespaldoError = (imgEl) => {
        if (!imgEl) return;
        imgEl.onerror = () => {
            if (imgEl.dataset.fallbackApplied !== "true") {
                imgEl.dataset.fallbackApplied = "true";
                imgEl.src = resolverImagenDeEstudio(producto);
                return;
            }
            imgEl.onerror = null;
            imgEl.src = IMAGEN_PLACEHOLDER;
        };
    };
    aplicarRespaldoError(modalImage);
    modalGalleryThumbnails?.querySelectorAll("img").forEach(aplicarRespaldoError);
}

function seleccionarVarianteModal(valor) {
    const opcionSeleccionada = modalOpcionesVariantes.find(opcion => opcion.valor === valor);
    if (!opcionSeleccionada) return;

    if (modalVariante) modalVariante.value = opcionSeleccionada.valor;
    modalIncrementoPrecio = opcionSeleccionada.incremento;
    modalPrecioFijoVariante = opcionSeleccionada.precioUnitario;
    if (opcionSeleccionada.imagen && modalImage && productoActual) {
        configurarImagenProducto(modalImage, { ...productoActual, imagen: opcionSeleccionada.imagen });
    }
    if (opcionSeleccionada.hex) {
        modalImage?.closest(".modal-image")?.style.setProperty("--cap-color", opcionSeleccionada.hex);
    }
    modalVariantes?.querySelectorAll(".variant-pill").forEach(boton => {
        const seleccionada = boton.dataset.variante === opcionSeleccionada.valor;
        boton.classList.toggle("is-selected", seleccionada);
        boton.setAttribute("aria-pressed", String(seleccionada));
    });
    actualizarTotalModal();
}

function limpiarDisenoModal() {
    if (modalDisenoObjectUrl) URL.revokeObjectURL(modalDisenoObjectUrl);
    modalDisenoObjectUrl = "";
    modalDisenoReferencia = "";
    if (modalDiseno) modalDiseno.value = "";
    if (modalDisenoPreview) modalDisenoPreview.hidden = true;
    modalDisenoImagen?.removeAttribute("src");
    if (modalDisenoNombre) modalDisenoNombre.textContent = "";
    if (modalDisenoEstado) {
        modalDisenoEstado.textContent = "";
        modalDisenoEstado.classList.remove("is-error");
    }
    modalDisenoCampo?.classList.remove("has-design");
}

modalVariantes?.addEventListener("click", event => {
    const boton = event.target.closest?.(".variant-pill");
    if (!boton) return;

    seleccionarVarianteModal(boton.dataset.variante);
});

function setModalCustomizationOpen(expanded) {
    if (!modalCustomization || !modalCustomizationToggle) return;
    modalCustomization.classList.toggle("is-open", expanded);
    modalCustomizationToggle.setAttribute("aria-expanded", String(expanded));
    if (modalCustomizationFields) modalCustomizationFields.hidden = !expanded;
    modalInfo?.classList.toggle("is-open", expanded);
    modalInfo?.classList.toggle("is-expanded", expanded);
    if (!expanded && modalInfo) modalInfo.scrollTop = 0;
}

modalCustomizationToggle?.addEventListener("click", () => {
    if (!modalCustomization) return;
    setModalCustomizationOpen(!modalCustomization.classList.contains("is-open"));
});

const quickviewVisualContainer = modal?.querySelector(".quickview-visual");
if (quickviewVisualContainer) {
    quickviewVisualContainer.addEventListener("pointerdown", event => {
        const boton = event.target.closest?.(".gallery-thumbnail");
        if (!boton) return;
        event.preventDefault();
        mostrarImagenGaleria(Number(boton.dataset.galleryIndex), { marcarMiniatura: true });
    });

    quickviewVisualContainer.addEventListener("click", event => {
        const boton = event.target.closest?.(".gallery-thumbnail");
        if (!boton) return;
        if (event.detail > 0) {
            event.preventDefault();
            return;
        }
        mostrarImagenGaleria(Number(boton.dataset.galleryIndex), { marcarMiniatura: true });
    });

    let qvSwipeStartX = 0;
    let qvSwipeStartY = 0;
    quickviewVisualContainer.addEventListener("touchstart", event => {
        if (!event.target.closest?.(".modal-image")) return;
        if (!event.touches || event.touches.length !== 1 || modalGaleria.length < 2) return;
        qvSwipeStartX = event.touches[0].clientX;
        qvSwipeStartY = event.touches[0].clientY;
    }, { passive: true });
    quickviewVisualContainer.addEventListener("touchend", event => {
        if (!event.target.closest?.(".modal-image")) return;
        if (!event.changedTouches || event.changedTouches.length !== 1 || modalGaleria.length < 2) return;
        const dx = event.changedTouches[0].clientX - qvSwipeStartX;
        const dy = event.changedTouches[0].clientY - qvSwipeStartY;
        if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) {
            if (dx < 0 && modalGaleriaIndice < modalGaleria.length - 1) {
                mostrarImagenGaleria(modalGaleriaIndice + 1, { marcarMiniatura: true });
            } else if (dx > 0 && modalGaleriaIndice > 0) {
                mostrarImagenGaleria(modalGaleriaIndice - 1, { marcarMiniatura: true });
            }
        }
    }, { passive: true });
}

modalBotonesFavoritos.forEach(boton => {
    boton.addEventListener("click", () => {
        alternarProductoFavorito(productoActual?.id);
    });
});

function comprimirImagenReferencia(file) {
    return new Promise((resolve, reject) => {
        if (file.size > 5 * 1024 * 1024) {
            reject(new Error("La imagen de referencia debe pesar menos de 5 MB."));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("No se pudo leer la imagen de referencia."));
        reader.onload = () => {
            const image = new Image();
            image.onerror = () => reject(new Error("El archivo seleccionado no es una imagen válida."));
            image.onload = () => {
                const scale = Math.min(1, 800 / image.naturalWidth);
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
                canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
                const context = canvas.getContext("2d");
                if (!context) {
                    reject(new Error("El navegador no pudo procesar la imagen."));
                    return;
                }
                context.drawImage(image, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/jpeg", 0.75));
            };
            image.src = String(reader.result);
        };
        reader.readAsDataURL(file);
    });
}

modalDiseno?.addEventListener("change", async () => {
    const archivo = modalDiseno.files?.[0];
    if (!archivo) return;

    const mimeValido = ["image/jpeg", "image/png"].includes(archivo.type.toLowerCase());
    const extensionValida = /\.(jpe?g|png)$/i.test(archivo.name);
    if (!mimeValido && !(extensionValida && !archivo.type)) {
        limpiarDisenoModal();
        if (modalAgregarCarrito) modalAgregarCarrito.disabled = true;
        if (modalDisenoEstado) {
            modalDisenoEstado.textContent = "Selecciona un archivo JPG o PNG.";
            modalDisenoEstado.classList.add("is-error");
        }
        return;
    }

    if (modalDisenoObjectUrl) URL.revokeObjectURL(modalDisenoObjectUrl);
    if (modalAgregarCarrito) modalAgregarCarrito.disabled = true;
    modalDisenoObjectUrl = URL.createObjectURL(archivo);
    if (modalDisenoImagen) modalDisenoImagen.src = modalDisenoObjectUrl;
    if (modalDisenoNombre) modalDisenoNombre.textContent = archivo.name;
    if (modalDisenoPreview) modalDisenoPreview.hidden = false;
    modalDisenoCampo?.classList.add("has-design");
    if (modalDisenoEstado) {
        modalDisenoEstado.textContent = "Comprimiendo referencia...";
        modalDisenoEstado.classList.remove("is-error");
    }
    try {
        modalDisenoReferencia = await comprimirImagenReferencia(archivo);
        if (modalDisenoEstado) modalDisenoEstado.textContent = "Referencia comprimida y lista para adjuntar.";
        if (modalAgregarCarrito) modalAgregarCarrito.disabled = false;
    } catch (error) {
        modalDisenoReferencia = "";
        if (modalDisenoEstado) {
            modalDisenoEstado.textContent = error.message || "No se pudo procesar la imagen de referencia.";
            modalDisenoEstado.classList.add("is-error");
        }
    }
});

modalDisenoQuitar?.addEventListener("click", () => {
    limpiarDisenoModal();
    if (modalAgregarCarrito) modalAgregarCarrito.disabled = false;
});

function obtenerPrecioAnteriorSincronizado(item) {
    const directo = Number(item?.precioAnterior ?? item?.precioOriginal);
    if (Number.isFinite(directo) && directo > 0) return directo;
    const productoCatalogo = productosDisponibles.find(p => String(p?.id) === String(item?.id));
    const desdeCatalogo = Number(productoCatalogo?.precioAnterior ?? productoCatalogo?.precioOriginal);
    return Number.isFinite(desdeCatalogo) && desdeCatalogo > 0 ? desdeCatalogo : null;
}

function agregarProductoAlCarrito(producto, cantidad = 1, variante = "Estándar", notaPedido = "", disenoNombre = "", precioUnitario = Number(producto?.precio || 0), referenceImage = "") {
    if (!producto) return;
    const nombreDiseno = String(disenoNombre || "").trim();
    const precio = Number(precioUnitario);
    const precioAnteriorRaw = Number(producto?.precioAnterior ?? producto?.precioOriginal);
    const precioAnterior = Number.isFinite(precioAnteriorRaw) && precioAnteriorRaw > precio ? precioAnteriorRaw : null;
    const existente = carrito.find(item =>
        String(item.id) === String(producto.id) &&
        (item.variante || "Estándar") === variante &&
        (item.notaPedido || item.personalizacion || "") === notaPedido &&
        (item.disenoNombre || "") === nombreDiseno &&
        (item.referenceImage || "") === referenceImage &&
        Number(item.precio) === precio
    );
    if (existente) {
        existente.cantidad += cantidad;
        if (precioAnterior) existente.precioAnterior = precioAnterior;
    } else carrito.push({
        id: producto.id,
        nombre: producto.nombre,
        precio,
        precioAnterior,
        cantidad,
        variante,
        notaPedido,
        disenoNombre: nombreDiseno,
        designName: nombreDiseno,
        referenceImage,
        imagen: producto.imagen
    });
    actualizarContadorCarrito();
    mostrarCarrito();
    mostrarConfirmacionCarrito();
}

async function obtenerProductoVistaRapida(idProducto) {
    const buscarEnMemoria = () => productosDisponibles.find(item => String(item?.id) === String(idProducto));
    const productoLocal = buscarEnMemoria();
    if (productoLocal && obtenerFuentesGaleria(productoLocal).length > 1) {
        return productoLocal;
    }

    try {
        const respuestaIndividual = await fetch(`${window.SUBLI_API_URL}/productos/${encodeURIComponent(idProducto)}`);
        if (respuestaIndividual.ok) {
            const productoDetalle = await respuestaIndividual.json();
            if (productoDetalle && productoDetalle.id !== undefined) {
                return productoDetalle;
            }
        }
    } catch {
        // Continuar al respaldo en memoria o lista completa
    }

    if (productoLocal) return productoLocal;

    try {
        const respuesta = await fetch(`${window.SUBLI_API_URL}/productos`);
        if (!respuesta.ok) throw new Error("No se pudo cargar el producto.");
        const productos = await respuesta.json();
        if (!Array.isArray(productos)) throw new Error("La respuesta de productos no es válida.");
        const producto = productos.find(item => String(item?.id) === String(idProducto));
        if (producto) return producto;
        throw new Error("El producto solicitado ya no está disponible.");
    } catch (error) {
        const productoEnMemoria = buscarEnMemoria();
        if (productoEnMemoria) return productoEnMemoria;
        throw error;
    }
}

function sincronizarAdornosNavidadModal(activar) {
    const body = modal?.querySelector(".quickview-body");
    if (!body) return;
    const existenteGuirnalda = body.querySelector(".qv-navidad-garland");
    const existentesEsferas = body.querySelectorAll(".qv-navidad-baubles");
    if (!activar) {
        existenteGuirnalda?.remove();
        existentesEsferas.forEach(el => el.remove());
        return;
    }
    if (!existenteGuirnalda) {
        const guirnalda = document.createElement("div");
        guirnalda.className = "qv-navidad-garland";
        guirnalda.setAttribute("aria-hidden", "true");
        const colores = ["#F5B800", "#D62828", "#1B7A43", "#F5B800", "#D62828", "#1B7A43", "#F5B800", "#D62828", "#1B7A43"];
        const alturas = [11, 16, 11, 7, 15, 7, 11, 16, 11];
        const foquitosHtml = colores.map((color, idx) => `
          <span class="qv-navidad-bulb-item" style="--bulb-top:${alturas[idx]}px; --bulb-delay:${(idx % 3) * 0.45}s">
            <svg viewBox="0 0 14 20" width="14" height="20" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect x="4.2" y="1" width="5.6" height="4.2" rx="1.2" fill="#2D241E" stroke="#6B5344" stroke-width="0.7"/>
              <path d="M7 5.2C4.2 5.2 2.4 8 2.4 11.4C2.4 15.2 4.4 18.2 7 18.2C9.6 18.2 11.6 15.2 11.6 11.4C11.6 8 9.8 5.2 7 5.2Z" fill="${color}" stroke="#3A1D12" stroke-opacity="0.32" stroke-width="0.7"/>
              <ellipse cx="5.4" cy="9.6" rx="1.2" ry="2.2" fill="#FFFFFF" fill-opacity="0.58"/>
            </svg>
          </span>
        `).join("");
        guirnalda.innerHTML = `
          <svg class="qv-navidad-wire" viewBox="0 0 600 28" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0 3 Q75 21 150 6 Q225 21 300 6 Q375 21 450 6 Q525 21 600 3" stroke="#4A2518" stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
          </svg>
          <div class="qv-navidad-bulbs-row">${foquitosHtml}</div>
        `;
        body.prepend(guirnalda);
    }
    if (existentesEsferas.length < 2) {
        existentesEsferas.forEach(el => el.remove());
        const crearEsquina = lado => {
            const esferas = document.createElement("div");
            esferas.className = `qv-navidad-baubles is-${lado}`;
            esferas.setAttribute("aria-hidden", "true");
            const suf = lado;
            esferas.innerHTML = `<svg viewBox="0 0 56 58" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="qvGoldBauble-${suf}" cx="35%" cy="30%" r="68%"><stop offset="0%" stop-color="#FFF3C4"/><stop offset="48%" stop-color="#F5B800"/><stop offset="100%" stop-color="#9A670E"/></radialGradient><radialGradient id="qvRubyBauble-${suf}" cx="35%" cy="30%" r="68%"><stop offset="0%" stop-color="#FCA5A5"/><stop offset="45%" stop-color="#D62828"/><stop offset="100%" stop-color="#7F1D1D"/></radialGradient></defs><path d="M8 2 C16 6 26 8 38 4 M10 4 C14 10 20 13 28 11" stroke="#1B7A43" stroke-width="2" stroke-linecap="round"/><line x1="18" y1="2" x2="18" y2="23" stroke="#6B1D24" stroke-width="1.3"/><rect x="15" y="22" width="6" height="3.2" rx="1" fill="#2D241E"/><circle cx="18" cy="34" r="9.5" fill="url(#qvRubyBauble-${suf})" stroke="#F5B800" stroke-width="1"/><path d="M14 31c1.2-1.4 2.8-2.2 4.6-2.2" stroke="#FFF8E7" stroke-opacity=".7" stroke-width="1.2" stroke-linecap="round"/><line x1="38" y1="2" x2="38" y2="15" stroke="#6B1D24" stroke-width="1.3"/><rect x="35.5" y="14" width="5" height="3" rx="0.9" fill="#2D241E"/><circle cx="38" cy="24.5" r="7.8" fill="url(#qvGoldBauble-${suf})" stroke="#7A4F08" stroke-width="0.9"/><path d="M35 22c1-1.2 2.2-1.8 3.6-1.8" stroke="#FFFFFF" stroke-opacity=".75" stroke-width="1.1" stroke-linecap="round"/></svg>`;
            return esferas;
        };
        body.prepend(crearEsquina("right"));
        body.prepend(crearEsquina("left"));
    }
}

function sincronizarAdornosAnoNuevoModal(activar) {
    const body = modal?.querySelector(".quickview-body");
    if (!body) return;
    const existenteGuirnalda = body.querySelector(".qv-newyear-garland");
    const existentesAdornos = body.querySelectorAll(".qv-newyear-charms");
    if (!activar) {
        existenteGuirnalda?.remove();
        existentesAdornos.forEach(el => el.remove());
        return;
    }
    if (!existenteGuirnalda) {
        const guirnalda = document.createElement("div");
        guirnalda.className = "qv-newyear-garland";
        guirnalda.setAttribute("aria-hidden", "true");
        const patrones = [
            "bulb-gold",
            "pennant-black",
            "bulb-champagne",
            "star-gold",
            "pennant-gold",
            "star-gold",
            "bulb-champagne",
            "pennant-black",
            "bulb-gold"
        ];
        const alturas = [11, 15, 11, 7, 14, 7, 11, 15, 11];
        const itemsHtml = patrones.map((tipo, idx) => {
            const topPx = alturas[idx];
            const delaySec = ((idx % 3) * 0.42).toFixed(2);
            if (tipo === "bulb-gold" || tipo === "bulb-champagne") {
                const clase = tipo === "bulb-gold" ? "is-gold" : "is-champagne";
                return `
                  <span class="qv-newyear-item is-bulb" style="--ny-top:${topPx}px; --ny-delay:${delaySec}s">
                    <span class="qv-ny-socket"></span>
                    <span class="qv-ny-bulb ${clase}"></span>
                  </span>
                `;
            }
            if (tipo === "pennant-black" || tipo === "pennant-gold") {
                const clase = tipo === "pennant-black" ? "is-black" : "is-gold";
                return `
                  <span class="qv-newyear-item is-pennant" style="--ny-top:${topPx}px; --ny-delay:${delaySec}s">
                    <span class="qv-ny-pennant ${clase}"></span>
                  </span>
                `;
            }
            return `
              <span class="qv-newyear-item is-star" style="--ny-top:${topPx}px; --ny-delay:${delaySec}s">
                <span class="qv-ny-star-stem"></span>
                <span class="qv-ny-star">✦</span>
              </span>
            `;
        }).join("");
        guirnalda.innerHTML = `
          <svg class="qv-newyear-wire" viewBox="0 0 600 28" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0 3 Q75 21 150 6 Q225 21 300 6 Q375 21 450 6 Q525 21 600 3" stroke="rgba(180,120,16,0.72)" stroke-width="1.8" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
          </svg>
          <div class="qv-newyear-row">${itemsHtml}</div>
        `;
        body.prepend(guirnalda);
    }
    if (existentesAdornos.length < 2) {
        existentesAdornos.forEach(el => el.remove());
        const crearEsquina = lado => {
            const adornos = document.createElement("div");
            adornos.className = `qv-newyear-charms is-${lado}`;
            adornos.setAttribute("aria-hidden", "true");
            const suf = lado;
            adornos.innerHTML = `<svg viewBox="0 0 56 58" fill="none" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="qvNyGold-${suf}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FFFBEB"/><stop offset="48%" stop-color="#FACC15"/><stop offset="100%" stop-color="#B45309"/></linearGradient><linearGradient id="qvNyChampagne-${suf}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="55%" stop-color="#FEF3C7"/><stop offset="100%" stop-color="#D97706"/></linearGradient></defs><line x1="17" y1="0" x2="17" y2="23" stroke="rgba(180,120,16,0.65)" stroke-width="1.2"/><path d="M17 20 L19.6 26.4 L26 29 L19.6 31.6 L17 38 L14.4 31.6 L8 29 L14.4 26.4 Z" fill="url(#qvNyGold-${suf})" stroke="#92400E" stroke-opacity="0.4" stroke-width="0.6"/><line x1="38" y1="0" x2="38" y2="14" stroke="rgba(180,120,16,0.58)" stroke-width="1.1"/><path d="M38 12 L39.8 16.2 L44 18 L39.8 19.8 L38 24 L36.2 19.8 L32 18 L36.2 16.2 Z" fill="url(#qvNyChampagne-${suf})" stroke="#B45309" stroke-opacity="0.35" stroke-width="0.6"/><circle cx="28" cy="11" r="1.8" fill="#FACC15" fill-opacity="0.85"/><circle cx="27" cy="40" r="1.4" fill="#D97706" fill-opacity="0.6"/></svg>`;
            return adornos;
        };
        body.prepend(crearEsquina("right"));
        body.prepend(crearEsquina("left"));
    }
}

function renderizarContenidoVistaRapida(producto, { imagenInicialTarjeta = "", diferirMiniaturas = true, openToken = qvOpenToken } = {}) {
    productoActual = producto;
    const esNavidadModal = esCategoriaNavidad(producto?.categoria);
    const esAnoNuevoModal = !esNavidadModal && esCategoriaAnoNuevo(producto?.categoria);
    modal.classList.toggle("quick-view-navidad", esNavidadModal);
    modal.classList.toggle("quick-view-newyear", esAnoNuevoModal);
    sincronizarAdornosNavidadModal(esNavidadModal);
    sincronizarAdornosAnoNuevoModal(esAnoNuevoModal);
    const modalDialogTitle = document.getElementById("modal-dialog-title");
    if (modalDialogTitle) {
        if (esNavidadModal) {
            modalDialogTitle.textContent = "🎄 Vista rápida · Edición Navidad";
        } else if (esAnoNuevoModal) {
            modalDialogTitle.textContent = "🥂 Vista rápida · Edición 2027";
        } else {
            modalDialogTitle.innerHTML = '<i class="fa-solid fa-bolt" aria-hidden="true"></i> Vista rápida';
        }
    }
    renderizarGaleria(producto, { imagenInicialTarjeta, diferirMiniaturas, openToken });
    if (modalName) modalName.textContent = producto.nombre || "Producto personalizado";
    const categoria = typeof producto.categoria === "string" ? producto.categoria.trim() : "";
    if (modalCategoryBadge) {
        if (esNavidadModal) {
            modalCategoryBadge.textContent = "🎄 Especial Navidad";
        } else if (esAnoNuevoModal) {
            modalCategoryBadge.textContent = "✦ Especial Año Nuevo";
        } else {
            modalCategoryBadge.innerHTML = `<i class="fa-solid fa-tag" aria-hidden="true"></i> ${window.escapeHTML(categoria || "100% Personalizable")}`;
        }
    }
    if (modalDescription) {
        const descripcion = [producto.descripcion, producto.descripcionCorta]
            .find(valor => typeof valor === "string" && valor.trim());
        modalDescription.textContent = descripcion
            ? descripcion.replace(/\r\n?/g, "\n").trim()
            : "Personalizado con sublimación de alta definición.";
    }
    if (modalPrice) modalPrice.textContent = formatearPrecioModal(Number(producto.precio || 0));
    const descuentoModal = calcularDescuentoProducto(producto);
    if (modalOldPrice) {
        if (descuentoModal > 0) {
            modalOldPrice.textContent = formatearPrecioModal(Number(producto.precioAnterior ?? producto.precioOriginal));
            modalOldPrice.hidden = false;
        } else {
            modalOldPrice.textContent = "";
            modalOldPrice.hidden = true;
        }
    }
    if (modalDiscountBadge) {
        if (descuentoModal > 0) {
            modalDiscountBadge.textContent = `-${descuentoModal}% OFF`;
            modalDiscountBadge.hidden = false;
        } else {
            modalDiscountBadge.textContent = "";
            modalDiscountBadge.hidden = true;
        }
    }
    if (modalCantidad) modalCantidad.value = "1";

    renderizarVariantesProducto(producto);
    renderizarColoresModal(producto);
    const admitePersonalizacion = producto?.personalizable !== false && producto?.personalizable !== "false" && producto?.personalizable !== 0;
    if (modalCustomization) modalCustomization.hidden = !admitePersonalizacion;
    if (modalNotaPedido) modalNotaPedido.value = "";
    setModalCustomizationOpen(false);
    limpiarDisenoModal();
    actualizarTotalModal();
    actualizarBotonesFavoritos();

    if (modalAgregarCarrito) {
        modalAgregarCarrito.disabled = false;
        modalAgregarCarrito.classList.remove("is-added");
    }
    if (modalAgregarEtiqueta) modalAgregarEtiqueta.textContent = "Agregar al carrito";
    if (modalInfo) modalInfo.scrollTop = 0;
    const quickviewBody = modal.querySelector(".quickview-body");
    if (quickviewBody) quickviewBody.scrollTop = 0;
}

function refrescarProductoVistaRapidaEnSegundoPlano(idProducto, productoBase, openToken) {
    fetch(`${window.SUBLI_API_URL}/productos/${encodeURIComponent(idProducto)}`)
        .then(res => (res.ok ? res.json() : null))
        .then(productoDetalle => {
            if (!productoDetalle || productoDetalle.id === undefined) return;
            const idx = productosDisponibles.findIndex(item => String(item?.id) === String(productoDetalle.id));
            if (idx >= 0) productosDisponibles[idx] = { ...productosDisponibles[idx], ...productoDetalle };

            if (openToken !== qvOpenToken || !modal?.classList.contains("is-open")) return;
            if (String(productoActual?.id) !== String(productoDetalle.id)) return;

            const fuentesAntes = obtenerFuentesGaleria(productoBase).join("|");
            const fuentesDespues = obtenerFuentesGaleria(productoDetalle).join("|");
            productoActual = { ...productoActual, ...productoDetalle };

            if (fuentesDespues !== fuentesAntes) {
                const imagenActualSrc = modalImage?.currentSrc || modalImage?.src || "";
                renderizarGaleria(productoActual, { imagenInicialTarjeta: imagenActualSrc });
                programarReseteoScrollModal(openToken);
            }
            if (String(productoDetalle.preciosTallasJson || "") !== String(productoBase.preciosTallasJson || "")) {
                renderizarVariantesProducto(productoActual);
            } else if (modalPrice && Number(productoDetalle.precio) !== Number(productoBase.precio)) {
                actualizarTotalModal();
            }
            if (modalDescription) {
                const descNueva = [productoDetalle.descripcion, productoDetalle.descripcionCorta]
                    .find(valor => typeof valor === "string" && valor.trim());
                const descNormalizada = descNueva ? descNueva.replace(/\r\n?/g, "\n").trim() : "";
                if (descNormalizada && modalDescription.textContent !== descNormalizada) {
                    modalDescription.textContent = descNormalizada;
                }
            }
        })
        .catch(() => {
            // Silencioso: el modal ya está abierto con los datos en memoria
        });
}

function resetearEstadoVisualModal() {
    if (!modal) return;
    const modalContent = modal.querySelector(".product-modal-content");
    const modalBody = modal.querySelector(".quickview-body");
    const quickviewVisual = modal.querySelector(".quickview-visual");
    const galleryMain = modal.querySelector(".gallery-main");
    const marcoModal = modalImage?.closest(".modal-image");

    [
        modal,
        modalContent,
        modalBody,
        quickviewVisual,
        galleryMain,
        marcoModal,
        modalImage,
        modalGalleryThumbnails,
        modalInfo
    ].forEach(el => el?.removeAttribute("style"));

    modal.classList.remove("quick-view-navidad", "quick-view-newyear");
    sincronizarAdornosNavidadModal(false);
    sincronizarAdornosAnoNuevoModal(false);
    if (quickviewVisual) {
        quickviewVisual.className = "quickview-visual";
        quickviewVisual.removeAttribute("style");
    }
    marcoModal?.classList.remove("is-cap-customizable");
    marcoModal?.querySelector(".qv-track")?.remove();
    marcoModal?.querySelector(".cap-base-layer")?.remove();
    modalImage?.classList.remove("cap-design-overlay");
    modalGalleryThumbnails?.replaceChildren();
    modalInfo?.classList.remove("is-open", "is-expanded");
    modalAgregarCarrito?.classList.remove("is-added");
    aplicarScrollCeroModal();
}

function aplicarScrollCeroModal() {
    if (!modal) return;
    const modalContent = modal.querySelector(".product-modal-content");
    const modalBody = modal.querySelector(".quickview-body");
    modal.scrollTop = 0;
    if (modalContent) modalContent.scrollTop = 0;
    if (modalBody) modalBody.scrollTop = 0;
    if (modalInfo) modalInfo.scrollTop = 0;
}

function programarReseteoScrollModal(openToken) {
    aplicarScrollCeroModal();
    window.requestAnimationFrame(() => {
        if (openToken !== qvOpenToken || !modal?.classList.contains("is-open")) return;
        aplicarScrollCeroModal();
    });
    window.setTimeout(() => {
        if (openToken !== qvOpenToken || !modal?.classList.contains("is-open")) return;
        aplicarScrollCeroModal();
    }, 50);
}

async function abrirVistaProducto(idProducto, elementoOrigen) {
    try {
        if (!modal) throw new Error("No se encontró el contenedor del modal de Vista Rápida.");
        const openToken = ++qvOpenToken;
        elementoEnfoqueAnterior = elementoOrigen;
        resetearEstadoVisualModal();

        const imgTarjeta = elementoOrigen?.closest?.(".product-card")?.querySelector?.(".product-image img");
        const imagenInicialTarjeta = (imgTarjeta && imgTarjeta.complete && imgTarjeta.naturalWidth > 0)
            ? (imgTarjeta.currentSrc || imgTarjeta.src || "")
            : "";

        const productoEnMemoria = productosDisponibles.find(item => String(item?.id) === String(idProducto));
        if (productoEnMemoria) {
            renderizarContenidoVistaRapida(productoEnMemoria, {
                imagenInicialTarjeta,
                diferirMiniaturas: false,
                openToken
            });
            modal.classList.add("is-open");
            modal.setAttribute("aria-hidden", "false");
            document.body.classList.add("qv-open");
            document.documentElement.style.overflow = "hidden";
            document.body.style.overflow = "hidden";
            modalClose?.focus({ preventScroll: true });
            programarReseteoScrollModal(openToken);
            window.dispatchEvent(new CustomEvent("subli:qv-change"));
            refrescarProductoVistaRapidaEnSegundoPlano(idProducto, productoEnMemoria, openToken);
            return;
        }

        const producto = await obtenerProductoVistaRapida(idProducto);
        if (openToken !== qvOpenToken) return;
        resetearEstadoVisualModal();
        renderizarContenidoVistaRapida(producto, {
            imagenInicialTarjeta,
            diferirMiniaturas: false,
            openToken
        });
        modal.classList.add("is-open");
        modal.setAttribute("aria-hidden", "false");
        document.body.classList.add("qv-open");
        document.documentElement.style.overflow = "hidden";
        document.body.style.overflow = "hidden";
        modalClose?.focus({ preventScroll: true });
        programarReseteoScrollModal(openToken);
        window.dispatchEvent(new CustomEvent("subli:qv-change"));
    } catch (error) {
        console.error("No se pudo abrir la Vista Rápida del producto.", error);
        alert("No pudimos abrir el detalle del producto en este momento. Por favor, intenta nuevamente.");
    }
}

document.addEventListener("click", event => {
    const agregar = event.target.closest?.(".product-add");
    if (agregar) {
        event.preventDefault();
        const tarjeta = agregar.closest(".product-card");
        const id = agregar.dataset.id || tarjeta?.querySelector(".product-add")?.dataset.id;
        const producto = productosDisponibles.find(item => String(item.id) === String(id));
        if (producto) {
            const catClave = normalizarCategoriaCatalogo(producto.categoria);
            const porCapacidadTaza = construirVariantesPorCapacidadTaza(producto);
            const porBloques = construirVariantesPorBloques(producto);
            let variantePorDefecto = catClave === "tomatodos"
                ? "500 ml"
                : catClave === "gorros"
                    ? "Color: Negro"
                    : "Estándar";
            let precioPorDefecto = Number(producto.precio || 0);
            if (porCapacidadTaza?.seleccionada) {
                variantePorDefecto = porCapacidadTaza.seleccionada;
                const op = porCapacidadTaza.opciones.find(item => item.valor === porCapacidadTaza.seleccionada);
                if (op && Number.isFinite(op.precioUnitario)) precioPorDefecto = op.precioUnitario;
            } else if (porBloques?.seleccionada) {
                variantePorDefecto = porBloques.seleccionada;
                const op = porBloques.opciones.find(item => item.valor === porBloques.seleccionada);
                if (op && Number.isFinite(op.precioUnitario)) precioPorDefecto = op.precioUnitario;
            }
            agregarProductoAlCarrito(producto, 1, variantePorDefecto, "", "", precioPorDefecto);
            if (agregar._addedTimer) window.clearTimeout(agregar._addedTimer);
            agregar.textContent = "✓ Agregado";
            agregar._addedTimer = window.setTimeout(() => {
                agregar.innerHTML = '<i class="fa-solid fa-cart-shopping" aria-hidden="true"></i> Agregar';
                agregar._addedTimer = null;
            }, 1000);
        }
        return;
    }

    const activador = event.target.closest?.(".product-button, .product-customize, .product-image[role='button']");
    if (!activador) return;

    event.preventDefault();
    const tarjeta = activador.closest(".product-card");
    const idProducto = activador.dataset.id || tarjeta?.querySelector(".product-add, .product-button")?.dataset.id;
    if (idProducto) abrirVistaProducto(idProducto, activador);
});

document.addEventListener("keydown", event => {
    const imagenProducto = event.target.closest?.(".product-image[role='button']");
    if (imagenProducto && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        const idProducto = imagenProducto.closest(".product-card")?.querySelector(".product-add, .product-button")?.dataset.id;
        if (idProducto) abrirVistaProducto(idProducto, imagenProducto);
    }
});

modalAgregarCarrito?.addEventListener("click", () => {
    if (!productoActual) return;
    const cantidad = normalizarCantidadModal();
    const partesVariante = [];
    if (modalVariantField && !modalVariantField.hidden && modalVariante?.value) {
        partesVariante.push(modalVariante.value);
    }
    if (modalColorField && !modalColorField.hidden && modalColorInput?.value) {
        partesVariante.push(`Color: ${modalColorInput.value}`);
    }
    const fallbackVariante = (modalColorField && !modalColorField.hidden && !modalColorInput?.value)
        ? "Según diseño"
        : "Estándar";
    const varianteFinal = partesVariante.join(" · ") || fallbackVariante;
    const admitePersonalizacion = productoActual?.personalizable !== false;

    agregarProductoAlCarrito(
        productoActual,
        cantidad,
        varianteFinal,
        admitePersonalizacion ? (modalNotaPedido?.value.trim() || "") : "",
        admitePersonalizacion ? (modalDiseno?.files?.[0]?.name || "") : "",
        obtenerPrecioUnitarioModal(),
        admitePersonalizacion ? modalDisenoReferencia : ""
    );
    modalAgregarCarrito.disabled = true;
    modalAgregarCarrito.classList.add("is-added");
    if (modalAgregarEtiqueta) modalAgregarEtiqueta.textContent = "Agregado al carrito";
    window.setTimeout(cerrarModalProducto, 650);
});

// CALCULAR TOTAL
// =====================================================

function actualizarTotalModal() {
    if (!modalCantidad) return;
    const cantidad = Number(modalCantidad.value);
    const precio = obtenerPrecioUnitarioModal();
    if (!Number.isSafeInteger(cantidad) || cantidad < 1 || !Number.isFinite(precio)) return;

    if (modalPrice) {
        const nuevoTexto = formatearPrecioModal(precio);
        if (modalPrice.textContent !== nuevoTexto) {
            modalPrice.textContent = nuevoTexto;
            modalPrice.classList.remove("is-price-pop");
            void modalPrice.offsetWidth;
            modalPrice.classList.add("is-price-pop");
        }
    }
    const botonDisminuir = modalCantidad.parentElement?.querySelector('[data-modal-quantity-step="-1"]');
    if (botonDisminuir) botonDisminuir.disabled = cantidad <= 1;
}

function normalizarCantidadModal() {
    if (!modalCantidad) return 1;
    const valor = Number(modalCantidad.value);
    const cantidad = Number.isSafeInteger(valor) && valor >= 1 ? valor : 1;
    modalCantidad.value = String(cantidad);
    actualizarTotalModal();
    return cantidad;
}

modalCantidad?.addEventListener("input", actualizarTotalModal);
modalCantidad?.addEventListener("change", normalizarCantidadModal);
modal?.querySelectorAll("[data-modal-quantity-step]").forEach(boton => {
    boton.addEventListener("click", () => {
        if (!modalCantidad) return;
        const cantidadActual = Number(modalCantidad.value);
        const cantidad = Math.max(1, (Number.isSafeInteger(cantidadActual) ? cantidadActual : 1) + Number(boton.dataset.modalQuantityStep));
        modalCantidad.value = String(cantidad);
        actualizarTotalModal();
    });
});

// =====================================================
// CERRAR MODAL
// =====================================================

function cerrarModalProducto() {
    qvOpenToken += 1;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("qv-open");
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
    setModalCustomizationOpen(false);
    limpiarDisenoModal();
    resetearEstadoVisualModal();
    aplicarScrollCeroModal();
    window.dispatchEvent(new CustomEvent("subli:qv-change"));
    if (elementoEnfoqueAnterior?.isConnected) elementoEnfoqueAnterior.focus({ preventScroll: true });
}

modalClose?.addEventListener("click", cerrarModalProducto);


// Cerrar al hacer clic fuera de la ventana

modal?.addEventListener("click", function (event) {
    if (event.target === modal) cerrarModalProducto();
});

document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    if (liveSearchDropdown && !liveSearchDropdown.hidden) {
        cerrarLiveSearch();
        return;
    }
    if (specialCustomizationModal?.classList.contains("is-open")) cerrarModalPersonalizacionEspecial();
    else if (wishlistModal?.classList.contains("is-open")) cerrarPanelFavoritos();
    else if (modal.classList.contains("is-open")) cerrarModalProducto();
    else {
        const modalCarrito = document.getElementById("cart-modal");
        if (modalCarrito?.classList.contains("is-open")) {
            cerrarPanelCarrito();
        }
    }
});


    // =====================================================
// BUSCADOR Y LIVE SEARCH DROPDOWN
// =====================================================

const searchBox = document.getElementById("search-box");
const buscador = document.getElementById("mobileSearchInput") || document.getElementById("buscador");
const btnBuscar = document.getElementById("btn-buscar");
const liveSearchDropdown = document.getElementById("live-search-dropdown");

function normalizarTextoBusqueda(valor) {
    return String(valor || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function filtrarProductosPorTexto(lista, consulta) {
    const termino = normalizarTextoBusqueda(consulta);
    if (!termino) return [];
    return (Array.isArray(lista) ? lista : []).filter(producto => {
        if (producto?.activo !== true) return false;
        const nombre = normalizarTextoBusqueda(producto.nombre);
        const categoria = normalizarTextoBusqueda(producto.categoria);
        const descripcion = normalizarTextoBusqueda(producto.descripcion);
        return nombre.includes(termino) || categoria.includes(termino) || descripcion.includes(termino);
    });
}

function cerrarLiveSearch() {
    if (!liveSearchDropdown) return;
    if (!liveSearchDropdown.hidden) {
        liveSearchDropdown.hidden = true;
    }
    if (buscador && buscador.getAttribute("aria-expanded") !== "false") {
        buscador.setAttribute("aria-expanded", "false");
    }
}

function renderizarLiveSearch(consultaRaw) {
    if (!liveSearchDropdown || !buscador) return;
    const consulta = String(consultaRaw || "").trim();
    if (!consulta) {
        cerrarLiveSearch();
        return;
    }

    liveSearchDropdown.replaceChildren();
    liveSearchDropdown.hidden = false;
    if (buscador.getAttribute("aria-expanded") !== "true") {
        buscador.setAttribute("aria-expanded", "true");
    }

    if (!productosCatalogoCargado) {
        const cargando = document.createElement("div");
        cargando.className = "live-search-empty";
        const titulo = document.createElement("strong");
        titulo.textContent = "Buscando productos…";
        const detalle = document.createElement("span");
        detalle.textContent = CATALOGO_MENSAJE_CARGANDO;
        cargando.append(titulo, detalle);
        liveSearchDropdown.appendChild(cargando);
        return;
    }

    if (productosCatalogoError && productosDisponibles.length === 0) {
        const errorBox = document.createElement("div");
        errorBox.className = "live-search-empty";
        const titulo = document.createElement("strong");
        titulo.textContent = CATALOGO_ERROR_TITULO;
        const detalle = document.createElement("span");
        detalle.textContent = CATALOGO_ERROR_DESCRIPCION;
        const btnReintentar = document.createElement("button");
        btnReintentar.type = "button";
        btnReintentar.className = "no-products-cta";
        btnReintentar.textContent = "Reintentar";
        btnReintentar.addEventListener("click", () => cargarCatalogoProductos());
        errorBox.append(titulo, detalle, btnReintentar);
        liveSearchDropdown.appendChild(errorBox);
        return;
    }

    const coincidencias = filtrarProductosPorTexto(productosDisponibles, consulta);

    const header = document.createElement("div");
    header.className = "live-search-header";
    const etiqueta = document.createElement("span");
    etiqueta.textContent = `Resultados para «${consulta}»`;
    const contador = document.createElement("strong");
    contador.textContent = `${coincidencias.length} ${coincidencias.length === 1 ? "producto" : "productos"}`;
    header.append(etiqueta, contador);
    liveSearchDropdown.appendChild(header);

    if (coincidencias.length === 0) {
        const vacio = document.createElement("div");
        vacio.className = "live-search-empty";
        const titulo = document.createElement("strong");
        titulo.textContent = `No encontramos coincidencias para «${consulta}»`;
        const sugerencia = document.createElement("span");
        sugerencia.textContent = "Prueba con: polos, tazas, tomatodos, cojines o regalos.";
        vacio.append(titulo, sugerencia);
        liveSearchDropdown.appendChild(vacio);
        return;
    }

    const lista = document.createElement("div");
    lista.className = "live-search-list";

    coincidencias.slice(0, 6).forEach(producto => {
        const item = document.createElement("div");
        item.className = "live-search-item";
        item.setAttribute("role", "option");

        const thumb = document.createElement("img");
        thumb.className = "live-search-thumb";
        thumb.alt = producto.nombre || "Producto SUBLI-INCA";
        configurarImagenProducto(thumb, producto);

        const info = document.createElement("div");
        info.className = "live-search-info";
        const nombre = document.createElement("p");
        nombre.className = "live-search-name";
        nombre.textContent = producto.nombre || "Producto personalizado";

        const meta = document.createElement("div");
        meta.className = "live-search-meta";
        const precio = document.createElement("span");
        precio.className = "live-search-price";
        precio.textContent = `S/ ${Number(producto.precio || 0).toFixed(2)}`;
        meta.appendChild(precio);
        if (producto.categoria) {
            const categoria = document.createElement("span");
            categoria.textContent = `· ${producto.categoria}`;
            meta.appendChild(categoria);
        }
        info.append(nombre, meta);

        const abrirDetalle = () => {
            cerrarLiveSearch();
            abrirVistaProducto(producto.id, buscador);
        };
        thumb.addEventListener("click", abrirDetalle);
        info.addEventListener("click", abrirDetalle);

        const acciones = document.createElement("div");
        acciones.className = "live-search-actions";

        const btnAgregar = document.createElement("button");
        btnAgregar.type = "button";
        btnAgregar.className = "live-search-btn live-search-btn-add";
        btnAgregar.textContent = "+ Agregar";
        btnAgregar.setAttribute("aria-label", `Agregar ${producto.nombre || "producto"} al carrito`);
        btnAgregar.addEventListener("click", event => {
            event.stopPropagation();
            agregarProductoAlCarrito(producto);
            btnAgregar.textContent = "✓ Listo";
            btnAgregar.classList.add("is-added");
            window.setTimeout(() => {
                btnAgregar.textContent = "+ Agregar";
                btnAgregar.classList.remove("is-added");
            }, 1200);
        });

        const btnVer = document.createElement("button");
        btnVer.type = "button";
        btnVer.className = "live-search-btn live-search-btn-view";
        btnVer.textContent = "Ver";
        btnVer.setAttribute("aria-label", `Ver detalles de ${producto.nombre || "producto"}`);
        btnVer.addEventListener("click", event => {
            event.stopPropagation();
            abrirDetalle();
        });

        acciones.append(btnAgregar, btnVer);
        item.append(thumb, info, acciones);
        lista.appendChild(item);
    });

    liveSearchDropdown.appendChild(lista);

    const footer = document.createElement("button");
    footer.type = "button";
    footer.className = "live-search-footer";
    footer.textContent = `Ver todos los resultados (${coincidencias.length}) →`;
    footer.addEventListener("click", () => {
        cerrarLiveSearch();
        btnBuscar?.click();
    });
    liveSearchDropdown.appendChild(footer);
}

searchBox?.addEventListener("click", event => {
    if (event.target === searchBox && buscador) {
        buscador.focus();
    }
});

let liveSearchTimer = null;
buscador?.addEventListener("input", () => {
    window.clearTimeout(liveSearchTimer);
    liveSearchTimer = window.setTimeout(() => {
        renderizarLiveSearch(buscador.value);
    }, 60);
});

buscador?.addEventListener("focus", () => {
    if (buscador.value.trim()) {
        renderizarLiveSearch(buscador.value);
    }
});

buscador?.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        cerrarLiveSearch();
        btnBuscar?.click();
    } else if (event.key === "Escape") {
        cerrarLiveSearch();
    }
});

document.addEventListener("click", event => {
    if (liveSearchDropdown && !liveSearchDropdown.hidden && !searchBox?.contains(event.target)) {
        cerrarLiveSearch();
    }
});

btnBuscar?.addEventListener("click", function () {
    cerrarLiveSearch();

    const texto = normalizarTextoBusqueda(buscador.value);
    ocultarBarraOfertas();
    buscando = true;
    if (texto === "") {
    location.reload();
    return;
}

    mostrarSkeletons(contenedorProductos, 3);

    fetch(`${window.SUBLI_API_URL}/productos`)
        .then(response => response.json())
        .then(productos => {

            productosDisponibles = (Array.isArray(productos) ? productos : []).map(producto => {
            const cat = String(producto?.categoria || "").trim();
            if (cat.toLowerCase() === "termos" || cat.toLowerCase() === "termo") {
                return { ...producto, categoria: "Tomatodos" };
            }
            return producto;
        });

            limpiarContenedor(contenedorProductos);

    const productosEncontrados = filtrarProductosPorTexto(productosDisponibles, texto);

            if (productosEncontrados.length === 0) {
                const estado = document.createElement("p");
                estado.className = "no-products";
                estado.textContent = `No se encontraron productos para "${buscador.value.trim()}".`;
                contenedorProductos.appendChild(estado);
            }

            productosEncontrados.forEach(producto => {

                const tarjeta = document.createElement("article");

                tarjeta.classList.add("product-card");

                tarjeta.innerHTML = `
                    <div class="product-image">

                        <img 
                            src=""
                            alt="${window.escapeHTML(producto.nombre)}"
                        >

                    </div>

                    <div class="product-info">

                        <h3>${window.escapeHTML(producto.nombre)}</h3>

                        <p>${window.escapeHTML(producto.descripcion)}</p>

                        <span class="product-price">
                            S/ ${window.escapeHTML(producto.precio.toFixed(2))}
                        </span>

                        <a 
                            href="#" 
                            class="product-button"
                            data-id="${window.escapeHTML(producto.id)}"
                        >
                            Ver producto
                        </a>

                    </div>
                `;

                contenedorProductos.appendChild(tarjeta);
                prepararTarjetaProducto(tarjeta, producto);

            });

            document.getElementById("productos")?.scrollIntoView({
                behavior: "smooth"
            });

        })
        .catch(error => {
            console.error(error);
            mostrarAvisoApi(contenedorProductos);
        });

});

// =====================================================
// CATÁLOGO COMPLETO
// =====================================================

const btnCatalogoCompleto = document.querySelector(".products-more");

btnCatalogoCompleto?.addEventListener("click", function (event) {

    event.preventDefault();

    const categoriaInicial = obtenerCategoriaInicialCatalogo(productosDisponibles);
    seleccionarCategoriaDesdeDock(categoriaInicial, { scroll: true });

});

// =====================================================
// FILTROS DEL CATÁLOGO COMPLETO
// =====================================================

const filtrosCatalogo = document.querySelector(".catalog-filters");

filtrosCatalogo?.addEventListener("click", event => {
    const filtro = event.target.closest(".catalog-filter");
    if (!filtro || !filtrosCatalogo.contains(filtro)) return;

    if (filtro.dataset.offersFilter === "true") {
        activarVistaOfertas({ scroll: false });
        return;
    }

    ocultarBarraOfertas();
    const categoriaSeleccionada = filtro.dataset.categoria;
    actualizarAmbientacionNavidad(categoriaSeleccionada);
    document.querySelectorAll(".catalog-filter").forEach(boton => boton.classList.remove("active"));
    filtro.classList.add("active");
    desplazarBarraCategoriasAlActivo({ delayMs: 0 });
    document.querySelectorAll(".category-card[data-categoria]").forEach(boton => {
        const activa = normalizarCategoriaCatalogo(boton.dataset.categoria) === normalizarCategoriaCatalogo(categoriaSeleccionada);
        boton.classList.toggle("is-active", activa);
        boton.setAttribute("aria-pressed", String(activa));
    });
    renderizarBarraSubcategorias(categoriaSeleccionada, { animar: true });

    mostrarSkeletons(catalogoContainer, 6);

    fetch(`${window.SUBLI_API_URL}/productos`)
        .then(response => response.json())
        .then(productos => {
            const productosActivos = Array.isArray(productos)
                ? productos.filter(producto => producto.activo === true)
                : [];
            productosDisponibles = productosActivos;
            actualizarFiltrosCategoriasAdicionales(productosActivos);

            const productosFiltrados = productosActivos.filter(producto =>
                coincideCategoria(producto, categoriaSeleccionada)
            );
            if (productosFiltrados.length === 0) {
                limpiarContenedor(catalogoContainer);
                currentCatalogProducts = [];
                visibleCatalogCount = CATALOG_PAGE_SIZE;
                actualizarControlesPaginacionCatalogo(0, 0);
                const estado = document.createElement("div");
                estado.className = "no-products";
                const titulo = document.createElement("h3");
                titulo.textContent = "No hay productos disponibles";
                const descripcion = document.createElement("p");
                descripcion.textContent = "Actualmente no tenemos productos disponibles en esta categoría.";
                const btnVerDisponibles = document.createElement("button");
                btnVerDisponibles.type = "button";
                btnVerDisponibles.className = "no-products-cta";
                btnVerDisponibles.textContent = "Ver productos disponibles";
                btnVerDisponibles.addEventListener("click", () => mostrarCatalogoGeneralPaginado());
                estado.append(titulo, descripcion, btnVerDisponibles);
                catalogoContainer.appendChild(estado);
                return;
            }

            renderizarListaPaginadaEnCatalogo(productosFiltrados, { reset: true });
        })
        .catch(error => {
            console.error(error);
            mostrarAvisoApi(catalogoContainer);
        });
});

const whatsappNumberLabel = document.getElementById("whatsapp-number");
if (whatsappNumberLabel && window.SUBLI_WHATSAPP_NUMBER) {
    const digits = String(window.SUBLI_WHATSAPP_NUMBER).replace(/\D/g, "");
    const localDigits = digits.startsWith("51") ? digits.slice(2) : digits;
    whatsappNumberLabel.textContent = localDigits.length === 9
        ? `+51 ${localDigits.slice(0, 3)} ${localDigits.slice(3, 6)} ${localDigits.slice(6)}`
        : `+${digits}`;
}


// =====================================================
// CARRITO DE COMPRAS
// =====================================================

const CLAVE_CARRITO = "subli_inca_carrito";
let carrito = [];

try {
    const carritoGuardado = localStorage.getItem(CLAVE_CARRITO);
    const carritoParseado = carritoGuardado ? JSON.parse(carritoGuardado) : [];
    carrito = Array.isArray(carritoParseado) ? carritoParseado : [];
} catch (error) {
    console.warn("No se pudo recuperar el carrito guardado.", error);
    carrito = [];
}

function guardarCarrito() {
    try {
        localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito));
    } catch (error) {
        console.warn("No se pudo guardar el carrito.", error);
    }
}

const btnCarrito =
    document.getElementById("btn-carrito");

const carritoContador =
    document.getElementById("carrito-contador");

const cartModal =
    document.getElementById("cart-modal");

const cartClose =
    document.getElementById("cart-close");

const carritoProductos =
    document.getElementById("carrito-productos");

const carritoUnidades =
    document.getElementById("carrito-unidades");

const carritoTotal =
    document.getElementById("carrito-total");

const carritoUnidadesHeader =
    document.getElementById("carrito-unidades-header");
const carritoUnidadesLabel =
    document.getElementById("carrito-unidades-label");

const carritoVacio =
    document.getElementById("cart-empty-state");

const cartFooter =
    document.getElementById("cart-footer");

const cartClearButton =
    document.getElementById("btn-vaciar-carrito");

const cartDeliveryMode =
    document.getElementById("cart-delivery-mode");

const cartDeliveryAddressField =
    document.getElementById("cart-delivery-address-field");

const cartDeliveryAddress =
    document.getElementById("cart-delivery-address");

const cartPaymentPills =
    document.getElementById("cart-payment-pills");

const cartCatalogButton =
    document.getElementById("btn-carrito-catalogo");

let cartClearConfirmTimer = null;
let cartPaymentMethod = "Yape";

function actualizarVisibilidadDireccionEntrega() {
    if (!cartDeliveryMode || !cartDeliveryAddressField) return;
    const modo = cartDeliveryMode.value || "";
    const requiereDireccion = /envío/i.test(modo);
    const esAgencia = /agencia|provincia/i.test(modo);
    cartDeliveryAddressField.hidden = !requiereDireccion;
    const hintAgencia = document.getElementById("cart-delivery-address-hint");
    if (hintAgencia) hintAgencia.hidden = !(requiereDireccion && esAgencia);
    if (cartDeliveryAddress) {
        if (esAgencia) {
            cartDeliveryAddress.placeholder = "Ej: Shalom Bayóvar, SJL";
        } else if (/envío|domicilio|lima/i.test(modo)) {
            cartDeliveryAddress.placeholder = "Ej: Av. Principal 123, Miraflores";
        } else {
            cartDeliveryAddress.placeholder = "Ej: Día y hora estimada de recojo";
        }
    }
}

cartDeliveryMode?.addEventListener("change", actualizarVisibilidadDireccionEntrega);
actualizarVisibilidadDireccionEntrega();

cartPaymentPills?.addEventListener("click", event => {
    const pill = event.target.closest?.(".cart-payment-pill[data-payment]");
    if (!pill) return;
    cartPaymentMethod = pill.dataset.payment || "Yape";
    cartPaymentPills.querySelectorAll(".cart-payment-pill").forEach(btn => {
        const activo = btn === pill;
        btn.classList.toggle("is-active", activo);
        btn.setAttribute("aria-pressed", String(activo));
    });
});

function reiniciarConfirmacionVaciarCarrito() {
    if (cartClearConfirmTimer) {
        window.clearTimeout(cartClearConfirmTimer);
        cartClearConfirmTimer = null;
    }
    if (!cartClearButton) return;
    cartClearButton.classList.remove("is-confirming");
    cartClearButton.innerHTML = '<i class="fa-regular fa-trash-can" aria-hidden="true"></i> Vaciar';
}

function cerrarPanelCarrito() {
    reiniciarConfirmacionVaciarCarrito();
    cartModal.classList.remove("is-open");
    cartModal.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("cart-open");
    document.body.classList.remove("cart-open");
    document.body.style.overflow = "";
}

// =====================================================
// ABRIR CARRITO
// =====================================================

btnCarrito?.addEventListener("click", function () {
    cerrarMenuMovil();
    cartModal.classList.add("is-open");
    cartModal.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("cart-open");
    document.body.classList.add("cart-open");
    document.body.style.overflow = "hidden";
    mostrarCarrito();
});


// =====================================================
// CERRAR CARRITO
// =====================================================

cartClose?.addEventListener("click", function () {
    cerrarPanelCarrito();
});


// Cerrar al hacer clic fuera del carrito

cartModal?.addEventListener("click", function (event) {
    if (event.target === cartModal) {
        cerrarPanelCarrito();
    }
});

cartClearButton?.addEventListener("click", function () {
    if (!cartClearButton.classList.contains("is-confirming")) {
        cartClearButton.classList.add("is-confirming");
        cartClearButton.textContent = "¿Vaciar todo?";
        cartClearConfirmTimer = window.setTimeout(reiniciarConfirmacionVaciarCarrito, 3000);
        return;
    }
    reiniciarConfirmacionVaciarCarrito();
    carrito.splice(0, carrito.length);
    actualizarContadorCarrito();
    mostrarCarrito();
});

cartCatalogButton?.addEventListener("click", function () {
    cerrarPanelCarrito();
    const catalogo = document.getElementById("catalogo-completo") ||
        document.getElementById("productos");
    catalogo?.scrollIntoView({ behavior: "smooth", block: "start" });
});


// =====================================================
// ACTUALIZAR CONTADOR
// =====================================================

function actualizarContadorCarrito() {

    const unidades = carrito.reduce(
        (total, producto) =>
            total + producto.cantidad,
        0
    );

    carritoContador.textContent = unidades;
    carritoUnidadesHeader.textContent = unidades;
    if (carritoUnidadesLabel) {
        carritoUnidadesLabel.textContent = unidades === 1 ? "unidad" : "unidades";
    }
    guardarCarrito();

}


// =====================================================
// MOSTRAR CARRITO
// =====================================================

function mostrarCarrito() {
    carritoProductos.replaceChildren();
    const estaVacio = carrito.length === 0;
    const cartFormFields = document.getElementById("cart-form-fields");
    carritoProductos.hidden = estaVacio;
    carritoVacio.hidden = !estaVacio;
    if (cartFormFields) cartFormFields.hidden = estaVacio;
    cartFooter.hidden = estaVacio;
    cartClearButton.hidden = estaVacio;

    if (estaVacio) {
        reiniciarConfirmacionVaciarCarrito();
        carritoUnidades.textContent = "0";
        carritoTotal.textContent = "S/ 0.00";
        return;
    }


    let totalUnidades = 0;
    let totalCompra = 0;


    carrito.forEach((producto, indice) => {

        const precioUnitario = Number(producto.precio || 0);
        const precioAnteriorUnitario = obtenerPrecioAnteriorSincronizado(producto);
        const tieneOferta = Number.isFinite(precioAnteriorUnitario) && precioAnteriorUnitario > precioUnitario;
        const subtotal = precioUnitario * producto.cantidad;
        const subtotalAnterior = tieneOferta ? precioAnteriorUnitario * producto.cantidad : 0;
        const nota = String(producto.notaPedido || producto.personalizacion || "").trim();
        const variante = String(producto.variante || "Estándar").trim();
        const etiquetaVariante = formatearEtiquetaVarianteCarrito(variante);

        totalUnidades += producto.cantidad;

        totalCompra += subtotal;


        const item = document.createElement("article");
        item.className = "cart-item";
        item.innerHTML = `
            <img class="cart-item-thumb" src="${window.escapeHTML(resolverUrlImagen(producto))}" alt="${window.escapeHTML(producto.nombre || "Producto SUBLI-INCA")}" loading="lazy" decoding="async">
            <div class="cart-item-info">
                <button type="button" class="cart-remove" data-indice="${window.escapeHTML(indice)}" aria-label="Eliminar ${window.escapeHTML(producto.nombre || "producto")}" title="Eliminar producto"><i class="fa-regular fa-trash-can" aria-hidden="true"></i></button>
                <div class="cart-item-heading">
                    <h3>${window.escapeHTML(producto.nombre || "Producto SUBLI-INCA")}</h3>
                    <span class="cart-variant-badge">${window.escapeHTML(etiquetaVariante)}</span>
                </div>
                ${nota ? `<p class="cart-item-note"><i class="fa-regular fa-pen-to-square" aria-hidden="true"></i><span>${window.escapeHTML(nota)}</span></p>` : ""}
                ${producto.disenoNombre ? `<p class="cart-item-design">Referencia: ${window.escapeHTML(producto.disenoNombre)}</p>` : ""}
                ${!producto.disenoNombre && producto.referenceImage ? '<p class="cart-item-design">Imagen de referencia adjunta</p>' : ""}
                ${(producto.disenoNombre || producto.referenceImage) ? '<p class="cart-item-design-hint">📎 Envíala al abrirse el chat de WhatsApp</p>' : ""}
                <div class="cart-item-controls">
                    <div class="cart-quantity">
                        <button type="button" class="cart-quantity-btn cart-decrease" data-indice="${window.escapeHTML(indice)}" aria-label="Disminuir cantidad">−</button>
                        <span class="cart-quantity-number">${window.escapeHTML(producto.cantidad)}</span>
                        <button type="button" class="cart-quantity-btn cart-increase" data-indice="${window.escapeHTML(indice)}" aria-label="Aumentar cantidad">+</button>
                    </div>
                    <div class="cart-item-price">
                        <span class="cart-item-subtotal-row">
                            ${tieneOferta ? `<span class="cart-item-subtotal-old">S/ ${window.escapeHTML(subtotalAnterior.toFixed(2))}</span>` : ""}
                            <strong class="cart-item-subtotal">S/ ${window.escapeHTML(subtotal.toFixed(2))}</strong>
                        </span>
                        ${producto.cantidad > 1 ? `<small class="cart-item-unit">S/ ${window.escapeHTML(precioUnitario.toFixed(2))} c/u</small>` : ""}
                    </div>
                </div>
            </div>
        `;
        carritoProductos.appendChild(item);

    });


    carritoUnidades.textContent =
        totalUnidades;

    carritoTotal.textContent =
        "S/ " + totalCompra.toFixed(2);


    // =================================================
    // BOTONES ELIMINAR
    // =================================================

    const botonesEliminar = carritoProductos.querySelectorAll(".cart-remove");


    botonesEliminar.forEach(boton => {

        boton.addEventListener("click", function () {

            const indice =
                Number(this.dataset.indice);

            carrito.splice(indice, 1);

            actualizarContadorCarrito();

            mostrarCarrito();

        });

    });

    // =================================================
// BOTONES AUMENTAR CANTIDAD
// =================================================

const botonesAumentar = carritoProductos.querySelectorAll(".cart-increase");

botonesAumentar.forEach(boton => {

    boton.addEventListener("click", function () {

        const indice =
            Number(this.dataset.indice);

        carrito[indice].cantidad++;

        actualizarContadorCarrito();

        mostrarCarrito();

    });

});


// =================================================
// BOTONES DISMINUIR CANTIDAD
// =================================================

const botonesDisminuir = carritoProductos.querySelectorAll(".cart-decrease");

botonesDisminuir.forEach(boton => {

    boton.addEventListener("click", function () {

        const indice =
            Number(this.dataset.indice);

        if (carrito[indice].cantidad > 1) {

    carrito[indice].cantidad--;

}

        actualizarContadorCarrito();

        mostrarCarrito();

    });

});

}

// Restaurar también el contador y el contenido del modal al cargar la página.
actualizarContadorCarrito();
mostrarCarrito();


// =====================================================
// FINALIZAR PEDIDO POR WHATSAPP
// =====================================================

const btnFinalizarPedido =
    document.getElementById("btn-finalizar-pedido");

const checkoutCustomerName = document.getElementById("checkout-customer-name");
const checkoutCustomerPhone = document.getElementById("checkout-customer-phone");
const checkoutNameError = document.getElementById("checkout-name-error");
const checkoutPhoneError = document.getElementById("checkout-phone-error");

function setCheckoutFieldError(inputEl, errorEl, message = "") {
    if (inputEl) {
        inputEl.classList.toggle("is-invalid", Boolean(message));
        inputEl.setAttribute("aria-invalid", message ? "true" : "false");
        inputEl.setCustomValidity(message || "");
    }
    if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = !message;
    }
}

function esCelularPeruanoValido(telefono) {
    const limpio = String(telefono || "").replace(/\D/g, "");
    if (!/^9\d{8}$/.test(limpio)) return false;
    if (/^(\d)\1{8}$/.test(limpio)) return false;
    if (limpio === "987654321" || limpio === "912345678") return false;
    return true;
}

checkoutCustomerName?.addEventListener("input", () => {
    setCheckoutFieldError(checkoutCustomerName, checkoutNameError, "");
});
checkoutCustomerPhone?.addEventListener("input", () => {
    const soloDigitos = checkoutCustomerPhone.value.replace(/\D/g, "").slice(0, 9);
    if (checkoutCustomerPhone.value !== soloDigitos) {
        checkoutCustomerPhone.value = soloDigitos;
    }
    setCheckoutFieldError(checkoutCustomerPhone, checkoutPhoneError, "");
});
const CLAVE_PEDIDOS = "subli_inca_orders";

function crearCodigoPedidoLocal() {
    return `PED-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

function guardarPedidoDeCarritoEnLocalStorage(cliente, telefono, total, codigo) {
    let pedidos;
    try {
        const almacenados = localStorage.getItem(CLAVE_PEDIDOS);
        pedidos = almacenados ? JSON.parse(almacenados) : [];
        if (!Array.isArray(pedidos)) throw new TypeError("El almacenamiento de pedidos debe ser una lista.");
    } catch (error) {
        console.error("No se pudieron leer los pedidos guardados.", error);
        alert("No se pudo guardar el pedido localmente. Revisa el almacenamiento del navegador e inténtalo otra vez.");
        return false;
    }

    const ahora = new Date();
    const id = `local-${ahora.getTime()}-${Math.random().toString(36).slice(2, 7)}`;
    const pedido = {
        id,
        code: codigo,
        customer: cliente,
        phone: telefono,
        items: carrito.map(producto => ({
            productId: String(producto.id ?? ""),
            productName: String(producto.nombre || "Producto personalizado"),
            variant: String(producto.variante || "Estándar"),
            note: String(producto.notaPedido || producto.personalizacion || ""),
            designName: String(producto.disenoNombre || ""),
            referenceImage: String(producto.referenceImage || ""),
            quantity: Number(producto.cantidad),
            unitPrice: Number(producto.precio),
            image: String(producto.imagen || "")
        })),
        total: Number(total.toFixed(2)),
        status: "Pendiente",
        createdAt: ahora.toISOString(),
        source: "Tienda · WhatsApp"
    };

    try {
        localStorage.setItem(CLAVE_PEDIDOS, JSON.stringify([...pedidos, pedido]));
    } catch (error) {
        console.error("No se pudo guardar el pedido.", error);
        alert("No se pudo guardar el pedido localmente. Libera espacio del navegador e inténtalo otra vez.");
        return false;
    }
    return pedido;
}

function mostrarToastPedido(mensaje, tipo = "success") {
    document.querySelector(".cart-toast")?.remove();
    const toast = document.createElement("div");
    toast.className = `cart-toast ${tipo === "error" ? "is-error" : "is-success"}`;
    toast.setAttribute("role", tipo === "error" ? "alert" : "status");
    toast.textContent = mensaje;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add("is-visible"));
    window.setTimeout(() => {
        toast.classList.remove("is-visible");
        window.setTimeout(() => toast.remove(), 220);
    }, 4500);
}

btnFinalizarPedido?.addEventListener("click", async function (event) {
    event.preventDefault();
    event.stopPropagation();
    if (btnFinalizarPedido.disabled) return;

    if (carrito.length === 0) {

        alert(
            "Tu carrito está vacío."
        );

        return;
    }

    setCheckoutFieldError(checkoutCustomerName, checkoutNameError, "");
    setCheckoutFieldError(checkoutCustomerPhone, checkoutPhoneError, "");

    const cliente = (checkoutCustomerName?.value || "").trim();
    if (cliente.length < 3) {
        setCheckoutFieldError(checkoutCustomerName, checkoutNameError, "Ingresa tu nombre completo");
        checkoutCustomerName?.focus();
        return;
    }
    const telefono = (checkoutCustomerPhone?.value || "").replace(/\D/g, "").slice(0, 9);
    if (checkoutCustomerPhone) checkoutCustomerPhone.value = telefono;
    if (!esCelularPeruanoValido(telefono)) {
        setCheckoutFieldError(
            checkoutCustomerPhone,
            checkoutPhoneError,
            "Ingresa un celular válido de 9 dígitos que empiece con 9"
        );
        checkoutCustomerPhone?.focus();
        return;
    }
    const modalidadEntrega = cartDeliveryMode?.value || "Envío a domicilio (Lima)";
    const requiereDireccion = /envío/i.test(modalidadEntrega);
    const direccionEntrega = requiereDireccion ? (cartDeliveryAddress?.value.trim() || "") : "";
    if (requiereDireccion && direccionEntrega.length < 3) {
        const msgDireccion = "Por favor ingresa tu distrito o dirección de envío";
        if (cartDeliveryAddress) {
            cartDeliveryAddress.classList.add("is-invalid");
            cartDeliveryAddress.focus();
        }
        const statusBanner = document.getElementById("checkout-status-banner");
        if (statusBanner) {
            statusBanner.className = "checkout-status-banner is-warning";
            statusBanner.textContent = msgDireccion;
            statusBanner.hidden = false;
        }
        mostrarToastPedido(msgDireccion, "error");
        return;
    }
    cartDeliveryAddress?.classList.remove("is-invalid");
    const medioPago = cartPaymentMethod || "Yape";

    const limpiarEspaciosWhatsApp = valor => String(valor || "").trim().replace(/\s+/g, " ");
    const EMOJIS_NUMEROS_WHATSAPP = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];
    const obtenerNumeroItemWhatsApp = idx => (
        idx < EMOJIS_NUMEROS_WHATSAPP.length ? EMOJIS_NUMEROS_WHATSAPP[idx] : `${idx + 1}.`
    );
    const formatearVariantesWhatsApp = varianteRaw => {
        const limpio = limpiarEspaciosWhatsApp(varianteRaw);
        if (!limpio || /^est[aá]ndar$/i.test(limpio)) return "";
        const regexTalla = /^(2|4|6|8|10|12|14|16|s|m|l|xl|xxl)$/i;
        const partes = limpio
            .split(/\s*(?:·|\|)\s*/)
            .map(parte => limpiarEspaciosWhatsApp(parte).replace(/^variante\s*:\s*/i, ""))
            .filter(parte => parte && !/^est[aá]ndar$/i.test(parte))
            .map(parte => {
                if (regexTalla.test(parte)) {
                    return `Talla: ${parte.toUpperCase()}`;
                }
                const matchTallaSinDosPuntos = parte.match(/^talla\s+([a-z0-9]+)$/i);
                if (matchTallaSinDosPuntos) {
                    return `Talla: ${matchTallaSinDosPuntos[1].toUpperCase()}`;
                }
                const matchColor = parte.match(/^color\s*:\s*(.+)$/i);
                if (matchColor) {
                    return `Color: ${normalizarNombreColorProducto(matchColor[1])}`;
                }
                return parte;
            });
        return partes.join(" | ");
    };

    let totalUnidades = 0;
    let totalCompra = 0;
    let tieneImagenAdjunta = false;
    const bloquesProductos = [];

    carrito.forEach((producto, indice) => {
        const precioUnitario = Number(producto.precio || 0);
        const cantidad = Number(producto.cantidad || 1);
        const subtotal = precioUnitario * cantidad;
        const nombreProductoLimpio = limpiarEspaciosWhatsApp(producto.nombre || "Producto personalizado");
        const variantesWhatsapp = formatearVariantesWhatsApp(producto.variante);
        const nota = limpiarEspaciosWhatsApp(producto.notaPedido || producto.personalizacion || "");
        const tieneReferencia = Boolean(producto.disenoNombre || producto.referenceImage);
        if (tieneReferencia) tieneImagenAdjunta = true;

        totalUnidades += cantidad;
        totalCompra += subtotal;

        const lineas = [
            `${obtenerNumeroItemWhatsApp(indice)} *${nombreProductoLimpio}* (x${cantidad})`
        ];
        if (variantesWhatsapp) {
            lineas.push(`   🎨 ${variantesWhatsapp}`);
        }
        if (nota) {
            lineas.push(`   ✨ Personalización: ${nota}`);
        }
        if (tieneReferencia) {
            const nombreDisenoLimpio = limpiarEspaciosWhatsApp(producto.disenoNombre);
            lineas.push(`   📎 Referencia adjunta${nombreDisenoLimpio ? `: ${nombreDisenoLimpio}` : ""} (envíala al abrirse el chat de WhatsApp)`);
        }
        const textoPrecioUnitario = cantidad > 1 ? ` (S/ ${precioUnitario.toFixed(2)} c/u)` : "";
        lineas.push(`   💵 Subtotal: S/ ${subtotal.toFixed(2)}${textoPrecioUnitario}`);
        bloquesProductos.push(lineas.join("\n"));
    });
    const detalleProductos = bloquesProductos.join("\n\n");

    const sanitizarImagenEnItemsJson = valor => {
        const texto = String(valor || "").trim();
        if (!texto) return "";
        if (texto.startsWith("data:") && texto.length > 2048) return "";
        return texto;
    };
    const imagenReferencia = String(
        carrito.find(producto => producto.referenceImage)?.referenceImage || ""
    ).trim();
    const items = carrito.map(producto => ({
        productId: String(producto.id ?? ""),
        productName: String(producto.nombre || "Producto personalizado"),
        variant: String(producto.variante || "Estándar"),
        note: String(producto.notaPedido || producto.personalizacion || ""),
        designName: String(producto.disenoNombre || ""),
        referenceImage: sanitizarImagenEnItemsJson(producto.referenceImage),
        quantity: Number(producto.cantidad),
        unitPrice: Number(producto.precio),
        image: sanitizarImagenEnItemsJson(producto.imagen)
    }));
    const checkoutStatusBanner = document.getElementById("checkout-status-banner");
    const etiquetaOriginalBoton = btnFinalizarPedido.innerHTML;
    const apiBaseUrl = String(window.SUBLI_API_URL || "http://localhost:8080/api").replace(/\/+$/, "");

    if (checkoutStatusBanner) {
        checkoutStatusBanner.hidden = true;
        checkoutStatusBanner.className = "checkout-status-banner";
        checkoutStatusBanner.replaceChildren();
    }

    let codigoPedido = "";
    btnFinalizarPedido.disabled = true;
    btnFinalizarPedido.setAttribute("aria-busy", "true");
    btnFinalizarPedido.innerHTML = `<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Registrando pedido...`;

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timeoutId = controller ? window.setTimeout(() => controller.abort(), 15000) : null;

    try {
        const response = await fetch(`${apiBaseUrl}/pedidos`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "Accept": "application/json" },
            signal: controller?.signal,
            body: JSON.stringify({
                clienteNombre: cliente,
                clienteTelefono: telefono,
                itemsJson: JSON.stringify({
                    items,
                    costRecorded: false,
                    deliveryMode: modalidadEntrega,
                    deliveryAddress: direccionEntrega,
                    paymentMethod: medioPago,
                    source: "tienda-web"
                }),
                imagenReferencia,
                total: Number(totalCompra.toFixed(2)),
                costoProduccion: 0,
                adelanto: 0,
                estado: "Pendiente",
                stockDescontado: false
            })
        });
        if (!response.ok) {
            const detalleHttp = await response.text().catch(() => "");
            let mensajeBackend = "";
            try {
                const parsedErr = JSON.parse(detalleHttp);
                mensajeBackend = String(parsedErr?.message || parsedErr?.detail || "").trim();
            } catch {
                mensajeBackend = "";
            }
            console.error("Error HTTP al registrar pedido en el backend:", {
                url: `${apiBaseUrl}/pedidos`,
                status: response.status,
                statusText: response.statusText,
                body: detalleHttp
            });
            const err = new Error(mensajeBackend || `El servidor respondió con estado ${response.status}.`);
            err.status = response.status;
            err.backendMessage = mensajeBackend;
            throw err;
        }
        const savedOrder = await response.json();
        codigoPedido = String(savedOrder?.codigo || "").trim();
        if (!codigoPedido) {
            throw new Error("El servidor no devolvió el código del pedido registrado.");
        }
    } catch (error) {
        console.error("No se pudo registrar el pedido en el servidor.", {
            url: `${apiBaseUrl}/pedidos`,
            name: error?.name,
            status: error?.status,
            message: error?.message,
            error
        });
        const detalleUsuario = error?.name === "AbortError"
            ? "Estamos teniendo una pequeña demora de conexión."
            : error?.backendMessage
                ? error.backendMessage
                : "No pudimos registrar tu pedido en este momento.";
        const mensajeError = `${detalleUsuario} Tus productos siguen en el carrito; verifica tus datos e inténtalo nuevamente.`;
        if (checkoutStatusBanner) {
            checkoutStatusBanner.className = "checkout-status-banner is-warning";
            checkoutStatusBanner.textContent = mensajeError;
            checkoutStatusBanner.hidden = false;
        }
        mostrarToastPedido(mensajeError, "error");
        return;
    } finally {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        btnFinalizarPedido.disabled = false;
        btnFinalizarPedido.removeAttribute("aria-busy");
        btnFinalizarPedido.innerHTML = etiquetaOriginalBoton;
    }

    // Limpieza automática del carrito tras registro exitoso (HTTP 200/201)
    carrito.splice(0, carrito.length);
    actualizarContadorCarrito();
    try {
        localStorage.removeItem(CLAVE_CARRITO);
    } catch (storageError) {
        console.warn("No se pudo limpiar el carrito en localStorage.", storageError);
    }
    mostrarCarrito();

    let mensajeWhatsapp = "¡Hola *Subli-Inca*! 👋✨ Quiero confirmar mi pedido:\n\n";
    mensajeWhatsapp += `🧾 *Pedido:* #${codigoPedido}\n`;
    mensajeWhatsapp += `👤 *Cliente:* ${limpiarEspaciosWhatsApp(cliente)}\n`;
    mensajeWhatsapp += `📱 *Teléfono:* ${limpiarEspaciosWhatsApp(telefono)}\n`;
    mensajeWhatsapp += `🚚 *Entrega:* ${limpiarEspaciosWhatsApp(modalidadEntrega)}\n`;
    if (direccionEntrega) mensajeWhatsapp += `📍 *Dirección / Agencia:* ${limpiarEspaciosWhatsApp(direccionEntrega)}\n`;
    mensajeWhatsapp += `💳 *Medio de pago:* ${limpiarEspaciosWhatsApp(medioPago)}\n\n`;
    mensajeWhatsapp += "🛍️ *DETALLE DEL PEDIDO*\n";
    mensajeWhatsapp += `${detalleProductos}\n\n`;
    mensajeWhatsapp += "━━━━━━━━━━━━━━━━\n";
    mensajeWhatsapp += `📦 *Total de unidades:* ${totalUnidades}\n`;
    mensajeWhatsapp += `💰 *Total a pagar: S/ ${totalCompra.toFixed(2)}*\n\n`;
    if (tieneImagenAdjunta) {
        mensajeWhatsapp += "📎 _Adjuntaré mi imagen de referencia en este chat._\n";
    }
    mensajeWhatsapp += "Quedo atento(a) para coordinar el diseño y el pago. ¡Gracias! 🙌";

    cerrarPanelCarrito();
    mostrarToastPedido(`¡Pedido #${codigoPedido} registrado! Redirigiendo a WhatsApp...`, "success");
    abrirWhatsAppDirecto(mensajeWhatsapp);

});

// =====================================================
// ENRUTAMIENTO ROUND-ROBIN DE WHATSAPP (50/50 SIN FRICCIÓN)
// =====================================================

const CLAVE_INDICE_WHATSAPP_RR = "subli_inca_wa_rr_index";

function obtenerAsesoresWhatsApp() {
    if (typeof window.getSubliWhatsAppAdvisors === "function") {
        return window.getSubliWhatsAppAdvisors();
    }
    if (Array.isArray(window.SUBLI_WHATSAPP_ADVISORS) && window.SUBLI_WHATSAPP_ADVISORS.length) {
        return window.SUBLI_WHATSAPP_ADVISORS;
    }
    return [
        { id: "advisor1", name: "Vanessa", number: "51912689377", activo: true },
        { id: "advisor2", name: "Joaquín", number: "51978323792", activo: true }
    ];
}

function seleccionarSiguienteAsesorWhatsApp() {
    const asesores = obtenerAsesoresWhatsApp();
    const activos = asesores.filter(asesor =>
        asesor?.activo === true && String(asesor.number || "").replace(/\D/g, "").length >= 9
    );

    if (activos.length === 1) return activos[0];

    const lista = activos.length > 1
        ? activos
        : asesores.filter(asesor => String(asesor?.number || "").replace(/\D/g, "").length >= 9);

    if (!lista.length) {
        return { name: "Vanessa", number: window.SUBLI_WHATSAPP_NUMBER || "51912689377", activo: true };
    }
    if (lista.length === 1) return lista[0];

    let indiceActual = 0;
    try {
        const guardado = Number.parseInt(localStorage.getItem(CLAVE_INDICE_WHATSAPP_RR) || "0", 10);
        if (Number.isFinite(guardado) && guardado >= 0) indiceActual = guardado % lista.length;
        localStorage.setItem(CLAVE_INDICE_WHATSAPP_RR, String((indiceActual + 1) % lista.length));
    } catch (error) {
        console.warn("No se pudo actualizar el turno de WhatsApp en localStorage.", error);
    }

    return lista[indiceActual];
}

function abrirWhatsAppDirecto(mensaje = "") {
    const asesor = seleccionarSiguienteAsesorWhatsApp();
    const numero = String(asesor?.number || window.SUBLI_WHATSAPP_NUMBER || "51912689377").replace(/\D/g, "");
    const texto = typeof mensaje === "string" ? mensaje.trim() : "";
    const url = texto
        ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`
        : `https://wa.me/${numero}`;
    const esMovil = window.matchMedia?.("(max-width: 768px)").matches;
    if (esMovil) {
        window.location.assign(url);
        return { asesor, url, opened: true };
    }
    const ventana = window.open(url, "_blank", "noopener,noreferrer");
    if (!ventana) {
        window.location.assign(url);
    }
    return { asesor, url, opened: true };
}

function sincronizarConfiguracionTallerEnTienda() {
    try {
        const raw = JSON.parse(localStorage.getItem("subli_inca_settings") || "{}");
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
        const businessName = String(raw.businessName || "").trim();
        if (businessName) {
            document.querySelectorAll("[data-store-brand-name]").forEach(el => {
                el.textContent = businessName;
            });
        }
        const businessAddress = String(raw.businessAddress || "").trim();
        if (businessAddress) {
            const footerMode = document.querySelector(".footer-mode span");
            if (footerMode) footerMode.textContent = businessAddress;
        }
    } catch (error) {
        console.warn("No se pudo sincronizar la configuración del taller en la tienda.", error);
    }
}

sincronizarConfiguracionTallerEnTienda();
window.addEventListener("storage", event => {
    if (event.key === "subli_inca_settings") {
        sincronizarConfiguracionTallerEnTienda();
    }
});

document.addEventListener("click", event => {
    const disparador = event.target.closest?.("[data-whatsapp-trigger], a[data-whatsapp-link]");
    if (!disparador) return;
    event.preventDefault();
    let mensaje = disparador.dataset.whatsappMessage || "";
    if (!mensaje && disparador.tagName === "A" && disparador.href) {
        try {
            const parsed = new URL(disparador.href, window.location.href);
            mensaje = parsed.searchParams.get("text") || "";
        } catch {
            mensaje = "";
        }
    }
    abrirWhatsAppDirecto(mensaje);
});

(() => {
    const btnCustomOrder = document.getElementById("custom-order-whatsapp-btn");
    if (!btnCustomOrder) return;
    const mensaje = btnCustomOrder.dataset.whatsappMessage || "Hola SUBLI-INCA, quisiera cotizar un producto personalizado con mi propio diseño.";
    const numero = typeof obtenerNumeroWhatsAppActivo === "function"
        ? obtenerNumeroWhatsAppActivo()
        : String(window.SUBLI_WHATSAPP_NUMBER || "51912689377").replace(/\D/g, "");
    if (numero) {
        btnCustomOrder.href = `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
    }
})();

// =====================================================
// PARTÍCULAS DORADAS ANIMADAS EN EL HERO ("POLVO DE ORO")
// =====================================================

(function initHeroGoldParticles() {
    const canvas = document.getElementById("hero-gold-particles");
    const hero = canvas?.closest(".hero");
    if (!canvas || !hero) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motionQuery.matches) return;

    const PALETTE = [
        { core: "#FDE68A", mid: "rgba(251, 191, 36, 0.58)", outer: "rgba(245, 158, 11, 0)" },
        { core: "#FBBF24", mid: "rgba(251, 191, 36, 0.52)", outer: "rgba(245, 158, 11, 0)" },
        { core: "#F59E0B", mid: "rgba(245, 158, 11, 0.48)", outer: "rgba(245, 158, 11, 0)" }
    ];

    function crearSpriteDorado(color, soft) {
        const dim = 32;
        const offscreen = document.createElement("canvas");
        offscreen.width = dim;
        offscreen.height = dim;
        const octx = offscreen.getContext("2d");
        if (!octx) return offscreen;

        const half = dim / 2;
        const grad = octx.createRadialGradient(half, half, 0, half, half, half);
        if (soft) {
            grad.addColorStop(0, color.core);
            grad.addColorStop(0.28, color.mid);
            grad.addColorStop(0.62, "rgba(251, 191, 36, 0.14)");
            grad.addColorStop(1, color.outer);
        } else {
            grad.addColorStop(0, "#FFFBEB");
            grad.addColorStop(0.32, color.core);
            grad.addColorStop(0.55, color.mid);
            grad.addColorStop(1, color.outer);
        }
        octx.fillStyle = grad;
        octx.fillRect(0, 0, dim, dim);
        return offscreen;
    }

    const softSprites = PALETTE.map(color => crearSpriteDorado(color, true));
    const crispSprites = PALETTE.map(color => crearSpriteDorado(color, false));

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles = [];
    let rafId = 0;
    let lastTime = 0;
    let elapsed = 0;
    let isHeroVisible = true;
    let isTabVisible = !document.hidden;
    let reducedMotion = motionQuery.matches;

    function randomBetween(min, max) {
        return min + Math.random() * (max - min);
    }

    function crearParticula(initialSpread) {
        const size = randomBetween(2, 6);
        const soft = Math.random() < 0.65;
        const sprites = soft ? softSprites : crispSprites;
        const sprite = sprites[Math.floor(Math.random() * sprites.length)];
        const drawSize = soft ? size * 3.4 : size * 2.1;
        return {
            baseX: Math.random() * width,
            y: initialSpread ? Math.random() * height : -drawSize,
            size,
            drawSize,
            vy: randomBetween(10, 26),
            swayAmp: randomBetween(8, 24),
            swayFreq: randomBetween(0.35, 0.95),
            swayPhase: Math.random() * Math.PI * 2,
            twinkleFreq: randomBetween(0.85, 2.2),
            twinklePhase: Math.random() * Math.PI * 2,
            minAlpha: randomBetween(0.25, 0.42),
            maxAlpha: randomBetween(0.75, 0.95),
            sprite
        };
    }

    function ajustarTamano() {
        const nextWidth = hero.clientWidth;
        const nextHeight = hero.clientHeight;
        if (!nextWidth || !nextHeight) return;

        const prevWidth = width || nextWidth;
        const prevHeight = height || nextHeight;
        width = nextWidth;
        height = nextHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const targetCount = width < 640 ? 36 : 46;
        if (particles.length === 0) {
            particles = Array.from({ length: targetCount }, () => crearParticula(true));
        } else {
            const scaleX = width / prevWidth;
            const scaleY = height / prevHeight;
            particles.forEach(p => {
                p.baseX *= scaleX;
                p.y *= scaleY;
            });
            while (particles.length < targetCount) particles.push(crearParticula(true));
            if (particles.length > targetCount) particles.length = targetCount;
        }
    }

    function detenerAnimacion() {
        if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
        }
        lastTime = 0;
    }

    function renderFrame(now) {
        if (!isHeroVisible || !isTabVisible || reducedMotion) {
            detenerAnimacion();
            return;
        }

        if (!lastTime) lastTime = now;
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;
        elapsed += dt;

        ctx.clearRect(0, 0, width, height);
        ctx.globalCompositeOperation = "lighter";

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            p.y += p.vy * dt;

            if (p.y - p.drawSize > height) {
                p.y = -p.drawSize;
                p.baseX = Math.random() * width;
            }

            const x = p.baseX + Math.sin(elapsed * p.swayFreq + p.swayPhase) * p.swayAmp;
            const twinkle = 0.5 + 0.5 * Math.sin(elapsed * p.twinkleFreq + p.twinklePhase);
            const alpha = p.minAlpha + (p.maxAlpha - p.minAlpha) * twinkle;

            ctx.globalAlpha = alpha;
            const half = p.drawSize * 0.5;
            ctx.drawImage(p.sprite, x - half, p.y - half, p.drawSize, p.drawSize);
        }

        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
        rafId = window.requestAnimationFrame(renderFrame);
    }

    function actualizarEstadoAnimacion() {
        if (isHeroVisible && isTabVisible && !reducedMotion && !document.body.classList.contains("qv-open")) {
            if (!rafId) {
                lastTime = 0;
                rafId = window.requestAnimationFrame(renderFrame);
            }
        } else {
            detenerAnimacion();
        }
    }
    window.addEventListener("subli:qv-change", actualizarEstadoAnimacion);

    ajustarTamano();

    if ("ResizeObserver" in window) {
        const resizeObserver = new ResizeObserver(() => {
            if (document.activeElement && (document.activeElement.id === "mobileSearchInput" || document.activeElement.id === "buscador")) return;
            ajustarTamano();
        });
        resizeObserver.observe(hero);
    } else {
        window.addEventListener("resize", () => {
            if (document.activeElement && (document.activeElement.id === "mobileSearchInput" || document.activeElement.id === "buscador")) return;
            ajustarTamano();
        }, { passive: true });
    }

    if ("IntersectionObserver" in window) {
        const visibilityObserver = new IntersectionObserver(entries => {
            isHeroVisible = entries.some(entry => entry.isIntersecting);
            actualizarEstadoAnimacion();
        }, { threshold: 0 });
        visibilityObserver.observe(hero);
    }

    document.addEventListener("visibilitychange", () => {
        isTabVisible = !document.hidden;
        actualizarEstadoAnimacion();
    });

    const handleMotionChange = event => {
        reducedMotion = event.matches;
        if (reducedMotion) {
            detenerAnimacion();
            ctx.clearRect(0, 0, width, height);
        } else {
            actualizarEstadoAnimacion();
        }
    };
    if (typeof motionQuery.addEventListener === "function") {
        motionQuery.addEventListener("change", handleMotionChange);
    } else if (typeof motionQuery.addListener === "function") {
        motionQuery.addListener(handleMotionChange);
    }

    actualizarEstadoAnimacion();
})();

/* ==========================================================================
   Animaciones repetibles GPU (Beneficios 2x2 y Banner inferior)
   Usa IntersectionObserver (0 scroll listeners, 0 setInterval, 0 MutationObserver)
   ========================================================================== */
(function initRevealSections() {
    const benefitStrip = document.querySelector(".benefit-strip");
    const textileBanner = document.querySelector(".textile-banner");
    const targets = [];

    if (benefitStrip) {
        benefitStrip.classList.add("reveal-benefits");
        targets.push(benefitStrip);
    }
    if (textileBanner) {
        textileBanner.classList.add("reveal-banner");
        targets.push(textileBanner);
    }
    if (targets.length === 0) return;

    const revealAll = () => {
        targets.forEach(el => el.classList.add("is-visible"));
    };

    const prefersReducedMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
        revealAll();
        return;
    }

    if (!("IntersectionObserver" in window)) {
        const triggerFallback = () => {
            window.setTimeout(revealAll, 120);
        };
        if (document.readyState === "complete") {
            triggerFallback();
        } else {
            window.addEventListener("load", triggerFallback, { once: true });
        }
        return;
    }

    const observer = new IntersectionObserver(
        entries => {
            if (document.body.classList.contains("qv-open")) return;
            for (const entry of entries) {
                if (entry.isIntersecting && entry.intersectionRatio >= 0.32) {
                    entry.target.classList.add("is-visible");
                } else if (!entry.isIntersecting && entry.intersectionRatio === 0) {
                    entry.target.classList.remove("is-visible");
                }
            }
        },
        { threshold: [0, 0.32] }
    );

    targets.forEach(target => observer.observe(target));
})();

/* ==========================================================================
   Abrir #catalogo-completo y hacer scroll suave desde "Elegir producto →"
   ========================================================================== */
(function initBannerCatalogOpen() {
    const bannerCatalogLink = document.querySelector('.textile-banner a[href="#catalogo-completo"]');
    if (!bannerCatalogLink) return;

    bannerCatalogLink.addEventListener("click", event => {
        const catalogo = document.getElementById("catalogo-completo");
        if (!catalogo) return;

        event.preventDefault();
        mostrarCatalogoGeneralPaginado();

        window.requestAnimationFrame(() => {
            const header = document.querySelector("header.site-header");
            const headerHeight = header ? header.getBoundingClientRect().height : 96;
            const targetTop = Math.max(
                0,
                catalogo.getBoundingClientRect().top + window.scrollY - headerHeight
            );
            window.scrollTo({ top: targetTop, behavior: "smooth" });
        });
    });
})();

/* ==========================================================================
   Modal de información legal (Términos, Privacidad y Libro de Reclamaciones)
   ========================================================================== */
(function initLegalModals() {
    const legalModal = document.getElementById("legal-modal");
    const legalTitle = document.getElementById("legal-modal-title");
    const legalEyebrow = document.getElementById("legal-modal-eyebrow");
    const legalBody = document.getElementById("legal-modal-body");
    const legalClose = document.getElementById("legal-modal-close");
    const legalAccept = document.getElementById("legal-modal-accept");
    if (!legalModal || !legalTitle || !legalBody) return;

    const LEGAL_CONTENT = {
        terminos: {
            eyebrow: "INFORMACIÓN LEGAL • SUBLI-INCA",
            title: "Términos y Condiciones",
            html: `
                <p class="legal-updated">Última actualización: Diciembre 2026</p>
                <p class="legal-intro">Al realizar un pedido en Subli-Inca, aceptas los siguientes términos y condiciones:</p>
                <h3>1. Productos Personalizados</h3>
                <ul>
                    <li>Todos nuestros artículos (polos, poleras, tazas, tomatodos, cojines, gorros y boxes) se elaboran bajo pedido y de acuerdo con el diseño, nombre o imagen que el cliente apruebe.</li>
                    <li>Antes de sublimar o estampar, enviamos una vista previa/referencia cuando corresponde. Es responsabilidad del cliente revisar la ortografía de los nombres, fechas, tallas y colores solicitados antes de confirmar.</li>
                    <li>Los tonos y colores del producto final pueden presentar ligeras variaciones respecto a lo que se ve en la pantalla de un celular o computadora.</li>
                </ul>
                <h3>2. Precios y Pagos</h3>
                <ul>
                    <li>Los precios mostrados en el catálogo están expresados en Soles (S/).</li>
                    <li>Para iniciar la producción de un pedido personalizado se requiere el pago previo (o adelanto acordado) mediante los medios habilitados (Yape, Plin o transferencia bancaria).</li>
                </ul>
                <h3>3. Tiempos de Producción y Envíos</h3>
                <ul>
                    <li>El tiempo de elaboración es de aproximadamente 2 a 4 días hábiles tras confirmar el pago y el diseño. En temporadas altas (como Navidad o Año Nuevo) este plazo puede variar y se informará oportunamente.</li>
                    <li>Realizamos envíos a todo Lima Metropolitana y provincias a través de courier, agencia o motorizado. El costo de envío se coordina según destino y se informa antes de cerrar la compra.</li>
                </ul>
                <h3>4. Cambios, Devoluciones y Garantía</h3>
                <ul>
                    <li>Al tratarse de productos 100% personalizados, no se aceptan cambios ni devoluciones por arrepentimiento, error de talla elegida por el cliente o errores de texto previamente aprobados.</li>
                    <li>Sí realizamos reposición o cambio sin costo adicional si el producto llega dañado durante el envío o si presenta un error de fabricación atribuible a Subli-Inca. El cliente debe reportarlo dentro de las 48 horas de recibido el pedido, adjuntando fotos o video.</li>
                </ul>
                <h3>5. Contacto</h3>
                <ul>
                    <li>Para dudas o seguimiento de pedidos, escríbenos al WhatsApp <a href="https://wa.me/51912689377" target="_blank" rel="noopener noreferrer">912689377</a> o al correo <a href="mailto:subli.inca@gmail.com">subli.inca@gmail.com</a>.</li>
                </ul>
            `
        },
        privacidad: {
            eyebrow: "PROTECCIÓN DE DATOS • SUBLI-INCA",
            title: "Política de Privacidad",
            html: `
                <p class="legal-updated">Última actualización: Diciembre 2026</p>
                <p class="legal-intro">En Subli-Inca respetamos tu privacidad y protegemos los datos personales que nos brindas al navegar o realizar un pedido.</p>
                <h3>1. ¿Qué datos recopilamos?</h3>
                <ul>
                    <li>Cuando haces un pedido o nos contactas, podemos solicitar tu nombre, número de teléfono/WhatsApp, correo electrónico, dirección de entrega y los archivos/textos que deseas incluir en tu diseño personalizado.</li>
                </ul>
                <h3>2. ¿Para qué usamos tus datos?</h3>
                <ul>
                    <li>Elaborar tu producto personalizado y coordinar la aprobación del diseño.</li>
                    <li>Procesar tu pago y gestionar el envío a tu domicilio o agencia.</li>
                    <li>Atender consultas, reclamos o garantías relacionados con tu compra.</li>
                    <li>No vendemos, alquilamos ni compartimos tu información personal con terceros con fines publicitarios. Solo compartimos los datos mínimos necesarios con el servicio de entrega para que tu pedido llegue correctamente.</li>
                </ul>
                <h3>3. Almacenamiento local y cookies</h3>
                <ul>
                    <li>Nuestro sitio web utiliza almacenamiento técnico del navegador únicamente para que el catálogo, el carrito de compras y tus favoritos funcionen correctamente. Actualmente no utilizamos cookies de publicidad ni de rastreo de terceros.</li>
                </ul>
                <h3>4. Tus derechos sobre tus datos</h3>
                <ul>
                    <li>En cualquier momento puedes solicitar acceder, corregir o eliminar tus datos personales escribiendo a <a href="mailto:subli.inca@gmail.com">subli.inca@gmail.com</a> o a nuestro WhatsApp <a href="https://wa.me/51912689377" target="_blank" rel="noopener noreferrer">912689377</a>.</li>
                </ul>
            `
        },
        reclamaciones: {
            eyebrow: "LIBRO DE RECLAMACIONES VIRTUAL • INDECOPI",
            title: "Libro de Reclamaciones",
            hideFooterAccept: true,
            html: `
                <!-- TODO(formalización): Agregar RUC y dirección fiscal en este bloque cuando se formalice -->
                <div class="reclamacion-provider-box">
                    <strong>Proveedor:</strong> Subli-Inca • Lima, Perú<br>
                    <strong>Correo:</strong> <a href="mailto:subli.inca@gmail.com">subli.inca@gmail.com</a> &nbsp;|&nbsp;
                    <strong>WhatsApp:</strong> <a href="https://wa.me/51912689377" target="_blank" rel="noopener noreferrer">912689377</a>
                </div>
                <form class="reclamacion-form" id="form-libro-reclamaciones" novalidate>
                    <fieldset class="reclamacion-fieldset">
                        <legend>1. Datos del consumidor</legend>
                        <div class="reclamacion-field">
                            <label for="rec-nombre">Nombre completo *</label>
                            <input type="text" id="rec-nombre" name="nombreCompleto" required maxlength="160" placeholder="Nombres y apellidos">
                        </div>
                        <div class="reclamacion-grid-2">
                            <div class="reclamacion-field">
                                <label for="rec-tipo-doc">Tipo de documento *</label>
                                <select id="rec-tipo-doc" name="tipoDocumento" required>
                                    <option value="DNI">DNI</option>
                                    <option value="CE">Carné de Extranjería (CE)</option>
                                </select>
                            </div>
                            <div class="reclamacion-field">
                                <label for="rec-num-doc">Número de documento *</label>
                                <input type="text" id="rec-num-doc" name="numeroDocumento" required maxlength="30" placeholder="Ej. 71234567">
                            </div>
                        </div>
                        <div class="reclamacion-field">
                            <label for="rec-direccion">Domicilio / Dirección *</label>
                            <input type="text" id="rec-direccion" name="direccion" required maxlength="250" placeholder="Dirección, distrito y ciudad">
                        </div>
                        <div class="reclamacion-grid-2">
                            <div class="reclamacion-field">
                                <label for="rec-telefono">Teléfono *</label>
                                <input type="tel" id="rec-telefono" name="telefono" required maxlength="30" placeholder="Ej. 912689377">
                            </div>
                            <div class="reclamacion-field">
                                <label for="rec-correo">Correo electrónico *</label>
                                <input type="email" id="rec-correo" name="correo" required maxlength="160" placeholder="tu@correo.com">
                            </div>
                        </div>
                        <label class="reclamacion-checkbox-row" for="rec-menor-edad">
                            <input type="checkbox" id="rec-menor-edad" name="esMenorEdad">
                            <span>¿El reclamante es menor de edad?</span>
                        </label>
                        <div class="reclamacion-field" id="rec-apoderado-wrap" hidden>
                            <label for="rec-apoderado">Nombre del padre, madre o apoderado *</label>
                            <input type="text" id="rec-apoderado" name="apoderado" maxlength="160" placeholder="Nombres y apellidos del padre, madre o apoderado">
                        </div>
                    </fieldset>

                    <fieldset class="reclamacion-fieldset">
                        <legend>2. Identificación del bien contratado</legend>
                        <div class="reclamacion-grid-2">
                            <div class="reclamacion-field">
                                <label>Tipo de bien *</label>
                                <div class="reclamacion-radio-group">
                                    <label class="reclamacion-radio-option"><input type="radio" name="tipoBien" value="PRODUCTO" checked> Producto</label>
                                    <label class="reclamacion-radio-option"><input type="radio" name="tipoBien" value="SERVICIO"> Servicio</label>
                                </div>
                            </div>
                            <div class="reclamacion-field">
                                <label for="rec-monto">Monto reclamado (S/) <small>(opcional)</small></label>
                                <input type="number" id="rec-monto" name="montoReclamado" min="0" step="0.01" placeholder="Ej. 45.00">
                            </div>
                        </div>
                        <div class="reclamacion-field">
                            <label for="rec-descripcion">Descripción del producto o servicio *</label>
                            <input type="text" id="rec-descripcion" name="descripcionBien" required maxlength="300" placeholder="Ej. Tomatodo escolar 600 ml personalizado">
                        </div>
                    </fieldset>

                    <fieldset class="reclamacion-fieldset">
                        <legend>3. Detalle de la reclamación y pedido</legend>
                        <div class="reclamacion-field">
                            <label>Tipo de registro *</label>
                            <div class="reclamacion-radio-group">
                                <label class="reclamacion-radio-option"><input type="radio" name="tipoRegistro" value="RECLAMO" checked> Reclamo</label>
                                <label class="reclamacion-radio-option"><input type="radio" name="tipoRegistro" value="QUEJA"> Queja</label>
                            </div>
                        </div>
                        <div class="reclamacion-field">
                            <label for="rec-detalle">Detalle del reclamo o queja *</label>
                            <textarea id="rec-detalle" name="detalle" required rows="3" placeholder="Describe lo ocurrido con el mayor detalle posible"></textarea>
                        </div>
                        <div class="reclamacion-field">
                            <label for="rec-pedido">Pedido del consumidor *</label>
                            <textarea id="rec-pedido" name="pedidoConsumidor" required rows="2" placeholder="Indica la solución que solicitas (ej. reposición, devolución, atención)"></textarea>
                        </div>
                    </fieldset>

                    <div class="reclamacion-error" id="reclamacion-form-error" hidden></div>
                    <button type="submit" class="button button-gold reclamacion-submit-btn" id="btn-enviar-reclamacion">
                        <i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Registrar hoja de reclamación
                    </button>

                    <div class="reclamacion-legal-footnotes">
                        <p><strong>Reclamo:</strong> Disconformidad relacionada a los productos o servicios.</p>
                        <p><strong>Queja:</strong> Disconformidad no relacionada a los productos o servicios; o, malestar o descontento respecto a la atención al público.</p>
                        <p>* La formulación del reclamo no impide acudir a otras vías de solución de controversias ni es requisito previo para interponer una denuncia ante INDECOPI.</p>
                        <p>* El proveedor debe dar respuesta al reclamo o queja en un plazo no mayor de quince (15) días hábiles, mediante comunicación escrita (correo electrónico o carta). Este plazo es improrrogable.</p>
                    </div>
                </form>
            `
        }
    };

    const legalFooter = legalModal.querySelector(".legal-modal-footer");
    const legalPrintBtn = document.getElementById("legal-modal-print");
    let triggerElement = null;

    legalPrintBtn?.addEventListener("click", () => {
        window.print();
    });

    function formatearFechaConstancia(fechaIso) {
        if (!fechaIso) return new Date().toLocaleString("es-PE");
        const parsed = new Date(fechaIso);
        if (Number.isNaN(parsed.getTime())) return String(fechaIso);
        return parsed.toLocaleString("es-PE", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function mostrarConstanciaReclamacion(registro) {
        const codigo = window.escapeHTML(registro?.codigo || "HR-REGISTRADA");
        const fecha = window.escapeHTML(formatearFechaConstancia(registro?.fechaRegistro));
        const nombre = window.escapeHTML(registro?.nombreCompleto || "");
        const apoderado = window.escapeHTML(registro?.apoderado || "");
        const doc = window.escapeHTML(`${registro?.tipoDocumento || ""} ${registro?.numeroDocumento || ""}`.trim());
        const tipo = window.escapeHTML(registro?.tipoRegistro || "RECLAMO");
        const bien = window.escapeHTML(registro?.descripcionBien || "");

        legalBody.innerHTML = `
            <div class="reclamacion-receipt">
                <div class="reclamacion-receipt-icon" aria-hidden="true"><i class="fa-solid fa-circle-check"></i></div>
                <div>
                    <h3 style="margin:0 0 6px;font-size:18px;color:#FFFBEB;">Hoja de Reclamación registrada</h3>
                    <p style="margin:0;font-size:13px;color:rgba(243,237,227,0.82);">Guarda tu código correlativo como constancia de registro.</p>
                </div>
                <div class="reclamacion-receipt-code">
                    <span id="rec-codigo-texto">${codigo}</span>
                    <button type="button" class="reclamacion-copy-btn" id="btn-copiar-codigo-rec">Copiar</button>
                </div>
                <div class="reclamacion-receipt-summary">
                    <p><strong>Proveedor:</strong> Subli-Inca • Lima, Perú (subli.inca@gmail.com | 912689377)</p>
                    <p><strong>Fecha y hora:</strong> ${fecha}</p>
                    <p><strong>Consumidor:</strong> ${nombre} (${doc})</p>
                    ${apoderado ? `<p><strong>Padre, madre o apoderado:</strong> ${apoderado}</p>` : ""}
                    <p><strong>Tipo:</strong> ${tipo}</p>
                    <p><strong>Bien contratado:</strong> ${bien}</p>
                    <p><strong>Estado:</strong> PENDIENTE</p>
                </div>
                <div class="reclamacion-legal-notice">
                    <i class="fa-regular fa-clock" aria-hidden="true"></i>
                    El proveedor debe dar respuesta al reclamo o queja en un plazo no mayor de <strong>quince (15) días hábiles</strong>, mediante comunicación escrita (correo electrónico o carta). Este plazo es improrrogable.
                </div>
            </div>
        `;
        if (legalPrintBtn) legalPrintBtn.hidden = false;
        if (legalFooter) legalFooter.hidden = false;
        legalBody.scrollTop = 0;

        const btnCopiar = legalBody.querySelector("#btn-copiar-codigo-rec");
        btnCopiar?.addEventListener("click", () => {
            navigator.clipboard?.writeText(registro?.codigo || "").then(() => {
                btnCopiar.textContent = "Copiado ✓";
                window.setTimeout(() => { btnCopiar.textContent = "Copiar"; }, 1800);
            }).catch(() => {});
        });
    }

    function conectarFormularioReclamacion() {
        const form = legalBody.querySelector("#form-libro-reclamaciones");
        const errorBox = legalBody.querySelector("#reclamacion-form-error");
        const submitBtn = legalBody.querySelector("#btn-enviar-reclamacion");
        const menorCheckbox = legalBody.querySelector("#rec-menor-edad");
        const apoderadoWrap = legalBody.querySelector("#rec-apoderado-wrap");
        const apoderadoInput = legalBody.querySelector("#rec-apoderado");
        if (!form) return;

        menorCheckbox?.addEventListener("change", () => {
            const esMenor = Boolean(menorCheckbox.checked);
            if (apoderadoWrap) apoderadoWrap.hidden = !esMenor;
            if (apoderadoInput) {
                apoderadoInput.required = esMenor;
                if (!esMenor) apoderadoInput.value = "";
            }
        });

        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (errorBox) {
                errorBox.hidden = true;
                errorBox.textContent = "";
            }

            const fd = new FormData(form);
            const esMenor = Boolean(menorCheckbox?.checked);
            const apoderado = esMenor ? String(fd.get("apoderado") || "").trim() : "";
            const montoRaw = String(fd.get("montoReclamado") || "").trim();
            const payload = {
                nombreCompleto: String(fd.get("nombreCompleto") || "").trim(),
                apoderado: apoderado || null,
                tipoDocumento: String(fd.get("tipoDocumento") || "DNI").trim(),
                numeroDocumento: String(fd.get("numeroDocumento") || "").trim(),
                telefono: String(fd.get("telefono") || "").trim(),
                correo: String(fd.get("correo") || "").trim(),
                direccion: String(fd.get("direccion") || "").trim(),
                tipoBien: String(fd.get("tipoBien") || "PRODUCTO").trim(),
                montoReclamado: montoRaw !== "" ? Number(montoRaw) : null,
                descripcionBien: String(fd.get("descripcionBien") || "").trim(),
                tipoRegistro: String(fd.get("tipoRegistro") || "RECLAMO").trim(),
                detalle: String(fd.get("detalle") || "").trim(),
                pedidoConsumidor: String(fd.get("pedidoConsumidor") || "").trim()
            };

            if (!payload.nombreCompleto || !payload.numeroDocumento || !payload.telefono || !payload.correo || !payload.direccion || !payload.descripcionBien || !payload.detalle || !payload.pedidoConsumidor) {
                if (errorBox) {
                    errorBox.textContent = "Por favor completa todos los campos obligatorios (*).";
                    errorBox.hidden = false;
                }
                return;
            }
            if (esMenor && !apoderado) {
                if (errorBox) {
                    errorBox.textContent = "Ingresa el nombre del padre, madre o apoderado.";
                    errorBox.hidden = false;
                }
                return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.correo)) {
                if (errorBox) {
                    errorBox.textContent = "Ingresa un correo electrónico válido.";
                    errorBox.hidden = false;
                }
                return;
            }
            if (payload.montoReclamado !== null && (!Number.isFinite(payload.montoReclamado) || payload.montoReclamado < 0)) {
                if (errorBox) {
                    errorBox.textContent = "El monto reclamado debe ser un número válido mayor o igual a 0.";
                    errorBox.hidden = false;
                }
                return;
            }

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Registrando...';
            }

            try {
                const res = await fetch(`${window.SUBLI_API_URL}/reclamaciones`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload)
                });
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    throw new Error(data?.message || data?.error || "No se pudo registrar la hoja de reclamación. Intenta nuevamente.");
                }
                mostrarConstanciaReclamacion(data);
            } catch (err) {
                if (errorBox) {
                    errorBox.textContent = err?.message || "Estamos teniendo una pequeña demora de conexión. Por favor, intenta nuevamente en unos segundos.";
                    errorBox.hidden = false;
                }
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Registrar hoja de reclamación';
                }
            }
        });
    }

    function abrirModalLegal(clave, origen) {
        const doc = LEGAL_CONTENT[clave];
        if (!doc) return;
        triggerElement = origen || null;
        if (legalEyebrow) legalEyebrow.textContent = doc.eyebrow;
        legalTitle.textContent = doc.title;
        legalBody.innerHTML = doc.html;
        if (legalPrintBtn) legalPrintBtn.hidden = true;
        if (legalFooter) legalFooter.hidden = Boolean(doc.hideFooterAccept);
        if (clave === "reclamaciones") {
            conectarFormularioReclamacion();
        }
        legalBody.scrollTop = 0;
        legalModal.classList.add("is-open");
        legalModal.setAttribute("aria-hidden", "false");
        document.documentElement.classList.add("legal-modal-open");
        document.body.classList.add("legal-modal-open");
        document.documentElement.style.overflow = "hidden";
        document.body.style.overflow = "hidden";
        legalClose?.focus({ preventScroll: true });
    }

    function cerrarModalLegal() {
        if (!legalModal.classList.contains("is-open")) return;
        legalModal.classList.remove("is-open");
        legalModal.setAttribute("aria-hidden", "true");
        document.documentElement.classList.remove("legal-modal-open");
        document.body.classList.remove("legal-modal-open");
        document.documentElement.style.overflow = "";
        document.body.style.overflow = "";
        triggerElement?.focus?.({ preventScroll: true });
        triggerElement = null;
    }

    document.querySelectorAll("[data-legal-modal]").forEach(btn => {
        btn.addEventListener("click", event => {
            event.preventDefault();
            abrirModalLegal(btn.dataset.legalModal, btn);
        });
    });

    legalClose?.addEventListener("click", cerrarModalLegal);
    legalAccept?.addEventListener("click", cerrarModalLegal);
    legalModal.addEventListener("click", event => {
        if (event.target === legalModal) cerrarModalLegal();
    });
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && legalModal.classList.contains("is-open")) {
            cerrarModalLegal();
        }
    });
})();
