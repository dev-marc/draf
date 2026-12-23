import { AndroidConfig, withAndroidManifest, withDangerousMod, type ConfigPlugin } from 'expo/config-plugins';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FILE = 'data_extraction_rules';
const DOMAINS = [
  'root',
  'file',
  'database',
  'sharedpref',
  'external',
  'device_root',
  'device_file',
  'device_database',
  'device_sharedpref',
];

const excludes = DOMAINS.map((domain) => `    <exclude domain="${domain}" path="." />`).join('\n');
const rules = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${excludes}
  </cloud-backup>
  <device-transfer>
${excludes}
  </device-transfer>
</data-extraction-rules>
`;

/** Runs stay on this phone: allowBackup alone does not stop phone-to-phone transfer. */
const withNoBackup: ConfigPlugin = (config) => {
  config = withDangerousMod(config, [
    'android',
    (mod) => {
      const folder = join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, `${FILE}.xml`), rules);
      return mod;
    },
  ]);
  return withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    application.$['android:allowBackup'] = 'false';
    application.$['android:dataExtractionRules'] = `@xml/${FILE}`;
    return mod;
  });
};

export default withNoBackup;
