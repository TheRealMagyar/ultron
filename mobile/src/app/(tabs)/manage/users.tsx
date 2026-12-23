import { Stack } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';
import { Ask } from '@/components/ask';
import { Menu } from '@/components/menu';
import { SkyList } from '@/components/sky-list';
import { Row } from '@/components/ui';
import { attempt, change, readPeople, useAttempt, type Person } from '@/lib/admin';
import { formatTime, useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { useLoad } from '@/lib/use-load';

type Open = { what: 'menu' | 'rank' | 'email'; person: Person };

export default function UsersScreen() {
  const t = useT();
  const session = useSession();
  const people = useLoad('people', readPeople);
  const run = useAttempt(people.reload);
  const [open, setOpen] = useState<Open | null>(null);
  const ranks = people.data?.ranks ?? [];
  const nameOf = (id: number) => ranks.find((rank) => rank.id === id)?.name ?? '';
  const person = open?.person;

  // iOS shows nothing over a menu that is still closing.
  const later = (work: (chosen: Person) => void) => () => {
    setOpen(null);
    setTimeout(() => work(person!), 400);
  };
  const sendReset = ({ id }: Person) => void attempt(async () => {
    const result = await change<string>('makeResetLink', { id });
    if (result.data) await Share.share({ message: result.data });
    return result;
  });

  return (
    <>
      <Stack.Screen options={{ title: t('Users') }} />
      <SkyList
        load={people}
        items={people.data?.users}
        keyOf={({ id }) => String(id)}
        empty={t('Nobody has registered yet.')}
        renderItem={(item, edges) => (
          <Row
            {...edges}
            icon="user"
            title={item.username}
            note={[
              nameOf(item.rankId),
              item.disabled ? t('Disabled') : item.lastLogin ? formatTime(item.lastLogin) : t('Has not signed in yet'),
            ].join(' · ')}
            onPress={() => setOpen({ what: 'menu', person: item })}
            chevron
          />
        )}
      />
      {open?.what === 'menu' && person && (
        <Menu
          title={person.username}
          onClose={() => setOpen(null)}
          items={[
            { title: t('Change the rank'), icon: 'rank' as const, onPress: later((chosen) => setOpen({ what: 'rank', person: chosen })) },
            { title: t('Change the email address'), icon: 'mail' as const, onPress: later((chosen) => setOpen({ what: 'email', person: chosen })) },
            { title: t('Send a password reset link'), icon: 'key' as const, onPress: later(sendReset) },
            person.twoFactor && person.username !== session?.user.username && {
              title: t('Turn off two-factor sign-in'), icon: 'rank' as const,
              onPress: later(({ id, username }) => run(() => change('endUserTwoFactor', { id }), {
                title: t('Turn off two-factor sign-in?'), note: username, button: t('Turn off'),
              })),
            },
            person.disabled
              ? { title: t('Enable'), icon: 'check' as const, onPress: later(({ id }) => run(() => change('setUserDisabled', { id, disabled: false }))) }
              : {
                title: t('Disable'), icon: 'power' as const,
                onPress: later(({ id, username }) => run(() => change('setUserDisabled', { id, disabled: true }), {
                  title: t('Disable this user?'), note: username, button: t('Disable'),
                })),
              },
            {
              title: t('Delete'), icon: 'trash' as const, danger: true,
              onPress: later(({ id, username }) => run(() => change('deleteUser', { id }), {
                title: t('Delete this user?'), note: username, button: t('Delete'),
              })),
            },
          ].filter((item) => !!item)}
        />
      )}
      {open?.what === 'rank' && (
        <Menu
          title={t('Change the rank')}
          onClose={() => setOpen(null)}
          items={ranks.map((rank) => ({
            title: rank.id === person?.rankId ? `${rank.name} ✓` : rank.name,
            icon: 'rank',
            onPress: later(({ id }) => run(() => change('setUserRank', { id, rank: rank.id }))),
          }))}
        />
      )}
      {open?.what === 'email' && person && (
        <Ask
          title={t('Change the email address')} button={t('Save')} initial={person.email ?? ''} keyboardType="email-address"
          onSubmit={(email) => run(() => change('setUserEmail', { id: person.id, email }))}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}
