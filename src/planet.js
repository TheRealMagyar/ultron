// The turning planet at the edge of the background. Its surface is a real satellite image, the graphics card draws it.
const planet = (() => {
  // pole is the tilt of the axis: it decides which latitude shows at the top of the globe.
  const PLANETS = {
    earth: { map: 'earth', clouds: 'clouds', air: [0.36, 0.68, 1], pole: 2.05, start: 0.35, gain: 1.15 },
    mars: { map: 'mars', clouds: null, air: [1, 0.56, 0.34], pole: 2.5, start: 0.72, gain: 0.95 },
  };
  const TURN_SECONDS = 300;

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
  // Otherwise the jump at the 180th meridian would leave a stripe in the picture.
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

  const canvas = document.getElementById('planet');
  const images = {};
  let gl = null;
  let uniforms = null;
  let textures = {};
  let shown = null;
  // Without a usable graphics card the processor draws, so ask for new frames less often.
  let slow = false;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  function setup() {
    const options = { antialias: false, powerPreference: 'low-power' };
    gl = canvas.getContext('webgl2', { ...options, failIfMajorPerformanceCaveat: true });
    if (!gl) {
      gl = canvas.getContext('webgl2', options);
      slow = Boolean(gl);
    }
    if (!gl) return;
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.error('The planet could not be drawn:', gl.getProgramInfoLog(program));
      gl = null;
      return;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    uniforms = {};
    for (const name of ['map', 'clouds', 'center', 'radius', 'air', 'pole', 'turn', 'cloudTurn', 'cloudiness', 'gain']) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }
    gl.uniform1i(uniforms.map, 0);
    gl.uniform1i(uniforms.clouds, 1);
    textures = {};
  }

  function loadImage(name) {
    images[name] ??= window.api.app
      .planetImage(name)
      .then((data) => createImageBitmap(new Blob([data], { type: 'image/jpeg' })));
    return images[name];
  }

  function upload(name, image) {
    if (textures[name]) return;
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

  // Loads the images of the planet, and switches to it only then.
  async function show(name) {
    const { map, clouds } = PLANETS[name];
    const names = clouds ? [map, clouds] : [map];
    const loaded = await Promise.all(names.map(loadImage));
    if (!gl || theme.current.planet !== name) return;
    names.forEach((key, index) => upload(key, loaded[index]));
    shown = name;
  }

  // Returns true if the globe was drawn; otherwise the sky draws a simple planet instead.
  function render(seconds, { x, y, radius }, brightness) {
    if (!gl || !shown) return false;
    const { map, clouds, air, pole, start, gain } = PLANETS[shown];
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const turn = (start - seconds / TURN_SECONDS) % 1;
    gl.viewport(0, 0, width, height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[map]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[clouds ?? map]);
    gl.uniform2f(uniforms.center, x * ratio, height - y * ratio);
    gl.uniform1f(uniforms.radius, radius * ratio);
    gl.uniform3fv(uniforms.air, air);
    gl.uniform1f(uniforms.pole, pole);
    gl.uniform1f(uniforms.turn, turn);
    gl.uniform1f(uniforms.cloudTurn, turn - ((seconds / TURN_SECONDS) * 0.12) % 1);
    gl.uniform1f(uniforms.cloudiness, clouds ? 0.85 : 0);
    gl.uniform1f(uniforms.gain, gain * brightness);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  // After waking from sleep, the graphics card can forget the images.
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    shown = null;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    setup();
    window.dispatchEvent(new Event('themechange'));
  });

  setup();
  return { show, render, isSlow: () => slow };
})();
