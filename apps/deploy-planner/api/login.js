/**
 * /api/login
 * Redirige al usuario a la pantalla de login de Atlassian.
 * No necesita CORS porque es una redirección 302, no una llamada fetch.
 */
export default function handler(req, res) {
  const params = new URLSearchParams({
    audience:      'api.atlassian.com',
    client_id:     process.env.ATLASSIAN_CLIENT_ID,
    scope:         'read:jira-work read:jira-user offline_access',
    redirect_uri:  `${process.env.APP_URL}/api/callback`,
    response_type: 'code',
    prompt:        'consent',
    state:         Math.random().toString(36).slice(2),
  });

  res.redirect(`https://auth.atlassian.com/authorize?${params.toString()}`);
}
