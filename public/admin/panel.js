// Personalizaciones del panel Decap de El Fabulario.
// Se carga después de decap-cms.js, que expone CMS, h y createClass.
(function () {
  'use strict';

  // ── Traductor: selector visible solo si «Es una traducción» está marcada ─
  // Decap no muestra u oculta campos según otro campo. Este control envuelve
  // el selector de relación estándar y sigue la casilla `traduccion` de la
  // misma fábula: si está desmarcada, oculta el campo entero (etiqueta
  // incluida) y vacía `traductor`. No añade campos al archivo.
  var relacion = CMS.getWidget('relation');

  // El control de relación de Decap solo se repinta cuando cambian ciertas
  // props; si sus opciones iniciales llegan de la caché (porque el campo Autor
  // ya consultó la misma colección), no muestra el nombre del traductor ya
  // guardado. Esta subclase se repinta siempre, que es barato.
  class RelacionTraductor extends relacion.control {
    shouldComponentUpdate() {
      return true;
    }
  }

  // Decap solo repinta un control cuando cambia su propio valor: un cambio en
  // la casilla `traduccion` no llega a este. Por eso el estado inicial se lee
  // de la entrada y después se observa el interruptor de la casilla
  // (<button role="switch" id="traduccion-field-N" aria-checked>).
  function interruptor() {
    return document.querySelector('button[role="switch"][id^="traduccion-field-"]');
  }

  var TraductorControl = createClass({
    getInitialState: function () {
      return { activo: this.props.entry && this.props.entry.getIn(['data', 'traduccion']) === true };
    },
    componentDidMount: function () {
      var self = this;
      this.observador = new MutationObserver(function () {
        self.leer();
      });
      // El interruptor puede montarse después que este control.
      var intentos = 0;
      (function enganchar() {
        var sw = interruptor();
        if (sw) {
          self.observador.observe(sw, { attributes: true, attributeFilter: ['aria-checked'] });
          self.leer();
        } else if (intentos++ < 50) {
          self.reintento = setTimeout(enganchar, 100);
        }
      })();
      this.ocultar();
    },
    componentWillUnmount: function () {
      if (this.observador) this.observador.disconnect();
      clearTimeout(this.reintento);
    },
    componentDidUpdate: function () {
      this.ocultar();
    },
    leer: function () {
      var sw = interruptor();
      if (!sw) return;
      var activo = sw.getAttribute('aria-checked') === 'true';
      if (activo !== this.state.activo) this.setState({ activo: activo });
      // Al desmarcar la casilla se vacía el traductor.
      if (!activo && this.props.value) this.props.onChange('');
    },
    // Oculta o muestra el contenedor del campo (etiqueta, control y ayuda):
    // el primer antepasado que contiene la etiqueta del campo.
    ocultar: function () {
      var nodo = this.raiz;
      while (nodo && nodo.parentElement && !nodo.querySelector('label')) nodo = nodo.parentElement;
      if (nodo && nodo !== document.body) nodo.style.display = this.state.activo ? '' : 'none';
    },
    render: function () {
      var self = this;
      return h(
        'div',
        { ref: function (el) { self.raiz = el; } },
        this.state.activo ? h(RelacionTraductor, this.props) : null
      );
    },
  });

  CMS.registerWidget('traductor', TraductorControl, relacion.preview);
})();

// ── Vista previa ────────────────────────────────────────────────────────────
// La vista previa no imita el diseño: carga la página REAL del sitio (la de la
// propia pieza si ya está publicada; si no, una de referencia) dentro de un
// marco del ancho del dispositivo elegido, y sustituye en ella los textos, la
// ilustración y el foco por lo que hay en el formulario. Así hereda los
// estilos, las fuentes y los saltos de diseño del sitio sin copiarlos, y sigue
// al día cuando cambia el diseño. Si cambian las clases de las plantillas
// (src/layouts/Fabula.astro, src/layouts/Autor.astro,
// src/pages/entradas/[...slug].astro, HeroInmersivo…), hay que ajustar los
// selectores de abajo.
(function () {
  'use strict';

  var ORIGEN = window.location.origin;

  var DISPOSITIVOS = [
    { id: 'escritorio', nombre: 'Escritorio', ancho: 1440, alto: 900 },
    { id: 'tableta', nombre: 'Tableta', ancho: 820, alto: 1180 },
    { id: 'movil', nombre: 'Móvil', ancho: 390, alto: 844 },
  ];

  // Foco por defecto cuando el campo está vacío (HeroInmersivo.astro y
  // FOCO_RETRATO en src/consts.ts).
  var FOCO_POR_DEFECTO = { fabulas: 8, entradas: 8, autores: 15 };

  // Páginas de referencia para piezas aún no publicadas. Si alguna dejara de
  // existir, se toma la primera ficha del listado.
  var REFERENCIA = {
    fabulas: { pagina: '/fabulas/el-jilguero-y-el-cisne/', listado: '/fabulas/' },
    entradas: { pagina: '/entradas/por-que-samaniego-dice-la-aguila-y-no-el-aguila/', listado: '/entradas/' },
    autores: { pagina: '/autores/rafael-pombo/', listado: '/autores/' },
  };

  // Mismo cálculo que tiempoLecturaMin() en src/utils/lectura.ts.
  var PALABRAS_POR_MINUTO = 180;

  // ── Utilidades ──────────────────────────────────────────────────────────
  var cachePaginas = {};

  function traerPagina(ruta) {
    if (!cachePaginas[ruta]) {
      cachePaginas[ruta] = fetch(ORIGEN + ruta, { credentials: 'same-origin' }).then(function (r) {
        if (!r.ok) throw new Error(r.status + ' ' + ruta);
        return r.text();
      });
      cachePaginas[ruta].catch(function () {
        delete cachePaginas[ruta];
      });
    }
    return cachePaginas[ruta];
  }

  function primeraFicha(coleccion) {
    var listado = REFERENCIA[coleccion].listado;
    return traerPagina(listado).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var patron = new RegExp('^' + listado + '[^/]+/$');
      var enlaces = doc.querySelectorAll('a[href]');
      for (var i = 0; i < enlaces.length; i++) {
        var href = enlaces[i].getAttribute('href');
        if (patron.test(href)) return traerPagina(href);
      }
      throw new Error('Sin fichas en ' + listado);
    });
  }

  // Página propia → página de referencia → primera ficha del listado.
  function traerPlantilla(coleccion, slug) {
    var propia = slug ? traerPagina('/' + coleccion + '/' + slug + '/') : Promise.reject();
    return propia
      .catch(function () {
        return traerPagina(REFERENCIA[coleccion].pagina);
      })
      .catch(function () {
        return primeraFicha(coleccion);
      });
  }

  // Deja la página lista para pintarse en un marco: sin scripts (no queremos
  // que registre el service worker ni abra el buscador), con <base> para las
  // rutas relativas y sin el botón de editar ni la tarjeta para compartir.
  function prepararDocumento(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script, noscript, link[rel="manifest"], link[rel="preload"][as="script"]').forEach(function (n) {
      n.remove();
    });
    var base = doc.createElement('base');
    base.href = ORIGEN + '/';
    base.target = '_blank';
    doc.head.insertBefore(base, doc.head.firstChild);
    var estilo = doc.createElement('style');
    estilo.textContent = '.icono-editar{display:none!important}';
    doc.head.appendChild(estilo);
    return '<!doctype html>' + doc.documentElement.outerHTML;
  }

  function escapar(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Markdown mínimo con las mismas reglas que el sitio para versos y notas:
  // salto de línea = <br> (remark-breaks / marked con breaks), línea en blanco
  // = bloque nuevo, encabezados, citas, listas, ***moraleja***, negrita,
  // cursiva y enlaces.
  function enLinea(s) {
    return escapar(s)
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>')
      .replace(/\*\*\*([^*]+)\*\*\*/g, '<em><strong>$1</strong></em>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\n]+)\*/g, '$1<em>$2</em>')
      .replace(/(^|[^_\w])_([^_\n]+)_/g, '$1<em>$2</em>');
  }

  function markdown(texto) {
    if (!texto) return '';
    var bloques = String(texto).replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/);
    return bloques
      .map(function (b) {
        var lineas = b.split('\n');
        var h = /^(#{1,6})\s+(.*)$/.exec(b.trim());
        if (h && lineas.length === 1) return '<h' + h[1].length + '>' + enLinea(h[2]) + '</h' + h[1].length + '>';
        if (lineas.every(function (l) { return /^\s*>/.test(l); })) {
          return '<blockquote>' + markdown(lineas.map(function (l) { return l.replace(/^\s*>\s?/, ''); }).join('\n')) + '</blockquote>';
        }
        if (lineas.every(function (l) { return /^\s*[-*+]\s+/.test(l); })) {
          return '<ul>' + lineas.map(function (l) { return '<li>' + enLinea(l.replace(/^\s*[-*+]\s+/, '')) + '</li>'; }).join('') + '</ul>';
        }
        var num = /^\s*(\d+)[.)]\s+/.exec(lineas[0]);
        if (num && lineas.every(function (l) { return /^\s*\d+[.)]\s+/.test(l); })) {
          // El glosario numera una entrada por bloque: se conserva el número.
          return '<ol start="' + num[1] + '">' + lineas.map(function (l) { return '<li>' + enLinea(l.replace(/^\s*\d+[.)]\s+/, '')) + '</li>'; }).join('') + '</ol>';
        }
        return '<p>' + lineas.map(enLinea).join('<br>\n') + '</p>';
      })
      .join('\n');
  }

  // Igual que FormattedDate.astro.
  function fechaLarga(valor) {
    if (!valor) return '';
    var d = valor instanceof Date ? valor : new Date(String(valor).slice(0, 10) + 'T00:00:00Z');
    if (isNaN(d)) return '';
    return d.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  }

  function minutosLectura(body) {
    if (!body) return 1;
    var palabras = String(body).trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(palabras / PALABRAS_POR_MINUTO));
  }

  // Nombres visibles de personajes, temas, formas y tradiciones, leídos de la
  // colección Vocabulario (src/data/vocabulario/*.json).
  var vocabulario = null;

  function cargarVocabulario(props) {
    if (!vocabulario) {
      vocabulario = Promise.all(
        ['personajes', 'temas', 'formas', 'tradiciones'].map(function (archivo) {
          return props.getCollection('vocabulario', archivo).then(
            function (e) {
              var d = e && e.get ? e.get('data') : e && e.data;
              d = d && d.toJS ? d.toJS() : d;
              var mapa = {};
              ((d && d.valores) || []).forEach(function (v) { mapa[v.slug] = v.nombre; });
              return mapa;
            },
            function () { return {}; }
          );
        })
      ).then(function (r) {
        return { personajes: r[0], temas: r[1], forma: r[2], tradicion: r[3] };
      });
    }
    return vocabulario;
  }

  // Sin vocabulario cargado, el slug con mayúscula inicial.
  function nombreDe(mapa, slug) {
    if (!slug) return '';
    if (mapa && mapa[slug]) return mapa[slug];
    var t = String(slug).replace(/-/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  // Datos de la ficha elegida en un campo de relación: Decap los guarda en
  // fieldsMetaData al elegirla o al abrir la pieza.
  function datosRelacion(props, campo, coleccion, slug) {
    if (!slug || !props.fieldsMetaData) return null;
    var d = props.fieldsMetaData.getIn([campo, coleccion, slug]);
    return d && d.toJS ? d.toJS() : d || null;
  }

  function urlImagen(props, ruta) {
    if (!ruta) return '';
    var a = props.getAsset(ruta);
    return a ? String(a.url || a.toString() || '') : '';
  }

  // Crea un elemento con los atributos data-astro-cid-* de otro, para que le
  // apliquen los estilos con ámbito de su componente.
  function crearComo(doc, tag, clase, modelo) {
    var el = doc.createElement(tag);
    if (clase) el.className = clase;
    if (modelo) {
      Array.prototype.forEach.call(modelo.attributes, function (at) {
        if (at.name.indexOf('data-astro-cid-') === 0) el.setAttribute(at.name, '');
      });
    }
    return el;
  }

  function texto(el, valor) {
    if (el) el.textContent = valor;
  }

  // Cambia la imagen de un <img> (quitando srcset para que no gane la
  // versión optimizada de la plantilla) y su encuadre vertical.
  function pintarImagen(img, url, foco) {
    if (!img) return;
    if (url) {
      if (img.getAttribute('data-vp-src') !== url) {
        img.removeAttribute('srcset');
        img.removeAttribute('sizes');
        img.src = url;
        img.setAttribute('data-vp-src', url);
      }
      img.style.visibility = '';
    } else {
      img.style.visibility = 'hidden';
    }
    if (foco !== null) img.style.objectPosition = '50% ' + foco + '%';
  }

  function focoDe(props, coleccion) {
    var f = props.entry.getIn(['data', 'foco']);
    return f === '' || f === null || f === undefined || isNaN(Number(f)) ? FOCO_POR_DEFECTO[coleccion] : Number(f);
  }

  // Fila de elementos separados por «·», como en .metadatos y .datos.
  function pintarFila(doc, contenedor, valores, claseSep) {
    if (!contenedor) return;
    contenedor.innerHTML = '';
    valores.forEach(function (v, i) {
      if (i > 0) {
        var sep = crearComo(doc, 'span', claseSep, contenedor);
        sep.setAttribute('aria-hidden', 'true');
        sep.textContent = '·';
        contenedor.appendChild(sep);
      }
      var s = crearComo(doc, 'span', '', contenedor);
      s.textContent = v;
      contenedor.appendChild(s);
    });
  }

  function epocaDe(a) {
    if (!a) return null;
    if (a.nacimiento && a.muerte) return a.nacimiento + ' — ' + a.muerte;
    if (a.siglo) return 'siglo ' + a.siglo;
    return null;
  }

  // ── Fábulas ─────────────────────────────────────────────────────────────
  function aplicarFabula(doc, props, vocab) {
    var d = props.entry.get('data').toJS();
    vocab = vocab || {};
    var autor = datosRelacion(props, 'autor', 'autores', d.autor);
    var traductor = datosRelacion(props, 'traductor', 'autores', d.traductor);
    var hrefAutor = '/autores/' + (d.autor || '') + '/';

    // ¿La plantilla es de este mismo autor? Entonces sus datos (retrato,
    // glosa, fechas) valen tal cual aunque Decap aún no haya cargado la ficha.
    var enlaceByline = doc.querySelector('.encabezado .byline a');
    var mismoAutor = enlaceByline && enlaceByline.getAttribute('href') === hrefAutor;
    var nombreAutor = (autor && autor.nombre) || (mismoAutor ? enlaceByline.textContent.trim() : d.autor || '');

    // 1 · Cabecera: ilustración y foco (el recorte cambia en vivo).
    var hero = doc.querySelector('main.fabula > .hero');
    var url = urlImagen(props, d.ilustracion);
    if (hero) {
      hero.style.display = url ? '' : 'none';
      pintarImagen(hero.querySelector('.hero-img img'), url, focoDe(props, 'fabulas'));
    }

    // 2 · Encabezado
    texto(doc.querySelector('.migas-actual'), d.titulo || '');
    var migas = doc.querySelectorAll('.migas a');
    if (migas[1]) texto(migas[1], nombreAutor);
    texto(doc.querySelector('.encabezado h1'), d.titulo || '');
    texto(doc.querySelector('.encabezado .byline a span') || enlaceByline, nombreAutor);
    var origen = d.tradicion ? nombreDe(vocab.tradicion, d.tradicion) : autor && autor.nacionalidad;
    pintarFila(
      doc,
      doc.querySelector('.encabezado .metadatos'),
      [
        origen,
        nombreDe(vocab.forma, d.forma),
        'Lectura ' + minutosLectura(d.body) + ' min',
        d.credito_ilustracion ? 'Ilustración de ' + d.credito_ilustracion : null,
      ].filter(Boolean),
      'metadatos-sep'
    );

    // 3 · Narración: solo se puede quitar; si la plantilla no la trae, no se inventa.
    var narracion = doc.querySelector('.narracion');
    if (narracion) narracion.style.display = d.spotify_url ? '' : 'none';

    // 4 · Texto
    var prosa = doc.querySelector('.articulo .prose');
    if (prosa) {
      prosa.classList.toggle('prose--verso', d.forma === 'verso');
      prosa.innerHTML = markdown(d.body);
    }

    var articulo = doc.querySelector('.articulo');
    var moraleja = doc.querySelector('.articulo .moraleja');
    if (d.moraleja && articulo) {
      if (!moraleja) {
        moraleja = crearComo(doc, 'div', 'moraleja', articulo);
        var ebM = crearComo(doc, 'p', 'eyebrow', articulo);
        ebM.textContent = 'Moraleja';
        moraleja.appendChild(ebM);
        moraleja.appendChild(crearComo(doc, 'p', 'moraleja-frase', articulo));
        prosa.after(moraleja);
      }
      texto(moraleja.querySelector('.moraleja-frase'), d.moraleja);
    } else if (moraleja) {
      moraleja.remove();
    }

    var notaTitulo = d.traduccion ? 'Nota del traductor' : 'Nota del curador';
    var nota = doc.querySelector('.articulo .nota-curador');
    if (d.nota_curador && articulo) {
      if (!nota) {
        nota = crearComo(doc, 'aside', 'nota-curador', articulo);
        nota.appendChild(crearComo(doc, 'p', 'eyebrow', articulo));
        nota.appendChild(crearComo(doc, 'div', 'nota-curador-cuerpo', articulo));
        (doc.querySelector('.articulo .moraleja') || prosa).after(nota);
      }
      nota.setAttribute('aria-label', notaTitulo);
      texto(nota.querySelector('.eyebrow'), notaTitulo);
      nota.querySelector('.nota-curador-cuerpo').innerHTML = markdown(d.nota_curador);
    } else if (nota) {
      nota.remove();
    }

    // Temas y personajes
    var grupos = [
      { rotulo: 'Temas', valores: (d.temas || []).map(function (t) { return nombreDe(vocab.temas, t); }) },
      { rotulo: 'Personajes', valores: (d.personajes || []).map(function (p) { return nombreDe(vocab.personajes, p); }) },
    ].filter(function (g) { return g.valores.length; });
    var clasif = doc.querySelector('.articulo .clasificacion');
    if (grupos.length && articulo) {
      if (!clasif) {
        clasif = crearComo(doc, 'div', 'clasificacion', articulo);
        var ancla = doc.querySelector('.articulo .nota-curador') || doc.querySelector('.articulo .moraleja') || prosa;
        ancla.after(clasif);
      }
      clasif.innerHTML = '';
      grupos.forEach(function (g) {
        var grupo = crearComo(doc, 'div', 'chips-grupo', clasif);
        var rot = crearComo(doc, 'span', 'chips-rotulo', clasif);
        rot.textContent = g.rotulo;
        var ul = crearComo(doc, 'ul', 'chips', clasif);
        g.valores.forEach(function (v) {
          var li = crearComo(doc, 'li', '', clasif);
          var a = crearComo(doc, 'a', 'chip', clasif);
          a.textContent = v;
          li.appendChild(a);
          ul.appendChild(li);
        });
        grupo.appendChild(rot);
        grupo.appendChild(ul);
        clasif.appendChild(grupo);
      });
    } else if (clasif) {
      clasif.remove();
    }

    // Ficha del autor (barra lateral): nombre y fechas; retrato y glosa
    // solo si son del mismo autor que la plantilla.
    var ficha = doc.querySelector('.ficha-autor');
    if (ficha) {
      ficha.style.display = d.autor ? '' : 'none';
      texto(ficha.querySelector('.ficha-autor-nombre'), nombreAutor);
      if (!mismoAutor) {
        var fechas = ficha.querySelector('.ficha-autor-fechas');
        if (fechas) texto(fechas, epocaDe(autor) || '');
        var marcoRetrato = ficha.querySelector('.ficha-autor-retrato');
        var urlRetrato = autor ? urlImagen(props, autor.imagen) : '';
        if (marcoRetrato) {
          marcoRetrato.style.display = urlRetrato ? '' : 'none';
          pintarImagen(marcoRetrato.querySelector('img'), urlRetrato, autor && autor.foco >= 0 ? autor.foco : 15);
        }
        var glosa = ficha.querySelector('.ficha-autor-glosa');
        if (glosa) {
          glosa.style.display = autor && autor.descripcion ? '' : 'none';
          if (autor && autor.descripcion) glosa.textContent = autor.descripcion;
        }
      }
    }

    // Cierre: crédito y fechas
    var curador = d.curador || '';
    var credito = doc.querySelector('.cierre .curaduria');
    if (credito) {
      if (d.traduccion) {
        var quien = d.traductor ? (traductor && traductor.nombre) || d.traductor : curador;
        credito.innerHTML = 'Esta fábula ha sido traducida al español por <strong>' + escapar(quien) + '</strong>.';
      } else {
        credito.innerHTML = 'Esta fábula la trae a El Fabulario <strong>' + escapar(curador) + '</strong>.';
      }
    }
    var fechasCierre = doc.querySelector('.cierre .meta-fechas');
    if (fechasCierre) {
      fechasCierre.textContent =
        'Publicada el ' + fechaLarga(d.fecha) + (d.fecha_actualizada ? ' · actualizada el ' + fechaLarga(d.fecha_actualizada) : '');
    }
  }

  // ── Entradas ────────────────────────────────────────────────────────────
  function aplicarEntrada(doc, props) {
    var d = props.entry.get('data').toJS();
    var articulo = doc.querySelector('article.entrada');
    var figura = doc.querySelector('article.entrada .hero-image');
    var url = urlImagen(props, d.ilustracion);
    if (figura) {
      figura.style.display = url ? '' : 'none';
      pintarImagen(figura.querySelector('img'), url, null);
    }
    texto(doc.querySelector('article.entrada .title h1'), d.titulo || '');
    texto(doc.querySelector('article.entrada .title .fecha'), fechaLarga(d.fecha));

    // Encabezado de carta: solo en correspondencia.
    var cabecera = doc.querySelector('article.entrada .title');
    var carta = doc.querySelector('.carta-attribution');
    if (d.tipo === 'correspondencia' && d.remitente && cabecera) {
      if (!carta) {
        carta = crearComo(doc, 'p', 'carta-attribution', cabecera);
        cabecera.appendChild(carta);
      }
      var fabula = datosRelacion(props, 'fabula_referida', 'fabulas', d.fabula_referida);
      carta.innerHTML =
        'Carta de <strong>' + escapar(d.remitente) + '</strong>' +
        (fabula && fabula.titulo ? ', sobre <a>«' + escapar(fabula.titulo) + '»</a>' : '');
    } else if (carta) {
      carta.remove();
    }

    var prosa = doc.querySelector('article.entrada .prose');
    if (prosa) prosa.innerHTML = markdown(d.body);

    var credito = doc.querySelector('article.entrada .curaduria');
    if (d.curador && articulo) {
      if (!credito) {
        credito = crearComo(doc, 'p', 'curaduria', articulo);
        articulo.appendChild(credito);
      }
      credito.innerHTML = 'Por <strong>' + escapar(d.curador) + '</strong>.';
    } else if (credito) {
      credito.remove();
    }
  }

  // ── Autores ─────────────────────────────────────────────────────────────
  function aplicarAutor(doc, props) {
    var d = props.entry.get('data').toJS();
    var retrato = doc.querySelector('.cabecera .retrato');
    var url = urlImagen(props, d.imagen);
    if (retrato) pintarImagen(retrato.querySelector('img'), url, focoDe(props, 'autores'));

    var rol = d.tipo === 'clasico' ? 'Fabulista' : 'Colaborador';
    texto(doc.querySelector('.identidad .eyebrow'), [rol, d.nacionalidad].filter(Boolean).join(' · '));
    texto(doc.querySelector('.identidad h1'), d.nombre || '');

    // Línea de vida: lugar_nacimiento y lugar_muerte no están en el panel
    // (se editan por Git); se toman de la ficha guardada si existen.
    var vida = doc.querySelector('.identidad .linea-vida');
    if (vida) {
      var nac = [d.lugar_nacimiento, d.nacimiento].filter(Boolean).join(', ');
      var mur = [d.lugar_muerte, d.muerte].filter(Boolean).join(', ');
      var linea = nac && mur ? nac + ' — ' + mur : nac || mur || (d.siglo ? 'Siglo ' + d.siglo : '');
      vida.textContent = linea;
      vida.style.display = linea ? '' : 'none';
    }

    var prosa = doc.querySelector('.semblanza .prose');
    if (prosa) prosa.innerHTML = markdown(d.body);

    // Ficha lateral: Nacionalidad y Época (la Forma depende de sus fábulas).
    var epoca = d.nacimiento && d.muerte ? d.nacimiento + ' — ' + d.muerte : d.siglo ? 'Siglo ' + d.siglo : '';
    doc.querySelectorAll('.ficha-pares .ficha-par').forEach(function (par) {
      var dt = par.querySelector('dt');
      var dd = par.querySelector('dd');
      if (!dt || !dd) return;
      var valor = dt.textContent === 'Nacionalidad' ? d.nacionalidad : dt.textContent === 'Época' ? epoca : undefined;
      if (valor === undefined) return;
      dd.textContent = valor || '';
      par.style.display = valor ? '' : 'none';
    });
  }

  var APLICAR = { fabulas: aplicarFabula, entradas: aplicarEntrada, autores: aplicarAutor };

  // ── Componente ──────────────────────────────────────────────────────────
  var preferencias = { dispositivo: 'escritorio' };

  var estilos = {
    barra: {
      position: 'sticky', top: 0, zIndex: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px',
      padding: '8px 64px 8px 10px', background: '#f5f5f7', borderBottom: '1px solid #dfdfe3',
      font: '13px/1.2 system-ui, -apple-system, Segoe UI, sans-serif', color: '#313d3e',
    },
    boton: function (activo) {
      return {
        padding: '6px 10px', borderRadius: '5px', cursor: 'pointer', font: 'inherit',
        border: '1px solid ' + (activo ? '#3a69c7' : '#dfdfe3'),
        background: activo ? '#e8f0fe' : '#fff', color: activo ? '#3a69c7' : '#313d3e',
      };
    },
    nota: { marginLeft: 'auto', color: '#798291' },
    lienzo: { padding: '12px', background: '#e3e5ea', minHeight: '100vh', boxSizing: 'border-box' },
    aviso: { padding: '24px', font: '14px/1.5 system-ui, sans-serif', color: '#798291' },
  };

  function crearVistaPrevia(coleccion) {
    return createClass({
      getInitialState: function () {
        return {
          dispositivo: preferencias.dispositivo,
          html: null,
          error: null,
          anchoDisponible: 0,
        };
      },

      componentDidMount: function () {
        var self = this;
        var slug = this.props.entry.get('newRecord') ? null : this.props.entry.get('slug');
        if (coleccion === 'fabulas') {
          cargarVocabulario(this.props).then(function (v) { self.setState({ vocab: v }); });
        }
        traerPlantilla(coleccion, slug).then(
          function (html) { self.setState({ html: html }); },
          function () { self.setState({ error: 'No se pudo cargar una página del sitio para la vista previa.' }); }
        );
        this.medir = function () {
          if (self.lienzo) self.setState({ anchoDisponible: self.lienzo.clientWidth - 24 });
        };
        var win = this.lienzo && this.lienzo.ownerDocument.defaultView;
        if (win) win.addEventListener('resize', this.medir);
        this.medir();
      },

      componentWillUnmount: function () {
        var win = this.lienzo && this.lienzo.ownerDocument.defaultView;
        if (win) win.removeEventListener('resize', this.medir);
      },

      componentDidUpdate: function (prevProps, prevState) {
        if (!this.state.html) return;
        if (prevState.html !== this.state.html) {
          this.cargarMarco();
        } else {
          this.pintar();
        }
      },

      cargarMarco: function () {
        var marco = this.marco;
        if (!marco) return;
        var self = this;
        marco.onload = function () { self.pintar(); };
        marco.srcdoc = prepararDocumento(this.state.html);
      },

      pintar: function () {
        var doc = this.marco && this.marco.contentDocument;
        if (!doc || !doc.body || !doc.querySelector('main')) return;
        try {
          APLICAR[coleccion](doc, this.props, this.state.vocab);
        } catch (e) {
          console.error('Vista previa:', e);
        }
      },

      elegir: function (cambios) {
        Object.assign(preferencias, cambios);
        this.setState(cambios);
      },

      render: function () {
        var self = this;
        var disp = DISPOSITIVOS.filter(function (x) { return x.id === self.state.dispositivo; })[0];
        var escala = this.state.anchoDisponible ? Math.min(1, this.state.anchoDisponible / disp.ancho) : 1;

        var barra = h(
          'div',
          { style: estilos.barra },
          DISPOSITIVOS.map(function (x) {
            return h('button', {
              key: x.id, type: 'button', style: estilos.boton(x.id === disp.id),
              onClick: function () { self.elegir({ dispositivo: x.id }); },
            }, x.nombre);
          }),
          h('span', { style: estilos.nota }, disp.ancho + ' × ' + disp.alto + (escala < 1 ? ' · ' + Math.round(escala * 100) + ' %' : ''))
        );

        var contenido;
        if (this.state.error) {
          contenido = h('p', { style: estilos.aviso }, this.state.error);
        } else if (!this.state.html) {
          contenido = h('p', { style: estilos.aviso }, 'Cargando la vista previa…');
        } else {
          contenido = h(
            'div',
            { style: { width: disp.ancho * escala + 'px', height: disp.alto * escala + 'px', margin: '0 auto', overflow: 'hidden', boxShadow: '0 2px 12px rgba(0,0,0,.18)', borderRadius: disp.id === 'escritorio' ? '4px' : '18px' } },
            h('iframe', {
              ref: function (el) { self.marco = el; },
              title: 'Vista previa',
              style: { width: disp.ancho + 'px', height: disp.alto + 'px', border: 0, transform: 'scale(' + escala + ')', transformOrigin: '0 0', background: '#f4ecd8' },
            })
          );
        }

        return h('div', null, barra, h('div', { ref: function (el) { self.lienzo = el; }, style: estilos.lienzo }, contenido));
      },
    });
  }

  ['fabulas', 'entradas', 'autores'].forEach(function (c) {
    CMS.registerPreviewTemplate(c, crearVistaPrevia(c));
  });
})();
