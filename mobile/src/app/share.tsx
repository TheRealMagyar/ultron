import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Sheet, Toggle } from '@/components/form';
import { Button, ListMessage } from '@/components/ui';
import { attempt, readShares, saveShares, type Place, type Subject } from '@/lib/admin';
import { ApiError } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { FONT, themed } from '@/lib/theme';
import { forget, useLoad } from '@/lib/use-load';

export default function ShareScreen() {
  const t = useT();
  const styles = useStyles();
  const { bucket = '', path = '', hash, name = '' } = useLocalSearchParams<{ bucket?: string; path?: string; hash?: string; name?: string }>();
  const place: Place = hash ? { kind: 'torrent', hash } : { kind: 'file', bucket, path };
  const key = `shares ${hash ?? `${bucket}/${path}`}`;
  const { data, error, pull } = useLoad(key, async () => {
    const result = await readShares(place);
    if (!result.data) throw new ApiError('missing');
    return result.data;
  });
  const [edited, setRows] = useState<Subject[] | null>(null);
  const [isBusy, setBusy] = useState(false);
  const rows = edited ?? data;
  const isFolder = !hash && (path === '' || path.endsWith('/'));
  const rights = [
    ['download', t('Download')] as const,
    ...(isFolder ? [['upload', t('Upload')] as const] : []),
    ...(hash ? [] : [['delete', t('Delete')] as const]),
  ];

  const set = (index: number, right: 'see' | 'download' | 'upload' | 'delete', value: boolean) => setRows(rows!.map((row, at) => {
    if (at !== index) return row;
    // Seeing comes first: without it nothing else is worth anything.
    if (right === 'see') return { ...row, see: value, download: value && row.allowed.download, upload: false, delete: false };
    return { ...row, [right]: value, see: row.see || value };
  }));

  async function save() {
    setBusy(true);
    const isDone = await attempt(() => saveShares(place, rows!));
    setBusy(false);
    if (!isDone) return;
    forget(key);
    forget('links');
    router.back();
  }

  return (
    <Sheet title={t('Sharing')} note={name}>
      {rows ? rows.map((row, index) => (
        <View key={`${row.kind} ${row.id}`} style={styles.card}>
          <Text style={styles.kind}>{row.kind === 'rank' ? t('Everyone with this rank') : t('User')}</Text>
          <Toggle
            label={row.name}
            note={!row.allowed.see ? t('The rank does not allow this') : row.inherited.see ? t('Already sees it through a folder or the rank') : undefined}
            value={row.see} disabled={!row.allowed.see && !row.see} onChange={(value) => set(index, 'see', value)}
          />
          {row.see && rights.map(([right, label]) => (
            <Toggle
              key={right} label={label} value={row[right]} disabled={!row.allowed[right] && !row[right]}
              note={row.allowed[right] ? undefined : t('The rank does not allow this')}
              onChange={(value) => set(index, right, value)}
            />
          ))}
        </View>
      )) : <ListMessage error={error} isLoading text="" onRetry={pull} />}
      {rows && <Button title={t('Save')} icon="check" kind="primary" busy={isBusy} disabled={!edited} onPress={() => void save()} />}
    </Sheet>
  );
}

const useStyles = themed((colors) => ({
  card: { gap: 4, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
  kind: { color: colors.muted, fontFamily: FONT.medium, fontSize: 13 },
}));
