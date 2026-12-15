import { useMemo, useState } from 'react';
import SelectorDisponibilidadProducto from './SelectorDisponibilidadProducto';
import { formatearMoneda } from './pedidosShared';
import { supabase } from './supabase';
import { usePromocionesRealtime } from './usePedidosRealtime';
import {
  AVISO_PROMOCIONES_EN_PREPARACION,
  CANALES_PROMOCION_VALIDOS,
  categoriasProductosParaPromo,
  crearPromocionFormVacia,
  ETIQUETAS_CANAL_PROMOCION,
  payloadPromocionDesdeForm,
  promocionFormDesdeRegistro,
  resumenPromocionLista,
  validarPromocionForm,
} from './promocionesCatalogoHelpers';

export default function VistaPromocionesCatalogo({ negocioId, productos }) {
  const { promociones, setPromociones, cargando, error } = usePromocionesRealtime({
    channelName: 'catalogo-promociones',
    negocioId,
  });

  const [form, setForm] = useState(() => crearPromocionFormVacia());
  const [editandoId, setEditandoId] = useState(null);
  const [errorForm, setErrorForm] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [errorAccion, setErrorAccion] = useState(null);

  const categoriasSugeridas = useMemo(
    () => categoriasProductosParaPromo(productos),
    [productos]
  );

  const resetForm = () => {
    setForm(crearPromocionFormVacia());
    setEditandoId(null);
    setErrorForm(null);
  };

  const iniciarEdicion = (promo) => {
    setEditandoId(promo.id);
    setForm(promocionFormDesdeRegistro(promo));
    setErrorForm(null);
    setErrorAccion(null);
  };

  const toggleCanal = (canal) => {
    setForm((prev) => {
      const actual = new Set(prev.canales || []);
      if (actual.has(canal)) {
        if (actual.size <= 1) return prev;
        actual.delete(canal);
      } else {
        actual.add(canal);
      }
      return { ...prev, canales: CANALES_PROMOCION_VALIDOS.filter((c) => actual.has(c)) };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorForm(null);
    setErrorAccion(null);

    const validacion = validarPromocionForm(form);
    if (!validacion.valido) {
      setErrorForm(validacion.mensaje);
      return;
    }

    if (!negocioId) {
      setErrorForm('No se encontró el negocio activo.');
      return;
    }

    const resultado = payloadPromocionDesdeForm(form, negocioId);
    if (!resultado.ok) {
      setErrorForm(resultado.mensaje);
      return;
    }

    setGuardando(true);

    try {
      if (editandoId) {
        const { data, error: errorUpdate } = await supabase
          .from('promociones')
          .update(resultado.payload)
          .eq('id', editandoId)
          .select()
          .maybeSingle();

        if (errorUpdate) throw errorUpdate;
        if (data) {
          setPromociones((prev) => prev.map((p) => (p.id === data.id ? data : p)));
        }
      } else {
        const { data, error: errorInsert } = await supabase
          .from('promociones')
          .insert(resultado.payload)
          .select()
          .maybeSingle();

        if (errorInsert) throw errorInsert;
        if (data) {
          setPromociones((prev) => [...prev, data]);
        }
      }

      resetForm();
    } catch (err) {
      setErrorAccion(err?.message || 'No se pudo guardar la promoción.');
    } finally {
      setGuardando(false);
    }
  };

  const cambiarActivo = async (promo) => {
    setErrorAccion(null);
    const nuevoActivo = promo.activo === false;

    try {
      const { data, error: errorUpdate } = await supabase
        .from('promociones')
        .update({ activo: nuevoActivo })
        .eq('id', promo.id)
        .select()
        .maybeSingle();

      if (errorUpdate) throw errorUpdate;
      if (data) {
        setPromociones((prev) => prev.map((p) => (p.id === data.id ? data : p)));
      }
    } catch (err) {
      setErrorAccion(err?.message || 'No se pudo actualizar el estado.');
    }
  };

  return (
    <>
      <p className="producto-variantes-activas-descripcion" role="status">
        {AVISO_PROMOCIONES_EN_PREPARACION}
      </p>

      <section className="pedido-formulario">
        <h2 className="formulario-titulo">
          {editandoId ? 'Editar promoción' : 'Nueva promoción por cantidad'}
        </h2>
        <p className="producto-variantes-activas-descripcion">
          Agrupa piezas de la misma categoría de catálogo (por ejemplo Combinadas). Ejemplo A: 4
          piezas por {formatearMoneda(359)} de lunes a viernes y domingo. Ejemplo B: 2 piezas por{' '}
          {formatearMoneda(169)} solo los sábados. El descuento usa el precio base del producto; los
          recargos de variantes no cuentan.
        </p>
        <form className="formulario" onSubmit={handleSubmit} aria-busy={guardando}>
          <div className="formulario-campo">
            <label htmlFor="promo-nombre">Nombre</label>
            <input
              id="promo-nombre"
              name="nombre"
              type="text"
              value={form.nombre}
              onChange={(event) => setForm((prev) => ({ ...prev, nombre: event.target.value }))}
              required
              placeholder="4 Combinadas entre semana"
            />
          </div>
          <div className="formulario-campo">
            <label htmlFor="promo-categoria">Categoría de productos</label>
            <input
              id="promo-categoria"
              name="categoria"
              type="text"
              list="promo-categorias-sugeridas"
              value={form.categoria}
              onChange={(event) => setForm((prev) => ({ ...prev, categoria: event.target.value }))}
              required
              placeholder="Combinadas"
            />
            <datalist id="promo-categorias-sugeridas">
              {categoriasSugeridas.map((nombre) => (
                <option key={nombre} value={nombre} />
              ))}
            </datalist>
          </div>
          <div className="formulario-campo">
            <label htmlFor="promo-cantidad">Piezas en el paquete</label>
            <input
              id="promo-cantidad"
              name="cantidad"
              type="number"
              min="2"
              step="1"
              value={form.cantidad}
              onChange={(event) => setForm((prev) => ({ ...prev, cantidad: event.target.value }))}
              required
            />
          </div>
          <div className="formulario-campo">
            <label htmlFor="promo-precio">Precio del paquete</label>
            <input
              id="promo-precio"
              name="precioPaquete"
              type="number"
              min="0.01"
              step="0.01"
              value={form.precioPaquete}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, precioPaquete: event.target.value }))
              }
              required
            />
          </div>

          <SelectorDisponibilidadProducto
            value={form}
            disabled={guardando}
            onChange={(parcial) => setForm((prev) => ({ ...prev, ...parcial }))}
          />

          <fieldset className="producto-variantes-activas">
            <legend className="producto-variantes-activas-titulo">Canales de venta</legend>
            <p className="producto-variantes-activas-descripcion">
              La Caja no tiene promociones por ahora. Por defecto aplican Mostrador, Recoger/Domicilio
              y Mesas.
            </p>
            <div className="producto-variantes-activas-items">
              {CANALES_PROMOCION_VALIDOS.map((canal) => (
                <label key={canal} className="variante-opcion">
                  <input
                    type="checkbox"
                    checked={(form.canales || []).includes(canal)}
                    onChange={() => toggleCanal(canal)}
                  />
                  <span>{ETIQUETAS_CANAL_PROMOCION[canal]}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {errorForm ? (
            <p className="formulario-error-guardar" role="alert">
              {errorForm}
            </p>
          ) : null}

          <button type="submit" className="guardar-btn" disabled={guardando}>
            {guardando ? 'Guardando...' : editandoId ? 'Guardar cambios' : 'Crear promoción'}
          </button>
          {editandoId ? (
            <button type="button" className="cancelar-btn" onClick={resetForm} disabled={guardando}>
              Cancelar edición
            </button>
          ) : null}
        </form>
      </section>

      <section className="dashboard-lista">
        <h3 className="catalogo-productos-grupo-titulo">Promociones del negocio</h3>
        {error ? (
          <p className="formulario-error-guardar" role="alert">
            {error}
          </p>
        ) : null}
        {errorAccion ? (
          <p className="formulario-error-guardar" role="alert">
            {errorAccion}
          </p>
        ) : null}
        {cargando ? (
          <p role="status">Cargando promociones…</p>
        ) : promociones.length === 0 ? (
          <p className="dashboard-vacio">No hay promociones configuradas.</p>
        ) : (
          <div className="pedidos-grid">
            {promociones.map((promo) => {
              const resumen = resumenPromocionLista(promo);
              return (
                <article
                  key={promo.id}
                  className={`pedido-tarjeta${promo.activo === false ? ' pedido-tarjeta-inactiva' : ''}`}
                >
                  <h2 className="pedido-cliente">{promo.nombre}</h2>
                  <p className="pedido-producto">{promo.categoria}</p>
                  <p className="pedido-total">{resumen.paquete}</p>
                  <p className="pedido-producto">Cuándo: {resumen.disponibilidad}</p>
                  <p className="pedido-producto">Canales: {resumen.canales}</p>
                  {promo.activo === false ? <p className="pedido-producto">Inactiva</p> : null}
                  <div className="tarjeta-acciones">
                    <button type="button" className="editar-btn" onClick={() => iniciarEdicion(promo)}>
                      Editar
                    </button>
                    <button
                      type="button"
                      className="boton-toggle-activo"
                      onClick={() => cambiarActivo(promo)}
                    >
                      {promo.activo === false ? 'Activar' : 'Desactivar'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}