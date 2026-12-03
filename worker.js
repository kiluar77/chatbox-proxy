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
        return new Response(JSON.stringify({ status: 'ok' }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const body = JSON.parse(rawText);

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

      const rawContent = aiResponse.response ?? aiResponse.choices?.[0]?.message?.content ?? '';
      const content = typeof rawContent === 'string' ? rawContent : JSON.stringify(rawContent);

      return new Response(
        JSON.stringify({
          id: 'chatcmpl-' + Date.now(),
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: body.model,
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: content,
              },
              finish_reason: 'stop',
            },
          ],
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    } catch (err) {
      return new Response(JSON.stringify({ error: { message: err.message } }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  },
};
