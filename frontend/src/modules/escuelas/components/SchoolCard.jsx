import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { EditIcon, TrashIcon } from "@/shared/components/Icon";
import ConfirmModal from "@/shared/components/ConfirmModal";
import "../styles/SchoolCard.css";

function SchoolCard({ school, onDeleteSchool }) {
    const navigate = useNavigate();
    const [confirmOpen, setConfirmOpen] = useState(false);

    const schoolName = school.nombre || school.name;
    const schoolCity = school.ciudad || school.city || "Sin ciudad asignada";
    const coursesCount = school.cursos ? school.cursos.length : (school.courses || 0);
    const studentsCount = school.students || 0;

    return (
        <article className="school-card">
            <h2>{schoolName}</h2>

            <p>{schoolCity}</p>

            <p>
                {coursesCount} cursos . {studentsCount} alumnos
            </p>

            <button onClick={() => navigate(`/escuelas/${school.id}`)}>
                Ingresar
            </button>

            <div className="school-card-actions">
                <button
                    onClick={() => navigate(`/escuelas/${school.id}/editar`)}
                >
                    <EditIcon /> Editar
                </button>

                <button onClick={() => setConfirmOpen(true)}>
                    <TrashIcon /> Eliminar
                </button>
            </div>

            <ConfirmModal
                isOpen={confirmOpen}
                title="Eliminar escuela"
                message={`¿Querés eliminar la escuela "${schoolName}"?`}
                confirmLabel="Eliminar"
                onConfirm={() => {
                    setConfirmOpen(false);
                    onDeleteSchool(school.id);
                }}
                onCancel={() => setConfirmOpen(false)}
            />

        </article>
    );
}

export default SchoolCard;
