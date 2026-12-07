// Arma el sitio en sitio/ con los productos de egmtech.cloud y la carpeta estatico/.
// Uso: node construir.mjs   (sin dependencias; Netlify lo corre en cada publicación)
// Los productos se editan en egmtech.cloud/admin → Configuración → Tienda, y «Publicar» le pide a
// Netlify que arme el sitio de nuevo. Se leen con store_catalog(); si no responde, se usan los de
// productos.json (copia de respaldo, que también tiene los textos generales del sitio en «sitio»).
// Las imágenes subidas desde el panel se descargan a img/subidas/.
// Los precios también salen de egmtech.cloud: el de la página, el que pones en Administración; el de
// MercadoLibre, el que tiene la publicación (se lee cada hora). Se escriben en el HTML al armar y
// precios.js los vuelve a leer al abrir la página, así un cambio se ve sin publicar de nuevo. Si no
// responden, quedan «precio» y «enlaceCompra» del producto como precio de MercadoLibre.
import { readFileSync, writeFileSync, rmSync, mkdirSync, cpSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const raiz = dirname(fileURLToPath(import.meta.url));
const salida = join(raiz, "sitio");
const datos = JSON.parse(readFileSync(join(raiz, "productos.json"), "utf8"));
const { sitio } = datos;

// Llama una función de egmtech.cloud (Supabase) sin sesión; null si no responde.
async function egmtech(funcion, que) {
  if (!sitio.precios) return null;
  try {
    const r = await fetch(sitio.precios.url.replace(/[^/]+$/, funcion), {
      method: "POST", body: "{}", signal: AbortSignal.timeout(10000),
      headers: { apikey: sitio.precios.clave, "Content-Type": "application/json" },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) {
    console.warn(`Aviso: no se pudieron leer ${que} de egmtech.cloud (${e.message}); se usan los de productos.json.`);
    return null;
  }
}

// ---------- Productos ----------
const catalogo = await egmtech("store_catalog", "los productos");
if (Array.isArray(catalogo) && catalogo.length === 0) {
  console.error("No se pudo armar el sitio: en egmtech.cloud no hay productos visibles. Muestra al menos uno en Configuración → Tienda.");
  process.exit(1);
}
const productos = Array.isArray(catalogo) ? catalogo : datos.productos;
console.log(`Productos de ${Array.isArray(catalogo) ? "egmtech.cloud" : "productos.json"}: ${productos.map((p) => p.id).join(", ")}.`);

// Las imágenes subidas en el panel (https://…/storage/v1/object/public/tienda/…) se descargan y
// quedan en img/subidas/ con un nombre que no se repite.
const subidas = new Map();
const esSubida = (ruta) => typeof ruta === "string" && /^https:\/\//.test(ruta);
async function bajar(ruta) {
  if (!esSubida(ruta)) return ruta;
  if (!subidas.has(ruta)) {
    const ext = (ruta.match(/\.(png|jpe?g|webp)$/i)?.[1] ?? "png").toLowerCase();
    const nombre = `img/subidas/${createHash("sha256").update(ruta).digest("hex").slice(0, 16)}.${ext}`;
    try {
      // Solo del almacenamiento de egmtech.cloud, y solo imágenes de hasta 5 MB.
      const permitido = sitio.precios && new URL(ruta).origin === new URL(sitio.precios.url).origin
        && new URL(ruta).pathname.startsWith("/storage/v1/object/public/tienda/");
      if (!permitido) throw new Error("no es una imagen subida en egmtech.cloud");
      const r = await fetch(ruta, { signal: AbortSignal.timeout(30000), redirect: "error" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      if (!/^image\/(png|jpeg|webp)$/.test(r.headers.get("content-type") ?? "")) throw new Error("no es PNG, JPG ni WebP");
      if (Number(r.headers.get("content-length") ?? 0) > 5 * 1024 * 1024) throw new Error("pesa más de 5 MB");
      subidas.set(ruta, { nombre, contenido: Buffer.from(await r.arrayBuffer()) });
    } catch (e) {
      subidas.set(ruta, { nombre, error: e.message });
    }
  }
  return subidas.get(ruta).nombre;
}
for (const p of productos) {
  for (const campo of ["portada", "imagenBloque", "imagenRedes"])
    if (p[campo] != null) p[campo] = Array.isArray(p[campo]) ? await Promise.all(p[campo].map(bajar)) : await bajar(p[campo]);
  for (const c of p.capturas ?? []) c.img = await bajar(c.img);
}
const existe = (img) => [...subidas.values()].some((s) => s.nombre === img && s.contenido) || existsSync(join(raiz, "estatico", img));

// ---------- Validación: un error aquí detiene la publicación en vez de subir una página rota ----------
const errores = [];
const ids = new Set();
for (const p of productos) {
  const donde = `Producto «${p.nombre ?? p.id ?? "?"}»`;
  for (const campo of ["id", "nombre", "tema", "formato", "titular", "resumen", "lema", "puntos", "funciones", "portada", "capturas", "preguntas"])
    if (p[campo] == null || p[campo] === "") errores.push(`${donde}: falta «${campo}».`);
  if (p.id && !/^[a-z0-9-]+$/.test(p.id)) errores.push(`${donde}: el id solo puede tener minúsculas, números y guiones.`);
  if (ids.has(p.id)) errores.push(`${donde}: el id «${p.id}» está repetido.`);
  ids.add(p.id);
  if (!["azul", "amarillo"].includes(p.tema)) errores.push(`${donde}: «tema» debe ser "azul" o "amarillo".`);
  if (!["escritorio", "celular"].includes(p.formato)) errores.push(`${donde}: «formato» debe ser "escritorio" o "celular".`);
  if (p.precio != null && !(Number.isInteger(p.precio) && p.precio > 0)) errores.push(`${donde}: «precio» debe ser un número entero sin puntos (ej. 29800) o null.`);
  if (p.enlaceCompra != null && !/^https:\/\//.test(p.enlaceCompra)) errores.push(`${donde}: «enlaceCompra» debe empezar por https:// o ser null.`);
  // Los enlaces van en href: https:// o una dirección del mismo sitio, nunca javascript: ni otros.
  const enlaceOk = (u) => typeof u === "string" && (/^https:\/\//.test(u) || /^(#|[a-z0-9])[A-Za-z0-9/_.#?=&-]*$/.test(u));
  if (p.enlaceSecundario != null && !(enlaceOk(p.enlaceSecundario.url) && typeof p.enlaceSecundario.texto === "string"))
    errores.push(`${donde}: «enlaceSecundario.url» debe empezar por https:// o ser una página del sitio.`);
  if (p.manual != null && !enlaceOk(p.manual)) errores.push(`${donde}: «manual» debe empezar por https:// o ser una página del sitio.`);
  const imagenes = [p.portada, p.imagenBloque, p.imagenRedes, ...(p.capturas ?? []).map((c) => c.img)].flat().filter(Boolean);
  for (const img of imagenes) if (!existe(img)) errores.push(`${donde}: no existe la imagen ${img}.`);
}
for (const p of productos)
  if (p.producto != null && !["nexopos", "parking"].includes(p.producto)) errores.push(`Producto «${p.nombre}»: «producto» debe ser "nexopos", "parking" o no estar.`);
for (const [ruta, s] of subidas) if (s.error) errores.push(`No se pudo descargar ${ruta} (${s.error}).`);
if (errores.length) {
  console.error("No se pudo armar el sitio:\n- " + errores.join("\n- "));
  process.exit(1);
}

// ---------- Precios de egmtech.cloud ----------
const precios = await egmtech("precios_publicos", "los precios");
// Los que solo se venden en MercadoLibre, con «publicacionML», tienen su precio en tienda.<id>.
for (const p of productos) {
  p.clave = p.producto ?? (p.publicacionML ? `tienda:${p.id}` : null);
  const leido = p.producto ? precios?.[p.producto] : p.publicacionML ? precios?.tienda?.[p.id] : null;
  const aMano = p.enlaceCompra ? { price: p.precio, url: p.enlaceCompra } : null;
  p.web = leido?.web ?? null;
  p.ml = p.producto && leido ? leido.ml ?? null : leido?.ml ?? aMano;
}

// ---------- Utilidades ----------
const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pesos = (n) => "$" + n.toLocaleString("es-CO").replace(/,/g, ".");
const lista = (v) => (Array.isArray(v) ? v : [v]);
const url = (ruta = "") => `${sitio.dominio}/${ruta}`;
const iconos = {
  pago: '<rect x="3" y="6" width="18" height="13" rx="2"></rect><path d="M3 10h18M7 15h3"></path>',
  descarga: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"></path>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"></path>',
};
const icono = (n) => `<svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#8DB8EA" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconos[n] ?? ""}</svg>`;
// Precio y botones de compra. La compra en egmtech.cloud va primero cuando está activa; MercadoLibre
// queda al lado. Los data-campo los actualiza precios.js con los precios del momento.
const principal = (p) => p.web ?? p.ml;
// Con descuento de MercadoLibre, el precio de antes va tachado al lado.
const conAntes = (o) => (o.regular > o.price ? `<s>${pesos(o.regular)}</s> ` : "") + pesos(o.price);
const precioTexto = (p) => (principal(p)?.price ? conAntes(principal(p)) : "Pago único");
const textoComprar = (p, conPrecio) => (p.web ? (conPrecio ? `Comprar por ${pesos(p.web.price)}` : "Comprar") : "Comprar en MercadoLibre");
const enlace = (o) => (o === "web" ? "" : ' target="_blank" rel="noopener"');
function comprar(p, clase = "boton boton-primario", conPrecio = false) {
  const datos = p.clave ? ` data-p="${p.clave}"` : "";
  const fuera = !p.web && p.ml ? enlace("ml") : "";
  const uno = principal(p)
    ? `<a class="${clase}" href="${esc(principal(p).url)}"${fuera}${datos} data-campo="comprar"${conPrecio ? " data-con-precio" : ""}>${textoComprar(p, conPrecio)}</a>`
    : `<span class="pronto"${datos} data-campo="pronto">Muy pronto</span>`;
  const dos = p.clave ? `<a class="${clase.replace("boton-primario", "boton-borde")}" href="${esc(p.ml?.url ?? "#")}"${enlace("ml")}${datos} data-campo="comprar-ml"${p.web && p.ml ? "" : " hidden"}>En MercadoLibre${p.ml ? ` · ${conAntes(p.ml)}` : ""}</a>` : "";
  return uno + dos;
}
const precioHtml = (p) => `<span${p.clave ? ` data-p="${p.clave}" data-campo="monto"` : ""}>${precioTexto(p)}</span>`;
const imagenes = (p, clase, ancho) => lista(p).map((src, i) => `<img class="${clase}" src="${esc(src)}" alt="" width="${ancho}" loading="${i ? "lazy" : "eager"}">`).join("");

function pagina({ titulo, descripcion, ruta, imagen, palabras, cuerpo, ld, menu }) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
${palabras ? `<meta name="keywords" content="${esc(palabras)}">\n` : ""}<meta name="author" content="${esc(sitio.empresa)}">
<meta name="robots" content="index, follow">
<meta name="theme-color" content="#0F1B2D">
<link rel="canonical" href="${url(ruta)}">
<link rel="icon" href="favicon.ico" sizes="any">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(sitio.nombre)}">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">
<meta property="og:image" content="${url(imagen)}">
<meta property="og:url" content="${url(ruta)}">
<meta property="og:locale" content="es_CO">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(titulo)}">
<meta name="twitter:description" content="${esc(descripcion)}">
<meta name="twitter:image" content="${url(imagen)}">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="estilos.css">
${sitio.precios ? `<script>window.PRECIOS = ${JSON.stringify(sitio.precios)};</script>\n<script src="precios.js" defer></script>\n` : ""}</head>
<body>
<header class="menu">
  <div class="contenedor">
    <a class="logo" href="./"><span>E</span>${esc(sitio.nombre)}</a>
    <nav>${menu}</nav>
  </div>
</header>
<main>
${cuerpo}
</main>
<footer class="pie">
  <div class="contenedor">
    <p><strong>${esc(sitio.nombre)}</strong> · por ${esc(sitio.empresa)}</p>
    <p>${[`<a href="./">Inicio</a>`, ...productos.map((p) => `<a href="${p.id}.html">${esc(p.nombre)}</a>`), ...productos.filter((p) => p.manual).map((p) => `<a href="${esc(p.manual)}">Manual de ${esc(p.nombre)}</a>`)].join(" · ")}</p>
  </div>
</footer>
</body>
</html>
`;
}

const ldProducto = (p) => ({
  "@type": "SoftwareApplication",
  name: p.nombre,
  operatingSystem: p.sistema,
  applicationCategory: "BusinessApplication",
  description: p.descripcion,
  url: url(`${p.id}.html`),
  image: url(p.imagenRedes ?? lista(p.portada)[0]),
  author: { "@type": "Organization", name: sitio.empresa },
  ...(principal(p)?.price ? { offers: { "@type": "Offer", price: String(principal(p).price), priceCurrency: "COP", url: url(`${p.id}.html`) } } : {}),
});

// ---------- Inicio ----------
function inicio() {
  const escritorio = productos.find((p) => p.formato === "escritorio");
  const celular = productos.find((p) => p.formato === "celular");
  const combo = escritorio || celular
    ? `<div class="combo">${escritorio ? `<img class="pantalla" src="${esc(lista(escritorio.portada)[0])}" alt="${esc(escritorio.nombre)}" width="1100" height="619">` : ""}${celular ? `<img class="cel" src="${esc(lista(celular.portada).at(-1))}" alt="${esc(celular.nombre)}" width="540" height="1140">` : ""}</div>`
    : "";
  const bloques = productos.map((p, i) => `
  <section id="${p.id}" class="contenedor tema-${p.tema}" style="padding-bottom: 24px">
    <div class="bloque${i % 2 ? " invertido" : ""}">
      <div class="bloque-texto">
        <p class="etiqueta">${esc(p.categoria)} · ${esc(p.plataforma)}</p>
        <h3 class="titulo-3">${esc(p.nombre)}</h3>
        <p>${esc(p.lema)}</p>
        <ul class="puntos">${p.puntos.map((t, k) => `<li><b>${String(k + 1).padStart(2, "0")}</b>${esc(t)}</li>`).join("")}</ul>
        <p class="precio">${precioHtml(p)}<small>pago único</small></p>
        <div class="acciones">${comprar(p)}<a class="boton boton-borde" href="${p.id}.html">Ver detalles</a></div>
      </div>
      <div class="bloque-imagen ${p.formato}">${p.formato === "celular" ? imagenes(p.imagenBloque ?? p.portada, "cel", 540) : `<img src="${esc(lista(p.imagenBloque ?? p.portada)[0])}" alt="" width="1100" loading="lazy">`}</div>
    </div>
  </section>`).join("");
  const cuerpo = `
  <section class="portada">
    <div class="contenedor portada-dos">
      <div>
        <p class="etiqueta">${esc(sitio.etiqueta)}</p>
        <h1 class="titulo-1">${esc(sitio.titular)}</h1>
        <p class="entrada">${esc(sitio.resumen)}</p>
        <div class="acciones">${productos.map((p, i) => `<a class="boton ${i ? "boton-borde" : "boton-primario"}" href="#${p.id}">${esc(p.botonInicio ?? p.nombre)}</a>`).join("")}</div>
        <p class="sellos">${sitio.sellos.map(esc).join(" · ")}</p>
      </div>
      ${combo}
    </div>
  </section>
  <section class="contenedor" style="padding-top: clamp(56px, 8vw, 96px)">
    <h2 class="titulo-2">${productos.length === 1 ? "Nuestro producto" : "Nuestros productos"}</h2>
    <p class="sub">Cada uno hecho para un negocio concreto, con todo incluido desde el primer día.</p>
  </section>
  ${bloques}
  <section class="oscuro" style="margin-top: clamp(40px, 6vw, 72px)">
    <div class="contenedor seccion tres">
      ${sitio.porQue.map((r) => `<div>${icono(r.icono)}<h3>${esc(r.titulo)}</h3><p>${esc(r.texto)}</p></div>`).join("")}
    </div>
  </section>`;
  return pagina({
    titulo: `${sitio.nombre} — Software para tu negocio`,
    descripcion: sitio.descripcion,
    ruta: "",
    imagen: "img/og-egmstore.jpg",
    palabras: productos.map((p) => p.nombre).join(", ") + ", software para negocio, punto de venta, app parqueadero, Colombia",
    ld: {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "Organization", name: sitio.nombre, url: url(), logo: url("img/og-egmstore.jpg") },
        { "@type": "ItemList", itemListElement: productos.map((p, i) => ({ "@type": "ListItem", position: i + 1, item: ldProducto(p) })) },
      ],
    },
    menu: productos.map((p) => `<a href="${p.id}.html">${esc(p.nombre)}</a>`).join("") + `<a class="boton boton-primario" href="#${productos[0]?.id ?? ""}">Ver productos</a>`,
    cuerpo,
  });
}

// ---------- Página de cada producto ----------
function paginaProducto(p) {
  const portada = p.formato === "celular"
    ? `<div class="contenedor portada-dos">
      <div>
        <p class="etiqueta">${esc(p.nombre)} · ${esc(p.plataforma)}</p>
        <h1 class="titulo-1">${esc(p.titular)}</h1>
        <p class="entrada">${esc(p.resumen)}</p>
        <div class="acciones">${comprar(p)}${p.enlaceSecundario ? `<a class="boton boton-borde" href="${esc(p.enlaceSecundario.url)}">${esc(p.enlaceSecundario.texto)}</a>` : ""}</div>
        <p class="sellos">Pago único · Sin internet · ${esc(p.plataforma)}</p>
      </div>
      <div class="cels">${imagenes(p.portada, "cel", 540)}</div>
    </div>`
    : `<div class="contenedor portada-centro">
      <p class="etiqueta">${esc(p.nombre)} · ${esc(p.plataforma)}</p>
      <h1 class="titulo-1">${esc(p.titular)}</h1>
      <p class="entrada">${esc(p.resumen)}</p>
      <div class="acciones">${comprar(p, "boton boton-primario", true)}${p.enlaceSecundario ? `<a class="boton boton-borde" href="${esc(p.enlaceSecundario.url)}">${esc(p.enlaceSecundario.texto)}</a>` : ""}</div>
      <img class="pantalla" src="${esc(lista(p.portada)[0])}" alt="Pantalla de ${esc(p.nombre)}" width="1100" height="619">
    </div>`;
  const cuerpo = `
  <section class="portada tema-${p.tema}">
    ${portada}
  </section>
  <section id="funciones" class="contenedor seccion">
    <h2 class="titulo-2">${esc(p.tituloFunciones)}</h2>
    ${p.subtituloFunciones ? `<p class="sub">${esc(p.subtituloFunciones)}</p>` : ""}
    <div class="rejilla">${p.funciones.map((f) => `<div><h3>${esc(f.titulo)}</h3><p>${esc(f.texto)}</p></div>`).join("")}</div>
  </section>
  <section id="capturas" class="capturas">
    <div class="contenedor seccion">
      <h2 class="titulo-2">Míralo por dentro</h2>
      <div class="galeria ${p.formato}">${p.capturas.map((c) => `<figure><img src="${esc(c.img)}" alt="${esc(c.texto)}" loading="lazy"><figcaption>${esc(c.texto)}</figcaption></figure>`).join("")}</div>
    </div>
  </section>
  ${p.idealPara?.length ? `<section class="contenedor" style="padding-top: clamp(56px, 8vw, 80px)">
    <h2 class="titulo-2">Ideal para</h2>
    <ul class="ideal">${p.idealPara.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
  </section>` : ""}
  <section id="precio" class="contenedor tema-${p.tema}" style="padding-top: clamp(56px, 8vw, 80px); padding-bottom: 48px">
    <div class="caja-precio">
      <div>
        <h2 class="titulo-2">Un solo pago. Tuyo para siempre.</h2>
        <p class="monto">${precioHtml(p)}</p>
        <p class="nota">Pago único · ${esc(p.licencia ?? "Sin mensualidades")}</p>
      </div>
      <div>
        <ul>${(p.incluye ?? []).map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
        <div class="columna-compra">${comprar(p, "boton")}</div>
      </div>
    </div>
  </section>
  <section id="preguntas" class="contenedor preguntas" style="padding-top: 48px; padding-bottom: clamp(56px, 8vw, 96px)">
    <h2 class="titulo-2" style="margin-bottom: 28px">Preguntas frecuentes</h2>
    ${p.preguntas.map((q) => `<details><summary>${esc(q.p)}</summary><p>${esc(q.r)}</p></details>`).join("\n    ")}
  </section>`;
  return pagina({
    titulo: `${p.nombre} — ${p.categoria} | ${sitio.nombre}`,
    descripcion: p.descripcion,
    ruta: `${p.id}.html`,
    imagen: p.imagenRedes ?? lista(p.portada)[0],
    palabras: p.palabras,
    ld: {
      "@context": "https://schema.org",
      "@graph": [
        ldProducto(p),
        { "@type": "FAQPage", mainEntity: p.preguntas.map((q) => ({ "@type": "Question", name: q.p, acceptedAnswer: { "@type": "Answer", text: q.r } })) },
      ],
    },
    menu: `<a href="#funciones">Funciones</a><a href="#capturas">Capturas</a>${p.manual ? `<a href="${esc(p.manual)}">Manual</a>` : ""}<a href="#preguntas">Preguntas</a><a class="boton boton-primario" href="#precio">Comprar</a>`,
    cuerpo,
  });
}

// ---------- Escribir ----------
rmSync(salida, { recursive: true, force: true });
mkdirSync(salida, { recursive: true });
cpSync(join(raiz, "estatico"), salida, { recursive: true });
if (subidas.size) mkdirSync(join(salida, "img", "subidas"), { recursive: true });
for (const s of subidas.values()) writeFileSync(join(salida, s.nombre), s.contenido);
writeFileSync(join(salida, "index.html"), inicio());
for (const p of productos) writeFileSync(join(salida, `${p.id}.html`), paginaProducto(p));
const hoy = new Date().toISOString().slice(0, 10);
const rutas = ["", ...productos.map((p) => `${p.id}.html`), ...productos.filter((p) => p.manual).map((p) => p.manual)];
writeFileSync(join(salida, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rutas.map((r) => `  <url><loc>${url(r)}</loc><lastmod>${hoy}</lastmod></url>`).join("\n")}
</urlset>
`);
console.log(`Sitio armado en sitio/: inicio, ${productos.map((p) => p.id).join(", ")} y sitemap.`);
