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

      // 1. Очищаем messages от null и приводим все content к строке
      if (Array.isArray(body.messages)) {
        body.messages = body.messages
          .map((msg) => {
            let text = '';
            if (Array.isArray(msg.content)) {
              const textPart = msg.content.find((p) => p.type === 'text');
              text = textPart?.text || '';
            } else if (typeof msg.content === 'string') {
              text = msg.content;
            }
            return {
              role: msg.role,
              content: text,
            };
          })
          // Удаляем пустые сообщения (кроме последнего), чтобы не ломать контекст
          .filter((msg, idx, arr) => msg.content.trim() !== '' || idx === arr.length - 1);
      }

      // 2. Передаем параметры генерации из Chatbox (лимит токенов и температуру)
      const aiPayload = {
        messages: body.messages,
        max_tokens: body.max_tokens || 2048,
        temperature: body.temperature ?? 0.2,
      };

      const aiResponse = await env.AI.run(body.model, aiPayload);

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
