import { useState } from 'react';
import { Share, Text } from 'react-native';
import { Field, Pills, Sheet } from '@/components/form';
import { Button, ListMessage } from '@/components/ui';
import { attempt, change, readPeople } from '@/lib/admin';
import { useT } from '@/lib/i18n';
import { useColors } from '@/lib/theme';
import { forget, useLoad } from '@/lib/use-load';

export default function InviteScreen() {
  const t = useT();
  const colors = useColors();
  const { data, error, pull } = useLoad('people', readPeople);
  const [note, setNote] = useState('');
  const [uses, setUses] = useState(1);
  const [days, setDays] = useState(7);
  const [chosen, setRank] = useState<number | null>(null);
  const [link, setLink] = useState('');
  const [isBusy, setBusy] = useState(false);
  // Nobody becomes an admin because the first rank of the list was left as it was.
  const rank = chosen ?? data?.ranks.find((item) => !item.admin)?.id ?? 0;

  async function create() {
    setBusy(true);
    await attempt(async () => {
      const result = await change<{ link: string }>('createInvite', { note: note.trim(), uses, days, rank });
      if (result.data) {
        setLink(result.data.link);
        forget('people');
      }
      return result;
    });
    setBusy(false);
  }

  if (link) {
    return (
      <Sheet title={t('New invite')} note={t('Send this link now, because it is shown only once.')}>
        <Text selectable style={{ color: colors.text, fontSize: 15 }}>{link}</Text>
        <Button title={t('Send the link')} icon="share" kind="primary" onPress={() => void Share.share({ message: link }).catch(() => {})} />
      </Sheet>
    );
  }
  return (
    <Sheet title={t('New invite')} note={t('With the link of the invite, a new person can make an account.')}>
      {data ? (
        <>
          <Field label={t('Note, for example a name')} value={note} onChangeText={setNote} maxLength={100} />
          <Pills label={t('Rank')} value={rank} onChange={setRank} options={data.ranks.map((item) => [item.id, item.name] as const)} />
          <Pills label={t('How many people?')} value={uses} onChange={setUses} options={[1, 2, 5, 10].map((count) => [count, String(count)] as const)} />
          <Pills label={t('How long should it work?')} value={days} onChange={setDays} options={[[1, t('1 day')], [7, t('7 days')], [30, t('30 days')]]} />
          <Button title={t('Create a link')} icon="key" kind="primary" busy={isBusy} disabled={!rank} onPress={() => void create()} />
        </>
      ) : <ListMessage error={error} isLoading text="" onRetry={pull} />}
    </Sheet>
  );
}
