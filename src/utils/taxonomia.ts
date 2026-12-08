// Fuente única de verdad para la taxonomía de fábulas.
//
// Personajes, temas, formas y tradiciones viven en
// src/data/vocabulario/*.json, editables desde el panel (sección
// «Vocabulario»), que también alimenta los selectores de las fábulas. Cada
// valor tiene slug (lo que se guarda en la fábula y forma la URL), nombre
// visible y una definición de una línea; los personajes llevan además su grupo
// (Animales, Plantas…). `revisar: true` marca una definición pendiente de
// revisión editorial. El orden del archivo es el orden en el panel.
//
// Para añadir un valor basta con crearlo en Vocabulario. Quitar o renombrar el
// slug de uno que ya usa alguna fábula rompe la compilación (a propósito): hay
// que corregir antes esas fábulas y, si cambia una URL publicada, añadir la
// redirección en public/_redirects.

import personajesJson from '../data/vocabulario/personajes.json';
import temasJson from '../data/vocabulario/temas.json';
import formasJson from '../data/vocabulario/formas.json';
import tradicionesJson from '../data/vocabulario/tradiciones.json';

export interface ValorVocabulario {
	slug: string;
	nombre: string;
	grupo?: string;
	definicion?: string;
	revisar?: boolean;
}

const SLUG_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Valida un archivo de vocabulario y devuelve sus slugs como tupla no vacía
// (la forma que pide z.enum). Falla la compilación con un mensaje claro si hay
// slugs repetidos o mal formados, o valores sin nombre.
function cargar(eje: string, json: { valores: ValorVocabulario[] }): [string, ...string[]] {
	const valores = json?.valores ?? [];
	if (valores.length === 0) {
		throw new Error(`Vocabulario «${eje}»: la lista está vacía.`);
	}
	const vistos = new Set<string>();
	for (const v of valores) {
		if (!v.slug || !SLUG_VALIDO.test(v.slug)) {
			throw new Error(
				`Vocabulario «${eje}»: slug no válido «${v.slug ?? ''}». Usa minúsculas sin tildes ni eñes, con guion como separador.`,
			);
		}
		if (vistos.has(v.slug)) {
			throw new Error(`Vocabulario «${eje}»: el slug «${v.slug}» está repetido.`);
		}
		if (!v.nombre || !v.nombre.trim()) {
			throw new Error(`Vocabulario «${eje}»: el valor «${v.slug}» no tiene nombre visible.`);
		}
		vistos.add(v.slug);
	}
	return valores.map((v) => v.slug) as [string, ...string[]];
}

function nombres(json: { valores: ValorVocabulario[] }): Record<string, string> {
	return Object.fromEntries(json.valores.map((v) => [v.slug, v.nombre]));
}

function definiciones(json: { valores: ValorVocabulario[] }): Record<string, string> {
	return Object.fromEntries(json.valores.map((v) => [v.slug, v.definicion ?? '']));
}

// ── Slugs ───────────────────────────────────────────────────────────────────

export const PERSONAJES = cargar('Personajes', personajesJson);
export const TEMAS = cargar('Temas', temasJson);
export const FORMAS = cargar('Formas', formasJson);
export const TRADICIONES = cargar('Tradiciones', tradicionesJson);

// ── Tipos derivados ─────────────────────────────────────────────────────────

export type Personaje = string;
export type Tema = string;
export type Forma = string;
export type Tradicion = string;

// ── Mapas slug → nombre visible ─────────────────────────────────────────────

export const PERSONAJES_DISPLAY: Record<Personaje, string> = nombres(personajesJson);
export const TEMAS_DISPLAY: Record<Tema, string> = nombres(temasJson);
export const FORMAS_DISPLAY: Record<Forma, string> = nombres(formasJson);
export const TRADICIONES_DISPLAY: Record<Tradicion, string> = nombres(tradicionesJson);

// Grupo de cada personaje (Animales, Plantas…).
export const PERSONAJES_GRUPO: Record<Personaje, string> = Object.fromEntries(
	personajesJson.valores.map((v: ValorVocabulario) => [v.slug, v.grupo ?? '']),
);

// Definiciones de una línea (pueden estar vacías). El sitio aún no las
// muestra; se leen y se editan en el panel.
export const PERSONAJES_DEFINICION: Record<Personaje, string> = definiciones(personajesJson);
export const TEMAS_DEFINICION: Record<Tema, string> = definiciones(temasJson);
export const FORMAS_DEFINICION: Record<Forma, string> = definiciones(formasJson);
export const TRADICIONES_DEFINICION: Record<Tradicion, string> = definiciones(tradicionesJson);

// ── Bases de URL para las páginas índice ────────────────────────────────────

export const URL_PERSONAJES = '/personajes';
export const URL_TEMAS = '/temas';
export const URL_FORMAS = '/formas';
export const URL_TRADICIONES = '/tradiciones';
