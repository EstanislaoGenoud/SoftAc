import { useEffect, useRef, useState } from "react";
import { ExternalLinkIcon, LogoutIcon, MenuIcon, StudentIcon } from "./Icon";
import { logout } from "@/modules/auth";
import { useNavigate } from "react-router-dom";

const ABC_URL =
  "https://login.abc.gob.ar/nidp/idff/sso?id=ABC-Form&sid=0&option=credential&sid=0&target=https://menu.abc.gob.ar/";
const TEACHER_PROFILE_STORAGE_KEY = "softac_teacher_profile";
const EMPTY_PROFILE = {
  nombre: "",
  apellido: "",
  email: "",
  dni: "",
  telefono: "",
  legajo: "",
};

function readTeacherProfile() {
  try {
    const raw = localStorage.getItem(TEACHER_PROFILE_STORAGE_KEY);
    return raw ? { ...EMPTY_PROFILE, ...JSON.parse(raw) } : EMPTY_PROFILE;
  } catch {
    return EMPTY_PROFILE;
  }
}

function AccountMenu() {
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profile, setProfile] = useState(readTeacherProfile);
  const [profileDraft, setProfileDraft] = useState(readTeacherProfile);
  const [profileSavedMsg, setProfileSavedMsg] = useState("");
  const [theme, setTheme] = useState(
    () => localStorage.getItem("theme") || "light"
  );
  const menuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  function toggleDarkMode() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
  }

  function handleOpenProfile() {
    const current = readTeacherProfile();
    setProfile(current);
    setProfileDraft(current);
    const hasAnyData = Object.values(current).some((val) => String(val).trim() !== "");
    setIsEditingProfile(!hasAnyData);
    setProfileSavedMsg("");
    setProfileOpen(true);
    setOpen(false);
  }

  function handleSaveProfile(event) {
    event.preventDefault();
    const cleaned = {
      nombre: profileDraft.nombre.trim(),
      apellido: profileDraft.apellido.trim(),
      email: profileDraft.email.trim(),
      dni: profileDraft.dni.trim(),
      telefono: profileDraft.telefono.trim(),
      legajo: profileDraft.legajo.trim(),
    };
    try {
      localStorage.setItem(TEACHER_PROFILE_STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // Ignorar errores de almacenamiento local
    }
    setProfile(cleaned);
    setProfileDraft(cleaned);
    setIsEditingProfile(false);
    setProfileSavedMsg("Datos guardados correctamente.");
  }

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="account-menu" ref={menuRef}>
      <button
        type="button"
        className="account-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Abrir menú"
        onClick={() => setOpen((v) => !v)}
      >
        <MenuIcon />
      </button>

      {open && (
        <div className="account-menu-panel" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={handleOpenProfile}
            className="account-menu-item"
          >
            <StudentIcon /> Datos del profesor
          </button>
          <a
            href={ABC_URL}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            className="account-menu-item account-menu-link"
            onClick={() => setOpen(false)}
          >
            <ExternalLinkIcon /> ABC
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={toggleDarkMode}
            className="account-menu-item"
          >
            {theme === "dark" ? "Modo claro" : "Modo oscuro"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={handleLogout}
            className="account-menu-item"
          >
            <LogoutIcon /> Cerrar sesión
          </button>
        </div>
      )}

      {profileOpen && (
        <div
          className="teacher-profile-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="teacher-profile-title"
          onClick={() => setProfileOpen(false)}
        >
          <div
            className="teacher-profile-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="teacher-profile-header">
              <h2 id="teacher-profile-title">Datos del profesor</h2>
              <button
                type="button"
                className="teacher-profile-close"
                aria-label="Cerrar"
                onClick={() => setProfileOpen(false)}
              >
                ×
              </button>
            </header>

            {isEditingProfile ? (
              <form className="teacher-profile-form" onSubmit={handleSaveProfile}>
                <div className="teacher-profile-grid">
                  <label>
                    Nombre
                    <input
                      type="text"
                      value={profileDraft.nombre}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, nombre: e.target.value }))}
                      placeholder="Ej: María"
                    />
                  </label>
                  <label>
                    Apellido
                    <input
                      type="text"
                      value={profileDraft.apellido}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, apellido: e.target.value }))}
                      placeholder="Ej: Gómez"
                    />
                  </label>
                  <label>
                    Correo electrónico
                    <input
                      type="email"
                      value={profileDraft.email}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, email: e.target.value }))}
                      placeholder="docente@abc.gob.ar"
                    />
                  </label>
                  <label>
                    DNI / CUIL
                    <input
                      type="text"
                      value={profileDraft.dni}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, dni: e.target.value }))}
                      placeholder="Ej: 30.123.456"
                    />
                  </label>
                  <label>
                    Teléfono
                    <input
                      type="tel"
                      value={profileDraft.telefono}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, telefono: e.target.value }))}
                      placeholder="Ej: 11 5555-5555"
                    />
                  </label>
                  <label>
                    Legajo / Cargo
                    <input
                      type="text"
                      value={profileDraft.legajo}
                      onChange={(e) => setProfileDraft((p) => ({ ...p, legajo: e.target.value }))}
                      placeholder="Ej: Titular / Leg. 12345"
                    />
                  </label>
                </div>

                <div className="teacher-profile-actions">
                  <button type="button" className="teacher-btn-secondary" onClick={() => setIsEditingProfile(false)}>
                    Cancelar
                  </button>
                  <button type="submit" className="teacher-btn-primary">
                    Guardar datos
                  </button>
                </div>
              </form>
            ) : (
              <div className="teacher-profile-view">
                {profileSavedMsg && (
                  <p className="teacher-profile-saved" role="status">{profileSavedMsg}</p>
                )}
                <dl className="teacher-profile-list">
                  <div>
                    <dt>Nombre y apellido</dt>
                    <dd>{[profile.nombre, profile.apellido].filter(Boolean).join(" ") || "No cargado"}</dd>
                  </div>
                  <div>
                    <dt>Correo electrónico</dt>
                    <dd>{profile.email || "No cargado"}</dd>
                  </div>
                  <div>
                    <dt>DNI / CUIL</dt>
                    <dd>{profile.dni || "No cargado"}</dd>
                  </div>
                  <div>
                    <dt>Teléfono</dt>
                    <dd>{profile.telefono || "No cargado"}</dd>
                  </div>
                  <div>
                    <dt>Legajo / Cargo</dt>
                    <dd>{profile.legajo || "No cargado"}</dd>
                  </div>
                </dl>

                <div className="teacher-profile-actions">
                  <button
                    type="button"
                    className="teacher-btn-primary"
                    onClick={() => {
                      setProfileDraft(profile);
                      setProfileSavedMsg("");
                      setIsEditingProfile(true);
                    }}
                  >
                    Editar datos
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default AccountMenu;
