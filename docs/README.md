# NutriTrack

App web (PWA) personal para contar calorías y macros mediante foto (IA) o código de barras, controlar el agua que bebes y calcular tus necesidades calóricas diarias. Todo se guarda en tu propio navegador, sin backend ni cuentas.

## Páginas

- **Hoy**: diario de comidas del día (navegable hacia atrás/adelante). Añade comidas por foto con IA, código de barras, búsqueda por nombre o manualmente. Muestra un anillo de calorías consumidas vs. tu objetivo y barras de proteína, carbohidratos y grasas.
- **Agua**: botones rápidos personalizables (en ml) + cantidad a medida, con registro de horas y anillo de progreso hacia tu objetivo diario.
- **Calculadora**: calcula tu metabolismo basal (BMR) y tus calorías de mantenimiento (TDEE) con la fórmula de Mifflin-St Jeor, tu objetivo calórico según tu meta (perder/mantener/ganar) y el reparto de macros. Puedes guardarlo como tu objetivo, que se aplica automáticamente en Hoy y Agua.
- **Ajustes**: clave de IA (Gemini), exportar/importar copia de seguridad y borrar datos.

## Activarla en GitHub Pages (ya está lista, solo faltan 2 clics)

Esta carpeta vive en `docs/` precisamente para poder activar GitHub Pages sin tocar nada más:

1. Entra en el repo en GitHub → **Settings** → **Pages** (menú de la izquierda).
2. En "Build and deployment" → **Source**: elige **Deploy from a branch**.
3. **Branch**: selecciona `claude/calorie-counter-ai-app-dvgz76` (o la rama donde esté esta carpeta) y como carpeta **/docs**. Guarda.
4. Espera 1-2 minutos. GitHub te dará una URL del tipo `https://<tu-usuario>.github.io/webs-clientes/`.
5. Abre esa URL en Safari en tu iPhone → toca **Compartir** → **Añadir a pantalla de inicio**. Ya tienes el icono de la app en tu iPhone.

## Cómo probarla en local

No hace falta instalar nada ni compilar. Solo sirve la carpeta con un servidor estático (los módulos JS no funcionan abriendo el `index.html` directamente con `file://`):

```bash
cd docs
python3 -m http.server 8080
# abre http://localhost:8080 en el navegador
```

## Otras formas de desplegarla (gratis)

Es un sitio 100% estático. Además de GitHub Pages, puedes subir la carpeta `docs/` tal cual a:

- **Netlify** (arrastrar la carpeta en app.netlify.com/drop) o conectando este repo.
- **Vercel** (`vercel deploy` con el directorio raíz apuntando a `docs/`).

Para que la app pida usarse en modo cámara y se pueda "instalar" en el móvil (icono en pantalla de inicio, funciona a pantalla completa), necesita servirse por **HTTPS** — todas las opciones anteriores lo hacen automáticamente.

## Configurar el reconocimiento de fotos por IA (gratis)

1. Entra en [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) con tu cuenta de Google.
2. Crea una clave de API (es gratis, con una capa gratuita generosa para uso personal).
3. Abre la app → **Ajustes** → pega la clave en "Clave de API de Gemini" → **Guardar clave** → opcionalmente **Probar clave**.
4. Ya puedes usar el botón "📷 Foto con IA" en la página Hoy.

Si no configuras la clave, la app funciona igual con código de barras (100% gratis, usa [Open Food Facts](https://world.openfoodfacts.org)), búsqueda por nombre y entrada manual.

## Dónde se guardan tus datos

Todo (perfil, objetivo, comidas, agua) se guarda en `localStorage` de tu navegador, en tu dispositivo. Ten en cuenta:

- Si borras los datos de navegación del navegador o usas modo incógnito, se pierde.
- Es por navegador/dispositivo: no se sincroniza automáticamente entre tu móvil y tu ordenador.
- Por eso, en **Ajustes → Tus datos** hay un botón para **exportar una copia de seguridad** (descarga un `.json`) y otro para **importarla**. Haz copias de vez en cuando, sobre todo antes de cambiar de móvil o limpiar el navegador.

## Estructura del proyecto

```
calorie-tracker/
  index.html          # las 4 páginas + modales
  css/styles.css       # estilos
  js/
    storage.js         # guardado en localStorage + backup
    calculator.js       # fórmula Mifflin-St Jeor
    api.js              # Open Food Facts, escáner de códigos de barras y Gemini
    ui.js                # helpers de interfaz (toasts, modal, anillos, fechas)
    app.js               # lógica de las páginas y eventos
  manifest.json + sw.js + icons/   # PWA instalable
```
