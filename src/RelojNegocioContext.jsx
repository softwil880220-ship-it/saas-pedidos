import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import {
  ahoraNegocio,
  cargarSkewPersistido,
  debeMostrarAvisoRelojDesincronizado,
  fechaHoyNegocio,
  minutosDesincronizacionReloj,
  obtenerRangoFechaClaveNegocio,
  sincronizarInstanteNegocio,
} from './negocioTiempo';
import { supabase } from './supabase';

const INTERVALO_SINCRONIZACION_MS = 5 * 60 * 1000;

const RelojNegocioContext = createContext(null);

export function RelojNegocioProvider({ children }) {
  const { session } = useAuth();
  const [tick, setTick] = useState(0);
  const [ultimaSyncFallida, setUltimaSyncFallida] = useState(false);

  const sincronizar = useCallback(async () => {
    cargarSkewPersistido();
    const resultado = await sincronizarInstanteNegocio(supabase);
    setUltimaSyncFallida(!resultado.ok);
    setTick((n) => n + 1);
    return resultado;
  }, []);

  useEffect(() => {
    cargarSkewPersistido();
    if (!session) return undefined;

    void sincronizar();
    const id = setInterval(() => {
      void sincronizar();
    }, INTERVALO_SINCRONIZACION_MS);

    return () => clearInterval(id);
  }, [session, sincronizar]);

  const value = useMemo(
    () => ({
      tick,
      ultimaSyncFallida,
      sincronizar,
      ahoraNegocio,
      fechaHoyNegocio,
      obtenerRangoFechaClaveNegocio,
      debeMostrarAvisoRelojDesincronizado,
      minutosDesincronizacionReloj,
    }),
    [tick, ultimaSyncFallida, sincronizar]
  );

  return (
    <RelojNegocioContext.Provider value={value}>{children}</RelojNegocioContext.Provider>
  );
}

export function useRelojNegocio() {
  const ctx = useContext(RelojNegocioContext);
  if (!ctx) {
    throw new Error('useRelojNegocio debe usarse dentro de RelojNegocioProvider');
  }
  return ctx;
}

/** Para módulos que pueden renderizarse sin provider (tests); usa skew persistido. */
export function useRelojNegocioOpcional() {
  const ctx = useContext(RelojNegocioContext);
  if (ctx) return ctx;
  cargarSkewPersistido();
  return {
    tick: 0,
    ultimaSyncFallida: false,
    sincronizar: async () => ({ ok: false, usoSkewPersistido: true }),
    ahoraNegocio,
    fechaHoyNegocio,
    obtenerRangoFechaClaveNegocio,
    debeMostrarAvisoRelojDesincronizado,
    minutosDesincronizacionReloj,
  };
}