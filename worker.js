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
    const isStream = body.stream !== false;
    body.stream = false;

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

    const data = await response.json();

    if (!response.ok) {
      return new Response(JSON.stringify(data), {
        status: response.status,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    const content = data.choices?.[0]?.message?.content || '';

    // Если Chatbox ждёт поток (stream), отдаём ответ в строгом формате SSE с finish_reason: "stop"
    if (isStream) {
      const id = data.id || 'chatcmpl-' + Date.now();
      const created = data.created || Math.floor(Date.now() / 1000);
      const model = data.model || body.model;

      const chunk1 = {
        id,
        object: 'chat.completion.chunk',
        created,
        model,
        choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }],
      };

      const chunk2 = {
        id,
        object: 'chat.completion.chunk',
        created,
        model,
        choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
      };

      const sseBody = `data: ${JSON.stringify(chunk1)}\n\ndata: ${JSON.stringify(chunk2)}\n\ndata: [DONE]\n\n`;

      return new Response(sseBody, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    // Если запрос был без стриминга, гарантируем наличие finish_reason: "stop"
    if (data.choices?.[0]) {
      data.choices[0].finish_reason = 'stop';
    }

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  },
};
