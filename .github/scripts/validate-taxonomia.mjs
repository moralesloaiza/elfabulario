// Valida que los campos de taxonomia de cada fabula usen solo slugs de la
// lista cerrada del Vocabulario (src/data/vocabulario/*.json: personajes,
// temas, formas y tradiciones). Falla (exit 1) listando cada valor fuera de la
// lista o repetido en la misma fabula.
//
// Pensado para CI: convierte el criptico [InvalidContentEntryDataError] de
// Astro (que ademas se detiene en el PRIMER archivo y vuelca el enum entero)
// en un informe claro de TODOS los archivos y valores invalidos de una vez.
// Es la red que evita que un lote de metadatos con un slug inventado rompa el
// build de Cloudflare y congele el deploy en silencio.
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

// ── Valores desde la fuente de verdad (Vocabulario) ─────────────────────────
// src/data/vocabulario/*.json, editables desde el panel. Además de leerlos,
// comprueba que ningún slug esté repetido dentro de su archivo.
function extractEnum(archivo) {
	const ruta = `src/data/vocabulario/${archivo}.json`;
	let valores;
	try {
		valores = JSON.parse(readFileSync(ruta, 'utf8')).valores;
	} catch (e) {
		console.error(`No se pudo leer ${ruta}: ${e.message}`);
		process.exit(1);
	}
	const set = new Set();
	for (const v of valores ?? []) {
		if (set.has(v.slug)) {
			console.error(`${ruta}: el slug "${v.slug}" esta repetido.`);
			process.exit(1);
		}
		set.add(v.slug);
	}
	return set;
}

const ENUMS = {
	personajes: { set: extractEnum('personajes'), multi: true },
	temas: { set: extractEnum('temas'), multi: true },
	forma: { set: extractEnum('formas'), multi: false },
	tradicion: { set: extractEnum('tradiciones'), multi: false },
};

// ── Parseo de frontmatter ────────────────────────────────────────────────────
function parseList(fm, key) {
	// inline: key: [a, b, c]
	let m = fm.match(new RegExp(`^${key}:[ \\t]*\\[([^\\]]*)\\]`, 'm'));
	if (m) {
		return m[1]
			.split(',')
			.map((s) => s.trim().replace(/^["']|["']$/g, ''))
			.filter(Boolean);
	}
	// block: key:\n  - a\n  - b
	m = fm.match(new RegExp(`^${key}:[ \\t]*\\n((?:[ \\t]*-[ \\t]*.+\\n?)+)`, 'm'));
	if (m) {
		return [...m[1].matchAll(/-[ \t]*(.+?)[ \t]*$/gm)].map((x) =>
			x[1].trim().replace(/^["']|["']$/g, ''),
		);
	}
	return null;
}

function parseScalar(fm, key) {
	const m = fm.match(new RegExp(`^${key}:[ \\t]*(.+)$`, 'm'));
	if (!m) return null;
	const v = m[1].trim().replace(/^["']|["']$/g, '');
	return v === '' ? null : v;
}

// ── Recorrido de fabulas versionadas ─────────────────────────────────────────
// -z: rutas separadas por NUL y sin comillas, para no romperse con nombres
// que contienen caracteres no ASCII (p. ej. 'la-marquesa-desdeñosa.md'), que
// 'git ls-files' escaparia con comillas (core.quotepath) y romperia readFileSync.
const files = execSync('git ls-files -z "src/content/fabulas/*.md"', { encoding: 'utf8' })
	.split('\0')
	.map((f) => f.trim())
	.filter(Boolean);

if (files.length === 0) {
	console.log('No se encontraron fabulas que validar.');
	process.exit(0);
}

let hasError = false;
let checked = 0;

for (const file of files) {
	const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
	const match = text.match(/^---\n([\s\S]*?)\n---/);
	if (!match) continue;
	const fm = match[1];
	checked++;

	const bad = [];
	for (const [key, { set, multi }] of Object.entries(ENUMS)) {
		const values = multi ? parseList(fm, key) || [] : [parseScalar(fm, key)].filter(Boolean);
		const vistos = new Set();
		for (const v of values) {
			if (!set.has(v)) bad.push(`${key}: "${v}"`);
			else if (vistos.has(v)) bad.push(`${key}: "${v}" (repetido)`);
			vistos.add(v);
		}
	}

	if (bad.length) {
		hasError = true;
		console.error(`FAIL ${file}`);
		for (const b of bad) console.error(`     valor no valido -> ${b}`);
	}
}

if (hasError) {
	console.error(
		'\nValidacion de taxonomia fallida: hay valores fuera de la lista cerrada.',
	);
	console.error(
		'Corrige el slug en la fabula o, si es legitimo, anadelo en el panel (Vocabulario)',
	);
	console.error('o en el archivo correspondiente de src/data/vocabulario/.');
	process.exit(1);
}

console.log(`${checked} fabula(s) con taxonomia valida.`);
