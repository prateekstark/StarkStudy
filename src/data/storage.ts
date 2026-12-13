/**
 * Persistence adapter.
 * - Web preview: localStorage.
 * - Android/iOS: a JSON file in the app's document directory (expo-file-system),
 *   which survives restarts without an extra dependency.
 * - If neither is available the session keeps working in memory.
 */
import { Platform } from 'react-native';

export interface StoreDriver {
  name: 'file' | 'localStorage' | 'memory';
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

type FsFile = {
  exists: boolean;
  text(): Promise<string>;
  write(content: string): void | Promise<void>;
  create(options?: { intermediates?: boolean; overwrite?: boolean }): void;
  delete(): void;
};
type FsDirectory = { exists: boolean; create(options?: { intermediates?: boolean; idempotent?: boolean }): void };
type FsModule = {
  File: new (parent: unknown, name: string) => FsFile;
  Directory: new (parent: unknown, name: string) => FsDirectory;
  Paths: { document: unknown };
};

function fileDriver(): StoreDriver | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('expo-file-system') as FsModule;
    const dir = new fs.Directory(fs.Paths.document, 'starkstudy');
    if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
    const fileFor = (key: string) => new fs.File(dir, `${key}.json`);
    return {
      name: 'file',
      async getItem(key) {
        const file = fileFor(key);
        if (!file.exists) return null;
        return await file.text();
      },
      async setItem(key, value) {
        const file = fileFor(key);
        if (!file.exists) file.create({ intermediates: true });
        await file.write(value);
      },
      async removeItem(key) {
        const file = fileFor(key);
        if (file.exists) file.delete();
      },
    };
  } catch {
    return null;
  }
}

function webDriver(): StoreDriver | null {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return null;
    return {
      name: 'localStorage',
      async getItem(key) {
        return ls.getItem(key);
      },
      async setItem(key, value) {
        ls.setItem(key, value);
      },
      async removeItem(key) {
        ls.removeItem(key);
      },
    };
  } catch {
    return null;
  }
}

function memoryDriver(): StoreDriver {
  const mem = new Map<string, string>();
  return {
    name: 'memory',
    async getItem(key) {
      return mem.get(key) ?? null;
    },
    async setItem(key, value) {
      mem.set(key, value);
    },
    async removeItem(key) {
      mem.delete(key);
    },
  };
}

export const driver: StoreDriver =
  (Platform.OS === 'web' ? webDriver() : fileDriver()) ?? memoryDriver();

export const load = (key: string) => driver.getItem(key);
export const save = (key: string, value: string) => driver.setItem(key, value);
export const clear = (key: string) => driver.removeItem(key);
