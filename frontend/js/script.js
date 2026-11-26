const contenedorProductos = document.getElementById("productos-container");
const catalogoContainer = document.getElementById("catalogo-container");
let productosDisponibles = [];
let productosCatalogoCargado = false;
let productosCatalogoError = false;
const AVISO_API_NO_DISPONIBLE = "No se pudo conectar con SUBLI-INCA. Inicia Spring Boot en http://localhost:8080 y abre el frontend con Live Server en http://localhost:5500 (no con file://); verifica también el origen permitido por CORS.";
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
    const rutaImagen = valorImagen.trim();
    try {
        if (/^https?:\/\//i.test(rutaImagen) || /^data:image\//i.test(rutaImagen)) {
            return rutaImagen;
        }

        // El backend guarda las subidas por nombre en frontend/assets; las rutas /uploads
        // se sirven desde el backend cuando la API devuelve ese formato.
        if (/^\/?uploads?\//i.test(rutaImagen)) {
            return new URL(rutaImagen, `${baseBackend}/`).href;
        }
        if (/^\/?assets\//i.test(rutaImagen) || !rutaImagen.includes("/")) {
            const rutaNormalizada = rutaImagen.replace(/^\/+/, "");
            const rutaFrontend = /^assets\//i.test(rutaNormalizada)
                ? rutaNormalizada
                : `assets/${rutaNormalizada}`;
            return new URL(rutaFrontend, window.location.href).href;
        }
        return new URL(rutaImagen, `${baseBackend}/`).href;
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

function mostrarSkeletons(contenedor, cantidad = 3) {
    if (!contenedor) return;
    contenedor.setAttribute("aria-busy", "true");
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
    contenedor.replaceChildren(...tarjetas);
}

function limpiarContenedor(contenedor) {
    if (!contenedor) return;
    contenedor.replaceChildren();
    contenedor.setAttribute("aria-busy", "false");
}

function mostrarAvisoApi(contenedor) {
    if (!contenedor) return;
    limpiarContenedor(contenedor);
    const aviso = document.createElement("p");
    aviso.className = "no-products";
    aviso.textContent = AVISO_API_NO_DISPONIBLE;
    contenedor.appendChild(aviso);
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
    badge.textContent = producto.categoria || "Personalizado";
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

function actualizarFiltrosCategoriasAdicionales(productos) {
    const contenedor = document.querySelector(".catalog-filters");
    if (!contenedor) return;

    const categoriasPrincipales = new Set(["todos", "ofertas", "polos", "tazas", "tomatodos", "cojines", "regalos"]);
    const categoriaActiva = normalizarCategoriaCatalogo(
        contenedor.querySelector(".catalog-filter.active")?.dataset.categoria
    );
    const categorias = new Map();

    (Array.isArray(productos) ? productos : []).forEach(producto => {
        if (producto?.activo !== true || typeof producto.categoria !== "string") return;
        const categoria = producto.categoria.trim();
        const clave = normalizarCategoriaCatalogo(categoria);
        if (clave && !categoriasPrincipales.has(clave) && !categorias.has(clave)) {
            categorias.set(clave, categoria);
        }
    });

    contenedor.querySelectorAll("[data-dynamic-category]").forEach(boton => boton.remove());
    [...categorias.entries()]
        .sort((primera, segunda) => primera[1].localeCompare(segunda[1], "es", { sensitivity: "base" }))
        .forEach(([clave, categoria]) => {
            const boton = document.createElement("button");
            boton.type = "button";
            boton.className = "catalog-filter";
            boton.dataset.categoria = categoria;
            boton.dataset.dynamicCategory = "true";
            boton.textContent = categoria;
            boton.classList.toggle("active", clave === categoriaActiva);
            contenedor.appendChild(boton);
        });
}

function coincideCategoria(producto, categoria) {
    const clave = normalizarCategoriaCatalogo(categoria || "Todos");
    const texto = `${producto?.categoria || ""} ${producto?.nombre || ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (clave === "todos") return true;
    if (clave === "ofertas") return producto?.destacado === true || producto?.destacado === 1 || producto?.destacado === "true";
    if (clave === "polos") return /polo|polera/.test(texto);
    if (clave === "tazas") return /taza|mug/.test(texto);
    if (clave === "tomatodos") return /tomatodo|termo|botella/.test(texto);
    if (clave === "cojines") return /cojin|cojines/.test(texto);
    if (clave === "regalos") return /regalo|llavero/.test(texto);
    return texto.includes(clave);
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
        import("./mug-3d.js?v=9").then(({ mountMugViewer }) => mountMugViewer(spinStudio)).catch(error => {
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
const syncMugComparison = () => {
    if (mugComparison && mugRange) {
        mugComparison.style.setProperty("--compare-position", `${mugRange.value}%`);
    }
};
mugRange?.addEventListener("input", syncMugComparison);
syncMugComparison();

document.querySelector(".mobile-menu-toggle")?.addEventListener("click", event => {
    const button = event.currentTarget;
    const menu = document.getElementById(button.getAttribute("aria-controls"));
    const open = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(open));
    menu?.classList.toggle("is-open", open);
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

let categoriaPendienteDock = null;

function renderizarProductosFiltradosEnCatalogo(productos, categoriaSeleccionada) {
    limpiarContenedor(catalogoContainer);
    const productosFiltrados = (Array.isArray(productos) ? productos : []).filter(producto =>
        producto?.activo === true && coincideCategoria(producto, categoriaSeleccionada)
    );

    if (productosFiltrados.length === 0) {
        const estado = document.createElement("div");
        estado.className = "no-products";
        const titulo = document.createElement("h3");
        titulo.textContent = "No hay productos disponibles";
        const descripcion = document.createElement("p");
        descripcion.textContent = "Actualmente no tenemos productos disponibles en esta categoría.";
        estado.append(titulo, descripcion);
        catalogoContainer?.appendChild(estado);
        return;
    }

    productosFiltrados.forEach(producto => {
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
        catalogoContainer?.appendChild(tarjeta);
        prepararTarjetaProducto(tarjeta, producto);
    });
}

function seleccionarCategoriaDesdeDock(categoriaSeleccionada, { scroll = true } = {}) {
    if (!categoriaSeleccionada) return;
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

    if (productosCatalogoCargado && !productosCatalogoError) {
        categoriaPendienteDock = null;
        renderizarProductosFiltradosEnCatalogo(productosDisponibles, categoriaSeleccionada);
    } else if (!productosCatalogoCargado) {
        categoriaPendienteDock = categoriaSeleccionada;
        mostrarSkeletons(catalogoContainer, 6);
    }

    if (scroll) {
        seccionCatalogo?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

document.querySelectorAll(".category-card").forEach(categoria => {
    if (categoria.dataset.action === "open-special-customization") return;
    categoria.addEventListener("click", event => {
        event.preventDefault();
        seleccionarCategoriaDesdeDock(categoria.dataset.categoria, { scroll: true });
    });
});

document.querySelectorAll("[data-featured-filter]").forEach(link => link.addEventListener("click", event => {
    event.preventDefault();
    const fullCatalog = document.getElementById("catalogo-completo");
    fullCatalog?.classList.add("is-visible");
    document.querySelector(".catalog-filter[data-categoria='Ofertas']")?.click();
    window.setTimeout(() => fullCatalog?.scrollIntoView({ behavior: "smooth" }), 60);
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

mostrarSkeletons(contenedorProductos, 3);
mostrarSkeletons(catalogoContainer, 6);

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

fetch(`${window.SUBLI_API_URL}/productos`, {
    method: "GET",
    headers: {
        "Accept": "application/json"
    }
})
    .then(response => {

        if (!response.ok) {
            throw new Error("No se pudieron obtener los productos");
        }

        return response.json();
    })
    .then(productos => {

        productosDisponibles = Array.isArray(productos) ? productos : [];
        productosCatalogoCargado = true;
        productosCatalogoError = false;
        renderizarFavoritos();
        actualizarFiltrosCategoriasAdicionales(productosDisponibles);

        limpiarContenedor(contenedorProductos);

        if (!buscando) {
        const productosActivos = productos.filter(producto => producto.activo === true);
        const destacadosMarcados = productosActivos.filter(producto =>
            producto.destacado === true || producto.destacado === 1 || producto.destacado === "true"
        );
        const productosDestacados = destacadosMarcados.slice(0, 6);
        for (const producto of productosActivos) {
            if (productosDestacados.length >= 6) break;
            if (!productosDestacados.includes(producto)) productosDestacados.push(producto);
        }
        if (productosDestacados.length === 0) productosDestacados.push(...productosActivos.slice(0, 6));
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

        if (productosDestacados.length === 0) {
            const estado = document.createElement("p");
            estado.className = "no-products";
            estado.textContent = "Aún no hay productos disponibles.";
            contenedorProductos.appendChild(estado);
        }

        if (categoriaPendienteDock) {
            const categoriaAplicar = categoriaPendienteDock;
            categoriaPendienteDock = null;
            renderizarProductosFiltradosEnCatalogo(productosDisponibles, categoriaAplicar);
        } else {
            renderizarCatalogoCompleto(
                productosActivos
            );
        }
        if (buscador && document.activeElement === buscador && buscador.value.trim()) {
            renderizarLiveSearch(buscador.value);
        }
}
    })

    

    .catch(error => {

    console.error(error);


    mostrarAvisoApi(contenedorProductos);
    mostrarAvisoApi(catalogoContainer);
    productosCatalogoCargado = true;
    productosCatalogoError = true;
    renderizarFavoritos();
    if (buscador && document.activeElement === buscador && buscador.value.trim()) {
        renderizarLiveSearch(buscador.value);
    }

});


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
const specialCustomizationModal = document.getElementById("special-customization-modal");
const specialCustomizationClose = document.getElementById("special-customization-close");
const specialCustomizationLink = document.getElementById("special-customization-personalize");
const specialCustomizationQuote = document.getElementById("special-customization-whatsapp");
let specialCustomizationTrigger = null;

const modalImage = document.getElementById("modal-product-image");
const modalGalleryThumbnails = document.getElementById("modal-gallery-thumbnails");
const modalGalleryPrevious = document.getElementById("modal-gallery-previous");
const modalGalleryNext = document.getElementById("modal-gallery-next");

const modalName = document.getElementById("modal-product-name");

const modalDescription = document.getElementById("modal-product-description");

const modalPrice = document.getElementById("modal-product-price");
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

function obtenerVariantesProducto(producto) {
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
    const nombreProducto = normalizar(producto?.nombre);
    const esTaza = categoria.includes("taza") || nombreProducto.includes("taza");
    const esPolo = categoria.includes("polo") || categoria.includes("polera");
    const esTomatodo = categoria.includes("tomatodo");
    const etiquetaApi = [
        producto?.etiquetaVariante,
        producto?.labelVariante,
        producto?.nombreVariante
    ].find(etiqueta => typeof etiqueta === "string" && etiqueta.trim());
    const etiqueta = etiquetaApi || (esTaza || esTomatodo
        ? "Capacidad"
        : esPolo
            ? "Talla"
            : "Presentación");

    if (!opciones.length) {
        if (esTaza) {
            opciones = [
                { valor: "11 oz", precioUnitario: null, incremento: 0 },
                { valor: "15 oz", precioUnitario: null, incremento: 4 }
            ];
        } else if (esPolo) {
            opciones = ["S", "M", "L", "XL"].map(valor => ({ valor, precioUnitario: null, incremento: 0 }));
        } else if (esTomatodo) {
            opciones = ["500 ml", "750 ml"].map(valor => ({ valor, precioUnitario: null, incremento: 0 }));
        } else {
            opciones = [{ valor: "Talla única", precioUnitario: null, incremento: 0 }];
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
        (esPolo && opciones.some(opcion => opcion.valor === "M") ? "M" : opciones[0].valor);

    return {
        opciones,
        etiqueta,
        seleccionada: valorPredeterminado
    };
}

function renderizarVariantesProducto(producto) {
    if (!modalVariantes || !modalVariantField || !modalVarianteEtiqueta) return;
    const variantes = obtenerVariantesProducto(producto);
    modalOpcionesVariantes = variantes.opciones;
    modalVariantes.replaceChildren();
    modalVariantField.hidden = false;
    modalVarianteEtiqueta.textContent = variantes.etiqueta;
    const nombreProducto = `${producto?.categoria || ""} ${producto?.nombre || ""}`
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const esTaza = nombreProducto.includes("taza") || nombreProducto.includes("mug");

    variantes.opciones.forEach(opcion => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "variant-pill";
        boton.dataset.variante = opcion.valor;
        const valorNormalizado = opcion.valor.toLowerCase().replace(/\s+/g, " ");
        const etiqueta = esTaza && valorNormalizado === "11 oz"
            ? "11 oz (325 ml)"
            : esTaza && valorNormalizado === "15 oz"
                ? "15 oz (450 ml)"
                : opcion.valor;
        const texto = document.createElement("span");
        texto.className = "variant-label";
        texto.textContent = etiqueta;
        const check = document.createElement("span");
        check.className = "variant-check";
        check.setAttribute("aria-hidden", "true");
        check.textContent = "✓";
        boton.append(texto, check);
        modalVariantes.appendChild(boton);
    });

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
    const fuentes = [
        producto?.imagen,
        ...(Array.isArray(producto?.imagenes) ? producto.imagenes : []),
        ...(Array.isArray(producto?.galeria) ? producto.galeria : []),
        ...(Array.isArray(producto?.images) ? producto.images : [])
    ];
    const rutas = fuentes
        .map(fuente => typeof fuente === "string"
            ? fuente
            : fuente?.url ?? fuente?.src ?? fuente?.imagen ?? fuente?.ruta)
        .filter(fuente => typeof fuente === "string" && fuente.trim())
        .map(fuente => resolverUrlImagen({ ...producto, imagen: fuente.trim() }));
    const unicas = [...new Set(rutas)];
    return unicas.length ? unicas : [resolverUrlImagen(producto)];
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
    const nombre = document.createElement("h3");
    nombre.textContent = producto?.nombre || "Producto no disponible";
    const precio = document.createElement("span");
    precio.className = "wishlist-item-price";
    const precioProducto = Number(producto?.precio);
    precio.textContent = Number.isFinite(precioProducto) ? formatearPrecioModal(precioProducto) : "Precio no disponible";

    const acciones = document.createElement("div");
    acciones.className = "wishlist-item-actions";
    const personalizar = document.createElement("button");
    personalizar.type = "button";
    personalizar.className = "wishlist-customize";
    personalizar.textContent = "Personalizar / Ver";
    personalizar.disabled = !producto;
    personalizar.addEventListener("click", () => {
        if (!producto) return;
        cerrarPanelFavoritos();
        abrirVistaProducto(producto.id, personalizar);
    });

    const quitar = document.createElement("button");
    quitar.type = "button";
    quitar.className = "wishlist-remove";
    quitar.setAttribute("aria-label", `Quitar ${producto?.nombre || "producto"} de favoritos`);
    quitar.title = "Quitar de favoritos";
    quitar.innerHTML = '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>';
    quitar.addEventListener("click", () => alternarProductoFavorito(id));

    acciones.append(personalizar, quitar);
    informacion.append(nombre, precio, acciones);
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

    if (estaVacia) {
        if (wishlistEmptyMessage) wishlistEmptyMessage.textContent = "Aún no tienes productos favoritos";
        return;
    }
    if (!productosCatalogoCargado) {
        const estado = document.createElement("p");
        estado.className = "wishlist-feedback";
        estado.textContent = "Cargando tus productos favoritos…";
        wishlistItems.appendChild(estado);
        return;
    }
    if (productosCatalogoError) {
        const estado = document.createElement("p");
        estado.className = "wishlist-feedback is-error";
        estado.textContent = "No se pudieron cargar los productos. Inténtalo de nuevo más tarde.";
        wishlistItems.appendChild(estado);
        return;
    }

    ids.forEach(id => wishlistItems.appendChild(crearElementoFavorito(id)));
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
wishlistCatalogButton?.addEventListener("click", () => {
    cerrarPanelFavoritos();
    const catalogo = document.getElementById("catalogo-completo");
    catalogo?.classList.add("is-visible");
    catalogo?.scrollIntoView({ behavior: "smooth", block: "start" });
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

function mostrarImagenGaleria(indice) {
    if (!modalGaleria.length || !modalImage || !productoActual) return;
    modalGaleriaIndice = (indice + modalGaleria.length) % modalGaleria.length;
    const imagen = modalGaleria[modalGaleriaIndice];
    configurarImagenProducto(modalImage, { ...productoActual, imagen: imagen.src });
    modalImage.alt = `${productoActual.nombre || "Producto SUBLI-INCA"}, imagen ${modalGaleriaIndice + 1}`;
    const marco = modalImage.closest(".modal-image");
    marco?.style.setProperty("--gallery-scale", String(imagen.zoom));
    marco?.style.setProperty("--gallery-position", imagen.position);
    modalGalleryThumbnails?.querySelectorAll(".gallery-thumbnail").forEach((boton, indiceBoton) => {
        const seleccionada = indiceBoton === modalGaleriaIndice;
        boton.classList.toggle("is-active", seleccionada);
        boton.setAttribute("aria-pressed", String(seleccionada));
    });
}

function renderizarGaleria(producto) {
    const fuentes = obtenerFuentesGaleria(producto);
    modalGaleria = fuentes.map(src => ({ src, zoom: 1, position: "center" }));
    modalGaleriaIndice = 0;
    modalGalleryThumbnails?.replaceChildren();
    const mostrarControles = modalGaleria.length > 1;
    if (modalGalleryPrevious) modalGalleryPrevious.hidden = !mostrarControles;
    if (modalGalleryNext) modalGalleryNext.hidden = !mostrarControles;

    modalGaleria.forEach((imagen, indice) => {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "gallery-thumbnail";
        boton.dataset.galleryIndex = String(indice);
        boton.setAttribute("aria-label", `Ver imagen ${indice + 1}`);
        boton.setAttribute("aria-pressed", "false");
        const miniatura = document.createElement("img");
        miniatura.alt = "";
        miniatura.style.objectPosition = imagen.position;
        miniatura.style.transform = `scale(${imagen.zoom})`;
        configurarImagenProducto(miniatura, { ...producto, imagen: imagen.src });
        boton.appendChild(miniatura);
        modalGalleryThumbnails?.appendChild(boton);
    });
    mostrarImagenGaleria(0);
}

function seleccionarVarianteModal(valor) {
    const opcionSeleccionada = modalOpcionesVariantes.find(opcion => opcion.valor === valor);
    if (!opcionSeleccionada) return;

    if (modalVariante) modalVariante.value = opcionSeleccionada.valor;
    modalIncrementoPrecio = opcionSeleccionada.incremento;
    modalPrecioFijoVariante = opcionSeleccionada.precioUnitario;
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
    if (expanded) {
        modalInfo?.classList.add("is-open");
        return;
    }

    if (!modalInfo?.classList.contains("is-open") || !modalCustomizationFields) return;
    const cerrarScrollColumna = event => {
        if (event.target !== modalCustomizationFields || event.propertyName !== "grid-template-rows") return;
        modalCustomizationFields.removeEventListener("transitionend", cerrarScrollColumna);
        if (!modalCustomization.classList.contains("is-open")) {
            modalInfo.classList.remove("is-open");
        }
    };
    modalCustomizationFields.addEventListener("transitionend", cerrarScrollColumna);
}

modalCustomizationToggle?.addEventListener("click", () => {
    if (!modalCustomization) return;
    setModalCustomizationOpen(!modalCustomization.classList.contains("is-open"));
});

modalGalleryThumbnails?.addEventListener("click", event => {
    const boton = event.target.closest?.(".gallery-thumbnail");
    if (boton) mostrarImagenGaleria(Number(boton.dataset.galleryIndex));
});

modalGalleryPrevious?.addEventListener("click", () => mostrarImagenGaleria(modalGaleriaIndice - 1));
modalGalleryNext?.addEventListener("click", () => mostrarImagenGaleria(modalGaleriaIndice + 1));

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

function agregarProductoAlCarrito(producto, cantidad = 1, variante = "Estándar", notaPedido = "", disenoNombre = "", precioUnitario = Number(producto?.precio || 0), referenceImage = "") {
    if (!producto) return;
    const nombreDiseno = String(disenoNombre || "").trim();
    const precio = Number(precioUnitario);
    const existente = carrito.find(item =>
        String(item.id) === String(producto.id) &&
        (item.variante || "Estándar") === variante &&
        (item.notaPedido || item.personalizacion || "") === notaPedido &&
        (item.disenoNombre || "") === nombreDiseno &&
        (item.referenceImage || "") === referenceImage &&
        Number(item.precio) === precio
    );
    if (existente) existente.cantidad += cantidad;
    else carrito.push({
        id: producto.id,
        nombre: producto.nombre,
        precio,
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

async function abrirVistaProducto(idProducto, elementoOrigen) {
    try {
        if (!modal) throw new Error("No se encontró el contenedor del modal de Vista Rápida.");
        const producto = await obtenerProductoVistaRapida(idProducto);

        productoActual = producto;
        elementoEnfoqueAnterior = elementoOrigen;
        renderizarGaleria(producto);
        if (modalName) modalName.textContent = producto.nombre || "Producto personalizado";
        const categoria = typeof producto.categoria === "string" ? producto.categoria.trim() : "";
        if (modalCategoryBadge) {
            const iconoCategoria = modalCategoryBadge.querySelector("i");
            modalCategoryBadge.replaceChildren(
                ...(iconoCategoria ? [iconoCategoria] : []),
                document.createTextNode(categoria || "100% Personalizable")
            );
        }
        if (modalDescription) {
            const descripcion = [producto.descripcion, producto.descripcionCorta]
                .find(valor => typeof valor === "string" && valor.trim());
            modalDescription.textContent = descripcion || "Personalizado con sublimación de alta definición.";
        }
        if (modalPrice) modalPrice.textContent = formatearPrecioModal(Number(producto.precio || 0));
        if (modalCantidad) modalCantidad.value = "1";

        renderizarVariantesProducto(producto);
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
        modal.classList.add("is-open");
        modal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        modalClose?.focus();
    } catch (error) {
        console.error("No se pudo abrir la Vista Rápida del producto.", error);
        alert("No se pudo abrir la vista rápida. Revisa la consola para ver el error.");
    }
}

document.addEventListener("click", event => {
    const agregar = event.target.closest?.(".product-add");
    if (agregar) {
        event.preventDefault();
        const id = agregar.dataset.id || agregar.closest(".product-card")?.querySelector(".product-add")?.dataset.id;
        const producto = productosDisponibles.find(item => String(item.id) === String(id));
        if (producto) {
            agregarProductoAlCarrito(producto);
            agregar.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Agregado';
            window.setTimeout(() => { agregar.innerHTML = '<i class="fa-solid fa-cart-shopping" aria-hidden="true"></i> Agregar'; }, 1200);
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

    agregarProductoAlCarrito(
        productoActual,
        cantidad,
        modalVariante?.value || "Talla única",
        modalNotaPedido?.value.trim() || "",
        modalDiseno?.files?.[0]?.name || "",
        obtenerPrecioUnitarioModal(),
        modalDisenoReferencia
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

    if (modalPrice) modalPrice.textContent = formatearPrecioModal(precio);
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
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    setModalCustomizationOpen(false);
    limpiarDisenoModal();
    if (elementoEnfoqueAnterior?.isConnected) elementoEnfoqueAnterior.focus();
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
const buscador = document.getElementById("buscador");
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
    liveSearchDropdown.hidden = true;
    buscador?.setAttribute("aria-expanded", "false");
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
    buscador.setAttribute("aria-expanded", "true");

    if (!productosCatalogoCargado) {
        const cargando = document.createElement("div");
        cargando.className = "live-search-empty";
        const titulo = document.createElement("strong");
        titulo.textContent = "Buscando productos…";
        const detalle = document.createElement("span");
        detalle.textContent = "Cargando catálogo de SUBLI-INCA";
        cargando.append(titulo, detalle);
        liveSearchDropdown.appendChild(cargando);
        return;
    }

    if (productosCatalogoError && productosDisponibles.length === 0) {
        const errorBox = document.createElement("div");
        errorBox.className = "live-search-empty";
        const titulo = document.createElement("strong");
        titulo.textContent = "Catálogo temporalmente sin conexión";
        const detalle = document.createElement("span");
        detalle.textContent = "Inicia el servidor backend para buscar productos en vivo.";
        errorBox.append(titulo, detalle);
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

buscador?.addEventListener("input", () => {
    renderizarLiveSearch(buscador.value);
});

buscador?.addEventListener("focus", () => {
    if (buscador.value.trim()) {
        renderizarLiveSearch(buscador.value);
    }
});

buscador?.addEventListener("keydown", event => {
    if (event.key === "Enter") {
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
    buscando = true;
    if (texto === "") {
    location.reload();
    return;
}

    mostrarSkeletons(contenedorProductos, 3);

    fetch(`${window.SUBLI_API_URL}/productos`)
        .then(response => response.json())
        .then(productos => {

            productosDisponibles = Array.isArray(productos) ? productos : [];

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

    document.getElementById("catalogo-completo").classList.add("is-visible");

    const filtrosCatalogo = document.querySelectorAll(".catalog-filter");

filtrosCatalogo.forEach(boton => {
    boton.classList.remove("active");
});

document
    .querySelector('.catalog-filter[data-categoria="Todos"]')?.classList.add("active");

    mostrarSkeletons(catalogoContainer, 6);

    fetch(`${window.SUBLI_API_URL}/productos`)
        .then(response => {

            if (!response.ok) {
                throw new Error("No se pudieron obtener los productos");
            }

            return response.json();

        })
        .then(productos => {

            limpiarContenedor(catalogoContainer);

            productosDisponibles = Array.isArray(productos) ? productos : [];
            actualizarFiltrosCategoriasAdicionales(productosDisponibles);
            productos
                    .filter(producto => producto.activo === true)
                    .forEach(producto => {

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

                catalogoContainer.appendChild(tarjeta);
                prepararTarjetaProducto(tarjeta, producto);

            });

            document.getElementById("catalogo-completo")?.scrollIntoView({
                behavior: "smooth"
            });

        })
        .catch(error => {

            console.error(error);

            mostrarAvisoApi(catalogoContainer);

        });

});

// =====================================================
// FILTROS DEL CATÁLOGO COMPLETO
// =====================================================

const filtrosCatalogo = document.querySelector(".catalog-filters");

filtrosCatalogo?.addEventListener("click", event => {
    const filtro = event.target.closest(".catalog-filter");
    if (!filtro || !filtrosCatalogo.contains(filtro)) return;

    const categoriaSeleccionada = filtro.dataset.categoria;
    document.querySelectorAll(".catalog-filter").forEach(boton => boton.classList.remove("active"));
    filtro.classList.add("active");
    document.querySelectorAll(".category-card[data-categoria]").forEach(boton => {
        const activa = normalizarCategoriaCatalogo(boton.dataset.categoria) === normalizarCategoriaCatalogo(categoriaSeleccionada);
        boton.classList.toggle("is-active", activa);
        boton.setAttribute("aria-pressed", String(activa));
    });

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
            limpiarContenedor(catalogoContainer);

            if (productosFiltrados.length === 0) {
                const estado = document.createElement("div");
                estado.className = "no-products";
                const titulo = document.createElement("h3");
                titulo.textContent = "No hay productos disponibles";
                const descripcion = document.createElement("p");
                descripcion.textContent = "Actualmente no tenemos productos disponibles en esta categoría.";
                estado.append(titulo, descripcion);
                catalogoContainer.appendChild(estado);
                return;
            }

            productosFiltrados.forEach(producto => {
                const tarjeta = document.createElement("article");
                tarjeta.classList.add("product-card");
                tarjeta.innerHTML = `
                    <div class="product-image">
                        <img src="" alt="${window.escapeHTML(producto.nombre)}">
                    </div>
                    <div class="product-info">
                        <h3>${window.escapeHTML(producto.nombre)}</h3>
                        <p>${window.escapeHTML(producto.descripcion)}</p>
                        <span class="product-price">S/ ${window.escapeHTML(producto.precio.toFixed(2))}</span>
                        <a href="#" class="product-button" data-id="${window.escapeHTML(producto.id)}">Ver producto</a>
                    </div>
                `;
                catalogoContainer.appendChild(tarjeta);
                prepararTarjetaProducto(tarjeta, producto);
            });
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

const carritoVacio =
    document.getElementById("cart-empty-state");

const cartFooter =
    document.getElementById("cart-footer");

const cartClearButton =
    document.getElementById("btn-vaciar-carrito");

const cartDeliveryMode =
    document.getElementById("cart-delivery-mode");

const cartCatalogButton =
    document.getElementById("btn-carrito-catalogo");

function cerrarPanelCarrito() {
    cartModal.classList.remove("is-open");
    cartModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
}

// =====================================================
// ABRIR CARRITO
// =====================================================

btnCarrito?.addEventListener("click", function () {
    cartModal.classList.add("is-open");
    cartModal.setAttribute("aria-hidden", "false");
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
    guardarCarrito();

}


// =====================================================
// MOSTRAR CARRITO
// =====================================================

function mostrarCarrito() {
    carritoProductos.replaceChildren();
    const estaVacio = carrito.length === 0;
    carritoProductos.hidden = estaVacio;
    carritoVacio.hidden = !estaVacio;
    cartFooter.hidden = estaVacio;
    cartClearButton.hidden = estaVacio;

    if (estaVacio) {
        carritoUnidades.textContent = "0";
        carritoTotal.textContent = "S/ 0.00";
        return;
    }


    let totalUnidades = 0;
    let totalCompra = 0;


    carrito.forEach((producto, indice) => {

        const precioUnitario = Number(producto.precio || 0);
        const subtotal = precioUnitario * producto.cantidad;
        const nota = String(producto.notaPedido || producto.personalizacion || "").trim();
        const variante = String(producto.variante || "Estándar").trim();
        const etiquetaVariante = /^(s|m|l|xl)$/i.test(variante)
            ? `Talla ${variante.toUpperCase()}`
            : variante;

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
                ${producto.referenceImage ? '<p class="cart-item-design">Imagen de referencia adjunta</p>' : ""}
                <div class="cart-item-controls">
                    <div class="cart-quantity">
                        <button type="button" class="cart-quantity-btn cart-decrease" data-indice="${window.escapeHTML(indice)}" aria-label="Disminuir cantidad">−</button>
                        <span class="cart-quantity-number">${window.escapeHTML(producto.cantidad)}</span>
                        <button type="button" class="cart-quantity-btn cart-increase" data-indice="${window.escapeHTML(indice)}" aria-label="Aumentar cantidad">+</button>
                    </div>
                    <div class="cart-item-price">
                        <strong class="cart-item-subtotal">S/ ${window.escapeHTML(subtotal.toFixed(2))}</strong>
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
        status: "Pendiente Diseño",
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

btnFinalizarPedido?.addEventListener("click", async function () {

    if (carrito.length === 0) {

        alert(
            "Tu carrito está vacío."
        );

        return;
    }

    const cliente = checkoutCustomerName?.value.trim() || "";
    if (!cliente) {
        checkoutCustomerName?.reportValidity();
        return;
    }
    const telefono = checkoutCustomerPhone?.value.trim() || "";

    let mensajeWhatsapp =
        "Hola, estoy interesado en realizar un pedido en SUBLI-INCA:\n\n";

    mensajeWhatsapp += `Cliente: ${cliente}\n`;
    if (telefono) mensajeWhatsapp += `Teléfono: ${telefono}\n`;
    mensajeWhatsapp +=
        "🛍️ DETALLE DEL PEDIDO\n\n";

    mensajeWhatsapp +=
        "Modalidad de entrega: " +
        (cartDeliveryMode.value || "Recojo") + "\n\n";


    let totalUnidades = 0;
    let totalCompra = 0;


    carrito.forEach((producto, indice) => {

        const subtotal =
            producto.precio * producto.cantidad;

        totalUnidades += producto.cantidad;

        totalCompra += subtotal;


        mensajeWhatsapp +=
            (indice + 1) + ". " +
            producto.nombre + "\n";

        mensajeWhatsapp +=
            "Cantidad: " +
            producto.cantidad + "\n";

        mensajeWhatsapp +=
            "Precio unitario: S/ " +
            producto.precio.toFixed(2) + "\n";

        mensajeWhatsapp +=
            "Subtotal: S/ " +
            subtotal.toFixed(2) + "\n";

        mensajeWhatsapp +=
            "Nota adicional: " +
            (producto.notaPedido || producto.personalizacion || "Sin nota adicional") +
            "\n";

        mensajeWhatsapp +=
            "Variante: " + (producto.variante || "Estándar") + "\n\n";

        if (producto.disenoNombre) {
            mensajeWhatsapp +=
                "Diseño de referencia (archivo por enviar): " +
                producto.disenoNombre +
                "\n\n";
        }

    });

    mensajeWhatsapp +=
        "TOTAL DE UNIDADES: " +
        totalUnidades + "\n";

        mensajeWhatsapp +=
        "TOTAL DEL PEDIDO: S/ " +
        totalCompra.toFixed(2) + "\n\n";

    mensajeWhatsapp +=
        "Quisiera coordinar los detalles de mi pedido.";

    const items = carrito.map(producto => ({
        productId: String(producto.id ?? ""),
        productName: String(producto.nombre || "Producto personalizado"),
        variant: String(producto.variante || "Estándar"),
        note: String(producto.notaPedido || producto.personalizacion || ""),
        designName: String(producto.disenoNombre || ""),
        referenceImage: String(producto.referenceImage || ""),
        quantity: Number(producto.cantidad),
        unitPrice: Number(producto.precio),
        image: String(producto.imagen || "")
    }));
    const imagenReferencia = items.find(item => item.referenceImage)?.referenceImage || "";
    let codigoPedido;
    btnFinalizarPedido.disabled = true;
    try {
        const response = await fetch(`http://${window.location.hostname || "localhost"}:8080/api/pedidos`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                clienteNombre: cliente,
                clienteTelefono: telefono,
                itemsJson: JSON.stringify({ items, costRecorded: false }),
                imagenReferencia,
                total: Number(totalCompra.toFixed(2)),
                costoProduccion: 0,
                adelanto: 0,
                estado: "Pendiente",
                stockDescontado: false
            })
        });
        if (!response.ok) throw new Error(`El backend respondió (${response.status}).`);
        const savedOrder = await response.json();
        codigoPedido = String(savedOrder.codigo || "");
        if (!codigoPedido) throw new Error("El backend no devolvió el código del pedido.");
    } catch (error) {
        console.warn("No se pudo guardar el pedido en el servidor; se usará el respaldo local.", error);
        codigoPedido = crearCodigoPedidoLocal();
        if (!guardarPedidoDeCarritoEnLocalStorage(cliente, telefono, totalCompra, codigoPedido)) {
            btnFinalizarPedido.disabled = false;
            return;
        }
    } finally {
        btnFinalizarPedido.disabled = false;
    }

    mensajeWhatsapp += `Código de pedido: #${codigoPedido}\n\n`;

    const urlWhatsapp =
        `${window.SUBLI_WHATSAPP_URL}?text=` +
        encodeURIComponent(mensajeWhatsapp);


    window.open(
        urlWhatsapp,
        "_blank",
        "noopener,noreferrer"
    );

});
