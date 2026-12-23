// The parts of the status that only work with text.

export function cpuTimes(text: string) {
  // user nice system idle iowait irq softirq steal; guest is already part of user.
  const times = text.split('\n')[0]!.split(/\s+/).slice(1, 9).map(Number);
  return { total: times.reduce((sum, time) => sum + time, 0), idle: times[3]! + times[4]! };
}

export function memoryOf(text: string) {
  const bytes = (name: string) => Number(new RegExp(`^${name}:\\s+(\\d+)`, 'm').exec(text)?.[1]) * 1024;
  const total = bytes('MemTotal');
  // The cache is freed when needed, so MemAvailable is the number that counts.
  const used = total - bytes('MemAvailable');
  return Number.isFinite(used) ? { total, used } : null;
}
