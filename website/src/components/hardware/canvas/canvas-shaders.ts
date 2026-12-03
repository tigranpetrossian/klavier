import { blurredDiskTable, DISK_REACH_SIGMAS, DISK_TABLE_SIZE } from './blurred-disk';
import {
  GRAZING,
  REFLECTANCE,
  ROUGHNESS_FLOOR,
  SHOULDER_DESATURATION,
  SHOULDER_KNEE,
  SOURCE_WIDENING,
} from './light-model';
import { LIGHT_VECTORS, MAX_LIGHTS, MAX_OP_VECTORS, SIGMA_PER_BLUR, type PackedOp } from './paint-ops';

type CanvasProgram = {
  readonly program: WebGLProgram;
  readonly buffer: WebGLBuffer;
  readonly lights: WebGLBuffer;
  readonly disk: WebGLTexture;
  readonly uniforms: {
    readonly canvasSize: WebGLUniformLocation | null;
    readonly scale: WebGLUniformLocation | null;
    readonly bounds: WebGLUniformLocation | null;
    readonly disk: WebGLUniformLocation | null;
  };
};

type ProgramResult = { ok: true; program: CanvasProgram } | { ok: false; reason: 'compile-failed' | 'link-failed' };

type LinkStatus = 'pending' | 'linked' | 'failed';

type CanvasTarget = { readonly width: number; readonly height: number; readonly scale: number };

const OP_BLOCK = 'OpData';
const OP_BLOCK_BINDING = 0;
const LIGHT_BLOCK = 'Lights';
const LIGHT_BLOCK_BINDING = 1;
const OP_HEADER_VECTORS = 9;
const VECTOR_BYTES = 16;
const OP_BLOCK_BYTES = MAX_OP_VECTORS * VECTOR_BYTES;
const QUAD_VERTICES = 4;
const DISK_UNIT = 0;
const SIMPLEX_SKEW = (Math.sqrt(3) - 1) / 2;
const SIMPLEX_UNSKEW = (3 - Math.sqrt(3)) / 6;
const NOISE_HEIGHT_SPREAD = 0.00543;
const NOISE_SLOPE_SPREAD = 0.026;
const OCTAVE_TURN = 0.6435;
const GRAIN_COARSE_SCALE = 2.3;
const GRAIN_FINE_SHARE = 2 / Math.sqrt(5);
const GRAIN_COARSE_SHARE = 1 / Math.sqrt(5);
const GRAIN_FINE_SEED = 0x9e37;
const GRAIN_COARSE_SEED = 0x7f4a;
const MOTTLE_SEED = 0x3c6e;
const MOTTLE_OCTAVES = 3;
const RING_SEED = 0x51d3;
const RING_DEPTH_SPREAD = 0.4;

const VERTEX_SHADER = `#version 300 es
uniform vec2 uCanvasSize;
uniform float uScale;
uniform vec4 uBounds;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  vec2 css = mix(uBounds.xy, uBounds.zw, corner);
  vec2 device = css * uScale;
  vec2 clip = device / uCanvasSize * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp int;

layout(std140) uniform ${OP_BLOCK} { vec4 data[${MAX_OP_VECTORS}]; };
layout(std140) uniform ${LIGHT_BLOCK} { vec4 lights[${LIGHT_VECTORS}]; };
uniform vec2 uCanvasSize;
uniform float uScale;
uniform sampler2D uDisk;
out vec4 outColor;

const float SQRT1_2 = 0.7071067811865476;
const float PI = 3.141592653589793;
const float REFLECTANCE = ${REFLECTANCE.toFixed(4)};
const float GRAZING = ${GRAZING.toExponential()};
const float ROUGHNESS_FLOOR = ${ROUGHNESS_FLOOR.toFixed(4)};
const float SOURCE_WIDENING = ${SOURCE_WIDENING.toFixed(6)};
const float SHOULDER_KNEE = ${SHOULDER_KNEE.toFixed(4)};
const float SHOULDER_DESATURATION = ${SHOULDER_DESATURATION.toFixed(4)};
const int MAX_LIGHTS = ${MAX_LIGHTS};
const float INV_SQRT_2PI = 0.3989422804014327;
const float SIGMA_PER_BLUR = ${SIGMA_PER_BLUR.toFixed(4)};
const float HARD_EDGE_SIGMA = 0.5;
const float PIXEL_VARIANCE = 1.0 / 12.0;
const float DISK_REACH = ${DISK_REACH_SIGMAS.toFixed(1)};
const float DISK_TABLE_SIZE = ${DISK_TABLE_SIZE.toFixed(1)};
const float HASH_TO_TURN = ${((2 * Math.PI) / 2 ** 32).toExponential()};
const float SIMPLEX_SKEW = ${SIMPLEX_SKEW.toFixed(10)};
const float SIMPLEX_UNSKEW = ${SIMPLEX_UNSKEW.toFixed(10)};
const float NOISE_HEIGHT_SPREAD = ${NOISE_HEIGHT_SPREAD.toExponential()};
const float NOISE_SLOPE_SPREAD = ${NOISE_SLOPE_SPREAD.toExponential()};
const float OCTAVE_COS = ${Math.cos(OCTAVE_TURN).toFixed(10)};
const float OCTAVE_SIN = ${Math.sin(OCTAVE_TURN).toFixed(10)};
const float GRAIN_COARSE_SCALE = ${GRAIN_COARSE_SCALE.toFixed(4)};
const float GRAIN_FINE_SHARE = ${GRAIN_FINE_SHARE.toFixed(10)};
const float GRAIN_COARSE_SHARE = ${GRAIN_COARSE_SHARE.toFixed(10)};
const uint GRAIN_FINE_SEED = ${GRAIN_FINE_SEED}u;
const uint GRAIN_COARSE_SEED = ${GRAIN_COARSE_SEED}u;
const uint MOTTLE_SEED = ${MOTTLE_SEED}u;
const int MOTTLE_OCTAVES = ${MOTTLE_OCTAVES};
const uint RING_SEED = ${RING_SEED}u;
const float RING_DEPTH_SPREAD = ${RING_DEPTH_SPREAD.toFixed(4)};
const float HASH_TO_UNIT = ${(1 / 2 ** 32).toExponential()};
const float GL_X[4] = float[4](0.1834346424956498, 0.5255324099163290, 0.7966664774136267, 0.9602898564975363);
const float GL_W[4] = float[4](0.3626837833783620, 0.3137066458778873, 0.2223810344533745, 0.1012285362903763);

struct Shape { vec2 center; vec2 half_; vec4 radii; float rotation; };

float erfApprox(float x) {
  float a = abs(x);
  float t = 1.0 / (1.0 + 0.3275911 * a);
  float y = 1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-a * a);
  return sign(x) * y;
}

float phi(float z) { return 0.5 + 0.5 * erfApprox(z * SQRT1_2); }

float gaussian(float d, float s) { return INV_SQRT_2PI / s * exp(-0.5 * d * d / (s * s)); }

float spanX(float u, float reach, float s) { return phi((reach - u) / s) - phi((-reach - u) / s); }

Shape readShape(int at) {
  vec4 rotation = data[at + 2];
  return Shape(data[at].xy, data[at].zw, data[at + 1], rotation.x);
}

vec2 localPoint(vec2 p, Shape shape) {
  vec2 d = p - shape.center;
  if (shape.rotation == 0.0) return d;
  float a = radians(-shape.rotation);
  return vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a));
}

float cornerRadius(vec2 q, vec4 radii) {
  float r = q.x > 0.0 ? (q.y > 0.0 ? radii.z : radii.y) : (q.y > 0.0 ? radii.w : radii.x);
  return r;
}

float roundedBoxDistance(vec2 q, vec2 h, float r) {
  r = min(r, min(h.x, h.y));
  vec2 k = abs(q) - h + r;
  return length(max(k, 0.0)) + min(max(k.x, k.y), 0.0) - r;
}

vec2 roundedBoxNormal(vec2 q, vec2 h, float r) {
  r = min(r, min(h.x, h.y));
  vec2 k = abs(q) - h + r;
  vec2 side = vec2(q.x < 0.0 ? -1.0 : 1.0, q.y < 0.0 ? -1.0 : 1.0);
  if (k.x > 0.0 && k.y > 0.0) return normalize(k) * side;
  return k.x > k.y ? vec2(side.x, 0.0) : vec2(0.0, side.y);
}

float pixelCoverage(float inside, vec2 normal) {
  vec2 a = abs(normal);
  float wide = max(a.x, a.y);
  float narrow = min(a.x, a.y);
  float reach = 0.5 * (wide + narrow);
  if (inside <= -reach) return 0.0;
  if (inside >= reach) return 1.0;
  if (narrow < 1e-4) return clamp(inside / wide + 0.5, 0.0, 1.0);
  float rise = inside + reach;
  if (rise <= narrow) return rise * rise / (2.0 * wide * narrow);
  float fall = reach - inside;
  if (fall <= narrow) return 1.0 - fall * fall / (2.0 * wide * narrow);
  return (rise - 0.5 * narrow) / wide;
}

float edgeCoverage(vec2 q, vec2 h, float r, float rotation) {
  vec2 normal = roundedBoxNormal(q, h, r);
  if (rotation != 0.0) {
    float a = radians(rotation);
    normal = vec2(normal.x * cos(a) - normal.y * sin(a), normal.x * sin(a) + normal.y * cos(a));
  }
  return pixelCoverage(-roundedBoxDistance(q, h, r) * uScale, normal);
}

float bandIntegral(float u, float v, vec2 h, float r, float s) {
  if (r <= 0.0) return 0.0;
  float cy = h.y - r;
  float lo = clamp((v - 4.0 * s - cy) / r, 0.0, 1.0);
  float hi = clamp((v + 4.0 * s - cy) / r, 0.0, 1.0);
  if (hi <= lo) return 0.0;
  float t0 = asin(lo);
  float t1 = asin(hi);
  float middle = 0.5 * (t0 + t1);
  float halfSpan = 0.5 * (t1 - t0);
  float sum = 0.0;
  for (int i = 0; i < 4; i++) {
    for (int k = -1; k <= 1; k += 2) {
      float t = middle + float(k) * halfSpan * GL_X[i];
      float yy = cy + r * sin(t);
      float reach = h.x - r + r * cos(t);
      sum += GL_W[i] * gaussian(v - yy, s) * spanX(u, reach, s) * r * cos(t);
    }
  }
  return sum * halfSpan;
}

float blurredDisk(float distance, float radius, float s) {
  float edge = (distance - radius) / s;
  if (edge >= DISK_REACH) return 0.0;
  if (edge <= -DISK_REACH) return 1.0;
  vec2 cell = vec2(0.5 + 0.5 * edge / DISK_REACH, s / (s + radius));
  return textureLod(uDisk, (cell * (DISK_TABLE_SIZE - 1.0) + 0.5) / DISK_TABLE_SIZE, 0.0).r;
}

float blurredBox(vec2 q, vec2 h, float r, float s) {
  float u = abs(q.x);
  float v = abs(q.y);
  if (u > h.x + 4.0 * s || v > h.y + 4.0 * s) return 0.0;
  r = min(r, min(h.x, h.y));
  if (r >= max(h.x, h.y)) return blurredDisk(length(q), r, s);
  if (roundedBoxDistance(q, h, r) < -4.0 * s) return 1.0;
  float cy = h.y - r;
  if (u < h.x - r - 4.0 * s || v < cy - 4.0 * s) return spanX(u, h.x, s) * spanX(v, h.y, s);
  float middle = spanX(u, h.x, s) * (phi((cy - v) / s) - phi((-cy - v) / s));
  return clamp(middle + bandIntegral(u, v, h, r, s) + bandIntegral(u, -v, h, r, s), 0.0, 1.0);
}

float boxAlpha(vec2 q, vec2 h, float r, float sigma, float rotation) {
  if (h.x <= 0.0 || h.y <= 0.0) return 0.0;
  if (sigma * uScale < HARD_EDGE_SIGMA) return edgeCoverage(q, h, r, rotation);
  return blurredBox(q, h, r, sigma);
}

float shapeCoverage(vec2 p, Shape shape) {
  vec2 q = localPoint(p, shape);
  return boxAlpha(q, shape.half_, cornerRadius(q, shape.radii), 0.0, shape.rotation);
}

float spreadRadius(float r, float spread) {
  if (r <= 0.0) return 0.0;
  if (spread >= 0.0) {
    float ratio = r / max(spread, 1e-6);
    float adjust = ratio < 1.0 ? 1.0 + pow(ratio - 1.0, 3.0) : 1.0;
    return r + spread * adjust;
  }
  return max(r + spread, 0.0);
}

float clockAngle(vec2 d) {
  float up = -d.y;
  return degrees(atan(d.x, abs(up) < 1e-9 ? 1e-9 : up));
}

vec4 sourceOver(vec4 below, vec4 above) { return above + below * (1.0 - above.a); }

vec3 blendColor(vec3 backdrop, vec3 source, int mode) {
  if (mode == 1) {
    return mix(2.0 * backdrop * source, 1.0 - 2.0 * (1.0 - backdrop) * (1.0 - source), step(0.5, backdrop));
  }
  return backdrop + source - backdrop * source;
}

vec4 blendOver(vec4 below, vec3 source, float alpha, int mode) {
  if (mode == 0) return sourceOver(below, vec4(source * alpha, alpha));
  vec3 backdrop = below.a > 0.0 ? below.rgb / below.a : vec3(0.0);
  vec3 mixed = (1.0 - below.a) * source + below.a * blendColor(backdrop, source, mode);
  return vec4(alpha * mixed + (1.0 - alpha) * below.rgb, alpha + below.a * (1.0 - alpha));
}

float paintParameter(vec2 p, int at, int kind) {
  vec4 geometry = data[at + 1];
  if (kind == 1) {
    float angle = radians(data[at + 2].x);
    vec2 direction = vec2(sin(angle), -cos(angle));
    float lineLength = abs(geometry.z * direction.x) + abs(geometry.w * direction.y);
    return dot(p - geometry.xy, direction) / max(lineLength, 1e-6) + 0.5;
  }
  if (kind == 2) return length((p - geometry.xy) / max(geometry.zw, vec2(1e-6)));
  vec2 d = p - geometry.xy;
  float turn = clockAngle(d) - data[at + 2].x;
  return mod(turn, 360.0) / 360.0;
}

vec4 stopColor(int at, int index) { return data[at + 3 + index * 2 + 1]; }
float stopPosition(int at, int index) { return data[at + 3 + index * 2].x; }

vec3 encodeSrgb(vec3 linear) {
  vec3 c = clamp(linear, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 shoulder(vec3 color) {
  float peak = max(color.r, max(color.g, color.b));
  if (peak <= SHOULDER_KNEE) return color;
  float room = 1.0 - SHOULDER_KNEE;
  float compressed = 1.0 - room * room / (peak + room - SHOULDER_KNEE);
  float whiten = 1.0 - 1.0 / (SHOULDER_DESATURATION * (peak - compressed) + 1.0);
  return mix(color * (compressed / peak), vec3(compressed), whiten);
}

float ggx(float facing, float alpha) {
  float a2 = alpha * alpha;
  float d = facing * facing * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d);
}

float smithVisibility(float viewCosine, float lightCosine, float alpha) {
  float a2 = alpha * alpha;
  float alongView = lightCosine * sqrt(viewCosine * viewCosine * (1.0 - a2) + a2);
  float alongLight = viewCosine * sqrt(lightCosine * lightCosine * (1.0 - a2) + a2);
  return 0.5 / (alongView + alongLight);
}

float schlick(float cosine) {
  return REFLECTANCE + (1.0 - REFLECTANCE) * pow(1.0 - cosine, 5.0);
}

float microfacetLobe(vec3 normal, vec3 direction, vec3 view, float alpha) {
  vec3 halfway = normalize(direction + view);
  float lightCosine = max(dot(normal, direction), 0.0);
  float viewCosine = max(dot(normal, view), GRAZING);
  return PI * ggx(max(dot(normal, halfway), 0.0), alpha) * smithVisibility(viewCosine, lightCosine, alpha);
}

float lobeWidth(float roughness, float width, float distance) {
  return clamp(roughness + SOURCE_WIDENING * width / distance, ROUGHNESS_FLOOR, 1.0);
}

float centreLobe(vec4 place, float roughness) {
  vec3 centre = vec3(lights[0].xy, 0.0);
  vec3 toLight = place.xyz - centre;
  float distance = max(length(toLight), 1e-6);
  float alpha = lobeWidth(roughness, place.w, distance);
  return max(microfacetLobe(vec3(0.0, 0.0, 1.0), toLight / distance, vec3(0.0, 0.0, 1.0), alpha), 1e-6);
}

uint cellHash(ivec2 cell, uint seed) {
  uvec2 v = uvec2(cell) + uvec2(0u, seed);
  v = v * 1664525u + 1013904223u;
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v ^= v >> 16u;
  v.x += v.y * 1664525u;
  v.y += v.x * 1664525u;
  v ^= v >> 16u;
  return v.x;
}

vec3 simplexCorner(vec2 offset, ivec2 cell, uint seed) {
  float falloff = 0.5 - dot(offset, offset);
  if (falloff <= 0.0) return vec3(0.0);
  float angle = float(cellHash(cell, seed)) * HASH_TO_TURN;
  vec2 gradient = vec2(cos(angle), sin(angle));
  float along = dot(gradient, offset);
  float squared = falloff * falloff;
  return vec3(squared * squared * along, squared * squared * gradient - 8.0 * squared * falloff * along * offset);
}

vec3 simplexNoise(vec2 p, uint seed) {
  vec2 cell = floor(p + (p.x + p.y) * SIMPLEX_SKEW);
  vec2 first = p - cell + (cell.x + cell.y) * SIMPLEX_UNSKEW;
  vec2 middle = first.x > first.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  ivec2 corner = ivec2(cell);
  vec3 sum = simplexCorner(first, corner, seed)
    + simplexCorner(first - middle + SIMPLEX_UNSKEW, corner + ivec2(middle), seed)
    + simplexCorner(first - 1.0 + 2.0 * SIMPLEX_UNSKEW, corner + 1, seed);
  return vec3(sum.x / NOISE_HEIGHT_SPREAD, sum.yz / NOISE_SLOPE_SPREAD);
}

vec2 turnOctave(vec2 q) { return mat2(OCTAVE_COS, OCTAVE_SIN, -OCTAVE_SIN, OCTAVE_COS) * q; }

struct Grain { float height; vec2 slope; float unresolved; };

Grain grainAt(vec2 p, float size) {
  float coarseSize = size * GRAIN_COARSE_SCALE;
  float fineSeen = min(1.0, size * uScale);
  float coarseSeen = min(1.0, coarseSize * uScale);
  vec3 fine = simplexNoise(p / size, GRAIN_FINE_SEED);
  vec3 coarse = simplexNoise(turnOctave(p / coarseSize), GRAIN_COARSE_SEED);
  vec3 seen = fine * (GRAIN_FINE_SHARE * fineSeen) + coarse * (GRAIN_COARSE_SHARE * coarseSeen);
  float unresolved = GRAIN_FINE_SHARE * GRAIN_FINE_SHARE * (1.0 - fineSeen * fineSeen)
    + GRAIN_COARSE_SHARE * GRAIN_COARSE_SHARE * (1.0 - coarseSeen * coarseSeen);
  return Grain(seen.x, seen.yz, unresolved);
}

float mottleAt(vec2 p, float size) {
  vec2 q = p / size;
  float sum = 0.0;
  float weight = 1.0;
  float power = 0.0;
  for (int octave = 0; octave < MOTTLE_OCTAVES; octave++) {
    sum += weight * simplexNoise(q, MOTTLE_SEED + uint(octave)).x;
    power += weight * weight;
    q = turnOctave(q) * 2.0;
    weight *= 0.5;
  }
  return sum / sqrt(power);
}

float ringHeight(float radius, vec4 rings) {
  float index = floor(radius / rings.x);
  float across = (radius - index * rings.x) / min(rings.y, rings.x);
  if (across >= 1.0) return 0.0;
  float cut = 1.0 - RING_DEPTH_SPREAD * float(cellHash(ivec2(int(index), 0), RING_SEED)) * HASH_TO_UNIT;
  return -rings.z * cut * 0.5 * (1.0 - cos(2.0 * PI * across));
}

vec2 ringSlope(vec2 local, vec4 rings) {
  float radius = length(local);
  float footprint = 1.0 / uScale;
  float inner = max(radius - 0.5 * footprint, 0.0);
  float rise = ringHeight(inner + footprint, rings) - ringHeight(inner, rings);
  return rise / footprint * local / max(radius, 1e-6);
}

vec4 litColor(vec2 p, int at) {
  vec4 albedo = data[at + 1];
  vec4 surface = data[at + 2];
  vec4 frame = data[at + 3];
  vec4 grain = data[at + 4];
  vec4 mottle = data[at + 5];
  vec4 rings = data[at + 6];
  vec2 local = p - frame.xy;
  vec3 normal = surface.y == 0.0 ? vec3(0.0, 0.0, 1.0)
    : normalize(vec3(surface.y * local / max(max(frame.z, frame.w), 1e-6), 1.0));
  vec3 base = albedo.rgb;
  float roughness = surface.x * surface.x;
  if (grain.x > 0.0) {
    Grain bumps = grainAt(local, grain.x);
    normal = normalize(vec3(normal.xy - grain.y * bumps.slope * normal.z, normal.z));
    base *= exp2(grain.z * bumps.height);
    roughness = sqrt(roughness * roughness + 2.0 * grain.y * grain.y * bumps.unresolved);
  }
  if (mottle.x > 0.0) base *= exp2(mottle.y * mottleAt(local, mottle.x));
  if (rings.x > 0.0 && rings.y > 0.0 && rings.z > 0.0) {
    normal = normalize(vec3(normal.xy - ringSlope(local, rings) * normal.z, normal.z));
  }
  float metal = clamp(surface.w, 0.0, 1.0);
  vec3 point = vec3(p, surface.z);
  vec3 view = normalize(lights[0].xyz - point);
  int count = int(lights[0].w);
  float highlights = lights[1].w;
  vec3 direct = vec3(0.0);
  vec3 sheen = vec3(0.0);
  vec3 specular = vec3(0.0);
  for (int i = 0; i < MAX_LIGHTS; i++) {
    if (i >= count) break;
    vec4 place = lights[2 + i * 3];
    vec4 tone = lights[3 + i * 3];
    float nearest = lights[4 + i * 3].x;
    vec3 toLight = place.xyz - point;
    float distance = max(length(toLight), 1e-6);
    vec3 direction = toLight / distance;
    vec3 incoming = tone.rgb * exp2(-tone.w * max(distance - nearest, 0.0)) * max(dot(normal, direction), 0.0);
    float lobe = microfacetLobe(normal, direction, view, lobeWidth(roughness, place.w, distance));
    direct += incoming;
    specular += incoming * lobe * schlick(clamp(dot(view, normalize(direction + view)), 0.0, 1.0));
    if (metal > 0.0) sheen += incoming * lobe / centreLobe(place, roughness);
  }
  vec3 color = shoulder(base * (lights[1].rgb + (1.0 - metal) * direct + metal * sheen) + highlights * specular);
  return vec4(encodeSrgb(color) * albedo.a, albedo.a);
}

vec4 paintColor(vec2 p, int at) {
  vec4 head = data[at];
  int kind = int(head.x);
  if (kind == 0) return data[at + 1];
  if (kind == 4) return litColor(p, at);
  int count = int(head.y);
  float t = paintParameter(p, at, kind);
  float first = stopPosition(at, 0);
  float last = stopPosition(at, count - 1);
  if (head.z > 0.5 && last > first) t = first + mod(t - first, last - first);
  if (t <= first) return stopColor(at, 0);
  for (int i = 1; i < count; i++) {
    float position = stopPosition(at, i);
    if (t <= position) {
      float previous = stopPosition(at, i - 1);
      float amount = position > previous ? (t - previous) / (position - previous) : 1.0;
      return mix(stopColor(at, i - 1), stopColor(at, i), amount);
    }
  }
  return stopColor(at, count - 1);
}

int paintLength(int at) {
  int kind = int(data[at].x);
  if (kind == 0) return 2;
  if (kind == 4) return 7;
  return 3 + int(data[at].y) * 2;
}

float shadowAlpha(vec2 p, Shape shape, vec4 layer, bool inset) {
  vec2 q = localPoint(p, shape) - layer.xy;
  float r = cornerRadius(q, shape.radii);
  float sigma = layer.z * SIGMA_PER_BLUR;
  if (inset) {
    float hole = layer.w >= 0.0 ? max(r - layer.w, 0.0) : spreadRadius(r, -layer.w);
    return 1.0 - boxAlpha(q, shape.half_ - layer.w, hole, sigma, shape.rotation);
  }
  return boxAlpha(q, shape.half_ + layer.w, spreadRadius(r, layer.w), sigma, shape.rotation);
}

vec4 shadowOp(vec2 p, int at) {
  int count = int(data[at].x);
  bool clipOut = data[at].y > 0.5;
  Shape shape = readShape(at + 1);
  float outside = clipOut ? 1.0 - shapeCoverage(p, shape) : 1.0;
  if (outside <= 0.0) return vec4(0.0);
  vec4 color = vec4(0.0);
  for (int i = count - 1; i >= 0; i--) {
    int layer = at + 4 + i * 2;
    float alpha = shadowAlpha(p, shape, data[layer], false) * outside;
    color = sourceOver(color, data[layer + 1] * alpha);
  }
  return color;
}

vec4 bodyOp(vec2 p, int at) {
  int count = int(data[at].x);
  int cursor = at + 1;
  vec4 color = vec4(0.0);
  for (int i = 0; i < count; i++) {
    int kind = int(data[cursor].x);
    bool masked = data[cursor].y > 0.5;
    Shape area = readShape(cursor + 1);
    int body = cursor + 4;
    if (kind == 1) {
      vec4 settings = data[body];
      int paintAt = body + 1;
      int maskAt = paintAt + paintLength(paintAt);
      cursor = maskAt + (masked ? paintLength(maskAt) : 0);
      vec2 q = localPoint(p, area);
      float alpha = boxAlpha(q, area.half_, cornerRadius(q, area.radii), settings.z, area.rotation) * settings.y;
      if (alpha <= 0.0) continue;
      vec4 paint = paintColor(p, paintAt);
      if (masked) paint *= paintColor(p, maskAt).a;
      int mode = int(settings.x);
      color = mode == 0 ? sourceOver(color, paint * alpha)
        : blendOver(color, paint.a > 0.0 ? paint.rgb / paint.a : vec3(0.0), paint.a * alpha, mode);
    } else {
      int maskAt = body + 2;
      cursor = maskAt + (masked ? paintLength(maskAt) : 0);
      float alpha = shadowAlpha(p, area, data[body], true);
      if (alpha <= 0.0) continue;
      if (masked) alpha *= paintColor(p, maskAt).a;
      color = sourceOver(color, data[body + 1] * alpha * shapeCoverage(p, area));
    }
  }
  return color;
}

float strokeProfile(float distance, float width, float sigma) {
  if (sigma <= 0.0) return clamp(0.5 + (0.5 * width - distance) * uScale, 0.0, 1.0);
  float scale = 1.0 / (sqrt(sigma * sigma + PIXEL_VARIANCE / (uScale * uScale)) * 1.4142135623730951);
  return 0.5 * (erfApprox((0.5 * width - distance) * scale) + erfApprox((0.5 * width + distance) * scale));
}

vec2 onCircle(vec2 center, float radius, float angle) {
  float a = radians(angle);
  return center + radius * vec2(sin(a), -cos(a));
}

float strokeDistance(vec2 p, int at) {
  vec4 dots = data[at];
  vec4 circle = data[at + 1];
  vec4 arc = data[at + 2];
  vec2 d = p - circle.xy;
  float turn = mod(clockAngle(d) - arc.x, 360.0);
  if (dots.y > 0.0) {
    float nearest = clamp(floor(turn / dots.z + 0.5), 0.0, dots.y - 1.0);
    float distance = length(p - onCircle(circle.xy, circle.z, arc.x + nearest * dots.z));
    distance = min(distance, length(p - onCircle(circle.xy, circle.z, arc.x)));
    return min(distance, length(p - onCircle(circle.xy, circle.z, arc.x + (dots.y - 1.0) * dots.z)));
  }
  if (turn <= arc.y) return abs(length(d) - circle.z);
  float start = length(p - onCircle(circle.xy, circle.z, arc.x));
  return min(start, length(p - onCircle(circle.xy, circle.z, arc.x + arc.y)));
}

vec4 strokeOp(vec2 p, int at) {
  int glows = int(data[at].x);
  float distance = strokeDistance(p, at);
  float width = data[at + 1].w;
  float sigma = data[at + 2].z;
  vec4 color = vec4(0.0);
  for (int i = glows - 1; i >= 0; i--) {
    int glow = at + 4 + i * 2;
    float glowSigma = sqrt(sigma * sigma + pow(data[glow].x * SIGMA_PER_BLUR, 2.0));
    color = sourceOver(color, data[glow + 1] * strokeProfile(distance, width, glowSigma));
  }
  return sourceOver(color, data[at + 3] * strokeProfile(distance, width, sigma));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uCanvasSize.y - gl_FragCoord.y) / uScale;
  if (data[5].x > 0.5 && shapeCoverage(p, readShape(6)) >= 1.0) discard;
  int kind = int(data[0].x);
  int at = ${OP_HEADER_VECTORS};
  vec4 color = kind == 1 ? shadowOp(p, at) : kind == 2 ? bodyOp(p, at) : strokeOp(p, at);
  if (data[1].x > 0.5) color *= shapeCoverage(p, readShape(2));
  outColor = color;
}`;

function createCanvasProgram(gl: WebGL2RenderingContext): ProgramResult {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  if (vertex === null || fragment === null) {
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return { ok: false, reason: 'compile-failed' };
  }
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const lights = gl.createBuffer();
  const disk = diskTexture(gl);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  return {
    ok: true,
    program: {
      program,
      buffer,
      lights,
      disk,
      uniforms: {
        canvasSize: gl.getUniformLocation(program, 'uCanvasSize'),
        scale: gl.getUniformLocation(program, 'uScale'),
        bounds: gl.getUniformLocation(program, 'uBounds'),
        disk: gl.getUniformLocation(program, 'uDisk'),
      },
    },
  };
}

function linkStatus(gl: WebGL2RenderingContext, program: CanvasProgram): LinkStatus {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  if (parallel !== null && gl.getProgramParameter(program.program, parallel.COMPLETION_STATUS_KHR) === false) {
    return 'pending';
  }
  if (gl.getProgramParameter(program.program, gl.LINK_STATUS) !== true) return 'failed';
  bindBlocks(gl, program);
  return 'linked';
}

function drawOps(
  gl: WebGL2RenderingContext,
  program: CanvasProgram,
  ops: readonly PackedOp[],
  lights: Float32Array,
  target: CanvasTarget
): void {
  const alignment = Math.max(VECTOR_BYTES, Number(gl.getParameter(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT)));
  const offsets = blockOffsets(ops, alignment);
  const upload = new Float32Array((offsets.total + OP_BLOCK_BYTES) / Float32Array.BYTES_PER_ELEMENT);
  ops.forEach((op, index) => upload.set(op.data, offsets.starts[index] / Float32Array.BYTES_PER_ELEMENT));
  gl.useProgram(program.program);
  gl.bindBuffer(gl.UNIFORM_BUFFER, program.lights);
  gl.bufferData(gl.UNIFORM_BUFFER, lights, gl.STREAM_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, LIGHT_BLOCK_BINDING, program.lights);
  gl.bindBuffer(gl.UNIFORM_BUFFER, program.buffer);
  gl.bufferData(gl.UNIFORM_BUFFER, upload, gl.STREAM_DRAW);
  gl.uniform2f(program.uniforms.canvasSize, target.width, target.height);
  gl.uniform1f(program.uniforms.scale, target.scale);
  gl.uniform1i(program.uniforms.disk, DISK_UNIT);
  gl.activeTexture(gl.TEXTURE0 + DISK_UNIT);
  gl.bindTexture(gl.TEXTURE_2D, program.disk);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  ops.forEach((op, index) => {
    const { x, y, width, height } = op.bounds;
    gl.uniform4f(program.uniforms.bounds, x, y, x + width, y + height);
    gl.bindBufferRange(gl.UNIFORM_BUFFER, OP_BLOCK_BINDING, program.buffer, offsets.starts[index], OP_BLOCK_BYTES);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, QUAD_VERTICES);
  });
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (shader === null) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

function diskTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, DISK_TABLE_SIZE, DISK_TABLE_SIZE, 0, gl.RED, gl.FLOAT, blurredDiskTable());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return texture;
}

function bindBlocks(gl: WebGL2RenderingContext, program: CanvasProgram): void {
  gl.uniformBlockBinding(program.program, gl.getUniformBlockIndex(program.program, OP_BLOCK), OP_BLOCK_BINDING);
  const lights = gl.getUniformBlockIndex(program.program, LIGHT_BLOCK);
  if (lights !== gl.INVALID_INDEX) gl.uniformBlockBinding(program.program, lights, LIGHT_BLOCK_BINDING);
}

function blockOffsets(ops: readonly PackedOp[], alignment: number): { starts: number[]; total: number } {
  const starts: number[] = [];
  let total = 0;
  for (const op of ops) {
    starts.push(total);
    total += Math.ceil(op.data.byteLength / alignment) * alignment;
  }
  return { starts, total };
}

export { createCanvasProgram, drawOps, linkStatus };
export type { CanvasProgram, CanvasTarget, LinkStatus, ProgramResult };
