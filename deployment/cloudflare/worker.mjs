const failure = (code, message, status) =>
  Response.json(
    { error: { code, message, requestId: globalThis.crypto.randomUUID() } },
    {
      status,
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-El-Flaco-Deployment': 'public-test-prototype',
      },
    },
  );

export function createHandler(fetcher = globalThis.fetch) {
  return async (request, env) => {
    const url = new URL(request.url);
    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/'))
      return env.ASSETS.fetch(request);
    if (!env.API_ORIGIN)
      return failure(
        'DEMO_BACKEND_UNAVAILABLE',
        'Este prototipo público aún no tiene conectado el servidor de pruebas. Las cuentas de demostración funcionan en la instalación local.',
        503,
      );
    let origin;
    try {
      origin = new URL(env.API_ORIGIN);
      if (
        origin.protocol !== 'https:' ||
        origin.username ||
        origin.password ||
        origin.pathname !== '/' ||
        origin.search ||
        origin.hash
      )
        throw new Error('Invalid API origin');
    } catch {
      return failure(
        'DEMO_BACKEND_CONFIGURATION',
        'El servidor de pruebas necesita configuración.',
        503,
      );
    }
    const upstream = new URL(url.pathname + url.search, origin);
    const headers = new Headers(request.headers);
    for (const name of [
      'x-el-flaco-client-ip',
      'forwarded',
      'x-forwarded-for',
      'x-forwarded-host',
      'x-forwarded-proto',
    ])
      headers.delete(name);
    try {
      const response = await fetcher(
        new Request(upstream, {
          method: request.method,
          headers,
          body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
          redirect: 'manual',
          duplex: 'half',
        }),
      );
      const result = new Response(response.body, response);
      result.headers.set('Cache-Control', 'no-store');
      result.headers.set('X-Content-Type-Options', 'nosniff');
      return result;
    } catch {
      return failure(
        'DEMO_BACKEND_UNREACHABLE',
        'El servidor de pruebas no está disponible. Intenta más tarde.',
        502,
      );
    }
  };
}

export default { fetch: createHandler() };
