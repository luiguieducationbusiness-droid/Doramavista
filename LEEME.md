# DoramaVista

Buscador y guía de series y novelas asiáticas. No aloja videos: muestra dónde verlas legalmente y reproduce videos oficiales de YouTube.

## Puesta en marcha
1. Crea una cuenta gratis en themoviedb.org y copia tu **API Key (v3)** (Ajustes > API).
2. Pégala en `config.js` y cambia `adminPin`.
3. Sube la carpeta a **Vercel** o **GitHub Pages** (es un sitio estático; no necesita servidor).
4. Entra a `tusitio/#admin` para armar la lista "Virales en TikTok" y agregar videos oficiales. Descarga `curated.json` y reemplaza `data/curated.json` en tu repositorio para publicarlo.

## Qué incluye
Búsqueda, filtros (país, género, año, orden), ficha con plataformas en Perú, tráileres, reproductor de YouTube oficial, episodios con marca de visto, favoritas / por ver / vistas, compartir, panel de administración, instalable como app (PWA) con icono propio.

Para probarlo en tu PC no abras index.html con doble clic: usa un servidor local (`python -m http.server`) y abre http://localhost:8000.
