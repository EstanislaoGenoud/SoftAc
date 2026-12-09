import { useNavigate } from "react-router-dom";
import { useState } from "react";
import { login, register } from "../services/authService";
import { PlusIcon, StudentIcon, LockIcon, UnlockIcon } from "@/shared/components/Icon";
import { useToast } from "@/shared/components/ToastContext";
import "../styles/Login.css";

function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [isRegistering, setIsRegistering] = useState(false);

    const navigate = useNavigate();
    const toast = useToast();

    async function handleSubmit(event) {
        event.preventDefault();

        if (!email || !password) {
            toast.error("Completá el email y la contraseña.");
            return;
        }

        try {
            if (isRegistering) {
                const nombre = email.split('@')[0];
                await register({ email, password, nombre });
                toast.success("¡Registro exitoso! Iniciando sesión...");
            }
            
            await login(email, password);
            navigate("/escuelas");
            
        } catch (error) {
            toast.error(error.message);
        }
    }

    return (
        <main className="login-page">
            <section className="login-card">
                <div className="login-header">
                    <div className="login-logo">
                        <StudentIcon />
                    </div>
                    <h1>Gestion Academica</h1>
                    <p>Administra tus instituciones, cursos y alumnos desde un solo lugar.</p>
                </div>

                <form className="login-form" onSubmit={handleSubmit}>
                    <div className="floating-field">
                        <input
                            id="email"
                            type="email"
                            placeholder=" "
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                        />
                        <label htmlFor="email">Correo electrónico</label>
                    </div>

                    <div className="floating-field password-input-wrapper">
                        <input
                            id="password"
                            type={showPassword ? "text" : "password"}
                            placeholder=" "
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                        />
                        <label htmlFor="password">Contraseña</label>
                        <button
                            type="button"
                            className="password-visibility-button"
                            onClick={() => setShowPassword((visible) => !visible)}
                            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                            aria-pressed={showPassword}
                        >
                            {showPassword ? <UnlockIcon /> : <LockIcon />}
                        </button>
                    </div>

                    <button type="submit" className="login-submit-button">
                        {isRegistering ? <><PlusIcon /> Crear cuenta</> : "Iniciar sesión"}
                    </button>

                    {!isRegistering && (
                        <button
                            type="button"
                            className="forgot-password-link"
                            onClick={() => navigate("/recuperar-contrasena")}
                        >
                            ¿Olvidaste tu contraseña?
                        </button>
                    )}

                    <button
                        type="button"
                        className="create-account-button"
                        onClick={() => setIsRegistering(!isRegistering)}
                    >
                        {isRegistering ? "¿Ya tienes cuenta? Inicia sesión" : "Crear cuenta nueva"}
                    </button>
                </form>
            </section>
        </main>
    );
}

export default Login;
