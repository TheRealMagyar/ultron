import { memo, useId } from 'react';
import { Circle, Defs, Ellipse, G, Path, RadialGradient, Stop, Svg } from 'react-native-svg';
import { planetOf } from '@/lib/planets';

/** The planet of a storage bucket. Its look comes from the name, so it is always the same one. */
export const Planet = memo(function Planet({ name, size }: { name: string; size: number }) {
  const { light, middle, dark, hasRing, hasMoon, tilt, bands } = planetOf(name);
  // A browser would look the colours up in the whole page, not only in this drawing.
  const id = useId();
  const ring = { cx: 50, cy: 50, rx: 47, ry: 12, fill: 'none', stroke: light, strokeWidth: 4 };
  // The front half of the ring. The planet covers the other half.
  const front = 'M3 50a47 12 0 0 0 94 0';
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <RadialGradient id={`${id}body`} cx="36%" cy="30%" r="78%">
          <Stop offset="0" stopColor={light} />
          <Stop offset="0.45" stopColor={middle} />
          <Stop offset="1" stopColor={dark} />
        </RadialGradient>
        <RadialGradient id={`${id}glow`} cx="50%" cy="50%" r="50%">
          <Stop offset="0.6" stopColor={middle} stopOpacity="0.4" />
          <Stop offset="1" stopColor={middle} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={48} fill={`url(#${id}glow)`} />
      <G rotation={tilt} origin="50, 50">
        {hasRing && <Ellipse {...ring} strokeOpacity={0.45} />}
        <Circle cx={50} cy={50} r={31} fill={`url(#${id}body)`} />
        {bands.map((y) => {
          const half = Math.sqrt(31 ** 2 - (y - 50) ** 2);
          return <Path key={y} d={`M${50 - half} ${y}q${half} 7 ${half * 2} 0`} stroke={light} strokeOpacity={0.2} strokeWidth={3.5} fill="none" />;
        })}
        {hasRing && <Path d={front} stroke={light} strokeOpacity={0.9} strokeWidth={4} strokeLinecap="round" fill="none" />}
      </G>
      {hasMoon && <Circle cx={86} cy={22} r={5} fill={light} />}
    </Svg>
  );
});
