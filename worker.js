export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': '*',
        },
      });
    }

    const body = await request.json();

    // Превращаем массив content в обычную строку для Cloudflare
    if (Array.isArray(body.messages)) {
      body.messages = body.messages.map((msg) => {
        if (Array.isArray(msg.content)) {
          const textPart = msg.content.find((p) => p.type === 'text');
          return { ...msg, content: textPart ? textPart.text : '' };
        }
        return msg;
      });
    }

    const url = 'https://cloudflare.com';

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': request.headers.get('Authorization'),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    return new Response(response.body, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('Content-Type') || 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  },
};
