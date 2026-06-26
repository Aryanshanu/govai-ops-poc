// Tiny Server-Sent Events broadcaster.
// Clients subscribe at GET /api/events; the rest of the app calls broadcast() on mutations.

const clients = new Set();

function subscribe(req, res) {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  const clientId = Math.random().toString(36).slice(2);
  const client = { id: clientId, res };
  clients.add(client);

  // Welcome + heartbeat so proxies don't drop the connection.
  send(res, 'hello', { clientId, at: new Date().toISOString() });
  const heartbeat = setInterval(() => {
    try { res.write(': ping\n\n'); } catch { /* will clean up on close */ }
  }, 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

function broadcast(event, payload) {
  for (const c of clients) {
    try { send(c.res, event, payload); }
    catch { clients.delete(c); }
  }
}

function send(res, event, payload) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

module.exports = { subscribe, broadcast };
