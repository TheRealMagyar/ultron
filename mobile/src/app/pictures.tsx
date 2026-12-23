import { Image } from 'expo-image';
import { NetworkStateType, useNetworkState } from 'expo-network';
import { useLocalSearchParams } from 'expo-router';
import { memo, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { IconButton } from '@/components/ui';
import { ViewerBar } from '@/components/viewer-bar';
import { sourceOf } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { currentPictures, type Openable } from '@/lib/open';
import { download } from '@/lib/transfers';

const Picture = memo(function Picture({ file, width, height, isNear }: { file: Openable; width: number; height: number; isNear: boolean }) {
  const t = useT();
  const [state, setState] = useState<'loading' | 'shown' | 'failed'>('loading');
  // A picture is decoded at the size of the screen. Only zooming in needs all of its pixels.
  const [isZoomed, setZoomed] = useState(false);
  return (
    <ScrollView
      style={{ width, height }}
      contentContainerStyle={styles.center}
      maximumZoomScale={5}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={100}
      onScroll={({ nativeEvent }) => {
        if ((nativeEvent.zoomScale ?? 1) > 1.2) setZoomed(true);
      }}
    >
      {isNear && (
        <Image
          accessibilityLabel={file.name}
          source={{ ...sourceOf(file.path, true), cacheKey: `${sourceOf(file.path).uri} ${file.size}` }}
          style={{ width, height }}
          contentFit="contain"
          cachePolicy="disk"
          allowDownscaling={!isZoomed}
          onLoad={() => setState('shown')}
          onError={() => setState('failed')}
        />
      )}
      {state === 'loading' && isNear && <ActivityIndicator color="#ffffff" style={StyleSheet.absoluteFill} />}
      {state === 'failed' && <Text style={styles.failed}>{t('This picture cannot be shown. You can still save it.')}</Text>}
    </ScrollView>
  );
});

export default function PicturesScreen() {
  const t = useT();
  const { width, height } = useWindowDimensions();
  const first = Number(useLocalSearchParams<{ index: string }>().index) || 0;
  const [pictures] = useState(currentPictures);
  const [index, setIndex] = useState(first);
  // The next picture is fetched in advance only where data costs nothing.
  const { type } = useNetworkState();
  const ahead = type === NetworkStateType.WIFI || type === NetworkStateType.ETHERNET ? 1 : 0;
  const current = pictures[index];
  if (!current) return <View style={styles.screen}><ViewerBar title="" /></View>;

  return (
    <View style={styles.screen}>
      <FlatList
        // Turning the phone changes the width of the pages, so the list starts again at the same picture.
        key={width}
        data={pictures}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={({ path }) => path}
        initialScrollIndex={index}
        getItemLayout={(_, item) => ({ length: width, offset: width * item, index: item })}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={3}
        extraData={`${index} ${ahead}`}
        renderItem={({ item, index: own }) => (
          <Picture file={item} width={width} height={height} isNear={Math.abs(own - index) <= ahead} />
        )}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent }) => {
          const next = Math.round(nativeEvent.contentOffset.x / width);
          if (next !== index && next >= 0 && next < pictures.length) setIndex(next);
        }}
      />
      <View style={styles.top}>
        <ViewerBar title={pictures.length > 1 ? `${current.name} (${index + 1}/${pictures.length})` : current.name}>
          <IconButton icon="share" label={t('Save or send')} color="#ffffff" onPress={() => download(current.path, current.name, current.size, 'share')} />
        </ViewerBar>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  center: { justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  failed: { position: 'absolute', left: 32, right: 32, top: '48%', color: '#ffffff', fontSize: 15, textAlign: 'center' },
});
