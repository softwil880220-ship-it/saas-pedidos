import { Link } from 'react-router-dom';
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

const PROPS_ICONO_FRANJA = {
  ...PROPS_ICONO,
  stroke: '#CBD5E1',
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
    icono: (
      <svg {...PROPS_ICONO_FRANJA}>
        <path d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.063-.374-.313-.686-.645-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.645-.869l.214-1.281z" />
        <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  {
    titulo: 'Gestión',
    texto: 'Controla inventario, jornadas y cortes de caja.',
    icono: (
      <svg {...PROPS_ICONO_FRANJA}>
        <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
        <rect x="9" y="3" width="6" height="4" rx="1" />
        <path d="M9 14l2 2 4-4" />
      </svg>
    ),
  },
  {
    titulo: 'Crecimiento',
    texto: 'Revisa tus ventas y avanza hacia tus metas del mes.',
    icono: (
      <svg {...PROPS_ICONO_FRANJA}>
        <path d="M3 17l6-6 4 4 8-9" />
        <path d="M14 6h7v7" />
      </svg>
    ),
  },
];

export default function VistaLandingComida() {
  return (
    <div className="lp-pagina">
      <LandingEncabezado />

      <div className="lp-contenedor">
        <Link to="/" className="lp-volver-inicio">
          ← Volver al inicio
        </Link>
      </div>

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
            Paga solo por los módulos que tu negocio necesita y agrega más cuando lo requieras.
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
              <div className="lp-franja-icono">{col.icono}</div>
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