/**
 * Realistic Earth surface shader for the offline globe.
 *
 *  • daylight side: natural-colour imagery, terrain relief from a height map, sun glint on water
 *  • night side: city lights, blended across a soft terminator with a warm twilight band
 *  • atmosphere: Rayleigh-style rim that is blue in daylight and amber at dusk
 *
 * The sun direction is given in view space, so the lighting stays composed for the camera however the
 * globe is rotated (the day side always faces the viewer, with a crescent of night on the far limb).
 */
import { NoColorSpace, RepeatWrapping, SRGBColorSpace, ShaderMaterial, TextureLoader, Vector3, type Texture } from 'three';
import dayUrl from '../assets/globe/earth-day.jpg';
import nightUrl from '../assets/globe/earth-night.jpg';
import reliefUrl from '../assets/globe/earth-topology.png';
import waterUrl from '../assets/globe/earth-water.jpg';

export interface EarthLook {
  /** sun direction in view space (x right, y up, z toward the camera) */
  sun: [number, number, number];
  exposure?: number;
  /** strength of city lights on the night side */
  lights?: number;
  /** strength of the atmospheric rim */
  atmosphere?: number;
  /** 0 = greyscale, 1 = full natural colour */
  saturation?: number;
  /** brightness of the unlit surface */
  night?: number;
}

const VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vPos;
  varying vec3 vN;
  varying vec3 vT;
  varying vec3 vB;
  void main() {
    vUv = uv;
    vec3 n = normalize(normal);
    vec3 east = cross(vec3(0.0, 1.0, 0.0), n);
    east = length(east) < 1e-4 ? vec3(1.0, 0.0, 0.0) : normalize(east);
    vN = normalize(normalMatrix * n);
    vT = normalize(normalMatrix * east);
    vB = normalize(normalMatrix * cross(n, east));
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vPos = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform sampler2D heightMap;
  uniform sampler2D waterMap;
  uniform vec3 sunDir;
  uniform float exposure;
  uniform float lightsGain;
  uniform float atmoGain;
  uniform float saturation;
  uniform float nightGain;
  varying vec2 vUv;
  varying vec3 vPos;
  varying vec3 vN;
  varying vec3 vT;
  varying vec3 vB;

  void main() {
    vec3 N0 = normalize(vN);
    vec3 V = normalize(-vPos);
    vec3 L = normalize(sunDir);

    // terrain relief: tilt the normal by the height gradient
    vec2 e = vec2(1.0 / 2048.0, 1.0 / 1024.0);
    float hx = texture2D(heightMap, vUv + vec2(e.x, 0.0)).r - texture2D(heightMap, vUv - vec2(e.x, 0.0)).r;
    float hy = texture2D(heightMap, vUv + vec2(0.0, e.y)).r - texture2D(heightMap, vUv - vec2(0.0, e.y)).r;
    vec3 N = normalize(N0 - 5.5 * (hx * normalize(vT) + hy * normalize(vB)));

    vec3 dayC = texture2D(dayMap, vUv).rgb;
    vec3 nightC = texture2D(nightMap, vUv).rgb;
    float water = texture2D(waterMap, vUv).r;

    float ndl0 = dot(N0, L);
    float ndl = dot(N, L);
    float day = smoothstep(-0.2, 0.24, ndl0);

    // daylight: soft wrap lighting keeps relief readable without crushing the shadows
    float diffuse = max(ndl * 0.82 + 0.18, 0.0);
    vec3 lit = dayC * (0.04 + 1.22 * diffuse);
    lit = pow(lit, vec3(1.08)); // a little more contrast than the raw imagery
    // deepen open water a touch, then add the sun glint
    lit = mix(lit, lit * vec3(0.82, 0.93, 1.06), water * 0.55);
    vec3 H = normalize(L + V);
    float glint = pow(max(dot(N0, H), 0.0), 70.0) * water;
    lit += vec3(1.0, 0.95, 0.84) * glint * 0.42;

    // twilight: warm, low sun across the terminator
    float dusk = smoothstep(-0.22, 0.02, ndl0) * (1.0 - smoothstep(0.02, 0.34, ndl0));
    lit = mix(lit, lit * vec3(1.28, 0.86, 0.6), dusk * 0.55);

    // night: faint moonlit surface plus city lights
    float lum = dot(nightC, vec3(0.2126, 0.7152, 0.0722));
    float warm = max(nightC.r - nightC.b, 0.0);
    vec3 cities = vec3(1.0, 0.76, 0.42) * (smoothstep(0.012, 0.11, warm) * 1.5 + smoothstep(0.06, 0.4, lum) * 0.9) * lightsGain;
    vec3 night = nightC * nightGain + dayC * 0.012 + cities;

    vec3 col = mix(night, lit, day);

    // atmosphere seen against the surface: strongest at grazing angles
    float edge = 1.0 - max(dot(N0, V), 0.0);
    float rim = pow(edge, 2.4) + pow(edge, 7.0) * 0.9; // broad haze plus a bright line on the limb
    vec3 skyDay = vec3(0.26, 0.5, 1.0);
    vec3 skyDusk = vec3(1.0, 0.52, 0.26);
    float sunlitAir = smoothstep(-0.34, 0.3, ndl0);
    vec3 sky = mix(skyDusk, skyDay, smoothstep(-0.05, 0.4, ndl0));
    col += sky * rim * sunlitAir * 0.8 * atmoGain;

    // grade
    float g = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(g), col, saturation) * exposure;
    col = col / (1.0 + col * 0.22); // gentle highlight roll-off

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

let cache: { day: Texture; night: Texture; relief: Texture; water: Texture } | null = null;
function textures() {
  if (cache) return cache;
  const loader = new TextureLoader();
  const load = (url: string, srgb: boolean) => {
    const t = loader.load(url);
    t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
    t.wrapS = RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  cache = { day: load(dayUrl, true), night: load(nightUrl, true), relief: load(reliefUrl, false), water: load(waterUrl, false) };
  return cache;
}

export function createEarthMaterial(look: EarthLook): ShaderMaterial {
  const t = textures();
  return new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      dayMap: { value: t.day },
      nightMap: { value: t.night },
      heightMap: { value: t.relief },
      waterMap: { value: t.water },
      sunDir: { value: new Vector3(...look.sun).normalize() },
      exposure: { value: look.exposure ?? 1 },
      lightsGain: { value: look.lights ?? 1 },
      atmoGain: { value: look.atmosphere ?? 1 },
      saturation: { value: look.saturation ?? 0.92 },
      nightGain: { value: look.night ?? 0.5 },
    },
  });
}

/** Daylight facing the viewer, a crescent of night and city lights on the lower-right limb. */
export const LOOK_WATCH: EarthLook = { sun: [-0.78, 0.36, 0.5], exposure: 1.08, lights: 1.25, atmosphere: 0.85, saturation: 0.94 };
/** Night side with dawn breaking over the horizon — used for the landing artwork. */
export const LOOK_DAWN: EarthLook = { sun: [0.1, 0.4, -0.91], exposure: 1.2, lights: 4.6, atmosphere: 2.4, saturation: 0.95, night: 1.6 };
