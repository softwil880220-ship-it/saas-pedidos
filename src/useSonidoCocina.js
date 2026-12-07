import { useCallback, useEffect, useRef, useState } from 'react';

/** Curva cuadrática con piso: 100 % → 1.0; 50 % → ~0.37. */
function gananciaMaestraDesdePorcentaje(porcentaje) {
  const t = Math.max(0, Math.min(100, Number(porcentaje))) / 100;
  return Math.min(1, 0.16 + 0.84 * t * t);
}

/** Tiempos ÷ 1,35 respecto a la versión anterior (~35 % más rápido). */
const SEPARACION_NOTAS_S = 0.14 / 1.35;
const ATAQUE_NOTA_S = 0.005;
const DECAIMIENTO_NOTA_CORTA_S = 0.15 / 1.35;
const DECAIMIENTO_NOTA_LARGA_S = 0.52 / 1.35;
const AMPLITUD_FUNDAMENTAL = 1;
const AMPLITUD_OCTAVA = 0.5;
const SUMA_AMPLITUDES_TONO = AMPLITUD_FUNDAMENTAL + AMPLITUD_OCTAVA;

/** Sol – Si – Mi ascendentes (784, 988, 1319 Hz). */
const NOTAS_NOTIFICACION = [
  {
    fundamentalHz: 784,
    inicioOffset: 0,
    decaimientoS: DECAIMIENTO_NOTA_CORTA_S,
  },
  {
    fundamentalHz: 988,
    inicioOffset: SEPARACION_NOTAS_S,
    decaimientoS: DECAIMIENTO_NOTA_CORTA_S,
  },
  {
    fundamentalHz: 1319,
    inicioOffset: SEPARACION_NOTAS_S * 2,
    decaimientoS: DECAIMIENTO_NOTA_LARGA_S,
  },
];

const FRECUENCIA_MUESTREO_WAV = 44100;
const DURACION_SILENCIO_MANTENIMIENTO_S = 2;
/** Un paso de cuantización 16-bit por si iOS ignora silencio absoluto. */
const AMPLITUD_SILENCIO_MANTENIMIENTO = 1 / 32768;

const EVENTOS_GESTO_DESBLOQUEO = ['pointerdown', 'touchend', 'keydown'];

/** iPhone, iPad, iPod o Mac con pantalla táctil (iPadOS en desktop). */
export function esDispositivoIos() {
  if (typeof navigator === 'undefined') return false;

  const ua = navigator.userAgent || '';
  if (/iPhone|iPod/.test(ua)) return true;
  if (/iPad/.test(ua)) return true;
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;

  return false;
}

function obtenerAudioContextConstructor() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

function contextoEstaEjecutando(ctx) {
  return ctx?.state === 'running';
}

function duracionTotalNotificacionS() {
  const ultima = NOTAS_NOTIFICACION[NOTAS_NOTIFICACION.length - 1];
  return ultima.inicioOffset + ultima.decaimientoS + 0.02;
}

function gananciaEnvolventeNota(t, inicioOffset, decaimientoS) {
  const cuando = inicioOffset;
  const fin = cuando + decaimientoS;
  if (t < cuando || t > fin + 0.02) return 0;

  if (t < cuando + ATAQUE_NOTA_S) {
    return (t - cuando) / ATAQUE_NOTA_S;
  }

  const tRel = t - (cuando + ATAQUE_NOTA_S);
  const duracionDecaimiento = decaimientoS - ATAQUE_NOTA_S;
  if (duracionDecaimiento <= 0) return 0.001;

  const progreso = Math.min(1, Math.max(0, tRel / duracionDecaimiento));
  return 0.001 ** progreso;
}

function sintetizarMuestrasNotificacion(volumenPorcentaje) {
  const gananciaMaestra = gananciaMaestraDesdePorcentaje(volumenPorcentaje);
  const duracion = duracionTotalNotificacionS();
  const numMuestras = Math.ceil(duracion * FRECUENCIA_MUESTREO_WAV);
  const muestras = new Float32Array(numMuestras);
  const dosPi = Math.PI * 2;

  for (let i = 0; i < numMuestras; i += 1) {
    const t = i / FRECUENCIA_MUESTREO_WAV;
    let suma = 0;

    NOTAS_NOTIFICACION.forEach((nota) => {
      const env = gananciaEnvolventeNota(t, nota.inicioOffset, nota.decaimientoS);
      if (env <= 0) return;

      const f = nota.fundamentalHz;
      const tono =
        (AMPLITUD_FUNDAMENTAL / SUMA_AMPLITUDES_TONO) * Math.sin(dosPi * f * t) +
        (AMPLITUD_OCTAVA / SUMA_AMPLITUDES_TONO) * Math.sin(dosPi * f * 2 * t);
      suma += env * tono;
    });

    muestras[i] = suma * gananciaMaestra;
  }

  return muestras;
}

function codificarWavMono16(muestrasFloat) {
  const numMuestras = muestrasFloat.length;
  const tamanoDatos = numMuestras * 2;
  const buffer = new ArrayBuffer(44 + tamanoDatos);
  const view = new DataView(buffer);

  const escribirTexto = (offset, texto) => {
    for (let i = 0; i < texto.length; i += 1) {
      view.setUint8(offset + i, texto.charCodeAt(i));
    }
  };

  escribirTexto(0, 'RIFF');
  view.setUint32(4, 36 + tamanoDatos, true);
  escribirTexto(8, 'WAVE');
  escribirTexto(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, FRECUENCIA_MUESTREO_WAV, true);
  view.setUint32(28, FRECUENCIA_MUESTREO_WAV * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  escribirTexto(36, 'data');
  view.setUint32(40, tamanoDatos, true);

  let offset = 44;
  for (let i = 0; i < numMuestras; i += 1) {
    const m = Math.max(-1, Math.min(1, muestrasFloat[i]));
    view.setInt16(offset, m < 0 ? m * 0x8000 : m * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

function crearBlobWavNotificacion(volumenPorcentaje) {
  const muestras = sintetizarMuestrasNotificacion(volumenPorcentaje);
  const wav = codificarWavMono16(muestras);
  return new Blob([wav], { type: 'audio/wav' });
}

function crearBlobWavSilencioMantenimiento() {
  const numMuestras = Math.ceil(
    DURACION_SILENCIO_MANTENIMIENTO_S * FRECUENCIA_MUESTREO_WAV
  );
  const muestras = new Float32Array(numMuestras);
  muestras[0] = AMPLITUD_SILENCIO_MANTENIMIENTO;
  if (numMuestras > 1) {
    muestras[1] = -AMPLITUD_SILENCIO_MANTENIMIENTO;
  }
  const wav = codificarWavMono16(muestras);
  return new Blob([wav], { type: 'audio/wav' });
}

function esperarAudioListoParaReproducir(audio) {
  if (audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const limpiar = () => {
      audio.removeEventListener('canplaythrough', alListo);
      audio.removeEventListener('error', alError);
    };
    const alListo = () => {
      limpiar();
      resolve();
    };
    const alError = () => {
      limpiar();
      reject(new Error('error-carga-audio'));
    };
    audio.addEventListener('canplaythrough', alListo, { once: true });
    audio.addEventListener('error', alError, { once: true });
    audio.load();
  });
}

export function useSonidoCocina({
  silenciadoLocal = false,
  cocinaSonidoActivo = true,
} = {}) {
  const usaHtmlAudio = useRef(esDispositivoIos()).current;

  const contextoRef = useRef(null);
  const salidaRef = useRef(null);
  const elementoAudioRef = useRef(null);
  const urlNotificacionRef = useRef(null);
  const urlSilencioMantenimientoRef = useRef(null);
  const volumenWavGeneradoRef = useRef(null);
  const silenciadoLocalRef = useRef(silenciadoLocal);
  const bloqueadoRef = useRef(true);
  const gestoDesbloqueoHandlerRef = useRef(null);
  const pestañaFueOcultaRef = useRef(false);
  const ocultamientoDesdeCreacionContextoRef = useRef(false);
  const [bloqueado, setBloqueado] = useState(true);
  const [listo, setListo] = useState(false);

  silenciadoLocalRef.current = silenciadoLocal;
  bloqueadoRef.current = bloqueado;

  const detenerAudioMantenimiento = useCallback(() => {
    const audio = elementoAudioRef.current;

    if (!audio) {
      return;
    }

    audio.onended = null;
    audio.loop = false;

    try {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    } catch {
      // ignorar
    }
  }, []);

  const marcarAudioBloqueado = useCallback(() => {
    if (usaHtmlAudio) {
      detenerAudioMantenimiento();
    }
    setBloqueado(true);
    setListo(false);
  }, [detenerAudioMantenimiento, usaHtmlAudio]);

  const aplicarEstadoDesdeContexto = useCallback(
    (ctx) => {
      if (usaHtmlAudio) {
        return contextoEstaEjecutando(ctx);
      }

      const enEjecucion = contextoEstaEjecutando(ctx);
      setBloqueado(!enEjecucion);
      setListo(enEjecucion);
      return enEjecucion;
    },
    [usaHtmlAudio]
  );

  const revocarUrlsHtmlAudio = useCallback(() => {
    if (urlNotificacionRef.current) {
      URL.revokeObjectURL(urlNotificacionRef.current);
      urlNotificacionRef.current = null;
    }
    if (urlSilencioMantenimientoRef.current) {
      URL.revokeObjectURL(urlSilencioMantenimientoRef.current);
      urlSilencioMantenimientoRef.current = null;
    }
  }, []);

  const descartarElementoHtmlAudio = useCallback(() => {
    detenerAudioMantenimiento();

    const audio = elementoAudioRef.current;
    elementoAudioRef.current = null;
    volumenWavGeneradoRef.current = null;
    revocarUrlsHtmlAudio();

    if (audio) {
      try {
        audio.onended = null;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // ignorar
      }
    }

  }, [detenerAudioMantenimiento, revocarUrlsHtmlAudio]);

  const asegurarElementoAudio = useCallback(() => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }

    if (elementoAudioRef.current) {
      return elementoAudioRef.current;
    }

    const audio = new Audio();
    audio.preload = 'auto';
    elementoAudioRef.current = audio;
    return audio;
  }, []);

  const obtenerUrlSilencioMantenimiento = useCallback(() => {
    if (!urlSilencioMantenimientoRef.current) {
      const blob = crearBlobWavSilencioMantenimiento();
      urlSilencioMantenimientoRef.current = URL.createObjectURL(blob);
    }
    return urlSilencioMantenimientoRef.current;
  }, []);

  const obtenerUrlNotificacion = useCallback((volumenPorcentaje) => {
    const volumenNormalizado = Math.round(
      Math.max(0, Math.min(100, Number(volumenPorcentaje)))
    );

    if (
      volumenWavGeneradoRef.current === volumenNormalizado &&
      urlNotificacionRef.current
    ) {
      return urlNotificacionRef.current;
    }

    if (urlNotificacionRef.current) {
      URL.revokeObjectURL(urlNotificacionRef.current);
      urlNotificacionRef.current = null;
    }

    const blob = crearBlobWavNotificacion(volumenNormalizado);
    urlNotificacionRef.current = URL.createObjectURL(blob);
    volumenWavGeneradoRef.current = volumenNormalizado;
    return urlNotificacionRef.current;
  }, []);

  const iniciarAudioMantenimiento = useCallback(async () => {
    if (!usaHtmlAudio || silenciadoLocalRef.current || bloqueadoRef.current) {
      return false;
    }

    const audio = asegurarElementoAudio();
    if (!audio) {
      return false;
    }

    try {
      audio.onended = null;
      audio.loop = true;
      audio.src = obtenerUrlSilencioMantenimiento();
      await esperarAudioListoParaReproducir(audio);
      audio.currentTime = 0;
      await audio.play();
      return true;
    } catch {
      marcarAudioBloqueado();
      return false;
    }
  }, [asegurarElementoAudio, marcarAudioBloqueado, obtenerUrlSilencioMantenimiento, usaHtmlAudio]);

  const crearCadenaAudio = useCallback(() => {
    const AudioContextClass = obtenerAudioContextConstructor();
    if (!AudioContextClass) {
      return null;
    }

    const ctx = new AudioContextClass();
    const salida = ctx.createGain();
    salida.gain.setValueAtTime(1, ctx.currentTime);
    salida.connect(ctx.destination);

    const sincronizar = () => {
      aplicarEstadoDesdeContexto(ctx);
    };

    ctx.onstatechange = sincronizar;

    contextoRef.current = ctx;
    salidaRef.current = salida;
    ocultamientoDesdeCreacionContextoRef.current = false;

    if (!usaHtmlAudio) {
      aplicarEstadoDesdeContexto(ctx);
    }

    return ctx;
  }, [aplicarEstadoDesdeContexto, usaHtmlAudio]);

  const reproducirBufferVacioDesbloqueo = useCallback(async (ctx) => {
    try {
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      source.stop(ctx.currentTime + 0.001);
    } catch {
      // Sin buffer vacío no podemos desbloquear en algunos iOS; el estado se sincroniza después.
    }
  }, []);

  const intentarReanudarYDesbloquear = useCallback(
    async (ctx) => {
      if (!ctx) return false;

      try {
        await ctx.resume();
      } catch {
        aplicarEstadoDesdeContexto(ctx);
        return false;
      }

      await reproducirBufferVacioDesbloqueo(ctx);

      if (!contextoEstaEjecutando(ctx)) {
        try {
          await ctx.resume();
        } catch {
          aplicarEstadoDesdeContexto(ctx);
          return false;
        }
        await reproducirBufferVacioDesbloqueo(ctx);
      }

      return aplicarEstadoDesdeContexto(ctx);
    },
    [aplicarEstadoDesdeContexto, reproducirBufferVacioDesbloqueo]
  );

  const cerrarContextoActual = useCallback(async () => {
    const ctx = contextoRef.current;
    contextoRef.current = null;
    salidaRef.current = null;

    if (!ctx || ctx.state === 'closed') {
      return;
    }

    ctx.onstatechange = null;

    try {
      await ctx.close();
    } catch {
      // ignorar cierre fallido
    }
  }, []);

  const intentarDesbloqueoHtmlAudio = useCallback(
    async (volumenPorcentaje = 70) => {
      const audio = asegurarElementoAudio();
      if (!audio) {
        marcarAudioBloqueado();
        return false;
      }

      try {
        audio.onended = null;
        audio.loop = false;
        audio.src = obtenerUrlNotificacion(volumenPorcentaje);
        await esperarAudioListoParaReproducir(audio);
        audio.currentTime = 0;
        await audio.play();
        audio.pause();
        audio.currentTime = 0;
        setBloqueado(false);
        setListo(true);
        bloqueadoRef.current = false;

        const mantenimientoOk = await iniciarAudioMantenimiento();
        if (!mantenimientoOk) {
          return false;
        }

        return true;
      } catch {
        marcarAudioBloqueado();
        return false;
      }
    },
    [asegurarElementoAudio, iniciarAudioMantenimiento, marcarAudioBloqueado, obtenerUrlNotificacion]
  );

  const descartarContextoTrasOcultarPestaña = useCallback(async () => {
    ocultamientoDesdeCreacionContextoRef.current = true;
    if (usaHtmlAudio) {
      detenerAudioMantenimiento();
    }
    await cerrarContextoActual();
    if (usaHtmlAudio) {
      descartarElementoHtmlAudio();
    }
    marcarAudioBloqueado();
  }, [
    cerrarContextoActual,
    descartarElementoHtmlAudio,
    detenerAudioMantenimiento,
    marcarAudioBloqueado,
    usaHtmlAudio,
  ]);

  const retirarGestosDesbloqueoGlobal = useCallback(() => {
    const handler = gestoDesbloqueoHandlerRef.current;
    if (!handler) return;

    EVENTOS_GESTO_DESBLOQUEO.forEach((evento) => {
      document.removeEventListener(evento, handler, true);
    });
    gestoDesbloqueoHandlerRef.current = null;
  }, []);

  const desbloquearRef = useRef(async () => false);

  const programarGestosDesbloqueoGlobal = useCallback(() => {
    if (gestoDesbloqueoHandlerRef.current) return;
    if (typeof document === 'undefined') return;

    const handler = () => {
      retirarGestosDesbloqueoGlobal();
      void desbloquearRef.current();
    };

    gestoDesbloqueoHandlerRef.current = handler;
    EVENTOS_GESTO_DESBLOQUEO.forEach((evento) => {
      document.addEventListener(evento, handler, { capture: true, passive: true });
    });
  }, [retirarGestosDesbloqueoGlobal]);

  const ejecutarDesbloqueoWebAudio = useCallback(async () => {
    const requiereContextoNuevo =
      !contextoRef.current ||
      ocultamientoDesdeCreacionContextoRef.current ||
      contextoRef.current?.state === 'closed';

    if (requiereContextoNuevo) {
      await cerrarContextoActual();
      const creado = crearCadenaAudio();
      if (!creado) {
        if (!usaHtmlAudio) {
          marcarAudioBloqueado();
        }
        return false;
      }
    }

    const ctx = contextoRef.current;
    if (!ctx) {
      if (!usaHtmlAudio) {
        marcarAudioBloqueado();
      }
      return false;
    }

    if (await intentarReanudarYDesbloquear(ctx)) {
      ocultamientoDesdeCreacionContextoRef.current = false;
      retirarGestosDesbloqueoGlobal();
      return true;
    }

    await cerrarContextoActual();
    const ctxNuevo = crearCadenaAudio();
    if (!ctxNuevo) {
      if (!usaHtmlAudio) {
        marcarAudioBloqueado();
      }
      return false;
    }

    if (await intentarReanudarYDesbloquear(ctxNuevo)) {
      ocultamientoDesdeCreacionContextoRef.current = false;
      retirarGestosDesbloqueoGlobal();
      return true;
    }

    aplicarEstadoDesdeContexto(ctxNuevo);
    return false;
  }, [
    aplicarEstadoDesdeContexto,
    cerrarContextoActual,
    crearCadenaAudio,
    intentarReanudarYDesbloquear,
    marcarAudioBloqueado,
    retirarGestosDesbloqueoGlobal,
    usaHtmlAudio,
  ]);

  const desbloquear = useCallback(async () => {
    if (usaHtmlAudio) {
      void (await ejecutarDesbloqueoWebAudio());
      const volumen = volumenWavGeneradoRef.current ?? 70;
      const htmlOk = await intentarDesbloqueoHtmlAudio(volumen);
      if (htmlOk) {
        ocultamientoDesdeCreacionContextoRef.current = false;
        retirarGestosDesbloqueoGlobal();
      }
      return htmlOk;
    }

    return ejecutarDesbloqueoWebAudio();
  }, [
    ejecutarDesbloqueoWebAudio,
    intentarDesbloqueoHtmlAudio,
    retirarGestosDesbloqueoGlobal,
    usaHtmlAudio,
  ]);

  desbloquearRef.current = desbloquear;

  const asegurarContextoEjecutando = useCallback(async () => {
    if (
      !contextoRef.current ||
      ocultamientoDesdeCreacionContextoRef.current ||
      contextoRef.current?.state === 'closed'
    ) {
      setBloqueado(true);
      setListo(false);
      return null;
    }

    const ctx = contextoRef.current;

    if (contextoEstaEjecutando(ctx)) {
      return ctx;
    }

    if (await intentarReanudarYDesbloquear(ctx)) {
      return contextoRef.current;
    }

    aplicarEstadoDesdeContexto(ctx);
    return null;
  }, [aplicarEstadoDesdeContexto, intentarReanudarYDesbloquear]);

  const reproducirWebAudio = useCallback(
    async (volumenPorcentaje = 70) => {
      try {
        const ctx = await asegurarContextoEjecutando();
        const salida = salidaRef.current;

        if (!ctx || !salida || !contextoEstaEjecutando(ctx)) {
          marcarAudioBloqueado();
          return false;
        }

        const gananciaMaestra = gananciaMaestraDesdePorcentaje(volumenPorcentaje);
        const inicio = ctx.currentTime;
        salida.gain.setValueAtTime(gananciaMaestra, inicio);

        const tocarNota = ({ fundamentalHz, inicioOffset, decaimientoS }) => {
          const cuando = inicio + inicioOffset;
          const fin = cuando + decaimientoS;

          const envolvente = ctx.createGain();
          envolvente.gain.setValueAtTime(0, cuando);
          envolvente.gain.linearRampToValueAtTime(1, cuando + ATAQUE_NOTA_S);
          envolvente.gain.exponentialRampToValueAtTime(0.001, fin);
          envolvente.connect(salida);

          const conectarOscilador = (frecuencia, amplitudRelativa) => {
            const oscilador = ctx.createOscillator();
            oscilador.type = 'sine';
            oscilador.frequency.setValueAtTime(frecuencia, cuando);

            const gananciaParcial = ctx.createGain();
            gananciaParcial.gain.setValueAtTime(
              amplitudRelativa / SUMA_AMPLITUDES_TONO,
              cuando
            );

            oscilador.connect(gananciaParcial);
            gananciaParcial.connect(envolvente);
            oscilador.start(cuando);
            oscilador.stop(fin + 0.02);
          };

          conectarOscilador(fundamentalHz, AMPLITUD_FUNDAMENTAL);
          conectarOscilador(fundamentalHz * 2, AMPLITUD_OCTAVA);
        };

        NOTAS_NOTIFICACION.forEach(tocarNota);
        return true;
      } catch {
        return false;
      }
    },
    [asegurarContextoEjecutando, marcarAudioBloqueado]
  );

  const reproducir = useCallback(
    async (volumenPorcentaje = 70) => {
      if (usaHtmlAudio) {
        try {
          const audio = asegurarElementoAudio();
          if (!audio) {
            marcarAudioBloqueado();
            return false;
          }

          audio.onended = null;
          audio.loop = false;
          audio.src = obtenerUrlNotificacion(volumenPorcentaje);
          await esperarAudioListoParaReproducir(audio);
          audio.currentTime = 0;

          audio.onended = () => {
            audio.onended = null;
            if (!silenciadoLocalRef.current && !bloqueadoRef.current) {
              void iniciarAudioMantenimiento();
            }
          };

          await audio.play();
          return true;
        } catch {
          marcarAudioBloqueado();
          return false;
        }
      }

      return reproducirWebAudio(volumenPorcentaje);
    },
    [
      asegurarElementoAudio,
      iniciarAudioMantenimiento,
      marcarAudioBloqueado,
      obtenerUrlNotificacion,
      reproducirWebAudio,
      usaHtmlAudio,
    ]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const manejarVisibilidad = () => {
      if (document.visibilityState === 'hidden') {
        pestañaFueOcultaRef.current = true;
        if (usaHtmlAudio) {
          detenerAudioMantenimiento();
        }
        return;
      }

      if (document.visibilityState !== 'visible' || !pestañaFueOcultaRef.current) {
        return;
      }

      pestañaFueOcultaRef.current = false;
      void descartarContextoTrasOcultarPestaña();
    };

    document.addEventListener('visibilitychange', manejarVisibilidad);
    return () => {
      document.removeEventListener('visibilitychange', manejarVisibilidad);
    };
  }, [descartarContextoTrasOcultarPestaña, detenerAudioMantenimiento, usaHtmlAudio]);

  useEffect(() => {
    if (!usaHtmlAudio) return undefined;

    if (silenciadoLocal) {
      detenerAudioMantenimiento();
    }
  }, [detenerAudioMantenimiento, silenciadoLocal, usaHtmlAudio]);

  useEffect(() => {
    if (cocinaSonidoActivo) {
      return;
    }

    detenerAudioMantenimiento();
    marcarAudioBloqueado();
  }, [cocinaSonidoActivo, detenerAudioMantenimiento, marcarAudioBloqueado]);

  useEffect(() => {
    bloqueadoRef.current = bloqueado;
  }, [bloqueado]);

  useEffect(() => {
    if (!bloqueado) {
      retirarGestosDesbloqueoGlobal();
      return undefined;
    }

    programarGestosDesbloqueoGlobal();
    return () => {
      retirarGestosDesbloqueoGlobal();
    };
  }, [bloqueado, programarGestosDesbloqueoGlobal, retirarGestosDesbloqueoGlobal]);

  useEffect(
    () => () => {
      retirarGestosDesbloqueoGlobal();
      void cerrarContextoActual();
      if (usaHtmlAudio) {
        detenerAudioMantenimiento();
        descartarElementoHtmlAudio();
      }
    },
    [
      cerrarContextoActual,
      descartarElementoHtmlAudio,
      detenerAudioMantenimiento,
      retirarGestosDesbloqueoGlobal,
      usaHtmlAudio,
    ]
  );

  return {
    desbloquear,
    reproducir,
    bloqueado,
    listo,
  };
}