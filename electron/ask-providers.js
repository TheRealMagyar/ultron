// Egy kör az AI-jal: elküldi a beszélgetést, és visszaadja, milyen lekérdezést kér.
const { default: Anthropic } = require('@anthropic-ai/sdk');
const { default: OpenAI } = require('openai');

const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

function explain(error, sdk, address) {
  if (error instanceof sdk.APIUserAbortError) return error;
  if (error instanceof sdk.APIConnectionError) return new Error(`Az AI nem érhető el: ${address}`);
  if (error instanceof sdk.AuthenticationError || error instanceof sdk.PermissionDeniedError) {
    return new Error('Az AI nem fogadta el az API-kulcsot. Ellenőrizd a Beállításokban.');
  }
  if (error instanceof sdk.NotFoundError) return new Error('Az AI nem ismeri ezt a modellt vagy címet. Ellenőrizd a Beállításokban.');
  if (error instanceof sdk.RateLimitError) return new Error('Az AI most nem fogad több kérést: túl sok volt egyszerre, vagy elfogyott a kereted.');
  if (error instanceof sdk.InternalServerError) return new Error('Az AI most túlterhelt vagy hibás. Próbáld újra később.');
  if (error instanceof sdk.APIError && /credit balance/i.test(error.message)) {
    return new Error('Nincs elég egyenleg az Anthropic-fiókodban. A platform.claude.com oldalon tölthetsz fel.');
  }
  if (error instanceof sdk.APIError) return new Error(`Az AI hibát jelzett: ${error.message}`);
  return error;
}

function createClaude({ key, model }) {
  const client = new Anthropic({ apiKey: key, authToken: null });
  // Ha az Opus vagy a Sonnet biztonsági okból elutasít egy kérést, egy másik Claude modell válaszol. A Haiku ezt nem tudja.
  const fallback = model.includes('haiku') ? {} : { betas: [FALLBACK_BETA], fallbacks: 'default' };

  return {
    async turn({ system, messages, tools, signal, onText }) {
      let message;
      try {
        const stream = client.beta.messages.stream({
          model,
          max_tokens: 64000,
          system,
          messages,
          tools: tools.map(({ name, description, inputSchema }) => ({ name, description, input_schema: inputSchema })),
          output_config: { effort: 'medium' },
          cache_control: { type: 'ephemeral' },
          ...fallback,
        }, { signal });
        stream.on('text', onText);
        message = await stream.finalMessage();
      } catch (error) {
        throw explain(error, Anthropic, 'api.anthropic.com');
      }

      if (message.stop_reason === 'refusal') throw new Error('Az AI erre a kérdésre nem válaszol.');
      if (message.stop_reason === 'max_tokens' || message.stop_reason === 'model_context_window_exceeded') {
        throw new Error('A válasz túl hosszú lett. Kérdezz szűkebben, vagy kezdj új beszélgetést.');
      }
      if (message.stop_reason !== 'end_turn' && message.stop_reason !== 'tool_use') {
        throw new Error('Az AI válasza félbeszakadt. Próbáld újra.');
      }
      messages.push({ role: 'assistant', content: message.content });
      if (message.stop_reason !== 'tool_use') return [];
      return message.content
        .filter((block) => block.type === 'tool_use')
        .map(({ id, name, input }) => ({ id, name, input }));
    },
    addResults(messages, results) {
      messages.push({
        role: 'user',
        content: results.map(({ id, text, failed }) => (
          { type: 'tool_result', tool_use_id: id, content: text, is_error: failed }
        )),
      });
    },
  };
}

// Minden, ami az OpenAI-féle csevegési formátumot beszéli, például az LM Studio vagy az Ollama.
function createCustom({ url, key, model }) {
  // A kliens kulcs nélkül nem indul el, a helyi szerverek pedig nem nézik, mi az.
  const client = new OpenAI({ baseURL: url, apiKey: key || 'nincs', organization: null, project: null });

  return {
    async turn({ system, messages, tools, signal, onText }) {
      let content = '';
      let finish = null;
      const calls = [];
      try {
        // Kézzel rakjuk össze: a helyi szerverek egy része kihagy olyan mezőket, amelyeket a kliens segédje megkövetel.
        const stream = await client.chat.completions.create({
          model,
          stream: true,
          messages: [{ role: 'system', content: system }, ...messages],
          tools: tools.map(({ name, description, inputSchema }) => (
            { type: 'function', function: { name, description, parameters: inputSchema } }
          )),
        }, { signal });
        for await (const { choices } of stream) {
          const choice = choices?.[0];
          if (!choice) continue;
          finish = choice.finish_reason || finish;
          if (choice.delta?.content) {
            content += choice.delta.content;
            onText(choice.delta.content);
          }
          for (const part of choice.delta?.tool_calls || []) {
            const index = part.index ?? calls.length;
            calls[index] ??= { id: '', name: '', args: '' };
            const call = calls[index];
            call.id = part.id || call.id;
            call.name = part.function?.name || call.name;
            call.args += part.function?.arguments || '';
          }
        }
        // A kliens a megszakítást sikeres végnek veszi.
        signal.throwIfAborted();
      } catch (error) {
        throw explain(error, OpenAI, url);
      }

      if (finish === 'length') throw new Error('A válasz túl hosszú lett. Kérdezz szűkebben, vagy kezdj új beszélgetést.');
      if (finish === 'content_filter') throw new Error('Az AI erre a kérdésre nem válaszol.');
      const wanted = calls.filter(Boolean).map((call, index) => ({ ...call, id: call.id || `hivas_${messages.length}_${index}` }));
      if (!content && !wanted.length) throw new Error('Az AI válasza félbeszakadt. Próbáld újra.');
      messages.push({
        role: 'assistant',
        content,
        ...(wanted.length && {
          tool_calls: wanted.map(({ id, name, args }) => ({ id, type: 'function', function: { name, arguments: args || '{}' } })),
        }),
      });
      return wanted.map(({ id, name, args }) => {
        try {
          return { id, name, input: JSON.parse(args || '{}') };
        } catch {
          return { id, name, input: null };
        }
      });
    },
    addResults(messages, results) {
      for (const { id, text } of results) messages.push({ role: 'tool', tool_call_id: id, content: text });
    },
  };
}

function createProvider(settings) {
  return settings.provider === 'custom' ? createCustom(settings) : createClaude(settings);
}

module.exports = { createProvider };
