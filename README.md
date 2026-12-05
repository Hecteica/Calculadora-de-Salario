# Calculadora de Salario (PWA offline)

React + TypeScript + Vite · IndexedDB · Service Worker. Sin servidores ni analítica.

## Desarrollo
    npm install
    npm test        # pruebas del motor de cálculo
    npm run dev
    npm run build

## Publicar en GitHub Pages
1. Crea un repositorio en GitHub y sube el proyecto a la rama `main`.
2. En el repositorio: Settings → Pages → Source: **GitHub Actions**.
3. Cada push a `main` ejecuta pruebas, compila y publica. La URL será `https://TU_USUARIO.github.io/NOMBRE_REPO/`.
4. Abre esa URL en el móvil con conexión una vez y usa «Añadir a pantalla de inicio» / «Instalar app». Después funciona sin Internet.
