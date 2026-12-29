import type { FakeCloud } from './cloud';
import { CloudError } from '../../src/core/cloud/errors';

const answer = (status: number, body: unknown = null) => ({
  status, json: async () => { if (body === null) throw new Error('no JSON'); return body; }, text: async () => String(body),
});

/** The API over HTTP, as src/functions/README.md describes it, on top of the backups in `cloud`. */
export const fetchFrom = (cloud: FakeCloud) => async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
  const [, id, name] = /^https:\/\/cloud\.draf\.run\/api\/backups\/([\w-]{22})(?:\/files\/([\w-]{22}))?$/.exec(url)!;
  const access = { id: id!, accessKey: init.headers['X-Draf-Access-Key']! };
  const backup = cloud.backups.get(id!);
  const isKnown = name !== undefined && backup?.files.has(name);
  const { server } = cloud;
  try {
    if (name === undefined) {
      if (init.method === 'GET') return answer(200, { files: await server.open(access) });
      await (init.method === 'PUT' ? server.create(access) : server.close(access));
      return answer(204);
    }
    if (init.method === 'GET') {
      const content = await server.read(access, name);
      return content === null ? answer(404, { error: 'no_file' }) : answer(200, content);
    }
    if (init.method === 'DELETE') await server.remove(access, name);
    else await server.add(access, name, init.body!);
    return init.method === 'PUT' && isKnown ? answer(409, { error: 'exists' }) : answer(204);
  } catch (error) {
    const code = error instanceof CloudError ? error.code : 'offline';
    if (code === 'missing') return answer(404, { error: 'not_found' });
    if (code === 'closed') return answer(410, { error: 'closed' });
    if (code === 'full') return answer(413, { error: 'full' });
    if (code === 'refused') return answer(503, { error: 'off' });
    throw new TypeError('Network request failed');
  }
};
