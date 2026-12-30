import { BackupError, type BackupErrorCode } from '../../src/core/backup';
import type { ZipImages, ZipReader, ZipWriter } from '../../src/core/ports';

/** A zip in memory, without a password when that is null. */
export class FakeZip implements ZipReader, ZipWriter, ZipImages {
  readonly content = new Map<string, string>();
  readonly broken = new Map<string, BackupErrorCode>();
  free = 1e12;
  reads = 0;
  constructor(readonly password: string | null = 'right') {}

  add = async (files: Parameters<ZipWriter['add']>[0]) => {
    files.forEach((f) => this.content.set(f.name, 'image' in f ? `jpeg of ${f.image}` : f.content));
  };
  files = async () => [...this.content].map(([name, text]) => ({ name, size: text.length, isEncrypted: this.password !== null }));
  freeSpace = () => this.free;
  read = async (name: string, password: string | null) => {
    this.reads++;
    const code = this.broken.get(name);
    if (code) throw new BackupError(code);
    if (password !== this.password) throw new BackupError('wrongPassword');
    return this.content.get(name)!;
  };
  /** The new name tells what is in it. */
  readImage = async (name: string, password: string | null) => `new ${await this.read(name, password)}`;
}
