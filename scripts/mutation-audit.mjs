/**
 * SOVEREIGN FLEET STATUS — Motor Real de Mutation Testing en Sandbox Aislado
 * Verifica que las suites destruyan mutaciones en el motor SLA y catálogo SSOT.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const SANDBOX = path.join(ROOT, 'scratch', 'mutation_sandbox');

const MUTATIONS = [
  {
    id: 'MUT-FS-01',
    name: 'Sabotear fórmula de SLA Global (retornar 45.0 en vez del promedio real)',
    file: 'js/servicesData.js',
    target: 'return Number((sum / services.length).toFixed(2));',
    replacement: 'return 45.0;',
    testFile: 'tests/fleetStatus.test.js'
  },
  {
    id: 'MUT-FS-02',
    name: 'Inyectar término prohibido fintech en categoría de CAMBIOYA!',
    file: 'js/servicesData.js',
    target: 'category: "Trueque Directo & Economía Circular sin Dinero",',
    replacement: 'category: "Fintech de Cambio de Divisas",',
    testFile: 'tests/fleetStatus.test.js'
  },
  {
    id: 'MUT-FS-03',
    name: 'Sabotear protocolo HTTPS hacia HTTP inseguro en VitroDiag',
    file: 'js/servicesData.js',
    target: 'url: "https://mauriciano47-pixel.github.io/vitrodiag/",',
    replacement: 'url: "http://mauriciano47-pixel.github.io/vitrodiag/",',
    testFile: 'tests/fleetStatus.test.js'
  }
];

function copyDirSync(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirSync(s, d);
    else fs.copyFileSync(s, d);
  }
}

console.log('🧬 [FLEET STATUS MUTATION SANDBOX] Ejecutando mutaciones empíricas...');
let killed = 0;

try {
  fs.rmSync(SANDBOX, { recursive: true, force: true });
  fs.mkdirSync(SANDBOX, { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(SANDBOX, 'package.json'));
  fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(SANDBOX, 'index.html'));
  fs.mkdirSync(path.join(SANDBOX, 'ci'), { recursive: true });
  if (fs.existsSync(path.join(ROOT, 'ci', 'verify.yml'))) {
    fs.copyFileSync(path.join(ROOT, 'ci', 'verify.yml'), path.join(SANDBOX, 'ci', 'verify.yml'));
  }
  copyDirSync(path.join(ROOT, 'js'), path.join(SANDBOX, 'js'));
  copyDirSync(path.join(ROOT, 'tests'), path.join(SANDBOX, 'tests'));

  for (const mut of MUTATIONS) {
    const targetPath = path.join(SANDBOX, mut.file);
    const original = fs.readFileSync(targetPath, 'utf8');
    if (!original.includes(mut.target)) {
      throw new Error(`Patrón objetivo no encontrado en ${mut.file}: ${mut.target}`);
    }
    fs.writeFileSync(targetPath, original.replace(mut.target, mut.replacement), 'utf8');
    const res = spawnSync(process.execPath, ['--test', mut.testFile], { cwd: SANDBOX, encoding: 'utf8' });
    fs.writeFileSync(targetPath, original, 'utf8');

    if (res.status !== 0) {
      killed++;
      console.log(` ✅ KILLED [${mut.id}]: ${mut.name}`);
    } else {
      console.error(` ❌ SURVIVED [${mut.id}]: ${mut.name}`);
    }
  }
} finally {
  fs.rmSync(SANDBOX, { recursive: true, force: true });
}

const rate = Math.round((killed / MUTATIONS.length) * 100);
console.log(`\n📊 Kill Rate Empírico Fleet Status: ${killed}/${MUTATIONS.length} (${rate}%)`);
process.exit(killed === MUTATIONS.length ? 0 : 1);
