import { useLocation, useNavigate } from "react-router-dom";
import AccountMenu from "./AccountMenu";
import { ArrowLeftIcon, CalendarIcon, HomeIcon } from "./Icon";
import "./AppNavbar.css";

function AppNavbar({ showAccountMenu = true }) {
  const location = useLocation();
  const navigate = useNavigate();
  const pathSegments = location.pathname.split("/");
  const parentPath = pathSegments.slice(0, -1).join("/") || "/";
  const courseListPath = pathSegments.slice(0, 4).join("/");
  const backPath = ["/recuperar-contrasena", "/restablecer-contrasena"].includes(
    location.pathname
  )
    ? "/login"
    : location.state?.backToCourses
      ? courseListPath
      : parentPath;
  const canGoBack = backPath !== "/";

  return (
    <div className="app-navbar-slot">
      <nav className="app-navbar" aria-label="Navegación principal">
        <div className="app-navbar-content">
          {canGoBack && (
            <button
              type="button"
              className="app-navbar-back"
              aria-label="Volver"
              onClick={() => navigate(
                backPath,
                location.state?.backToCourses
                  ? { state: { courseModule: location.state.courseModule } }
                  : undefined
              )}
            >
              <ArrowLeftIcon />
            </button>
          )}
          <span className="app-navbar-brand">Gestión Académica</span>
          {showAccountMenu && (
            <button
              type="button"
              className="app-navbar-schedule-link"
              aria-label="Ver horario semanal"
              aria-current={location.pathname === "/horarios" ? "page" : undefined}
              onClick={() => navigate("/horarios")}
            >
              <CalendarIcon />
              <span className="app-navbar-schedule-label">Horario</span>
            </button>
          )}
          {showAccountMenu && (
            <button
              type="button"
              className="app-navbar-home"
              aria-label="Ir al inicio"
              onClick={() => navigate("/escuelas")}
            >
              <HomeIcon />
              <span className="app-navbar-home-label">Inicio</span>
            </button>
          )}
          {showAccountMenu && <AccountMenu />}
        </div>
      </nav>
    </div>
  );
}

export default AppNavbar;
