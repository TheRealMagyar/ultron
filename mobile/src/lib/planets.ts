type Look = { light: string; middle: string; dark: string };

const LOOKS: Look[] = [
  { light: '#a9f1ff', middle: '#3b9df0', dark: '#0d1c5c' },
  { light: '#ffd0a6', middle: '#f0724a', dark: '#4e1238' },
  { light: '#ddc6ff', middle: '#8258f0', dark: '#1f1158' },
  { light: '#b6ffdc', middle: '#26b592', dark: '#07343f' },
  { light: '#ffc4e0', middle: '#e34f94', dark: '#421048' },
  { light: '#fff0b8', middle: '#dc9b3a', dark: '#4c2412' },
];

/** Always gives the same planet for the same name. */
export function planetOf(name: string) {
  // FNV-1a, with its high bits mixed in, so that similar names get different planets.
  let number = 2_166_136_261;
  for (const letter of name) number = Math.imul(number ^ letter.codePointAt(0)!, 16_777_619);
  number = (number ^ (number >>> 15)) >>> 0;
  return {
    ...LOOKS[number % LOOKS.length]!,
    hasRing: number % 2 === 0,
    hasMoon: number % 3 === 0,
    tilt: (number % 41) - 28,
    bands: number % 5 < 3 ? [38, 49, 61] : [43],
  };
}
