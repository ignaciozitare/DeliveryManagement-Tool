/**
 * /api/callback
 * Atlassian redirige aquí con ?code=...
 * No necesita CORS porque también es una redirección del servidor,
 * no una llamada fetch del browser.
 */
export default async function handler(req, res) {
  const { code, error } = req.query;

  if (error) return res.redirect(`/?auth_error=${encodeURIComponent(error)}`);
  if (!code) return res.status(400).send('Missing code');

  try {
    // 1. Intercambiar code por tokens
    const tokenRes = await fetch('https://auth.atlassian.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type:    'authorization_code',
        client_id:     process.env.ATLASSIAN_CLIENT_ID,
        client_secret: process.env.ATLASSIAN_CLIENT_SECRET,
        code,
        redirect_uri:  `${process.env.APP_URL}/api/callback`,
      }),
    });

    if (!tokenRes.ok) {
      console.error('Token error:', await tokenRes.text());
      return res.redirect(`/?auth_error=token_exchange_failed`);
    }

    const { access_token, refresh_token } = await tokenRes.json();

    // 2. Obtener sitios Jira accesibles
    const sitesRes = await fetch('https://api.atlassian.com/oauth/token/accessible-resources', {
      headers: { Authorization: `Bearer ${access_token}`, Accept: 'application/json' },
    });
    const sites = await sitesRes.json();

    if (!sites?.length) return res.redirect(`/?auth_error=no_sites`);

    // 3. Redirigir al frontend pasando los datos en el hash (#)
    //    El hash NO llega al servidor → los tokens no aparecen en ningún log
    const payload = encodeURIComponent(JSON.stringify({
      access_token,
      refresh_token,
      sites: sites.map(s => ({ id: s.id, name: s.name, url: s.url })),
    }));

    res.redirect(`/#auth=${payload}`);

  } catch (err) {
    console.error('Callback error:', err);
    res.redirect(`/?auth_error=server_error`);
  }
}
