// @ts-check
import sitemap from '@astrojs/sitemap';
import { fechasPorRuta } from './scripts/sitemap-lastmod.mjs';
import { defineConfig } from 'astro/config';
import pagefind from 'astro-pagefind';
import rehypeExternalLinks from 'rehype-external-links';
import remarkBreaks from 'remark-breaks';
// https://astro.build/config
// <lastmod> del sitemap: fecha_actualizada (o fecha) de cada ficha.
const LASTMOD = fechasPorRuta([
	['./src/content/fabulas', '/fabulas'],
	['./src/content/entradas', '/entradas'],
]);

export default defineConfig({
	site: 'https://elfabulario.com',
	markdown: {
		remarkPlugins: [remarkBreaks],
		// Los enlaces externos del Markdown (fabulas, entradas, paginas) abren en
		// pestana nueva con rel de seguridad. Reemplaza el target="_blank" que
		// antes vivia hardcodeado en las plantillas de sobre/colaborar.
		rehypePlugins: [
			[
				rehypeExternalLinks,
				{ target: '_blank', rel: ['noopener', 'noreferrer'] },
			],
		],
	},
	integrations: [
		sitemap({
			// /buscar/ es una SERP (resultados de búsqueda), no contenido
			// indexable. Se excluye del sitemap para evitar que Google la
			// rastree como página de contenido.
			filter: (page) => !page.endsWith('/buscar/'),
			serialize(item) {
				const ruta = decodeURI(new URL(item.url).pathname);
				const lastmod = LASTMOD.get(ruta);
				return lastmod ? { ...item, lastmod } : item;
			},
			i18n: {
				defaultLocale: 'es',
				locales: { es: 'es-ES' },
			},
		}),
		pagefind(),
	],
});