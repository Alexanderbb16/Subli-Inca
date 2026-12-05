(function () {
    const hostname = window.location.hostname || "localhost";
    const localHosts = ["localhost", "127.0.0.1", "192.168.100.28"];
    const apiBase = window.location.protocol === "file:"
        ? "http://localhost:8080"
        : localHosts.includes(hostname)
            ? `http://${hostname}:8080`
            : window.SUBLI_API_BASE;
    const loginPath = "/api/auth/login";
    const tokenLoginPath = "/api/auth/token-login";
    const AUTH_TOKEN_KEY = "subli_auth_token";
    const safeMethods = ["GET", "HEAD", "OPTIONS", "TRACE"];
    const DEFAULT_TIMEOUT_MS = 30000;
    let csrf = null;

    function getAuthToken() {
        try {
            return String(localStorage.getItem(AUTH_TOKEN_KEY) || "").trim();
        } catch {
            return "";
        }
    }

    function setAuthToken(token) {
        try {
            if (token && String(token).trim()) {
                localStorage.setItem(AUTH_TOKEN_KEY, String(token).trim());
            } else {
                localStorage.removeItem(AUTH_TOKEN_KEY);
            }
        } catch {
            // Ignorar si localStorage no está disponible
        }
    }

    function clearAuthToken() {
        setAuthToken("");
    }

    class SubliAuthError extends Error {
        constructor(status, message, { isTimeout = false, isNetwork = false } = {}) {
            super(message);
            this.name = "SubliAuthError";
            this.status = status;
            this.isTimeout = isTimeout;
            this.isNetwork = isNetwork;
        }
    }

    async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        const timerId = controller
            ? window.setTimeout(() => controller.abort(), timeoutMs)
            : null;
        try {
            return await fetch(url, controller ? { ...options, signal: controller.signal } : options);
        } catch (error) {
            if (error && error.name === "AbortError") {
                throw new SubliAuthError(
                    0,
                    "Conectando con el servidor, intenta nuevamente en unos segundos...",
                    { isTimeout: true }
                );
            }
            throw new SubliAuthError(
                0,
                "Conectando con el servidor, intenta nuevamente en unos segundos...",
                { isNetwork: true }
            );
        } finally {
            if (timerId !== null) {
                window.clearTimeout(timerId);
            }
        }
    }

    function redirectToLogin() {
        if (window.location.pathname.endsWith("/admin.html")) {
            window.location.replace("login.html");
        }
    }

    async function refreshCsrfToken() {
        const response = await fetchWithTimeout(`${apiBase}/api/auth/csrf`, {
            method: "GET",
            credentials: "include",
            redirect: "error",
            headers: { "Accept": "application/json" }
        });

        if (!response.ok) {
            throw new SubliAuthError(response.status, "No se pudo obtener el token CSRF.");
        }

        csrf = await response.json();
        return csrf;
    }

    async function request(path, options = {}, csrfRetry = false) {
        const method = (options.method || "GET").toUpperCase();
        const headers = new Headers(options.headers || {});
        const token = getAuthToken();

        if (token && path !== tokenLoginPath && path !== loginPath) {
            headers.set("Authorization", `Bearer ${token}`);
        }

        if (!safeMethods.includes(method) && !headers.has("Authorization") && path !== tokenLoginPath) {
            if (!csrf) {
                await refreshCsrfToken();
            }
            headers.set(csrf.headerName, csrf.token);
        }

        const response = await fetchWithTimeout(`${apiBase}${path}`, {
            ...options,
            method,
            headers,
            credentials: "include",
            redirect: "error"
        });

        if (response.status === 401 && path !== loginPath && path !== tokenLoginPath) {
            csrf = null;
            clearAuthToken();
            redirectToLogin();
            throw new SubliAuthError(401, "La sesión administrativa expiró.");
        }

        if (response.status === 403 && !safeMethods.includes(method) && !headers.has("Authorization")) {
            if (!csrfRetry) {
                csrf = null;
                await refreshCsrfToken();
                return request(path, options, true);
            }
            throw new SubliAuthError(403, "La solicitud fue rechazada por CSRF o falta de permisos.");
        }

        if (response.status === 403) {
            throw new SubliAuthError(403, "No tienes permiso para realizar esta operación.");
        }

        return response;
    }

    async function login(username, password) {
        csrf = null;
        clearAuthToken();
        const normalizedUsername = String(username || "").trim().toLowerCase();
        const response = await fetchWithTimeout(`${apiBase}${tokenLoginPath}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Accept": "application/json"
            },
            credentials: "include",
            redirect: "error",
            body: JSON.stringify({ username: normalizedUsername, password })
        });

        if (response.ok) {
            try {
                const cloned = response.clone();
                const data = await cloned.json();
                if (data && typeof data.token === "string" && data.token.trim()) {
                    setAuthToken(data.token.trim());
                }
            } catch {
                // Respuesta sin cuerpo JSON
            }
        }

        return response;
    }

    async function logout() {
        try {
            const response = await request("/logout", { method: "POST" });
            return response;
        } finally {
            csrf = null;
            clearAuthToken();
        }
    }

    window.SubliAuth = {
        apiBase,
        SubliAuthError,
        getAuthToken,
        clearAuthToken,
        login,
        logout,
        refreshCsrfToken,
        request
    };
})();
