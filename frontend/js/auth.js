(function () {
    const hostname = window.location.hostname || "localhost";
    const localHosts = ["localhost", "127.0.0.1", "192.168.100.28"];
    const apiBase = window.location.protocol === "file:"
        ? "http://localhost:8080"
        : localHosts.includes(hostname)
            ? `http://${hostname}:8080`
            : window.SUBLI_API_BASE;
    const loginPath = "/api/auth/login";
    const safeMethods = ["GET", "HEAD", "OPTIONS", "TRACE"];
    let csrf = null;

    class SubliAuthError extends Error {
        constructor(status, message) {
            super(message);
            this.name = "SubliAuthError";
            this.status = status;
        }
    }

    function redirectToLogin() {
        if (window.location.pathname.endsWith("/admin.html")) {
            window.location.replace("login.html");
        }
    }

    async function refreshCsrfToken() {
        const response = await fetch(`${apiBase}/api/auth/csrf`, {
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

        if (!safeMethods.includes(method)) {
            if (!csrf) {
                await refreshCsrfToken();
            }
            headers.set(csrf.headerName, csrf.token);
        }

        const response = await fetch(`${apiBase}${path}`, {
            ...options,
            method,
            headers,
            credentials: "include",
            redirect: "error"
        });

        if (response.status === 401 && path !== loginPath) {
            csrf = null;
            redirectToLogin();
            throw new SubliAuthError(401, "La sesión administrativa expiró.");
        }

        if (response.status === 403 && !safeMethods.includes(method)) {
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
        const credentials = btoa(`${username}:${password}`);
        const validation = await fetch(`${apiBase}/api/auth/session`, {
            method: "GET",
            credentials: "include",
            redirect: "error",
            headers: {
                "Accept": "application/json",
                "Authorization": `Basic ${credentials}`
            }
        });

        if (!validation.ok) {
            return validation;
        }

        const form = new URLSearchParams({ username, password });
        const response = await request(loginPath, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: form
        });

        if (response.ok) {
            await refreshCsrfToken();
        }

        return response;
    }

    async function logout() {
        const response = await request("/logout", { method: "POST" });
        csrf = null;
        return response;
    }

    window.SubliAuth = {
        apiBase,
        SubliAuthError,
        login,
        logout,
        refreshCsrfToken,
        request
    };
})();
