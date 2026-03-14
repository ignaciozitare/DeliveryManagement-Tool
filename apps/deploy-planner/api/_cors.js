/**
 * Helper de CORS compartido para todas las funciones serverless.
 *
 * Configura los orígenes permitidos desde Vercel sin tocar código:
 *   Settings → Environment Variables → ALLOWED_ORIGINS
 *   Valor: https://tu-app.vercel.app,https://staging.tu-app.vercel.app
 *
 * Si ALLOWED_ORIGINS no está definida, usa APP_URL como fallback.
 */

function getAllowedOrigins() {
  if (process.env.ALLOWED_ORIGINS) {
    return process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim()).filter(Boolean);
  }
  if (process.env.APP_URL) {
    return [process.env.APP_URL.trim()];
  }
  return ['http://localhost:5173'];
}

export function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  const allowed = getAllowedOrigins();

  if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Vary', 'Origin');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

export function withCors(handler) {
  return async (req, res) => {
    if (setCorsHeaders(req, res)) return;
    return handler(req, res);
  };
}
