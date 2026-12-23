import { router, Stack } from 'expo-router';
import { SkyList } from '@/components/sky-list';
import { IconButton, Row } from '@/components/ui';
import { change, readPeople, useAttempt, type Invite } from '@/lib/admin';
import { formatDate, useT } from '@/lib/i18n';
import { useLoad } from '@/lib/use-load';

export default function InvitesScreen() {
  const t = useT();
  const people = useLoad('people', readPeople);
  const run = useAttempt(people.reload);
  const revoke = ({ id, note, rank }: Invite) => run(() => change('revokeInvite', { id }), {
    title: t('Revoke this invite?'), note: note || rank, button: t('Revoke'),
  });
  return (
    <>
      <Stack.Screen options={{ title: t('Invites'), headerRight: () => <IconButton icon="plus" label={t('New invite')} onPress={() => router.push('/invite')} /> }} />
      <SkyList
        load={people}
        items={people.data?.invites}
        keyOf={({ id }) => String(id)}
        empty={t('No invites yet. With one, a new person can make an account.')}
        renderItem={(invite, edges) => (
          <Row
            {...edges} icon="key" title={invite.note || invite.rank}
            note={[
              t('{uses} of {max} used', { uses: invite.uses, max: invite.maxUses }),
              invite.expired ? t('Expired') : t('Until {date}', { date: formatDate(invite.expiresAt) }),
            ].join(' · ')}
            onPress={() => revoke(invite)}
          />
        )}
      />
    </>
  );
}
