import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { XmdError } from './types/errors.js';

const path = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'xmd', 'config.json');
export interface Config {
  vault?: string;
  'download-images'?: boolean;
  obsidian?: boolean;
}

export async function loadConfig(): Promise<Config> {
  try {
    const data = JSON.parse(await readFile(path, 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        (data.vault !== undefined && (typeof data.vault !== 'string' || !data.vault.trim())) ||
        ['download-images', 'obsidian'].some(k => k in data && typeof data[k] !== 'boolean')) {
      throw new Error('Invalid settings');
    }
    return data;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw new XmdError(`Cannot read ${path}: ${(err as Error).message}`);
  }
}

export async function configure(args: string[], config: Config) {
  const [action, key, value] = args;
  if (!args.length || (action === 'list' && args.length === 1)) {
    console.log(`Config: ${path}`);
    console.log('vault:', config.vault ?? '(not set)');
    console.log('obsidian:', config.obsidian ?? !!config.vault);
    console.log('download-images:', config['download-images'] ?? !!config.vault);
    return;
  }
  if (key !== 'vault' && key !== 'download-images' && key !== 'obsidian') {
    throw new XmdError('Expected vault, download-images or obsidian.');
  }
  if (action === 'unset' && args.length === 2) delete config[key];
  else if (action === 'set' && args.length === 3 && value.trim()) {
    if (key === 'vault') {
      config.vault = resolve(value.replace(/^~(?=\/|$)/, () => homedir()));
    } else {
      if (!['true', 'false'].includes(value)) throw new XmdError('Expected true or false.');
      config[key] = value === 'true';
    }
  } else throw new XmdError('Usage: xmd config set <key> <value> | unset <key>');
  await mkdir(dirname(path), { recursive: true });
  const temp = path + '.' + process.pid + '.tmp';
  await writeFile(temp, JSON.stringify(config, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  await rename(temp, path);
  await configure([], config);
}
