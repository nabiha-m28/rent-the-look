const ZYTE_URL = 'https://api.zyte.com/v1/extract';

async function request(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    return { ok: res.ok, status: res.status, contentType: res.headers.get('content-type') || '', text };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPage(
  url,
  { render = false, premium = false, headers = null, tryDirectFirst = false, timeoutMs = 40000 } = {}
) {
  if (tryDirectFirst) {
    try {
      const direct = await request(url, { headers: headers || {} }, 8000);
      if (direct.ok && /json/i.test(direct.contentType)) return direct.text;
      console.log('Direct fetch not usable, status', direct.status, '- using Zyte API');
    } catch (e) {
      console.log('Direct fetch failed, using Zyte API:', e.message);
    }
  }

  const apiKey = process.env.ZYTE_API_KEY;
  if (!apiKey) throw new Error('ZYTE_API_KEY env var is not set');

  const payload = { url };

  if (render) {
    payload.browserHtml = true;
  } else {
    payload.httpResponseBody = true;

    if (headers) {
      payload.customHttpRequestHeaders = Object.entries(headers)
        .map(([name, value]) => ({
          name,
          value: String(value)
        }));
    }
  }

  const result = await request(
    ZYTE_URL,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKey}:`).toString('base64')}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    },
    timeoutMs
  );

  if (!result.ok) {
    throw new Error(`Zyte API returned ${result.status} for ${url}`);
  }

  const data = JSON.parse(result.text);

  if (data.statusCode >= 400) {
    throw new Error(`Target website returned ${data.statusCode} for ${url}`);
  }

  if (render && typeof data.browserHtml === 'string') {
    return data.browserHtml;
  }

  if (typeof data.httpResponseBody === 'string') {
    return Buffer.from(data.httpResponseBody, 'base64').toString('utf8');
  }

  throw new Error(`Zyte API returned no content for ${url}`);
}