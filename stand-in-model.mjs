// A stand-in for a language model, so the workflows can be tested without a key.
// It speaks just enough of the OpenAI chat API for n8n, and it is not clever:
// a few keyword rules decide the answer. Add a mark such as [429 once] to a
// message to make it fail on purpose.
import http from 'node:http';

const calls = [];
const seen = new Map();

function sort(text, looseUrgent) {
  const t = text.toLowerCase();
  const category =
    /charg|refund|invoice|pay|discount|card/.test(t) && !/button gives/.test(t) ? 'billing'
    : /log ?in|password|profile|newsletter|email address/.test(t) ? 'account'
    : /filter|photos|blank|error|down|search shows|broken|jumps/.test(t) ? 'bug'
    : 'other';
  const urgent = looseUrgent
    ? /every card|nobody can|down|can't log in|somebody else|today|when will|cancelled|broken|delete/.test(t)
    : /every card|nobody can|down|can't log in|somebody else/.test(t);
  return { category, urgent, summary: text.replace(/\s+/g, ' ').trim().slice(0, 120) };
}

const special = {
  '[refunds]': { category: 'refunds', urgent: false, summary: 'Wants money back.' },
  '[number]': { category: 'bug', urgent: false, summary: 12345 },
  '[blank]': { category: 'account', urgent: false, summary: '   ' },
  '[long]': { category: 'account', urgent: false, summary: 'x'.repeat(300) },
};

http.createServer((req, res) => {
  if (req.url === '/calls') return res.end(JSON.stringify(calls));
  if (req.url === '/reset') { calls.length = 0; seen.clear(); return res.end('ok'); }
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const data = JSON.parse(body || '{}');
    const prompt = (data.messages ?? []).map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n');
    const text = prompt.split('Message:\n').at(-1).split('\n')[0];
    calls.push({ at: Date.now(), text, model: data.model });
    res.setHeader('content-type', 'application/json');

    const fail = text.match(/\[(\d{3})( once)?\]/);
    const count = (seen.get(text) ?? 0) + 1;
    seen.set(text, count);
    if (fail && (!fail[2] || count === 1)) {
      res.statusCode = Number(fail[1]);
      if (fail[1] === '429') res.setHeader('retry-after', '3');
      return res.end(JSON.stringify({ error: { message: `stand-in error ${fail[1]}`, type: 'test', code: 'test' } }));
    }

    const mark = Object.keys(special).find((k) => text.includes(k));
    const answer = mark ? special[mark] : sort(text, prompt.includes('when in doubt, mark it urgent'));
    const content = text.includes('[prose]') ? 'Sure! I think this one is about billing.' : JSON.stringify({ output: answer });
    res.end(JSON.stringify({
      id: 'stand-in', object: 'chat.completion', created: 1, model: 'stand-in',
      choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }));
  });
}).listen(9911, '127.0.0.1', () => console.log('Stand-in model on http://127.0.0.1:9911/v1'));
