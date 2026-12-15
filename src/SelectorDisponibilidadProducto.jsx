import {
  DIAS_ISO,
  ETIQUETAS_DIA_COMPLETA,
  ETIQUETAS_DIA_CORTA,
} from './productoDisponibilidad';
import { DIAS_DISPONIBLES_FORM_DEFAULT } from './productoDisponibilidadCatalogo';

export default function SelectorDisponibilidadProducto({ value, onChange, disabled = false }) {
  const diasSeleccionados = new Set(
    (value?.diasDisponibles || DIAS_DISPONIBLES_FORM_DEFAULT).map((dia) => Number(dia))
  );

  const actualizar = (parcial) => {
    onChange({ ...value, ...parcial });
  };

  const toggleDia = (dia) => {
    const siguiente = new Set(diasSeleccionados);
    if (siguiente.has(dia)) {
      if (siguiente.size <= 1) return;
      siguiente.delete(dia);
    } else {
      siguiente.add(dia);
    }

    actualizar({
      diasDisponibles: [...siguiente].sort((a, b) => a - b),
    });
  };

  const seleccionarTodosLosDias = () => {
    actualizar({ diasDisponibles: [...DIAS_DISPONIBLES_FORM_DEFAULT] });
  };

  return (
    <fieldset className="producto-disponibilidad" disabled={disabled}>
      <legend className="producto-disponibilidad-titulo">Disponibilidad para venta</legend>

      <div className="producto-disponibilidad-dias" role="group" aria-label="Días disponibles">
        {DIAS_ISO.map((dia) => (
          <button
            key={dia}
            type="button"
            className={`producto-disponibilidad-dia-chip${
              diasSeleccionados.has(dia) ? ' activo' : ''
            }`}
            aria-pressed={diasSeleccionados.has(dia)}
            aria-label={ETIQUETAS_DIA_COMPLETA[dia]}
            onClick={() => toggleDia(dia)}
          >
            {ETIQUETAS_DIA_CORTA[dia]}
          </button>
        ))}
        <button
          type="button"
          className="producto-disponibilidad-todos-btn"
          onClick={seleccionarTodosLosDias}
        >
          Todos los días
        </button>
      </div>

      <label className="producto-disponibilidad-limitar">
        <input
          type="checkbox"
          checked={Boolean(value?.limitarHorario)}
          onChange={(event) =>
            actualizar({
              limitarHorario: event.target.checked,
              horaDesde: event.target.checked ? value?.horaDesde || '' : '',
              horaHasta: event.target.checked ? value?.horaHasta || '' : '',
            })
          }
        />
        <span>Limitar horario</span>
      </label>

      {value?.limitarHorario ? (
        <div className="producto-disponibilidad-horas">
          <div className="formulario-campo">
            <label htmlFor="producto-hora-desde">Desde</label>
            <input
              id="producto-hora-desde"
              name="horaDesde"
              type="time"
              value={value?.horaDesde || ''}
              onChange={(event) => actualizar({ horaDesde: event.target.value })}
              required
            />
          </div>
          <div className="formulario-campo">
            <label htmlFor="producto-hora-hasta">Hasta</label>
            <input
              id="producto-hora-hasta"
              name="horaHasta"
              type="time"
              value={value?.horaHasta || ''}
              onChange={(event) => actualizar({ horaHasta: event.target.value })}
              required
            />
          </div>
        </div>
      ) : null}

      <p className="producto-disponibilidad-ayuda">
        Ejemplos: de 07:00 a 11:00 vende solo en la mañana. De 18:00 a 02:00 vende de 6 pm a 2 am,
        ya en la madrugada del día siguiente. Los días marcados son los días en que empieza el
        horario.
      </p>
    </fieldset>
  );
}