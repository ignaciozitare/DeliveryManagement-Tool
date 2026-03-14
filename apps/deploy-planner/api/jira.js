/**
 * /api/jira
 * Proxy server-side hacia la API de Jira.
 *
 * ¿Por qué un proxy y no llamar a Jira desde el browser?
 * → Jira devuelve cabeceras CORS restrictivas que bloquean llamadas directas
 *   desde dominios externos. Al proxear aquí, la llamada es servidor→servidor
 *   y el CORS no aplica.
 *
 * ¿Por qué añadimos CORS aquí igualmente?
 * → Para que SOLO tu propio frontend (APP_URL) pueda llamar a este endpoint.
 *   Si alguien montara otra web e intentara llamar a /api/jira con el token
 *   de un usuario, el navegador lo bloquearía por la cabecera Allow-Origin.
 */
import { withCors } from './_cors.js';

async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { token, cloudId, path } = req.query;

  if (!token || !cloudId || !path) {
    return res.status(400).json({ error: 'Faltan parámetros: token, cloudId o path' });
  }

  // Validación básica del path para evitar SSRF
  const ALLOWED_PATHS = ['field', 'search', 'myself', 'project'];
  const pathStart = decodeURIComponent(path).split('?')[0].split('/')[0];
  if (!ALLOWED_PATHS.includes(pathStart)) {
    return res.status(403).json({ error: `Path no permitido: ${pathStart}` });
  }

  try {
    const jiraUrl = `https://api.atlassian.com/ex/jira/${cloudId}/rest/api/3/${path}`;

    const jiraRes = await fetch(jiraUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });

    const data = await jiraRes.json();

    if (!jiraRes.ok) {
      return res.status(jiraRes.status).json(data);
    }

    const remaining = jiraRes.headers.get('x-ratelimit-remaining');
    if (remaining) res.setHeader('x-ratelimit-remaining', remaining);

    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(data);

  } catch (err) {
    console.error('Jira proxy error:', err);
    return res.status(500).json({ error: 'Error en el proxy', detail: err.message });
  }
}

export default withCors(handler);
