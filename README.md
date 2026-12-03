# Sitio de EGMStore

Página de [egmstore.shop](https://egmstore.shop): NexoPOS Lite, Parking Pro y los productos que vengan.

## Cambiar un precio o agregar un producto

Todo el contenido está en **`productos.json`**. No hay que tocar HTML:

- **Precio**: cambia `"precio"` (número sin puntos, en pesos; `null` = sin precio todavía).
- **Enlace de compra**: `"enlaceCompra"` (URL de MercadoLibre; `null` muestra «Muy pronto en MercadoLibre»).
- **Producto nuevo**: copia un bloque de `"productos"`, cambia `"id"` (será `<id>.html`), textos e imágenes. `"tema"` es `azul` o `amarillo`; `"formato"` es `escritorio` o `celular`.
- **Imágenes**: van en `estatico/img/`.

Al hacer push a `main`, Cloudflare arma y publica el sitio solo.

## Archivos

- `productos.json`: textos, precios, enlaces e imágenes.
- `construir.mjs`: arma el sitio en `sitio/` (inicio, una página por producto, sitemap). Valida el JSON y avisa si falta algo.
- `estatico/`: lo que se copia tal cual (estilos, imágenes, manual, favicon, robots.txt).

## Probar en el computador

```bash
node construir.mjs
node serve-sitio.js  # abre http://localhost:8080
```

## Cloudflare Pages

- Repositorio: `egmstore-sitio`, rama `main`
- Comando de compilación: `node construir.mjs`
- Carpeta de salida: `sitio`
