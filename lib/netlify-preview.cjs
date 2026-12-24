const { mkdtemp, readFile, rm, rmdir, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createPortalHandler } = require('../server.cjs');

const databaseKey = 'cyberfest.sqlite';

async function portalResponse(portal, request, ip) {
  const { host, pathname, search } = new URL(request.url);
  const req = {
    method: request.method,
    url: pathname + search,
    headers: { ...Object.fromEntries(request.headers), host },
    socket: { remoteAddress: ip },
    async *[Symbol.asyncIterator]() { if (request.body) yield* request.body; }
  };
  const headers = new Headers();
  let status, body;
  await portal.respond(req, {
    setHeader: (name, value) => headers.set(name, value),
    writeHead: (code, values) => {
      status = code;
      for (const [name, value] of Object.entries(values)) headers.set(name, value);
    },
    end: value => { body = value; },
    get headersSent() { return status !== undefined; }
  });
  return new Response(body, { status, headers });
}

function createNetlifyPreview(getStore) {
  const failedLogins = new Map();
  return async (request, { ip } = {}) => {
    const headers = { 'Cache-Control': 'no-store' };
    try {
      const store = getStore();
      const directory = await mkdtemp(join(tmpdir(), 'cyberfest-preview-'));
      const dbPath = join(directory, databaseKey);
      try {
        for (let attempt = 0; attempt < 4; attempt++) {
          const snapshot = await store.getWithMetadata(databaseKey, { type: 'arrayBuffer', consistency: 'strong' });
          if (snapshot) await writeFile(dbPath, Buffer.from(snapshot.data));
          const portal = createPortalHandler({ dbPath, secureCookie: new URL(request.url).protocol === 'https:', singleFile: true,
            failedLogins, serveStatic: false });
          let response;
          try { response = await portalResponse(portal, request.clone(), ip); }
          finally { portal.close(); }
          if (!response.ok || (snapshot && request.method === 'GET')) return response;

          // Reapply the request to the latest snapshot if another invocation saved first.
          const data = await readFile(dbPath);
          const condition = snapshot ? { onlyIfMatch: snapshot.etag } : { onlyIfNew: true };
          const { modified } = await store.set(databaseKey, new Blob([data]), condition);
          if (modified) return response;
        }
        return Response.json({ error: 'The preview is busy saving another update. Try again.' }, { status: 503, headers });
      } finally {
        await rm(dbPath, { force: true });
        await rm(`${dbPath}-journal`, { force: true });
        await rmdir(directory);
      }
    } catch (error) {
      console.error('Cyberfest preview request failed', error);
      return Response.json({ error: 'The preview storage is temporarily unavailable.' }, { status: 503, headers });
    }
  };
}

module.exports = { createNetlifyPreview };
