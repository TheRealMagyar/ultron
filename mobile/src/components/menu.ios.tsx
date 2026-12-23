import { useEffect, useRef } from 'react';
import { ActionSheetIOS } from 'react-native';
import { useT } from '@/lib/i18n';
import type { MenuProps } from './menu-types';

/** On iOS the menu is the system's own, so it has the look of the installed iOS, Liquid Glass included. */
export function Menu({ title, items, onClose }: MenuProps) {
  const t = useT();
  const isShown = useRef(false);
  useEffect(() => {
    if (isShown.current) return;
    isShown.current = true;
    const danger = items.findIndex((item) => item.danger);
    ActionSheetIOS.showActionSheetWithOptions({
      title,
      options: [...items.map((item) => item.title), t('Cancel')],
      cancelButtonIndex: items.length,
      destructiveButtonIndex: danger < 0 ? undefined : danger,
      userInterfaceStyle: 'dark',
    }, (index) => (items[index]?.onPress ?? onClose)());
  });
  return null;
}
