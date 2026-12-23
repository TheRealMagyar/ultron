import 'server-only';
import { readdir, readFile, statfs } from 'node:fs/promises';
import { uptime } from 'node:os';
import path from 'node:path';
import { cpuTimes, memoryOf } from './pi-numbers';

// Read from the system of the Pi, which a container can see too. Nothing here can change anything.
const CPU_SAMPLE_MS = 400;
const HWMON = '/sys/class/hwmon';

const read = (file: string) => readFile(file, 'utf8').then((text) => text.trim(), () => null);

async function cpuPercent() {
  const before = await read('/proc/stat');
  await new Promise((resolve) => { setTimeout(resolve, CPU_SAMPLE_MS); });
  const after = await read('/proc/stat');
  if (!before || !after) return null;
  const [start, end] = [cpuTimes(before), cpuTimes(after)];
  const total = end.total - start.total;
  return total > 0 ? Math.round(100 * (1 - (end.idle - start.idle) / total)) : null;
}

async function storage() {
  try {
    // The program's folder is on the disk of the Pi, together with the files.
    const { blocks, bavail, bfree, bsize } = await statfs(process.cwd());
    return { total: blocks * bsize, used: (blocks - bfree) * bsize, free: bavail * bsize };
  } catch {
    return null;
  }
}

/** Whether the voltage is too low at this moment, or null on a machine that does not tell. */
async function lowVoltage() {
  for (const name of await readdir(HWMON).catch(() => [])) {
    if (await read(path.join(HWMON, name, 'name')) === 'rpi_volt') return await read(path.join(HWMON, name, 'in0_lcrit_alarm')) === '1';
  }
  return null;
}

export async function piStatus() {
  const [cpu, memory, disk, temperature, isLow] = await Promise.all([
    cpuPercent(), read('/proc/meminfo'), storage(), read('/sys/class/thermal/thermal_zone0/temp'), lowVoltage(),
  ]);
  return {
    cpu,
    memory: memory && memoryOf(memory),
    storage: disk,
    temperature: temperature ? Number(temperature) / 1000 : null,
    lowVoltage: isLow,
    uptime: Math.round(uptime()),
  };
}
