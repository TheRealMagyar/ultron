import { memo } from 'react';
import { Circle, Path, Svg } from 'react-native-svg';

// The icon set of the desktop app and the website.
type Shape = { d: string } | { c: [x: number, y: number, r: number] };
type Drawing = { tone?: Shape[]; solid?: Shape[]; line?: string };

const ICONS = {
  folder: {
    tone: [{ d: 'M3 8a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }],
    solid: [{ d: 'M12 10.8c.3 1.9 1 2.6 2.9 2.9-1.9.3-2.6 1-2.9 2.9-.3-1.9-1-2.6-2.9-2.9 1.9-.3 2.6-1 2.9-2.9z' }],
  },
  storage: { tone: [{ d: 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z' }], line: 'M3 13.5h18', solid: [{ c: [17.3, 16.3, 1.2] }] },
  file: { tone: [{ d: 'M6 3.5h8l4.5 4.5v12.5H6z' }], line: 'M14 3.5V8h4.5M9.5 13h5.5M9.5 16.5h5.5' },
  image: { tone: [{ d: 'M5 4.500h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2z' }], line: 'm4 17 5-5 3.500 3.500L16 12l4.500 4.500', solid: [{ c: [15.500, 8.500, 1.400] }] },
  video: {
    tone: [{ c: [12, 12, 7] }], solid: [{ d: 'm10.3 9 4.7 3-4.700 3z' }],
    line: 'M5.500 15.500C2.700 17.300 1.500 19 2 19.700c1 1.500 6.800-.9 12.500-5M18.500 8.500c2.800-1.800 4-3.500 3.500-4.200-.8-1.100-4.200-.2-8.200 2',
  },
  audio: { tone: [{ c: [7, 17.500, 2.700] }, { c: [16.500, 15.500, 2.700] }], line: 'M9.700 17.500V6l9.500-2v11.500' },
  torrent: {
    solid: [{ c: [12, 12, 2.4] }], tone: [{ c: [12, 4, 2] }, { c: [5, 17, 2] }, { c: [19, 17, 2] }],
    line: 'M12 6v3.600M6.700 15.900l3.200-2.300M17.300 15.900l-3.200-2.300M5.500 9.500A8 8 0 0 1 8.300 5.700M18.500 9.500a8 8 0 0 0-2.800-3.800M8.500 19.300a8 8 0 0 0 7 0',
  },
  settings: { solid: [{ c: [12, 12, 2.600] }, { c: [17.800, 12, 1.600] }, { c: [5.300, 5.300, 1.900] }], line: 'M12 2.500a9.500 9.500 0 1 1 0 19 9.500 9.500 0 0 1 0-19zM12 6.200a5.800 5.800 0 1 1 0 11.600 5.800 5.800 0 0 1 0-11.600z' },
  upload: { tone: [{ d: 'M12 2.500c3 2.200 4.300 5.300 4.300 8.500L15 16H9l-1.300-5c0-3.200 1.300-6.300 4.300-8.500z' }], solid: [{ c: [12, 9.300, 1.500] }], line: 'M7.800 11.500 5 14.500V18l4-2M16.200 11.500l2.800 3V18l-4-2M12 18.500v3M9.800 18.500v1.500M14.200 18.500v1.500' },
  download: { tone: [{ d: 'M4 16c1.500 3 4.500 4.800 8 4.800s6.500-1.800 8-4.800' }], line: 'M12 3v10.500M8 10l4 4 4-4' },
  trash: { tone: [{ d: 'M6.500 8 7.500 20.500h9L17.500 8' }], line: 'M4.500 8C7 6.300 17 6.300 19.500 8M9.500 5c1.500-1 3.500-1 5 0M10.300 11.500v5.500M13.700 11.500v5.500' },
  share: { solid: [{ c: [6, 12, 2.400] }], tone: [{ c: [17.500, 5.500, 2.700] }, { c: [17.500, 18.500, 2.700] }], line: 'm8.200 10.800 6.900-4M8.200 13.200l6.900 4' },
  link: { line: 'M10 14a4 4 0 0 0 5.700 0l3.600-3.600a4 4 0 0 0-5.700-5.700L12.300 6M14 10a4 4 0 0 0-5.700 0l-3.600 3.600a4 4 0 0 0 5.700 5.700L11.700 18' },
  close: { solid: [{ d: 'm4.500 4.500 7.500 5.700 7.500-5.700-5.700 7.500 5.700 7.500-7.500-5.700-7.500 5.700 5.700-7.500z' }] },
  chevron: { line: 'm9 5 7 7-7 7' },
  sort: { line: 'M4 6.500h10M4 12h7M4 17.500h4M17.500 5.500v13M14 15l3.500 3.500L21 15' },
  grid: { tone: [{ d: 'M4 4h6.500v6.500H4z' }, { d: 'M13.500 4H20v6.500h-6.500z' }, { d: 'M4 13.500h6.500V20H4z' }, { d: 'M13.500 13.500H20V20h-6.500z' }] },
  list: { solid: [{ c: [5, 6.500, 1.400] }, { c: [5, 12, 1.400] }, { c: [5, 17.500, 1.400] }], line: 'M9.500 6.500H20M9.500 12H20M9.500 17.500H20' },
  check: { line: 'm5 12.500 4.700 4.700L19.500 7' },
  more: { solid: [{ c: [5.500, 12, 1.700] }, { c: [12, 12, 1.700] }, { c: [18.500, 12, 1.700] }] },
  logout: { tone: [{ d: 'M12.500 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6.500' }], line: 'M9.500 12H20.500M16.500 8l4 4-4 4' },
} satisfies Record<string, Drawing>;

export type IconName = keyof typeof ICONS;

const draw = (shape: Shape, props: object) => ('d' in shape
  ? <Path key={shape.d} d={shape.d} {...props} />
  : <Circle key={shape.c.join()} cx={shape.c[0]} cy={shape.c[1]} r={shape.c[2]} {...props} />);

export const Icon = memo(function Icon({ name, color, size = 24 }: { name: IconName; color: string; size?: number }) {
  const { tone, solid, line }: Drawing = ICONS[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      {tone?.map((shape) => draw(shape, { fill: color, fillOpacity: 0.2 }))}
      {line && <Path d={line} />}
      {solid?.map((shape) => draw(shape, { fill: color, stroke: 'none' }))}
    </Svg>
  );
});
