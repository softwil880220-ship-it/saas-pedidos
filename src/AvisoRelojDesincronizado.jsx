import { useRelojNegocioOpcional } from './RelojNegocioContext';

export default function AvisoRelojDesincronizado() {
  const { debeMostrarAvisoRelojDesincronizado, minutosDesincronizacionReloj, ultimaSyncFallida } =
    useRelojNegocioOpcional();

  const mostrar =
    debeMostrarAvisoRelojDesincronizado() || (ultimaSyncFallida && minutosDesincronizacionReloj() > 0);

  if (!mostrar) return null;

  const minutos = Math.round(minutosDesincronizacionReloj());

  return (
    <div className="aviso-reloj-desincronizado" role="status">
      {ultimaSyncFallida && minutos <= 2
        ? 'No se pudo sincronizar la hora del servidor. Se usa la última hora de negocio guardada.'
        : `El reloj de este equipo difiere del servidor (~${minutos} min). Las ventas usan la hora del negocio en el servidor.`}
    </div>
  );
}