const formularioLogin = document.getElementById("login-form");
const inputUsuario = document.getElementById("usuario");
const inputContrasena = document.getElementById("contrasena");
const botonSubmit = document.getElementById("login-submit");
const textoBoton = botonSubmit ? botonSubmit.querySelector(".btn-label") : null;
const cargandoBoton = botonSubmit ? botonSubmit.querySelector(".btn-loading") : null;
const botonMostrarContrasena = document.getElementById("toggle-password");
const avisoBloqMayus = document.getElementById("caps-lock-warning");
const mensajeError = document.getElementById("login-error");

let enviando = false;

function establecerEstadoCarga(cargando) {
    enviando = cargando;
    if (botonSubmit) {
        botonSubmit.disabled = cargando;
        botonSubmit.setAttribute("aria-busy", String(cargando));
    }
    if (textoBoton && cargandoBoton) {
        textoBoton.hidden = cargando;
        cargandoBoton.hidden = !cargando;
    }
}

function actualizarAvisoBloqMayus(event) {
    if (!avisoBloqMayus || typeof event.getModifierState !== "function") {
        return;
    }
    const activo = Boolean(event.getModifierState("CapsLock"));
    avisoBloqMayus.hidden = !activo;
}

if (botonMostrarContrasena && inputContrasena) {
    botonMostrarContrasena.addEventListener("click", function () {
        const mostrar = inputContrasena.type === "password";
        inputContrasena.type = mostrar ? "text" : "password";
        botonMostrarContrasena.setAttribute("aria-pressed", String(mostrar));
        botonMostrarContrasena.setAttribute(
            "aria-label",
            mostrar ? "Ocultar contraseña" : "Mostrar contraseña"
        );

        const icono = botonMostrarContrasena.querySelector("i");
        if (icono) {
            icono.classList.toggle("fa-eye", !mostrar);
            icono.classList.toggle("fa-eye-slash", mostrar);
        }

        inputContrasena.focus();
    });
}

if (inputContrasena && avisoBloqMayus) {
    inputContrasena.addEventListener("keydown", actualizarAvisoBloqMayus);
    inputContrasena.addEventListener("keyup", actualizarAvisoBloqMayus);
    inputContrasena.addEventListener("blur", function () {
        avisoBloqMayus.hidden = true;
    });
}

[inputUsuario, inputContrasena].forEach(campo => {
    if (!campo) {
        return;
    }
    campo.addEventListener("input", function () {
        if (mensajeError && mensajeError.textContent) {
            mensajeError.textContent = "";
        }
    });
});

if (formularioLogin) {
    formularioLogin.addEventListener("submit", function (event) {
        event.preventDefault();

        if (enviando) {
            return;
        }

        mensajeError.textContent = "";

        const usuario = inputUsuario.value.trim().toLowerCase();
        const contrasena = inputContrasena.value;

        if (!usuario || !contrasena) {
            mensajeError.textContent = "Ingresa tu usuario y contraseña para continuar.";
            if (!usuario) {
                inputUsuario.focus();
            } else {
                inputContrasena.focus();
            }
            return;
        }

        establecerEstadoCarga(true);

        window.SubliAuth.login(usuario, contrasena)
            .then(async response => {
                if (!response.ok) {
                    let serverMessage = "No se pudo completar el inicio de sesión.";
                    try {
                        const data = await response.json();
                        if (data && typeof data.message === "string" && data.message.trim()) {
                            serverMessage = data.message.trim();
                        }
                    } catch {
                        // Respuesta sin cuerpo JSON
                    }
                    throw new window.SubliAuth.SubliAuthError(
                        response.status,
                        serverMessage
                    );
                }
                window.location.href = "admin.html";
            })
            .catch(error => {
                establecerEstadoCarga(false);

                if (error.status === 429) {
                    mensajeError.textContent = error.message || "Demasiados intentos fallidos. Por seguridad, espera unos minutos antes de volver a intentar.";
                } else if (error.status === 401) {
                    mensajeError.textContent = "Usuario o contraseña incorrectos. Verifica tus datos e intenta nuevamente.";
                } else if (error.status === 403) {
                    mensajeError.textContent = "Tu navegador bloqueó la cookie de sesión (CSRF). Abre el enlace directamente en Chrome o Safari fuera de WhatsApp e intenta otra vez.";
                } else if (error.status === 404) {
                    mensajeError.textContent = "No se encontró el endpoint de acceso (/api/auth/login). Verifica que el backend esté actualizado.";
                } else if (error.isTimeout || error.isNetwork || error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504) {
                    mensajeError.textContent = "Conectando con el servidor, intenta nuevamente en unos segundos...";
                } else if (Number.isInteger(error.status)) {
                    mensajeError.textContent = `El servidor de acceso respondió con un error (${error.status}). Intenta más tarde.`;
                } else {
                    mensajeError.textContent = "Conectando con el servidor, intenta nuevamente en unos segundos...";
                }
            });
    });
}
