import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import SchoolCard from "../components/SchoolCard";
import { getSchools, getSchoolById, getSchoolStudentCount, deleteSchool } from "../services/schoolService";
import { logout } from "@/modules/auth";
import { SchoolIcon, PlusIcon, CalendarIcon } from "@/shared/components/Icon";
import { useToast } from "@/shared/components/ToastContext";
import { fetchAgendaEvents, getTodayAgendaEvents } from "@/modules/agenda";
import "@/modules/agenda/styles/Agenda.css";
import "../styles/Schools.css";

function Schools() {
    const navigate = useNavigate();
    const toast = useToast();
    const [schoolList, setSchoolList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [todayEvents, setTodayEvents] = useState(() => getTodayAgendaEvents());

    async function fetchSchools() {
        setLoading(true);
        setLoadError("");
        try {
            const [schoolsFromService, agendaEvents] = await Promise.all([
                getSchools(),
                fetchAgendaEvents().catch(() => getTodayAgendaEvents()),
            ]);
            setTodayEvents(getTodayAgendaEvents(new Date(), agendaEvents));
            const enrichedSchools = await Promise.all(
                schoolsFromService.map(async (school) => {
                    try {
                        const detail = await getSchoolById(school.id);
                        const courses = Array.isArray(detail.cursos) ? detail.cursos : [];
                        const studentsCount = await getSchoolStudentCount(courses);
                        return { ...school, cursos: courses, students: studentsCount };
                    } catch {
                        return school;
                    }
                })
            );
            setSchoolList(enrichedSchools);
        } catch (error) {
            console.error("Error cargando escuelas:", error);
            setLoadError(error.message);
            if (error.status === 401) {
                await handleLogout();
            }
        } finally {
            setLoading(false);
        }

    }

    useEffect(() => {
        fetchSchools();
    }, []);

    async function handleLogout() {
        await logout(); 
        navigate("/login");
    }

    async function handleDeleteSchoolBackend(id) {
        try {
            await deleteSchool(id);
            setSchoolList((prevList) => prevList.filter((s) => s.id !== id));
            toast.success("Escuela eliminada correctamente.");
        } catch (error) {
            toast.error("Error al eliminar la escuela: " + error.message);
        }
    }

    if (loading) return <p>Cargando escuelas...</p>;

    if (loadError) {
        return (
            <main className="schools-page">
                <p role="alert">No se pudieron cargar las escuelas: {loadError}</p>
                <button onClick={fetchSchools}>Reintentar</button>
            </main>
        );
    }

    return (
        <main className="schools-page">
            <header className="schools-header">

                <p className="greeting">Hola, Docente</p>

                <h1>Mis Escuelas</h1>
                <p className="description">Seleccione una institución para continuar.</p>
                
                <button
                    className="new-school-button"
                    onClick={() => navigate("/escuelas/nueva")}
                >
                     <PlusIcon /> Nueva escuela
                </button>
            </header>

            <section className="schools-list">
                {todayEvents.length > 0 && (
                    <aside className="today-agenda-banner" role="status" aria-label="Eventos agendados para hoy">
                        <div className="today-agenda-info">
                            <strong>
                                <CalendarIcon /> Hoy en tu agenda ({todayEvents.length})
                            </strong>
                            <p>
                                {todayEvents
                                    .slice(0, 3)
                                    .map((ev) => (ev.hora ? `${ev.hora} ${ev.titulo}` : ev.titulo))
                                    .join(" · ")}
                                {todayEvents.length > 3 ? ` y ${todayEvents.length - 3} más` : ""}
                            </p>
                        </div>
                        <button
                            type="button"
                            className="today-agenda-btn"
                            onClick={() => navigate("/agenda")}
                        >
                            Ver agenda
                        </button>
                    </aside>
                )}

                {schoolList.length === 0 ? (
                    <div className="empty-schools">
                        <div className="empty-schools-icon"><SchoolIcon /></div>
                        <h2>No tenés escuelas registradas</h2>
                        <p>Podés agregar tu primera institución para comenzar.</p>
                        <button onClick={() => navigate("/escuelas/nueva")}>
                            + <PlusIcon /> Nueva escuela
                        </button>
                    </div>
                ) : (
                    schoolList.map((school) => (
                        <SchoolCard
                            key={school.id}
                            school={school}
                            onDeleteSchool={handleDeleteSchoolBackend}
                        />
                    ))
                )}
            </section>
        </main>
    );
}

export default Schools;
