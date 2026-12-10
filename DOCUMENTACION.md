# Documentación del Sistema - SoftAcademic

## 1. Descripción general

**SoftAcademic** es una aplicación web orientada a la gestión académica docente. Permite centralizar en una sola plataforma el trabajo cotidiano de un profesor que dicta clases en una o varias instituciones educativas: administración de escuelas, cursos, materias y alumnos; registro de clases y asistencia; carga de evaluaciones y calificaciones; detección temprana de alertas; organización de horarios semanales y agenda; y generación de reportes descargables.

El sistema fue diseñado bajo un enfoque **multi-tenant con base de datos por usuario**, de modo que cada docente cuenta con su propio entorno de datos aislado y gestiona sus instituciones, cursos y registros de forma independiente.

---

## 2. Arquitectura del sistema

SoftAcademic sigue una arquitectura cliente-servidor desacoplada compuesta por tres capas principales:

```text
+-------------------------------+        HTTP / REST (JSON + JWT)        +---------------------------------+
|         Frontend SPA          | <------------------------------------> |           Backend API           |
|   React 19 + Vite + Router    |                                        |    NestJS 12 + TypeORM 0.3      |
|   (Nginx en contenedor)       |                                        |    Swagger en /api/docs         |
+-------------------------------+                                        +----------------+----------------+
                                                                                          |
                                                                                          v
                                                                 +------------------------+------------------------+
                                                                 |                  MySQL 8.0                      |
                                                                 |                                                 |
                                                                 |  +------------------+   +--------------------+  |
                                                                 |  |   sistema_db     |   | tenant_<uuid_1>    |  |
                                                                 |  | (usuarios y      |   | tenant_<uuid_2>    |  |
                                                                 |  |  tenants)        |   | ... (1 DB/docente) |  |
                                                                 |  +------------------+   +--------------------+  |
                                                                 +-------------------------------------------------+
```

### Aislamiento Multi-Tenant (Database-per-Tenant)

1. **Base de datos central (`sistema_db`)**: almacena las cuentas de usuario (`usuarios`) y el mapeo hacia su base de datos individual (`tenants`).
2. **Aprovisionamiento automático**: al registrarse un docente mediante `POST /auth/register`, el backend crea automáticamente una base de datos física con nombre `tenant_<uuid>` e inicializa su esquema.
3. **Resolución por solicitud**: al iniciar sesión, el token JWT emitido incluye el campo `tenantDbName`. En cada petición autenticada (protegida por `JwtAuthGuard`), `TenantConnectionProvider` y `TenantConnectionManager` resuelven y reutilizan el `DataSource` de TypeORM correspondiente al docente autenticado.

### Seguridad y validaciones globales

- **Validación de entrada**: `ValidationPipe` global con `whitelist: true` y `forbidNonWhitelisted: true`, descartando y rechazando propiedades no declaradas en los DTOs.
- **Autenticación**: contraseñas almacenadas con hash `bcrypt` y sesiones mediante JWT (`passport-jwt`).
- **Cierre de sesión**: invalidación de tokens activos mediante `TokenBlacklistService`.
- **Recuperación de contraseña**: generación de token temporal firmado con clave independiente (`JWT_RESET_SECRET`) y expiración acotada (15 minutos).
- **CORS**: habilitado para permitir peticiones desde el cliente web.

---

## 3. Tecnologías utilizadas

### Backend
- **Framework**: NestJS 12 (TypeScript 6, módulos ESM)
- **ORM**: TypeORM 0.3
- **Base de datos**: MySQL 8 (`mysql2`)
- **Autenticación y seguridad**: `@nestjs/jwt`, `passport-jwt`, `bcrypt`
- **Validación**: `class-validator`, `class-transformer`
- **Documentación API**: Swagger / OpenAPI (`@nestjs/swagger`)
- **Pruebas y calidad**: Vitest 4, Oxlint

### Frontend
- **Librería UI**: React 19
- **Empaquetador**: Vite 8
- **Enrutamiento**: React Router DOM 7
- **Estilos**: CSS modular organizado por módulo de dominio
- **Pruebas y calidad**: `node --test`, Oxlint

### Infraestructura
- **Contenedores**: Docker (builds multi-stage sobre `node:24-slim` y `nginx:alpine`)
- **Orquestación local**: Docker Compose (`mysql`, `backend`, `frontend`)

---

## 4. Estructura del proyecto

```text
SoftAcademic/
├── backend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── main.ts                     # Arranque, CORS, ValidationPipe y Swagger
│       ├── app.module.ts               # Módulo raíz y conexión a sistema_db
│       └── modules/
│           ├── auth/                   # Registro, login, logout, reset de contraseña
│           ├── tenant/                 # Gestión de conexiones y creación de DBs por tenant
│           ├── escuelas/               # CRUD de escuelas
│           ├── cursos/                 # Cursos, materias y períodos lectivos
│           ├── alumnos/                # Alumnos, búsqueda, inscripciones, perfil e historial
│           ├── clases/                 # Registro de clases, última clase y observaciones
│           ├── asistencias/            # Asistencia masiva, estados, porcentajes y riesgo
│           ├── evaluaciones/           # Evaluaciones, calificaciones, recuperatorios y promedios
│           ├── alertas/                # Configuración y detección de alertas tempranas
│           ├── reportes/               # Consulta centralizada y exportación de reportes
│           ├── horarios/               # Horarios semanales, conflictos y clase actual
│           └── agenda/                 # Eventos y recordatorios de la agenda docente
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf                      # Configuración SPA para producción en Nginx
│   ├── package.json
│   └── src/
│       ├── shared/
│       │   ├── config/api.js           # URL base de la API (VITE_API_URL)
│       │   ├── services/               # Servicio centralizado y caché académica
│       │   ├── components/             # Navbar, modales, menú de cuenta, notificaciones
│       │   └── styles/                 # Estilos globales y variables
│       └── modules/
│           ├── auth/                   # Login, registro y recuperación de contraseña
│           ├── escuelas/               # Listado y administración de escuelas
│           ├── cursos/                 # Vista general del curso y acceso rápido
│           ├── alumnos/                # Gestión de alumnos, ficha y evolución
│           ├── asistencias/            # Toma de asistencia, historial y alumnos en riesgo
│           ├── evaluaciones/           # Evaluaciones, carga de notas y promedios
│           ├── tareas/                 # Gestión de trabajos prácticos y entregas
│           ├── reportes/               # Hub de reportes y exportación CSV / PDF
│           ├── horarios/               # Configuración de horarios, grilla semanal y clase actual
│           └── agenda/                 # Calendario mensual y recordatorios diarios
├── ScriptsDDBB/
│   ├── Usuarios_Tenants.sql            # Esquema de referencia de sistema_db
│   └── demoTenant.sql                  # Esquema de referencia de un tenant
└── docker-compose.yml                  # Orquestación de MySQL, Backend y Frontend
```

---

## 5. Modelo de datos

### 5.1 Base de datos central (`sistema_db`)

| Tabla | Propósito | Campos principales |
| :--- | :--- | :--- |
| `usuarios` | Cuentas de docentes registrados | `id`, `email`, `password_hash`, `nombre`, `zona_horaria`, `activo`, `created_at`, `updated_at` |
| `tenants` | Relación entre usuario y base de datos aislada | `id`, `usuario_id`, `db_name`, `estado`, `created_at` |

### 5.2 Base de datos del tenant (`tenant_<uuid>`)

El esquema de cada docente contiene 13 tablas principales agrupadas por dominio:

**Estructura académica**
- `escuelas`: establecimientos educativos (`nombre`, `nivel`, `direccion`, `color`).
- `periodos_lectivos`: ciclos lectivos (`anio`, `fecha_inicio`, `fecha_fin`, `activo`).
- `cursos`: divisiones o años escolares pertenecientes a una escuela (`nombre`, `anio`, `turno`).
- `materias`: asignaturas dictadas (`nombre`).
- `cursos_materias`: relación entre un curso, una materia y un período lectivo. Es la unidad sobre la que se dictan clases y horarios.

**Alumnos e inscripciones**
- `alumnos`: datos personales del estudiante (`nombre`, `apellido`, `dni`, `email`, `fecha_nacimiento`, `observaciones_generales`).
- `inscripciones`: vincula `alumno_id` con `curso_id` indicando fecha de alta y estado (`REGULAR`, `LIBRE`, `BAJA`).

**Horarios, clases y asistencia**
- `horarios`: franjas semanales asociadas a `curso_materia_id` (`dia_semana`, `hora_inicio`, `hora_fin`).
- `clases`: dictados concretos vinculados a `curso_materia_id` y opcionalmente a `horario_id` (`fecha`, `tema`, `observaciones`, `estado`: `DICTADA`, `SUSPENDIDA`, `FERIADO`).
- `asistencias`: registro de asistencia por clase y alumno con restricción de unicidad `(clase_id, alumno_id)` y estado (`PRESENTE`, `MEDIA_FALTA`, `AUSENTE`, `AUSENTE_CON_CERTIFICADO`).

**Evaluaciones y calificaciones**
- `evaluaciones`: instancias evaluativas del curso (`titulo`, `tipo`, `fecha`, `ponderacion`, `es_recuperatorio`, `evaluacion_original_id`).
- `calificaciones`: nota asignada a un alumno en una evaluación (`modelo`: `cuantitativo` o `cualitativo`, `valor_numerico`, `valor_conceptual`, `observacion`).
- `configuracion_evaluaciones`: parámetros por curso (`modelo` de calificación y `modo_recuperatorio`: `mayor` o `promedio`).

**Alertas y agenda**
- `configuracion_alertas`: umbrales por curso para inasistencias consecutivas y bajo rendimiento.
- `alertas`: alertas generadas por alumno y curso (`tipo`, `severidad`, `estado`, `mensaje`, `detalles` en JSON).
- `agenda_eventos`: recordatorios y fechas relevantes del docente (`titulo`, `fecha`, `tipo`, `hora`, `escuela_curso`, `detalle`).

---

## 6. Módulos funcionales y reglas de negocio

### 6.1 Autenticación y cuenta docente
Permite crear cuentas nuevas (aprovisionando automáticamente su base de datos), iniciar sesión, cerrar sesión invalidando el token activo y restablecer la contraseña mediante un token temporal.

### 6.2 Escuelas, cursos y alumnos
- Alta, edición, consulta y eliminación de escuelas.
- Creación de cursos dentro de una escuela, generando en una sola operación el curso, la materia, el período lectivo activo y la relación `curso_materia`.
- Inscripción de alumnos en cursos, búsqueda global por texto, visualización de perfil individual e historial académico.

### 6.3 Clases y asistencias
- Registro de clases con fecha, tema, observaciones y estado (`DICTADA`, `SUSPENDIDA`, `FERIADO`), además de consulta rápida de la última clase dictada.
- Toma de asistencia masiva por clase evitando duplicados mediante restricción única `(clase_id, alumno_id)` y soporte de modificación posterior con registro de fecha de actualización.
- **Cálculo del porcentaje de asistencia**:
  - Se excluyen las clases en estado `SUSPENDIDA`.
  - Cada registro pondera según su estado:
    - `PRESENTE`: `1.0`
    - `AUSENTE_CON_CERTIFICADO`: `1.0`
    - `MEDIA_FALTA`: `0.5`
    - `AUSENTE`: `0.0`
  - Fórmula:

$$\text{Porcentaje de asistencia} = \frac{\sum \text{peso del estado}}{\text{total de clases computables}} \times 100$$

- **Detección de riesgo de inasistencia**: identifica automáticamente a los alumnos cuyo porcentaje está por debajo del umbral configurado para el curso.

### 6.4 Evaluaciones, calificaciones y cálculo unificado de promedios
- Tipos de evaluación soportados: `Examen`, `Trabajo práctico`, `Oral` y `Recuperatorio`.
- Soporta calificaciones **cuantitativas** (escala numérica) y **cualitativas** con equivalencia numérica para los cálculos:
  - `Muy bueno` = `10`
  - `Bueno` = `8`
  - `Regular` = `6`
  - `Insuficiente` = `3`
- **Cálculo unificado de promedios**: tanto el backend (`promedios.util.ts`, compartido por Evaluaciones, Alertas y Reportes) como el frontend aplican la misma regla:
  - Se consideran únicamente las evaluaciones originales que tengan `ponderacion > 0` y una calificación válida cargada. Las evaluaciones con ponderación `0%` se ignoran en el promedio.
  - Si un alumno aún no tiene todas las evaluaciones cargadas (las ponderaciones calificadas suman menos del `100%`), se calcula y muestra el **promedio parcial ponderado** dividiendo sobre la suma de ponderaciones efectivamente evaluadas.
  - Cuando existe un recuperatorio asociado a una evaluación original, se toma el recuperatorio más reciente con nota válida y se combina con la nota original según la configuración del curso (`mayor` o `promedio`).
  - El **promedio general del curso** es el promedio aritmético simple de los promedios válidos de sus alumnos.

### 6.5 Alertas tempranas
- **Inasistencias consecutivas**: analiza la secuencia cronológica de asistencias y dispara alertas al superar el primer o segundo umbral configurado para el curso.
- **Bajo rendimiento**: evalúa el promedio vigente de cada alumno frente a los límites configurables de bajo rendimiento y rendimiento crítico.
- Cada alerta registra severidad (`MEDIO`, `ALTO`, `CRITICO`) y ciclo de vida (`ACTIVA`, `REVISADA`, `DESCARTADA`).

### 6.6 Reportes y centralización de datos
- Un endpoint centralizado consolida en una única fuente de verdad los datos del curso, alumnos, asistencias, evaluaciones, promedios y alertas para evitar inconsistencias entre vistas.
- Tipos de reporte disponibles:
  - **Reporte de asistencia** (por curso o por alumno).
  - **Reporte de calificaciones** (por curso o por alumno).
  - **Reporte integral del alumno** (datos personales, asistencia, calificaciones, promedio, observaciones e historial).
- Formatos de salida: `json`, `csv` (compatible con planillas de cálculo mediante codificación UTF-8 con BOM) y `html` preparado para impresión o guardado como PDF desde el navegador.

### 6.7 Horarios semanales y detección automática de la clase actual
- Registro de franjas horarias por curso/materia con validaciones de negocio:
  - Días permitidos: lunes a sábado.
  - Rango horario permitido: `07:00` a `23:00`.
  - Duración mínima de bloque: `30` minutos.
  - Detección automática de superposiciones entre cursos del mismo docente antes de guardar.
- **Detección de clase actual**: a partir de la fecha, día de la semana y hora vigentes, el sistema clasifica el estado en:
  - `EN_CURSO`: existe una clase activa en ese horario (incluye una ventana de anticipación de 10 minutos antes del inicio).
  - `PROXIMA`: indica el próximo bloque programado del día.
  - `SIN_CLASE`: no hay clases asignadas en la franja actual.
  - `CONFLICTO`: existen múltiples bloques coincidentes para que el docente elija a cuál acceder.
- **Acceso directo a la clase actual**: permite ingresar directamente a la toma de asistencia/dictado de la clase en curso, creando el registro de la clase del día automáticamente si todavía no existe.

### 6.8 Tareas y entregas
Módulo orientado al seguimiento operativo de trabajos prácticos en el cliente: permite registrar consignas, fechas de vencimiento, estado de entrega por alumno y consulta de trabajos pendientes o vencidos.

### 6.9 Agenda docente
Calendario mensual y panel de recordatorios diarios persistidos en base de datos para organizar exámenes, entregas, eventos escolares y recordatorios personales (`EXAMEN`, `EVENTO`, `ENTREGA`, `RECORDATORIO`).

---

## 7. Referencia de la API REST

Con el backend en ejecución, la documentación interactiva OpenAPI/Swagger está disponible en:

```text
http://localhost:3000/api/docs
```

Todas las rutas, salvo las públicas de autenticación, requieren la cabecera `Authorization: Bearer <token>`.

| Módulo | Prefijo | Endpoints principales |
| :--- | :--- | :--- |
| Autenticación | `/auth` | `POST /register`, `POST /login`, `POST /logout`, `POST /forgot-password`, `POST /reset-password` |
| Escuelas | `/escuelas` | `GET /`, `GET /:id`, `POST /`, `PATCH /:id`, `DELETE /:id` |
| Cursos | `/cursos` | `GET /escuela/:escuelaId`, `GET /:id`, `POST /` |
| Alumnos | `/alumnos` | `GET /curso/:id`, `GET /buscar?q=`, `POST /inscribir`, `GET /:id/perfil`, `GET /:id/historial` |
| Clases | `/clases` | `POST /`, `GET /curso/:id`, `GET /curso/:id/ultima`, `GET /curso-materia/:id`, `GET /curso-materia/:id/ultima`, `GET /:id`, `PATCH /:id`, `PATCH /:id/observaciones` |
| Asistencias | `/asistencias` | `GET /estados`, `GET /curso/:id/alumnos`, `GET /clase/:claseId/alumnos`, `GET /clase/:claseId`, `POST /clase/:claseId`, `PUT /clase/:claseId`, `PATCH /:id`, `GET /alumno/:alumnoId/historial`, `GET /porcentaje/alumno/:alumnoId`, `GET /porcentaje/curso/:cursoId`, `GET /riesgo/curso/:cursoId` |
| Evaluaciones | `/evaluaciones` | `GET /tipos`, `GET /curso/:cursoId`, `GET /curso/:cursoId/configuracion`, `PUT /curso/:cursoId/configuracion`, `GET /curso/:cursoId/promedios`, `GET /curso/:cursoId/evolucion/:alumnoId`, `POST /`, `GET /:id`, `PATCH /:id`, `DELETE /:id`, `GET /:id/calificaciones`, `PUT /:id/calificaciones`, `PATCH /:id/calificaciones/:alumnoId`, `DELETE /:id/calificaciones/:alumnoId`, `POST /:id/recuperatorios` |
| Alertas | `/alertas` | `GET /curso/:cursoId/configuracion`, `PUT /curso/:cursoId/configuracion`, `GET /curso/:cursoId`, `GET /curso/:cursoId/inasistencias-consecutivas`, `GET /curso/:cursoId/bajo-rendimiento`, `GET /curso/:cursoId/alumno/:alumnoId`, `POST /`, `PATCH /:id/estado` |
| Reportes | `/reportes` | `GET /centralizado/curso/:cursoId`, `GET /asistencia/curso/:cursoId`, `GET /asistencia/curso/:cursoId/alumno/:alumnoId`, `GET /calificaciones/curso/:cursoId`, `GET /calificaciones/curso/:cursoId/alumno/:alumnoId`, `GET /integral/curso/:cursoId/alumno/:alumnoId` (acepta `?formato=json\|csv\|html`) |
| Horarios | `/horarios` | `POST /`, `POST /verificar-conflictos`, `GET /`, `GET /semanal`, `GET /actual`, `GET /clase-actual`, `POST /clase-actual/iniciar`, `GET /curso/:cursoId`, `GET /curso-materia/:id`, `DELETE /:id` |
| Agenda | `/agenda` | `GET /`, `GET /hoy`, `POST /`, `DELETE /:id` |

---

## 8. Instalación y ejecución

### Opción 1: Ejecución con Docker Compose (recomendada)

Requisitos: Docker Desktop (o Docker Engine + plugin Compose).

1. Desde la raíz del repositorio, construir y levantar los tres servicios:

```bash
docker compose up --build
```

2. Servicios disponibles al finalizar el arranque:
   - **Aplicación web (Frontend)**: `http://localhost:5173`
   - **API REST (Backend)**: `http://localhost:3000`
   - **Documentación Swagger**: `http://localhost:3000/api/docs`
   - **MySQL 8.0**: expuesto en el puerto `3307` del host (para evitar conflictos con instalaciones locales en `3306`), con persistencia en el volumen `softacademic_mysql_data`.

3. Para detener los contenedores conservando los datos:

```bash
docker compose down
```

Para detenerlos y reiniciar la base de datos desde cero:

```bash
docker compose down -v
```

### Opción 2: Ejecución manual en entorno local

Requisitos: Node.js 22 o superior (probado en Node.js 24), npm y una instancia local de MySQL 8.

#### 1. Preparar la base de datos

Crear la base de datos central en MySQL:

```sql
CREATE DATABASE IF NOT EXISTS sistema_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Las tablas de `sistema_db` se sincronizan automáticamente al iniciar el backend con `DB_SYNCHRONIZE=true`. Los scripts SQL de referencia también se encuentran en `ScriptsDDBB/`.

#### 2. Configurar y levantar el Backend

```bash
cd backend
cp .env.example .env
npm install
npm run start:dev
```

Variables de entorno principales en `backend/.env`:

| Variable | Descripción | Valor por defecto en `.env.example` |
| :--- | :--- | :--- |
| `DB_HOST` | Host del servidor MySQL | `localhost` |
| `DB_PORT` | Puerto de MySQL | `3306` |
| `DB_USERNAME` | Usuario con permisos para crear bases de datos de tenants | `root` |
| `DB_PASSWORD` | Contraseña de MySQL | `root123` |
| `DB_NAME` | Nombre de la base central | `sistema_db` |
| `DB_SYNCHRONIZE` | Sincronización automática de esquema TypeORM | `true` |
| `DB_SSL` | Habilitar SSL en conexión MySQL | `false` |
| `PORT` | Puerto HTTP del backend | `3000` |
| `NODE_ENV` | Entorno de ejecución | `development` |
| `FRONTEND_URL` | URL del frontend | `http://localhost:5173` |
| `JWT_SECRET` | Clave de firma de tokens de sesión | `super-secret-key-development` |
| `JWT_RESET_SECRET` | Clave de firma de tokens de recuperación | `llave-reset-segura` |

#### 3. Configurar y levantar el Frontend

```bash
cd frontend
npm install
npm run dev
```

Si el backend corre en una URL distinta de `http://localhost:3000`, se puede definir la variable `VITE_API_URL` antes de iniciar o compilar el frontend.

---

## 9. Pruebas y verificación

El proyecto incluye pruebas automatizadas, verificación de compilación y análisis estático tanto en backend como en frontend.

### Backend (`backend/`)

```bash
npm test          # Ejecuta la suite de pruebas unitarias con Vitest
npm run build     # Compila TypeScript a JavaScript en dist/
npm run lint      # Ejecuta análisis estático con Oxlint
```

### Frontend (`frontend/`)

```bash
npm test          # Ejecuta pruebas unitarias con node --test
npm run build     # Genera el bundle de producción con Vite en dist/
npm run lint      # Ejecuta análisis estático con Oxlint
```
