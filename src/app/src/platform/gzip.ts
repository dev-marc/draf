import { requireOptionalNativeModule } from 'expo';
import type { File } from 'expo-file-system';

/** In modules/gzip. */
const native = requireOptionalNativeModule<{ unpack: (source: string, target: string, maxBytes: number) => Promise<void> }>('DrafGzip');

/** Throws when the file is damaged, or larger than the limit once unpacked. */
export async function gunzip(source: File, target: File, maxBytes: number): Promise<void> {
  if (!native) throw new Error('no_gzip');
  await native.unpack(source.uri, target.uri, maxBytes);
}
