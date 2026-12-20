/**
 * Sovereign Fleet Status — Architectural Fitness Functions & Performance Budgets
 * Nivel Distinguished: Falla el build ante bloat de assets, God Files o fuga de secretos.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('Fitness 1: Presupuesto Estricto de Rendimiento (Performance Budget)', () => {
  const cssSize = fs.statSync(path.resolve('style.css')).size;
  const appSize = fs.statSync(path.resolve('app.js')).size;
  const rumSize = fs.statSync(path.resolve('js/rumBeacon.js')).size;

  assert.ok(cssSize <= 45 * 1024, `style.css excede budget de 45 KB (${cssSize} B)`);
  assert.ok(appSize <= 30 * 1024, `app.js excede budget de 30 KB (${appSize} B)`);
  assert.ok(rumSize <= 5 * 1024, `rumBeacon.js excede budget micro-script de 5 KB (${rumSize} B)`);
});

test('Fitness 2: Control Anti-God File (Módulos JS <= 500 líneas)', () => {
  const files = ['app.js', 'js/servicesData.js', 'js/rumBeacon.js', 'js/cambioyaPulse.js', 'js/streamView.js'];
  for (const f of files) {
    const lines = fs.readFileSync(path.resolve(f), 'utf8').split(/\r?\n/).length;
    assert.ok(lines <= 500, `${f} supera el límite modular de 500 líneas (${lines})`);
  }
});

test('Fitness 3: Cero Secretos Expuestos (Zero-Leakage) en Código Cliente', () => {
  const files = ['index.html', 'app.js', 'js/servicesData.js', 'js/rumBeacon.js', 'js/cambioyaPulse.js', 'js/streamView.js'];
  for (const f of files) {
    const raw = fs.readFileSync(path.resolve(f), 'utf8');
    assert.doesNotMatch(raw, /(?:sk_live|ghp_|AIza)[0-9a-zA-Z-_]{10,}/, `Posible secreto en ${f}`);
  }
});
