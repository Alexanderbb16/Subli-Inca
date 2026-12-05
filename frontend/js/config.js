(function () {
    const hostname = window.location.hostname;
    const isFileProtocol = window.location.protocol === "file:";
    const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "192.168.100.28";
    const isLocalDevelopment = isFileProtocol || isLocalHost;
    const localApiHost = isFileProtocol ? "127.0.0.1" : hostname;

    const metaApiElement = document.querySelector('meta[name="subli-api-url"]');
    const metaApiUrl = metaApiElement ? String(metaApiElement.getAttribute("content") || "").trim() : "";
    const customApiUrl = String(window.__SUBLI_API_URL__ || metaApiUrl || window.SUBLI_API_BASE || "").trim();

    // Para despliegues en subdominios separados (ej. Vercel/Cloudflare Pages + Railway/Render),
    // define <meta name="subli-api-url" content="https://tu-backend.up.railway.app/api">
    // o window.__SUBLI_API_URL__ = "https://tu-backend.up.railway.app/api" antes de cargar config.js.
    const defaultApiUrl = isLocalDevelopment
        ? `http://${localApiHost}:8080/api`
        : `${window.location.origin}/api`;
    const selectedApiUrl = isLocalDevelopment
        ? defaultApiUrl
        : (customApiUrl || defaultApiUrl);

    const normalizedApiBase = String(selectedApiUrl)
        .trim()
        .replace(/\/+$/, "")
        .replace(/\/api$/i, "");

    window.SUBLI_API_BASE = normalizedApiBase;
    window.SUBLI_API_URL = `${normalizedApiBase}/api`;
    window.SUBLI_USANDO_FILE_URL = isFileProtocol;

    let savedSettings = {};
    try {
        const parsedSettings = JSON.parse(localStorage.getItem("subli_inca_settings") || "{}");
        if (parsedSettings && typeof parsedSettings === "object" && !Array.isArray(parsedSettings)) {
            savedSettings = parsedSettings;
        }
    } catch (error) {
        console.warn("No se pudo leer el WhatsApp configurado para SUBLI-INCA.", error);
    }
    const DEFAULT_WHATSAPP_ADVISORS = [
        { id: "advisor1", name: "Vanessa", number: "51912689377", activo: true },
        { id: "advisor2", name: "Joaquín", number: "51978323792", activo: true }
    ];

    function normalizeWhatsAppAdvisors(sourceSettings) {
        const settings = sourceSettings && typeof sourceSettings === "object" && !Array.isArray(sourceSettings)
            ? sourceSettings
            : {};
        const fallback = String(settings.whatsapp || "").replace(/\D/g, "");
        const rawList = Array.isArray(settings.whatsappAdvisors) ? settings.whatsappAdvisors : [];

        return DEFAULT_WHATSAPP_ADVISORS.map((base, index) => {
            const raw = rawList[index] && typeof rawList[index] === "object" ? rawList[index] : {};
            const legacyKey = index === 0 ? settings.whatsappAdvisor1 : settings.whatsappAdvisor2;
            const rawNumber = String(raw.number || raw.telefono || legacyKey || (index === 0 ? fallback : "") || base.number).replace(/\D/g, "");
            const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : base.name;
            const activo = typeof raw.activo === "boolean"
                ? raw.activo
                : (typeof raw.active === "boolean" ? raw.active : true);
            return {
                id: base.id,
                name,
                number: rawNumber || base.number,
                activo
            };
        });
    }

    function readWhatsAppAdvisors() {
        let currentSettings = savedSettings;
        try {
            const parsed = JSON.parse(localStorage.getItem("subli_inca_settings") || "{}");
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                currentSettings = parsed;
            }
        } catch (error) {
            console.warn("No se pudo actualizar los asesores de WhatsApp de SUBLI-INCA.", error);
        }
        return normalizeWhatsAppAdvisors(currentSettings);
    }

    const initialAdvisors = normalizeWhatsAppAdvisors(savedSettings);
    window.SUBLI_WHATSAPP_ADVISORS = initialAdvisors;
    window.SUBLI_WHATSAPP_NUMBER = initialAdvisors[0].number;
    window.SUBLI_WHATSAPP_URL = `https://wa.me/${window.SUBLI_WHATSAPP_NUMBER}`;
    window.getSubliWhatsAppAdvisors = readWhatsAppAdvisors;

    async function refreshSubliWorkshopConfig() {
        if (isFileProtocol || typeof window.fetch !== "function") {
            return readWhatsAppAdvisors();
        }
        try {
            const response = await window.fetch(`${window.SUBLI_API_URL}/configuracion`, {
                method: "GET",
                cache: "no-store",
                headers: { Accept: "application/json" }
            });
            if (!response.ok) return readWhatsAppAdvisors();
            const remote = await response.json();
            if (!remote || typeof remote !== "object" || Array.isArray(remote)) {
                return readWhatsAppAdvisors();
            }
            const mergedSettings = {
                ...savedSettings,
                ...remote
            };
            const advisors = normalizeWhatsAppAdvisors(mergedSettings);
            mergedSettings.whatsappAdvisors = advisors;
            mergedSettings.whatsapp = advisors[0].number;
            mergedSettings.whatsappAdvisor1 = advisors[0].number;
            mergedSettings.whatsappAdvisor2 = advisors[1].number;
            savedSettings = mergedSettings;
            try {
                localStorage.setItem("subli_inca_settings", JSON.stringify(mergedSettings));
            } catch (storageError) {
                console.warn("No se pudo guardar la configuración remota en localStorage.", storageError);
            }
            window.SUBLI_WHATSAPP_ADVISORS = advisors;
            window.SUBLI_WHATSAPP_NUMBER = advisors[0].number;
            window.SUBLI_WHATSAPP_URL = `https://wa.me/${advisors[0].number}`;
            window.dispatchEvent(new CustomEvent("subli:config-updated", { detail: mergedSettings }));
            return advisors;
        } catch (error) {
            console.warn("No se pudo sincronizar /api/configuracion; se usa respaldo local.", error);
            return readWhatsAppAdvisors();
        }
    }

    window.refreshSubliWorkshopConfig = refreshSubliWorkshopConfig;
    refreshSubliWorkshopConfig();

    const SUBCATEGORIES_STORAGE_KEY = "subli_inca_catalog_subcategories";
    const TAXONOMY_STORAGE_KEY = "subli_inca_catalog_taxonomy";
    const DEFAULT_CATALOG_TAXONOMY = [
        { name: "Especial Navidad", subcategories: ["Gorros navideños", "Polos navideños", "Tazas navideñas", "Esferas navideñas", "Pijamas"], festive: true },
        { name: "Polos", subcategories: ["Clásico", "Princesa", "Oversize", "Boxy Fit"] },
        { name: "Poleras", subcategories: ["Con capucha", "Sin capucha", "Casaca con capucha"] },
        { name: "Bodies", subcategories: ["Manga larga", "Manga corta"] },
        { name: "Gorros", subcategories: ["Niños", "Adultos"] },
        { name: "Tomatodos", subcategories: ["500 ml", "600 ml", "Aluminio"] },
        { name: "Tazas", subcategories: [] },
        { name: "Cojines", subcategories: [] }
    ];

    function normalizeCategoryKey(value) {
        return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
    }

    function normalizeSubcategoryList(list) {
        const clean = [];
        const seen = new Set();
        (Array.isArray(list) ? list : []).forEach(sub => {
            const trimmed = String(sub || "").trim();
            const key = normalizeCategoryKey(trimmed);
            if (trimmed && !seen.has(key)) {
                seen.add(key);
                clean.push(trimmed);
            }
        });
        return clean;
    }

    function readCustomSubcategoriesMap() {
        try {
            const parsed = JSON.parse(localStorage.getItem(SUBCATEGORIES_STORAGE_KEY) || "{}");
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                return parsed;
            }
        } catch (error) {
            console.warn("No se pudieron leer las subcategorías personalizadas.", error);
        }
        return {};
    }

    function buildCatalogTaxonomy() {
        try {
            const stored = JSON.parse(localStorage.getItem(TAXONOMY_STORAGE_KEY) || "null");
            if (Array.isArray(stored) && stored.length) {
                const seen = new Set();
                const cleaned = [];
                stored.forEach(item => {
                    const name = String(item?.name || "").trim();
                    const key = normalizeCategoryKey(name);
                    if (!name || seen.has(key)) return;
                    seen.add(key);
                    cleaned.push({
                        name,
                        subcategories: normalizeSubcategoryList(item.subcategories),
                        festive: Boolean(item.festive) || key === "especial navidad",
                        custom: Boolean(item.custom)
                    });
                });
                if (cleaned.length) return cleaned;
            }
        } catch (error) {
            console.warn("No se pudo leer la taxonomía personalizada.", error);
        }

        const customMap = readCustomSubcategoriesMap();
        const customEntries = Object.entries(customMap);
        const result = DEFAULT_CATALOG_TAXONOMY.map(item => {
            const key = normalizeCategoryKey(item.name);
            const override = customEntries.find(([catName]) => normalizeCategoryKey(catName) === key);
            const subcategories = override && Array.isArray(override[1])
                ? normalizeSubcategoryList(override[1])
                : [...item.subcategories];
            return { ...item, subcategories, custom: false };
        });
        const existingKeys = new Set(result.map(item => normalizeCategoryKey(item.name)));
        customEntries.forEach(([catName, subs]) => {
            const cleanName = String(catName || "").trim();
            const key = normalizeCategoryKey(cleanName);
            if (!cleanName || existingKeys.has(key) || !Array.isArray(subs)) return;
            existingKeys.add(key);
            result.push({
                name: cleanName,
                subcategories: normalizeSubcategoryList(subs),
                custom: true
            });
        });
        return result;
    }

    function saveCatalogTaxonomy(list) {
        const seen = new Set();
        const normalized = [];
        const legacyMap = {};
        (Array.isArray(list) ? list : []).forEach(item => {
            const name = String(item?.name || "").trim();
            const key = normalizeCategoryKey(name);
            if (!name || seen.has(key)) return;
            seen.add(key);
            const subcategories = normalizeSubcategoryList(item.subcategories);
            normalized.push({
                name,
                subcategories,
                festive: Boolean(item.festive) || key === "especial navidad",
                custom: Boolean(item.custom)
            });
            legacyMap[name] = subcategories;
        });
        try {
            localStorage.setItem(TAXONOMY_STORAGE_KEY, JSON.stringify(normalized));
            localStorage.setItem(SUBCATEGORIES_STORAGE_KEY, JSON.stringify(legacyMap));
        } catch (error) {
            console.warn("No se pudo guardar la taxonomía del catálogo.", error);
        }
        window.SUBLI_CATALOG_TAXONOMY = normalized;
        return normalized;
    }

    function saveCategorySubcategories(categoryName, subcategories) {
        const cleanCat = String(categoryName || "").trim();
        if (!cleanCat) return buildCatalogTaxonomy();
        const current = buildCatalogTaxonomy();
        const targetKey = normalizeCategoryKey(cleanCat);
        const cleanSubs = normalizeSubcategoryList(subcategories);
        let found = false;
        const next = current.map(item => {
            if (normalizeCategoryKey(item.name) === targetKey) {
                found = true;
                return { ...item, subcategories: cleanSubs };
            }
            return item;
        });
        if (!found) {
            next.push({ name: cleanCat, subcategories: cleanSubs, custom: true });
        }
        return saveCatalogTaxonomy(next);
    }

    function addCatalogCategory(categoryName) {
        const cleanCat = String(categoryName || "").trim();
        const key = normalizeCategoryKey(cleanCat);
        if (!cleanCat || ["todos", "otros", "ofertas"].includes(key)) {
            return { ok: false, reason: "Nombre de categoría no válido." };
        }
        const current = buildCatalogTaxonomy();
        if (current.some(item => normalizeCategoryKey(item.name) === key)) {
            return { ok: false, reason: `Ya existe la categoría "${cleanCat}".` };
        }
        saveCatalogTaxonomy([...current, { name: cleanCat, subcategories: [], custom: true }]);
        return { ok: true, name: cleanCat };
    }

    function renameCatalogCategory(oldName, newName) {
        const cleanNew = String(newName || "").trim();
        const oldKey = normalizeCategoryKey(oldName);
        const newKey = normalizeCategoryKey(cleanNew);
        if (!cleanNew || ["todos", "otros", "ofertas"].includes(newKey)) {
            return { ok: false, reason: "Ingresa un nombre de categoría válido." };
        }
        const current = buildCatalogTaxonomy();
        if (current.some(item => normalizeCategoryKey(item.name) === newKey && normalizeCategoryKey(item.name) !== oldKey)) {
            return { ok: false, reason: `Ya existe una categoría llamada "${cleanNew}".` };
        }
        let renamed = false;
        const next = current.map(item => {
            if (normalizeCategoryKey(item.name) === oldKey) {
                renamed = true;
                return { ...item, name: cleanNew };
            }
            return item;
        });
        if (!renamed) {
            next.push({ name: cleanNew, subcategories: [], custom: true });
        }
        saveCatalogTaxonomy(next);
        return { ok: true, name: cleanNew };
    }

    function deleteCatalogCategory(categoryName) {
        const targetKey = normalizeCategoryKey(categoryName);
        const current = buildCatalogTaxonomy();
        const next = current.filter(item => normalizeCategoryKey(item.name) !== targetKey);
        saveCatalogTaxonomy(next);
        return { ok: true };
    }

    window.SUBLI_SUBCATEGORIES_STORAGE_KEY = SUBCATEGORIES_STORAGE_KEY;
    window.SUBLI_TAXONOMY_STORAGE_KEY = TAXONOMY_STORAGE_KEY;
    window.getSubliCatalogTaxonomy = buildCatalogTaxonomy;
    window.saveSubliCatalogTaxonomy = saveCatalogTaxonomy;
    window.saveSubliCategorySubcategories = saveCategorySubcategories;
    window.addSubliCategory = addCatalogCategory;
    window.renameSubliCategory = renameCatalogCategory;
    window.deleteSubliCategory = deleteCatalogCategory;
    window.SUBLI_CATALOG_TAXONOMY = buildCatalogTaxonomy();

    window.escapeHTML = function (value) {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };
        return String(value ?? "").replace(/[&<>"']/g, character => entities[character]);
    };

    window.sanitizeUrl = function (rawUrl, { allowDataImage = false, allowRelative = true, fallback = "" } = {}) {
        const cleaned = String(rawUrl ?? "").replace(/[\u0000-\u001F\u007F]/g, "").trim();
        if (!cleaned) return fallback;
        if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(cleaned)) {
            return allowDataImage ? cleaned : fallback;
        }
        if (/^(javascript|vbscript|data):/i.test(cleaned)) {
            return fallback;
        }
        if (/^https?:\/\//i.test(cleaned)) {
            try {
                const parsed = new URL(cleaned);
                if (parsed.protocol === "http:" || parsed.protocol === "https:") {
                    return parsed.href;
                }
            } catch {
                return fallback;
            }
            return fallback;
        }
        if (allowRelative && !cleaned.startsWith("//") && !/^[a-z][a-z0-9+.-]*:/i.test(cleaned)) {
            return cleaned;
        }
        return fallback;
    };

    document.querySelectorAll("a[data-whatsapp-link]").forEach(link => {
        link.href = window.SUBLI_WHATSAPP_URL;
    });
})();
