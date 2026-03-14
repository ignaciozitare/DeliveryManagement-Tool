# 🚀 Deploy Planner

Herramienta para planificar y organizar despliegues a producción, conectada con Jira Cloud via OAuth 2.0.

---

## ⚡ Instalación en Vercel (paso a paso)

### 1. Registrar la app en Atlassian Developer Console (5 min)

1. Ve a **https://developer.atlassian.com/console/myapps/**
2. Clic en **Create** → **OAuth 2.0 integration**
3. Nombre: `Deploy Planner`
4. En la pestaña **Permissions**:
   - Activa `Jira platform REST API`
   - Dentro, activa `read:jira-work` y `read:jira-user`
5. En la pestaña **Authorization**:
   - Callback URL: `https://TU-APP.vercel.app/api/callback`
   - (Mientras desarrollas localmente: `http://localhost:3000/api/callback`)
6. Copia el **Client ID** y el **Client Secret**

---

### 2. Subir a GitHub (2 min)

```bash
git init
git add .
git commit -m "Deploy Planner inicial"
gh repo create deploy-planner --private --push
```

(O súbelo manualmente desde github.com)

---

### 3. Desplegar en Vercel (3 min)

1. Ve a **https://vercel.com** → **Add New Project**
2. Importa tu repositorio de GitHub
3. Vercel detecta automáticamente que es un proyecto Vite
4. Antes de hacer Deploy, ve a **Environment Variables** y añade:

| Variable | Valor |
|---|---|
| `ATLASSIAN_CLIENT_ID` | El Client ID de tu app en Atlassian |
| `ATLASSIAN_CLIENT_SECRET` | El Client Secret |
| `APP_URL` | `https://tu-app.vercel.app` (sin barra al final) |

5. Clic en **Deploy**

---

### 4. Actualizar la Callback URL

Una vez desplegado, copia la URL de Vercel (ej: `https://deploy-planner-abc123.vercel.app`) y actualízala en Atlassian Developer Console en la pestaña **Authorization**.

---

### 5. ¡Listo!

Abre la URL de tu app, haz clic en **Conectar con Atlassian**, autoriza el acceso y ya puedes cargar tus tickets.

---

## 🔧 Desarrollo local

```bash
# Instalar dependencias
npm install

# Instalar Vercel CLI
npm install -g vercel

# Copiar variables de entorno
cp .env.example .env.local
# Edita .env.local con tus credenciales

# Arrancar en local (con serverless functions)
vercel dev
```

La app estará en `http://localhost:3000`.

---

## 📁 Estructura del proyecto

```
deploy-planner/
├── api/
│   ├── login.js       # Inicia el flujo OAuth → redirige a Atlassian
│   ├── callback.js    # Recibe el código OAuth, obtiene el token
│   └── jira.js        # Proxy server-side a la API de Jira (resuelve CORS)
├── src/
│   ├── App.jsx        # Aplicación React completa
│   └── main.jsx       # Entry point
├── index.html
├── vite.config.js
├── vercel.json
└── package.json
```

---

## 🔐 Seguridad

- El token de Atlassian se guarda en `localStorage` (válido para uso interno)
- Los tokens **nunca aparecen en logs del servidor** (se pasan via hash `#` de la URL)
- Todas las llamadas a la API de Jira van por el proxy serverless `/api/jira`, no directamente desde el browser
- Para un entorno más seguro, considera usar cookies `httpOnly` y un endpoint de refresh token

---

## 🛠️ Permisos requeridos en Atlassian

| Permiso | Para qué |
|---|---|
| `read:jira-work` | Leer tickets, campos, JQL |
| `read:jira-user` | Leer el nombre del asignado |
| `offline_access` | Refresh token (sesión persistente) |
