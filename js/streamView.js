/**
 * Sovereign Fleet Status — Live Telemetry Stream View Helpers
 * Renderizado estructurado de logs en tiempo real, métricas de flujo y filtros.
 */

export const MAX_STREAM_BUFFER = 250;

export function createStreamState() {
  return {
    filter: 'ALL',
    autoScroll: true,
    expanded: false,
    cycles: 0,
    totalCount: 0,
    passCount: 0,
    warnCount: 0,
    latencySum: 0,
    latencySamples: 0
  };
}

export function formatTimeMs(date = new Date()) {
  const base = date.toLocaleTimeString('es-CL', { hour12: false });
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  return `${base}.${ms}`;
}

export function extractLatencyMs(message, explicitMs) {
  if (typeof explicitMs === 'number' && Number.isFinite(explicitMs) && explicitMs > 0) {
    return Math.round(explicitMs);
  }
  const match = String(message || '').match(/(\d+)\s*ms\b/i);
  return match ? Number(match[1]) : null;
}

export function classifyChannel(level, source, message, explicitChannel) {
  if (explicitChannel) return explicitChannel;
  const txt = String(message || '');
  const lvl = String(level || '').toUpperCase();
  if (/espejo CDN/i.test(txt)) return 'MIRROR';
  if (/fallback/i.test(txt)) return 'FALLBACK';
  if (lvl === 'RUM' || source === 'BROWSER' || source === 'STORAGE') return 'RUM';
  if (source === 'CAMBIOYA-PULSE' || /trueque|metrics/i.test(txt)) return 'METRICS';
  if (lvl === 'PASS' && /respondió en/i.test(txt)) return 'DIRECT';
  if (lvl === 'PROBE') return 'PROBE';
  return 'SYSTEM';
}

export function renderLogRow(entry) {
  const row = document.createElement('div');
  const normLvl = ['pass', 'rum', 'probe', 'warn'].includes(entry.normLvl) ? entry.normLvl : 'probe';
  row.className = `log-line lvl-${normLvl}`;
  row.dataset.level = normLvl.toUpperCase();

  const tsEl = document.createElement('span');
  tsEl.className = 'log-ts';
  tsEl.textContent = entry.ts;

  const lvlEl = document.createElement('span');
  lvlEl.className = `log-lvl ${normLvl}`;
  lvlEl.textContent = normLvl.toUpperCase();

  const srcEl = document.createElement('span');
  srcEl.className = 'log-src';
  srcEl.textContent = entry.source;

  const latEl = document.createElement('span');
  latEl.className = 'log-lat';
  if (entry.latencyMs !== null) {
    latEl.textContent = `${entry.latencyMs} ms`;
    latEl.classList.add(entry.latencyMs <= 300 ? 'lat-fast' : (entry.latencyMs <= 900 ? 'lat-mid' : 'lat-slow'));
  } else {
    latEl.textContent = '--';
  }

  const chEl = document.createElement('span');
  chEl.className = `log-ch ch-${entry.channel.toLowerCase()}`;
  chEl.textContent = entry.channel;

  const msgEl = document.createElement('span');
  msgEl.className = 'log-msg';
  msgEl.textContent = entry.message;

  row.append(tsEl, lvlEl, srcEl, latEl, chEl, msgEl);
  return row;
}

export function updateStreamMetricsUI(state, bufferLength) {
  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };
  const avg = state.latencySamples > 0 ? `${Math.round(state.latencySum / state.latencySamples)} ms` : '-- ms';
  set('stream-stat-total', `${bufferLength}/${MAX_STREAM_BUFFER}`);
  set('stream-stat-pass', state.passCount);
  set('stream-stat-warn', state.warnCount);
  set('stream-stat-rtt', avg);
  set('stream-stat-cycles', state.cycles);
}

export function applyLogFilter(container, filter) {
  if (!container) return;
  const active = String(filter || 'ALL').toUpperCase();
  for (const row of container.children) {
    const rowLvl = row.dataset ? row.dataset.level : '';
    const visible = active === 'ALL' || rowLvl === active;
    row.style.display = visible ? '' : 'none';
  }
}

export function resetStreamCounters(state) {
  state.totalCount = 0;
  state.passCount = 0;
  state.warnCount = 0;
  state.latencySum = 0;
  state.latencySamples = 0;
}

export function pushStreamEntry(buffer, state, level, source, message, meta = {}) {
  const ts = formatTimeMs();
  const normLvl = String(level || 'PROBE').toLowerCase();
  const latencyMs = extractLatencyMs(message, meta.latencyMs);
  const channel = classifyChannel(level, source, message, meta.channel);
  const entry = { ts, level: normLvl.toUpperCase(), normLvl, source, message, latencyMs, channel };

  buffer.push(entry);
  if (buffer.length > MAX_STREAM_BUFFER) buffer.shift();
  state.totalCount += 1;
  if (normLvl === 'pass') state.passCount += 1;
  if (normLvl === 'warn') state.warnCount += 1;
  if (latencyMs !== null && normLvl === 'pass') {
    state.latencySum += latencyMs;
    state.latencySamples += 1;
  }
  updateStreamMetricsUI(state, buffer.length);

  const container = document.getElementById('live-logs-container');
  if (!container) return;
  const row = renderLogRow(entry);
  if (state.filter !== 'ALL' && row.dataset.level !== state.filter) row.style.display = 'none';
  container.appendChild(row);
  while (container.children.length > MAX_STREAM_BUFFER) container.removeChild(container.firstChild);
  if (state.autoScroll) container.scrollTop = container.scrollHeight;
}

export function bindStreamControls({ buffer, state, appendLog }) {
  const expandBtn = document.getElementById('btn-expand-logs');
  const scrollBtn = document.getElementById('btn-toggle-autoscroll');
  const logsSection = document.getElementById('live-logs-section');
  const filterBtns = document.querySelectorAll('.stream-filter-btn');
  const clearBtn = document.getElementById('btn-clear-logs');
  const exportBtn = document.getElementById('btn-export-logs');

  if (expandBtn && logsSection) {
    expandBtn.addEventListener('click', () => {
      state.expanded = !state.expanded;
      logsSection.classList.toggle('expanded', state.expanded);
      expandBtn.textContent = state.expanded ? 'Compactar' : 'Ampliar';
      expandBtn.setAttribute('aria-expanded', String(state.expanded));
    });
  }
  if (scrollBtn) {
    scrollBtn.addEventListener('click', () => {
      state.autoScroll = !state.autoScroll;
      scrollBtn.classList.toggle('active-stream', state.autoScroll);
      scrollBtn.setAttribute('aria-pressed', String(state.autoScroll));
    });
  }
  filterBtns.forEach((fBtn) => {
    fBtn.addEventListener('click', () => {
      state.filter = fBtn.dataset.filter || 'ALL';
      filterBtns.forEach((b) => b.classList.toggle('active', b === fBtn));
      applyLogFilter(document.getElementById('live-logs-container'), state.filter);
    });
  });
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      buffer.length = 0;
      resetStreamCounters(state);
      const container = document.getElementById('live-logs-container');
      if (container) container.innerHTML = '';
      appendLog('PROBE', 'SYSTEM', 'Consola reiniciada por operador.');
    });
  }
  if (exportBtn) {
    exportBtn.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(buffer, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fleet-logs-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      appendLog('RUM', 'EXPORT', `Exportados ${buffer.length} eventos en JSON.`);
    });
  }
}
