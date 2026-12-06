import { Link } from 'react-router-dom';
import './landingUrtech.css';

export const LOGO_URTECH_SRC = `${process.env.PUBLIC_URL}/urtech-logo.svg`;

const WHATSAPP_URL =
  'https://wa.me/529995754905?text=Hola%2C%20quiero%20una%20demostraci%C3%B3n%20de%20Urtech';

function IconoChat() {
  return (
    <svg
      className="lp-icono-chat"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

export function LandingMarca({ enlaceInicio = false }) {
  const contenido = (
    <>
      <img src={LOGO_URTECH_SRC} alt="" className="lp-logo" width={40} height={40} />
      <span className="lp-marca-texto">Urtech</span>
    </>
  );

  if (enlaceInicio) {
    return (
      <Link to="/" className="lp-marca">
        {contenido}
      </Link>
    );
  }

  return <div className="lp-marca">{contenido}</div>;
}

export function LandingEncabezado({ variante = 'inicio' }) {
  return (
    <header className="lp-encabezado">
      <div className="lp-contenedor lp-encabezado-inner">
        <LandingMarca enlaceInicio={variante === 'comida'} />
        <nav className="lp-nav" aria-label="Principal">
          {variante === 'comida' ? (
            <>
              <Link to="/" className="lp-nav-enlace">
                Inicio
              </Link>
              <a href="/#soluciones" className="lp-nav-enlace">
                Soluciones
              </a>
              <a href="#contacto" className="lp-nav-enlace">
                Contacto
              </a>
            </>
          ) : (
            <>
              <a href="#soluciones" className="lp-nav-enlace">
                Soluciones
              </a>
              <a href="#contacto" className="lp-nav-enlace">
                Contacto
              </a>
            </>
          )}
          <Link to="/login" className="lp-btn lp-btn-acento lp-btn-nav">
            Acceso usuarios
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function LandingContacto() {
  return (
    <section className="lp-seccion lp-contacto" id="contacto">
      <div className="lp-contenedor">
        <h2 className="lp-titulo-seccion">Pide una demostración</h2>
        <p className="lp-texto-contacto">
          Te mostramos cómo funcionaría Urtech en tu negocio y los beneficios que obtendrías.
          Contáctanos al{' '}
          <a href="tel:+529995754905" className="lp-enlace-telefono">
            999 575 4905
          </a>
          .
        </p>
        <div className="lp-contacto-acciones">
          <a
            href={WHATSAPP_URL}
            className="lp-btn lp-btn-primario"
            target="_blank"
            rel="noopener noreferrer"
          >
            <IconoChat />
            Escribir por WhatsApp
          </a>
          <a href="tel:+529995754905" className="lp-btn lp-btn-secundario">
            Llamar
          </a>
        </div>
      </div>
    </section>
  );
}

export function LandingPie() {
  return (
    <footer className="lp-pie">
      <div className="lp-contenedor lp-pie-inner">
        <p className="lp-pie-texto">Urtech · Inteligencia de negocios</p>
        <Link to="/login" className="lp-pie-enlace">
          Acceso usuarios
        </Link>
      </div>
    </footer>
  );
}