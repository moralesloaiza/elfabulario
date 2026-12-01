// Títulos y descripciones para buscadores (<title> y meta description).
//
// Funciones puras, sin imports de Astro. Patrón de búsqueda real: «[título]
// fábula» o «[título] de [autor]», así que el <title> de cada ficha lleva la
// palabra «fábula» y el autor. La marca se sacrifica antes que el autor cuando
// el título se haría demasiado largo para la página de resultados.

const MARCA = 'El Fabulario';

// Longitud a partir de la cual Google suele cortar el <title> (~60 caracteres).
const TITULO_MAX = 60;

// Id de la ficha de autor que agrupa las fábulas de autoría desconocida.
const ID_ANONIMO = 'anonimo';

function conMarca(base: string): string {
	const completo = `${base} · ${MARCA}`;
	return completo.length > TITULO_MAX ? base : completo;
}

/**
 * «[Título], fábula de [Autor] · El Fabulario». Anónimas: «[Título], fábula anónima».
 * Si el título ya dice «fábula» (p. ej., «Fábula del rabipelado»), no se repite.
 */
export function tituloFabula(titulo: string, autorId: string, autorNombre: string): string {
	const yaDiceFabula = /f[áa]bula/i.test(titulo);
	if (autorId === ID_ANONIMO || !autorNombre) {
		return conMarca(yaDiceFabula ? `${titulo}, anónima` : `${titulo}, fábula anónima`);
	}
	return conMarca(yaDiceFabula ? `${titulo}, de ${autorNombre}` : `${titulo}, fábula de ${autorNombre}`);
}

function cierraConPunto(s: string): string {
	const t = s.trim().replace(/\s+/g, ' ');
	return /[.!?…»"]$/.test(t) ? t : `${t}.`;
}

/**
 * Meta description de una fábula: «Fábula de [Autor].» + resumen y, si la
 * ficha tiene moraleja, la moraleja entre comillas. Se separa con punto (y no con dos
 * puntos) para no tener que pasar a minúscula la primera palabra del resumen.
 */
export function descripcionFabula(
	titulo: string,
	resumen: string | undefined,
	moraleja: string | undefined,
	autorId: string,
	autorNombre: string,
): string {
	const prefijo =
		autorId === ID_ANONIMO || !autorNombre ? 'Fábula anónima.' : `Fábula de ${autorNombre}.`;
	const partes = [prefijo, cierraConPunto(resumen ?? titulo)];
	if (moraleja) {
		// Entre comillas latinas, con el punto tras el cierre (RAE).
		const m = moraleja.trim().replace(/\s+/g, ' ').replace(/[.]$/, '');
		partes.push(`Moraleja: «${m}».`);
	}
	return partes.join(' ');
}

/** «Fábulas de [Autor] · El Fabulario». Sin fábulas (p. ej., solo traductor), solo el nombre. */
export function tituloAutor(autorId: string, nombre: string, numFabulas: number): string {
	if (numFabulas === 0) return `${nombre} · ${MARCA}`;
	if (autorId === ID_ANONIMO) return conMarca('Fábulas anónimas');
	return conMarca(`Fábulas de ${nombre}`);
}
