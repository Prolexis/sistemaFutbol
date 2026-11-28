/**
 * Liga 1 — Aplicación Frontend ES6+ (v12)
 * Principio central: claridad, rapidez de uso, baja fricción y accesibilidad WCAG 2.2 AA.
 * Consume exclusivamente las APIs REST a través del API Gateway.
 */

// =====================================================================
// 0. TEMA INICIAL ANTES DEL PRIMER PINTADO
// =====================================================================
(function initTheme() {
  const saved = localStorage.getItem('liga-theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
})();

// =====================================================================
// 1. CONFIGURACIÓN DEL API GATEWAY Y ENDPOINTS
// =====================================================================
const GATEWAY_BASE_URL = (() => {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get('gateway');
  if (fromQuery) {
    const clean = fromQuery.replace(/\/+$/, '');
    localStorage.setItem('liga-gateway-url', clean);
    return clean;
  }
  const devStaticPorts = new Set(['5500', '5501', '3000', '5173']);
  if (window.location.protocol.startsWith('http') && !devStaticPorts.has(window.location.port)) {
    return window.location.origin;
  }
  const fromStorage = localStorage.getItem('liga-gateway-url');
  if (fromStorage) return fromStorage.replace(/\/+$/, '');
  return 'http://localhost:8080';
})();

const API_BASE = `${GATEWAY_BASE_URL}/api`;
const API = {
  equipos: {
    listar: () => `${API_BASE}/equipos`,
    crear: () => `${API_BASE}/equipos`,
    obtenerPorId: (id) => `${API_BASE}/equipos/${id}`,
    actualizar: (id) => `${API_BASE}/equipos/${id}`,
    eliminar: (id) => `${API_BASE}/equipos/${id}`,
    buscar: (nombre) => `${API_BASE}/equipos/buscar?nombre=${encodeURIComponent(nombre)}`
  },
  encuentros: {
    listar: () => `${API_BASE}/encuentros`,
    listarFiltrado: (params) => `${API_BASE}/encuentros?${params}`,
    crear: () => `${API_BASE}/encuentros`,
    obtenerPorId: (id) => `${API_BASE}/encuentros/${id}`,
    actualizar: (id) => `${API_BASE}/encuentros/${id}`,
    eliminar: (id) => `${API_BASE}/encuentros/${id}`,
    tablaPosiciones: () => `${API_BASE}/encuentros/tabla-posiciones`,
    recientes: () => `${API_BASE}/encuentros/recientes`
  },
  estadisticas: {
    exportarCsv: () => `${API_BASE}/estadisticas/posiciones/export/csv`,
    resumen: () => `${API_BASE}/estadisticas/resumen`,
    equipoStats: (id) => `${API_BASE}/equipos/${id}/estadisticas`
  }
};

// =====================================================================
// 2. ESTADO GLOBAL
// =====================================================================
let equiposCache = [];
let encuentrosCache = [];
let encuentrosMostrados = [];
let recientesCache = [];
let tablaPosicionesCache = [];
let resumenCache = null;
let statsEquiposCache = new Map();

let estadoFiltroActivo = 'TODOS';
let filtroServidorActivo = false;
let modoGraficoActual = 'goles'; // 'goles' | 'puntos'
let vistaEquiposActual = localStorage.getItem('liga-equipos-view') || 'grid';
let clubDrawerActualId = null;
let accionAEliminar = null;

let modalEquipoBS = null;
let modalEncuentroBS = null;
let modalEliminarBS = null;
let drawerClubBS = null;
let graficoPrincipalChart = null;

const MONOGRAM_COLORS = ['#0f4c3a', '#1d4ed8', '#991b1b', '#6d28d9', '#b45309', '#0f766e'];

const prefersReducedMotion = () =>
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// =====================================================================
// 3. CLIENTE HTTP RESILIENTE
// =====================================================================
async function fetchConTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    console.error('[Liga1 API] Error de red:', url, err);
    if (err.name === 'AbortError') {
      throw new Error('La solicitud tardó demasiado. Verifica tu conexión e intenta nuevamente.');
    }
    throw new Error('No se pudo conectar con el servidor. Verifica tu conexión e intenta nuevamente.');
  } finally {
    clearTimeout(timer);
  }
}

async function extraerErrorAmigable(res, contexto = 'completar la operación') {
  let detalle = '';
  try {
    const json = await res.json();
    detalle = json.error || json.message || '';
  } catch { /* sin JSON */ }

  console.error(`[Liga1 API] HTTP ${res.status} en ${res.url}:`, detalle || res.statusText);

  if (res.status === 400 || res.status === 404 || res.status === 409) {
    if (detalle) return new Error(detalle);
    return new Error(res.status === 404
      ? 'El registro solicitado no existe o ya fue eliminado.'
      : `Revisa los datos ingresados para ${contexto}.`);
  }
  if (res.status === 503 || res.status === 502 || res.status === 504) {
    return new Error('El servicio no está disponible temporalmente. Intenta nuevamente en unos segundos.');
  }
  return new Error(`No se pudo ${contexto}. Intenta nuevamente.`);
}

// =====================================================================
// 4. INICIALIZACIÓN
// =====================================================================
document.addEventListener('DOMContentLoaded', () => {
  const elModalEq = document.getElementById('modalEquipo');
  const elModalEnc = document.getElementById('modalEncuentro');
  const elModalDel = document.getElementById('modalConfirmarEliminar');
  const elDrawer = document.getElementById('drawerFichaClub');

  if (elModalEq) modalEquipoBS = new bootstrap.Modal(elModalEq);
  if (elModalEnc) modalEncuentroBS = new bootstrap.Modal(elModalEnc);
  if (elModalDel) modalEliminarBS = new bootstrap.Modal(elModalDel);
  if (elDrawer) drawerClubBS = new bootstrap.Offcanvas(elDrawer);

  // Formularios
  document.getElementById('formEquipo')?.addEventListener('submit', manejarSubmitEquipo);
  document.getElementById('formEncuentro')?.addEventListener('submit', manejarSubmitEncuentro);

  // Botones de apertura
  document.getElementById('btnAbrirModalEquipo')?.addEventListener('click', abrirModalNuevoEquipo);
  document.getElementById('btnAbrirModalEncuentro')?.addEventListener('click', abrirModalNuevoEncuentro);
  document.querySelectorAll('.btnAccesoRapidoPartido, .btnRegistrarPrimerEncuentro').forEach(b =>
    b.addEventListener('click', abrirModalNuevoEncuentro)
  );
  document.querySelectorAll('.btnCrearPrimerEquipo').forEach(b =>
    b.addEventListener('click', abrirModalNuevoEquipo)
  );

  // Reintentos seguros de lectura
  document.getElementById('btnReintentarTabla')?.addEventListener('click', cargarTablaPosiciones);
  document.getElementById('btnReintentarEncuentros')?.addEventListener('click', cargarEncuentros);
  document.getElementById('btnReintentarEquipos')?.addEventListener('click', cargarEquipos);
  document.getElementById('btnReintentarDashboard')?.addEventListener('click', cargarDashboard);

  // Refresco global único
  document.getElementById('btnRefrescarTodo')?.addEventListener('click', async () => {
    await cargarTodosLosDatos();
    mostrarToast('Información actualizada.', 'success');
  });

  // Clic o teclado en filas de la tabla -> Ficha del club
  const tbodyTabla = document.getElementById('tablaPosicionesBody');
  tbodyTabla?.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-equipo-id]');
    if (tr) abrirFichaClub(Number(tr.dataset.equipoId));
  });
  tbodyTabla?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const tr = e.target.closest('tr[data-equipo-id]');
      if (tr) { e.preventDefault(); abrirFichaClub(Number(tr.dataset.equipoId)); }
    }
  });

  // Acciones del Drawer
  document.getElementById('btnDrawerVerPartidos')?.addEventListener('click', () => {
    if (!clubDrawerActualId) return;
    drawerClubBS?.hide();
    irAEncuentrosDeClub(clubDrawerActualId);
  });
  document.getElementById('btnDrawerEditarClub')?.addEventListener('click', () => {
    if (!clubDrawerActualId) return;
    const id = clubDrawerActualId;
    drawerClubBS?.hide();
    prepararEdicionEquipo(id);
  });

  // Selector de vista Cuadrícula / Lista en Equipos
  function aplicarVistaEquipos(vista) {
    vistaEquiposActual = vista === 'list' ? 'list' : 'grid';
    localStorage.setItem('liga-equipos-view', vistaEquiposActual);
    const cont = document.getElementById('listaEquiposContainer');
    const bGrid = document.getElementById('btnVistaEquiposGrid');
    const bList = document.getElementById('btnVistaEquiposLista');
    if (cont) {
      cont.classList.toggle('teams-grid', vistaEquiposActual === 'grid');
      cont.classList.toggle('teams-list', vistaEquiposActual === 'list');
    }
    bGrid?.classList.toggle('active', vistaEquiposActual === 'grid');
    bGrid?.setAttribute('aria-pressed', String(vistaEquiposActual === 'grid'));
    bList?.classList.toggle('active', vistaEquiposActual === 'list');
    bList?.setAttribute('aria-pressed', String(vistaEquiposActual === 'list'));
  }
  aplicarVistaEquipos(vistaEquiposActual);
  document.getElementById('btnVistaEquiposGrid')?.addEventListener('click', () => aplicarVistaEquipos('grid'));
  document.getElementById('btnVistaEquiposLista')?.addEventListener('click', () => aplicarVistaEquipos('list'));

  // Delegación en Equipos
  document.getElementById('listaEquiposContainer')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.action === 'ver-partidos-equipo') irAEncuentrosDeClub(id);
    else if (btn.dataset.action === 'edit-equipo') prepararEdicionEquipo(id);
    else if (btn.dataset.action === 'delete-equipo') {
      const eq = equiposCache.find(item => item.id === id);
      confirmarEliminarEquipo(id, eq ? eq.nombre : 'este equipo');
    }
  });

  // Delegación en Encuentros
  document.getElementById('listaEncuentrosContainer')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.action === 'edit-encuentro') prepararEdicionEncuentro(id);
    else if (btn.dataset.action === 'delete-encuentro') confirmarEliminarEncuentro(id);
  });

  // Confirmar eliminación sin doble clic
  const btnConfirmarEliminar = document.getElementById('btnConfirmarEliminacionAccion');
  btnConfirmarEliminar?.addEventListener('click', async () => {
    if (typeof accionAEliminar !== 'function' || btnConfirmarEliminar.disabled) return;
    setBotonCargando(btnConfirmarEliminar, true, 'Eliminando...');
    try {
      await accionAEliminar();
      modalEliminarBS?.hide();
      accionAEliminar = null;
    } finally {
      setBotonCargando(btnConfirmarEliminar, false, 'Eliminar');
    }
  });

  // Tema Claro / Oscuro
  const btnToggle = document.getElementById('btnToggleDarkMode');
  const iconDM = document.getElementById('iconDarkMode');

  function aplicarTema(tema) {
    document.documentElement.setAttribute('data-theme', tema);
    localStorage.setItem('liga-theme', tema);
    const esOscuro = tema === 'dark';
    if (iconDM) iconDM.className = esOscuro ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
    if (btnToggle) {
      btnToggle.setAttribute('aria-pressed', String(esOscuro));
      btnToggle.setAttribute('title', esOscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    }
    if (graficoPrincipalChart) requestAnimationFrame(() => renderGraficoPrincipal());
  }
  aplicarTema(localStorage.getItem('liga-theme') || 'light');
  btnToggle?.addEventListener('click', () => {
    const actual = document.documentElement.getAttribute('data-theme');
    aplicarTema(actual === 'dark' ? 'light' : 'dark');
  });

  // Sincronización Escritorio <-> Móvil
  const desktopTabs = document.querySelectorAll('#mainTabs button[data-bs-toggle="pill"]');
  const mobileTabs = document.querySelectorAll('#mainTabsMobile button[data-tab-target]');

  function sincronizarTabsMovil(targetId) {
    mobileTabs.forEach(btn => {
      const activo = btn.getAttribute('data-tab-target') === targetId;
      btn.classList.toggle('active', activo);
      btn.setAttribute('aria-selected', String(activo));
    });
  }

  mobileTabs.forEach(mBtn => {
    mBtn.addEventListener('click', () => {
      const targetId = mBtn.getAttribute('data-tab-target');
      const dBtn = document.querySelector(`#mainTabs button[data-bs-target="${targetId}"]`);
      if (dBtn) bootstrap.Tab.getOrCreateInstance(dBtn).show();
      sincronizarTabsMovil(targetId);
    });
  });

  desktopTabs.forEach(tabEl => {
    tabEl.addEventListener('shown.bs.tab', (event) => {
      const targetId = event.target.getAttribute('data-bs-target');
      sincronizarTabsMovil(targetId);
      if (targetId === '#tab-tabla') {
        renderizarTablaPosiciones(tablaPosicionesCache);
      } else if (targetId === '#tab-encuentros') {
        aplicarVistaEncuentros();
      } else if (targetId === '#tab-equipos') {
        filtrarEquipos(document.getElementById('inputBuscarEquipo')?.value || '');
      } else if (targetId === '#tab-dashboard') {
        if (statsEquiposCache.size > 0) {
          requestAnimationFrame(() => {
            renderGraficoPrincipal();
            renderizarCardsRachas(Array.from(statsEquiposCache.values()));
            renderUltimosResultados(recientesCache);
          });
        } else {
          cargarDashboard();
        }
      }
    });
  });

  // Toggle gráfico Goles / Puntos
  document.querySelectorAll('button[data-chart-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      modoGraficoActual = btn.dataset.chartMode;
      document.querySelectorAll('button[data-chart-mode]').forEach(b => b.classList.toggle('active', b === btn));
      renderGraficoPrincipal();
    });
  });

  // Filtros de encuentros
  document.getElementById('pillsEstadoEncuentros')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-estado]');
    if (!btn) return;
    estadoFiltroActivo = btn.dataset.estado;
    document.querySelectorAll('#pillsEstadoEncuentros button[data-estado]').forEach(b => b.classList.toggle('active', b === btn));
    aplicarVistaEncuentros();
  });
  document.getElementById('filtroEquipoEncuentro')?.addEventListener('change', filtrarEncuentrosPorFecha);
  document.getElementById('btnFiltrarEncuentrosFecha')?.addEventListener('click', filtrarEncuentrosPorFecha);
  document.getElementById('btnLimpiarFiltroEncuentros')?.addEventListener('click', limpiarFiltroEncuentros);

  // Validación en vivo: Equipo
  document.getElementById('equipoNombre')?.addEventListener('input', () => validarCampoEquipo('equipoNombre'));
  document.getElementById('equipoCiudad')?.addEventListener('input', () => validarCampoEquipo('equipoCiudad'));

  // Validación en vivo: Partido
  const selLocal = document.getElementById('selectEquipoLocal');
  const selVis = document.getElementById('selectEquipoVisitante');
  function alCambiarEquipos() {
    sincronizarOpcionesRivales();
    validarSeleccionEquipos();
    actualizarComboboxEstadios();
  }
  selLocal?.addEventListener('change', alCambiarEquipos);
  selVis?.addEventListener('change', alCambiarEquipos);
  document.getElementById('encuentroFecha')?.addEventListener('change', validarCampoFecha);
  document.getElementById('golesLocal')?.addEventListener('input', () => validarCampoGoles('golesLocal', 'errGolesLocal'));
  document.getElementById('golesVisitante')?.addEventListener('input', () => validarCampoGoles('golesVisitante', 'errGolesVisitante'));

  // Estadio por excepción
  const selEstadio = document.getElementById('encuentroEstadio');
  selEstadio?.addEventListener('change', () => {
    const wrap = document.getElementById('contenedorEstadioCustom');
    if (selEstadio.value === '__CUSTOM__') {
      wrap?.classList.remove('hidden');
      document.getElementById('encuentroEstadioCustom')?.focus();
    } else {
      wrap?.classList.add('hidden');
      limpiarErrorCampo('encuentroEstadioCustom', 'errEstadioCustom');
    }
  });
  document.getElementById('btnToggleExcepcionEstadio')?.addEventListener('click', () => {
    if (!selEstadio) return;
    if (selEstadio.disabled) {
      selEstadio.disabled = false;
      actualizarComboboxEstadios(selEstadio.value, true);
    } else {
      actualizarComboboxEstadios(null, false);
    }
  });

  // Posesión complementaria
  const inPosL = document.getElementById('posesionLocal');
  const inPosV = document.getElementById('posesionVisitante');
  if (inPosL && inPosV) {
    inPosL.addEventListener('input', () => {
      let v = parseInt(inPosL.value, 10);
      v = isNaN(v) ? 0 : Math.max(0, Math.min(100, v));
      inPosV.value = 100 - v;
      actualizarResumenStatsOpcionales();
    });
    inPosV.addEventListener('input', () => {
      let v = parseInt(inPosV.value, 10);
      v = isNaN(v) ? 0 : Math.max(0, Math.min(100, v));
      inPosL.value = 100 - v;
      actualizarResumenStatsOpcionales();
    });
  }
  ['amarillasLocal', 'rojasLocal', 'tirosLocal', 'amarillasVisitante', 'rojasVisitante', 'tirosVisitante'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', actualizarResumenStatsOpcionales);
  });

  // Búsqueda en vivo de equipos
  let debounceEq = null;
  document.getElementById('inputBuscarEquipo')?.addEventListener('input', (e) => {
    clearTimeout(debounceEq);
    debounceEq = setTimeout(() => filtrarEquipos(e.target.value), 160);
  });

  // Exportaciones
  document.getElementById('btnExportarPosicionesCSV')?.addEventListener('click', exportarPosicionesCSV);
  document.getElementById('btnExportarPosicionesExcel')?.addEventListener('click', exportarPosicionesExcel);
  document.getElementById('btnExportarPosicionesPDF')?.addEventListener('click', exportarPosicionesPDF);

  // Skeleton inicial y carga de datos
  renderSkeletonTabla();
  renderSkeletonEncuentros();
  renderSkeletonEquipos();
  cargarTodosLosDatos();
});

// =====================================================================
// 5. SKELETON LOADERS
// =====================================================================
function renderSkeletonTabla() {
  const tbody = document.getElementById('tablaPosicionesBody');
  if (!tbody) return;
  tbody.innerHTML = Array.from({ length: 6 }).map(() => `
    <tr>
      <td class="text-center"><span class="skeleton" style="width:22px;height:20px;"></span></td>
      <td><div class="d-flex align-items-center gap-2"><span class="skeleton" style="width:28px;height:28px;"></span><span class="skeleton" style="width:140px;height:14px;"></span></div></td>
      <td class="text-center"><span class="skeleton" style="width:20px;height:14px;"></span></td>
      <td class="text-center col-hide-sm"><span class="skeleton" style="width:20px;height:14px;"></span></td>
      <td class="text-center col-hide-sm"><span class="skeleton" style="width:20px;height:14px;"></span></td>
      <td class="text-center col-hide-sm"><span class="skeleton" style="width:20px;height:14px;"></span></td>
      <td class="text-center col-hide-lg"><span class="skeleton" style="width:20px;height:14px;"></span></td>
      <td class="text-center col-hide-lg"><span class="skeleton" style="width:20px;height:14px;"></span></td>
      <td class="text-center"><span class="skeleton" style="width:24px;height:14px;"></span></td>
      <td class="text-center"><span class="skeleton" style="width:28px;height:16px;"></span></td>
      <td class="text-center col-hide-xl"><span class="skeleton" style="width:86px;height:16px;"></span></td>
    </tr>
  `).join('');
}

function renderSkeletonEncuentros() {
  const cont = document.getElementById('listaEncuentrosContainer');
  if (!cont) return;
  cont.innerHTML = `<div class="matches-grid">${Array.from({ length: 4 }).map(() => `
    <div class="match-row-card">
      <span class="skeleton" style="width:45%;height:14px;"></span>
      <span class="skeleton" style="width:100%;height:34px;"></span>
      <span class="skeleton" style="width:65%;height:12px;"></span>
    </div>
  `).join('')}</div>`;
}

function renderSkeletonEquipos() {
  const cont = document.getElementById('listaEquiposContainer');
  if (!cont) return;
  cont.innerHTML = Array.from({ length: 6 }).map(() => `
    <div class="club-card-compact">
      <div class="club-card-main">
        <span class="skeleton" style="width:42px;height:42px;"></span>
        <div class="flex-grow-1 d-flex flex-column gap-2">
          <span class="skeleton" style="width:70%;height:14px;"></span>
          <span class="skeleton" style="width:45%;height:12px;"></span>
        </div>
      </div>
    </div>
  `).join('');
}

// =====================================================================
// 6. CARGA DE DATOS VÍA API GATEWAY
// =====================================================================
async function cargarTodosLosDatos() {
  const btn = document.getElementById('btnRefrescarTodo');
  setBotonCargando(btn, true, 'Actualizando...');
  try {
    await Promise.all([
      cargarTablaPosiciones(),
      cargarEncuentros(),
      cargarEquipos(),
      cargarRecientes()
    ]);
    await cargarDashboardSilencioso();
    actualizarResumenStrip();
    renderizarTablaPosiciones(tablaPosicionesCache);
    marcarUltimaActualizacion();
  } finally {
    setBotonCargando(btn, false, 'Actualizar');
  }
}

function marcarUltimaActualizacion() {
  const el = document.getElementById('textoUltimaActualizacion');
  if (!el) return;
  const ahora = new Date();
  el.textContent = `Actualizado ${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
}

async function cargarTablaPosiciones() {
  ocultarBannerError('errorTablaBanner');
  try {
    const res = await fetchConTimeout(API.encuentros.tablaPosiciones());
    if (!res.ok) throw await extraerErrorAmigable(res, 'cargar la tabla de posiciones');
    const data = await res.json();
    tablaPosicionesCache = Array.isArray(data) ? data : [];
    renderizarTablaPosiciones(tablaPosicionesCache);
    actualizarResumenStrip();
  } catch (err) {
    mostrarBannerError('errorTablaBanner', 'errorTablaTexto', err.message);
    if (tablaPosicionesCache.length === 0) renderizarTablaPosiciones([]);
  }
}

async function cargarEquipos() {
  ocultarBannerError('errorEquiposBanner');
  try {
    const res = await fetchConTimeout(API.equipos.listar());
    if (!res.ok) throw await extraerErrorAmigable(res, 'cargar la lista de equipos');
    const data = await res.json();
    equiposCache = Array.isArray(data) ? data : [];
    const q = document.getElementById('inputBuscarEquipo')?.value || '';
    if (q.trim()) filtrarEquipos(q);
    else renderizarEquipos(equiposCache, false);
    poblarSelectsEquipos(equiposCache);
  } catch (err) {
    mostrarBannerError('errorEquiposBanner', 'errorEquiposTexto', err.message);
  }
}

async function cargarEncuentros() {
  ocultarBannerError('errorEncuentrosBanner');
  try {
    const res = await fetchConTimeout(API.encuentros.listar());
    if (!res.ok) throw await extraerErrorAmigable(res, 'cargar la lista de encuentros');
    const data = await res.json();
    encuentrosCache = Array.isArray(data) ? data : [];
    encuentrosMostrados = encuentrosCache;
    filtroServidorActivo = false;
    actualizarContadoresEstado(encuentrosMostrados);
    renderizarChipsFiltros();
    aplicarVistaEncuentros();
  } catch (err) {
    mostrarBannerError('errorEncuentrosBanner', 'errorEncuentrosTexto', err.message);
  }
}

async function cargarRecientes() {
  try {
    const res = await fetchConTimeout(API.encuentros.recientes());
    if (!res.ok) return;
    const data = await res.json();
    recientesCache = Array.isArray(data) ? data : [];
    renderUltimosResultados(recientesCache);
  } catch (err) {
    console.warn('[Liga1] No se pudieron cargar recientes:', err);
  }
}

// =====================================================================
// 7. RESUMEN COMPACTO Y TABLA DE POSICIONES
// =====================================================================
function actualizarResumenStrip() {
  const lider = tablaPosicionesCache[0];
  const elEsc = document.getElementById('stripLiderEscudo');
  const elNom = document.getElementById('stripLiderNombre');
  const elPts = document.getElementById('stripLiderPuntos');

  if (lider) {
    if (elEsc) elEsc.innerHTML = avatarEquipo(lider.equipoNombre, 'shield-xs');
    if (elNom) elNom.textContent = lider.equipoNombre;
    if (elPts) elPts.textContent = `(${pluralizar(lider.puntos, 'pto', 'pts')})`;
  } else {
    if (elEsc) elEsc.innerHTML = '';
    if (elNom) elNom.textContent = 'Sin datos';
    if (elPts) elPts.textContent = '';
  }

  const partidos = resumenCache?.totalPartidos ?? encuentrosCache.filter(e => e.estado !== 'PROGRAMADO' && e.estado !== 'SUSPENDIDO').length;
  const goles = resumenCache?.totalGoles ?? encuentrosCache.reduce((s, e) => s + (e.golesLocal || 0) + (e.golesVisitante || 0), 0);

  document.getElementById('stripTotalPartidos').textContent = String(partidos);
  document.getElementById('stripPartidosLbl').textContent = partidos === 1 ? 'partido' : 'partidos';
  document.getElementById('stripTotalGoles').textContent = String(goles);
  document.getElementById('stripGolesLbl').textContent = goles === 1 ? 'gol' : 'goles';
}

function renderizarTablaPosiciones(lista) {
  const tbody = document.getElementById('tablaPosicionesBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (!lista || lista.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="11" class="text-center py-5 px-3">
          <div class="fw-bold mb-1" style="color:var(--text-main);">Aún no hay posiciones disponibles</div>
          <div class="small" style="color:var(--text-muted);">Registra equipos y resultados para calcular automáticamente la tabla.</div>
        </td>
      </tr>
    `;
    return;
  }

  lista.forEach((item) => {
    const tr = document.createElement('tr');
    tr.className = 'clickable-row';
    tr.dataset.equipoId = item.equipoId;
    tr.setAttribute('tabindex', '0');
    tr.setAttribute('aria-label', `Puesto ${item.posicion}: ${item.equipoNombre}, ${item.puntos} puntos. Pulsa para ver detalles.`);

    let posHtml = `<span class="pos-badge pos-n">${item.posicion}</span>`;
    if (item.posicion === 1) { tr.classList.add('row-oro'); posHtml = `<span class="pos-badge pos-1" title="1.º puesto">1</span>`; }
    else if (item.posicion === 2) { tr.classList.add('row-plata'); posHtml = `<span class="pos-badge pos-2" title="2.º puesto">2</span>`; }
    else if (item.posicion === 3) { tr.classList.add('row-bronce'); posHtml = `<span class="pos-badge pos-3" title="3.º puesto">3</span>`; }

    const dg = item.diferenciaGoles ?? 0;
    const dgClass = dg > 0 ? 'dg-pos' : (dg < 0 ? 'dg-neg' : 'dg-zero');
    const dgStr = dg > 0 ? `+${dg}` : `${dg}`;

    const st = statsEquiposCache.get(item.equipoId);
    const racha = st?.racha || [];
    const rachaHtml = racha.length > 0
      ? `<div class="form-dots-row">${renderDotsRacha(racha)}</div>`
      : `<span class="small" style="color:var(--text-muted);">--</span>`;

    tr.innerHTML = `
      <td class="text-center tabular-nums">${posHtml}</td>
      <td>
        <div class="club-cell">
          ${avatarEquipo(item.equipoNombre, 'shield-sm')}
          <div style="min-width:0;">
            <div class="club-name truncate">${escapeHtml(item.equipoNombre)}</div>
            <div class="club-sub truncate tabular-nums">
              ${escapeHtml(item.ciudad || '')}<span class="mobile-only-inline">${item.ciudad ? ' · ' : ''}${item.partidosGanados}G ${item.partidosEmpatados}E ${item.partidosPerdidos}P</span>
            </div>
          </div>
        </div>
      </td>
      <td class="text-center tabular-nums fw-semibold" style="color:var(--text-main);">${item.partidosJugados}</td>
      <td class="text-center tabular-nums col-hide-sm">${item.partidosGanados}</td>
      <td class="text-center tabular-nums col-hide-sm">${item.partidosEmpatados}</td>
      <td class="text-center tabular-nums col-hide-sm">${item.partidosPerdidos}</td>
      <td class="text-center tabular-nums col-hide-lg">${item.golesAFavor}</td>
      <td class="text-center tabular-nums col-hide-lg">${item.golesEnContra}</td>
      <td class="text-center tabular-nums ${dgClass}">${dgStr}</td>
      <td class="text-center tabular-nums"><span class="pts-value">${item.puntos}</span></td>
      <td class="text-center col-hide-xl">${rachaHtml}</td>
    `;
    tbody.appendChild(tr);
  });
}

// =====================================================================
// 8. DRAWER FICHA DEL CLUB
// =====================================================================
function abrirFichaClub(equipoId) {
  const club = equiposCache.find(e => e.id === equipoId);
  const pos = tablaPosicionesCache.find(p => p.equipoId === equipoId);
  const st = statsEquiposCache.get(equipoId);
  if (!club && !pos) return;

  clubDrawerActualId = equipoId;
  const nombre = club?.nombre || pos?.equipoNombre || 'Club';
  const ciudad = club?.ciudad || pos?.ciudad || '';
  const estadio = club?.estadio || 'Sin estadio registrado';

  document.getElementById('drawerClubEscudo').innerHTML = avatarEquipo(nombre, 'shield-md');
  document.getElementById('drawerClubNombre').textContent = nombre;
  document.getElementById('drawerClubSede').textContent = `${ciudad}${ciudad ? ' · ' : ''}${estadio}`;
  document.getElementById('drawerClubPuesto').textContent = pos ? `Puesto ${pos.posicion} · ${pluralizar(pos.puntos, 'pto', 'pts')}` : 'Sin clasificar';

  const pj = pos?.partidosJugados ?? st?.PJ ?? 0;
  const pg = pos?.partidosGanados ?? st?.PG ?? 0;
  const pe = pos?.partidosEmpatados ?? st?.PE ?? 0;
  const pp = pos?.partidosPerdidos ?? st?.PP ?? 0;
  const gf = pos?.golesAFavor ?? st?.GF ?? 0;
  const gc = pos?.golesEnContra ?? st?.GC ?? 0;
  const dg = pos?.diferenciaGoles ?? st?.diferenciaGoles ?? 0;

  document.getElementById('drawerClubStatsGrid').innerHTML = `
    <div class="p-2 rounded-2" style="background:var(--surface-2);">
      <div class="fw-bold fs-6" style="color:var(--text-main);">${pj}</div>
      <div class="small" style="color:var(--text-muted);">PJ</div>
    </div>
    <div class="p-2 rounded-2" style="background:var(--surface-2);">
      <div class="fw-bold fs-6" style="color:var(--text-main);">${pg}-${pe}-${pp}</div>
      <div class="small" style="color:var(--text-muted);">G-E-P</div>
    </div>
    <div class="p-2 rounded-2" style="background:var(--surface-2);">
      <div class="fw-bold fs-6" style="color:var(--text-main);">${gf}:${gc}</div>
      <div class="small" style="color:var(--text-muted);">GF:GC</div>
    </div>
    <div class="p-2 rounded-2" style="background:var(--surface-2);">
      <div class="fw-bold fs-6 ${dg > 0 ? 'dg-pos' : dg < 0 ? 'dg-neg' : 'dg-zero'}">${dg > 0 ? '+' + dg : dg}</div>
      <div class="small" style="color:var(--text-muted);">DG</div>
    </div>
  `;

  const racha = st?.racha || [];
  document.getElementById('drawerClubRacha').innerHTML = racha.length
    ? renderDotsRacha(racha)
    : `<span class="small" style="color:var(--text-muted);">Sin partidos</span>`;

  const partidosClub = encuentrosCache
    .filter(e => e.equipoLocal?.id === equipoId || e.equipoVisitante?.id === equipoId)
    .slice(0, 6);

  const contPartidos = document.getElementById('drawerClubPartidos');
  contPartidos.innerHTML = partidosClub.length === 0
    ? `<div class="small py-3 text-center" style="color:var(--text-muted);">Sin encuentros registrados.</div>`
    : partidosClub.map(enc => `
        <div class="flat-list-row">
          <div style="min-width:0;flex:1;">
            <div class="small fw-bold truncate" style="color:var(--text-main);">
              ${escapeHtml(enc.equipoLocal?.nombre || '')} vs ${escapeHtml(enc.equipoVisitante?.nombre || '')}
            </div>
            <div style="font-size:0.75rem;color:var(--text-muted);">
              ${enc.jornada ? 'Jornada ' + enc.jornada + ' · ' : ''}${formatearFecha(enc.fecha)}
            </div>
          </div>
          <span class="score-pill" style="font-size:0.86rem;padding:0.18rem 0.55rem;">${enc.golesLocal} - ${enc.golesVisitante}</span>
        </div>
      `).join('');

  drawerClubBS?.show();
}

function irAEncuentrosDeClub(equipoId) {
  const sel = document.getElementById('filtroEquipoEncuentro');
  if (sel) sel.value = String(equipoId);
  const tabBtn = document.getElementById('tab-encuentros-btn');
  if (tabBtn) bootstrap.Tab.getOrCreateInstance(tabBtn).show();
  filtrarEncuentrosPorFecha();
}

// =====================================================================
// 9. ENCUENTROS COMPACTOS AGRUPADOS POR JORNADA
// =====================================================================
function actualizarContadoresEstado(lista) {
  const c = { TODOS: lista.length, FINALIZADO: 0, EN_JUEGO: 0, PROGRAMADO: 0, SUSPENDIDO: 0 };
  lista.forEach(e => {
    const st = (e.estado || 'FINALIZADO').toUpperCase();
    if (c[st] !== undefined) c[st]++;
  });
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
  set('cntEstadoTodos', c.TODOS);
  set('cntEstadoFinalizado', c.FINALIZADO);
  set('cntEstadoEnJuego', c.EN_JUEGO);
  set('cntEstadoProgramado', c.PROGRAMADO);
  set('cntEstadoSuspendido', c.SUSPENDIDO);
}

function aplicarVistaEncuentros() {
  const filtrados = estadoFiltroActivo === 'TODOS'
    ? encuentrosMostrados
    : encuentrosMostrados.filter(e => (e.estado || 'FINALIZADO').toUpperCase() === estadoFiltroActivo);
  renderizarEncuentros(filtrados, filtroServidorActivo || estadoFiltroActivo !== 'TODOS');
}

function renderizarEncuentros(lista, hayFiltros = false) {
  const container = document.getElementById('listaEncuentrosContainer');
  const empty = document.getElementById('sinEncuentrosMsg');
  if (!container) return;
  container.innerHTML = '';

  if (!lista || lista.length === 0) {
    document.getElementById('sinEncuentrosTitulo').textContent = hayFiltros ? 'Sin resultados para los filtros aplicados' : 'No hay encuentros registrados';
    document.getElementById('sinEncuentrosDesc').textContent = hayFiltros
      ? 'Modifica los criterios o pulsa «Limpiar filtros» para ver todo el calendario.'
      : 'Registra el primer partido para actualizar la tabla de posiciones.';
    empty?.classList.remove('hidden');
    return;
  }
  empty?.classList.add('hidden');

  const grupos = new Map();
  lista.forEach(enc => {
    const j = enc.jornada || 1;
    if (!grupos.has(j)) grupos.set(j, []);
    grupos.get(j).push(enc);
  });

  Array.from(grupos.keys()).sort((a, b) => b - a).forEach(jornada => {
    const partidos = grupos.get(jornada);
    const sec = document.createElement('div');
    sec.className = 'jornada-group';
    sec.innerHTML = `
      <div class="jornada-header">
        <h3 class="jornada-title">Jornada ${jornada}</h3>
        <span class="small fw-semibold" style="color:var(--text-muted);">${pluralizar(partidos.length, 'partido', 'partidos')}</span>
      </div>
      <div class="matches-grid"></div>
    `;
    const grid = sec.querySelector('.matches-grid');
    partidos.forEach(enc => grid.appendChild(crearTarjetaEncuentro(enc)));
    container.appendChild(sec);
  });
}

function crearTarjetaEncuentro(enc) {
  const card = document.createElement('article');
  card.className = 'match-row-card';

  const locNom = enc.equipoLocal?.nombre || 'Equipo local';
  const visNom = enc.equipoVisitante?.nombre || 'Equipo visitante';
  const locGana = enc.golesLocal > enc.golesVisitante;
  const visGana = enc.golesVisitante > enc.golesLocal;
  const estado = (enc.estado || 'FINALIZADO').toUpperCase();

  const posL = enc.posesionLocal != null ? enc.posesionLocal : 50;
  const posV = enc.posesionVisitante != null ? enc.posesionVisitante : 50;
  const tirL = enc.tirosLocal || 0;
  const tirV = enc.tirosVisitante || 0;
  const amL = enc.tarjetasAmarillasLocal || 0;
  const amV = enc.tarjetasAmarillasVisitante || 0;
  const rojL = enc.tarjetasRojasLocal || 0;
  const rojV = enc.tarjetasRojasVisitante || 0;
  const tieneStats = (posL !== 50 || tirL > 0 || tirV > 0 || amL > 0 || amV > 0 || rojL > 0 || rojV > 0);

  const extraHtml = tieneStats ? `
    <div class="match-extra-line tabular-nums">
      <span>Posesión: <strong style="color:var(--text-main);">${posL}% - ${posV}%</strong></span>
      <span>Tiros: <strong style="color:var(--text-main);">${tirL} - ${tirV}</strong></span>
      <span>Amarillas: <strong style="color:var(--text-main);">${amL} - ${amV}</strong>${(rojL + rojV) > 0 ? ` &middot; Rojas: <strong style="color:var(--danger-text);">${rojL} - ${rojV}</strong>` : ''}</span>
    </div>
  ` : '';

  card.innerHTML = `
    <div class="match-top-line">
      <div class="d-flex align-items-center gap-2 flex-wrap">
        ${renderBadgeEstado(estado)}
        <span class="tabular-nums">${formatearFecha(enc.fecha)}${enc.hora ? ' · ' + escapeHtml(enc.hora) : ''}</span>
      </div>
      <span class="small">Jornada ${enc.jornada || 1}</span>
    </div>

    <div class="match-board-desktop">
      <div class="match-team-side local">
        <span class="match-team-name truncate ${locGana ? 'winner' : ''}" title="${escapeHtml(locNom)}">${escapeHtml(locNom)}</span>
        ${avatarEquipo(locNom, 'shield-sm')}
      </div>
      <div class="score-pill" aria-label="Marcador ${enc.golesLocal} a ${enc.golesVisitante}">
        ${enc.golesLocal} &ndash; ${enc.golesVisitante}
      </div>
      <div class="match-team-side visit">
        ${avatarEquipo(visNom, 'shield-sm')}
        <span class="match-team-name truncate ${visGana ? 'winner' : ''}" title="${escapeHtml(visNom)}">${escapeHtml(visNom)}</span>
      </div>
    </div>

    <div class="match-board-mobile">
      <div class="match-mobile-row">
        <div class="d-flex align-items-center gap-2" style="min-width:0;">
          ${avatarEquipo(locNom, 'shield-sm')}
          <span class="match-team-name truncate ${locGana ? 'winner' : ''}">${escapeHtml(locNom)}</span>
        </div>
        <span class="score-pill" style="font-size:0.95rem;padding:0.18rem 0.6rem;">${enc.golesLocal}</span>
      </div>
      <div class="match-mobile-row">
        <div class="d-flex align-items-center gap-2" style="min-width:0;">
          ${avatarEquipo(visNom, 'shield-sm')}
          <span class="match-team-name truncate ${visGana ? 'winner' : ''}">${escapeHtml(visNom)}</span>
        </div>
        <span class="score-pill" style="font-size:0.95rem;padding:0.18rem 0.6rem;">${enc.golesVisitante}</span>
      </div>
    </div>

    ${extraHtml}

    <div class="match-bottom-line">
      <div class="d-flex align-items-center gap-3 flex-wrap" style="min-width:0;">
        ${enc.estadio ? `<span class="truncate" style="max-width:190px;" title="${escapeHtml(enc.estadio)}"><i class="bi bi-geo-alt me-1" aria-hidden="true"></i>${escapeHtml(enc.estadio)}</span>` : ''}
        ${enc.arbitro ? `<span class="truncate" style="max-width:140px;" title="Árbitro: ${escapeHtml(enc.arbitro)}"><i class="bi bi-person me-1" aria-hidden="true"></i>${escapeHtml(enc.arbitro)}</span>` : ''}
      </div>
      <div class="d-flex align-items-center gap-2 ms-auto">
        <button type="button" data-action="edit-encuentro" data-id="${enc.id}"
                class="btn-app btn-app-secondary btn-app-sm"
                aria-label="Editar ${escapeHtml(locNom)} contra ${escapeHtml(visNom)}">
          <span>Editar</span>
        </button>
        <button type="button" data-action="delete-encuentro" data-id="${enc.id}"
                class="btn-app btn-app-danger-soft btn-app-sm"
                aria-label="Eliminar ${escapeHtml(locNom)} contra ${escapeHtml(visNom)}">
          <span>Eliminar</span>
        </button>
      </div>
    </div>
  `;
  return card;
}

function renderBadgeEstado(estado) {
  if (estado === 'FINALIZADO') return `<span class="match-badge match-badge-finalizado">Finalizado</span>`;
  if (estado === 'EN_JUEGO')   return `<span class="match-badge match-badge-enjuego">En juego</span>`;
  if (estado === 'PROGRAMADO') return `<span class="match-badge match-badge-programado">Programado</span>`;
  return `<span class="match-badge match-badge-suspendido">Suspendido</span>`;
}

// =====================================================================
// 10. DIRECTORIO DE EQUIPOS (COMPACTO + CUADRÍCULA / LISTA)
// =====================================================================
function renderizarEquipos(lista, esBusqueda = false) {
  const container = document.getElementById('listaEquiposContainer');
  const empty = document.getElementById('sinEquiposMsg');
  const counter = document.getElementById('contadorEquipos');
  if (!container) return;
  container.innerHTML = '';

  if (counter) {
    counter.textContent = esBusqueda
      ? `Mostrando ${lista.length} de ${equiposCache.length}`
      : pluralizar(lista.length, 'equipo', 'equipos');
  }

  if (!lista || lista.length === 0) {
    document.getElementById('sinEquiposTitulo').textContent = esBusqueda ? 'Sin coincidencias' : 'No hay equipos registrados';
    document.getElementById('sinEquiposDesc').textContent = esBusqueda
      ? 'No encontramos ningún equipo con ese término de búsqueda.'
      : 'Agrega al menos dos equipos para poder registrar partidos.';
    empty?.classList.remove('hidden');
    return;
  }
  empty?.classList.add('hidden');

  lista.forEach(equipo => {
    const card = document.createElement('article');
    card.className = 'club-card-compact';
    card.innerHTML = `
      <div class="club-card-main">
        ${avatarEquipo(equipo.nombre, 'shield-lg')}
        <div style="min-width:0;flex:1;">
          <h3 class="fs-6 fw-bold mb-0 truncate" style="color:var(--text-main);" title="${escapeHtml(equipo.nombre)}">
            ${escapeHtml(equipo.nombre)}
          </h3>
          <div class="small truncate" style="color:var(--text-secondary);">
            ${escapeHtml(equipo.ciudad)}
          </div>
          <div class="small truncate" style="color:var(--text-muted);" title="Estadio principal">
            ${escapeHtml(equipo.estadio || 'Sin estadio registrado')}
          </div>
        </div>
      </div>

      <div class="club-card-actions">
        <button type="button" data-action="ver-partidos-equipo" data-id="${equipo.id}"
                class="btn-app btn-app-secondary btn-app-sm">
          <span>Partidos</span>
        </button>
        <div class="d-flex align-items-center gap-2">
          <button type="button" data-action="edit-equipo" data-id="${equipo.id}"
                  class="btn-app btn-app-secondary btn-app-sm" aria-label="Editar ${escapeHtml(equipo.nombre)}">
            <span>Editar</span>
          </button>
          <button type="button" data-action="delete-equipo" data-id="${equipo.id}"
                  class="btn-app btn-app-danger-soft btn-app-sm" aria-label="Eliminar ${escapeHtml(equipo.nombre)}">
            <span>Eliminar</span>
          </button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

// =====================================================================
// 11. DASHBOARD Y ESTADÍSTICAS
// =====================================================================
async function cargarDashboardSilencioso() {
  try {
    const resResumen = await fetchConTimeout(API.estadisticas.resumen());
    if (resResumen.ok) {
      resumenCache = await resResumen.json();
      actualizarMetricasDashboard(resumenCache);
    }
    if (equiposCache.length > 0) {
      const stats = (await Promise.all(
        equiposCache.map(eq =>
          fetchConTimeout(API.estadisticas.equipoStats(eq.id))
            .then(r => r.ok ? r.json() : null)
            .catch(() => null)
        )
      )).filter(Boolean);
      statsEquiposCache.clear();
      stats.forEach(st => statsEquiposCache.set(st.equipoId, st));
      renderizarCardsRachas(stats);
    }
  } catch (err) {
    console.warn('[Liga1] Sincronización silenciosa de estadísticas:', err);
  }
}

async function cargarDashboard() {
  ocultarBannerError('errorDashboardBanner');
  try {
    const resResumen = await fetchConTimeout(API.estadisticas.resumen());
    if (!resResumen.ok) throw await extraerErrorAmigable(resResumen, 'cargar las estadísticas');
    resumenCache = await resResumen.json();
    actualizarMetricasDashboard(resumenCache);

    if (equiposCache.length === 0) await cargarEquipos();
    const stats = (await Promise.all(
      equiposCache.map(eq =>
        fetchConTimeout(API.estadisticas.equipoStats(eq.id))
          .then(r => r.ok ? r.json() : null)
          .catch(() => null)
      )
    )).filter(Boolean);
    statsEquiposCache.clear();
    stats.forEach(st => statsEquiposCache.set(st.equipoId, st));

    await cargarRecientes();
    renderGraficoPrincipal();
    renderizarCardsRachas(stats);
  } catch (err) {
    mostrarBannerError('errorDashboardBanner', 'errorDashboardTexto', err.message);
  }
}

function actualizarMetricasDashboard(resumen) {
  const partidos = resumen.totalPartidos ?? 0;
  const goles = resumen.totalGoles ?? 0;
  const goleador = resumen.equipoMasGoleador || 'Sin datos';
  const golesLider = resumen.golesEquipoMasGoleador ?? 0;
  const defensa = resumen.equipoMejorDefensa || 'Sin datos';
  const golesDef = resumen.golesRecibidosMejorDefensa ?? 0;

  document.getElementById('statTotalPartidos').textContent = String(partidos);
  document.getElementById('statPartidosFoot').textContent = partidos === 1 ? 'Partido computado' : 'Partidos computados';
  document.getElementById('statTotalGoles').textContent = String(goles);
  document.getElementById('statPromedioGoles').textContent = Number(resumen.promedioGolesPorPartido ?? 0).toFixed(2);

  document.getElementById('statEquipoGoleador').textContent = goleador;
  document.getElementById('statEquipoGoleador').setAttribute('title', goleador);
  document.getElementById('statEscudoGoleador').innerHTML = goleador !== 'Sin datos' && goleador !== 'N/A'
    ? avatarEquipo(goleador, 'shield-xs') : '';
  document.getElementById('statGolesLider').textContent = pluralizar(golesLider, 'gol a favor', 'goles a favor');

  document.getElementById('statMejorDefensa').textContent = defensa;
  document.getElementById('statMejorDefensa').setAttribute('title', defensa);
  document.getElementById('statEscudoDefensa').innerHTML = defensa !== 'Sin datos' && defensa !== 'N/A'
    ? avatarEquipo(defensa, 'shield-xs') : '';
  document.getElementById('statGolesDefensa').textContent = pluralizar(golesDef, 'gol recibido', 'goles recibidos');
}

function renderGraficoPrincipal() {
  const canvas = document.getElementById('graficoGolesFavorCanvas');
  const cont = document.getElementById('graficoContainer');
  const vacio = document.getElementById('graficoVacioMsg');
  const titulo = document.getElementById('tituloGraficoPrincipal');
  const subtitulo = document.getElementById('subtituloGraficoPrincipal');
  if (!canvas || typeof Chart === 'undefined') return;

  if (graficoPrincipalChart) {
    graficoPrincipalChart.destroy();
    graficoPrincipalChart = null;
  }

  const lista = Array.from(statsEquiposCache.values());
  if (lista.length === 0) {
    cont?.classList.add('hidden');
    vacio?.classList.remove('hidden');
    return;
  }
  cont?.classList.remove('hidden');
  vacio?.classList.add('hidden');
  cont.style.height = `${Math.max(270, lista.length * 50)}px`;

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const colorMain = isDark ? '#10b981' : '#0f4c3a';
  const colorAlt = isDark ? '#64748b' : '#94a3b8';
  const colorPts = isDark ? '#60a5fa' : '#1d4ed8';
  const gridColor = isDark ? '#2b3a55' : '#e2e8f0';
  const labelColor = isDark ? '#cbd5e1' : '#334155';
  const tooltipBg = isDark ? '#24324a' : '#0f172a';

  const getGF = (e) => e.GF ?? e.gf ?? 0;
  const getGC = (e) => e.GC ?? e.gc ?? 0;
  const getPts = (e) => e.puntos ?? 0;

  let ordenados;
  let datasets;
  if (modoGraficoActual === 'puntos') {
    if (titulo) titulo.textContent = 'Puntos acumulados por equipo';
    if (subtitulo) subtitulo.textContent = 'Ordenado de mayor a menor puntaje en el torneo';
    ordenados = [...lista].sort((a, b) => getPts(b) - getPts(a));
    datasets = [{ label: 'Puntos', data: ordenados.map(getPts), backgroundColor: colorPts, borderRadius: 4, barThickness: 18 }];
  } else {
    if (titulo) titulo.textContent = 'Comparativa de goles a favor y en contra por equipo';
    if (subtitulo) subtitulo.textContent = 'Ordenado de mayor a menor cantidad de goles anotados';
    ordenados = [...lista].sort((a, b) => getGF(b) - getGF(a));
    datasets = [
      { label: 'Goles a favor', data: ordenados.map(getGF), backgroundColor: colorMain, borderRadius: 4, barThickness: 13 },
      { label: 'Goles en contra', data: ordenados.map(getGC), backgroundColor: colorAlt, borderRadius: 4, barThickness: 13 }
    ];
  }

  graficoPrincipalChart = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: { labels: ordenados.map(e => e.equipoNombre), datasets },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: prefersReducedMotion() ? false : { duration: 300 },
      layout: { padding: { top: 4, right: 16, bottom: 8, left: 4 } },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { boxWidth: 12, boxHeight: 12, color: labelColor, font: { family: '"Plus Jakarta Sans", sans-serif', size: 12, weight: '600' } }
        },
        tooltip: { backgroundColor: tooltipBg, titleColor: '#f8fafc', bodyColor: '#e2e8f0', padding: 10, cornerRadius: 6 }
      },
      scales: {
        x: { beginAtZero: true, grid: { color: gridColor }, ticks: { stepSize: 1, color: labelColor, font: { size: 11 } } },
        y: { grid: { display: false }, ticks: { color: labelColor, autoSkip: false, font: { family: '"Plus Jakarta Sans", sans-serif', size: 12, weight: '600' } } }
      }
    }
  });
}

function renderizarCardsRachas(listaStats) {
  const cont = document.getElementById('contenedorRachasDetalladas');
  if (!cont) return;
  cont.innerHTML = '';

  if (!listaStats || listaStats.length === 0) {
    cont.innerHTML = `<div class="small text-center py-4" style="color:var(--text-muted);">Sin información de equipos aún.</div>`;
    return;
  }

  [...listaStats].sort((a, b) => (b.puntos ?? 0) - (a.puntos ?? 0)).forEach(item => {
    const racha = item.racha || [];
    const row = document.createElement('div');
    row.className = 'flat-list-row';
    row.innerHTML = `
      <div class="d-flex align-items-center gap-2" style="min-width:0;flex:1;">
        ${avatarEquipo(item.equipoNombre, 'shield-sm')}
        <div style="min-width:0;">
          <div class="small fw-bold truncate" style="color:var(--text-main);">${escapeHtml(item.equipoNombre)}</div>
          <div style="font-size:0.76rem;color:var(--text-muted);" class="tabular-nums">
            ${item.PJ ?? 0} PJ &middot; <strong style="color:var(--text-main);">${pluralizar(item.puntos ?? 0, 'pto', 'pts')}</strong>
          </div>
        </div>
      </div>
      <div class="form-dots-row">${racha.length ? renderDotsRacha(racha) : '<span class="small" style="color:var(--text-muted);">--</span>'}</div>
    `;
    cont.appendChild(row);
  });
}

function renderUltimosResultados(lista) {
  const cont = document.getElementById('contenedorUltimosResultados');
  if (!cont) return;
  cont.innerHTML = '';

  if (!lista || lista.length === 0) {
    cont.innerHTML = `<div class="small text-center py-4" style="color:var(--text-muted);">Aún no hay encuentros registrados.</div>`;
    return;
  }

  lista.slice(0, 5).forEach(enc => {
    const loc = enc.equipoLocal?.nombre || 'Local';
    const vis = enc.equipoVisitante?.nombre || 'Visitante';
    const row = document.createElement('div');
    row.className = 'flat-list-row';
    row.innerHTML = `
      <div style="min-width:0;flex:1;">
        <div class="small fw-bold truncate" style="color:var(--text-main);" title="${escapeHtml(loc)} vs ${escapeHtml(vis)}">
          ${escapeHtml(loc)} <span style="color:var(--text-muted);font-weight:500;">vs</span> ${escapeHtml(vis)}
        </div>
        <div style="font-size:0.75rem;color:var(--text-muted);" class="tabular-nums">
          ${enc.jornada ? 'Jornada ' + enc.jornada + ' · ' : ''}${formatearFecha(enc.fecha)}
        </div>
      </div>
      <span class="score-pill" style="font-size:0.88rem;padding:0.18rem 0.6rem;">${enc.golesLocal} - ${enc.golesVisitante}</span>
    `;
    cont.appendChild(row);
  });
}

// =====================================================================
// 12. MODALES, VALIDACIÓN INLINE Y PREVENCIÓN PROACTIVA
// =====================================================================
function poblarSelectsEquipos(equipos, selectedLocalId = null, selectedVisitanteId = null, selectedEstadio = null) {
  const selFiltro = document.getElementById('filtroEquipoEncuentro');
  const selLocal = document.getElementById('selectEquipoLocal');
  const selVis = document.getElementById('selectEquipoVisitante');

  if (selFiltro) {
    const cur = selFiltro.value;
    selFiltro.innerHTML = '<option value="">Todos los equipos</option>';
    equipos.forEach(eq => {
      const opt = document.createElement('option');
      opt.value = eq.id;
      opt.textContent = `${eq.nombre} (${eq.ciudad})`;
      if (cur && String(cur) === String(eq.id)) opt.selected = true;
      selFiltro.appendChild(opt);
    });
  }

  const llenar = (el, placeholder, selectedId) => {
    if (!el) return;
    el.innerHTML = `<option value="" disabled ${selectedId ? '' : 'selected'}>${placeholder}</option>`;
    equipos.forEach(eq => {
      const opt = document.createElement('option');
      opt.value = eq.id;
      opt.textContent = `${eq.nombre} (${eq.ciudad})`;
      if (selectedId && String(selectedId) === String(eq.id)) opt.selected = true;
      el.appendChild(opt);
    });
  };

  llenar(selLocal, 'Selecciona el equipo local...', selectedLocalId);
  llenar(selVis, 'Selecciona el equipo visitante...', selectedVisitanteId);
  sincronizarOpcionesRivales();
  actualizarComboboxEstadios(selectedEstadio);
}

function sincronizarOpcionesRivales() {
  const selLocal = document.getElementById('selectEquipoLocal');
  const selVis = document.getElementById('selectEquipoVisitante');
  if (!selLocal || !selVis) return;

  const locVal = selLocal.value;
  const visVal = selVis.value;
  Array.from(selVis.options).forEach(opt => { if (opt.value) opt.disabled = Boolean(locVal && opt.value === locVal); });
  Array.from(selLocal.options).forEach(opt => { if (opt.value) opt.disabled = Boolean(visVal && opt.value === visVal); });
}

function actualizarComboboxEstadios(selectedEstadio = null, esExcepcionForzada = false) {
  const selEstadio = document.getElementById('encuentroEstadio');
  const customWrap = document.getElementById('contenedorEstadioCustom');
  const inputCustom = document.getElementById('encuentroEstadioCustom');
  const ayuda = document.getElementById('ayudaEstadioTexto');
  const btnToggle = document.getElementById('btnToggleExcepcionEstadio');
  if (!selEstadio) return;

  const localEq = equiposCache.find(e => String(e.id) === String(document.getElementById('selectEquipoLocal')?.value));
  const visEq = equiposCache.find(e => String(e.id) === String(document.getElementById('selectEquipoVisitante')?.value));

  const setEst = new Set();
  if (localEq?.estadio) setEst.add(localEq.estadio);
  if (visEq?.estadio) setEst.add(visEq.estadio);
  equiposCache.forEach(e => { if (e.estadio) setEst.add(e.estadio); });

  selEstadio.innerHTML = '<option value="" disabled selected>Selecciona un estadio...</option>';
  let matched = false;
  setEst.forEach(est => {
    const opt = document.createElement('option');
    opt.value = est;
    opt.textContent = est + (localEq?.estadio === est ? ' (Sede local)' : visEq?.estadio === est ? ' (Sede visitante)' : '');
    if (selectedEstadio && selectedEstadio === est) { opt.selected = true; matched = true; }
    selEstadio.appendChild(opt);
  });

  const optCustom = document.createElement('option');
  optCustom.value = '__CUSTOM__';
  optCustom.textContent = 'Otro estadio (escribir manualmente)...';
  selEstadio.appendChild(optCustom);

  if (!selectedEstadio && localEq?.estadio) { selEstadio.value = localEq.estadio; matched = true; }

  if (selectedEstadio && !matched) {
    selEstadio.value = '__CUSTOM__';
    customWrap?.classList.remove('hidden');
    if (inputCustom) inputCustom.value = selectedEstadio;
    esExcepcionForzada = true;
  } else if (selEstadio.value !== '__CUSTOM__') {
    customWrap?.classList.add('hidden');
    if (inputCustom) inputCustom.value = '';
  }

  const esExc = esExcepcionForzada || (selectedEstadio && localEq && selectedEstadio !== localEq.estadio);
  selEstadio.disabled = !esExc;
  if (btnToggle) btnToggle.textContent = esExc ? 'Usar sede local' : 'Cambiar sede';
  if (ayuda) ayuda.textContent = esExc ? 'Puedes elegir otra sede o escribir un estadio alterno.' : 'Se asigna según el equipo local.';
}

function mostrarErrorCampo(inputId, errId, msg) {
  const input = document.getElementById(inputId);
  const err = document.getElementById(errId);
  input?.classList.add('is-invalid');
  input?.setAttribute('aria-invalid', 'true');
  if (err) {
    err.innerHTML = `<i class="bi bi-exclamation-circle" aria-hidden="true"></i><span>${escapeHtml(msg)}</span>`;
    err.classList.add('visible');
  }
}

function limpiarErrorCampo(inputId, errId) {
  const input = document.getElementById(inputId);
  const err = document.getElementById(errId);
  input?.classList.remove('is-invalid');
  input?.removeAttribute('aria-invalid');
  if (err) { err.innerHTML = ''; err.classList.remove('visible'); }
}

function validarCampoEquipo(inputId) {
  const errId = inputId === 'equipoNombre' ? 'errEquipoNombre' : 'errEquipoCiudad';
  const val = (document.getElementById(inputId)?.value || '').trim();
  if (val.length < 2) {
    mostrarErrorCampo(inputId, errId, inputId === 'equipoNombre'
      ? 'Ingresa el nombre del equipo (mínimo 2 caracteres).'
      : 'Ingresa la ciudad (mínimo 2 caracteres).');
    return false;
  }
  limpiarErrorCampo(inputId, errId);
  return true;
}

function validarSeleccionEquipos() {
  const loc = document.getElementById('selectEquipoLocal')?.value;
  const vis = document.getElementById('selectEquipoVisitante')?.value;
  const alerta = document.getElementById('alertaMismoEquipo');
  let ok = true;
  if (!loc) { mostrarErrorCampo('selectEquipoLocal', 'errEquipoLocal', 'Selecciona el equipo local.'); ok = false; }
  else limpiarErrorCampo('selectEquipoLocal', 'errEquipoLocal');

  if (!vis) { mostrarErrorCampo('selectEquipoVisitante', 'errEquipoVisitante', 'Selecciona el equipo visitante.'); ok = false; }
  else limpiarErrorCampo('selectEquipoVisitante', 'errEquipoVisitante');

  if (loc && vis && loc === vis) {
    alerta?.classList.remove('hidden');
    mostrarErrorCampo('selectEquipoVisitante', 'errEquipoVisitante', 'El visitante debe ser distinto al local.');
    return false;
  }
  alerta?.classList.add('hidden');
  return ok;
}

function validarCampoFecha() {
  if (!document.getElementById('encuentroFecha')?.value) {
    mostrarErrorCampo('encuentroFecha', 'errEncuentroFecha', 'Selecciona la fecha del encuentro.');
    return false;
  }
  limpiarErrorCampo('encuentroFecha', 'errEncuentroFecha');
  return true;
}

function validarCampoGoles(inputId, errId) {
  const raw = document.getElementById(inputId)?.value;
  const num = Number(raw);
  if (raw === '' || isNaN(num) || !Number.isInteger(num) || num < 0) {
    mostrarErrorCampo(inputId, errId, 'Ingresa un número entero mayor o igual a 0.');
    return false;
  }
  limpiarErrorCampo(inputId, errId);
  return true;
}

// ── CRUD EQUIPOS ───────────────────────────────────────────────────────
function abrirModalNuevoEquipo() {
  document.getElementById('formEquipo')?.reset();
  document.getElementById('equipoId').value = '';
  document.getElementById('modalEquipoTitulo').textContent = 'Agregar equipo';
  limpiarErrorCampo('equipoNombre', 'errEquipoNombre');
  limpiarErrorCampo('equipoCiudad', 'errEquipoCiudad');
  ocultarBannerError('alertaErrorEquipo');
  modalEquipoBS?.show();
  setTimeout(() => document.getElementById('equipoNombre')?.focus(), 180);
}

async function prepararEdicionEquipo(id) {
  try {
    const res = await fetchConTimeout(API.equipos.obtenerPorId(id));
    if (!res.ok) throw await extraerErrorAmigable(res, 'obtener el equipo');
    const eq = await res.json();
    document.getElementById('equipoId').value = eq.id;
    document.getElementById('equipoNombre').value = eq.nombre || '';
    document.getElementById('equipoCiudad').value = eq.ciudad || '';
    document.getElementById('equipoEstadio').value = eq.estadio || '';
    document.getElementById('modalEquipoTitulo').textContent = 'Editar equipo';
    limpiarErrorCampo('equipoNombre', 'errEquipoNombre');
    limpiarErrorCampo('equipoCiudad', 'errEquipoCiudad');
    ocultarBannerError('alertaErrorEquipo');
    modalEquipoBS?.show();
  } catch (err) {
    mostrarToast(err.message, 'error');
  }
}

async function manejarSubmitEquipo(e) {
  e.preventDefault();
  ocultarBannerError('alertaErrorEquipo');
  const okN = validarCampoEquipo('equipoNombre');
  const okC = validarCampoEquipo('equipoCiudad');
  if (!okN || !okC) { document.getElementById(!okN ? 'equipoNombre' : 'equipoCiudad')?.focus(); return; }

  const btn = document.getElementById('btnGuardarEquipo');
  if (btn?.disabled) return;
  const id = document.getElementById('equipoId').value;
  const esEdicion = Boolean(id);

  setBotonCargando(btn, true, 'Guardando...');
  try {
    const res = await fetchConTimeout(esEdicion ? API.equipos.actualizar(id) : API.equipos.crear(), {
      method: esEdicion ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre: document.getElementById('equipoNombre').value.trim(),
        ciudad: document.getElementById('equipoCiudad').value.trim(),
        estadio: document.getElementById('equipoEstadio').value.trim()
      })
    });
    if (!res.ok) throw await extraerErrorAmigable(res, esEdicion ? 'actualizar el equipo' : 'registrar el equipo');
    modalEquipoBS?.hide();
    mostrarToast(esEdicion ? 'Equipo actualizado correctamente.' : 'Equipo agregado correctamente.', 'success');
    await cargarTodosLosDatos();
  } catch (err) {
    mostrarBannerError('alertaErrorEquipo', 'alertaErrorEquipoTexto', err.message);
  } finally {
    setBotonCargando(btn, false, 'Guardar equipo');
  }
}

function confirmarEliminarEquipo(id, nombre) {
  const nPartidos = encuentrosCache.filter(e => e.equipoLocal?.id === id || e.equipoVisitante?.id === id).length;
  const msg = nPartidos > 0
    ? `Este equipo participa en ${pluralizar(nPartidos, 'partido registrado', 'partidos registrados')}. Si confirmas, se eliminará del directorio.`
    : 'Esta acción eliminará el equipo y no se puede deshacer.';

  mostrarConfirmacionEliminar(`¿Eliminar «${nombre}»?`, msg, async () => {
    const res = await fetchConTimeout(API.equipos.eliminar(id), { method: 'DELETE' });
    if (!res.ok) { mostrarToast((await extraerErrorAmigable(res, 'eliminar el equipo')).message, 'error'); return; }
    mostrarToast(`Equipo «${nombre}» eliminado.`, 'success');
    await cargarTodosLosDatos();
  });
}

// ── CRUD ENCUENTROS ────────────────────────────────────────────────────
function abrirModalNuevoEncuentro() {
  if (equiposCache.length < 2) {
    mostrarToast('Necesitas al menos 2 equipos registrados para crear un partido.', 'warning');
    abrirModalNuevoEquipo();
    return;
  }
  document.getElementById('formEncuentro')?.reset();
  document.getElementById('encuentroId').value = '';
  document.getElementById('modalEncuentroTitulo').textContent = 'Registrar partido';
  limpiarErroresModalEncuentro();

  document.getElementById('encuentroFecha').value = new Date().toISOString().split('T')[0];
  document.getElementById('encuentroHora').value = '15:30';
  document.getElementById('encuentroJornada').value = Math.max(1, Math.floor(encuentrosCache.length / 2) + 1);
  document.getElementById('encuentroEstado').value = 'FINALIZADO';
  document.getElementById('encuentroArbitro').value = '';
  document.getElementById('golesLocal').value = 0;
  document.getElementById('golesVisitante').value = 0;
  document.getElementById('posesionLocal').value = 50;
  document.getElementById('posesionVisitante').value = 50;
  document.getElementById('acordeonStatsPartido').open = false;

  poblarSelectsEquipos(equiposCache);
  actualizarResumenStatsOpcionales();
  modalEncuentroBS?.show();
  setTimeout(() => document.getElementById('selectEquipoLocal')?.focus(), 180);
}

async function prepararEdicionEncuentro(id) {
  try {
    const res = await fetchConTimeout(API.encuentros.obtenerPorId(id));
    if (!res.ok) throw await extraerErrorAmigable(res, 'obtener el partido');
    const enc = await res.json();

    limpiarErroresModalEncuentro();
    document.getElementById('encuentroId').value = enc.id;
    document.getElementById('modalEncuentroTitulo').textContent = 'Editar partido';
    document.getElementById('golesLocal').value = enc.golesLocal ?? 0;
    document.getElementById('golesVisitante').value = enc.golesVisitante ?? 0;
    document.getElementById('encuentroFecha').value = enc.fecha || '';
    document.getElementById('encuentroHora').value = enc.hora || '15:30';
    document.getElementById('encuentroJornada').value = enc.jornada || 1;
    document.getElementById('encuentroEstado').value = enc.estado || 'FINALIZADO';
    document.getElementById('encuentroArbitro').value = enc.arbitro || '';

    document.getElementById('amarillasLocal').value = enc.tarjetasAmarillasLocal ?? 0;
    document.getElementById('rojasLocal').value = enc.tarjetasRojasLocal ?? 0;
    document.getElementById('tirosLocal').value = enc.tirosLocal ?? 0;
    document.getElementById('posesionLocal').value = enc.posesionLocal ?? 50;
    document.getElementById('amarillasVisitante').value = enc.tarjetasAmarillasVisitante ?? 0;
    document.getElementById('rojasVisitante').value = enc.tarjetasRojasVisitante ?? 0;
    document.getElementById('tirosVisitante').value = enc.tirosVisitante ?? 0;
    document.getElementById('posesionVisitante').value = enc.posesionVisitante ?? 50;

    const tieneExtra = (enc.tarjetasAmarillasLocal > 0 || enc.tarjetasRojasLocal > 0 ||
      enc.tarjetasAmarillasVisitante > 0 || enc.tarjetasRojasVisitante > 0 ||
      enc.tirosLocal > 0 || enc.tirosVisitante > 0 || (enc.posesionLocal != null && enc.posesionLocal !== 50));
    document.getElementById('acordeonStatsPartido').open = Boolean(tieneExtra);

    poblarSelectsEquipos(equiposCache, enc.equipoLocal?.id, enc.equipoVisitante?.id, enc.estadio);
    actualizarResumenStatsOpcionales();
    modalEncuentroBS?.show();
  } catch (err) {
    mostrarToast(err.message, 'error');
  }
}

function limpiarErroresModalEncuentro() {
  const pares = [
    ['selectEquipoLocal', 'errEquipoLocal'],
    ['selectEquipoVisitante', 'errEquipoVisitante'],
    ['encuentroFecha', 'errEncuentroFecha'],
    ['golesLocal', 'errGolesLocal'],
    ['golesVisitante', 'errGolesVisitante'],
    ['encuentroEstadioCustom', 'errEstadioCustom']
  ];
  pares.forEach(([inId, erId]) => limpiarErrorCampo(inId, erId));
  document.getElementById('alertaMismoEquipo')?.classList.add('hidden');
  ocultarBannerError('alertaErrorEncuentro');
}

function actualizarResumenStatsOpcionales() {
  const el = document.getElementById('resumenStatsOpcionales');
  if (!el) return;
  const pL = parseInt(document.getElementById('posesionLocal')?.value, 10);
  const t = (parseInt(document.getElementById('tirosLocal')?.value, 10) || 0) + (parseInt(document.getElementById('tirosVisitante')?.value, 10) || 0);
  const tarj = (parseInt(document.getElementById('amarillasLocal')?.value, 10) || 0) + (parseInt(document.getElementById('rojasLocal')?.value, 10) || 0)
    + (parseInt(document.getElementById('amarillasVisitante')?.value, 10) || 0) + (parseInt(document.getElementById('rojasVisitante')?.value, 10) || 0);
  el.textContent = (t > 0 || tarj > 0 || (!isNaN(pL) && pL !== 50))
    ? `Posesión ${isNaN(pL) ? 50 : pL}% · ${t} tiros · ${tarj} tarjetas`
    : 'Estadio, árbitro, posesión, tarjetas y tiros';
}

async function manejarSubmitEncuentro(e) {
  e.preventDefault();
  ocultarBannerError('alertaErrorEncuentro');

  const okEq = validarSeleccionEquipos();
  const okFe = validarCampoFecha();
  const okGL = validarCampoGoles('golesLocal', 'errGolesLocal');
  const okGV = validarCampoGoles('golesVisitante', 'errGolesVisitante');

  let estadio = document.getElementById('encuentroEstadio')?.value || '';
  let okEst = true;
  if (estadio === '__CUSTOM__') {
    estadio = (document.getElementById('encuentroEstadioCustom')?.value || '').trim();
    if (!estadio) {
      mostrarErrorCampo('encuentroEstadioCustom', 'errEstadioCustom', 'Escribe el nombre del estadio alterno.');
      okEst = false;
    } else limpiarErrorCampo('encuentroEstadioCustom', 'errEstadioCustom');
  }

  if (!okEq || !okFe || !okGL || !okGV || !okEst) {
    document.querySelector('#formEncuentro .is-invalid')?.focus();
    return;
  }

  const btn = document.getElementById('btnGuardarEncuentro');
  if (btn?.disabled) return;
  const id = document.getElementById('encuentroId').value;
  const esEdicion = Boolean(id);

  setBotonCargando(btn, true, 'Guardando...');
  try {
    const res = await fetchConTimeout(esEdicion ? API.encuentros.actualizar(id) : API.encuentros.crear(), {
      method: esEdicion ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        equipoLocalId: Number(document.getElementById('selectEquipoLocal').value),
        equipoVisitanteId: Number(document.getElementById('selectEquipoVisitante').value),
        golesLocal: parseInt(document.getElementById('golesLocal').value, 10),
        golesVisitante: parseInt(document.getElementById('golesVisitante').value, 10),
        fecha: document.getElementById('encuentroFecha').value,
        hora: document.getElementById('encuentroHora').value || '15:30',
        jornada: Math.max(1, parseInt(document.getElementById('encuentroJornada').value, 10) || 1),
        estado: document.getElementById('encuentroEstado').value || 'FINALIZADO',
        estadio,
        arbitro: (document.getElementById('encuentroArbitro').value || '').trim(),
        tarjetasAmarillasLocal: Math.max(0, parseInt(document.getElementById('amarillasLocal').value, 10) || 0),
        tarjetasAmarillasVisitante: Math.max(0, parseInt(document.getElementById('amarillasVisitante').value, 10) || 0),
        tarjetasRojasLocal: Math.max(0, parseInt(document.getElementById('rojasLocal').value, 10) || 0),
        tarjetasRojasVisitante: Math.max(0, parseInt(document.getElementById('rojasVisitante').value, 10) || 0),
        tirosLocal: Math.max(0, parseInt(document.getElementById('tirosLocal').value, 10) || 0),
        tirosVisitante: Math.max(0, parseInt(document.getElementById('tirosVisitante').value, 10) || 0),
        posesionLocal: Math.max(0, Math.min(100, parseInt(document.getElementById('posesionLocal').value, 10) || 50)),
        posesionVisitante: Math.max(0, Math.min(100, parseInt(document.getElementById('posesionVisitante').value, 10) || 50))
      })
    });
    if (!res.ok) throw await extraerErrorAmigable(res, esEdicion ? 'actualizar el partido' : 'registrar el encuentro');
    modalEncuentroBS?.hide();
    mostrarToast(esEdicion ? 'Partido actualizado correctamente.' : 'Partido registrado correctamente.', 'success');
    await cargarTodosLosDatos();
  } catch (err) {
    mostrarBannerError('alertaErrorEncuentro', 'alertaErrorEncuentroTexto', err.message);
  } finally {
    setBotonCargando(btn, false, 'Guardar partido');
  }
}

function confirmarEliminarEncuentro(id) {
  const enc = encuentrosCache.find(item => item.id === id);
  const titulo = enc
    ? `¿Eliminar ${enc.equipoLocal?.nombre || 'Local'} vs ${enc.equipoVisitante?.nombre || 'Visitante'}?`
    : '¿Eliminar este partido?';
  mostrarConfirmacionEliminar(titulo, 'Se eliminará el resultado y se recalculará la tabla de posiciones.', async () => {
    const res = await fetchConTimeout(API.encuentros.eliminar(id), { method: 'DELETE' });
    if (!res.ok) { mostrarToast((await extraerErrorAmigable(res, 'eliminar el partido')).message, 'error'); return; }
    mostrarToast('Partido eliminado.', 'success');
    await cargarTodosLosDatos();
  });
}

// =====================================================================
// 13. FILTROS Y CHIPS ACTIVOS
// =====================================================================
function filtrarEquipos(query) {
  const t = (query || '').trim().toLowerCase();
  if (!t) { renderizarEquipos(equiposCache, false); return; }
  const res = equiposCache.filter(eq =>
    (eq.nombre || '').toLowerCase().includes(t) ||
    (eq.ciudad || '').toLowerCase().includes(t) ||
    (eq.estadio || '').toLowerCase().includes(t)
  );
  renderizarEquipos(res, true);
}

async function filtrarEncuentrosPorFecha() {
  const equipoId = document.getElementById('filtroEquipoEncuentro')?.value;
  const fIni = document.getElementById('filtroFechaInicio')?.value;
  const fFin = document.getElementById('filtroFechaFin')?.value;

  if (!equipoId && !fIni && !fFin) {
    await cargarEncuentros();
    return;
  }
  if (fIni && fFin && fIni > fFin) {
    mostrarToast('La fecha inicial no puede ser posterior a la final.', 'warning');
    return;
  }

  ocultarBannerError('errorEncuentrosBanner');
  try {
    const params = new URLSearchParams();
    if (equipoId) params.append('equipoId', equipoId);
    if (fIni) params.append('fechaInicio', fIni);
    if (fFin) params.append('fechaFin', fFin);

    const res = await fetchConTimeout(API.encuentros.listarFiltrado(params.toString()));
    if (!res.ok) throw await extraerErrorAmigable(res, 'filtrar los encuentros');
    encuentrosMostrados = await res.json();
    filtroServidorActivo = true;
    actualizarContadoresEstado(encuentrosMostrados);
    renderizarChipsFiltros();
    aplicarVistaEncuentros();
  } catch (err) {
    mostrarBannerError('errorEncuentrosBanner', 'errorEncuentrosTexto', err.message);
  }
}

async function limpiarFiltroEncuentros() {
  document.getElementById('filtroEquipoEncuentro').value = '';
  document.getElementById('filtroFechaInicio').value = '';
  document.getElementById('filtroFechaFin').value = '';
  estadoFiltroActivo = 'TODOS';
  document.querySelectorAll('#pillsEstadoEncuentros button[data-estado]').forEach(b =>
    b.classList.toggle('active', b.dataset.estado === 'TODOS')
  );
  await cargarEncuentros();
}

function renderizarChipsFiltros() {
  const wrap = document.getElementById('chipsFiltrosActivos');
  if (!wrap) return;
  const eqId = document.getElementById('filtroEquipoEncuentro')?.value;
  const fIni = document.getElementById('filtroFechaInicio')?.value;
  const fFin = document.getElementById('filtroFechaFin')?.value;
  const chips = [];

  if (eqId) {
    const eq = equiposCache.find(e => String(e.id) === String(eqId));
    chips.push({ key: 'equipo', label: `Equipo: ${eq ? eq.nombre : eqId}` });
  }
  if (fIni) chips.push({ key: 'inicio', label: `Desde: ${formatearFecha(fIni)}` });
  if (fFin) chips.push({ key: 'fin', label: `Hasta: ${formatearFecha(fFin)}` });

  if (chips.length === 0) {
    wrap.classList.add('hidden');
    wrap.innerHTML = '';
    return;
  }

  wrap.classList.remove('hidden');
  wrap.innerHTML = `<span class="small fw-semibold" style="color:var(--text-muted);">Filtros aplicados:</span>` +
    chips.map(c => `
      <span class="filter-chip">
        ${escapeHtml(c.label)}
        <button type="button" data-clear-filter="${c.key}" aria-label="Quitar ${escapeHtml(c.label)}">
          <i class="bi bi-x" aria-hidden="true"></i>
        </button>
      </span>
    `).join('');

  wrap.querySelectorAll('button[data-clear-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.clearFilter === 'equipo') document.getElementById('filtroEquipoEncuentro').value = '';
      if (btn.dataset.clearFilter === 'inicio') document.getElementById('filtroFechaInicio').value = '';
      if (btn.dataset.clearFilter === 'fin') document.getElementById('filtroFechaFin').value = '';
      filtrarEncuentrosPorFecha();
    });
  });
}

// =====================================================================
// 14. EXPORTACIONES (CSV VÍA FETCH, EXCEL, PDF)
// =====================================================================
async function exportarPosicionesCSV() {
  if (tablaPosicionesCache.length === 0) { mostrarToast('No hay datos en la tabla para exportar.', 'warning'); return; }
  try {
    const res = await fetchConTimeout(API.estadisticas.exportarCsv());
    if (!res.ok) throw await extraerErrorAmigable(res, 'exportar el archivo CSV');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `posiciones_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    mostrarToast('Archivo CSV descargado.', 'success');
  } catch (err) {
    mostrarToast(err.message, 'error');
  }
}

function exportarPosicionesExcel() {
  if (tablaPosicionesCache.length === 0) { mostrarToast('No hay datos en la tabla para exportar.', 'warning'); return; }
  let xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F4C3A" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center"/></Style>
  <Style ss:ID="Bold"><Font ss:Bold="1"/><Alignment ss:Horizontal="Center"/></Style>
  <Style ss:ID="Center"><Alignment ss:Horizontal="Center"/></Style>
  <Style ss:ID="Left"><Alignment ss:Horizontal="Left"/></Style>
 </Styles>
 <Worksheet ss:Name="Posiciones"><Table>
  <Row ss:StyleID="Header"><Cell><Data ss:Type="String">#</Data></Cell><Cell><Data ss:Type="String">Club</Data></Cell><Cell><Data ss:Type="String">Ciudad</Data></Cell><Cell><Data ss:Type="String">PJ</Data></Cell><Cell><Data ss:Type="String">PG</Data></Cell><Cell><Data ss:Type="String">PE</Data></Cell><Cell><Data ss:Type="String">PP</Data></Cell><Cell><Data ss:Type="String">GF</Data></Cell><Cell><Data ss:Type="String">GC</Data></Cell><Cell><Data ss:Type="String">DG</Data></Cell><Cell><Data ss:Type="String">PTS</Data></Cell></Row>`;
  tablaPosicionesCache.forEach(i => {
    xml += `<Row><Cell ss:StyleID="Bold"><Data ss:Type="Number">${i.posicion}</Data></Cell><Cell ss:StyleID="Left"><Data ss:Type="String">${escapeHtml(i.equipoNombre)}</Data></Cell><Cell ss:StyleID="Left"><Data ss:Type="String">${escapeHtml(i.ciudad || '')}</Data></Cell><Cell ss:StyleID="Center"><Data ss:Type="Number">${i.partidosJugados}</Data></Cell><Cell ss:StyleID="Center"><Data ss:Type="Number">${i.partidosGanados}</Data></Cell><Cell ss:StyleID="Center"><Data ss:Type="Number">${i.partidosEmpatados}</Data></Cell><Cell ss:StyleID="Center"><Data ss:Type="Number">${i.partidosPerdidos}</Data></Cell><Cell ss:StyleID="Center"><Data ss:Type="Number">${i.golesAFavor}</Data></Cell><Cell ss:StyleID="Center"><Data ss:Type="Number">${i.golesEnContra}</Data></Cell><Cell ss:StyleID="Center"><Data ss:Type="Number">${i.diferenciaGoles}</Data></Cell><Cell ss:StyleID="Bold"><Data ss:Type="Number">${i.puntos}</Data></Cell></Row>`;
  });
  xml += `</Table></Worksheet></Workbook>`;
  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tabla_posiciones_${new Date().toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  mostrarToast('Archivo Excel descargado.', 'success');
}

function exportarPosicionesPDF() {
  if (tablaPosicionesCache.length === 0) { mostrarToast('No hay datos en la tabla para exportar.', 'warning'); return; }
  const jsPDFClass = (window.jspdf && window.jspdf.jsPDF) ? window.jspdf.jsPDF : (typeof window.jsPDF === 'function' ? window.jsPDF : null);
  if (!jsPDFClass) { setTimeout(() => window.print(), 300); return; }

  const doc = new jsPDFClass({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(16); doc.setTextColor(15, 23, 42);
  doc.text('Liga 1 — Tabla Oficial de Posiciones', 14, 18);
  doc.setFontSize(9); doc.setTextColor(71, 85, 105);
  const ahora = new Date();
  doc.text(`Generado el ${ahora.toLocaleDateString('es-PE')} a las ${ahora.toLocaleTimeString('es-PE')}`, 14, 24);

  doc.autoTable({
    startY: 28,
    head: [['#', 'Club', 'Ciudad', 'PJ', 'PG', 'PE', 'PP', 'GF', 'GC', 'DG', 'PTS']],
    body: tablaPosicionesCache.map(i => [
      i.posicion, i.equipoNombre, i.ciudad || '', i.partidosJugados, i.partidosGanados,
      i.partidosEmpatados, i.partidosPerdidos, i.golesAFavor, i.golesEnContra,
      (i.diferenciaGoles > 0 ? '+' : '') + i.diferenciaGoles, i.puntos
    ]),
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 3, halign: 'center', textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 76, 58], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'left' }, 2: { halign: 'left' }, 10: { fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: [248, 250, 252] }
  });
  doc.save(`tabla_posiciones_${ahora.toISOString().slice(0, 10)}.pdf`);
  mostrarToast('Archivo PDF descargado.', 'success');
}

// =====================================================================
// 15. UTILIDADES
// =====================================================================
function pluralizar(n, singular, plural) {
  return `${n} ${n === 1 ? singular : plural}`;
}

function renderDotsRacha(racha) {
  return racha.map(r => {
    if (r === 'G') return `<span class="form-dot form-dot-g" title="Ganado" aria-label="Ganado">G</span>`;
    if (r === 'E') return `<span class="form-dot form-dot-e" title="Empate" aria-label="Empate">E</span>`;
    return `<span class="form-dot form-dot-p" title="Perdido" aria-label="Perdido">P</span>`;
  }).join('');
}

function colorClub(nombre) {
  const s = (nombre || 'club').toLowerCase();
  let hash = 0;
  for (let i = 0; i < s.length; i++) hash = ((hash << 5) - hash) + s.charCodeAt(i);
  return MONOGRAM_COLORS[Math.abs(hash) % MONOGRAM_COLORS.length];
}

function obtenerLogoEquipo(nombre) {
  if (!nombre) return null;
  const n = nombre.toLowerCase();
  if (n.includes('universitario')) return '/logos/universitario.jpg';
  if (n.includes('alianza lima'))  return '/logos/alianza_lima.jpg';
  if (n.includes('cristal'))       return '/logos/sporting_cristal.jpg';
  if (n.includes('melgar'))        return '/logos/melgar.jpg';
  if (n.includes('cienciano'))     return '/logos/cienciano.jpg';
  if (n.includes('vallejo') || n.includes('ucv')) return '/logos/ucv.jpg';
  return null;
}

function obtenerIniciales(nombre) {
  if (!nombre) return 'EQ';
  const p = nombre.trim().split(/\s+/);
  return p.length === 1 ? p[0].substring(0, 2).toUpperCase() : (p[0][0] + p[1][0]).toUpperCase();
}

function avatarEquipo(nombre, sizeClass = 'shield-sm') {
  const logo = obtenerLogoEquipo(nombre);
  const ini = obtenerIniciales(nombre);
  const bg = colorClub(nombre);
  if (logo) {
    return `<span class="shield-box ${sizeClass}"><img src="${logo}" alt="Escudo de ${escapeHtml(nombre)}" onerror="this.parentElement.outerHTML='<span class=\\'shield-monogram ${sizeClass}\\' style=\\'background:${bg}\\'>${ini}</span>'"></span>`;
  }
  return `<span class="shield-monogram ${sizeClass}" style="background:${bg};" aria-hidden="true">${ini}</span>`;
}

function mostrarBannerError(bannerId, textoId, msg) {
  const t = document.getElementById(textoId);
  if (t) t.textContent = msg;
  document.getElementById(bannerId)?.classList.remove('hidden');
}

function ocultarBannerError(bannerId) {
  document.getElementById(bannerId)?.classList.add('hidden');
}

function setBotonCargando(btn, loading, texto) {
  if (!btn) return;
  btn.disabled = loading;
  const span = btn.querySelector('span');
  if (span && texto) span.textContent = texto;
  else if (texto) btn.textContent = texto;
}

function mostrarConfirmacionEliminar(titulo, detalle, callback) {
  document.getElementById('confirmarTitulo').textContent = titulo || '¿Confirmar eliminación?';
  document.getElementById('confirmarMensaje').textContent = detalle || 'Esta acción no se puede deshacer.';
  accionAEliminar = typeof callback === 'function' ? callback : null;
  modalEliminarBS?.show();
}

function mostrarToast(mensaje, tipo = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const cfg = {
    success: { icon: 'bi-check-circle-fill', color: 'var(--success-text)', border: 'var(--success-border)' },
    error:   { icon: 'bi-exclamation-circle-fill', color: 'var(--danger-text)', border: 'var(--danger-border)' },
    warning: { icon: 'bi-exclamation-triangle-fill', color: 'var(--warning-text)', border: 'var(--warning-border)' },
    info:    { icon: 'bi-info-circle-fill', color: 'var(--info-text)', border: 'var(--info-border)' }
  }[tipo] || { icon: 'bi-info-circle-fill', color: 'var(--info-text)', border: 'var(--info-border)' };

  const id = 'toast-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  container.insertAdjacentHTML('beforeend', `
    <div id="${id}" class="toast align-items-center rounded-3 mb-2" role="status" style="border-left:4px solid ${cfg.border} !important;">
      <div class="d-flex align-items-center gap-2 px-3 py-2">
        <i class="bi ${cfg.icon}" style="color:${cfg.color};" aria-hidden="true"></i>
        <div class="toast-body p-0 small fw-medium flex-grow-1">${escapeHtml(mensaje)}</div>
        <button type="button" class="btn-close btn-close-sm" data-bs-dismiss="toast" aria-label="Cerrar"></button>
      </div>
    </div>
  `);
  const el = document.getElementById(id);
  const t = new bootstrap.Toast(el, { delay: 4000 });
  t.show();
  el.addEventListener('hidden.bs.toast', () => el.remove());
}

function formatearFecha(fechaStr) {
  if (!fechaStr) return '';
  const p = fechaStr.split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : fechaStr;
}

function escapeHtml(text) {
  if (text === null || text === undefined) return '';
  const div = document.createElement('div');
  div.innerText = String(text);
  return div.innerHTML;
}
