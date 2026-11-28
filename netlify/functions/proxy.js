const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "accept",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-max-age": "86400",
};

const ALLOWED_URL = /^https:\/\/5e14\.ttg\.club\/bestiary\/[^?#]+$/;

export default async (request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const target = new URL(request.url).searchParams.get("url");
  if (!target || !ALLOWED_URL.test(target)) {
    return new Response("Invalid bestiary URL", {
      status: 400,
      headers: CORS_HEADERS,
    });
  }

  try {
    const upstream = await fetch(target, {
      headers: { accept: "text/html,application/xhtml+xml" },
    });
    const body = await upstream.text();
    return new Response(body, {
      status: upstream.status,
      headers: {
        ...CORS_HEADERS,
        "content-type": "text/html; charset=utf-8",
        "cache-control": "public, max-age=300",
      },
    });
  } catch (error) {
    return new Response(String(error), {
      status: 502,
      headers: CORS_HEADERS,
    });
  }
};
