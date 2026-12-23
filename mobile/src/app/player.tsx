import { useEvent } from 'expo';
import { useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/icon';
import { ViewerBar } from '@/components/viewer-bar';
import { sourceOf } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { useColors } from '@/lib/theme';

// Enough for a short tunnel. Without a limit the phone would download a whole film that may never be watched.
const BUFFER_SECONDS = 40;

export default function PlayerScreen() {
  const t = useT();
  const colors = useColors();
  const { path = '', name = '', kind } = useLocalSearchParams<{ path: string; name: string; kind: 'video' | 'audio' }>();
  const isAudio = kind === 'audio';
  const player = useVideoPlayer({ ...sourceOf(path, true), metadata: { title: name } }, (created) => {
    created.bufferOptions = { preferredForwardBufferDuration: BUFFER_SECONDS };
    created.audioMixingMode = 'doNotMix';
    // Music goes on with the screen off. A film stops, so that it does not use the battery in the pocket.
    created.staysActiveInBackground = isAudio;
    created.showNowPlayingNotification = isAudio;
    created.play();
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  return (
    <View style={styles.screen}>
      <ViewerBar title={name} />
      {isAudio && <View style={styles.cover}><Icon name="audio" color={colors.accent} size={120} /></View>}
      <VideoView
        player={player}
        style={isAudio ? styles.audio : styles.video}
        contentFit="contain"
        allowsPictureInPicture={!isAudio}
        // Finding text in every paused picture costs power.
        allowsVideoFrameAnalysis={false}
        fullscreenOptions={{ enable: !isAudio }}
      />
      {status === 'error' && <Text style={styles.failed}>{t('This file cannot be played. You can still save it.')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  cover: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  video: { flex: 1 },
  audio: { height: 160 },
  failed: { position: 'absolute', left: 32, right: 32, top: '40%', color: '#ffffff', fontSize: 15, textAlign: 'center' },
});
