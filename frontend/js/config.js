(function () {
    const configuredApiBase = window.SUBLI_API_BASE;
    const hostname = window.location.hostname;
    const isFileProtocol = window.location.protocol === "file:";
    const isLocalHost = ["localhost", "127.0.0.1", "192.168.100.28"].includes(hostname);
    const isLocalDevelopment = isFileProtocol || isLocalHost;
    const localApiHost = isFileProtocol ? "localhost" : hostname;
    const defaultApiBase = isLocalDevelopment
        ? `http://${localApiHost}:8080`
        : window.location.origin;
    const selectedApiBase = isLocalDevelopment
        ? defaultApiBase
        : (configuredApiBase || defaultApiBase);

    window.SUBLI_API_BASE = String(selectedApiBase)
        .trim()
        .replace(/\/+$/, "")
        .replace(/\/api$/i, "");
    window.SUBLI_API_URL = `${window.SUBLI_API_BASE}/api`;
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
    const configuredWhatsapp = String(savedSettings.whatsapp || "").replace(/\D/g, "");
    window.SUBLI_WHATSAPP_NUMBER = configuredWhatsapp || "51912689377";
    window.SUBLI_WHATSAPP_URL = `https://wa.me/${window.SUBLI_WHATSAPP_NUMBER}`;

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

    document.querySelectorAll("a[data-whatsapp-link]").forEach(link => {
        link.href = window.SUBLI_WHATSAPP_URL;
    });
})();
