import { router, Stack, type Href } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import type { IconName } from '@/components/icon';
import { Panel } from '@/components/panel';
import { Sky, Title } from '@/components/sky';
import { ListMessage, Progress, Row } from '@/components/ui';
import { readStatus } from '@/lib/admin';
import { formatSize, useT, type Text as Key } from '@/lib/i18n';
import { FONT, themed, TINTS, useColors } from '@/lib/theme';
import { useLoad } from '@/lib/use-load';

// Slow enough to cost nearly nothing, and only while this screen is visible.
const REFRESH_MS = 15_000;
const HOT = 80;

const PAGES: { icon: IconName & keyof typeof TINTS; title: Key; href: Href }[] = [
  { icon: 'people', title: 'Users', href: '/manage/users' },
  { icon: 'rank', title: 'Ranks', href: '/manage/ranks' },
  { icon: 'key', title: 'Invites', href: '/manage/invites' },
  { icon: 'share', title: 'Links and sharing', href: '/manage/links' },
  { icon: 'list', title: 'Activity', href: '/manage/activity' },
  { icon: 'database', title: 'Databases', href: '/manage/databases' },
  { icon: 'projects', title: 'Projects', href: '/manage/projects' },
];

function Meter({ name, text, value }: { name: string; text: string; value: number }) {
  const styles = useStyles();
  return (
    <View style={styles.meter}>
      <View style={styles.line}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.value}>{text}</Text>
      </View>
      <Progress value={value} />
    </View>
  );
}

export default function ManageScreen() {
  const styles = useStyles();
  const colors = useColors();
  const t = useT();
  const { data, error, pulling, pull } = useLoad('status', readStatus, () => REFRESH_MS);
  const days = Math.floor((data?.uptime ?? 0) / 86_400);
  const hours = Math.floor(((data?.uptime ?? 0) % 86_400) / 3600);
  const { cpu = null, memory, storage, temperature = null } = data ?? {};
  return (
    <>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={colors.accent} />}
      >
        <Sky />
        <Title text={t('Manage')} note={data ? t('Running for {days} days and {hours} hours', { days, hours }) : undefined} />
        {data ? (
          <Panel style={styles.panel}>
            {cpu !== null && <Meter name={t('Processor')} text={`${cpu}%`} value={cpu / 100} />}
            {memory && <Meter name={t('Memory')} text={`${formatSize(memory.used)} / ${formatSize(memory.total)}`} value={memory.used / memory.total} />}
            {storage && <Meter name={t('Storage')} text={t('{size} free', { size: formatSize(storage.free) })} value={storage.used / storage.total} />}
            {temperature !== null && (
              <View style={styles.line}>
                <Text style={styles.name}>{t('Temperature')}</Text>
                <Text style={[styles.value, temperature >= HOT && { color: colors.danger }]}>{Math.round(temperature)} °C</Text>
              </View>
            )}
            {data.lowVoltage && <Text style={styles.warning}>{t('The Pi gets too little power right now. A stronger power supply helps.')}</Text>}
          </Panel>
        ) : <View style={styles.wait}><ListMessage error={error} isLoading text="" onRetry={pull} /></View>}
        {PAGES.map(({ icon, title, href }, index) => (
          <Row
            key={title} icon={icon} title={t(title)} chevron onPress={() => router.push(href)}
            isFirst={index === 0} isLast={index === PAGES.length - 1}
          />
        ))}
      </ScrollView>
    </>
  );
}

const useStyles = themed((colors) => ({
  panel: { marginHorizontal: 14, marginBottom: 18, gap: 15 },
  wait: { minHeight: 200 },
  meter: { gap: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  name: { color: colors.muted, fontFamily: FONT.medium, fontSize: 15 },
  value: { color: colors.text, fontSize: 15, fontVariant: ['tabular-nums'] },
  warning: { color: colors.danger, fontSize: 14, lineHeight: 20 },
}));
