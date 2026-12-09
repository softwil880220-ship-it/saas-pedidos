/**
 * Zona horaria de negocio (único punto hasta negocios.zona_horaria en BD).
 * America/Merida no observa horario de verano; el offset respecto a UTC es fijo.
 */
export const ZONA_NEGOCIO = 'America/Merida';

/** Horas que se suman al reloj de pared en ZONA_NEGOCIO para obtener instante UTC. */
export const ZONA_NEGOCIO_UTC_OFFSET_HORAS = 6;