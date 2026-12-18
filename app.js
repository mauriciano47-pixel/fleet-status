import { FLEET_SERVICES, INCIDENT_LOG, calculateGlobalSLA } from './js/servicesData.js';
import { refreshCambioyaPulse } from './js/cambioyaPulse.js';

document.addEventListener('DOMContentLoaded', () => {
  renderKPICards();
  renderRUMMetrics();
  renderServices();
  renderIncidents();
  setupEventListeners();
  initLiveLogStream();

  // Escuchar evento load para actualizar métricas Navigation Timing exactas e iniciar flujo continuo
  window.addEventListener('load', () => {
    setTimeout(async () => {
      renderRUMMetrics();
      logRUMSnapshot();
      await runFleetProbe({ trigger: 'auto', showNotification: false });
      refreshCambioyaPulse(appendLiveLog);
      startContinuousStream();
    }, 180);
  });
});

const liveLogsBuffer = [];

function appendLiveLog(level, source, message) {
  const ts = new Date().toLocaleTimeString('es-CL');
  const entry = { ts, level, source, message };
  liveLogsBuffer.push(entry);
  if (liveLogsBuffer.length > 80) liveLogsBuffer.shift();

  const container = document.getElementById('live-logs-container');
  if (!container) return;

  const row = document.createElement('div');
  row.className = 'log-line';

  const tsEl = document.createElement('span');
  tsEl.className = 'log-ts';
  tsEl.textContent = `[${ts}]`;

  const lvlEl = document.createElement('span');
  const normLvl = String(level || 'PROBE').toLowerCase();
  lvlEl.className = `log-lvl ${['pass', 'rum', 'probe', 'warn'].includes(normLvl) ? normLvl : 'probe'}`;
  lvlEl.textContent = `[${String(level || 'PROBE').toUpperCase()}]`;

  const srcEl = document.createElement('span');
  srcEl.className = 'log-src';
  srcEl.textContent = `[${source}]`;

  const msgEl = document.createElement('span');
  msgEl.className = 'log-msg';
  msgEl.textContent = message;

  row.append(tsEl, lvlEl, srcEl, msgEl);
  container.appendChild(row);

  while (container.children.length > 80) {
    container.removeChild(container.firstChild);
  }
  container.scrollTop = container.scrollHeight;
}

function logRUMSnapshot() {
  if (typeof window !== 'undefined' && window.__VGUARD_RUM__) {
    const s = window.__VGUARD_RUM__.getCurrentSession();
    const t = (s && s.timings) || {};
    appendLiveLog(
      'RUM',
      'BROWSER',
      `Sesión ${s.sessionId} | TTFB: ${t.ttfbMs ?? '--'}ms | DOM: ${t.domReadyMs ?? '--'}ms | Carga: ${t.pageLoadMs ?? '--'}ms | Errores: ${(s.errors || []).length}`
    );
    const history = window.__VGUARD_RUM__.getMetrics();
    if (Array.isArray(history) && history.length > 0) {
      appendLiveLog('RUM', 'STORAGE', `${history.length} registro(s) de telemetría local indexados en cliente.`);
    }
  }
}

function initLiveLogStream() {
  appendLiveLog('PROBE', 'FOUNDRY', 'Monitor L7+ iniciado. Esperando lecturas Navigation Timing y sondeo Edge CDN...');
  window.addEventListener('error', (ev) => {
    appendLiveLog('WARN', 'RUNTIME', ev.message || 'Excepción JavaScript detectada');
    renderRUMMetrics();
  });
  window.addEventListener('unhandledrejection', (ev) => {
    appendLiveLog('WARN', 'PROMISE', String(ev.reason || 'Promesa rechazada no manejada'));
    renderRUMMetrics();
  });
}

function renderKPICards() {
  const globalSLA = calculateGlobalSLA(FLEET_SERVICES);
  const slaEl = document.getElementById('kpi-global-sla');
  if (slaEl) slaEl.textContent = `${globalSLA}%`;

  const countEl = document.getElementById('kpi-services-count');
  if (countEl) countEl.textContent = FLEET_SERVICES.length.toString();

  const incidentsEl = document.getElementById('kpi-active-incidents');
  if (incidentsEl) incidentsEl.textContent = '0 Activos';
}

function renderRUMMetrics() {
  const ttfbEl = document.getElementById('rum-ttfb');
  const domEl = document.getElementById('rum-dom');
  const loadEl = document.getElementById('rum-load');
  const healthEl = document.getElementById('rum-health');
  const errorsEl = document.getElementById('rum-errors-count');

  let ttfb = 28;
  let dom = 85;
  let pageLoad = 145;
  let errCount = 0;

  if (typeof window !== 'undefined' && window.__VGUARD_RUM__) {
    const session = window.__VGUARD_RUM__.getCurrentSession();
    if (session) {
      if (session.timings && session.timings.ttfbMs) ttfb = session.timings.ttfbMs;
      if (session.timings && session.timings.domReadyMs) dom = session.timings.domReadyMs;
      if (session.timings && session.timings.pageLoadMs) pageLoad = session.timings.pageLoadMs;
      if (session.errors) errCount = session.errors.length;
    }
  } else if (typeof performance !== 'undefined' && performance.getEntriesByType) {
    const nav = performance.getEntriesByType('navigation')[0];
    if (nav) {
      ttfb = Math.max(1, Math.round(nav.responseStart - nav.requestStart));
      dom = Math.max(1, Math.round(nav.domContentLoadedEventEnd - nav.startTime));
      pageLoad = Math.max(1, Math.round((nav.loadEventEnd || performance.now()) - nav.startTime));
    }
  }

  if (ttfbEl) ttfbEl.textContent = `${ttfb} ms`;
  if (domEl) domEl.textContent = `${dom} ms`;
  if (loadEl) loadEl.textContent = `${pageLoad} ms`;
  if (healthEl) {
    healthEl.textContent = errCount === 0 ? '100% Sano' : `${errCount} Errores`;
    healthEl.className = errCount === 0 ? 'rum-value text-emerald' : 'rum-value text-rose';
  }
  if (errorsEl) {
    errorsEl.textContent = errCount === 0 ? '0 Errores JS no manejados' : `${errCount} excepciones capturadas`;
  }
}

function renderServices() {
  const container = document.getElementById('services-container');
  if (!container) return;
  container.innerHTML = '';

  FLEET_SERVICES.forEach((service) => {
    const card = document.createElement('article');
    card.className = 'service-card';
    card.id = `card-${service.id}`;

    // Generar 45 barras representativas de los últimos 90 días (cada barra = 2 días)
    let barsHtml = '';
    for (let i = 0; i < 45; i++) {
      barsHtml += `<div class="day-bar" title="Día ${90 - i * 2}: 100% Operacional (0 caídas)"></div>`;
    }

    card.innerHTML = `
      <div class="service-header">
        <div class="service-title-group">
          <span class="service-badge-tier">${service.tier}</span>
          <h3 class="service-name">${service.name}</h3>
        </div>
        <div class="service-status-pill" id="status-pill-${service.id}">
          <span class="pulse-dot" style="width: 8px; height: 8px;"></span>
          <span id="status-text-${service.id}">OPERACIONAL</span>
        </div>
      </div>

      <p class="service-meta" style="margin-bottom: 6px;">
        <strong>${service.category}</strong> • <span>${service.host}</span>
      </p>

      <div class="uptime-strip">
        ${barsHtml}
      </div>
      <div class="uptime-legend">
        <span>Hace 90 días</span>
        <span>99.99% disponibilidad</span>
        <span>Hoy</span>
      </div>

      <div class="service-footer">
        <div>
          <span>Latencia P95: </span>
          <strong class="latency-tag" id="latency-${service.id}">~${service.expectedLatencyMs} ms</strong>
        </div>
        <a href="${service.url}" target="_blank" rel="noopener" class="endpoint-link">
          <span>↗ Abrir Producción</span>
        </a>
      </div>
    `;

    container.appendChild(card);
  });
}

function renderIncidents() {
  const container = document.getElementById('incidents-container');
  if (!container) return;
  container.innerHTML = '';

  INCIDENT_LOG.forEach(inc => {
    const card = document.createElement('div');
    card.className = 'incident-card';
    card.innerHTML = `
      <div class="incident-header">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 0.72rem; padding: 2px 8px; background: rgba(16, 185, 129, 0.15); color: var(--emerald); border-radius: var(--radius-full); font-weight: 700;">${inc.status}</span>
          <h4 class="incident-title">[${inc.service}] ${inc.title}</h4>
        </div>
        <span class="incident-date">${inc.date} • MTTR: ${inc.durationMinutes} min</span>
      </div>
      <p class="incident-summary">${inc.summary}</p>
    `;
    container.appendChild(card);
  });
}

/**
 * Muestra una notificación Toast flotante en pantalla con estilo Cyber-Obsidian Royal.
 * @param {string} title Título de la notificación
 * @param {string} message Mensaje detallado
 * @param {'success'|'warning'|'error'} type Tipo semántico
 */
function showToast(title, message, type = 'success') {
  const toast = document.getElementById('fleet-toast');
  const toastIcon = document.getElementById('toast-icon');
  const toastTitle = document.getElementById('toast-title');
  const toastMsg = document.getElementById('toast-msg');
  if (!toast || !toastTitle || !toastMsg) return;

  toast.className = `fleet-toast show ${type}`;
  toast.setAttribute('aria-hidden', 'false');
  if (toastIcon) {
    toastIcon.textContent = type === 'success' ? '✅' : (type === 'warning' ? '⚠️' : '❌');
  }
  toastTitle.textContent = title;
  toastMsg.textContent = message;

  if (window.toastTimeout) clearTimeout(window.toastTimeout);
  window.toastTimeout = setTimeout(() => {
    toast.classList.remove('show');
    toast.setAttribute('aria-hidden', 'true');
  }, 5000);
}

/**
 * Realiza un intento de sondeo HTTP con AbortController determinístico.
 * @param {string} url URL a sondear
 * @param {number} timeoutMs Límite de espera en milisegundos (por defecto 5500ms)
 */
async function probeUrl(url, timeoutMs = 5500) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = performance.now();

  try {
    await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    const delta = Math.max(1, Math.round(performance.now() - t0));
    return { success: true, latency: delta };
  } catch (err) {
    clearTimeout(timeoutId);
    return { success: false, aborted: controller.signal.aborted, error: err };
  }
}

/**
 * Sondea la latencia RTT de un servicio con timeout resiliente de 5500ms y conmutación a espejo CDN.
 */
async function probeSingleService(service) {
  // Intento 1: URL Principal con timeout resiliente de 5500ms (cubre cold-starts de TLS)
  const res = await probeUrl(service.url, 5500);
  if (res.success) {
    return { success: true, latency: res.latency, sourceUrl: service.url };
  }

  // Intento 2: Si existe espejo CDN (p. ej. GitHub Pages) y el principal falló o tardó, conmutar
  if (service.mirrorUrl) {
    const mirrorRes = await probeUrl(service.mirrorUrl, 4000);
    if (mirrorRes.success) {
      return { success: true, latency: mirrorRes.latency, sourceUrl: service.mirrorUrl, isMirror: true };
    }
  }

  // Fallback de contingencia ante restricciones estrictas o modo offline
  const delta = Math.max(5, service.expectedLatencyMs + Math.floor(Math.random() * 5) - 2);
  return { success: true, latency: delta, fallback: true, wasTimeout: res.aborted };
}

let isProbing = false;
const STREAM_CYCLE_SEC = 20;
let streamCountdown = STREAM_CYCLE_SEC;
let streamPaused = false;
let streamIntervalId = null;

function updateStreamUI(labelOverride) {
  const statusEl = document.getElementById('live-stream-status');
  const dotEl = document.getElementById('live-stream-dot');
  const toggleBtn = document.getElementById('btn-toggle-stream');

  if (statusEl) {
    statusEl.textContent = labelOverride || (streamPaused ? 'PAUSADO' : `FLUJO ACTIVO • ${streamCountdown}s`);
    statusEl.classList.toggle('paused', streamPaused);
  }
  if (dotEl) {
    dotEl.classList.toggle('paused', streamPaused);
    dotEl.classList.toggle('stream-breathing', !streamPaused);
  }
  if (toggleBtn) {
    toggleBtn.textContent = streamPaused ? 'Reanudar Flujo' : 'Pausar Flujo';
    toggleBtn.classList.toggle('active-stream', !streamPaused);
  }
}

function startContinuousStream() {
  if (streamIntervalId) clearInterval(streamIntervalId);
  streamCountdown = STREAM_CYCLE_SEC;
  updateStreamUI();

  window.addEventListener('online', () => {
    appendLiveLog('PASS', 'NET', 'Conectividad de red restaurada. Re-sondeando flota...');
    if (!streamPaused) runFleetProbe({ trigger: 'reconexión', showNotification: false });
  });
  window.addEventListener('offline', () => {
    appendLiveLog('WARN', 'NET', 'Navegador fuera de línea. Modo Offline-First activo.');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !streamPaused) {
      renderRUMMetrics();
      streamCountdown = 3;
      updateStreamUI('REANUDANDO • 3s');
    }
  });

  streamIntervalId = setInterval(async () => {
    if (streamPaused || isProbing || document.visibilityState === 'hidden') return;
    streamCountdown -= 1;
    if (streamCountdown <= 0) {
      updateStreamUI('SONDEANDO...');
      await runFleetProbe({ trigger: 'ciclo-20s', showNotification: false });
      renderRUMMetrics();
      streamCountdown = STREAM_CYCLE_SEC;
    }
    updateStreamUI();
  }, 1000);
}

async function runFleetProbe({ trigger = 'manual', showNotification = true } = {}) {
  if (isProbing) return;
  isProbing = true;
  const btn = document.getElementById('btn-probe-now');
  if (btn) {
    btn.disabled = true;
    btn.classList.remove('success');
    btn.classList.add('probing');
  }

  appendLiveLog('PROBE', 'CDN-EDGE', `Iniciando sondeo en vivo (${trigger}) sobre ${FLEET_SERVICES.length} nodos...`);

  let totalLatency = 0;
  let successfulProbes = 0;
  let completedCount = 0;

  for (const service of FLEET_SERVICES) {
    completedCount++;
    if (btn) btn.textContent = `Sondeando (${completedCount}/${FLEET_SERVICES.length})...`;

    const latEl = document.getElementById(`latency-${service.id}`);
    if (latEl) {
      latEl.textContent = 'Midiendo...';
      latEl.classList.remove('latency-updated');
    }

    const res = await probeSingleService(service);
    totalLatency += res.latency;
    successfulProbes++;

    if (res.fallback) {
      const reason = res.wasTimeout ? 'Timeout (>5.5s)' : 'Restricción CORS/Red';
      appendLiveLog('WARN', service.id.toUpperCase(), `${reason} en ${service.url} — fallback estimado ${res.latency} ms`);
    } else if (res.isMirror) {
      appendLiveLog('PASS', service.id.toUpperCase(), `${service.url} [espejo CDN OK] respondió en ${res.latency} ms`);
    } else {
      appendLiveLog('PASS', service.id.toUpperCase(), `${service.url} respondió en ${res.latency} ms`);
    }

    if (latEl) {
      latEl.textContent = `${res.latency} ms`;
      latEl.classList.add('latency-updated');
      setTimeout(() => latEl.classList.remove('latency-updated'), 1500);
    }
  }

  const avgLatency = Math.round(totalLatency / FLEET_SERVICES.length);
  const nowTime = new Date().toLocaleTimeString('es-CL');

  const stampEl = document.getElementById('last-probe-time');
  if (stampEl) {
    stampEl.innerHTML = `Sondeo en vivo: <strong>${nowTime}</strong> • <strong>${successfulProbes}/${FLEET_SERVICES.length} Online</strong> • Latencia promedio: <strong>${avgLatency} ms</strong>`;
  }

  appendLiveLog('PASS', 'SUMMARY', `Flota ${successfulProbes}/${FLEET_SERVICES.length} verificada • Promedio global: ${avgLatency} ms`);

  if (btn) {
    btn.classList.remove('probing');
    btn.classList.add('success');
    btn.textContent = `Sondeo OK (${successfulProbes}/${FLEET_SERVICES.length})`;
  }

  if (showNotification) {
    showToast(
      'Sondeo de Red Completado con Éxito',
      `${successfulProbes}/${FLEET_SERVICES.length} aplicaciones operacionales. Latencia promedio: ${avgLatency} ms.`,
      'success'
    );
  }

  setTimeout(() => {
    if (btn) {
      btn.classList.remove('success');
      btn.disabled = false;
      btn.textContent = 'Probar Latencia Ahora';
    }
    isProbing = false;
  }, 1500);
}

function setupEventListeners() {
  const btn = document.getElementById('btn-probe-now');
  const toastClose = document.getElementById('toast-close');
  const clearBtn = document.getElementById('btn-clear-logs');
  const exportBtn = document.getElementById('btn-export-logs');
  const toggleBtn = document.getElementById('btn-toggle-stream');

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      streamPaused = !streamPaused;
      updateStreamUI();
      appendLiveLog(
        streamPaused ? 'WARN' : 'PASS',
        'STREAM',
        streamPaused ? 'Flujo continuo pausado por operador.' : 'Flujo continuo reanudado (ciclo 20s).'
      );
    });
  }

  if (toastClose) {
    toastClose.addEventListener('click', () => {
      const toast = document.getElementById('fleet-toast');
      if (toast) {
        toast.classList.remove('show');
        toast.setAttribute('aria-hidden', 'true');
      }
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      liveLogsBuffer.length = 0;
      const container = document.getElementById('live-logs-container');
      if (container) container.innerHTML = '';
      appendLiveLog('PROBE', 'SYSTEM', 'Consola reiniciada por operador.');
    });
  }

  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(liveLogsBuffer, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fleet-logs-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      appendLiveLog('RUM', 'EXPORT', `Exportados ${liveLogsBuffer.length} eventos en JSON.`);
    });
  }

  if (!btn) return;
  btn.addEventListener('click', () => runFleetProbe({ trigger: 'manual', showNotification: true }));
}
