import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { normalizarVolumenCocina } from './cocinaSonidoLocal';
import { useSonidoCocina } from './useSonidoCocina';
import './PanelAjustesCocina.css';

export default function PanelAjustesCocina({ negocioId }) {
  const [activo, setActivo] = useState(true);
  const [volumen, setVolumen] = useState(70);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const [mensajeExito, setMensajeExito] = useState(null);
  const { desbloquear, reproducir } = useSonidoCocina();

  useEffect(() => {
    if (!negocioId) {
      setCargando(false);
      return;
    }

    let vivo = true;

    const cargar = async () => {
      setCargando(true);
      setError(null);

      const { data, error: errorConsulta } = await supabase
        .from('negocios')
        .select('cocina_sonido_activo, cocina_sonido_volumen')
        .eq('id', negocioId)
        .maybeSingle();

      if (!vivo) return;

      if (errorConsulta) {
        setError('No se pudo cargar la configuración de Cocina.');
        setCargando(false);
        return;
      }

      setActivo(data?.cocina_sonido_activo !== false);
      setVolumen(normalizarVolumenCocina(data?.cocina_sonido_volumen));
      setCargando(false);
    };

    void cargar();

    return () => {
      vivo = false;
    };
  }, [negocioId]);

  const probarSonido = async () => {
    setError(null);
    const desbloqueado = await desbloquear();
    if (!desbloqueado) {
      setError('No se pudo activar el audio en este dispositivo. Intenta de nuevo.');
      return;
    }
    const reproducido = await reproducir(volumen);
    if (!reproducido) {
      setError('No se pudo reproducir el sonido. Toca de nuevo para activar el audio.');
    }
  };

  const guardar = async (event) => {
    event.preventDefault();
    if (!negocioId) return;

    setGuardando(true);
    setError(null);
    setMensajeExito(null);

    const volumenNormalizado = normalizarVolumenCocina(volumen);

    const { error: errorGuardado } = await supabase.rpc('actualizar_config_sonido_cocina', {
      p_activo: activo,
      p_volumen: volumenNormalizado,
    });

    setGuardando(false);

    if (errorGuardado) {
      setError(
        errorGuardado.message?.includes('No autorizado')
          ? 'No tienes permiso para cambiar estos ajustes.'
          : 'No se pudo guardar la configuración. Intenta de nuevo.'
      );
      return;
    }

    setVolumen(volumenNormalizado);
    setMensajeExito('Configuración guardada correctamente.');
  };

  return (
    <section className="panel-ajustes-cocina">
      <div className="panel-ajustes-cocina-cabecera">
        <h2 className="panel-ajustes-cocina-titulo">Ajustes de Cocina</h2>
        <p className="panel-ajustes-cocina-descripcion">
          Configura el sonido que escucha el personal de cocina cuando entra una comanda nueva en
          tiempo real.
        </p>
      </div>

      {cargando ? (
        <p className="panel-ajustes-cocina-estado">Cargando configuración…</p>
      ) : (
        <form className="panel-ajustes-cocina-formulario" onSubmit={guardar}>
          <label className="panel-ajustes-cocina-toggle">
            <input
              type="checkbox"
              checked={activo}
              onChange={(evento) => setActivo(evento.target.checked)}
            />
            <span>Sonido de comandas nuevas</span>
          </label>

          {activo ? (
            <label className="panel-ajustes-cocina-volumen" htmlFor="cocina-sonido-volumen">
              <span className="panel-ajustes-cocina-volumen-etiqueta">
                Volumen ({volumen}%)
              </span>
              <input
                id="cocina-sonido-volumen"
                type="range"
                min="0"
                max="100"
                step="1"
                value={volumen}
                onChange={(evento) =>
                  setVolumen(normalizarVolumenCocina(evento.target.value))
                }
              />
            </label>
          ) : null}

          {error ? (
            <p className="panel-ajustes-cocina-error" role="alert">
              {error}
            </p>
          ) : null}
          {mensajeExito ? (
            <p className="panel-ajustes-cocina-exito" role="status">
              {mensajeExito}
            </p>
          ) : null}

          <div className="panel-ajustes-cocina-acciones">
            <button
              type="button"
              className="panel-ajustes-cocina-probar"
              onClick={() => void probarSonido()}
              disabled={!activo}
            >
              Probar sonido
            </button>
            <button
              type="submit"
              className="guardar-btn panel-ajustes-cocina-guardar"
              disabled={guardando}
            >
              {guardando ? 'Guardando…' : 'Guardar ajustes'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}