import { API_URL } from '../../../shared/config/api.js';
const COURSE_MATERIAS_STORAGE_KEY = 'softac_course_materias';
const COURSE_CURSO_MATERIA_IDS_KEY = 'softac_course_curso_materias';

function getAuthHeaders() {
    const token = localStorage.getItem("token");
    return {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
    };
}

function readCourseMateriasMap() {
    try {
        const raw = localStorage.getItem(COURSE_MATERIAS_STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

export function saveCourseMateria(courseId, nombreMateria) {
    if (!courseId || !nombreMateria) return;
    try {
        const map = readCourseMateriasMap();
        map[courseId] = nombreMateria;
        localStorage.setItem(COURSE_MATERIAS_STORAGE_KEY, JSON.stringify(map));
    } catch {
        // Ignorar errores de almacenamiento local
    }
}

export function getSavedCourseMateria(courseId) {
    if (!courseId) return null;
    const map = readCourseMateriasMap();
    return map[courseId] || null;
}

function readCursoMateriaIdsMap() {
    try {
        const raw = localStorage.getItem(COURSE_CURSO_MATERIA_IDS_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

export function saveCursoMateriaId(courseId, cursoMateriaId) {
    if (!courseId || !cursoMateriaId) return;
    try {
        const map = readCursoMateriaIdsMap();
        map[courseId] = cursoMateriaId;
        localStorage.setItem(COURSE_CURSO_MATERIA_IDS_KEY, JSON.stringify(map));
    } catch {
        // Ignorar errores de almacenamiento local
    }
}

export function getSavedCursoMateriaId(courseId) {
    if (!courseId) return null;
    const map = readCursoMateriaIdsMap();
    return map[courseId] || null;
}

export async function getCoursesBySchool(schoolId) {
    const response = await fetch(`${API_URL}/cursos/escuela/${schoolId}`, {
        method: 'GET',
        headers: getAuthHeaders()
    });
    if (!response.ok) throw new Error('Error al obtener cursos');
    return await response.json();
}

export async function getCourseById(courseId) {
    const response = await fetch(`${API_URL}/cursos/${courseId}`, {
        method: 'GET',
        headers: getAuthHeaders()
    });
    if (!response.ok) throw new Error('Error al obtener detalle del curso');
    return await response.json();
}

export async function createCourse(data) {
    const response = await fetch(`${API_URL}/cursos`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(data)
    });
    if (!response.ok) throw new Error('Error al crear curso');
    const result = await response.json();
    saveCourseMateria(result?.curso?.id, result?.materia?.nombre || data.nombreMateria);
    saveCursoMateriaId(result?.curso?.id, result?.cursoMateria?.id);
    return result;
}
