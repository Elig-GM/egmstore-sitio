# Sitio de EGMStore

Página de [egmstore.shop](https://egmstore.shop): NexoPOS Lite, Parking Pro y los productos que vengan.

## Cambiar un producto o agregar uno

Los productos se editan en **egmtech.cloud/admin → Configuración → Tienda**: textos, funciones, capturas (se suben desde el celular), preguntas, orden y si se ven o no. Al terminar, «Publicar» le pide a Netlify que arme el sitio de nuevo (1 o 2 minutos). No hay que tocar este repositorio.

- **Precios**: no se cambian aquí ni en Tienda. Salen de egmtech.cloud (`"producto"` dice cuál: `nexopos` o `parking`):
  - el de la página es el que pones en egmtech.cloud → Administración → Configuración → Precios, y el botón «Comprar» lleva a egmtech.cloud/comprar/…;
  - el de MercadoLibre lo lee egmtech.cloud de la publicación cada hora, y sale en «En MercadoLibre · $…».
  Se escriben al armar el sitio y `precios.js` los vuelve a leer al abrir la página, así que un cambio se ve sin publicar de nuevo.
- **Imágenes subidas** en el panel: `construir.mjs` las descarga a `img/subidas/` al armar.
- **Respaldo**: si egmtech.cloud no responde, se usan los `"productos"` de `productos.json` (la copia de diciembre de 2026). `"precio"` y `"enlaceCompra"` solo se usan si no hay precios de egmtech.cloud.
- **Textos generales del sitio** (titular del inicio, sellos, «por qué»): siguen en `"sitio"` de `productos.json`.

Al hacer push a `main`, Netlify también arma y publica el sitio.

## Archivos

- `productos.json`: textos generales del sitio y copia de respaldo de los productos.
- `construir.mjs`: arma el sitio en `sitio/` (inicio, una página por producto, sitemap) con los productos de egmtech.cloud. Valida y no publica si falta algo.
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

Publico
