import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Field, Sheet, Toggle } from '@/components/form';
import { Button, ListMessage } from '@/components/ui';
import { attempt, change, readPeople, type Rank } from '@/lib/admin';
import { useT } from '@/lib/i18n';
import { forget, useLoad } from '@/lib/use-load';

function Form({ rank }: { rank?: Rank }) {
  const t = useT();
  const [name, setName] = useState(rank?.name ?? '');
  const [rights, setRights] = useState({
    download: rank?.download ?? true, upload: rank?.upload ?? false, delete: rank?.delete ?? false, torrents: rank?.torrents ?? false,
  });
  const [isBusy, setBusy] = useState(false);
  const toggle = (right: keyof typeof rights) => (value: boolean) => setRights((now) => ({ ...now, [right]: value }));

  async function finish(work: () => Promise<unknown>) {
    setBusy(true);
    const isDone = await attempt(work);
    setBusy(false);
    if (!isDone) return;
    forget('people');
    router.back();
  }
  const save = () => finish(() => change('saveRank', {
    ...(rank && { id: rank.id }), name,
    ...Object.fromEntries(Object.entries(rights).filter(([, isOn]) => isOn).map(([right]) => [right, 'on'])),
  }));
  const remove = () => Alert.alert(t('Delete this rank?'), rank?.name, [
    { text: t('Cancel'), style: 'cancel' },
    { text: t('Delete'), style: 'destructive', onPress: () => void finish(() => change('deleteRank', { id: rank!.id })) },
  ]);

  return (
    <>
      <Field label={t('Name')} value={name} onChangeText={setName} maxLength={40} />
      <Toggle label={t('Download')} value={rights.download} onChange={toggle('download')} />
      <Toggle label={t('Upload')} value={rights.upload} onChange={toggle('upload')} />
      <Toggle label={t('Delete')} value={rights.delete} onChange={toggle('delete')} />
      <Toggle label={t('Torrents')} value={rights.torrents} onChange={toggle('torrents')} />
      <Button title={t('Save')} icon="check" kind="primary" busy={isBusy} disabled={!name.trim()} onPress={() => void save()} />
      {rank && <Button title={t('Delete')} icon="trash" kind="danger" disabled={isBusy} onPress={remove} />}
    </>
  );
}

export default function RankScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, error, pull } = useLoad('people', readPeople);
  const rank = data?.ranks.find((item) => String(item.id) === id);
  return (
    <Sheet title={id ? t('Rank') : t('New rank')} note={t('A rank says what its users may do at most. What they see is decided by sharing.')}>
      {id && !rank ? <ListMessage error={error} isLoading={!data} text={t('This no longer exists, or it is no longer shared with you.')} onRetry={pull} /> : <Form rank={rank} />}
    </Sheet>
  );
}
