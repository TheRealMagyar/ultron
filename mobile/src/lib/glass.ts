import { Platform } from 'react-native';

/** Liquid Glass came with iOS 26. The bars get it from the system, so it costs the app nothing. */
export const HAS_GLASS = Platform.OS === 'ios' && Number.parseInt(String(Platform.Version), 10) >= 26;
