import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

const RUTAS_PUBLICAS = ['/login', '/plataforma-comida'];

function esRutaPublica(pathname, session, cargando) {
  if (RUTAS_PUBLICAS.includes(pathname)) return true;
  if (pathname === '/' && !cargando && !session) return true;
  return false;
}

/**
 * Al cambiar de ruta en las páginas públicas (landing, login, plataforma-comida),
 * lleva el scroll al inicio. Respeta anclas (#...) en la URL.
 * No aplica en rutas internas del sistema (Caja, Cocina, etc.).
 */
export default function ScrollArribaRutasPublicas() {
  const { pathname, hash } = useLocation();
  const { session, cargando } = useAuth();

  useEffect(() => {
    if (hash) return;
    if (!esRutaPublica(pathname, session, cargando)) return;
    window.scrollTo(0, 0);
  }, [pathname, hash, session, cargando]);

  return null;
}