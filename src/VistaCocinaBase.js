import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import './VistaCocinaMostrador.css';
import BotonCerrarSesion from './BotonCerrarSesion';
import { useAuth } from './AuthContext';
import { ahoraNegocio } from './negocioTiempo';
import { useRelojNegocio } from './RelojNegocioContext';
import { cargarJornadaAbierta } from './jornadaHelpers';
import {
  esPedidoProgramado,
  formatearProgramadoParaBadge,
  INTERVALO_REASIGNACION_JORNADA_MS,
  MINUTOS_ANTICIPACION_COCINA_DEFAULT,
  normalizarMinutosAnticipacionCocina,
  pedidosProgramadosPendientesReasignacion,
  pedidoWhatsappEnTabProgramadosCocina,
  pedidoWhatsappEnTabTiempoRealCocina,
} from './pedidosProgramadosHelpers';
import useVariantesCtx from './useVariantesCtx';
import {
  DesgloseProductosPedido,
  ETIQUETA_CANAL_MOSTRADOR,
  botonesMostradorCocina,
  construirUpdateAlMarcarCocinaLista,
  construirUpdateMostradorEnPreparacion,
  construirUpdateMostradorEntregado,
  enriquecerLineasDetalleCocina,
  esPedidoMostrador,
  esPedidoWhatsapp,
  etiquetaCanalEntregaCocina,
  formatearFechaHoraCocina,
  pedidoVisibleEnCocina,
  pedidoVisibleEnCocinaColumnaDerecha,
  pedidoVisibleEnCocinaColumnaIzquierda,
  resolverNombreCapturaPedido,
} from './pedidosShared';
import { supabase } from './supabase';
import {
  aplicarFiltrosQueryCocina,
  eventoPedidoSugiereRecargarJornadaAbierta,
  pedidoCoincideFiltroCocinaFetch,
} from './pedidosQueryHelpers';
import {
  contarPedidosCocinaVisiblesEnLayout,
  MENSAJE_NEGOCIO_SIN_CANALES_COCINA,
  ordenarPedidosCocinaPresentacion,
  resolverLayoutVistaCocina,
} from './cocinaLayoutHelpers';
import { queryConNegocio } from './tenantHelpers';
import { usePedidosRealtime, useProductosRealtime } from './usePedidosRealtime';
import {
  ejecutarConTimeout,
  esErrorRed,
  mensajeErrorOperacionRed,
} from './networkHelpers';
import {
  guardarSilencioLocalCocina,
  leerSilencioLocalCocina,
  normalizarVolumenCocina,
} from './cocinaSonidoLocal';
import { useSonidoCocina } from './useSonidoCocina';

const TABS_COLUMNA_DERECHA = [
  { value: 'tiempo-real', label: 'Tiempo real' },
  { value: 'programados', label: 'Programados' },
];

function mismaJornadaAbierta(actual, siguiente) {
  if (actual == null && siguiente == null) return true;
  if (actual == null || siguiente == null) return false;
  return actual.id === siguiente.id && actual.abierta_en === siguiente.abierta_en;
}

function pedidoPermaneceEnCocinaTrasUpdate(pedido, update, mostradorFlujoCocina) {
  return (
    esPedidoMostrador(pedido) &&
    mostradorFlujoCocina === 3 &&
    update?.status === 'listo-para-recoger'
  );
}

function TarjetaPedidoCocina({
  pedido,
  pedidoEnriquecido,
  nombreCaptura,
  cocina,
  mostradorFlujoCocina,
  actualizandoId,
  variantesCtx,
  badgeProgramado,
  onMarcarEnPreparacion,
  onMarcarListo,
  onMarcarEntregado,
}) {
  const esWhatsapp = esPedidoWhatsapp(pedido);
  const esMostrador = esPedidoMostrador(pedido);
  const botonesMostrador = botonesMostradorCocina(mostradorFlujoCocina, pedido);

  return (
    <article className="vista-operativa-tarjeta">
      <div className="vista-operativa-tarjeta-cabecera">
        <div className="vista-operativa-tarjeta-titulo">
          <h2 className="vista-operativa-cliente">{pedido.cliente}</h2>
          {esWhatsapp ? (
            <span className="vista-operativa-canal">
              {etiquetaCanalEntregaCocina(pedido.tipo_entrega)}
            </span>
          ) : null}
          {esMostrador ? (
            <span className="vista-operativa-canal vista-operativa-canal-texto">
              {ETIQUETA_CANAL_MOSTRADOR}
            </span>
          ) : null}
          {badgeProgramado ? (
            <span className="vista-cocina-badge-programado">{badgeProgramado}</span>
          ) : null}
        </div>
        <div className="vista-operativa-tarjeta-meta">
          {pedido.folio != null ? (
            <span className="vista-operativa-folio">{pedido.folio}</span>
          ) : null}
          {pedido.tipo === 'mesa' && pedido.referencia ? (
            <span className="vista-operativa-ronda">{pedido.referencia}</span>
          ) : null}
          <time className="vista-operativa-fecha-hora" dateTime={pedido.created_at}>
            {formatearFechaHoraCocina(pedido.created_at)}
          </time>
        </div>
      </div>

      <DesgloseProductosPedido
        pedido={pedidoEnriquecido}
        mostrarTotal={false}
        filtrarCocina={cocina}
        sinPrecio
        variantesCtx={variantesCtx}
      />

      <div className="vista-operativa-acciones">
        {esMostrador ? (
          <>
            {botonesMostrador.enPreparacion ? (
              <button
                type="button"
                className="vista-operativa-btn en-preparacion-btn"
                disabled={actualizandoId === pedido.id}
                onClick={() => onMarcarEnPreparacion(pedidoEnriquecido)}
              >
                {actualizandoId === pedido.id ? 'Guardando...' : 'En preparación'}
              </button>
            ) : null}
            {botonesMostrador.listo ? (
              <button
                type="button"
                className="vista-operativa-btn listo-btn"
                disabled={actualizandoId === pedido.id}
                onClick={() => onMarcarListo(pedidoEnriquecido)}
              >
                {actualizandoId === pedido.id ? 'Guardando...' : 'Listo'}
              </button>
            ) : null}
            {botonesMostrador.entregado ? (
              <button
                type="button"
                className="vista-operativa-btn entregado-btn"
                disabled={actualizandoId === pedido.id}
                onClick={() => onMarcarEntregado(pedidoEnriquecido)}
              >
                {actualizandoId === pedido.id ? 'Guardando...' : 'Entregado'}
              </button>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            className="vista-operativa-btn listo-btn"
            disabled={actualizandoId === pedido.id}
            onClick={() => onMarcarListo(pedidoEnriquecido)}
          >
            {actualizandoId === pedido.id ? 'Guardando...' : 'Listo'}
          </button>
        )}
      </div>

      {nombreCaptura ? (
        <p className="vista-cocina-captura">
          Capturado por: {nombreCaptura}
        </p>
      ) : null}
    </article>
  );
}

function ColumnaCocina({
  titulo,
  pedidos,
  vacioMensaje,
  resolverBadgeProgramado,
  gridAnchoCompleto,
  ...tarjetaProps
}) {
  const gridClassName = gridAnchoCompleto
    ? 'vista-operativa-grid vista-cocina-columna-grid vista-cocina-columna-grid--ancho-completo'
    : 'vista-operativa-grid vista-cocina-columna-grid';

  const pedidosOrdenados = useMemo(
    () => ordenarPedidosCocinaPresentacion(pedidos),
    [pedidos]
  );

  return (
    <section className="vista-cocina-columna">
      <header className="vista-cocina-columna-cabecera">
        <h2 className="vista-cocina-columna-titulo">{titulo}</h2>
        <span className="vista-cocina-columna-contador">{pedidos.length} en cola</span>
      </header>
      {pedidos.length === 0 ? (
        <p className="vista-operativa-vacio vista-cocina-columna-vacio">{vacioMensaje}</p>
      ) : (
        <div className={gridClassName}>
          {pedidosOrdenados.map((pedido) => {
            const pedidoEnriquecido = enriquecerLineasDetalleCocina(
              pedido,
              tarjetaProps.productos
            );
            const nombreCaptura = resolverNombreCapturaPedido(
              pedido,
              tarjetaProps.nombresCapturaPorId
            );

            return (
              <TarjetaPedidoCocina
                key={pedido.id}
                pedido={pedido}
                pedidoEnriquecido={pedidoEnriquecido}
                nombreCaptura={nombreCaptura}
                badgeProgramado={resolverBadgeProgramado?.(pedido) ?? null}
                {...tarjetaProps}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

function ColumnaCocinaDerecha({
  pedidosMostrador,
  pedidosWhatsapp,
  tabActivo,
  onTabChange,
  conteosTabs,
  jornadaAbiertaId,
  minutosAnticipacion,
  relojCocina,
  mostrarTabsProgramados,
  gridAnchoCompleto,
  tituloColumna,
  mensajeVacioColaMostradorRecoger,
  ...tarjetaProps
}) {
  const pedidosFiltrados = useMemo(() => {
    if (mostrarTabsProgramados && tabActivo === 'programados') {
      return pedidosWhatsapp.filter((pedido) =>
        pedidoWhatsappEnTabProgramadosCocina(
          pedido,
          jornadaAbiertaId,
          minutosAnticipacion,
          relojCocina
        )
      );
    }

    const whatsappTiempoReal = pedidosWhatsapp.filter((pedido) =>
      pedidoWhatsappEnTabTiempoRealCocina(
        pedido,
        jornadaAbiertaId,
        minutosAnticipacion,
        relojCocina
      )
    );

    return [...pedidosMostrador, ...whatsappTiempoReal];
  }, [
    mostrarTabsProgramados,
    tabActivo,
    pedidosMostrador,
    pedidosWhatsapp,
    jornadaAbiertaId,
    minutosAnticipacion,
    relojCocina,
  ]);

  const pedidosParaMostrar = useMemo(
    () => ordenarPedidosCocinaPresentacion(pedidosFiltrados),
    [pedidosFiltrados]
  );

  const resolverBadgeProgramado = useCallback(
    (pedido) => {
      if (!esPedidoWhatsapp(pedido) || !esPedidoProgramado(pedido)) return null;

      if (mostrarTabsProgramados && tabActivo === 'programados') {
        return formatearProgramadoParaBadge(pedido.programado_para);
      }

      if (
        pedidoWhatsappEnTabTiempoRealCocina(
          pedido,
          jornadaAbiertaId,
          minutosAnticipacion,
          relojCocina
        )
      ) {
        return formatearProgramadoParaBadge(pedido.programado_para);
      }

      return null;
    },
    [mostrarTabsProgramados, tabActivo, jornadaAbiertaId, minutosAnticipacion, relojCocina]
  );

  const vacioMensaje =
    mostrarTabsProgramados && tabActivo === 'programados'
      ? 'No hay pedidos programados en cola'
      : mensajeVacioColaMostradorRecoger;

  const gridClassName = gridAnchoCompleto
    ? 'vista-operativa-grid vista-cocina-columna-grid vista-cocina-columna-grid--ancho-completo'
    : 'vista-operativa-grid vista-cocina-columna-grid';

  return (
    <section className="vista-cocina-columna vista-cocina-columna-derecha">
      {mostrarTabsProgramados ? (
        <nav className="vista-cocina-columna-tabs" aria-label="Filtro de pedidos programados">
          {TABS_COLUMNA_DERECHA.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              className={`vista-cocina-columna-tab${tabActivo === value ? ' activo' : ''}`}
              onClick={() => onTabChange(value)}
            >
              {label} ({conteosTabs[value] ?? 0})
            </button>
          ))}
        </nav>
      ) : null}

      <header className="vista-cocina-columna-cabecera">
        <h2 className="vista-cocina-columna-titulo">{tituloColumna}</h2>
        <span className="vista-cocina-columna-contador">{pedidosParaMostrar.length} en cola</span>
      </header>

      {pedidosParaMostrar.length === 0 ? (
        <p className="vista-operativa-vacio vista-cocina-columna-vacio">{vacioMensaje}</p>
      ) : (
        <div className={gridClassName}>
          {pedidosParaMostrar.map((pedido) => {
            const pedidoEnriquecido = enriquecerLineasDetalleCocina(
              pedido,
              tarjetaProps.productos
            );
            const nombreCaptura = resolverNombreCapturaPedido(
              pedido,
              tarjetaProps.nombresCapturaPorId
            );

            return (
              <TarjetaPedidoCocina
                key={pedido.id}
                pedido={pedido}
                pedidoEnriquecido={pedidoEnriquecido}
                nombreCaptura={nombreCaptura}
                badgeProgramado={resolverBadgeProgramado(pedido)}
                {...tarjetaProps}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function VistaCocinaBase({ cocina, titulo, channelName, claseVista }) {
  const { negocioId, modulosNegocio, cargando: cargandoAuth } = useAuth();
  const { productos, cargando: cargandoProductos } = useProductosRealtime({
    channelName: `${channelName}-productos`,
    negocioId,
  });
  const [silenciadoLocal, setSilenciadoLocal] = useState(() => leerSilencioLocalCocina());
  const [cocinaSonidoActivo, setCocinaSonidoActivo] = useState(true);
  const [cocinaSonidoVolumen, setCocinaSonidoVolumen] = useState(70);
  const {
    desbloquear,
    reproducir,
    bloqueado,
  } = useSonidoCocina({
    silenciadoLocal,
    cocinaSonidoActivo,
  });
  const [avisoComandaSinAudio, setAvisoComandaSinAudio] = useState(false);
  const { variantesCtx } = useVariantesCtx(negocioId, productos);
  const [nombresCapturaPorId, setNombresCapturaPorId] = useState({});
  const [mostradorFlujoCocina, setMostradorFlujoCocina] = useState(0);
  const [minutosAnticipacion, setMinutosAnticipacion] = useState(
    MINUTOS_ANTICIPACION_COCINA_DEFAULT
  );
  const [jornadaAbierta, setJornadaAbierta] = useState(null);
  const [jornadaConsultaListo, setJornadaConsultaListo] = useState(false);
  const [tabColumnaDerecha, setTabColumnaDerecha] = useState('tiempo-real');
  const { tick: skewTick } = useRelojNegocio();
  const [relojTick, setRelojTick] = useState(0);
  const relojCocina = useMemo(() => ahoraNegocio(), [skewTick, relojTick]);
  const [cocinaConfigNegocioListo, setCocinaConfigNegocioListo] = useState(false);
  const pedidosRef = useRef([]);
  const idsComandasTiempoRealVistosRef = useRef(null);
  const reasignarJornadasProgramadasRef = useRef(async () => {});
  const recargarJornadaEnVueloRef = useRef(false);
  const jornadaIdRef = useRef(null);

  const jornadaId = jornadaAbierta?.id ?? null;
  jornadaIdRef.current = jornadaId;

  const filtrarPedidosFetch = useCallback(
    (pedido) => pedidoCoincideFiltroCocinaFetch(pedido, { jornadaId }),
    [jornadaId]
  );

  const aplicarFiltrosQueryPedidosCocina = useCallback(
    (query) => aplicarFiltrosQueryCocina(query, { jornadaId }),
    [jornadaId]
  );

  const compararPedidos = useCallback(
    (a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0),
    []
  );

  const [actualizandoId, setActualizandoId] = useState(null);
  const [errorActualizacion, setErrorActualizacion] = useState(null);

  const recargarJornadaAbierta = useCallback(
    async ({ marcarConsultaListo = true } = {}) => {
      if (!negocioId) {
        setJornadaAbierta(null);
        if (marcarConsultaListo) {
          setJornadaConsultaListo(true);
        }
        return;
      }

      try {
        const { data } = await cargarJornadaAbierta(supabase, negocioId);
        setJornadaAbierta((prev) => (mismaJornadaAbierta(prev, data) ? prev : data));
      } finally {
        if (marcarConsultaListo) {
          setJornadaConsultaListo(true);
        }
      }
    },
    [negocioId]
  );

  const recargarJornadaPorEventoPedido = useCallback(
    (payload) => {
      if (!negocioId) return;
      if (
        !eventoPedidoSugiereRecargarJornadaAbierta(
          payload,
          jornadaIdRef.current
        )
      ) {
        return;
      }
      if (recargarJornadaEnVueloRef.current) return;

      recargarJornadaEnVueloRef.current = true;
      void recargarJornadaAbierta({ marcarConsultaListo: false }).finally(
        () => {
          recargarJornadaEnVueloRef.current = false;
        }
      );
    },
    [negocioId, recargarJornadaAbierta]
  );

  const { pedidos, setPedidos, cargando } = usePedidosRealtime({
    channelName,
    negocioId: jornadaConsultaListo ? negocioId : null,
    filtrar: filtrarPedidosFetch,
    comparar: compararPedidos,
    aplicarFiltrosQuery: aplicarFiltrosQueryPedidosCocina,
    onPostgresChange: recargarJornadaPorEventoPedido,
  });

  pedidosRef.current = pedidos;

  useEffect(() => {
    if (!errorActualizacion) return undefined;

    const timeoutId = setTimeout(() => setErrorActualizacion(null), 8000);
    return () => clearTimeout(timeoutId);
  }, [errorActualizacion]);

  useEffect(() => {
    idsComandasTiempoRealVistosRef.current = null;
  }, [negocioId]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return undefined;
    }

    let wakeLock = null;

    const solicitarWakeLock = async () => {
      if (document.visibilityState !== 'visible') {
        return;
      }

      try {
        if (wakeLock?.released === false) {
          return;
        }
        wakeLock = await navigator.wakeLock.request('screen');
      } catch {
        // Sin permiso o API no disponible en este momento
      }
    };

    const liberarWakeLock = () => {
      if (!wakeLock) return;
      const lock = wakeLock;
      wakeLock = null;
      void lock.release().catch(() => {});
    };

    const manejarVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        void solicitarWakeLock();
        return;
      }
      liberarWakeLock();
    };

    void solicitarWakeLock();
    document.addEventListener('visibilitychange', manejarVisibilidad);

    return () => {
      document.removeEventListener('visibilitychange', manejarVisibilidad);
      liberarWakeLock();
    };
  }, []);

  useEffect(() => {
    if (!negocioId) {
      setMostradorFlujoCocina(0);
      setMinutosAnticipacion(MINUTOS_ANTICIPACION_COCINA_DEFAULT);
      setCocinaSonidoActivo(true);
      setCocinaSonidoVolumen(70);
      setCocinaConfigNegocioListo(false);
      return;
    }

    let activo = true;
    setCocinaConfigNegocioListo(false);

    const cargarConfigNegocio = async () => {
      const { data, error } = await supabase
        .from('negocios')
        .select(
          'mostrador_flujo_cocina, minutos_anticipacion_cocina, cocina_sonido_activo, cocina_sonido_volumen'
        )
        .eq('id', negocioId)
        .maybeSingle();

      if (!activo) return;

      if (!error && data) {
        const flujo = Number(data.mostrador_flujo_cocina);
        setMostradorFlujoCocina(
          Number.isFinite(flujo) && flujo >= 0 && flujo <= 3 ? flujo : 0
        );
        setMinutosAnticipacion(
          normalizarMinutosAnticipacionCocina(data.minutos_anticipacion_cocina)
        );
        setCocinaSonidoActivo(data.cocina_sonido_activo !== false);
        setCocinaSonidoVolumen(normalizarVolumenCocina(data.cocina_sonido_volumen));
      }

      if (activo) {
        setCocinaConfigNegocioListo(true);
      }
    };

    void cargarConfigNegocio();

    return () => {
      activo = false;
    };
  }, [negocioId]);

  useEffect(() => {
    if (!negocioId) return undefined;

    /** Sondeo de cocina_sonido_* mientras la pestaña Cocina está visible. */
    const INTERVALO_SONDEO_CONFIG_SONIDO_COCINA_MS = 30_000;

    let activo = true;
    let intervaloId = null;

    const actualizarConfigSonidoSiCambio = (data) => {
      const nuevoActivo = data.cocina_sonido_activo !== false;
      const nuevoVolumen = normalizarVolumenCocina(data.cocina_sonido_volumen);

      setCocinaSonidoActivo((anterior) =>
        anterior === nuevoActivo ? anterior : nuevoActivo
      );
      setCocinaSonidoVolumen((anterior) =>
        anterior === nuevoVolumen ? anterior : nuevoVolumen
      );
    };

    const recargarConfigSonidoCocina = async () => {
      const { data, error } = await supabase
        .from('negocios')
        .select('cocina_sonido_activo, cocina_sonido_volumen')
        .eq('id', negocioId)
        .maybeSingle();

      if (!activo || error || !data) {
        return;
      }

      actualizarConfigSonidoSiCambio(data);
    };

    const limpiarIntervalo = () => {
      if (intervaloId == null) return;
      clearInterval(intervaloId);
      intervaloId = null;
    };

    const programarIntervalo = () => {
      limpiarIntervalo();
      if (document.visibilityState !== 'visible') {
        return;
      }
      intervaloId = setInterval(() => {
        void recargarConfigSonidoCocina();
      }, INTERVALO_SONDEO_CONFIG_SONIDO_COCINA_MS);
    };

    const manejarVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        void recargarConfigSonidoCocina();
        programarIntervalo();
        return;
      }
      limpiarIntervalo();
    };

    programarIntervalo();
    document.addEventListener('visibilitychange', manejarVisibilidad);

    return () => {
      activo = false;
      document.removeEventListener('visibilitychange', manejarVisibilidad);
      limpiarIntervalo();
    };
  }, [negocioId]);

  useEffect(() => {
    setJornadaConsultaListo(false);
    void recargarJornadaAbierta();
  }, [recargarJornadaAbierta]);

  useEffect(() => {
    if (!negocioId) {
      setNombresCapturaPorId({});
      return;
    }

    let activo = true;

    const cargarNombresCaptura = async () => {
      const { data, error } = await queryConNegocio(
        supabase.from('usuarios_negocio').select('id, nombre').eq('activo', true),
        negocioId
      );

      if (!activo || error || !data) {
        return;
      }

      setNombresCapturaPorId(
        Object.fromEntries(data.map((usuario) => [String(usuario.id), usuario.nombre]))
      );
    };

    void cargarNombresCaptura();

    return () => {
      activo = false;
    };
  }, [negocioId]);

  const reasignarJornadasProgramadas = useCallback(async () => {
    if (!negocioId || !jornadaId) return;

    const ahora = ahoraNegocio();
    const pendientes = pedidosProgramadosPendientesReasignacion(
      pedidosRef.current,
      jornadaId,
      minutosAnticipacion,
      ahora
    );

    if (pendientes.length === 0) return;

    await Promise.all(
      pendientes.map(async (pedido) => {
        const { error } = await queryConNegocio(
          supabase
            .from('pedidos')
            .update({ jornada_id: jornadaId })
            .eq('id', pedido.id),
          negocioId
        );

        if (!error) {
          setPedidos((prev) =>
            prev.map((item) =>
              item.id === pedido.id ? { ...item, jornada_id: jornadaId } : item
            )
          );
        }
      })
    );
  }, [negocioId, jornadaId, minutosAnticipacion, setPedidos]);

  reasignarJornadasProgramadasRef.current = reasignarJornadasProgramadas;

  useEffect(() => {
    if (!negocioId) return undefined;

    const tick = () => {
      setRelojTick((n) => n + 1);
      void recargarJornadaAbierta();
      void reasignarJornadasProgramadasRef.current();
    };

    const intervaloId = setInterval(tick, INTERVALO_REASIGNACION_JORNADA_MS);

    return () => clearInterval(intervaloId);
  }, [negocioId, recargarJornadaAbierta]);

  useEffect(() => {
    void reasignarJornadasProgramadas();
  }, [reasignarJornadasProgramadas, pedidos]);

  const aplicarUpdatePedido = useCallback(
    (pedido, update) => {
      if (!update) return;

      setActualizandoId(pedido.id);
      setErrorActualizacion(null);

      void (async () => {
        try {
          const { error } = await ejecutarConTimeout(
            queryConNegocio(
              supabase.from('pedidos').update(update).eq('id', pedido.id),
              negocioId
            )
          );

          if (error) {
            setErrorActualizacion(
              esErrorRed(error)
                ? mensajeErrorOperacionRed(error)
                : 'No se pudo guardar. El pedido sigue en cola — intenta de nuevo.'
            );
            return;
          }

          setPedidos((prev) => {
            if (pedidoPermaneceEnCocinaTrasUpdate(pedido, update, mostradorFlujoCocina)) {
              return prev.map((item) =>
                item.id === pedido.id ? { ...item, ...update } : item
              );
            }
            return prev.filter((item) => item.id !== pedido.id);
          });
        } catch (error) {
          setErrorActualizacion(mensajeErrorOperacionRed(error));
        } finally {
          setActualizandoId(null);
        }
      })();
    },
    [negocioId, mostradorFlujoCocina, setPedidos]
  );

  const marcarListo = useCallback(
    (pedido) => {
      const update = construirUpdateAlMarcarCocinaLista(pedido, cocina);
      aplicarUpdatePedido(pedido, update);
    },
    [aplicarUpdatePedido, cocina]
  );

  const marcarEnPreparacion = useCallback(
    (pedido) => {
      const update = construirUpdateMostradorEnPreparacion(pedido);
      aplicarUpdatePedido(pedido, update);
    },
    [aplicarUpdatePedido]
  );

  const marcarEntregado = useCallback(
    (pedido) => {
      const update = construirUpdateMostradorEntregado(pedido);
      aplicarUpdatePedido(pedido, update);
    },
    [aplicarUpdatePedido]
  );

  const pedidosVisibles = useMemo(
    () =>
      pedidos.filter((pedido) =>
        pedidoVisibleEnCocina(
          enriquecerLineasDetalleCocina(pedido, productos),
          cocina,
          productos,
          mostradorFlujoCocina
        )
      ),
    [pedidos, productos, cocina, mostradorFlujoCocina]
  );

  const pedidosColumnaIzquierda = useMemo(
    () =>
      pedidosVisibles.filter((pedido) =>
        pedidoVisibleEnCocinaColumnaIzquierda(pedido)
      ),
    [pedidosVisibles]
  );

  const pedidosDerechaBase = useMemo(
    () =>
      pedidosVisibles.filter((pedido) =>
        pedidoVisibleEnCocinaColumnaDerecha(pedido, mostradorFlujoCocina)
      ),
    [pedidosVisibles, mostradorFlujoCocina]
  );

  const pedidosMostradorDerecha = useMemo(
    () => pedidosDerechaBase.filter((pedido) => esPedidoMostrador(pedido)),
    [pedidosDerechaBase]
  );

  const pedidosWhatsappDerecha = useMemo(
    () => pedidosDerechaBase.filter((pedido) => esPedidoWhatsapp(pedido)),
    [pedidosDerechaBase]
  );

  const pedidosTiempoRealTrabajo = useMemo(() => {
    const jornadaAbiertaId = jornadaAbierta?.id ?? null;
    const whatsappTiempoReal = pedidosWhatsappDerecha.filter((pedido) =>
      pedidoWhatsappEnTabTiempoRealCocina(
        pedido,
        jornadaAbiertaId,
        minutosAnticipacion,
        relojCocina
      )
    );

    return [...pedidosColumnaIzquierda, ...pedidosMostradorDerecha, ...whatsappTiempoReal];
  }, [
    pedidosColumnaIzquierda,
    pedidosMostradorDerecha,
    pedidosWhatsappDerecha,
    jornadaAbierta?.id,
    minutosAnticipacion,
    relojCocina,
  ]);

  const listoParaDetectarSonido =
    !cargando &&
    jornadaConsultaListo &&
    !cargandoProductos &&
    cocinaConfigNegocioListo &&
    Boolean(negocioId);

  useEffect(() => {
    if (!listoParaDetectarSonido) return;

    if (idsComandasTiempoRealVistosRef.current === null) {
      idsComandasTiempoRealVistosRef.current = new Set(
        pedidosTiempoRealTrabajo.map((pedido) => String(pedido.id))
      );
      return;
    }

    let huboNuevos = false;

    pedidosTiempoRealTrabajo.forEach((pedido) => {
      const id = String(pedido.id);
      if (!idsComandasTiempoRealVistosRef.current.has(id)) {
        idsComandasTiempoRealVistosRef.current.add(id);
        huboNuevos = true;
      }
    });

    if (huboNuevos && bloqueado && cocinaSonidoActivo && !silenciadoLocal) {
      setAvisoComandaSinAudio(true);
    }

    if (!cocinaSonidoActivo || !huboNuevos || silenciadoLocal || bloqueado) return;

    void reproducir(cocinaSonidoVolumen);
  }, [
    listoParaDetectarSonido,
    pedidosTiempoRealTrabajo,
    cocinaSonidoActivo,
    cocinaSonidoVolumen,
    silenciadoLocal,
    bloqueado,
    reproducir,
  ]);

  const manejarBotonSonidoCocina = useCallback(async () => {
    setAvisoComandaSinAudio(false);

    if (bloqueado) {
      const desbloqueado = await desbloquear();
      if (!desbloqueado) return;
      setSilenciadoLocal(false);
      guardarSilencioLocalCocina(false);
      return;
    }

    const siguienteSilenciado = !silenciadoLocal;
    setSilenciadoLocal(siguienteSilenciado);
    guardarSilencioLocalCocina(siguienteSilenciado);

    if (!siguienteSilenciado) {
      await desbloquear();
    }
  }, [bloqueado, desbloquear, silenciadoLocal]);

  const mostrarAvisoComandaSinAudio =
    avisoComandaSinAudio && bloqueado && cocinaSonidoActivo;

  const etiquetaBotonSonidoCocina = mostrarAvisoComandaSinAudio
    ? 'Nueva comanda: toca para activar sonido'
    : bloqueado
      ? 'Toca para activar sonido'
      : silenciadoLocal
        ? 'Sonido silenciado'
        : 'Sonido activado';

  const claseBotonSonidoCocina = mostrarAvisoComandaSinAudio
    ? 'vista-cocina-sonido-btn vista-cocina-sonido-btn--activar vista-cocina-sonido-btn--aviso-comanda'
    : bloqueado
      ? 'vista-cocina-sonido-btn vista-cocina-sonido-btn--activar'
      : silenciadoLocal
        ? 'vista-cocina-sonido-btn vista-cocina-sonido-btn--silenciado'
        : 'vista-cocina-sonido-btn';

  const conteosTabsColumnaDerecha = useMemo(() => {
    const jornadaId = jornadaAbierta?.id ?? null;

    const programados = pedidosWhatsappDerecha.filter((pedido) =>
      pedidoWhatsappEnTabProgramadosCocina(
        pedido,
        jornadaId,
        minutosAnticipacion,
        relojCocina
      )
    ).length;

    const whatsappTiempoReal = pedidosWhatsappDerecha.filter((pedido) =>
      pedidoWhatsappEnTabTiempoRealCocina(
        pedido,
        jornadaId,
        minutosAnticipacion,
        relojCocina
      )
    ).length;

    return {
      'tiempo-real': pedidosMostradorDerecha.length + whatsappTiempoReal,
      programados,
    };
  }, [
    pedidosMostradorDerecha,
    pedidosWhatsappDerecha,
    jornadaAbierta?.id,
    minutosAnticipacion,
    relojCocina,
  ]);

  const layoutCocina = useMemo(
    () =>
      resolverLayoutVistaCocina({
        habilitar_mesas: modulosNegocio.habilitar_mesas,
        habilitar_mostrador: modulosNegocio.habilitar_mostrador,
        habilitar_recoger_domicilio: modulosNegocio.habilitar_recoger_domicilio,
        modulosCargados: !cargandoAuth,
      }),
    [
      modulosNegocio.habilitar_mesas,
      modulosNegocio.habilitar_mostrador,
      modulosNegocio.habilitar_recoger_domicilio,
      cargandoAuth,
    ]
  );

  const contadorEncabezadoVisible = useMemo(
    () =>
      contarPedidosCocinaVisiblesEnLayout(layoutCocina, {
        pedidosMesas: pedidosColumnaIzquierda,
        pedidosMostradorRecoger: pedidosDerechaBase,
      }),
    [layoutCocina, pedidosColumnaIzquierda, pedidosDerechaBase]
  );

  const conteosTabsVisibles = layoutCocina.mostrarTabsProgramados
    ? conteosTabsColumnaDerecha
  : null;

  const tarjetaProps = {
    cocina,
    productos,
    mostradorFlujoCocina,
    actualizandoId,
    nombresCapturaPorId,
    variantesCtx,
    onMarcarEnPreparacion: marcarEnPreparacion,
    onMarcarListo: marcarListo,
    onMarcarEntregado: marcarEntregado,
  };

  const contenedorColumnasClassName = layoutCocina.esDosColumnas
    ? 'vista-cocina-dos-columnas'
    : 'vista-cocina-dos-columnas vista-cocina-layout-una-columna';

  const mostrarAlgunaColumna =
    layoutCocina.mostrarColumnaMesas || layoutCocina.mostrarColumnaMostradorRecoger;

  return (
    <div className={`vista-operativa ${claseVista}`}>
      <header
        className={`vista-operativa-header vista-operativa-header-con-acciones vista-operativa-header-cocina${
          mostrarAvisoComandaSinAudio ? ' vista-operativa-header-cocina-aviso-comanda' : ''
        }`}
      >
        <div className="vista-cocina-header-fila-titulo">
          <h1>{titulo}</h1>
          <BotonCerrarSesion />
        </div>
        <p className="vista-operativa-subtitulo">
          Pedidos en preparación · actualización en tiempo real
        </p>
        <span className="vista-operativa-contador">{contadorEncabezadoVisible} en cola</span>
        {cocinaSonidoActivo ? (
          <button
            type="button"
            className={`${claseBotonSonidoCocina} vista-cocina-header-sonido`}
            onClick={() => void manejarBotonSonidoCocina()}
            aria-pressed={!bloqueado && !silenciadoLocal}
            aria-label={etiquetaBotonSonidoCocina}
          >
            {etiquetaBotonSonidoCocina}
          </button>
        ) : null}
      </header>

      {errorActualizacion ? (
        <p className="formulario-error-guardar vista-cocina-error-actualizacion" role="alert">
          {errorActualizacion}
        </p>
      ) : null}

      {cargando || !jornadaConsultaListo ? (
        <p className="vista-operativa-vacio">Cargando pedidos...</p>
      ) : layoutCocina.sinCanalesCocinaHabilitados ? (
        <p className="vista-operativa-vacio">{MENSAJE_NEGOCIO_SIN_CANALES_COCINA}</p>
      ) : contadorEncabezadoVisible === 0 ? (
        <p className="vista-operativa-vacio">No hay pedidos en {titulo.toLowerCase()}</p>
      ) : mostrarAlgunaColumna ? (
        <div className={contenedorColumnasClassName}>
          {layoutCocina.mostrarColumnaMesas ? (
            <ColumnaCocina
              titulo="Mesas"
              pedidos={pedidosColumnaIzquierda}
              vacioMensaje="No hay pedidos de mesas en cola"
              gridAnchoCompleto={layoutCocina.gridTarjetasAnchoCompleto}
              {...tarjetaProps}
            />
          ) : null}
          {layoutCocina.mostrarColumnaMostradorRecoger ? (
            <ColumnaCocinaDerecha
              pedidosMostrador={pedidosMostradorDerecha}
              pedidosWhatsapp={pedidosWhatsappDerecha}
              tabActivo={tabColumnaDerecha}
              onTabChange={setTabColumnaDerecha}
              conteosTabs={conteosTabsVisibles}
              mostrarTabsProgramados={layoutCocina.mostrarTabsProgramados}
              gridAnchoCompleto={layoutCocina.gridTarjetasAnchoCompleto}
              tituloColumna={layoutCocina.tituloColumnaMostradorRecoger}
              mensajeVacioColaMostradorRecoger={
                layoutCocina.mensajeVacioColaMostradorRecoger
              }
              jornadaAbiertaId={jornadaAbierta?.id ?? null}
              minutosAnticipacion={minutosAnticipacion}
              relojCocina={relojCocina}
              {...tarjetaProps}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
