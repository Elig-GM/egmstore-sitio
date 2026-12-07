// Pone los precios del momento (egmtech.cloud y MercadoLibre) sobre los que quedaron al armar el
// sitio, para que un cambio en Administración o en la publicación se vea sin publicar de nuevo.
// Si no responde, la página queda como se armó.
(async () => {
  const conf = window.PRECIOS;
  if (!conf) return;
  let datos;
  try {
    const r = await fetch(conf.url, { method: "POST", body: "{}", headers: { apikey: conf.clave, "Content-Type": "application/json" } });
    if (!r.ok) return;
    datos = await r.json();
  } catch {
    return;
  }
  const pesos = (n) => "$" + Math.round(n).toLocaleString("es-CO").replace(/,/g, ".");
  // Con descuento de MercadoLibre, el precio de antes va tachado al lado.
  const conAntes = (o) => (o.regular > o.price ? `<s>${pesos(o.regular)}</s> ` : "") + pesos(o.price);
  const fuera = (a, si) => {
    if (si) { a.target = "_blank"; a.rel = "noopener"; } else { a.removeAttribute("target"); a.removeAttribute("rel"); }
  };
  for (const el of document.querySelectorAll("[data-p][data-campo]")) {
    // «tienda:<id>»: un producto que solo se vende en MercadoLibre. Si su publicación no se ha
    // leído, queda el precio escrito a mano con el que se armó la página.
    const clave = el.dataset.p;
    const p = clave.startsWith("tienda:") ? datos?.tienda?.[clave.slice(7)] : datos?.[clave];
    if (!p || (clave.startsWith("tienda:") && !p.ml)) continue;
    const web = p.web?.price ? p.web : null;
    const ml = p.ml?.price ? p.ml : null;
    const principal = web ?? ml;
    switch (el.dataset.campo) {
      case "monto":
        el.innerHTML = principal ? conAntes(principal) : "Pago único";
        break;
      case "pronto":
      case "comprar": {
        if (!principal) { el.hidden = true; break; }
        let a = el;
        if (el.tagName !== "A") {
          a = document.createElement("a");
          a.className = el.closest(".caja-precio") ? "boton" : "boton boton-primario";
          a.dataset.p = el.dataset.p;
          a.dataset.campo = "comprar";
          el.replaceWith(a);
        }
        a.hidden = false;
        a.href = principal.url;
        fuera(a, !web);
        a.textContent = web ? ("conPrecio" in a.dataset ? `Comprar por ${pesos(web.price)}` : "Comprar") : "Comprar en MercadoLibre";
        break;
      }
      case "comprar-ml":
        el.hidden = !(web && ml);
        if (ml) { el.href = ml.url; el.innerHTML = `En MercadoLibre · ${conAntes(ml)}`; }
        break;
    }
  }
})();
