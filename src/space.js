// The scene of the home page: a black hole that bends the light around it, with the planets of the services in orbit.
// Everything is drawn by the graphics card. The unit of length is the radius of the event horizon.
const space = (() => {
  const TAU = Math.PI * 2;
  const ORBIT_SECONDS = 210;
  const FRAME_MS = 33;
  const ZOOM_SECONDS = 2.1;
  const VIEW_DISTANCE = 46;
  const VIEW_HEIGHT = 0.36;
  const DISK_EDGE = 8.2;
  // The planets go round at the same speed, so their labels never run into each other.
  const WORLDS = {
    minio: { kind: 0, orbit: 10.6, radius: 1.3, phase: 0.62, tilt: 0.05, node: 0.4, spin: 50, size: 1, air: [0.36, 0.68, 1], map: 'earth', clouds: 'clouds' },
    postgres: { kind: 2, orbit: 17.6, radius: 1.5, phase: 0.02, tilt: 0.1, node: 2.2, spin: 34, size: 1.6, air: [1, 0.82, 0.56] },
    torrents: { kind: 3, orbit: 12.4, radius: 1.25, phase: 0.22, tilt: 0.12, node: 4.4, spin: 40, size: 1, air: [0.35, 0.9, 1] },
    projects: { kind: 4, orbit: 15.8, radius: 1.15, phase: 0.42, tilt: 0.14, node: 1.1, spin: 60, size: 1, air: [1, 0.42, 0.16] },
    server: { kind: 1, orbit: 14.1, radius: 1.2, phase: 0.82, tilt: 0.09, node: 5.4, spin: 55, size: 1, air: [1, 0.56, 0.34], map: 'mars' },
  };
  const RING_REACH = 2.35;
  const ORBIT_POINTS = 160;

  const FULL = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

  const NOISE = `
float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
vec3 hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}
float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float sum = 0.0;
  float weight = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += weight * noise(p);
    p = p * 2.03 + 17.1;
    weight *= 0.5;
  }
  return sum;
}`;

  // Follows the light backwards from the eye, step by step, as the mass bends it.
  // The alpha channel tells how much of what is behind stays hidden.
  const HOLE = `#version 300 es
precision highp float;
uniform vec2 center;
uniform float focal;
uniform vec3 eye;
uniform mat3 view;
uniform float seconds;
uniform float nebula;
uniform vec3 ground;
out vec4 color;
const float INNER = 2.7;
const float OUTER = ${DISK_EDGE.toFixed(1)};
${NOISE}

vec3 stars(vec3 dir) {
  vec3 sum = vec3(0.0);
  for (int layer = 0; layer < 3; layer++) {
    float scale = 38.0 + float(layer) * 34.0;
    vec3 p = dir * scale;
    vec3 cell = floor(p);
    vec3 random = hash3(cell + float(layer) * 71.0);
    float keep = step(0.8, hash(cell + 9.0));
    float size = max(1.15 * scale / focal, 0.03) * (0.7 + random.z * 0.9);
    float glow = 1.0 - smoothstep(0.0, size, length(fract(p) - 0.2 - random * 0.6));
    float twinkle = 0.8 + 0.2 * sin(seconds * (0.6 + random.x) + random.y * 40.0);
    vec3 tint = random.x > 0.86 ? vec3(1.0, 0.8, 0.6) : random.x > 0.6 ? vec3(0.66, 0.85, 1.0) : vec3(1.0);
    sum += tint * glow * keep * twinkle * (0.35 + 0.9 * random.y);
  }
  return sum;
}

vec3 sky(vec3 dir) {
  vec3 result = ground;
  if (nebula > 0.0) {
    float cloud = fbm(dir * 2.3 + 3.0);
    float veil = fbm(dir * 4.6 + cloud * 2.0);
    float band = exp(-pow(dot(dir, normalize(vec3(0.35, 0.85, -0.3))) * 1.9, 2.0));
    float mist = smoothstep(0.32, 0.85, cloud) * (0.35 + band);
    result += nebula * mist * mix(vec3(0.16, 0.12, 0.5), vec3(0.6, 0.16, 0.46), smoothstep(0.35, 0.7, veil)) * 0.42;
    result += nebula * smoothstep(0.45, 0.8, veil) * band * vec3(0.04, 0.15, 0.28);
  }
  return result + stars(dir);
}

// Glowing gas. The side that comes towards us is brighter, and its light is bluer.
vec4 disk(vec3 hit, vec3 dir) {
  float r = length(hit.xz);
  float edge = smoothstep(INNER, INNER + 0.5, r) * (1.0 - smoothstep(OUTER * 0.55, OUTER, r));
  if (edge <= 0.0) return vec4(0.0);
  float angle = atan(hit.z, hit.x);
  float speed = 2.6 / pow(r, 1.5);
  float streaks = 0.0;
  // The inner part turns faster and would wind the pattern up endlessly, so two short-lived patterns take turns.
  for (int i = 0; i < 2; i++) {
    float phase = fract(seconds / 24.0 + float(i) * 0.5);
    float turned = angle - speed * (phase - 0.5) * 24.0;
    vec3 p = vec3(cos(turned) * 1.7, sin(turned) * 1.7, r * 2.6 + float(i) * 31.0);
    streaks += (0.55 * noise(p) + 0.3 * noise(p * vec3(2.0, 2.0, 3.1)) + 0.15 * noise(p * vec3(4.0, 4.0, 7.0))) * (1.0 - abs(phase * 2.0 - 1.0));
  }
  float density = edge * smoothstep(0.18, 0.8, streaks);
  vec3 flow = vec3(-hit.z, 0.0, hit.x) / r;
  float shift = sqrt(1.0 - 1.5 / r) / (1.0 + sqrt(0.5 / r) * dot(flow, dir));
  float heat = pow(INNER / r, 0.9) * shift;
  vec3 tint = mix(vec3(0.95, 0.16, 0.03), vec3(1.0, 0.52, 0.16), smoothstep(0.25, 0.6, heat));
  tint = mix(tint, vec3(1.0, 0.88, 0.72), smoothstep(0.6, 1.15, heat));
  tint = mix(tint, vec3(0.78, 0.88, 1.0), smoothstep(1.15, 1.6, heat));
  float glow = density * pow(shift, 3.0) * pow(INNER / r, 1.5) * 5.2;
  return vec4(tint * glow, min(density * 1.5, 0.96));
}

void main() {
  vec2 p = (gl_FragCoord.xy - center) / focal;
  vec3 dir = normalize(view * vec3(p, 1.0));
  vec3 position = eye;
  vec3 moment = cross(position, dir);
  float bend = -1.5 * dot(moment, moment);
  float far = length(eye) + 6.0;
  vec3 light = vec3(0.0);
  float through = 1.0;

  for (int i = 0; i < 170; i++) {
    float r = length(position);
    float stride = r * (r < 5.0 ? 0.055 : 0.1);
    dir += bend * position / (r * r * r * r * r) * stride;
    vec3 next = position + dir * stride;
    if (position.y * next.y < 0.0) {
      vec3 hit = mix(position, next, position.y / (position.y - next.y));
      vec4 gas = disk(hit, normalize(dir));
      light += gas.rgb * through;
      through *= 1.0 - gas.a;
    }
    position = next;
    r = length(position);
    if (r < 1.02 || through < 0.03) { through = 0.0; break; }
    if (r > far && dot(position, dir) > 0.0) break;
  }

  vec3 glow = 1.0 - exp(-light);
  vec3 back = through > 0.0 ? sky(normalize(dir)) * through : vec3(0.0);
  color = vec4(back * (1.0 - glow) + glow, 1.0 - through);
}`;

  const BLUR = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec2 direction;
uniform float threshold;
out vec4 color;
void main() {
  vec3 sum = vec3(0.0);
  if (threshold > 0.0) {
    // Keeps only the bright parts, in a smaller picture.
    for (int i = 0; i < 16; i++) {
      vec2 offset = (vec2(i % 4, i / 4) - 1.5) * 0.25;
      sum += max(texture(image, (gl_FragCoord.xy + offset) * direction).rgb - threshold, 0.0) / 16.0;
    }
    color = vec4(sum, 1.0);
    return;
  }
  vec2 uv = gl_FragCoord.xy / vec2(textureSize(image, 0));
  float total = 0.0;
  for (int i = -7; i <= 7; i++) {
    float weight = exp(-float(i * i) / 18.0);
    sum += texture(image, uv + direction * float(i)).rgb * weight;
    total += weight;
  }
  color = vec4(sum / total, 1.0);
}`;

  const COMBINE = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform sampler2D bloom;
uniform vec2 size;
out vec4 color;
${NOISE}
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  vec3 result = texture(image, uv).rgb + texture(bloom, uv).rgb * 1.15;
  // A little grain hides the steps between the dark shades.
  color = vec4(result + (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 160.0, 1.0);
}`;

  const LINE_VERTEX = `#version 300 es
in vec4 point;
out float strength;
void main() { gl_Position = vec4(point.xyz, 1.0); strength = point.w; }`;

  const LINE = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform vec2 size;
uniform vec3 tint;
in float strength;
out vec4 color;
void main() {
  // A negative strength marks the part that runs behind the black hole.
  float hidden = strength < 0.0 ? texture(image, gl_FragCoord.xy / size).a : 0.0;
  float alpha = abs(strength) * (1.0 - hidden);
  color = vec4(tint * alpha, alpha);
}`;

  const PLANET_VERTEX = `#version 300 es
in vec2 corner;
uniform vec2 center;
uniform float radius;
uniform float reach;
uniform vec2 size;
out vec2 spot;
void main() {
  // The three corners of a triangle that is larger than the planet.
  spot = corner * reach;
  gl_Position = vec4((center + spot * radius) / size * 2.0 - 1.0, 0.0, 1.0);
}`;

  const PLANET = `#version 300 es
precision highp float;
uniform sampler2D image;
uniform sampler2D map;
uniform sampler2D clouds;
uniform vec2 size;
uniform float radius;
uniform float reach;
uniform mat3 view;
uniform vec3 sun;
uniform vec3 air;
uniform int kind;
uniform float turn;
uniform float seconds;
uniform float behind;
uniform float focus;
uniform float highlight;
uniform vec3 accent;
in vec2 spot;
out vec4 color;
const float PI = 3.14159265;
const vec3 AXIS = normalize(vec3(0.22, 0.93, 0.28));
const vec3 STARLIGHT = normalize(vec3(-0.55, 0.6, 0.6));
${NOISE}

vec3 surface(sampler2D source, float longitude, float latitude, float offset) {
  vec2 uv = vec2(longitude / (2.0 * PI) + 0.5 + offset, 0.5 - latitude / PI);
  vec2 dx = dFdx(uv);
  vec2 dy = dFdy(uv);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  return textureGrad(source, uv, dx, dy).rgb;
}

vec3 gasGiant(vec3 n, vec3 dark, vec3 middle, vec3 bright, float bands, float storm) {
  float swirl = fbm(n * vec3(3.0, 7.0, 3.0) + storm) - 0.5;
  float height = n.y + swirl * 0.11;
  float stripe = noise(vec3(height * bands, 3.0, storm));
  float fine = noise(vec3(height * bands * 3.7, 8.0, storm)) * 0.6 + fbm(n * vec3(5.0, 34.0, 5.0)) * 0.5;
  vec3 result = mix(dark, middle, smoothstep(0.2, 0.75, stripe));
  return mix(result, bright, smoothstep(0.45, 0.95, fine) * 0.65);
}

float ringDensity(float r) {
  float edge = smoothstep(1.32, 1.4, r) * (1.0 - smoothstep(2.2, 2.28, r));
  float gap = 1.0 - 0.85 * smoothstep(0.035, 0.0, abs(r - 1.92));
  return edge * gap * (0.35 + 0.6 * noise(vec3(r * 26.0, 1.0, 4.0))) * (0.6 + 0.4 * noise(vec3(r * 90.0, 2.0, 4.0)));
}

void main() {
  float r = length(spot);
  float pixel = 1.5 / radius;
  // Seen from here: x to the right, y up, z towards the eye.
  vec3 light = vec3(dot(sun, view[0]), dot(sun, view[1]), -dot(sun, view[2]));
  vec3 axis = vec3(dot(AXIS, view[0]), dot(AXIS, view[1]), -dot(AXIS, view[2]));

  float inside = 1.0 - smoothstep(1.0 - pixel, 1.0, r);
  vec3 n = vec3(spot, sqrt(max(0.0, 1.0 - r * r)));
  vec3 side = normalize(cross(axis, vec3(0.0, 0.0, 1.0)));
  vec3 front = cross(side, axis);
  float latitude = asin(clamp(dot(n, axis), -1.0, 1.0));
  float longitude = atan(dot(n, side), dot(n, front));
  float spun = longitude + turn * 2.0 * PI;
  vec3 local = vec3(cos(latitude) * sin(spun), sin(latitude), cos(latitude) * cos(spun));

  vec3 body;
  vec3 lava = vec3(0.0);
  float gloss = 0.0;
  if (kind == 0) {
    body = surface(map, longitude, latitude, turn);
    gloss = smoothstep(0.02, 0.2, body.b - body.r);
    float cloud = surface(clouds, longitude, latitude, turn * 1.12).r;
    body = mix(body * 1.15, vec3(0.95), cloud * 0.85);
    gloss *= 1.0 - cloud;
  } else if (kind == 1) {
    body = surface(map, longitude, latitude, turn);
  } else if (kind == 2) {
    body = gasGiant(local, vec3(0.5, 0.32, 0.2), vec3(0.86, 0.66, 0.42), vec3(1.0, 0.9, 0.7), 9.0, 2.0);
  } else if (kind == 3) {
    body = gasGiant(local, vec3(0.03, 0.16, 0.45), vec3(0.08, 0.5, 0.78), vec3(0.62, 0.97, 1.0), 6.0, 11.0);
  } else {
    float rock = fbm(local * 3.2 + 5.0);
    float crack = 1.0 - abs(fbm(local * 2.6 + rock * 1.2) * 2.0 - 0.96);
    float melt = smoothstep(0.86, 0.99, crack);
    float pulse = 0.8 + 0.2 * sin(seconds * 1.1 + rock * 18.0);
    body = mix(vec3(0.05, 0.04, 0.06), vec3(0.26, 0.2, 0.22), rock);
    lava = mix(vec3(0.9, 0.12, 0.02), vec3(1.0, 0.72, 0.24), melt) * (melt * 1.3 + 0.4 * smoothstep(0.7, 0.95, crack)) * pulse;
  }

  float glowLight = smoothstep(-0.25, 0.9, dot(n, light));
  float starLight = smoothstep(-0.1, 1.0, dot(n, STARLIGHT));
  vec3 lit = vec3(1.0, 0.8, 0.62) * glowLight * 1.05 + vec3(0.82, 0.91, 1.0) * starLight * mix(0.7, 1.15, focus);
  // The ring throws its shadow on the planet.
  if (kind == 2) {
    float t = -dot(n, axis) / dot(STARLIGHT, axis);
    if (t > 0.0) lit *= 1.0 - 0.6 * ringDensity(length(n + STARLIGHT * t));
  }
  vec3 result = body * (lit + mix(0.04, 0.09, focus)) + lava;
  float shine = pow(max(0.0, dot(reflect(-STARLIGHT, n), vec3(0.0, 0.0, 1.0))), 40.0);
  result += vec3(0.8, 0.9, 1.0) * shine * gloss * 0.55;
  float rim = pow(1.0 - n.z, 3.0);
  result += mix(air, accent, highlight * 0.6) * rim * (0.18 + 0.7 * glowLight + 0.6 * starLight) * (0.8 + highlight * 0.7);

  vec3 outward = vec3(spot / max(r, 0.001), 0.0);
  float lamp = smoothstep(-0.7, 0.9, dot(outward, light)) + 0.5 * smoothstep(-0.6, 0.9, dot(outward, STARLIGHT));
  float fade = 1.0 - smoothstep(reach * 0.4, reach * 0.5, r);
  float halo = exp(-max(0.0, r - 1.0) * 9.0) * (0.12 + 0.3 * lamp + highlight * 0.45) * fade;
  vec4 total = vec4(mix(mix(air, accent, highlight * 0.6) * halo, result, inside), max(inside, halo * 0.55));

  if (kind == 2 && abs(axis.z) > 0.01) {
    vec3 q = vec3(spot, -dot(spot, axis.xy) / axis.z);
    float distance = length(q);
    float density = ringDensity(distance);
    if (density > 0.0 && (q.z > 0.0 || r > 1.0 - pixel)) {
      float along = dot(q, STARLIGHT);
      float shade = along < 0.0 ? smoothstep(0.92, 1.04, length(q - STARLIGHT * along)) : 1.0;
      vec3 dust = mix(vec3(0.62, 0.46, 0.34), vec3(1.0, 0.88, 0.7), noise(vec3(distance * 14.0, 5.0, 5.0)));
      dust *= (0.16 + 0.84 * shade) * mix(0.75, 1.0, focus);
      total = vec4(mix(total.rgb, dust, density), max(total.a, density));
    }
  }

  float hidden = texture(image, gl_FragCoord.xy / size).a * behind;
  color = total * (1.0 - hidden);
}`;

  const canvas = document.getElementById('space');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let gl = null;
  let programs = null;
  let targets = null;
  let textures = {};
  let loading = null;
  let quality = 0.8;
  const pace = [];

  let visible = false;
  let onFrame = null;
  let lastFrame = 0;
  let lastTick = 0;
  let clock = 0;
  let orbitClock = 0;
  let area = { left: 0, top: 0, width: 1, height: 1 };
  let hovered = null;
  // The planet the camera is at or is leaving, and the one it should be at.
  let focused = null;
  let wanted = null;
  let next = null;
  let zoom = 0;
  // How fast the planets go round, from 0 to 1.
  let flow = 1;
  const swell = Object.fromEntries(Object.keys(WORLDS).map((id) => [id, 0]));
  const pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };

  // --- Vectors ---

  const add = (a, b, scale = 1) => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const length = (a) => Math.hypot(...a);
  const normalize = (a) => add([0, 0, 0], a, 1 / length(a));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);

  // --- Graphics card ---

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  function createProgram(vertex, fragment, attribute) {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.bindAttribLocation(program, 0, attribute);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const shaders = gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader)).join('\n');
      throw new Error(`${gl.getProgramInfoLog(program)}\n${shaders}`);
    }
    const uniforms = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i += 1) {
      const { name } = gl.getActiveUniform(program, i);
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    return { program, uniforms };
  }

  function createTarget(width, height) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const buffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, buffer, width, height };
  }

  function setup() {
    textures = {};
    targets = null;
    programs = null;
    // Drawn by the processor this would be far too slow: then the page shows simple planets instead.
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, failIfMajorPerformanceCaveat: true });
    if (!gl) return;
    try {
      programs = {
        hole: createProgram(FULL, HOLE, 'corner'),
        blur: createProgram(FULL, BLUR, 'corner'),
        combine: createProgram(FULL, COMBINE, 'corner'),
        line: createProgram(LINE_VERTEX, LINE, 'point'),
        planet: createProgram(PLANET_VERTEX, PLANET, 'corner'),
      };
    } catch (error) {
      if (!gl.isContextLost()) console.error('The home page scene could not be drawn:', error);
      gl = null;
      return;
    }
    programs.triangle = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, programs.triangle);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    programs.lines = gl.createBuffer();
    gl.enableVertexAttribArray(0);
    const blank = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, blank);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    textures.blank = blank;
  }

  async function loadTexture(name) {
    const data = await window.api.app.planetImage(name);
    const image = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }));
    if (gl) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      textures[name] = texture;
    }
    image.close();
  }

  function loadTextures() {
    loading ??= Promise.all(['earth', 'clouds', 'mars'].map(loadTexture))
      .catch((error) => console.error('The images of the planets could not be loaded:', error));
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    const inner = [Math.max(1, Math.round(width * quality)), Math.max(1, Math.round(height * quality))];
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (targets?.hole.width === inner[0] && targets.hole.height === inner[1]) return;
    for (const target of Object.values(targets ?? {})) {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.buffer);
    }
    const small = inner.map((value) => Math.max(1, Math.round(value / 5)));
    targets = { hole: createTarget(...inner), glow: createTarget(...small), spare: createTarget(...small) };
  }

  function use({ program, uniforms }, values) {
    gl.useProgram(program);
    for (const [name, value] of Object.entries(values)) {
      const place = uniforms[name];
      if (!place) continue;
      if (typeof value === 'number') gl.uniform1f(place, value);
      else if (value.length === 2) gl.uniform2fv(place, value);
      else if (value.length === 3) gl.uniform3fv(place, value);
      else gl.uniformMatrix3fv(place, false, value);
    }
  }

  function bind(unit, texture, { uniforms }, name) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniforms[name], unit);
  }

  function drawTriangle(target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.buffer ?? null);
    gl.viewport(0, 0, target?.width ?? canvas.width, target?.height ?? canvas.height);
    gl.bindBuffer(gl.ARRAY_BUFFER, programs.triangle);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // --- Camera ---

  function positionOf({ orbit, tilt, node }, angle) {
    const x = Math.cos(angle) * orbit;
    const z = Math.sin(angle) * orbit;
    // Each orbit leans a little in its own direction.
    const lean = Math.sin(angle - node) * orbit * Math.sin(tilt);
    return [x, lean, z];
  }

  function angleOf(world) {
    return (world.phase + orbitClock / ORBIT_SECONDS) * TAU;
  }

  function overviewPose() {
    const angle = Math.PI / 2 + pointer.smoothX * 0.09;
    const height = VIEW_HEIGHT + pointer.smoothY * 0.05;
    const widest = Math.max(...Object.values(WORLDS).map(({ orbit }) => orbit)) + 2.8;
    const scale = Math.min((area.width * 0.47) / widest, (area.height * 0.4) / (widest * 0.62));
    return {
      angle, height, distance: VIEW_DISTANCE, target: [0, 0, 0],
      focal: scale * VIEW_DISTANCE,
      center: [area.left + area.width / 2, area.top + area.height * 0.48],
    };
  }

  function closePose(id) {
    const world = WORLDS[id];
    const position = positionOf(world, angleOf(world));
    const outward = normalize([position[0], 0, position[2]]);
    const along = [outward[2], 0, -outward[0]];
    const distance = world.radius * 5.2;
    let eye = add(position, outward, distance * Math.cos(0.42));
    eye = add(eye, along, distance * Math.sin(0.42));
    eye = add(eye, [0, 1, 0], distance * 0.24);
    const span = length(eye);
    return {
      angle: Math.atan2(eye[2], eye[0]), height: Math.asin(eye[1] / span), distance: span, target: position,
      focal: (Math.min(area.height * 0.29, area.width * 0.235) / world.size) * 5.2,
      center: [area.left + area.width * 0.29, area.top + area.height * 0.5],
    };
  }

  function currentCamera() {
    let pose = overviewPose();
    if (focused && zoom > 0) {
      const close = closePose(focused);
      const t = smooth(zoom);
      // Round the black hole the shorter way, never through it.
      const turn = ((close.angle - pose.angle + Math.PI * 3) % TAU) - Math.PI;
      pose = {
        angle: pose.angle + turn * t,
        height: mix(pose.height, close.height, t) + Math.sin(t * Math.PI) * 0.12,
        distance: Math.exp(mix(Math.log(pose.distance), Math.log(close.distance), t)),
        target: pose.target.map((value, index) => mix(value, close.target[index], t)),
        focal: mix(pose.focal, close.focal, t),
        center: pose.center.map((value, index) => mix(value, close.center[index], t)),
      };
    }
    const flat = Math.cos(pose.height) * pose.distance;
    const eye = [Math.cos(pose.angle) * flat, Math.sin(pose.height) * pose.distance, Math.sin(pose.angle) * flat];
    const forward = normalize(add(pose.target, eye, -1));
    const right = normalize(cross(forward, [0, 1, 0]));
    return { ...pose, eye, forward, right, up: cross(right, forward) };
  }

  function project(camera, point) {
    const offset = add(point, camera.eye, -1);
    const depth = dot(offset, camera.forward);
    const safe = Math.max(depth, 0.5);
    return {
      depth,
      x: camera.center[0] + (dot(offset, camera.right) / safe) * camera.focal,
      y: camera.center[1] - (dot(offset, camera.up) / safe) * camera.focal,
      scale: camera.focal / safe,
    };
  }

  // --- Drawing ---

  function parseColor(text) {
    const value = parseInt(text.slice(1), 16);
    return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
  }

  function orbitRibbon(camera, world, ratio) {
    const data = [];
    const now = angleOf(world);
    const holeDepth = length(camera.eye);
    let previous = null;
    for (let i = 0; i <= ORBIT_POINTS; i += 1) {
      const back = i / ORBIT_POINTS;
      const point = project(camera, positionOf(world, now - back * TAU));
      const ahead = previous ?? project(camera, positionOf(world, now + TAU / ORBIT_POINTS));
      const dx = ahead.x - point.x;
      const dy = ahead.y - point.y;
      const size = Math.hypot(dx, dy) || 1;
      const near = Math.min(1, Math.max(0, (point.depth - 1) / 6));
      // The trail behind the planet is brighter.
      const strength = (0.13 + 0.55 * Math.exp(-back * 9)) * near * mix(1, 0.35, smooth(zoom));
      const sign = point.depth > holeDepth ? -1 : 1;
      const wide = 0.8 * ratio;
      for (const edge of [-wide, wide]) {
        const x = (point.x + (-dy / size) * edge / ratio) / canvas.clientWidth;
        const y = (point.y + (dx / size) * edge / ratio) / canvas.clientHeight;
        data.push(x * 2 - 1, 1 - y * 2, 0, strength * sign);
      }
      previous = point;
    }
    return new Float32Array(data);
  }

  function render(camera, places) {
    resize();
    const ratio = canvas.width / canvas.clientWidth;
    const { hole, glow, spare } = targets;
    const inner = hole.width / canvas.clientWidth;
    // Columns: right, up, forward.
    const view = [...camera.right, ...camera.up, ...camera.forward];
    const extra = theme.current.mode === 'extra';
    const accent = parseColor(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());

    gl.disable(gl.BLEND);
    use(programs.hole, {
      center: [camera.center[0] * inner, hole.height - camera.center[1] * inner],
      focal: camera.focal * inner,
      eye: camera.eye, view, seconds: clock,
      nebula: extra ? 0 : 1,
      ground: extra ? [0, 0, 0] : [0.024, 0.038, 0.1],
    });
    drawTriangle(hole);

    use(programs.blur, { direction: [1 / glow.width, 1 / glow.height], threshold: 0.42 });
    bind(0, hole.texture, programs.blur, 'image');
    drawTriangle(glow);
    for (const spread of [1, 2.4]) {
      use(programs.blur, { direction: [spread / glow.width, 0], threshold: 0 });
      bind(0, glow.texture, programs.blur, 'image');
      drawTriangle(spare);
      use(programs.blur, { direction: [0, spread / glow.height], threshold: 0 });
      bind(0, spare.texture, programs.blur, 'image');
      drawTriangle(glow);
    }

    const size = [canvas.width, canvas.height];
    use(programs.combine, { size });
    bind(0, hole.texture, programs.combine, 'image');
    bind(1, glow.texture, programs.combine, 'bloom');
    drawTriangle(null);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(programs.line, { size, tint: accent });
    bind(0, hole.texture, programs.line, 'image');
    gl.bindBuffer(gl.ARRAY_BUFFER, programs.lines);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    for (const world of Object.values(WORLDS)) {
      gl.bufferData(gl.ARRAY_BUFFER, orbitRibbon(camera, world, ratio), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, (ORBIT_POINTS + 1) * 2);
    }

    const holeDepth = length(camera.eye);
    for (const place of [...places].sort((a, b) => b.depth - a.depth)) {
      const world = WORLDS[place.id];
      if (place.depth < world.radius * 1.5) continue;
      use(programs.planet, {
        size, view,
        center: [place.x * ratio, canvas.height - place.y * ratio],
        radius: place.radius * ratio,
        reach: RING_REACH,
        sun: normalize(place.position.map((value) => -value)),
        air: world.air,
        turn: (clock / world.spin) % 1,
        seconds: clock,
        behind: place.depth > holeDepth ? 1 : 0,
        focus: place.id === focused ? smooth(zoom) : 0,
        highlight: swell[place.id] * (1 - smooth(zoom)),
        accent,
      });
      gl.uniform1i(programs.planet.uniforms.kind, world.kind);
      bind(0, hole.texture, programs.planet, 'image');
      bind(1, textures[world.map] ?? textures.blank, programs.planet, 'map');
      bind(2, textures[world.clouds] ?? textures.blank, programs.planet, 'clouds');
      drawTriangle(null);
    }
  }

  // A slower graphics card gets a coarser black hole; the planets and the texts stay sharp.
  function watchPace(delta) {
    if (delta > 250) return;
    pace.push(delta);
    if (pace.length < 40) return;
    const average = pace.reduce((sum, value) => sum + value, 0) / pace.length;
    pace.length = 0;
    if (average > 27 && quality > 0.3) quality = Math.max(0.3, quality * 0.8);
  }

  function step(delta) {
    if (still.matches) {
      zoom = wanted ? 1 : 0;
    } else {
      clock += delta;
      // The planets wait while someone is about to click one, or is looking at one from close up.
      const wait = hovered || wanted ? 0 : 1;
      flow += (wait - flow) * Math.min(1, delta * 4);
      orbitClock += delta * flow;
      zoom = Math.min(1, Math.max(0, zoom + (wanted ? delta : -delta * 1.25) / ZOOM_SECONDS));
      pointer.smoothX += (pointer.x - pointer.smoothX) * Math.min(1, delta * 2.5);
      pointer.smoothY += (pointer.y - pointer.smoothY) * Math.min(1, delta * 2.5);
    }
    if (!wanted && zoom === 0) {
      focused = next;
      wanted = next;
      next = null;
    }
    for (const id of Object.keys(WORLDS)) {
      const goal = id === hovered && !focused ? 1 : 0;
      swell[id] = still.matches ? goal : swell[id] + (goal - swell[id]) * Math.min(1, delta * 9);
    }
  }
  function paint() {
    const camera = currentCamera();
    const places = Object.entries(WORLDS).map(([id, world]) => {
      const position = positionOf(world, angleOf(world));
      const place = project(camera, position);
      return { id, position, ...place, radius: world.radius * place.scale * (1 + swell[id] * 0.16), reach: world.size };
    });
    if (gl) render(camera, places);
    const hole = project(camera, [0, 0, 0]);
    onFrame?.(places, { focused, zoom, hole: { x: hole.x, y: hole.y, radius: 2.6 * hole.scale } });
  }

  function tick(now) {
    if (!visible) return;
    requestAnimationFrame(tick);
    if (gl) watchPace(now - lastTick);
    lastTick = now;
    // 30 frames per second are enough for the slow motion, and are easy on the machine.
    const lively = hovered || (wanted ? zoom < 1 : zoom > 0);
    if (!lively && now - lastFrame < FRAME_MS - 4) return;
    const delta = Math.min(0.1, (now - lastFrame) / 1000);
    lastFrame = now;
    step(delta);
    paint();
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    gl = null;
    loading = null;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    setup();
    loadTextures();
  });
  window.addEventListener('pointermove', (event) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  });

  return {
    ids: Object.keys(WORLDS),
    // Whether the graphics card draws the scene.
    get isDrawn() { return Boolean(gl); },
    show(value, handler) {
      if (visible === value) return;
      visible = value;
      onFrame = handler;
      if (!value) return;
      if (!gl && !programs) setup();
      if (gl) loadTextures();
      lastFrame = performance.now();
      lastTick = lastFrame;
      pace.length = 0;
      requestAnimationFrame(tick);
    },
    setArea(value) { area = value; },
    hover(id) { hovered = id; },
    focus(id) {
      // From one planet to another the camera goes through the overview.
      const isAway = id && zoom > 0 && focused !== id;
      next = isAway ? id : null;
      wanted = isAway ? null : id;
      if (wanted) focused = id;
    },
  };
})();
