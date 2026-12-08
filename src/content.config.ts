import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import {
	PERSONAJES,
	TEMAS,
	FORMAS,
	TRADICIONES,
} from './utils/taxonomia';

// Preprocesadores: convierten "" / null en undefined antes de validar.
// Decap CMS escribe campos opcionales vacíos como "" en lugar de omitirlos,
// y z.coerce.* rechaza string vacío. Esto los normaliza.
const emptyToUndefined = (val: unknown) =>
	val === '' || val === null ? undefined : val;

const optionalDate = z.preprocess(emptyToUndefined, z.coerce.date().optional());
const optionalInt = z.preprocess(emptyToUndefined, z.coerce.number().int().optional());
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

// Punto focal vertical de la ilustración/retrato en el hero inmersivo, en %
// desde el borde superior. El hero recortará la imagen a una franja ~8:3
// (ver HeroInmersivo.astro, Fase 1): de una ilustración 3:2 solo se ve algo
// más de la mitad de su alto, y este campo decide QUÉ franja. 0 = pegado
// arriba, 100 = pegado abajo. Sin valor: el componente aplica 8 para
// ilustraciones de fábula/entrada y FOCO_RETRATO (15) para retratos de autor.
const optionalFoco = z.preprocess(
	emptyToUndefined,
	z.coerce.number().min(0).max(100).optional(),
);

// Firma del curador: tres campos que deben concordar.
//   - Don Alejandro firma con seudónimo y su nombre real es fijo.
//   - Quien no firma con seudónimo («El autor», una fuente externa o un
//     curador con su nombre real) no lleva nombre real: así nunca se expone
//     en los datos estructurados un nombre ajeno al texto.
// El panel no puede rellenar estos campos solo, así que la compilación
// rechaza combinaciones incoherentes.
const CURADOR_PRINCIPAL = 'Don Alejandro';
const NOMBRE_REAL_PRINCIPAL = 'Alejandro Morales Loaiza';

type Firma = { curador: string; es_seudonimo: boolean; nombre_real?: string };

function revisarFirma(data: Firma, ctx: z.RefinementCtx) {
	if (data.curador === CURADOR_PRINCIPAL) {
		if (!data.es_seudonimo) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['es_seudonimo'],
				message: `«${CURADOR_PRINCIPAL}» es un seudónimo: es_seudonimo debe ser true.`,
			});
		}
		if (data.nombre_real !== NOMBRE_REAL_PRINCIPAL) {
			ctx.addIssue({
				code: z.ZodIssueCode.custom,
				path: ['nombre_real'],
				message: `Con curador «${CURADOR_PRINCIPAL}», nombre_real debe ser exactamente «${NOMBRE_REAL_PRINCIPAL}».`,
			});
		}
	} else if (!data.es_seudonimo && data.nombre_real) {
		ctx.addIssue({
			code: z.ZodIssueCode.custom,
			path: ['nombre_real'],
			message: `La firma «${data.curador}» no es un seudónimo: deja nombre_real vacío.`,
		});
	}
}

// Los slugs válidos de la taxonomía salen del Vocabulario
// (src/data/vocabulario/*.json), que carga y valida src/utils/taxonomia.ts.
// Los selectores del panel leen los mismos archivos: no hay listas que
// sincronizar a mano.
const sinRepetidos = (lista: string[]) => new Set(lista).size === lista.length;

const fabulas = defineCollection({
	loader: glob({ base: './src/content/fabulas', pattern: '**/*.md' }),
	schema: ({ image }) =>
		z.object({
			// --- Identidad de la fábula ---
			titulo: z.string(),
			resumen: z.string().optional(),
			fecha: z.coerce.date(),
			fecha_actualizada: optionalDate,
			ilustracion: z.optional(image()),
			foco: optionalFoco,
			// Crédito de autoría de la ilustración. Opcional: solo aparece en la
			// línea de metadatos de la ficha cuando se rellena. Las ilustraciones
			// propias del proyecto suelen ir sin crédito externo.
			credito_ilustracion: optionalString,
			spotify_url: z.string().url().optional(),
			borrador: z.boolean().default(false),

			// Moraleja destacada (opcional). Cuando se rellena, la ficha la
			// presenta en una caja con filete oro tras el cuerpo. Si se omite, la
			// moraleja vive dentro del cuerpo Markdown como hasta ahora (no hay
			// regresión: la caja simplemente no se pinta).
			moraleja: optionalString,

			// --- Taxonomía ---
			// personajes: opcional. Lista cerrada. Humano genérico = implícito.
			// temas:      al menos uno obligatorio. Lista cerrada.
			// forma:      obligatorio. 'verso' o 'prosa'.
			// tradicion:  opcional. Tradición fabulística de origen.
			// Slugs del Vocabulario (src/data/vocabulario/*.json): un valor que no
			// existe o que se repite en la misma fábula rompe la compilación.
			personajes: z.array(z.enum(PERSONAJES)).default([]).refine(sinRepetidos, {
				message: 'Hay un personaje repetido.',
			}),
			temas: z.array(z.enum(TEMAS)).min(1).refine(sinRepetidos, { message: 'Hay un tema repetido.' }),
			forma: z.enum(FORMAS),
			tradicion: z.preprocess(emptyToUndefined, z.enum(TRADICIONES).optional()),

			// --- Autor (referencia a la colección `autores`) ---
			// Los datos biográficos (nacionalidad, fechas, siglo) viven en el
			// archivo del autor referenciado, no se duplican en cada fábula.
			autor: reference('autores'),

			// --- Curador (quien publica en el blog; puede usar seudónimo) ---
			curador: z.string(),
			es_seudonimo: z.boolean().default(false),
			nombre_real: optionalString,

			// --- Traducción (opcional) ---
			// Cuando `traduccion: true`, la ficha se presenta como traducción:
			// la nota y el crédito de cierre acreditan a un traductor en lugar
			// del curador. `traductor` es una referencia opcional a `autores`
			// (un colaborador con ficha y slug); si se omite, el crédito cae al
			// string `curador`. Preprocesado emptyToUndefined: Decap escribe ""
			// en relaciones vacías (mismo patrón que `fabula_referida`).
			traduccion: z.boolean().default(false),
			traductor: z.preprocess(emptyToUndefined, reference('autores').optional()),

			// --- Extra ---
			nota_curador: z.string().optional(),
		}).superRefine(revisarFirma),
});

// Colección de entradas: bitácora del blog (anuncios, hitos, biografías de
// colaboradores) y correspondencia (cartas del público con réplica del curador).
// El campo `tipo` discrimina entre ambos formatos. Las cartas se diferencian
// en plantilla mediante un componente <CartaHeader> que se renderiza solo
// cuando tipo='correspondencia'.
const entradas = defineCollection({
	loader: glob({ base: './src/content/entradas', pattern: '**/*.{md,mdx}' }),
	schema: ({ image }) =>
		z.object({
			titulo: z.string(),
			fecha: z.coerce.date(),
			resumen: z.string().optional(),
			ilustracion: z.optional(image()),
			foco: optionalFoco,
			borrador: z.boolean().default(false),

			curador: z.string(),
			es_seudonimo: z.boolean().default(false),
			nombre_real: optionalString,

			// --- Discriminador de formato ---
			// 'bitacora':       entrada editorial regular (anuncios, hitos, bios).
			// 'correspondencia': carta de un lector con réplica del curador.
			tipo: z.enum(['bitacora', 'correspondencia']).default('bitacora'),

			// --- Campos exclusivos de correspondencia ---
			// `remitente`: nombre publicable del autor de la carta. Para cartas
			//   anónimas se publica como 'Un lector'. Obligatorio si
			//   tipo='correspondencia' (validado abajo en .refine()).
			// `fabula_referida`: opcional. Si la carta discute una fábula concreta,
			//   se enlaza desde el encabezado.
			remitente: optionalString,
			fabula_referida: z.preprocess(
				emptyToUndefined,
				reference('fabulas').optional(),
			),
		}).refine(
			(data) =>
				data.tipo !== 'correspondencia' ||
				(typeof data.remitente === 'string' && data.remitente.length > 0),
			{
				message:
					"Las entradas con tipo='correspondencia' requieren `remitente`. Usa 'Un lector' para cartas anónimas.",
				path: ['remitente'],
			},
		)
		.superRefine(revisarFirma),
});

// Colección de autores: una entrada por autor (clásico o colaborador).
// El "match" entre una fábula y un autor se resuelve por la referencia
// `autor: reference('autores')` del schema de fábulas: el slug del archivo
// del autor (su `id`) es la clave canónica. El campo `nombre` es solo para
// presentación; renombrar un autor no rompe los vínculos.
// El cuerpo Markdown del archivo es la bio/reseña del autor.
const autores = defineCollection({
	loader: glob({ base: './src/content/autores', pattern: '**/*.{md,mdx}' }),
	schema: ({ image }) =>
		z.object({
			nombre: z.string(),
			tipo: z.enum(['clasico', 'colaborador']),
			imagen: z.optional(image()),
			foco: optionalFoco,

			// Glosa: síntesis de una sola frase que se muestra bajo el nombre en
			// la rejilla de /autores (Fase 4). Opcional: si falta, la ficha del
			// listado simplemente no la pinta (degradación elegante).
			glosa: optionalString,

			nacionalidad: optionalString,
			nacimiento: optionalInt,
			muerte: optionalInt,
			siglo: optionalString,

			nombre_real: optionalString,
			github_username: optionalString,
			enlaces: z
				.array(z.object({ etiqueta: z.string(), url: z.string().url() }))
				.optional(),

			// --- Campos canónicos para JSON-LD (Person, schema.org) ---
			// No expuestos en Decap por ahora: solo aplican a autores
			// clásicos y se editan a mano vía Git. Si más adelante hay
			// colaboradores con Wikipedia entry, se exponen en config.yml.
			descripcion: optionalString,
			sameAs: z.array(z.string().url()).optional(),
			lugar_nacimiento: optionalString,
			lugar_muerte: optionalString,
		}),
});

// Colección `destacado`: singleton de configuración curatorial.
// Un único archivo (src/content/destacado/actual.md) describe qué se muestra
// en el slot destacado de la home. Polimórfico: el destacado puede ser una
// fábula, una entrada (bitácora o correspondencia) o un autor.
//
// La validación "el elemento referido tiene imagen" NO se hace aquí (Zod no
// hace cross-collection lookups). Se valida en src/pages/index.astro al
// resolver la referencia; si el target no tiene imagen, el build falla con
// mensaje explícito.
const destacado = defineCollection({
	loader: glob({ base: './src/content/destacado', pattern: '*.md' }),
	schema: z
		.object({
			activo: z.boolean().default(true),
			cintillo: z.string(),
			// Rotación semanal automática ("La fábula de la semana"). Cuando es
			// true, la home ignora `tipo`/`*_referida` y elige de forma determinista
			// una fábula ilustrada según la semana en curso (ver
			// src/utils/fabulaSemanal.ts). El cambio efectivo lo dispara el rebuild
			// semanal (.github/workflows/fabula-semanal.yml). Para fijar algo a mano
			// (un autor, una entrada, una fábula concreta), ponlo en false y usa
			// `tipo` + la referencia correspondiente.
			rotacion_semanal: z.boolean().default(false),
			tipo: z.enum(['fabula', 'entrada', 'autor']),
			fabula_referida: z.preprocess(
				emptyToUndefined,
				reference('fabulas').optional(),
			),
			entrada_referida: z.preprocess(
				emptyToUndefined,
				reference('entradas').optional(),
			),
			autor_referido: z.preprocess(
				emptyToUndefined,
				reference('autores').optional(),
			),
		})
		.refine(
			(data) => {
				if (!data.activo) return true;
				// En modo rotación semanal el elemento lo elige el código, no una
				// referencia curada: no exigimos `*_referida`.
				if (data.rotacion_semanal) return true;
				if (data.tipo === 'fabula') return data.fabula_referida !== undefined;
				if (data.tipo === 'entrada') return data.entrada_referida !== undefined;
				if (data.tipo === 'autor') return data.autor_referido !== undefined;
				return false;
			},
			{
				message:
					'Cuando `activo: true`, debes seleccionar el elemento referido del tipo correspondiente.',
				path: ['tipo'],
			},
		),
});

// Colección `paginas`: textos fijos de las páginas del sitio (singletons).
// Un archivo .md por página. `titulo` y `subtitulo` son opcionales porque no
// todas las páginas usan ambos (la home solo tiene subtítulo; su título es
// SITE_TITLE). El cuerpo Markdown se usa solo en las páginas con contenido
// editable (correspondencia, sobre, colaborar). Files-collection equivalente
// en public/admin/config.yml.
const paginas = defineCollection({
	loader: glob({ base: './src/content/paginas', pattern: '*.md' }),
	schema: z.object({
		titulo: optionalString,
		subtitulo: optionalString,
	}),
});

export const collections = { fabulas, entradas, autores, destacado, paginas };