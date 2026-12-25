// Checks the limit of a deployed judge demo with your access code, without showing or storing the code.
// How: open the site, choose "I have an access code", type the code into its field, open the browser's console, paste this whole file, press Enter.
// It reads the code from that field, sends it only to this site, and prints results only. It sends one fictional sentence 9 times: 7 are counted, 2 refused.
(async () => {
  const code = document.querySelector('.code input')?.value.trim(); if (!code) return console.log('First type your access code into the field on the page, then paste this again.');
  const t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(1)} s`, wait = ms => new Promise(r => setTimeout(r, ms));
  const send = async () => { const r = await fetch('/api/extract', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'The hallway is 100 cm wide.', consent: true, adult: true, code }) }), e = (await r.json().catch(() => ({}))).error ?? ''; return r.status === 200 ? 'accepted' : r.status === 502 ? 'accepted, but Gemini failed' : r.status === 429 && /Too many requests/.test(e) ? 'refused: too many' : `${r.status} ${e || 'no message from LastTurn'}`; };
  const ok = x => x.startsWith('accepted'), no = x => x === 'refused: too many', say = (n, good, d) => console.log(`${good ? 'PASS' : 'FAIL'}  ${n}: ${d}`);
  console.log('Waiting 61 s first, so that earlier messages do not count. Keep this tab open. It takes a little over two minutes.'); await wait(61000);
  const one = await send(); if (!ok(one)) return say('First message', false, `${one} (${at()}). Stopped.`);
  const first = Date.now(), rest = await Promise.all(Array.from({ length: 6 }, send)), all = [one, ...rest];
  say('Seven messages, six of them at the same moment', all.filter(ok).length === 6 && all.filter(no).length === 1, `${all.filter(ok).length} accepted, ${all.filter(no).length} refused (${at()})${all.some(x => !ok(x) && !no(x)) ? ' ' + all.filter(x => !ok(x) && !no(x)).join() : ''}`);
  await wait(Math.max(0, 40000 - (Date.now() - first))); const mid = await send(); say('Still refused 40 s later', no(mid), `${mid} (${at()})`);
  await wait(Math.max(0, 66000 - (Date.now() - first))); const late = await send(); say('Works again after one minute', ok(late), `${late} (${at()})`);
})();
