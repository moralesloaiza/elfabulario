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
