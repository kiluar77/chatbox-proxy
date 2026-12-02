export default {
  async fetch(request) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': '*',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      const rawText = await request.text();
      if (!rawText) {
        return new Response(JSON.stringify({ error: { message: 'Worker alive' } }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const body = JSON.parse(rawText);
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

      const authHeader = (request.headers.get('Authorization') || '').trim();
      const url = 'https://cloudflare.com';

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': 'Cloudflare-Worker-Proxy/1.0',
        },
        body: JSON.stringify(body),
      });

      const respText = await response.text();
      let data;
      try {
        data = JSON.parse(respText);
      } catch {
        return new Response(JSON.stringify({
          error: { message: `Cloudflare HTTP ${response.status}: ${respText.slice(0, 300)}` }
        }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!response.ok) {
        return new Response(JSON.stringify(data), {
          status: response.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const content = data.choices?.[0]?.message?.content || '';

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
            ...corsHeaders,
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache',
          },
        });
      }

      if (data.choices?.[0]) {
        data.choices[0].finish_reason = 'stop';
      }

      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: { message: 'Worker Error: ' + err.message } }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  },
};
