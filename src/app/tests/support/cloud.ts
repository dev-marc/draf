import type { CloudCrypto, CloudPasswords, CloudServer } from '../../src/core/ports';
import { CloudError, cloudErrorOf } from '../../src/core/cloud/errors';

const { createCipheriv, createDecipheriv, createHash, randomBytes } = process.getBuiltinModule('node:crypto');

/** Real encryption in the format of the app. */
export const nodeCrypto: CloudCrypto = {
  sha256: async (bytes) => new Uint8Array(createHash('sha256').update(bytes).digest()),
  async encrypt(text, key, context) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, nonce).setAAD(Buffer.from(context));
    return Buffer.concat([nonce, cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()]).toString('base64');
  },
  async decrypt(content, key, context) {
    const bytes = Buffer.from(content, 'base64');
    const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12)).setAAD(Buffer.from(context)).setAuthTag(bytes.subarray(-16));
    return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]).toString('utf8');
  },
};

type Online = { accessKey: string; closed: boolean; files: Map<string, string> };

/** Answers like the API: see src/functions/README.md. */
export class FakeCloud {
  backups = new Map<string, Online>();
  /** Everything that reached it, as text. */
  requests: { method: string; id: string; accessKey: string; name?: string; content?: string }[] = [];
  mode: 'ok' | 'offline' | 'answerLost' | 'off' | 'full' = 'ok';
  /** Called before each request. */
  before: ((method: string) => void | Promise<void>) | null = null;
  cancelled = 0;

  methods = (): string[] => this.requests.map(({ method }) => method);
  files = (id: string): Map<string, string> => this.backups.get(id)!.files;
  get only(): string { if (this.backups.size !== 1) throw new Error('not one backup'); return [...this.backups.keys()][0]!; }

  private async handle<T>(method: string, access: { id: string; accessKey: string }, work: (backup: Online | undefined) => T, extra = {}): Promise<T> {
    // Only what is sent.
    this.requests.push({ method, id: access.id, accessKey: access.accessKey, ...extra });
    await this.before?.(method);
    if (this.mode === 'offline') throw new CloudError('offline');
    const backup = this.backups.get(access.id);
    if (!backup && method !== 'create') throw cloudErrorOf(404, 'not_found');
    if (backup && backup.accessKey !== access.accessKey) throw cloudErrorOf(403, 'wrong_key');
    if (backup?.closed && method !== 'close') throw cloudErrorOf(410, 'closed');
    if (this.mode === 'off' && (method === 'add' || (method === 'create' && !backup))) throw cloudErrorOf(503, 'off');
    if (this.mode === 'full' && method === 'add') throw cloudErrorOf(413, 'full');
    const answer = work(backup);
    if (this.mode === 'answerLost') throw new CloudError('offline');
    return answer;
  }

  server: CloudServer = {
    create: (b) => this.handle('create', b, (backup) => {
      if (!backup) this.backups.set(b.id, { accessKey: b.accessKey, closed: false, files: new Map() });
    }),
    open: (b) => this.handle('open', b, (backup) => [...backup!.files.keys()]),
    close: (b) => this.handle('close', b, (backup) => { backup!.closed = true; backup!.files.clear(); }),
    add: (b, name, content) => this.handle('add', b, (backup) => {
      if (!backup!.files.has(name)) backup!.files.set(name, content);
    }, { name, content }),
    read: (b, name) => this.handle('read', b, (backup) => backup!.files.get(name) ?? null, { name }),
    remove: (b, name) => this.handle('remove', b, (backup) => { backup!.files.delete(name); }, { name }),
    cancel: () => { this.cancelled++; },
  };
}

export class FakePasswords implements CloudPasswords {
  saved = new Map<string, string>();
  broken = false;
  load = async (id: string) => (this.broken ? null : this.saved.get(id) ?? null);
  save = async (id: string, password: string) => {
    if (this.broken) throw new Error('password_not_saved');
    this.saved.set(id, password);
  };
  remove = async (id: string) => { this.saved.delete(id); };
}
