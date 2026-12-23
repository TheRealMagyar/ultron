import { getDocumentAsync } from 'expo-document-picker';
import { launchImageLibraryAsync, UIImagePickerPreferredAssetRepresentationMode } from 'expo-image-picker';
import { useState } from 'react';
import { Alert } from 'react-native';
import { useT } from '@/lib/i18n';
import { baseName } from '@/lib/kinds';
import { upload, type Picked } from '@/lib/transfers';
import { Menu } from './menu';
import { IconButton } from './ui';

async function pickMedia(): Promise<Picked[]> {
  // The system's own picker: the app sees only what the person chose, so it needs no permission.
  // The originals are sent. Converting them would cost time, battery and quality.
  const { assets } = await launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    allowsMultipleSelection: true,
    quality: 1,
    preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Current,
  });
  return (assets ?? []).map(({ uri, fileName }) => ({ uri, name: fileName ?? baseName(uri) }));
}

async function pickDocuments(): Promise<Picked[]> {
  const { assets } = await getDocumentAsync({ multiple: true });
  return (assets ?? []).map(({ uri, name }) => ({ uri, name }));
}

export function UploadButton({ bucket, folder }: { bucket: string; folder: string }) {
  const t = useT();
  const [isOpen, setOpen] = useState(false);
  const choose = (pick: () => Promise<Picked[]>) => () => {
    setOpen(false);
    // iOS cannot open the picker while the menu is still closing.
    setTimeout(() => {
      pick().then((files) => upload(bucket, folder, files)).catch(() => Alert.alert(t('The file could not be read.')));
    }, 400);
  };
  return (
    <>
      <IconButton icon="upload" label={t('Upload')} onPress={() => setOpen(true)} />
      {isOpen && (
        <Menu
          title={t('Upload')}
          onClose={() => setOpen(false)}
          items={[
            { title: t('Pictures and videos'), icon: 'image', onPress: choose(pickMedia) },
            { title: t('Other files'), icon: 'file', onPress: choose(pickDocuments) },
          ]}
        />
      )}
    </>
  );
}
