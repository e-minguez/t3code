// stand-in Responses API: logs the effort of every model call, launches one two-agent workflow per user turn
import http from 'node:http'; import fs from 'node:fs'; import zlib from 'node:zlib';
const [port, log] = process.argv.slice(2); let n = 0, step; const steps = {};
const text = (c) => typeof c === 'string' ? c : (c ?? []).map((p) => p.text ?? '').join('\n');
http.createServer((q, r) => { const bs = []; q.on('data', (d) => bs.push(d)).on('end', () => {
  if (q.method !== 'POST') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ object: 'list', data: [{ id: 'muse-spark-1.2', object: 'model' }] })); }
  let raw = Buffer.concat(bs); const enc = q.headers['content-encoding']; if (enc === 'gzip') raw = zlib.gunzipSync(raw); if (enc === 'zstd') raw = zlib.zstdDecompressSync(raw);
  const b = JSON.parse(raw); const input = Array.isArray(b.input) ? b.input : [{ role: 'user', content: b.input }];
  const all = JSON.stringify(input); const tools = (b.tools ?? []).flatMap((t) => (t.tools ?? [t]).map((x) => x.name));
  const lastUser = input.findLastIndex((i) => i.role === 'user' && text(i.content).includes('LAUNCH-NOW'));
  const after = lastUser < 0 ? [] : input.slice(lastUser + 1); let kind, call = false, say = 'ok';
  if (lastUser < 0 || !tools.includes('workflow')) { kind = all.includes('Output only that word') ? 'agent' : 'other'; say = all.includes('PONG. Output') ? 'PONG' : 'PING'; }
  else if ((step = (steps[text(input[lastUser].content).match(/LAUNCH-NOW (\w+)/)[1]] ??= { n: 0 })).n++ === 0) { kind = 'user turn'; call = true; }
  else if (step.n === 2) { kind = 'user turn'; say = 'Launched, ending my turn.'; }
  else { kind = 'follow-up'; say = 'Both agents finished: PING and PONG.'; }
  fs.appendFileSync(log, JSON.stringify({ kind, effort: b.reasoning?.effort, model: b.model, session: String(q.headers['x-tbh-session-id'] ?? '').slice(-6), call, tail: tools.includes('workflow') && !call ? JSON.stringify(input.at(-1)).slice(0, 420) : undefined, tools: n === 0 ? tools.length : undefined }) + '\n');
  if (n < 1) fs.writeFileSync(log + '.first.json', JSON.stringify(b, null, 1));
  const id = 'resp_' + ++n, seq = { n: 0 }; r.writeHead(200, { 'content-type': 'text/event-stream' });
  const e = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, sequence_number: seq.n++, ...d })}\n\n`);
  e('response.created', { response: { id, object: 'response', status: 'in_progress', model: b.model, output: [] } });
  let item; const finish = () => { e('response.output_item.done', { output_index: 0, item }); e('response.completed', { response: { id, object: 'response', status: 'completed', model: b.model, output: [item], usage: { input_tokens: 10, input_tokens_details: { cached_tokens: 0 }, output_tokens: 5, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: 15 } } }); r.end(); };
  if (call) { const args = JSON.stringify({ name: 'ping-pong', script: 'export default async function workflow(host) { await host.parallel([{ input: "Reply with the word PING. Output only that word.", label: "ping" }, { input: "Reply with the word PONG. Output only that word.", label: "pong" }]); return { status: "ok" }; }' });
    item = { type: 'function_call', id: 'fc_' + n, call_id: 'call_' + n, namespace: 'muse', name: 'workflow', arguments: args, status: 'completed' };
    e('response.output_item.added', { output_index: 0, item: { ...item, arguments: '', status: 'in_progress' } }); e('response.function_call_arguments.delta', { item_id: item.id, output_index: 0, delta: args }); e('response.function_call_arguments.done', { item_id: item.id, output_index: 0, arguments: args }); return finish(); }
  const mid = 'msg_' + n; item = { type: 'message', id: mid, role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: say, annotations: [] }] };
  e('response.output_item.added', { output_index: 0, item: { ...item, status: 'in_progress', content: [] } }); e('response.content_part.added', { item_id: mid, output_index: 0, content_index: 0, part: { type: 'output_text', text: '', annotations: [] } });
  e('response.output_text.delta', { item_id: mid, output_index: 0, content_index: 0, delta: say }); e('response.output_text.done', { item_id: mid, output_index: 0, content_index: 0, text: say });
  setTimeout(finish, kind === 'agent' ? 1500 : 50);
}); }).listen(+port, '127.0.0.1');
