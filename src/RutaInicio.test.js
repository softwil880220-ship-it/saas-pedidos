import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

jest.mock('./supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
    },
    from: jest.fn(),
  },
}));

jest.mock('./AuthContext', () => {
  const actual = jest.requireActual('./AuthContext');
  return {
    ...actual,
    useAuth: jest.fn(),
  };
});

jest.mock('./VistaLandingUrtech', () => function VistaLandingUrtechMock() {
  return <div data-testid="landing-principal">landing</div>;
});

import RutaInicio from './RutaInicio';
import { useAuth, rutaPorRol } from './AuthContext';

const authOperativo = {
  session: { user: { id: 'u1' } },
  cargando: false,
  usuario: { negocio_id: 'neg-1' },
  rol: 'cajero',
  modulosNegocio: { habilitar_clientes: false, habilitar_inventario: false },
};

describe('RutaInicio', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAuth.mockReset();
  });

  test('muestra carga mientras auth está cargando', () => {
    useAuth.mockReturnValue({ session: null, cargando: true });

    render(
      <MemoryRouter>
        <RutaInicio>
          <div data-testid="dashboard">dashboard</div>
        </RutaInicio>
      </MemoryRouter>
    );

    expect(screen.getByText('Cargando sesión...')).toBeInTheDocument();
  });

  test('con sesión renderiza el dashboard protegido', () => {
    useAuth.mockReturnValue(authOperativo);

    render(
      <MemoryRouter>
        <RutaInicio>
          <div data-testid="dashboard">dashboard</div>
        </RutaInicio>
      </MemoryRouter>
    );

    expect(screen.getByTestId('dashboard')).toBeInTheDocument();
    expect(screen.queryByTestId('landing-principal')).not.toBeInTheDocument();
  });

  test('sin sesión ni marca muestra landing', () => {
    useAuth.mockReturnValue({ session: null, cargando: false });

    render(
      <MemoryRouter>
        <RutaInicio>
          <div data-testid="dashboard">dashboard</div>
        </RutaInicio>
      </MemoryRouter>
    );

    expect(screen.getByTestId('landing-principal')).toBeInTheDocument();
  });

  test('sin sesión con marca redirige a login', () => {
    window.localStorage.setItem('urtech_dispositivo_conocido', '1');
    useAuth.mockReturnValue({ session: null, cargando: false });

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <RutaInicio>
                <div data-testid="dashboard">dashboard</div>
              </RutaInicio>
            }
          />
          <Route path="/login" element={<div data-testid="login-page">login</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByTestId('login-page')).toBeInTheDocument();
    expect(screen.queryByTestId('landing-principal')).not.toBeInTheDocument();
  });
});

describe('rutaPorRol (sin cambios para roles operativos)', () => {
  test('roles operativos y de campo mantienen sus rutas', () => {
    expect(rutaPorRol('dueno')).toBe('/');
    expect(rutaPorRol('administrador')).toBe('/');
    expect(rutaPorRol('cajero')).toBe('/');
    expect(rutaPorRol('mesero')).toBe('/');
    expect(rutaPorRol('cocina')).toBe('/cocina');
    expect(rutaPorRol('cocina2')).toBe('/cocina2');
    expect(rutaPorRol('repartidor')).toBe('/repartidor');
  });
});