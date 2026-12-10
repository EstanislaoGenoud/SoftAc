import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createSchool } from "../services/schoolService";
import { PlusIcon } from "@/shared/components/Icon";
import { useToast } from "@/shared/components/ToastContext";
import "../styles/CreateSchool.css";

function CreateSchool() {
  const navigate = useNavigate();
  const toast = useToast();

  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!name.trim() || !city.trim()) {
      toast.error("Por favor completá todos los campos.");
      return;
    }

    try {
      setIsSubmitting(true);
      await createSchool({ nombre: name, ciudad: city });
      
      toast.success("Escuela creada correctamente.");
      navigate("/escuelas");
    } catch (error) {
      toast.error("Error al guardar en el servidor: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="create-school-page">

      <header className="create-school-header">
        <h1>Nueva escuela</h1>

        <p>
          Completá los datos de la institución.
        </p>
      </header>

      <form
        className="create-school-form"
        onSubmit={handleSubmit}
      >

        <div className="form-group">
          <label htmlFor="name">
            Nombre de la escuela
          </label>

          <input
            id="name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej: Escuela Secundaria N° 12"
          />
        </div>

        <div className="form-group">
          <label htmlFor="city">
            Ciudad
          </label>

          <input
            id="city"
            type="text"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Ej: San Luis"
          />
        </div>

        <button type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Creando..." : <><PlusIcon /> Crear escuela</>}
        </button>

      </form>

    </main>
  );
}

export default CreateSchool;
