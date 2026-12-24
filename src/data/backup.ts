/** Saves and opens backup files: a folder picker on phones, a download on the web. */
import { Platform } from 'react-native';

type PickedFile = { text(): Promise<string>; write(content: string): void | Promise<void> };
type PickedDirectory = { createFile(name: string, mime: string | null): PickedFile };
type FsModule = {
  Directory: { pickDirectoryAsync(): Promise<PickedDirectory> };
  File: {
    pickFileAsync(options: { mimeTypes: string[] }): Promise<{ canceled: boolean; result: PickedFile | null }>;
  };
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = () => require('expo-file-system') as FsModule;

export async function saveBackup(name: string, text: string): Promise<void> {
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  const dir = await fs().Directory.pickDirectoryAsync();
  await dir.createFile(name, 'application/json').write(text);
}

/** Text of the chosen file, or null when the picker was closed. */
export async function openBackup(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.onchange = () => {
        const file = input.files?.[0];
        if (file) file.text().then(resolve, reject);
        else resolve(null);
      };
      input.oncancel = () => resolve(null);
      input.click();
    });
  }
  const picked = await fs().File.pickFileAsync({
    mimeTypes: ['application/json', 'application/octet-stream', 'text/plain'],
  });
  return picked.canceled || !picked.result ? null : picked.result.text();
}
