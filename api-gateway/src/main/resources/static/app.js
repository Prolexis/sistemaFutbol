/**
 * Liga Fútbol — Aplicación Frontend ES6+ (Integrada en API Gateway)
 * Consume todos los endpoints REST exclusivamente a través del API Gateway.
 * Incluye: validación inline, protección contra doble envío, manejo resiliente
 * de microservicios, modo claro/oscuro WCAG AA, responsive y accesibilidad.
 */

// =====================================================================
// 0. TEMA INICIAL (evita parpadeo antes del primer pintado)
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
  if (fromStorage) {
    return fromStorage.replace(/\/+$/, '');
  }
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
let tablaPosicionesCache = [];
let statsEquiposCache = new Map();
let filtroEncuentrosActivo = false;
let accionAEliminar = null;

let modalEquipoBS = null;
let modalEncuentroBS = null;
let modalEliminarBS = null;
let graficoGolesChartInstance = null;

const prefersReducedMotion = () =>
  window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// =====================================================================
// 3. CLIENTE HTTP RESILIENTE (Timeout + Mensajes claros para usuarios)
// =====================================================================
async function fetchConTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    console.error('[LigaFutbol API] Error de red:', url, err);
    if (err.name === 'AbortError') {
      throw new Error('La solicitud está tardando demasiado. Verifica la conexión e intenta nuevamente.');
    }
    throw new Error('No pudimos conectarnos con el servidor. Verifica tu conexión a la red e intenta nuevamente.');
  } finally {
    clearTimeout(timer);
  }
}

async function extraerErrorAmigable(res, contexto = 'completar la operación') {
  let detalleServidor = '';
  try {
    const json = await res.json();
    detalleServidor = json.error || json.message || '';
  } catch {
    // Respuesta sin JSON
  }

  console.error(`[LigaFutbol API] HTTP ${res.status} en ${res.url}:`, detalleServidor || res.statusText);

  if (res.status === 400 || res.status === 404 || res.status === 409) {
    if (detalleServidor) return new Error(detalleServidor);
    return new Error(res.status === 404
      ? 'El registro solicitado ya no existe o fue eliminado.'
      : `Revisa los datos ingresados para ${contexto}.`);
  }

  if (res.status === 503 || res.status === 502 || res.status === 504) {
    return new Error('El servicio se encuentra temporalmente no disponible. Intenta nuevamente en unos segundos.');
  }

  return new Error(`No pudimos ${contexto}. Intenta nuevamente o verifica la conexión.`);
}

// =====================================================================
// 4. INICIALIZACIÓN AL CARGAR EL DOM
// =====================================================================
document.addEventListener('DOMContentLoaded', () => {
  // Modales Bootstrap
  const elModalEquipo = document.getElementById('modalEquipo');
  const elModalEncuentro = document.getElementById('modalEncuentro');
  const elModalEliminar = document.getElementById('modalConfirmarEliminar');

  if (elModalEquipo) modalEquipoBS = new bootstrap.Modal(elModalEquipo);
  if (elModalEncuentro) modalEncuentroBS = new bootstrap.Modal(elModalEncuentro);
  if (elModalEliminar) modalEliminarBS = new bootstrap.Modal(elModalEliminar);

  // Formularios
  document.getElementById('formEquipo')?.addEventListener('submit', manejarSubmitEquipo);
  document.getElementById('formEncuentro')?.addEventListener('submit', manejarSubmitEncuentro);

  // Botones de apertura y accesos rápidos
  document.getElementById('btnAbrirModalEquipo')?.addEventListener('click', abrirModalNuevoEquipo);
  document.getElementById('btnAbrirModalEncuentro')?.addEventListener('click', abrirModalNuevoEncuentro);
  document.querySelectorAll('.btnAccesoRapidoPartido, .btnRegistrarPrimerEncuentro').forEach(btn => {
    btn.addEventListener('click', abrirModalNuevoEncuentro);
  });
  document.querySelectorAll('.btnCrearPrimerEquipo').forEach(btn => {
    btn.addEventListener('click', abrirModalNuevoEquipo);
  });

  // Botones de reintento por sección
  document.getElementById('btnReintentarTabla')?.addEventListener('click', () => cargarTablaPosiciones());
  document.getElementById('btnReintentarEncuentros')?.addEventListener('click', () => cargarEncuentros());
  document.getElementById('btnReintentarEquipos')?.addEventListener('click', () => cargarEquipos());
  document.getElementById('btnReintentarDashboard')?.addEventListener('click', () => cargarDashboard());

  // Refresco global
  document.getElementById('btnRefrescarTodo')?.addEventListener('click', async () => {
    await cargarTodosLosDatos('Actualizando datos del torneo...');
    mostrarToast('Información actualizada correctamente.', 'success');
  });

  // Refresco dashboard
  document.getElementById('btnRefrescarDashboard')?.addEventListener('click', async () => {
    statsEquiposCache.clear();
    await cargarDashboard();
    mostrarToast('Estadísticas actualizadas.', 'success');
  });

  // Delegación de eventos en tarjetas de Equipos y Encuentros (seguro ante comillas)
  document.getElementById('listaEquiposContainer')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.action === 'edit-equipo') {
      prepararEdicionEquipo(id);
    } else if (btn.dataset.action === 'delete-equipo') {
      const equipo = equiposCache.find(eq => eq.id === id);
      confirmarEliminarEquipo(id, equipo ? equipo.nombre : `Equipo #${id}`);
    }
  });

  document.getElementById('listaEncuentrosContainer')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    if (btn.dataset.action === 'edit-encuentro') {
      prepararEdicionEncuentro(id);
    } else if (btn.dataset.action === 'delete-encuentro') {
      confirmarEliminarEncuentro(id);
    }
  });

  // Confirmar eliminación con protección contra doble clic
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

  // ── Tema Claro / Oscuro ──────────────────────────────────────────────
  const btnToggle = document.getElementById('btnToggleDarkMode');
  const iconDM = document.getElementById('iconDarkMode');

  function aplicarTema(tema) {
    document.documentElement.setAttribute('data-theme', tema);
    localStorage.setItem('liga-theme', tema);
    const esOscuro = tema === 'dark';
    if (iconDM) {
      iconDM.className = esOscuro ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill';
    }
    if (btnToggle) {
      btnToggle.setAttribute('aria-pressed', String(esOscuro));
      btnToggle.setAttribute('title', esOscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
    }
    if (graficoGolesChartInstance && statsEquiposCache.size > 0) {
      requestAnimationFrame(() => renderGraficoGoles(Array.from(statsEquiposCache.values())));
    }
  }

  aplicarTema(localStorage.getItem('liga-theme') || 'light');
  btnToggle?.addEventListener('click', () => {
    const actual = document.documentElement.getAttribute('data-theme');
    aplicarTema(actual === 'dark' ? 'light' : 'dark');
  });

  // ── Sombra sutil del header al hacer scroll ──────────────────────────
  const siteHeader = document.getElementById('siteHeader');
  if (siteHeader) {
    const onScroll = () => siteHeader.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // ── Sincronización total entre pestañas Escritorio y Móvil ───────────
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
      const desktopBtn = document.querySelector(`#mainTabs button[data-bs-target="${targetId}"]`);
      if (desktopBtn) {
        bootstrap.Tab.getOrCreateInstance(desktopBtn).show();
      }
      sincronizarTabsMovil(targetId);
    });
  });

  desktopTabs.forEach(tabEl => {
    tabEl.addEventListener('shown.bs.tab', (event) => {
      const targetId = event.target.getAttribute('data-bs-target');
      sincronizarTabsMovil(targetId);
      if (targetId === '#tab-tabla') {
        cargarTablaPosiciones();
      } else if (targetId === '#tab-encuentros') {
        if (!filtroEncuentrosActivo) cargarEncuentros();
      } else if (targetId === '#tab-equipos') {
        cargarEquipos();
      } else if (targetId === '#tab-dashboard') {
        if (statsEquiposCache.size > 0) {
          requestAnimationFrame(() => {
            renderGraficoGoles(Array.from(statsEquiposCache.values()));
            renderizarCardsRachas(Array.from(statsEquiposCache.values()));
          });
        } else {
          cargarDashboard();
        }
      }
    });
  });

  // ── Validación en tiempo real: Formulario Equipo ─────────────────────
  document.getElementById('equipoNombre')?.addEventListener('input', () => validarCampoEquipo('equipoNombre'));
  document.getElementById('equipoCiudad')?.addEventListener('input', () => validarCampoEquipo('equipoCiudad'));

  // ── Validación en tiempo real: Formulario Encuentro ──────────────────
  const selLocal = document.getElementById('selectEquipoLocal');
  const selVisitante = document.getElementById('selectEquipoVisitante');

  function alCambiarEquipos() {
    validarSeleccionEquipos();
    actualizarComboboxEstadios();
  }
  selLocal?.addEventListener('change', alCambiarEquipos);
  selVisitante?.addEventListener('change', alCambiarEquipos);
  document.getElementById('encuentroFecha')?.addEventListener('change', () => validarCampoFecha());
  document.getElementById('golesLocal')?.addEventListener('input', () => validarCampoGoles('golesLocal', 'errGolesLocal'));
  document.getElementById('golesVisitante')?.addEventListener('input', () => validarCampoGoles('golesVisitante', 'errGolesVisitante'));

  // Estadio por excepción
  const selEstadio = document.getElementById('encuentroEstadio');
  const contenedorCustom = document.getElementById('contenedorEstadioCustom');
  selEstadio?.addEventListener('change', () => {
    if (selEstadio.value === '__CUSTOM__') {
      contenedorCustom?.classList.remove('hidden');
      document.getElementById('encuentroEstadioCustom')?.focus();
    } else {
      contenedorCustom?.classList.add('hidden');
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

  // Posesión complementaria (Local + Visitante = 100%)
  const inputPosLocal = document.getElementById('posesionLocal');
  const inputPosVisitante = document.getElementById('posesionVisitante');
  if (inputPosLocal && inputPosVisitante) {
    inputPosLocal.addEventListener('input', () => {
      let val = parseInt(inputPosLocal.value, 10);
      if (isNaN(val)) val = 0;
      val = Math.max(0, Math.min(100, val));
      inputPosVisitante.value = 100 - val;
      actualizarResumenStatsOpcionales();
    });
    inputPosVisitante.addEventListener('input', () => {
      let val = parseInt(inputPosVisitante.value, 10);
      if (isNaN(val)) val = 0;
      val = Math.max(0, Math.min(100, val));
      inputPosLocal.value = 100 - val;
      actualizarResumenStatsOpcionales();
    });
  }

  ['amarillasLocal', 'rojasLocal', 'tirosLocal', 'amarillasVisitante', 'rojasVisitante', 'tirosVisitante'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', actualizarResumenStatsOpcionales);
  });

  // Búsqueda en vivo de equipos
  let debounceEquiposTimer = null;
  document.getElementById('inputBuscarEquipo')?.addEventListener('input', (e) => {
    clearTimeout(debounceEquiposTimer);
    debounceEquiposTimer = setTimeout(() => filtrarEquipos(e.target.value), 200);
  });

  // Filtros de encuentros
  document.getElementById('btnFiltrarEncuentrosFecha')?.addEventListener('click', filtrarEncuentrosPorFecha);
  document.getElementById('btnLimpiarFiltroEncuentros')?.addEventListener('click', limpiarFiltroEncuentros);

  // Exportaciones
  document.getElementById('btnExportarPosicionesCSV')?.addEventListener('click', exportarPosicionesCSV);
  document.getElementById('btnExportarPosicionesExcel')?.addEventListener('click', exportarPosicionesExcel);
  document.getElementById('btnExportarPosicionesPDF')?.addEventListener('click', exportarPosicionesPDF);

  // Carga inicial
  cargarTodosLosDatos('Cargando datos del campeonato...');
});

// =====================================================================
// 5. CARGA DE DATOS (A TRAVÉS DEL API GATEWAY)
// =====================================================================
async function cargarTodosLosDatos(mensaje = 'Cargando información...') {
  mostrarLoading(true, mensaje);
  try {
    await Promise.all([
      cargarTablaPosiciones(),
      cargarEncuentros(),
      cargarEquipos()
    ]);
    cargarDashboardSilencioso();
  } finally {
    mostrarLoading(false);
  }
}

async function cargarTablaPosiciones() {
  ocultarBannerError('errorTablaBanner');
  try {
    const res = await fetchConTimeout(API.encuentros.tablaPosiciones());
    if (!res.ok) throw await extraerErrorAmigable(res, 'cargar la tabla de posiciones');
    const data = await res.json();
    tablaPosicionesCache = Array.isArray(data) ? data : [];
    renderizarTablaPosiciones(tablaPosicionesCache);
  } catch (error) {
    mostrarBannerError('errorTablaBanner', 'errorTablaTexto', error.message);
    if (tablaPosicionesCache.length === 0) {
      renderizarTablaPosiciones([]);
    }
  }
}

async function cargarEquipos() {
  ocultarBannerError('errorEquiposBanner');
  try {
    const res = await fetchConTimeout(API.equipos.listar());
    if (!res.ok) throw await extraerErrorAmigable(res, 'cargar los equipos');
    const data = await res.json();
    equiposCache = Array.isArray(data) ? data : [];
    const busquedaActual = document.getElementById('inputBuscarEquipo')?.value || '';
    if (busquedaActual.trim()) {
      filtrarEquipos(busquedaActual);
    } else {
      renderizarEquipos(equiposCache, false);
    }
    poblarSelectsEquipos(equiposCache);
  } catch (error) {
    mostrarBannerError('errorEquiposBanner', 'errorEquiposTexto', error.message);
  }
}

async function cargarEncuentros() {
  ocultarBannerError('errorEncuentrosBanner');
  try {
    const res = await fetchConTimeout(API.encuentros.listar());
    if (!res.ok) throw await extraerErrorAmigable(res, 'cargar los encuentros');
    const data = await res.json();
    encuentrosCache = Array.isArray(data) ? data : [];
    filtroEncuentrosActivo = false;
    actualizarResumenFiltro('');
    renderizarEncuentros(encuentrosCache, false);
  } catch (error) {
    mostrarBannerError('errorEncuentrosBanner', 'errorEncuentrosTexto', error.message);
  }
}

// =====================================================================
// 6. RENDERIZADO DE MÓDULOS
// =====================================================================
function renderizarTablaPosiciones(lista) {
  const tbody = document.getElementById('tablaPosicionesBody');
  if (!tbody) return;
  tbody.innerHTML = '';

  if (!lista || lista.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="11" class="text-center py-10 px-4">
          <p class="text-sm font-semibold mb-1" style="color: var(--text-main);">
            Aún no hay posiciones disponibles
          </p>
          <p class="text-xs mb-0" style="color: var(--text-muted);">
            Registra equipos y resultados para generar la tabla automáticamente.
          </p>
        </td>
      </tr>
    `;
    return;
  }

  lista.forEach((item) => {
    const tr = document.createElement('tr');

    let posHtml = `<span class="pos-badge pos-badge-default">${item.posicion}</span>`;
    if (item.posicion === 1) {
      tr.classList.add('row-oro');
      posHtml = `<span class="pos-badge pos-badge-1" aria-label="1er lugar">1</span>`;
    } else if (item.posicion === 2) {
      tr.classList.add('row-plata');
      posHtml = `<span class="pos-badge pos-badge-2" aria-label="2do lugar">2</span>`;
    } else if (item.posicion === 3) {
      tr.classList.add('row-bronce');
      posHtml = `<span class="pos-badge pos-badge-3" aria-label="3er lugar">3</span>`;
    }

    const dg = item.diferenciaGoles ?? 0;
    const dgClass = dg > 0 ? 'dg-pos' : (dg < 0 ? 'dg-neg' : 'dg-zero');
    const dgDisplay = dg > 0 ? `+${dg}` : `${dg}`;

    tr.innerHTML = `
      <td class="text-center tabular-nums">${posHtml}</td>
      <td>
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-8 h-8 rounded-md overflow-hidden flex items-center justify-center flex-shrink-0">
            ${avatarEquipo(item.equipoNombre, 'w-8 h-8 rounded-md')}
          </span>
          <div class="min-w-0">
            <div class="font-bold leading-tight truncate max-w-[140px] sm:max-w-[240px] md:max-w-none" style="color: var(--text-main);" title="${escapeHtml(item.equipoNombre)}">
              ${escapeHtml(item.equipoNombre)}
            </div>
            <div class="text-[11px] sm:hidden mt-0.5 tabular-nums" style="color: var(--text-muted);">
              ${escapeHtml(item.ciudad || '')}${item.ciudad ? ' · ' : ''}${item.partidosGanados}G ${item.partidosEmpatados}E ${item.partidosPerdidos}P
            </div>
          </div>
        </div>
      </td>
      <td class="hidden md:table-cell text-sm" style="color: var(--text-muted);">${escapeHtml(item.ciudad || '')}</td>
      <td class="text-center tabular-nums font-semibold" style="color: var(--text-main);">${item.partidosJugados}</td>
      <td class="text-center tabular-nums hidden sm:table-cell">${item.partidosGanados}</td>
      <td class="text-center tabular-nums hidden sm:table-cell">${item.partidosEmpatados}</td>
      <td class="text-center tabular-nums hidden sm:table-cell">${item.partidosPerdidos}</td>
      <td class="text-center tabular-nums hidden lg:table-cell">${item.golesAFavor}</td>
      <td class="text-center tabular-nums hidden lg:table-cell">${item.golesEnContra}</td>
      <td class="text-center tabular-nums ${dgClass}">${dgDisplay}</td>
      <td class="text-center tabular-nums"><span class="pts-pill">${item.puntos}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

function renderizarEquipos(lista, esBusqueda = false) {
  const container = document.getElementById('listaEquiposContainer');
  const sinEquiposMsg = document.getElementById('sinEquiposMsg');
  const tituloVacio = document.getElementById('sinEquiposTitulo');
  const descVacio = document.getElementById('sinEquiposDesc');
  if (!container) return;
  container.innerHTML = '';

  if (!lista || lista.length === 0) {
    if (tituloVacio) tituloVacio.textContent = esBusqueda ? 'Sin coincidencias' : 'No hay equipos registrados';
    if (descVacio) {
      descVacio.textContent = esBusqueda
        ? 'No encontramos ningún club con ese nombre o ciudad. Prueba con otro término.'
        : 'Agrega al menos dos clubes para comenzar a registrar encuentros.';
    }
    sinEquiposMsg?.classList.remove('hidden');
    return;
  }
  sinEquiposMsg?.classList.add('hidden');

  lista.forEach(equipo => {
    const card = document.createElement('article');
    card.className = 'app-card app-card-interactive p-4 flex flex-col justify-between gap-3';

    card.innerHTML = `
      <div class="flex items-start gap-3">
        <div class="w-12 h-12 rounded-lg overflow-hidden flex items-center justify-center flex-shrink-0">
          ${avatarEquipo(equipo.nombre, 'w-12 h-12 rounded-lg')}
        </div>
        <div class="min-w-0 flex-1">
          <h3 class="text-base font-bold mb-1 truncate" style="color: var(--text-main);" title="${escapeHtml(equipo.nombre)}">
            ${escapeHtml(equipo.nombre)}
          </h3>
          <div class="text-xs flex items-center gap-1.5 mb-1" style="color: var(--text-secondary);">
            <i class="bi bi-geo-alt" aria-hidden="true"></i>
            <span class="truncate">${escapeHtml(equipo.ciudad)}</span>
          </div>
          <div class="text-xs flex items-center gap-1.5" style="color: var(--text-muted);" title="Estadio principal">
            <i class="bi bi-building" aria-hidden="true"></i>
            <span class="truncate">${escapeHtml(equipo.estadio || 'Sin estadio asignado')}</span>
          </div>
        </div>
      </div>

      <div class="pt-3 flex items-center justify-end gap-2" style="border-top: 1px solid var(--border-subtle);">
        <button type="button"
                data-action="edit-equipo"
                data-id="${equipo.id}"
                class="btn-secondary-app btn-compact"
                aria-label="Editar ${escapeHtml(equipo.nombre)}">
          <i class="bi bi-pencil" aria-hidden="true"></i>
          <span>Editar</span>
        </button>
        <button type="button"
                data-action="delete-equipo"
                data-id="${equipo.id}"
                class="btn-danger-soft btn-compact"
                aria-label="Eliminar ${escapeHtml(equipo.nombre)}">
          <i class="bi bi-trash3" aria-hidden="true"></i>
          <span>Eliminar</span>
        </button>
      </div>
    `;
    container.appendChild(card);
  });
}

function renderizarEncuentros(lista, esFiltrado = false) {
  const container = document.getElementById('listaEncuentrosContainer');
  const sinEncuentrosMsg = document.getElementById('sinEncuentrosMsg');
  const tituloVacio = document.getElementById('sinEncuentrosTitulo');
  const descVacio = document.getElementById('sinEncuentrosDesc');
  if (!container) return;
  container.innerHTML = '';

  if (!lista || lista.length === 0) {
    if (tituloVacio) tituloVacio.textContent = esFiltrado ? 'No hay partidos con esos filtros' : 'No hay partidos registrados';
    if (descVacio) {
      descVacio.textContent = esFiltrado
        ? 'Prueba cambiando el club o el rango de fechas, o limpia los filtros para ver todo el calendario.'
        : 'Registra el primer encuentro del campeonato para actualizar automáticamente la tabla de posiciones.';
    }
    sinEncuentrosMsg?.classList.remove('hidden');
    return;
  }
  sinEncuentrosMsg?.classList.add('hidden');

  lista.forEach(enc => {
    const card = document.createElement('article');
    card.className = 'app-card app-card-interactive p-4 flex flex-col justify-between gap-3';

    const localGana = enc.golesLocal > enc.golesVisitante;
    const visitanteGana = enc.golesVisitante > enc.golesLocal;
    const fechaFormateada = formatearFecha(enc.fecha);
    const nombreLocal = enc.equipoLocal?.nombre || 'Equipo local';
    const nombreVisitante = enc.equipoVisitante?.nombre || 'Equipo visitante';

    const estado = (enc.estado || 'FINALIZADO').toUpperCase();
    const badgeEstadoHtml = renderBadgeEstado(estado);
    const jornadaBadge = enc.jornada ? `<span class="season-chip">Jornada ${enc.jornada}</span>` : '';
    const horaText = enc.hora ? ` · ${escapeHtml(enc.hora)}` : '';

    const amLoc = enc.tarjetasAmarillasLocal || 0;
    const rojLoc = enc.tarjetasRojasLocal || 0;
    const amVis = enc.tarjetasAmarillasVisitante || 0;
    const rojVis = enc.tarjetasRojasVisitante || 0;
    const tirLoc = enc.tirosLocal || 0;
    const tirVis = enc.tirosVisitante || 0;
    const posLoc = enc.posesionLocal != null ? enc.posesionLocal : 50;
    const posVis = enc.posesionVisitante != null ? enc.posesionVisitante : 50;

    const tieneStats = (amLoc > 0 || rojLoc > 0 || amVis > 0 || rojVis > 0 || tirLoc > 0 || tirVis > 0 || posLoc !== 50 || posVis !== 50);
    const statsRowHtml = tieneStats ? `
      <div class="pt-2.5 flex items-center justify-between gap-2 flex-wrap text-xs tabular-nums"
           style="border-top: 1px solid var(--border-subtle); color: var(--text-muted);">
        <span>Posesión: <strong style="color: var(--text-secondary);">${posLoc}% - ${posVis}%</strong></span>
        <span>Tiros: <strong style="color: var(--text-secondary);">${tirLoc} - ${tirVis}</strong></span>
        <span>Tarjetas: <strong style="color: var(--text-secondary);">${amLoc}A/${rojLoc}R · ${amVis}A/${rojVis}R</strong></span>
      </div>
    ` : '';

    card.innerHTML = `
      <div class="space-y-3">
        <!-- Encabezado del partido -->
        <div class="flex items-center justify-between gap-2 flex-wrap pb-2.5 text-xs"
             style="border-bottom: 1px solid var(--border-subtle); color: var(--text-muted);">
          <div class="flex items-center gap-2 flex-wrap">
            ${badgeEstadoHtml}
            ${jornadaBadge}
          </div>
          <span class="font-medium tabular-nums">
            <i class="bi bi-calendar3 me-1" aria-hidden="true"></i>${fechaFormateada}${horaText}
          </span>
        </div>

        <!-- Marcador escritorio/tablet (>= 480px) -->
        <div class="hidden sm:grid match-scoreboard-grid py-1">
          <div class="flex items-center justify-end gap-2.5 min-w-0 text-right">
            <span class="text-sm truncate ${localGana ? 'font-extrabold' : 'font-semibold'}"
                  style="color: ${localGana ? 'var(--text-main)' : 'var(--text-secondary)'};"
                  title="${escapeHtml(nombreLocal)}">
              ${escapeHtml(nombreLocal)}
            </span>
            <span class="w-9 h-9 rounded-md overflow-hidden flex items-center justify-center flex-shrink-0">
              ${avatarEquipo(nombreLocal, 'w-9 h-9 rounded-md')}
            </span>
          </div>

          <div class="score-pill" aria-label="Marcador ${enc.golesLocal} a ${enc.golesVisitante}">
            ${enc.golesLocal} &ndash; ${enc.golesVisitante}
          </div>

          <div class="flex items-center justify-start gap-2.5 min-w-0 text-left">
            <span class="w-9 h-9 rounded-md overflow-hidden flex items-center justify-center flex-shrink-0">
              ${avatarEquipo(nombreVisitante, 'w-9 h-9 rounded-md')}
            </span>
            <span class="text-sm truncate ${visitanteGana ? 'font-extrabold' : 'font-semibold'}"
                  style="color: ${visitanteGana ? 'var(--text-main)' : 'var(--text-secondary)'};"
                  title="${escapeHtml(nombreVisitante)}">
              ${escapeHtml(nombreVisitante)}
            </span>
          </div>
        </div>

        <!-- Marcador móvil (< 640px): nombres completos siempre legibles -->
        <div class="sm:hidden space-y-2 py-0.5">
          <div class="match-team-row-mobile">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-7 h-7 rounded-md overflow-hidden flex items-center justify-center flex-shrink-0">
                ${avatarEquipo(nombreLocal, 'w-7 h-7 rounded-md')}
              </span>
              <span class="text-sm truncate ${localGana ? 'font-extrabold' : 'font-semibold'}" style="color: var(--text-main);">
                ${escapeHtml(nombreLocal)}
              </span>
            </div>
            <span class="score-pill text-sm py-1 px-2.5">${enc.golesLocal}</span>
          </div>
          <div class="match-team-row-mobile">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-7 h-7 rounded-md overflow-hidden flex items-center justify-center flex-shrink-0">
                ${avatarEquipo(nombreVisitante, 'w-7 h-7 rounded-md')}
              </span>
              <span class="text-sm truncate ${visitanteGana ? 'font-extrabold' : 'font-semibold'}" style="color: var(--text-main);">
                ${escapeHtml(nombreVisitante)}
              </span>
            </div>
            <span class="score-pill text-sm py-1 px-2.5">${enc.golesVisitante}</span>
          </div>
        </div>

        ${statsRowHtml}
      </div>

      <!-- Pie con sede, árbitro y acciones claras -->
      <div class="pt-3 flex items-center justify-between gap-2 flex-wrap" style="border-top: 1px solid var(--border-subtle);">
        <div class="flex items-center gap-3 flex-wrap text-xs min-w-0" style="color: var(--text-muted);">
          ${enc.estadio ? `<span class="inline-flex items-center gap-1 truncate max-w-[200px]" title="${escapeHtml(enc.estadio)}"><i class="bi bi-geo-alt" aria-hidden="true"></i>${escapeHtml(enc.estadio)}</span>` : ''}
          ${enc.arbitro ? `<span class="inline-flex items-center gap-1 truncate max-w-[160px]" title="Árbitro: ${escapeHtml(enc.arbitro)}"><i class="bi bi-person" aria-hidden="true"></i>${escapeHtml(enc.arbitro)}</span>` : ''}
        </div>
        <div class="flex items-center gap-2 ms-auto">
          <button type="button"
                  data-action="edit-encuentro"
                  data-id="${enc.id}"
                  class="btn-secondary-app btn-compact"
                  aria-label="Editar encuentro ${escapeHtml(nombreLocal)} contra ${escapeHtml(nombreVisitante)}">
            <i class="bi bi-pencil" aria-hidden="true"></i>
            <span>Editar</span>
          </button>
          <button type="button"
                  data-action="delete-encuentro"
                  data-id="${enc.id}"
                  class="btn-danger-soft btn-compact"
                  aria-label="Eliminar encuentro ${escapeHtml(nombreLocal)} contra ${escapeHtml(nombreVisitante)}">
            <i class="bi bi-trash3" aria-hidden="true"></i>
            <span>Eliminar</span>
          </button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
}

function renderBadgeEstado(estado) {
  if (estado === 'FINALIZADO') return `<span class="match-badge match-badge-finalizado">Finalizado</span>`;
  if (estado === 'EN_JUEGO') return `<span class="match-badge match-badge-envivo">● En juego</span>`;
  if (estado === 'PROGRAMADO') return `<span class="match-badge match-badge-programado">Programado</span>`;
  return `<span class="match-badge match-badge-suspendido">Suspendido</span>`;
}

// =====================================================================
// 7. SELECTS Y ESTADIO AUTOMÁTICO
// =====================================================================
function poblarSelectsEquipos(equipos, selectedLocalId = null, selectedVisitanteId = null, selectedEstadio = null) {
  const selLocal = document.getElementById('selectEquipoLocal');
  const selVisitante = document.getElementById('selectEquipoVisitante');
  const selFiltro = document.getElementById('filtroEquipoEncuentro');

  if (selFiltro) {
    const valActual = selFiltro.value;
    selFiltro.innerHTML = '<option value="">Todos los clubes</option>';
    equipos.forEach(eq => {
      const opt = document.createElement('option');
      opt.value = eq.id;
      opt.textContent = `${eq.nombre} (${eq.ciudad})`;
      if (valActual && String(valActual) === String(eq.id)) opt.selected = true;
      selFiltro.appendChild(opt);
    });
  }

  if (selLocal) {
    selLocal.innerHTML = '<option value="" disabled selected>Selecciona el club local...</option>';
    equipos.forEach(eq => {
      const opt = document.createElement('option');
      opt.value = eq.id;
      opt.textContent = `${eq.nombre} (${eq.ciudad})`;
      if (selectedLocalId && String(selectedLocalId) === String(eq.id)) opt.selected = true;
      selLocal.appendChild(opt);
    });
  }

  if (selVisitante) {
    selVisitante.innerHTML = '<option value="" disabled selected>Selecciona el club visitante...</option>';
    equipos.forEach(eq => {
      const opt = document.createElement('option');
      opt.value = eq.id;
      opt.textContent = `${eq.nombre} (${eq.ciudad})`;
      if (selectedVisitanteId && String(selectedVisitanteId) === String(eq.id)) opt.selected = true;
      selVisitante.appendChild(opt);
    });
  }

  actualizarComboboxEstadios(selectedEstadio);
}

function actualizarComboboxEstadios(selectedEstadio = null, esExcepcionForzada = false) {
  const selEstadio = document.getElementById('encuentroEstadio');
  const contenedorCustom = document.getElementById('contenedorEstadioCustom');
  const inputCustom = document.getElementById('encuentroEstadioCustom');
  const ayudaTexto = document.getElementById('ayudaEstadioTexto');
  const btnToggle = document.getElementById('btnToggleExcepcionEstadio');
  if (!selEstadio) return;

  const localId = document.getElementById('selectEquipoLocal')?.value;
  const visitanteId = document.getElementById('selectEquipoVisitante')?.value;

  const localEq = equiposCache.find(e => String(e.id) === String(localId));
  const visitanteEq = equiposCache.find(e => String(e.id) === String(visitanteId));

  const estadiosSet = new Set();
  if (localEq?.estadio) estadiosSet.add(localEq.estadio);
  if (visitanteEq?.estadio) estadiosSet.add(visitanteEq.estadio);
  equiposCache.forEach(e => { if (e.estadio) estadiosSet.add(e.estadio); });

  selEstadio.innerHTML = '<option value="" disabled selected>Selecciona un estadio...</option>';
  let fueEmparejado = false;

  estadiosSet.forEach(estadio => {
    const opt = document.createElement('option');
    opt.value = estadio;
    let label = estadio;
    if (localEq && localEq.estadio === estadio) label += ' (Sede local)';
    else if (visitanteEq && visitanteEq.estadio === estadio) label += ' (Sede visitante)';
    opt.textContent = label;
    if (selectedEstadio && selectedEstadio === estadio) {
      opt.selected = true;
      fueEmparejado = true;
    }
    selEstadio.appendChild(opt);
  });

  const optCustom = document.createElement('option');
  optCustom.value = '__CUSTOM__';
  optCustom.textContent = 'Otro estadio (escribir manualmente)...';
  selEstadio.appendChild(optCustom);

  if (!selectedEstadio && localEq?.estadio) {
    selEstadio.value = localEq.estadio;
    fueEmparejado = true;
  }

  if (selectedEstadio && !fueEmparejado) {
    selEstadio.value = '__CUSTOM__';
    contenedorCustom?.classList.remove('hidden');
    if (inputCustom) inputCustom.value = selectedEstadio;
    esExcepcionForzada = true;
  } else if (selEstadio.value !== '__CUSTOM__') {
    contenedorCustom?.classList.add('hidden');
    if (inputCustom) inputCustom.value = '';
  }

  const esExcepcion = esExcepcionForzada || (selectedEstadio && localEq && selectedEstadio !== localEq.estadio);
  selEstadio.disabled = !esExcepcion;
  if (btnToggle) btnToggle.textContent = esExcepcion ? 'Usar sede local' : 'Cambiar sede';
  if (ayudaTexto) {
    ayudaTexto.textContent = esExcepcion
      ? 'Puedes elegir otro estadio de la lista o ingresar uno alterno.'
      : 'Se asigna automáticamente según el club local.';
  }
}

// =====================================================================
// 8. VALIDACIÓN INLINE Y CONTROLADORES DE MODALES (CRUD)
// =====================================================================
function mostrarErrorCampo(inputId, errorId, mensaje) {
  const input = document.getElementById(inputId);
  const err = document.getElementById(errorId);
  if (input) {
    input.classList.add('is-invalid');
    input.setAttribute('aria-invalid', 'true');
  }
  if (err) {
    err.textContent = mensaje;
    err.classList.add('visible');
  }
}

function limpiarErrorCampo(inputId, errorId) {
  const input = document.getElementById(inputId);
  const err = document.getElementById(errorId);
  if (input) {
    input.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');
  }
  if (err) {
    err.textContent = '';
    err.classList.remove('visible');
  }
}

function validarCampoEquipo(inputId) {
  const el = document.getElementById(inputId);
  const errId = inputId === 'equipoNombre' ? 'errEquipoNombre' : 'errEquipoCiudad';
  const nombreCampo = inputId === 'equipoNombre' ? 'nombre del club' : 'ciudad sede';
  const val = (el?.value || '').trim();
  if (val.length < 2) {
    mostrarErrorCampo(inputId, errId, `Ingresa ${inputId === 'equipoNombre' ? 'el' : 'la'} ${nombreCampo} (mínimo 2 caracteres).`);
    return false;
  }
  limpiarErrorCampo(inputId, errId);
  return true;
}

function validarSeleccionEquipos() {
  const localVal = document.getElementById('selectEquipoLocal')?.value;
  const visVal = document.getElementById('selectEquipoVisitante')?.value;
  const alertaMismo = document.getElementById('alertaMismoEquipo');

  let valido = true;
  if (!localVal) {
    mostrarErrorCampo('selectEquipoLocal', 'errEquipoLocal', 'Selecciona el equipo local.');
    valido = false;
  } else {
    limpiarErrorCampo('selectEquipoLocal', 'errEquipoLocal');
  }

  if (!visVal) {
    mostrarErrorCampo('selectEquipoVisitante', 'errEquipoVisitante', 'Selecciona el equipo visitante.');
    valido = false;
  } else {
    limpiarErrorCampo('selectEquipoVisitante', 'errEquipoVisitante');
  }

  if (localVal && visVal && localVal === visVal) {
    alertaMismo?.classList.remove('hidden');
    mostrarErrorCampo('selectEquipoVisitante', 'errEquipoVisitante', 'Debe ser distinto al equipo local.');
    return false;
  }
  alertaMismo?.classList.add('hidden');
  return valido;
}

function validarCampoFecha() {
  const val = document.getElementById('encuentroFecha')?.value;
  if (!val) {
    mostrarErrorCampo('encuentroFecha', 'errEncuentroFecha', 'Selecciona la fecha del partido.');
    return false;
  }
  limpiarErrorCampo('encuentroFecha', 'errEncuentroFecha');
  return true;
}

function validarCampoGoles(inputId, errId) {
  const raw = document.getElementById(inputId)?.value;
  const num = Number(raw);
  if (raw === '' || isNaN(num) || !Number.isInteger(num) || num < 0) {
    mostrarErrorCampo(inputId, errId, 'Ingresa un número entero igual o mayor a 0.');
    return false;
  }
  limpiarErrorCampo(inputId, errId);
  return true;
}

function limpiarErroresModalEquipo() {
  limpiarErrorCampo('equipoNombre', 'errEquipoNombre');
  limpiarErrorCampo('equipoCiudad', 'errEquipoCiudad');
  ocultarBannerError('alertaErrorEquipo');
}

function limpiarErroresModalEncuentro() {
  limpiarErrorCampo('selectEquipoLocal', 'errEquipoLocal');
  limpiarErrorCampo('selectEquipoVisitante', 'errEquipoVisitante');
  limpiarErrorCampo('encuentroFecha', 'errEncuentroFecha');
  limpiarErrorCampo('golesLocal', 'errGolesLocal');
  limpiarErrorCampo('golesVisitante', 'errGolesVisitante');
  limpiarErrorCampo('encuentroEstadioCustom', 'errEstadioCustom');
  document.getElementById('alertaMismoEquipo')?.classList.add('hidden');
  ocultarBannerError('alertaErrorEncuentro');
}

// ── CRUD EQUIPOS ───────────────────────────────────────────────────────
function abrirModalNuevoEquipo() {
  document.getElementById('formEquipo')?.reset();
  document.getElementById('equipoId').value = '';
  document.getElementById('modalEquipoTitulo').textContent = 'Agregar Equipo';
  limpiarErroresModalEquipo();
  modalEquipoBS?.show();
  setTimeout(() => document.getElementById('equipoNombre')?.focus(), 180);
}

async function prepararEdicionEquipo(id) {
  mostrarLoading(true, 'Cargando datos del equipo...');
  try {
    const res = await fetchConTimeout(API.equipos.obtenerPorId(id));
    if (!res.ok) throw await extraerErrorAmigable(res, 'obtener el equipo');
    const eq = await res.json();

    document.getElementById('equipoId').value = eq.id;
    document.getElementById('equipoNombre').value = eq.nombre || '';
    document.getElementById('equipoCiudad').value = eq.ciudad || '';
    document.getElementById('equipoEstadio').value = eq.estadio || '';
    document.getElementById('modalEquipoTitulo').textContent = 'Editar Equipo';
    limpiarErroresModalEquipo();
    modalEquipoBS?.show();
  } catch (error) {
    mostrarToast(error.message, 'error');
  } finally {
    mostrarLoading(false);
  }
}

async function manejarSubmitEquipo(e) {
  e.preventDefault();
  ocultarBannerError('alertaErrorEquipo');

  const okNombre = validarCampoEquipo('equipoNombre');
  const okCiudad = validarCampoEquipo('equipoCiudad');
  if (!okNombre || !okCiudad) {
    document.getElementById(!okNombre ? 'equipoNombre' : 'equipoCiudad')?.focus();
    return;
  }

  const btnGuardar = document.getElementById('btnGuardarEquipo');
  if (btnGuardar?.disabled) return;

  const id = document.getElementById('equipoId').value;
  const payload = {
    nombre: document.getElementById('equipoNombre').value.trim(),
    ciudad: document.getElementById('equipoCiudad').value.trim(),
    estadio: document.getElementById('equipoEstadio').value.trim()
  };

  const esEdicion = Boolean(id);
  const url = esEdicion ? API.equipos.actualizar(id) : API.equipos.crear();

  setBotonCargando(btnGuardar, true, 'Guardando...');
  try {
    const res = await fetchConTimeout(url, {
      method: esEdicion ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw await extraerErrorAmigable(res, esEdicion ? 'actualizar el equipo' : 'registrar el equipo');

    modalEquipoBS?.hide();
    mostrarToast(esEdicion ? 'Equipo actualizado correctamente.' : 'Equipo registrado correctamente.', 'success');
    await cargarTodosLosDatos('Actualizando información...');
  } catch (error) {
    // Conserva los datos en el modal y muestra el error claro
    mostrarBannerError('alertaErrorEquipo', 'alertaErrorEquipoTexto', error.message);
  } finally {
    setBotonCargando(btnGuardar, false, 'Guardar Equipo');
  }
}

function confirmarEliminarEquipo(id, nombre) {
  const partidosRelacionados = encuentrosCache.filter(
    enc => enc.equipoLocal?.id === id || enc.equipoVisitante?.id === id
  ).length;

  const detalle = partidosRelacionados > 0
    ? `Este club figura en ${partidosRelacionados} partido${partidosRelacionados > 1 ? 's' : ''} registrado${partidosRelacionados > 1 ? 's' : ''}. Si continúas, se eliminará del directorio de clubes.`
    : 'Esta acción eliminará el club del torneo y no se puede deshacer.';

  mostrarConfirmacionEliminar(`¿Eliminar "${nombre}"?`, detalle, async () => {
    const res = await fetchConTimeout(API.equipos.eliminar(id), { method: 'DELETE' });
    if (!res.ok) {
      const err = await extraerErrorAmigable(res, 'eliminar el equipo');
      mostrarToast(err.message, 'error');
      return;
    }
    mostrarToast(`Equipo "${nombre}" eliminado correctamente.`, 'success');
    await cargarTodosLosDatos('Actualizando información...');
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
  document.getElementById('modalEncuentroTitulo').textContent = 'Registrar Partido';
  limpiarErroresModalEncuentro();

  const hoy = new Date().toISOString().split('T')[0];
  document.getElementById('encuentroFecha').value = hoy;
  document.getElementById('encuentroHora').value = '15:30';
  document.getElementById('encuentroJornada').value = Math.max(1, Math.floor(encuentrosCache.length / 2) + 1);
  document.getElementById('encuentroEstado').value = 'FINALIZADO';
  document.getElementById('encuentroArbitro').value = 'Diego Haro';

  document.getElementById('golesLocal').value = 0;
  document.getElementById('golesVisitante').value = 0;
  document.getElementById('amarillasLocal').value = 0;
  document.getElementById('rojasLocal').value = 0;
  document.getElementById('tirosLocal').value = 0;
  document.getElementById('posesionLocal').value = 50;
  document.getElementById('amarillasVisitante').value = 0;
  document.getElementById('rojasVisitante').value = 0;
  document.getElementById('tirosVisitante').value = 0;
  document.getElementById('posesionVisitante').value = 50;

  const acordeon = document.getElementById('acordeonStatsPartido');
  if (acordeon) acordeon.open = false;
  actualizarResumenStatsOpcionales();

  poblarSelectsEquipos(equiposCache);
  modalEncuentroBS?.show();
  setTimeout(() => document.getElementById('selectEquipoLocal')?.focus(), 180);
}

async function prepararEdicionEncuentro(id) {
  mostrarLoading(true, 'Cargando datos del partido...');
  try {
    const res = await fetchConTimeout(API.encuentros.obtenerPorId(id));
    if (!res.ok) throw await extraerErrorAmigable(res, 'obtener el partido');
    const enc = await res.json();

    limpiarErroresModalEncuentro();
    document.getElementById('encuentroId').value = enc.id;
    document.getElementById('modalEncuentroTitulo').textContent = `Editar Partido`;
    document.getElementById('golesLocal').value = enc.golesLocal ?? 0;
    document.getElementById('golesVisitante').value = enc.golesVisitante ?? 0;
    document.getElementById('encuentroFecha').value = enc.fecha || '';
    document.getElementById('encuentroHora').value = enc.hora || '15:30';
    document.getElementById('encuentroJornada').value = enc.jornada || 1;
    document.getElementById('encuentroEstado').value = enc.estado || 'FINALIZADO';
    document.getElementById('encuentroArbitro').value = enc.arbitro || 'Diego Haro';

    document.getElementById('amarillasLocal').value = enc.tarjetasAmarillasLocal ?? 0;
    document.getElementById('rojasLocal').value = enc.tarjetasRojasLocal ?? 0;
    document.getElementById('tirosLocal').value = enc.tirosLocal ?? 0;
    document.getElementById('posesionLocal').value = enc.posesionLocal ?? 50;
    document.getElementById('amarillasVisitante').value = enc.tarjetasAmarillasVisitante ?? 0;
    document.getElementById('rojasVisitante').value = enc.tarjetasRojasVisitante ?? 0;
    document.getElementById('tirosVisitante').value = enc.tirosVisitante ?? 0;
    document.getElementById('posesionVisitante').value = enc.posesionVisitante ?? 50;

    const tieneStats = (enc.tarjetasAmarillasLocal > 0 || enc.tarjetasRojasLocal > 0 ||
      enc.tarjetasAmarillasVisitante > 0 || enc.tarjetasRojasVisitante > 0 ||
      enc.tirosLocal > 0 || enc.tirosVisitante > 0 ||
      (enc.posesionLocal != null && enc.posesionLocal !== 50));

    const acordeon = document.getElementById('acordeonStatsPartido');
    if (acordeon) acordeon.open = Boolean(tieneStats);
    actualizarResumenStatsOpcionales();

    poblarSelectsEquipos(equiposCache, enc.equipoLocal?.id, enc.equipoVisitante?.id, enc.estadio);
    modalEncuentroBS?.show();
  } catch (error) {
    mostrarToast(error.message, 'error');
  } finally {
    mostrarLoading(false);
  }
}

function actualizarResumenStatsOpcionales() {
  const el = document.getElementById('resumenStatsOpcionales');
  if (!el) return;
  const posL = parseInt(document.getElementById('posesionLocal')?.value, 10);
  const tirL = parseInt(document.getElementById('tirosLocal')?.value, 10) || 0;
  const tirV = parseInt(document.getElementById('tirosVisitante')?.value, 10) || 0;
  const tarj = (parseInt(document.getElementById('amarillasLocal')?.value, 10) || 0) +
    (parseInt(document.getElementById('rojasLocal')?.value, 10) || 0) +
    (parseInt(document.getElementById('amarillasVisitante')?.value, 10) || 0) +
    (parseInt(document.getElementById('rojasVisitante')?.value, 10) || 0);

  if (tirL > 0 || tirV > 0 || tarj > 0 || (!isNaN(posL) && posL !== 50)) {
    el.textContent = `Posesión ${isNaN(posL) ? 50 : posL}% · ${tirL + tirV} tiros · ${tarj} tarjetas`;
  } else {
    el.textContent = 'Posesión, tarjetas y tiros';
  }
}

async function manejarSubmitEncuentro(e) {
  e.preventDefault();
  ocultarBannerError('alertaErrorEncuentro');

  const okEquipos = validarSeleccionEquipos();
  const okFecha = validarCampoFecha();
  const okGolesL = validarCampoGoles('golesLocal', 'errGolesLocal');
  const okGolesV = validarCampoGoles('golesVisitante', 'errGolesVisitante');

  let estadioFinal = document.getElementById('encuentroEstadio')?.value || '';
  let okEstadio = true;
  if (estadioFinal === '__CUSTOM__') {
    estadioFinal = (document.getElementById('encuentroEstadioCustom')?.value || '').trim();
    if (!estadioFinal) {
      mostrarErrorCampo('encuentroEstadioCustom', 'errEstadioCustom', 'Escribe el nombre del estadio alterno.');
      okEstadio = false;
    } else {
      limpiarErrorCampo('encuentroEstadioCustom', 'errEstadioCustom');
    }
  }

  if (!okEquipos || !okFecha || !okGolesL || !okGolesV || !okEstadio) {
    const primeroInvalido = document.querySelector('#formEncuentro .is-invalid');
    primeroInvalido?.focus();
    return;
  }

  const btnGuardar = document.getElementById('btnGuardarEncuentro');
  if (btnGuardar?.disabled) return;

  const id = document.getElementById('encuentroId').value;
  const payload = {
    equipoLocalId: Number(document.getElementById('selectEquipoLocal').value),
    equipoVisitanteId: Number(document.getElementById('selectEquipoVisitante').value),
    golesLocal: parseInt(document.getElementById('golesLocal').value, 10),
    golesVisitante: parseInt(document.getElementById('golesVisitante').value, 10),
    fecha: document.getElementById('encuentroFecha').value,
    hora: document.getElementById('encuentroHora').value || '15:30',
    jornada: Math.max(1, parseInt(document.getElementById('encuentroJornada').value, 10) || 1),
    estado: document.getElementById('encuentroEstado').value || 'FINALIZADO',
    estadio: estadioFinal,
    arbitro: (document.getElementById('encuentroArbitro').value || '').trim(),
    tarjetasAmarillasLocal: Math.max(0, parseInt(document.getElementById('amarillasLocal').value, 10) || 0),
    tarjetasAmarillasVisitante: Math.max(0, parseInt(document.getElementById('amarillasVisitante').value, 10) || 0),
    tarjetasRojasLocal: Math.max(0, parseInt(document.getElementById('rojasLocal').value, 10) || 0),
    tarjetasRojasVisitante: Math.max(0, parseInt(document.getElementById('rojasVisitante').value, 10) || 0),
    tirosLocal: Math.max(0, parseInt(document.getElementById('tirosLocal').value, 10) || 0),
    tirosVisitante: Math.max(0, parseInt(document.getElementById('tirosVisitante').value, 10) || 0),
    posesionLocal: Math.max(0, Math.min(100, parseInt(document.getElementById('posesionLocal').value, 10) || 50)),
    posesionVisitante: Math.max(0, Math.min(100, parseInt(document.getElementById('posesionVisitante').value, 10) || 50))
  };

  const esEdicion = Boolean(id);
  const url = esEdicion ? API.encuentros.actualizar(id) : API.encuentros.crear();

  setBotonCargando(btnGuardar, true, 'Guardando...');
  try {
    const res = await fetchConTimeout(url, {
      method: esEdicion ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw await extraerErrorAmigable(res, esEdicion ? 'actualizar el partido' : 'registrar el encuentro');

    modalEncuentroBS?.hide();
    mostrarToast(esEdicion ? 'Partido actualizado correctamente.' : 'Partido registrado correctamente.', 'success');
    await cargarTodosLosDatos('Recalculando tabla y estadísticas...');
  } catch (error) {
    // Mantiene el formulario abierto conservando todos los datos ingresados
    mostrarBannerError('alertaErrorEncuentro', 'alertaErrorEncuentroTexto', error.message);
  } finally {
    setBotonCargando(btnGuardar, false, 'Guardar Partido');
  }
}

function confirmarEliminarEncuentro(id) {
  const enc = encuentrosCache.find(item => item.id === id);
  const titulo = enc
    ? `¿Eliminar ${enc.equipoLocal?.nombre || 'Local'} vs ${enc.equipoVisitante?.nombre || 'Visitante'}?`
    : '¿Eliminar este partido?';

  mostrarConfirmacionEliminar(
    titulo,
    'Se eliminará el resultado y se recalculará automáticamente la tabla de posiciones.',
    async () => {
      const res = await fetchConTimeout(API.encuentros.eliminar(id), { method: 'DELETE' });
      if (!res.ok) {
        const err = await extraerErrorAmigable(res, 'eliminar el partido');
        mostrarToast(err.message, 'error');
        return;
      }
      mostrarToast('Partido eliminado correctamente.', 'success');
      await cargarTodosLosDatos('Recalculando posiciones...');
    }
  );
}

// =====================================================================
// 9. DASHBOARD Y ESTADÍSTICAS
// =====================================================================
async function cargarDashboardSilencioso() {
  try {
    const resResumen = await fetchConTimeout(API.estadisticas.resumen());
    if (resResumen.ok) {
      actualizarMetricasDashboard(await resResumen.json());
    }
    if (equiposCache.length > 0) {
      const resultados = await Promise.all(
        equiposCache.map(eq =>
          fetchConTimeout(API.estadisticas.equipoStats(eq.id))
            .then(r => r.ok ? r.json() : null)
            .catch(() => null)
        )
      );
      const validas = resultados.filter(Boolean);
      statsEquiposCache.clear();
      validas.forEach(st => statsEquiposCache.set(st.equipoId, st));
      renderizarCardsRachas(validas);
    }
  } catch (err) {
    console.warn('[LigaFutbol] Sincronización silenciosa de dashboard:', err);
  }
}

async function cargarDashboard() {
  ocultarBannerError('errorDashboardBanner');
  mostrarLoading(true, 'Calculando estadísticas del torneo...');
  try {
    const resResumen = await fetchConTimeout(API.estadisticas.resumen());
    if (!resResumen.ok) throw await extraerErrorAmigable(resResumen, 'cargar el resumen de estadísticas');
    actualizarMetricasDashboard(await resResumen.json());

    let equipos = equiposCache;
    if (!equipos || equipos.length === 0) {
      const resEq = await fetchConTimeout(API.equipos.listar());
      if (resEq.ok) {
        equipos = await resEq.json();
        equiposCache = equipos;
      }
    }

    if (!equipos || equipos.length === 0) {
      renderGraficoGoles([]);
      renderizarCardsRachas([]);
      return;
    }

    const resultados = await Promise.all(
      equipos.map(eq =>
        fetchConTimeout(API.estadisticas.equipoStats(eq.id))
          .then(r => r.ok ? r.json() : null)
          .catch(() => null)
      )
    );
    const validas = resultados.filter(Boolean);
    statsEquiposCache.clear();
    validas.forEach(st => statsEquiposCache.set(st.equipoId, st));

    renderGraficoGoles(validas);
    renderizarCardsRachas(validas);
  } catch (error) {
    mostrarBannerError('errorDashboardBanner', 'errorDashboardTexto', error.message);
  } finally {
    mostrarLoading(false);
  }
}

function actualizarMetricasDashboard(resumen) {
  const elPartidos = document.getElementById('statTotalPartidos');
  const elGoles = document.getElementById('statTotalGoles');
  const elProm = document.getElementById('statPromedioGoles');
  const elGoleador = document.getElementById('statEquipoGoleador');
  const elGolesLider = document.getElementById('statGolesLider');
  const elDefensa = document.getElementById('statMejorDefensa');
  const elGolesDef = document.getElementById('statGolesDefensa');

  if (elPartidos) animarContador(elPartidos, resumen.totalPartidos ?? 0, 500);
  if (elGoles) animarContador(elGoles, resumen.totalGoles ?? 0, 500);
  if (elProm) elProm.textContent = Number(resumen.promedioGolesPorPartido ?? 0).toFixed(2);

  const goleador = resumen.equipoMasGoleador || 'Sin datos';
  const defensa = resumen.equipoMejorDefensa || 'Sin datos';
  if (elGoleador) {
    elGoleador.textContent = goleador;
    elGoleador.setAttribute('title', goleador);
  }
  if (elGolesLider) elGolesLider.textContent = `${resumen.golesEquipoMasGoleador ?? 0} goles a favor`;

  if (elDefensa) {
    elDefensa.textContent = defensa;
    elDefensa.setAttribute('title', defensa);
  }
  if (elGolesDef) elGolesDef.textContent = `${resumen.golesRecibidosMejorDefensa ?? 0} goles recibidos`;
}

function renderGraficoGoles(equiposStats) {
  const canvas = document.getElementById('graficoGolesFavorCanvas');
  const cont = document.getElementById('graficoContainer');
  const vacio = document.getElementById('graficoVacioMsg');
  if (!canvas || typeof Chart === 'undefined') return;

  if (graficoGolesChartInstance) {
    graficoGolesChartInstance.destroy();
    graficoGolesChartInstance = null;
  }

  if (!equiposStats || equiposStats.length === 0) {
    cont?.classList.add('hidden');
    vacio?.classList.remove('hidden');
    return;
  }
  cont?.classList.remove('hidden');
  vacio?.classList.add('hidden');

  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const barGF = isDark ? '#10b981' : '#0f3d2e';
  const barGC = isDark ? '#64748b' : '#94a3b8';
  const gridColor = isDark ? '#24344f' : '#e2e8f0';
  const labelColor = isDark ? '#cbd5e1' : '#334155';
  const tooltipBg = isDark ? '#1e2d48' : '#0f172a';

  const obtenerGF = (e) => (e.GF ?? e.gf ?? e.golesAFavor ?? 0);
  const obtenerGC = (e) => (e.GC ?? e.gc ?? e.golesEnContra ?? 0);
  const ordenados = [...equiposStats].sort((a, b) => obtenerGF(b) - obtenerGF(a));

  graficoGolesChartInstance = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: ordenados.map(e => acortarEtiqueta(e.equipoNombre)),
      datasets: [
        {
          label: 'Goles a favor',
          data: ordenados.map(obtenerGF),
          backgroundColor: barGF,
          borderRadius: 5,
          maxBarThickness: 36
        },
        {
          label: 'Goles en contra',
          data: ordenados.map(obtenerGC),
          backgroundColor: barGC,
          borderRadius: 5,
          maxBarThickness: 36
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: prefersReducedMotion() ? false : { duration: 400 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: {
            boxWidth: 12,
            boxHeight: 12,
            color: labelColor,
            font: { family: '"Plus Jakarta Sans", sans-serif', size: 12, weight: '600' }
          }
        },
        tooltip: {
          backgroundColor: tooltipBg,
          titleColor: '#f8fafc',
          bodyColor: '#e2e8f0',
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            title: (items) => {
              const idx = items[0]?.dataIndex ?? 0;
              return ordenados[idx]?.equipoNombre || '';
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: labelColor, font: { family: '"Plus Jakarta Sans", sans-serif', size: 11, weight: '600' } }
        },
        y: {
          beginAtZero: true,
          grid: { color: gridColor },
          ticks: { stepSize: 1, color: labelColor, font: { family: '"Plus Jakarta Sans", sans-serif', size: 11 } }
        }
      }
    }
  });
}

function renderizarCardsRachas(listaStats) {
  const contenedor = document.getElementById('contenedorRachasDetalladas');
  if (!contenedor) return;
  contenedor.innerHTML = '';

  if (!listaStats || listaStats.length === 0) {
    contenedor.innerHTML = `
      <div class="col-span-full text-center py-6 text-sm" style="color: var(--text-muted);">
        Aún no hay información de rendimiento reciente para los clubes.
      </div>`;
    return;
  }

  const ordenados = [...listaStats].sort((a, b) => (b.puntos ?? 0) - (a.puntos ?? 0));

  ordenados.forEach(item => {
    const racha = item.racha || [];
    const rachaHtml = racha.length === 0
      ? `<span class="text-xs" style="color: var(--text-muted);">Sin partidos</span>`
      : racha.map(res => {
          if (res === 'G') return `<span class="form-dot form-dot-g" title="Ganado" aria-label="Ganado">G</span>`;
          if (res === 'E') return `<span class="form-dot form-dot-e" title="Empatado" aria-label="Empatado">E</span>`;
          return `<span class="form-dot form-dot-p" title="Perdido" aria-label="Perdido">P</span>`;
        }).join('');

    const card = document.createElement('div');
    card.className = 'p-3.5 rounded-lg flex items-center justify-between gap-3';
    card.style.cssText = 'background: var(--surface-2); border: 1px solid var(--border-subtle);';

    card.innerHTML = `
      <div class="flex items-center gap-2.5 min-w-0">
        <span class="w-9 h-9 rounded-md overflow-hidden flex items-center justify-center flex-shrink-0">
          ${avatarEquipo(item.equipoNombre, 'w-9 h-9 rounded-md')}
        </span>
        <div class="min-w-0">
          <div class="font-bold text-sm truncate" style="color: var(--text-main);" title="${escapeHtml(item.equipoNombre)}">
            ${escapeHtml(item.equipoNombre)}
          </div>
          <div class="text-xs tabular-nums" style="color: var(--text-muted);">
            ${item.PJ ?? item.pj ?? 0} PJ &bull; <strong style="color: var(--text-main);">${item.puntos ?? 0} pts</strong>
          </div>
        </div>
      </div>
      <div class="flex items-center gap-1 flex-shrink-0" aria-label="Últimos resultados">
        ${rachaHtml}
      </div>
    `;
    contenedor.appendChild(card);
  });
}

// =====================================================================
// 10. FILTROS Y BÚSQUEDA
// =====================================================================
function filtrarEquipos(query) {
  const termino = (query || '').trim().toLowerCase();
  if (!termino) {
    renderizarEquipos(equiposCache, false);
    return;
  }
  const filtrados = equiposCache.filter(eq =>
    (eq.nombre || '').toLowerCase().includes(termino) ||
    (eq.ciudad || '').toLowerCase().includes(termino) ||
    (eq.estadio || '').toLowerCase().includes(termino)
  );
  renderizarEquipos(filtrados, true);
}

async function filtrarEncuentrosPorFecha() {
  const equipoId = document.getElementById('filtroEquipoEncuentro')?.value;
  const fechaInicio = document.getElementById('filtroFechaInicio')?.value;
  const fechaFin = document.getElementById('filtroFechaFin')?.value;

  if (!equipoId && !fechaInicio && !fechaFin) {
    mostrarToast('Selecciona un club o al menos una fecha para filtrar.', 'info');
    return;
  }

  if (fechaInicio && fechaFin && fechaInicio > fechaFin) {
    mostrarToast('La fecha inicial no puede ser posterior a la fecha final.', 'warning');
    return;
  }

  ocultarBannerError('errorEncuentrosBanner');
  mostrarLoading(true, 'Buscando partidos...');
  try {
    const params = new URLSearchParams();
    if (equipoId) params.append('equipoId', equipoId);
    if (fechaInicio) params.append('fechaInicio', fechaInicio);
    if (fechaFin) params.append('fechaFin', fechaFin);

    const res = await fetchConTimeout(API.encuentros.listarFiltrado(params.toString()));
    if (!res.ok) throw await extraerErrorAmigable(res, 'filtrar los encuentros');
    const data = await res.json();

    filtroEncuentrosActivo = true;
    actualizarResumenFiltro(`Mostrando ${data.length} partido${data.length !== 1 ? 's' : ''} según los filtros aplicados.`);
    renderizarEncuentros(data, true);
  } catch (error) {
    mostrarBannerError('errorEncuentrosBanner', 'errorEncuentrosTexto', error.message);
  } finally {
    mostrarLoading(false);
  }
}

async function limpiarFiltroEncuentros() {
  const selEquipo = document.getElementById('filtroEquipoEncuentro');
  const inputInicio = document.getElementById('filtroFechaInicio');
  const inputFin = document.getElementById('filtroFechaFin');
  if (selEquipo) selEquipo.value = '';
  if (inputInicio) inputInicio.value = '';
  if (inputFin) inputFin.value = '';

  await cargarEncuentros();
  mostrarToast('Filtros limpiados.', 'info');
}

function actualizarResumenFiltro(texto) {
  const el = document.getElementById('resumenFiltroEncuentros');
  if (!el) return;
  if (texto) {
    el.textContent = texto;
    el.classList.remove('hidden');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

// =====================================================================
// 11. EXPORTACIONES (CSV REAL VÍA FETCH, EXCEL, PDF)
// =====================================================================
async function exportarPosicionesCSV() {
  if (!tablaPosicionesCache || tablaPosicionesCache.length === 0) {
    mostrarToast('No hay datos en la tabla para exportar.', 'warning');
    return;
  }
  const btn = document.getElementById('btnExportarPosicionesCSV');
  setBotonCargando(btn, true, 'Exportando...');
  try {
    const res = await fetchConTimeout(API.estadisticas.exportarCsv());
    if (!res.ok) throw await extraerErrorAmigable(res, 'exportar el archivo CSV');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `posiciones_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    mostrarToast('Archivo CSV descargado correctamente.', 'success');
  } catch (error) {
    mostrarToast(error.message, 'error');
  } finally {
    setBotonCargando(btn, false, 'CSV');
  }
}

function exportarPosicionesExcel() {
  if (!tablaPosicionesCache || tablaPosicionesCache.length === 0) {
    mostrarToast('No hay datos en la tabla para exportar.', 'warning');
    return;
  }

  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F3D2E" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center"/></Style>
  <Style ss:ID="Bold"><Font ss:Bold="1"/><Alignment ss:Horizontal="Center"/></Style>
  <Style ss:ID="Center"><Alignment ss:Horizontal="Center"/></Style>
  <Style ss:ID="Left"><Alignment ss:Horizontal="Left"/></Style>
 </Styles>
 <Worksheet ss:Name="Tabla de Posiciones">
  <Table>
   <Column ss:Width="40"/><Column ss:Width="170"/><Column ss:Width="110"/>
   <Column ss:Width="42"/><Column ss:Width="42"/><Column ss:Width="42"/><Column ss:Width="42"/>
   <Column ss:Width="42"/><Column ss:Width="42"/><Column ss:Width="42"/><Column ss:Width="52"/>
   <Row ss:StyleID="Header">
    <Cell><Data ss:Type="String">#</Data></Cell>
    <Cell><Data ss:Type="String">Club</Data></Cell>
    <Cell><Data ss:Type="String">Ciudad</Data></Cell>
    <Cell><Data ss:Type="String">PJ</Data></Cell>
    <Cell><Data ss:Type="String">PG</Data></Cell>
    <Cell><Data ss:Type="String">PE</Data></Cell>
    <Cell><Data ss:Type="String">PP</Data></Cell>
    <Cell><Data ss:Type="String">GF</Data></Cell>
    <Cell><Data ss:Type="String">GC</Data></Cell>
    <Cell><Data ss:Type="String">DG</Data></Cell>
    <Cell><Data ss:Type="String">PTS</Data></Cell>
   </Row>`;

  tablaPosicionesCache.forEach(item => {
    xml += `
   <Row>
    <Cell ss:StyleID="Bold"><Data ss:Type="Number">${item.posicion}</Data></Cell>
    <Cell ss:StyleID="Left"><Data ss:Type="String">${escapeHtml(item.equipoNombre)}</Data></Cell>
    <Cell ss:StyleID="Left"><Data ss:Type="String">${escapeHtml(item.ciudad || '')}</Data></Cell>
    <Cell ss:StyleID="Center"><Data ss:Type="Number">${item.partidosJugados}</Data></Cell>
    <Cell ss:StyleID="Center"><Data ss:Type="Number">${item.partidosGanados}</Data></Cell>
    <Cell ss:StyleID="Center"><Data ss:Type="Number">${item.partidosEmpatados}</Data></Cell>
    <Cell ss:StyleID="Center"><Data ss:Type="Number">${item.partidosPerdidos}</Data></Cell>
    <Cell ss:StyleID="Center"><Data ss:Type="Number">${item.golesAFavor}</Data></Cell>
    <Cell ss:StyleID="Center"><Data ss:Type="Number">${item.golesEnContra}</Data></Cell>
    <Cell ss:StyleID="Center"><Data ss:Type="Number">${item.diferenciaGoles}</Data></Cell>
    <Cell ss:StyleID="Bold"><Data ss:Type="Number">${item.puntos}</Data></Cell>
   </Row>`;
  });

  xml += `\n  </Table>\n </Worksheet>\n</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tabla_posiciones_${new Date().toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  mostrarToast('Archivo Excel descargado correctamente.', 'success');
}

function exportarPosicionesPDF() {
  if (!tablaPosicionesCache || tablaPosicionesCache.length === 0) {
    mostrarToast('No hay datos en la tabla para exportar.', 'warning');
    return;
  }
  const jsPDFClass = (window.jspdf && window.jspdf.jsPDF)
    ? window.jspdf.jsPDF
    : (typeof window.jsPDF === 'function' ? window.jsPDF : null);

  if (!jsPDFClass) {
    mostrarToast('Abriendo vista de impresión para guardar en PDF...', 'info');
    setTimeout(() => window.print(), 400);
    return;
  }

  const doc = new jsPDFClass({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Liga Fútbol — Tabla Oficial de Posiciones', 14, 18);

  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const ahora = new Date();
  doc.text(`Generado el ${ahora.toLocaleDateString('es-PE')} a las ${ahora.toLocaleTimeString('es-PE')}`, 14, 24);

  const datos = tablaPosicionesCache.map(item => [
    item.posicion,
    item.equipoNombre,
    item.ciudad || '',
    item.partidosJugados,
    item.partidosGanados,
    item.partidosEmpatados,
    item.partidosPerdidos,
    item.golesAFavor,
    item.golesEnContra,
    (item.diferenciaGoles > 0 ? '+' : '') + item.diferenciaGoles,
    item.puntos
  ]);

  doc.autoTable({
    startY: 28,
    head: [['#', 'Club', 'Ciudad', 'PJ', 'PG', 'PE', 'PP', 'GF', 'GC', 'DG', 'PTS']],
    body: datos,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 3, halign: 'center', textColor: [15, 23, 42] },
    headStyles: { fillColor: [15, 61, 46], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center' },
    columnStyles: { 0: { fontStyle: 'bold' }, 1: { halign: 'left' }, 2: { halign: 'left' }, 10: { fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: [248, 250, 252] }
  });

  doc.save(`tabla_posiciones_${ahora.toISOString().slice(0, 10)}.pdf`);
  mostrarToast('Archivo PDF descargado correctamente.', 'success');
}

// =====================================================================
// 12. UTILIDADES UI (BANNERS, TOASTS, LOADING, AVATARES, HELPERS)
// =====================================================================
function mostrarBannerError(bannerId, textoId, mensaje) {
  const banner = document.getElementById(bannerId);
  const texto = document.getElementById(textoId);
  if (texto) texto.textContent = mensaje;
  banner?.classList.remove('hidden');
}

function ocultarBannerError(bannerId) {
  document.getElementById(bannerId)?.classList.add('hidden');
}

function setBotonCargando(btn, cargando, texto) {
  if (!btn) return;
  btn.disabled = cargando;
  const span = btn.querySelector('span');
  if (span && texto) {
    span.textContent = texto;
  } else if (texto) {
    btn.textContent = texto;
  }
}

function mostrarToast(mensaje, tipo = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const config = {
    success: { icon: 'bi-check-circle-fill', color: 'var(--success-text)', border: 'var(--success-border)' },
    error:   { icon: 'bi-exclamation-circle-fill', color: 'var(--danger-text)', border: 'var(--danger-border)' },
    warning: { icon: 'bi-exclamation-triangle-fill', color: 'var(--warning-text)', border: 'var(--warning-border)' },
    info:    { icon: 'bi-info-circle-fill', color: 'var(--info-text)', border: 'var(--info-border)' }
  }[tipo] || { icon: 'bi-info-circle-fill', color: 'var(--info-text)', border: 'var(--info-border)' };

  const toastId = 'toast-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  const toastHtml = `
    <div id="${toastId}" class="toast align-items-center rounded-xl mb-2" role="status" aria-live="polite" aria-atomic="true"
         style="border-left: 4px solid ${config.border} !important;">
      <div class="flex items-center gap-2.5 px-3.5 py-2.5">
        <i class="bi ${config.icon} text-base flex-shrink-0" style="color: ${config.color};" aria-hidden="true"></i>
        <div class="toast-body p-0 text-sm font-medium flex-1">${escapeHtml(mensaje)}</div>
        <button type="button" class="btn-close btn-close-sm ms-1" data-bs-dismiss="toast" aria-label="Cerrar notificación"></button>
      </div>
    </div>
  `;
  container.insertAdjacentHTML('beforeend', toastHtml);
  const toastEl = document.getElementById(toastId);
  const bsToast = new bootstrap.Toast(toastEl, { delay: 4200 });
  bsToast.show();
  toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
}

function mostrarLoading(mostrar, mensaje = 'Cargando información...') {
  const spinner = document.getElementById('loadingIndicator');
  const label = document.getElementById('loadingMessage');
  if (!spinner) return;
  if (label && mensaje) label.textContent = mensaje;
  spinner.setAttribute('aria-hidden', String(!mostrar));
  spinner.classList.toggle('opacity-100', mostrar);
  spinner.classList.toggle('opacity-0', !mostrar);
  spinner.classList.toggle('pointer-events-none', !mostrar);
}

function mostrarConfirmacionEliminar(titulo, detalle, callback) {
  const modalEl = document.getElementById('modalConfirmarEliminar');
  const tituloEl = document.getElementById('confirmarTitulo');
  const mensajeEl = document.getElementById('confirmarMensaje');
  if (tituloEl) tituloEl.textContent = titulo || '¿Confirmar eliminación?';
  if (mensajeEl) mensajeEl.textContent = detalle || 'Esta acción no se puede deshacer.';
  accionAEliminar = typeof callback === 'function' ? callback : null;

  if (modalEliminarBS) {
    modalEliminarBS.show();
  } else if (modalEl && typeof bootstrap !== 'undefined') {
    modalEliminarBS = new bootstrap.Modal(modalEl);
    modalEliminarBS.show();
  }
}

function obtenerIniciales(nombre) {
  if (!nombre) return 'EQ';
  const palabras = nombre.trim().split(/\s+/);
  if (palabras.length === 1) return palabras[0].substring(0, 2).toUpperCase();
  return (palabras[0][0] + palabras[1][0]).toUpperCase();
}

function obtenerLogoEquipo(nombre) {
  if (!nombre) return null;
  const n = nombre.toLowerCase();
  if (n.includes('universitario')) return '/logos/universitario.jpg';
  if (n.includes('alianza lima')) return '/logos/alianza_lima.jpg';
  if (n.includes('cristal')) return '/logos/sporting_cristal.jpg';
  if (n.includes('melgar')) return '/logos/melgar.jpg';
  if (n.includes('cienciano')) return '/logos/cienciano.jpg';
  if (n.includes('vallejo') || n.includes('ucv')) return '/logos/ucv.jpg';
  return null;
}

function avatarEquipo(nombre, extraClass = '') {
  const logo = obtenerLogoEquipo(nombre);
  const iniciales = obtenerIniciales(nombre);
  if (logo) {
    return `<img src="${logo}" alt="Escudo de ${escapeHtml(nombre)}" class="team-avatar ${extraClass}"
      onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
      <span class="team-avatar items-center justify-center font-bold text-xs ${extraClass}" style="display:none;" aria-hidden="true">${iniciales}</span>`;
  }
  return `<span class="team-avatar flex items-center justify-center font-bold text-xs ${extraClass}" aria-hidden="true">${iniciales}</span>`;
}

function acortarEtiqueta(nombre) {
  if (!nombre) return '';
  return nombre.length > 18 ? nombre.slice(0, 16) + '…' : nombre;
}

function formatearFecha(fechaStr) {
  if (!fechaStr) return '';
  const partes = fechaStr.split('-');
  if (partes.length !== 3) return fechaStr;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function escapeHtml(text) {
  if (text === null || text === undefined) return '';
  const div = document.createElement('div');
  div.innerText = String(text);
  return div.innerHTML;
}

function animarContador(elemento, valorFinal, duracion = 500) {
  const el = typeof elemento === 'string' ? document.getElementById(elemento) : elemento;
  if (!el) return;
  const target = Number(valorFinal) || 0;
  if (target === 0 || prefersReducedMotion()) {
    el.textContent = String(target);
    return;
  }
  const inicio = performance.now();
  function paso(ahora) {
    const p = Math.min((ahora - inicio) / duracion, 1);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = String(Math.floor(target * eased));
    if (p < 1) requestAnimationFrame(paso);
    else el.textContent = String(target);
  }
  requestAnimationFrame(paso);
}
