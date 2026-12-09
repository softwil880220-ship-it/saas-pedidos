import { Link } from 'react-router-dom';
import {
  LandingContacto,
  LandingEncabezado,
  LandingPie,
  LOGO_URTECH_SRC,
} from './LandingUrtechPartes';

export default function VistaLandingUrtech() {
  return (
    <div className="lp-pagina">
      <LandingEncabezado />

      <section className="lp-hero lp-hero-oscuro">
        <div className="lp-contenedor lp-hero-grid">
          <div className="lp-hero-texto">
            <p className="lp-etiqueta">INTELIGENCIA DE NEGOCIOS</p>
            <h1 className="lp-hero-titulo">
              Tecnología para operar y hacer crecer tu negocio.
            </h1>
            <p className="lp-hero-descripcion">
              Urtech desarrolla soluciones digitales que impulsan la eficiencia de tu operación
              diaria, generando información en tiempo real para tener más control y tomar mejores
              decisiones.
            </p>
          </div>
          <aside className="lp-hero-panel" aria-label="Resumen visual">
            <img
              src={LOGO_URTECH_SRC}
              alt=""
              className="lp-hero-panel-logo"
              width={120}
              height={120}
            />
            <p className="lp-hero-panel-texto">
              Tus operaciones generan datos, nosotros los transformamos en{' '}
              <span className="lp-hero-panel-acento">información</span>.
            </p>
          </aside>
        </div>
      </section>

      <section className="lp-seccion" id="soluciones">
        <div className="lp-contenedor">
          <h2 className="lp-titulo-seccion">Nuestras soluciones</h2>
          <article className="lp-tarjeta-solucion">
            <h3 className="lp-tarjeta-solucion-titulo">Plataforma para negocios de comida</h3>
            <p className="lp-tarjeta-solucion-detalle">
              Caja · Pedidos · Mesas · Inventario · Reportes
            </p>
            <Link to="/plataforma-comida" className="lp-enlace-tarjeta">
              Conocer la plataforma{' '}
              <span className="lp-enlace-tarjeta-flecha" aria-hidden="true">
                →
              </span>
            </Link>
          </article>
        </div>
      </section>

      <LandingContacto />
      <LandingPie />
    </div>
  );
}