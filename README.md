# Sitio de EGMStore

Página de [egmstore.shop](https://egmstore.shop): NexoPOS Lite, Parking Pro y los productos que vengan.

## Cambiar un precio o agregar un producto

Todo el contenido está en **`productos.json`**. No hay que tocar HTML:

- **Precios**: no se cambian aquí. Salen de egmtech.cloud (`"producto"` dice cuál: `nexopos` o `parking`):
  - el de la página es el que pones en egmtech.cloud → Administración, y el botón «Comprar» lleva a egmtech.cloud/comprar/…;
  - el de MercadoLibre lo lee egmtech.cloud de la publicación cada hora, y sale en «En MercadoLibre · $…».
  Se escriben al armar el sitio y `precios.js` los vuelve a leer al abrir la página, así que un cambio se ve sin publicar de nuevo.
- **Respaldo**: `"precio"` y `"enlaceCompra"` solo se usan si egmtech.cloud no responde (como precio de MercadoLibre).
- **Producto nuevo**: copia un bloque de `"productos"`, cambia `"id"` (será `<id>.html`), textos e imágenes. `"tema"` es `azul` o `amarillo`; `"formato"` es `escritorio` o `celular`.
- **Imágenes**: van en `estatico/img/`.

Al hacer push a `main`, Netlify arma y publica el sitio solo.

## Archivos

- `productos.json`: textos, precios, enlaces e imágenes.
- `construir.mjs`: arma el sitio en `sitio/` (inicio, una página por producto, sitemap). Valida el JSON y avisa si falta algo.
- `estatico/`: lo que se copia tal cual (estilos, imágenes, manual, favicon, robots.txt).

## Probar en el computador

```bash
node construir.mjs
node serve-sitio.js  # abre http://localhost:8080
```

## Netlify

- Repositorio: `egmstore-sitio`, rama `main`
- Comando de compilación: `node construir.mjs`
- Carpeta de salida: `sitio`

Permitir
