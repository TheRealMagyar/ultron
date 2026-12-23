import { NativeTabs } from 'expo-router/native-tabs';
import { TransferBar, useShownTransfer } from '@/components/transfer-bar';
import { HAS_GLASS } from '@/lib/glass';
import { useT } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { FONT, useColors } from '@/lib/theme';

/** The system's own tab bar. On iOS 26 and later it is Liquid Glass, and a running transfer floats above it. */
export default function TabsLayout() {
  const t = useT();
  const colors = useColors();
  const session = useSession();
  const hasTransfer = useShownTransfer() !== null;
  return (
    <NativeTabs
      tintColor={colors.accent}
      backgroundColor={HAS_GLASS ? undefined : colors.sky}
      labelStyle={{ fontFamily: FONT.medium }}
      minimizeBehavior="onScrollDown"
      indicatorColor={colors.tint}
    >
      <NativeTabs.Trigger name="files">
        <NativeTabs.Trigger.Icon src={require('../../../assets/tab-files.png')} renderingMode="template" />
        <NativeTabs.Trigger.Label>{t('Files')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="torrents" hidden={!session?.user.torrents}>
        <NativeTabs.Trigger.Icon src={require('../../../assets/tab-torrents.png')} renderingMode="template" />
        <NativeTabs.Trigger.Label>{t('Torrents')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="manage" hidden={!session?.user.admin}>
        <NativeTabs.Trigger.Icon src={require('../../../assets/tab-manage.png')} renderingMode="template" />
        <NativeTabs.Trigger.Label>{t('Manage')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Icon src={require('../../../assets/tab-settings.png')} renderingMode="template" />
        <NativeTabs.Trigger.Label>{t('Settings')}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      {HAS_GLASS && hasTransfer && <NativeTabs.BottomAccessory><TransferBar isFloating /></NativeTabs.BottomAccessory>}
    </NativeTabs>
  );
}
