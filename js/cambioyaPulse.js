// Pulso de Tracción en Vivo — CAMBIOYA! (Trueque Comunitario, cero PII)
const PUBLIC_METRICS_URL = 'https://cambioya.pythonanywhere.com/metrics/public/';
const TIMEOUT_MS = 6500;

function setText(id, value) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el) el.textContent = String(value);
}

export async function refreshCambioyaPulse(appendLiveLog) {
  if (typeof fetch !== 'function') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(PUBLIC_METRICS_URL, {
      mode: 'cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    setText('cy-users-total', data.usuarios_total ?? '--');
    setText('cy-items-total', data.items_total ?? '--');
    setText('cy-offers-accepted', data.ofertas_aceptadas ?? '--');
    setText('cy-msgs-7d', data.mensajes_7d ?? '--');
    setText(
      'cy-pulse-meta',
      `Activos 7d: ${data.activos_7d ?? 0} • Items 7d: ${data.items_7d ?? 0} • Ofertas 7d: ${data.ofertas_7d ?? 0}`
    );

    if (typeof appendLiveLog === 'function') {
      appendLiveLog(
        'RUM',
        'CAMBIOYA',
        `Trueque en vivo: ${data.items_total ?? 0} artículos | ${data.ofertas_aceptadas ?? 0} trueques | ${data.mensajes_7d ?? 0} msgs (7d) | ${data.activos_7d ?? 0} activos (7d)`
      );
    }
    return data;
  } catch (err) {
    setText('cy-pulse-meta', 'En espera de enlace directo (/metrics/public/)');
    if (typeof appendLiveLog === 'function') {
      appendLiveLog('WARN', 'CAMBIOYA', `Pulso de trueque sin enlace directo (${err.name === 'AbortError' ? 'timeout' : err.message}).`);
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}
