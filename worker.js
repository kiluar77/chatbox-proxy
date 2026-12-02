export default {
  async fetch(request, env) {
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

      if (Array.isArray(body.messages)) {
        body.messages = body.messages.map((msg) => {
          if (Array.isArray(msg.content)) {
            const textPart = msg.content.find((p) => p.type === 'text');
            return { ...msg, content: textPart ? textPart.text : '' };
          }
          return msg;
        });
      }

      const aiResponse = await env.AI.run(body.model, {
        messages: body.messages,
      });

      const content = aiResponse.response || aiResponse.choices?.[0]?.message?.content || '';

      if (isStream) {
        const id = 'chatcmpl-' + Date.now();
        const created = Math.floor(Date.now() / 1000);
        const model = body.model;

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

      return new Response(JSON.stringify({
        id: 'chatcmpl-' + Date.now(),
        object: 'chat.completion',
        created: Math.floor(Date.now() / 1000),
        model: body.model,
        choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
      }), {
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
