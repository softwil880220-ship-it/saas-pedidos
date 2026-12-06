import {
  LandingContacto,
  LandingEncabezado,
  LandingPie,
} from './LandingUrtechPartes';

const PROPS_ICONO = {
  width: 26,
  height: 26,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: '#1E293B',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const MODULOS = [
  {
    titulo: 'Caja y mostrador',
    texto:
      'Cobra rápido, lleva el control de tus ventas del día y haz tu corte sin cuentas a mano.',
    icono: (
      <svg {...PROPS_ICONO}>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01" />
      </svg>
    ),
  },
  {
    titulo: 'Pedidos a domicilio y para recoger',
    texto:
      'Recibe pedidos, sigue su estado y mantén a tu cocina y a tu repartidor sincronizados en la misma plataforma.',
    icono: (
      <svg {...PROPS_ICONO}>
        <path d="M6 7h12l1 13H5L6 7z" />
        <path d="M9 7a3 3 0 016 0" />
      </svg>
    ),
  },
  {
    titulo: 'Mesas',
    texto: 'Abre cuentas por mesa, toma comandas y cobra al final sin perder ningún pedido.',
    icono: (
      <svg {...PROPS_ICONO}>
        <rect x="3" y="9" width="18" height="3" rx="1" />
        <path d="M6 12v7M18 12v7" />
      </svg>
    ),
  },
  {
    titulo: 'Inventario',
    texto:
      'Lleva un mejor control de tus insumos, consumos y mermas, ayudándote a detectar diferencias.',
    icono: (
      <svg {...PROPS_ICONO}>
        <path d="M21 8l-9-5-9 5v8l9 5 9-5V8z" />
        <path d="M3 8l9 5 9-5M12 13v8" />
      </svg>
    ),
  },
  {
    titulo: 'Reportes y metas',
    texto:
      'Mira tu información en tiempo real, compárala con tu meta y decide con datos de tu propio negocio.',
    icono: (
      <svg {...PROPS_ICONO}>
        <path d="M4 20V4M4 20h16" />
        <path d="M8 16v-4M12 16V8M16 16v-6" />
      </svg>
    ),
  },
];

const FRANJA_COLUMNAS = [
  {
    titulo: 'Operación',
    texto: 'Cobra, recibe pedidos y atiende mesas sin enredos.',
  },
  {
    titulo: 'Gestión',
    texto: 'Controla inventario, jornadas y cortes de caja.',
  },
  {
    titulo: 'Crecimiento',
    texto: 'Revisa tus ventas y avanza hacia tus metas del mes.',
  },
];

export default function VistaLandingComida() {
  return (
    <div className="lp-pagina">
      <LandingEncabezado variante="comida" />

      <section className="lp-hero lp-hero-claro">
        <div className="lp-contenedor">
          <p className="lp-etiqueta lp-etiqueta-oscuro">PLATAFORMA PARA NEGOCIOS DE COMIDA</p>
          <h1 className="lp-hero-titulo lp-hero-titulo-oscuro">
            Caja, pedidos y reportes para tu negocio de comida.
          </h1>
          <p className="lp-hero-descripcion lp-hero-descripcion-oscuro">
            Cobra en mostrador, recibe pedidos a domicilio y para recoger, atiende mesas y mira
            cómo va tu operación y tus números.
          </p>
        </div>
      </section>

      <section className="lp-seccion">
        <div className="lp-contenedor">
          <h2 className="lp-titulo-seccion">
            Todo lo que impulsa tu negocio, en un solo lugar
          </h2>
          <p className="lp-subtitulo-seccion">
            Activas solo los módulos que tu negocio necesita.
          </p>
          <div className="lp-grilla-modulos">
            {MODULOS.map((modulo) => (
              <article key={modulo.titulo} className="lp-tarjeta-modulo">
                <div className="lp-modulo-icono">{modulo.icono}</div>
                <h3 className="lp-tarjeta-modulo-titulo">{modulo.titulo}</h3>
                <p className="lp-tarjeta-modulo-texto">{modulo.texto}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-franja-oscuro">
        <div className="lp-contenedor lp-grilla-franja">
          {FRANJA_COLUMNAS.map((col) => (
            <div key={col.titulo} className="lp-franja-col">
              <h3 className="lp-franja-titulo">{col.titulo}</h3>
              <p className="lp-franja-texto">{col.texto}</p>
            </div>
          ))}
        </div>
      </section>

      <LandingContacto />
      <LandingPie />
    </div>
  );
}