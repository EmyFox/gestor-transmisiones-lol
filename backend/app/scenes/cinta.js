/* OBS FOX · Cinta inferior configurable.
   Toma las frases de /api/hud (campo "cinta") y rellena la marquesina de la
   escena. Si no hay frases guardadas, se respeta el texto propio de la escena.
   Se incluye en todas las escenas para que el pie se edite desde el panel. */
(function () {
  "use strict";

  var SEPARADOR = "\u2014";

  function pintar(frases) {
    if (!frases || !frases.length) return;
    var caja = document.querySelector(".cinta > div");
    if (!caja) return;

    var limpio = [];
    for (var i = 0; i < frases.length; i++) {
      var texto = String(frases[i] || "").trim();
      if (texto) limpio.push(texto);
    }
    if (!limpio.length) return;

    caja.textContent = "";
    // Dos vueltas: la marquesina se desplaza -50% y el bucle es continuo.
    for (var vuelta = 0; vuelta < 2; vuelta++) {
      for (var j = 0; j < limpio.length; j++) {
        var span = document.createElement("span");
        span.textContent = limpio[j];
        span.setAttribute("data-sep", SEPARADOR);
        caja.appendChild(span);
      }
    }
  }

  function cargar() {
    fetch("/api/hud", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) { if (cfg) pintar(cfg.cinta); })
      .catch(function () { /* sin panel queda el texto propio de la escena */ });
  }

  cargar();
  setInterval(cargar, 20000);
})();
