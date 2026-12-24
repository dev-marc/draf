import { BackupError, type BackupErrorCode } from '../../src/core/backup';
import type { ZipReader, ZipWriter } from '../../src/core/ports';

/** A password-protected zip in memory. */
export class FakeZip implements ZipReader, ZipWriter {
  readonly content = new Map<string, string>();
  readonly broken = new Map<string, BackupErrorCode>();
  free = 1e12;
  reads = 0;
  constructor(readonly password = 'right') {}

  add = async (files: { name: string; content: string }[]) => {
    files.forEach((f) => this.content.set(f.name, f.content));
  };
  files = async () => [...this.content].map(([name, text]) => ({ name, size: text.length }));
  freeSpace = () => this.free;
  read = async (name: string, password: string) => {
    this.reads++;
    const code = this.broken.get(name);
    if (code) throw new BackupError(code);
    if (password !== this.password) throw new BackupError('wrongPassword');
    return this.content.get(name)!;
  };
}
