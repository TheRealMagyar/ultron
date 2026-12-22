// A háttérben forgó bolygó, az asztali alkalmazás src/planet.js fájljából. A felszíne valódi műholdkép.
const PLANETS = {
  earth: { map: 'earth', clouds: 'clouds', air: [0.36, 0.68, 1], pole: 2.05, start: 0.35, gain: 1.15 },
  mars: { map: 'mars', clouds: null, air: [1, 0.56, 0.34], pole: 2.5, start: 0.72, gain: 0.95 },
} as const;
const TURN_SECONDS = 300;
const UNIFORMS = ['map', 'clouds', 'center', 'radius', 'air', 'pole', 'turn', 'cloudTurn', 'cloudiness', 'gain'] as const;

export type PlanetName = keyof typeof PLANETS;
export type Horizon = { x: number; y: number; radius: number };
export type Globe = { render: (seconds: number, horizon: Horizon, brightness: number) => void; slow: boolean; destroy: () => void };

const VERTEX = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D map;
uniform sampler2D clouds;
uniform vec2 center;
uniform float radius;
uniform vec3 air;
uniform float pole;
uniform float turn;
uniform float cloudTurn;
uniform float cloudiness;
uniform float gain;
out vec4 color;
const float PI = 3.14159265;
const vec3 LIGHT = normalize(vec3(-0.5, 0.72, 0.48));

vec3 surface(sampler2D image, float longitude, float latitude, float offset) {
  vec2 uv = vec2(longitude / (2.0 * PI) + 0.5 + offset, 0.5 - latitude / PI);
  // A 180. hosszúsági kör ugrása különben csíkot hagyna a képen.
  vec2 dx = dFdx(uv);
  vec2 dy = dFdy(uv);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);
  return textureGrad(image, uv, dx, dy).rgb;
}

void main() {
  vec2 p = (gl_FragCoord.xy - center) / radius;
  float r = length(p);
  float inside = 1.0 - smoothstep(1.0 - 1.5 / radius, 1.0, r);
  vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r * r)));
  float light = smoothstep(-0.15, 1.0, dot(normalize(n), LIGHT));

  vec3 up = vec3(0.0, sin(pole), cos(pole));
  vec3 side = vec3(1.0, 0.0, 0.0);
  vec3 front = cross(side, up);
  float latitude = asin(clamp(dot(n, up), -1.0, 1.0));
  float longitude = atan(dot(n, side), dot(n, front));

  vec3 ground = surface(map, longitude, latitude, turn);
  float cloud = surface(clouds, longitude, latitude, cloudTurn).r * cloudiness;
  ground = mix(ground, vec3(0.95), cloud);
  float rim = pow(1.0 - n.z, 3.0);
  vec3 body = ground * light * gain + air * rim * (0.15 + light) * 0.75;

  float halo = exp(-max(0.0, r - 1.0) * 26.0) * 0.55 * (0.25 + light);
  color = vec4(mix(air * halo, body, inside), max(inside, halo));
}`;

// Telefonon a kisebb kép is éles, és töredéke a letöltendő adat.
const SMALL_SCREEN = 800;

async function loadImage(image: string) {
  const name = window.innerWidth < SMALL_SCREEN ? `${image}-small` : image;
  const reply = await fetch(`/planets/${name}.jpg`);
  if (!reply.ok) throw new Error(`/planets/${name}.jpg: ${reply.status}`);
  return createImageBitmap(await reply.blob());
}

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

function createTexture(gl: WebGL2RenderingContext, unit: number, image: ImageBitmap) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
}

/** A forgó gömb, vagy null, ha a böngésző nem tudja kirajzolni. A slow jelzi, ha nincs videokártya hozzá. */
export async function createGlobe(canvas: HTMLCanvasElement, name: PlanetName): Promise<Globe | null> {
  const options = { antialias: false, powerPreference: 'low-power' } as const;
  let slow = false;
  let context = canvas.getContext('webgl2', { ...options, failIfMajorPerformanceCaveat: true }) as WebGL2RenderingContext | null;
  if (!context) {
    context = canvas.getContext('webgl2', options) as WebGL2RenderingContext | null;
    slow = true;
  }
  const gl = context;
  const program = gl && createProgram(gl);
  if (!gl || !program) return null;
  const { map, clouds, air, pole, start, gain } = PLANETS[name];
  const images = await Promise.all((clouds ? [map, clouds] : [map]).map(loadImage));
  if (gl.isContextLost()) return null;

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  images.forEach((image, unit) => {
    createTexture(gl, unit, image);
    image.close();
  });
  const uniforms = Object.fromEntries(
    UNIFORMS.map((key) => [key, gl.getUniformLocation(program, key)]),
  ) as Record<typeof UNIFORMS[number], WebGLUniformLocation | null>;
  gl.uniform1i(uniforms.map, 0);
  gl.uniform1i(uniforms.clouds, images.length - 1);
  gl.uniform3fv(uniforms.air, air);
  gl.uniform1f(uniforms.pole, pole);
  gl.uniform1f(uniforms.cloudiness, clouds ? 0.85 : 0);

  return {
    slow,
    render(seconds, { x, y, radius }, brightness) {
      const ratio = slow ? 0.5 : Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const turn = (start - seconds / TURN_SECONDS) % 1;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uniforms.center, x * ratio, height - y * ratio);
      gl.uniform1f(uniforms.radius, radius * ratio);
      gl.uniform1f(uniforms.turn, turn);
      gl.uniform1f(uniforms.cloudTurn, turn - ((seconds / TURN_SECONDS) * 0.12) % 1);
      gl.uniform1f(uniforms.gain, gain * brightness);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
