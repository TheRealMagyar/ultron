import { router } from 'expo-router';
import { Platform } from 'react-native';
import { baseName, kindOf } from './kinds';
import { download } from './transfers';

export type Openable = { name: string; path: string; size: number };

// The pictures to swipe through. They are not in the address of the screen, because a folder can hold thousands.
let pictures: Openable[] = [];
export const currentPictures = () => pictures;

/** Opens a file on the screen that suits it. "around" is the folder it is in. */
export function openFile(file: Openable, around: Openable[]) {
  const kind = kindOf(file.name, Platform.OS);
  if (kind === 'image') {
    pictures = around.filter((item) => kindOf(item.name, Platform.OS) === 'image');
    router.push({ pathname: '/pictures', params: { index: Math.max(0, pictures.indexOf(file)) } });
  } else if (kind === 'video' || kind === 'audio') {
    router.push({ pathname: '/player', params: { path: file.path, name: baseName(file.name), kind } });
  } else {
    download(file.path, file.name, file.size, 'open');
  }
}
