import {
  ApcaVerdict,
  ContrastAuditResult,
  CvdAuditResult,
  CvdType,
  DesignSystemTokens,
  GamutCusp,
  GamutMappingResult,
  HarmonyMode,
  HslColor,
  HsvColor,
  OklchColor,
  QuantizedColor,
  RgbColor,
  SwatchItem,
  TargetGamut,
  WcagVerdict,
} from './types.js';

export * from './types.js';
export * from './exporter.js';

let wasmModule: any = null;

/**
 * Loads the WebAssembly build of the Rust engine. Every function below then
 * runs through it; without this call, or when the module cannot be loaded,
 * the TypeScript implementations run instead and return the same values.
 *
 * `source` is the directory the wasm-pack output is served from, with a
 * trailing slash. The specifier is assembled at runtime so that a bundler
 * does not try to resolve it when the files are not present.
 */
export async function initColorustWasm(source = '/wasm/'): Promise<boolean> {
  if (wasmModule) return true;
  try {
    if (typeof window !== 'undefined' && ((window as any).colorust_wasm || (window as any).auracolor_wasm)) {
      wasmModule = (window as any).colorust_wasm || (window as any).auracolor_wasm;
      return true;
    }
    const entry = `${source}colorust_wasm.js`;
    const mod = await import(/* @vite-ignore */ entry);
    await mod.default(`${source}colorust_wasm_bg.wasm`);
    wasmModule = mod;
    return true;
  } catch {
    return false;
  }
}

/** True when the Rust engine is loaded and serving the calls below. */
export function isWasmActive(): boolean {
  return wasmModule !== null;
}

export const initAuraColorWasm = initColorustWasm;

export function parseHex(hex: string): RgbColor | null {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return isNaN(r) || isNaN(g) || isNaN(b) ? null : { r, g, b, a: 1.0 };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return isNaN(r) || isNaN(g) || isNaN(b) ? null : { r, g, b, a: 1.0 };
  }
  if (clean.length === 8) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    const a = parseInt(clean.substring(6, 8), 16) / 255.0;
    return isNaN(r) || isNaN(g) || isNaN(b) || isNaN(a) ? null : { r, g, b, a };
  }
  return null;
}

export function rgbToHex(rgb: RgbColor): string {
  const toHex = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`.toUpperCase();
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1.0 / 2.4) - 0.055;
}

function cbrtSigned(x: number): number {
  return Math.sign(x) * Math.cbrt(Math.abs(x));
}

export function hexToOklch(hex: string): OklchColor | null {
  if (wasmModule) {
    try {
      return wasmModule.hex_to_oklch_wasm(hex) as OklchColor;
    } catch {
      return null;
    }
  }
  const rgb = parseHex(hex);
  if (!rgb) return null;

  const r = srgbToLinear(rgb.r / 255.0);
  const g = srgbToLinear(rgb.g / 255.0);
  const b = srgbToLinear(rgb.b / 255.0);

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;

  const l_ = cbrtSigned(l);
  const m_ = cbrtSigned(m);
  const s_ = cbrtSigned(s);

  const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
  const b_ = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;

  const C = Math.sqrt(a * a + b_ * b_);
  let H = (Math.atan2(b_, a) * 180.0) / Math.PI;
  if (H < 0) H += 360.0;

  return { l: L, c: C, h: H, alpha: rgb.a };
}

export function oklchToHex(l: number, c: number, h: number): string {
  if (wasmModule) return wasmModule.oklch_to_hex_wasm(l, c, h) as string;
  const hRad = (h * Math.PI) / 180.0;
  const a_ = c * Math.cos(hRad);
  const b_ = c * Math.sin(hRad);

  const l_ = l + 0.3963377774 * a_ + 0.2158037573 * b_;
  const m_ = l - 0.1055613458 * a_ - 0.0638541728 * b_;
  const s_ = l - 0.0894841775 * a_ - 1.2914855480 * b_;

  const lLin = l_ * l_ * l_;
  const mLin = m_ * m_ * m_;
  const sLin = s_ * s_ * s_;

  const rLin = 4.0767416621 * lLin - 3.3077115913 * mLin + 0.2309699292 * sLin;
  const gLin = -1.2684380046 * lLin + 2.6097574011 * mLin - 0.3413193965 * sLin;
  const bLin = -0.0041960863 * lLin - 0.7034186147 * mLin + 1.7076147010 * sLin;

  const r = Math.round(Math.max(0, Math.min(255, linearToSrgb(rLin) * 255.0)));
  const g = Math.round(Math.max(0, Math.min(255, linearToSrgb(gLin) * 255.0)));
  const b = Math.round(Math.max(0, Math.min(255, linearToSrgb(bLin) * 255.0)));

  return rgbToHex({ r, g, b });
}

export function relativeLuminance(rgb: RgbColor): number {
  const r = srgbToLinear(rgb.r / 255.0);
  const g = srgbToLinear(rgb.g / 255.0);
  const b = srgbToLinear(rgb.b / 255.0);
  return 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
}

export function auditWcag21(fg: RgbColor, bg: RgbColor): WcagVerdict {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const ratio = (lighter + 0.05) / (darker + 0.05);

  return {
    ratio,
    normal_aa: ratio >= 4.5,
    large_aa: ratio >= 3.0,
    normal_aaa: ratio >= 7.0,
    large_aaa: ratio >= 4.5,
  };
}

function apcaY(rgb: RgbColor): number {
  const r = Math.pow(rgb.r / 255.0, 2.4);
  const g = Math.pow(rgb.g / 255.0, 2.4);
  const b = Math.pow(rgb.b / 255.0, 2.4);
  let y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
  if (y < 0.022) {
    y += Math.pow(0.022 - y, 1.414);
  }
  return y;
}

/**
 * APCA lightness contrast, 0.0.98G-4g constants (apca-w3 0.1.9). `lc` is
 * positive for dark text on a light ground, negative for light on dark.
 */
export function auditApca(text: RgbColor, background: RgbColor): ApcaVerdict {
  const yTxt = apcaY(text);
  const yBg = apcaY(background);

  const absDiff = Math.abs(yTxt - yBg);
  if (absDiff < 0.0005) {
    return {
      lc: 0.0,
      is_dark_on_light: false,
      body_text: false,
      fluent_text: false,
      large_text: false,
      spot_text: false,
      non_text: false,
    };
  }

  const isDarkOnLight = yBg > yTxt;
  const sapc = isDarkOnLight
    ? (Math.pow(yBg, 0.56) - Math.pow(yTxt, 0.57)) * 1.14
    : (Math.pow(yBg, 0.65) - Math.pow(yTxt, 0.62)) * 1.14;
  const lc = Math.abs(sapc) < 0.1 ? 0.0 : (sapc - 0.027 * Math.sign(sapc)) * 100.0;

  const absLc = Math.abs(lc);
  return {
    lc,
    is_dark_on_light: isDarkOnLight,
    body_text: absLc >= 75.0,
    fluent_text: absLc >= 60.0,
    large_text: absLc >= 45.0,
    spot_text: absLc >= 30.0,
    non_text: absLc >= 15.0,
  };
}

export function auditContrastHex(fgHex: string, bgHex: string): ContrastAuditResult | null {
  if (wasmModule) {
    try {
      return wasmModule.audit_contrast_wasm(fgHex, bgHex) as ContrastAuditResult;
    } catch {
      return null;
    }
  }
  const fg = parseHex(fgHex);
  const bg = parseHex(bgHex);
  if (!fg || !bg) return null;

  return {
    wcag: auditWcag21(fg, bg),
    apca: auditApca(fg, bg),
  };
}

export function generateHarmony(baseHex: string, mode: HarmonyMode, count = 5): SwatchItem[] {
  if (wasmModule) {
    try {
      return wasmModule.generate_harmony_wasm(baseHex, mode, count) as SwatchItem[];
    } catch {
      return [];
    }
  }
  const baseOk = hexToOklch(baseHex);
  if (!baseOk) return [];

  if (mode === 'monochromatic') {
    const offsets = count === 5 ? [0.20, 0.10, 0.0, -0.10, -0.20] : [0.15, 0.0, -0.15];
    return offsets.map((dl) => {
      const l = Math.max(0.08, Math.min(0.94, baseOk.l + dl));
      return {
        hex: oklchToHex(l, baseOk.c, baseOk.h),
        l,
        c: baseOk.c,
        h: baseOk.h,
      };
    });
  }

  const offsetMap: Record<HarmonyMode, number[]> = {
    analogous: [-30.0, -15.0, 0.0, 15.0, 30.0],
    complementary: [0.0, 180.0],
    'split-complementary': [0.0, 150.0, 210.0],
    triadic: [0.0, 120.0, 240.0],
    tetradic: [0.0, 60.0, 180.0, 240.0],
    square: [0.0, 90.0, 180.0, 270.0],
    custom: [0.0, 72.0, 144.0, 216.0, 288.0],
    monochromatic: [],
  };

  const offsets = offsetMap[mode] || [0.0];
  const out: SwatchItem[] = [];

  for (let i = 0; i < count; i++) {
    const off = offsets[i % offsets.length];
    const cycle = Math.floor(i / offsets.length);
    const h = (baseOk.h + off + 360.0) % 360.0;
    const l = Math.max(0.08, Math.min(0.94, baseOk.l - cycle * 0.10));
    out.push({
      hex: oklchToHex(l, baseOk.c, h),
      l,
      c: baseOk.c,
      h,
    });
  }

  return out;
}

export function generateDesignTokens(seedHex: string): DesignSystemTokens | null {
  if (wasmModule) {
    try {
      return wasmModule.generate_tokens_wasm(seedHex) as DesignSystemTokens;
    } catch {
      return null;
    }
  }
  const baseOk = hexToOklch(seedHex);
  if (!baseOk) return null;

  const brand = seedHex.toUpperCase();
  const brandHover = oklchToHex(Math.max(0.08, baseOk.l - 0.08), baseOk.c, baseOk.h);
  const deep = oklchToHex(Math.max(0.08, baseOk.l - 0.18), baseOk.c * 0.9, baseOk.h);
  const bgLight = oklchToHex(0.98, Math.min(0.03, baseOk.c * 0.1), baseOk.h);
  const surfaceLight = oklchToHex(0.94, Math.min(0.04, baseOk.c * 0.1), baseOk.h);
  const inkLight = oklchToHex(0.15, Math.min(0.05, baseOk.c * 0.2), baseOk.h);
  const mutedLight = oklchToHex(0.45, Math.min(0.04, baseOk.c * 0.15), baseOk.h);
  const lineLight = oklchToHex(0.88, Math.min(0.03, baseOk.c * 0.1), baseOk.h);

  const brandDark = oklchToHex(Math.min(0.85, Math.max(0.45, baseOk.l + 0.12)), baseOk.c, baseOk.h);
  const brandDarkHover = oklchToHex(Math.min(0.90, Math.max(0.50, baseOk.l + 0.18)), baseOk.c, baseOk.h);
  const bgDark = oklchToHex(0.08, Math.min(0.04, baseOk.c * 0.15), baseOk.h);
  const surfaceDark = oklchToHex(0.14, Math.min(0.04, baseOk.c * 0.15), baseOk.h);
  const surface2Dark = oklchToHex(0.19, Math.min(0.04, baseOk.c * 0.15), baseOk.h);
  const inkDark = oklchToHex(0.94, Math.min(0.03, baseOk.c * 0.1), baseOk.h);
  const mutedDark = oklchToHex(0.68, Math.min(0.04, baseOk.c * 0.12), baseOk.h);
  const lineDark = oklchToHex(0.24, Math.min(0.04, baseOk.c * 0.15), baseOk.h);

  return {
    light: {
      '--brand': brand,
      '--brand-hover': brandHover,
      '--deep': deep,
      '--bg': bgLight,
      '--surface': '#FFFFFF',
      '--surface-2': surfaceLight,
      '--ink': inkLight,
      '--muted': mutedLight,
      '--line': lineLight,
    },
    dark: {
      '--brand': brandDark,
      '--brand-hover': brandDarkHover,
      '--bg': bgDark,
      '--surface': surfaceDark,
      '--surface-2': surface2Dark,
      '--ink': inkDark,
      '--muted': mutedDark,
      '--line': lineDark,
    },
  };
}

type Vec3 = [number, number, number];
type Matrix = [Vec3, Vec3, Vec3];

// The sources of these tables are cited in core/src/cvd.rs. Machado 2009 for
// protan and deutan, one matrix per 0.1 of severity; Brettel 1997 for tritan.
const MACHADO_PROTAN: Matrix[] = [
  [[1.000000, 0.000000, 0.000000], [0.000000, 1.000000, 0.000000], [0.000000, 0.000000, 1.000000]],
  [[0.856167, 0.182038, -0.038205], [0.029342, 0.955115, 0.015544], [-0.002880, -0.001563, 1.004443]],
  [[0.734766, 0.334872, -0.069637], [0.051840, 0.919198, 0.028963], [-0.004928, -0.004209, 1.009137]],
  [[0.630323, 0.465641, -0.095964], [0.069181, 0.890046, 0.040773], [-0.006308, -0.007724, 1.014032]],
  [[0.539009, 0.579343, -0.118352], [0.082546, 0.866121, 0.051332], [-0.007136, -0.011959, 1.019095]],
  [[0.458064, 0.679578, -0.137642], [0.092785, 0.846313, 0.060902], [-0.007494, -0.016807, 1.024301]],
  [[0.385450, 0.769005, -0.154455], [0.100526, 0.829802, 0.069673], [-0.007442, -0.022190, 1.029632]],
  [[0.319627, 0.849633, -0.169261], [0.106241, 0.815969, 0.077790], [-0.007025, -0.028051, 1.035076]],
  [[0.259411, 0.923008, -0.182420], [0.110296, 0.804340, 0.085364], [-0.006276, -0.034346, 1.040622]],
  [[0.203876, 0.990338, -0.194214], [0.112975, 0.794542, 0.092483], [-0.005222, -0.041043, 1.046265]],
  [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
];

const MACHADO_DEUTAN: Matrix[] = [
  [[1.000000, 0.000000, 0.000000], [0.000000, 1.000000, 0.000000], [0.000000, 0.000000, 1.000000]],
  [[0.866435, 0.177704, -0.044139], [0.049567, 0.939063, 0.011370], [-0.003453, 0.007233, 0.996220]],
  [[0.760729, 0.319078, -0.079807], [0.090568, 0.889315, 0.020117], [-0.006027, 0.013325, 0.992702]],
  [[0.675425, 0.433850, -0.109275], [0.125303, 0.847755, 0.026942], [-0.007950, 0.018572, 0.989378]],
  [[0.605511, 0.528560, -0.134071], [0.155318, 0.812366, 0.032316], [-0.009376, 0.023176, 0.986200]],
  [[0.547494, 0.607765, -0.155259], [0.181692, 0.781742, 0.036566], [-0.010410, 0.027275, 0.983136]],
  [[0.498864, 0.674741, -0.173604], [0.205199, 0.754872, 0.039929], [-0.011131, 0.030969, 0.980162]],
  [[0.457771, 0.731899, -0.189670], [0.226409, 0.731012, 0.042579], [-0.011595, 0.034333, 0.977261]],
  [[0.422823, 0.781057, -0.203881], [0.245752, 0.709602, 0.044646], [-0.011843, 0.037423, 0.974421]],
  [[0.392952, 0.823610, -0.216562], [0.263559, 0.690210, 0.046232], [-0.011910, 0.040281, 0.971630]],
  [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
];

const BRETTEL_TRITAN: [Matrix, Matrix] = [
  [[1.01277, 0.13548, -0.14826], [-0.01243, 0.86812, 0.14431], [0.07589, 0.80500, 0.11911]],
  [[0.93678, 0.18979, -0.12657], [0.06154, 0.81526, 0.12320], [-0.37562, 1.12767, 0.24796]],
];
const BRETTEL_TRITAN_PLANE: Vec3 = [0.03901, -0.02788, -0.01113];

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function applyMatrix(m: Matrix, v: Vec3): Vec3 {
  return [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
}

function lerp(from: Vec3, to: Vec3, t: number): Vec3 {
  return [
    (1.0 - t) * from[0] + t * to[0],
    (1.0 - t) * from[1] + t * to[1],
    (1.0 - t) * from[2] + t * to[2],
  ];
}

function machado(table: Matrix[], v: Vec3, severity: number): Vec3 {
  const position = severity * 10.0;
  const step = Math.min(Math.floor(position), 9);
  return lerp(applyMatrix(table[step], v), applyMatrix(table[step + 1], v), position - step);
}

/** Simulates a colour vision deficiency in linear light, severity 0.0 to 1.0. */
export function simulateCvd(rgb: RgbColor, cvd: CvdType, severity = 1.0): RgbColor {
  if (wasmModule) {
    try {
      const hex = wasmModule.simulate_cvd_wasm(rgbToHex(rgb), cvd, severity) as string;
      const out = parseHex(hex);
      // The Rust side works in hex and carries no alpha, so the input's own
      // alpha is put back rather than defaulted.
      if (out) return { ...out, a: rgb.a };
    } catch {
      // falls through to the TypeScript path
    }
  }
  const sev = Math.max(0.0, Math.min(1.0, severity));
  const lin: Vec3 = [
    srgbToLinear(rgb.r / 255.0),
    srgbToLinear(rgb.g / 255.0),
    srgbToLinear(rgb.b / 255.0),
  ];

  let sim: Vec3 = lin;
  switch (cvd) {
    case 'protanopia':
      sim = machado(MACHADO_PROTAN, lin, sev);
      break;
    case 'deuteranopia':
      sim = machado(MACHADO_DEUTAN, lin, sev);
      break;
    case 'tritanopia': {
      const side = dot(BRETTEL_TRITAN_PLANE, lin) < 0.0 ? 1 : 0;
      sim = lerp(lin, applyMatrix(BRETTEL_TRITAN[side], lin), sev);
      break;
    }
    case 'achromatopsia': {
      const y = dot([0.2126, 0.7152, 0.0722], lin);
      sim = lerp(lin, [y, y, y], sev);
      break;
    }
  }

  const encode = (c: number) =>
    Math.round(linearToSrgb(Math.max(0.0, Math.min(1.0, c))) * 255.0);

  return { r: encode(sim[0]), g: encode(sim[1]), b: encode(sim[2]), a: rgb.a };
}

export function auditCvdContrast(
  fgHex: string,
  bgHex: string,
  cvd: CvdType,
  severity = 1.0
): CvdAuditResult | null {
  if (wasmModule) {
    try {
      return wasmModule.audit_cvd_contrast_wasm(fgHex, bgHex, cvd, severity) as CvdAuditResult;
    } catch {
      return null;
    }
  }
  const fg = parseHex(fgHex);
  const bg = parseHex(bgHex);
  if (!fg || !bg) return null;

  const simFg = simulateCvd(fg, cvd, severity);
  const simBg = simulateCvd(bg, cvd, severity);

  return {
    cvd_type: cvd,
    simulated_fg: rgbToHex(simFg),
    simulated_bg: rgbToHex(simBg),
    wcag: auditWcag21(simFg, simBg),
    apca: auditApca(simFg, simBg),
  };
}

export function isInGamut(oklch: OklchColor, gamut: TargetGamut = 'srgb'): boolean {
  if (wasmModule) {
    return wasmModule.is_in_gamut_wasm(oklch.l, oklch.c, oklch.h, gamut) as boolean;
  }
  const hRad = (oklch.h * Math.PI) / 180.0;
  const a_ = oklch.c * Math.cos(hRad);
  const b_ = oklch.c * Math.sin(hRad);

  const l_ = oklch.l + 0.3963377774 * a_ + 0.2158037573 * b_;
  const m_ = oklch.l - 0.1055613458 * a_ - 0.0638541728 * b_;
  const s_ = oklch.l - 0.0894841775 * a_ - 1.2914855480 * b_;

  const lLin = l_ * l_ * l_;
  const mLin = m_ * m_ * m_;
  const sLin = s_ * s_ * s_;

  const rLin = 4.0767416621 * lLin - 3.3077115913 * mLin + 0.2309699292 * sLin;
  const gLin = -1.2684380046 * lLin + 2.6097574011 * mLin - 0.3413193965 * sLin;
  const bLin = -0.0041960863 * lLin - 0.7034186147 * mLin + 1.7076147010 * sLin;

  const eps = 1e-6;
  if (gamut === 'p3' || gamut === 'display-p3') {
    const p3R = 0.8224621 * rLin + 0.1775380 * gLin + 0.0000000 * bLin;
    const p3G = 0.0331941 * rLin + 0.9668058 * gLin + 0.0000000 * bLin;
    const p3B = 0.0170827 * rLin + 0.0723974 * gLin + 0.9105199 * bLin;
    return p3R >= -eps && p3R <= 1.0 + eps && p3G >= -eps && p3G <= 1.0 + eps && p3B >= -eps && p3B <= 1.0 + eps;
  }

  return rLin >= -eps && rLin <= 1.0 + eps && gLin >= -eps && gLin <= 1.0 + eps && bLin >= -eps && bLin <= 1.0 + eps;
}

/** The name the result reports, so an alias in and the canonical name out. */
function canonicalGamut(gamut: TargetGamut): TargetGamut {
  return gamut === 'p3' ? 'display-p3' : gamut;
}

export function mapToGamut(
  oklch: OklchColor,
  gamut: TargetGamut = 'srgb',
  precision = 1e-4
): GamutMappingResult {
  if (wasmModule) {
    try {
      return wasmModule.map_to_gamut_wasm(
        oklch.l, oklch.c, oklch.h, gamut, precision) as GamutMappingResult;
    } catch {
      // falls through to the TypeScript path
    }
  }
  if (isInGamut(oklch, gamut)) {
    return {
      original: { ...oklch },
      mapped: { ...oklch },
      in_gamut: true,
      iterations: 0,
      target_gamut: canonicalGamut(gamut),
    };
  }

  let lowC = 0.0;
  let highC = oklch.c;
  let iterations = 0;

  while (highC - lowC > precision && iterations < 50) {
    const midC = (lowC + highC) * 0.5;
    const candidate: OklchColor = { l: oklch.l, c: midC, h: oklch.h };
    if (isInGamut(candidate, gamut)) {
      lowC = midC;
    } else {
      highC = midC;
    }
    iterations++;
  }

  return {
    original: { ...oklch },
    mapped: { l: oklch.l, c: lowC, h: oklch.h, alpha: oklch.alpha },
    in_gamut: false,
    iterations,
    target_gamut: canonicalGamut(gamut),
  };
}

export function findGamutCusp(hue: number, gamut: TargetGamut = 'srgb'): GamutCusp {
  if (wasmModule) {
    try {
      return wasmModule.find_gamut_cusp_wasm(hue, gamut) as GamutCusp;
    } catch {
      // falls through to the TypeScript path
    }
  }
  let bestL = 0.5;
  let bestC = 0.0;

  for (let step = 1; step < 99; step++) {
    const l = step / 100.0;
    let lowC = 0.0;
    let highC = 0.5;

    for (let i = 0; i < 16; i++) {
      const midC = (lowC + highC) * 0.5;
      if (isInGamut({ l, c: midC, h: hue }, gamut)) {
        lowC = midC;
      } else {
        highC = midC;
      }
    }

    if (lowC > bestC) {
      bestC = lowC;
      bestL = l;
    }
  }

  return {
    hue,
    lightness: bestL,
    max_chroma: bestC,
  };
}

export function quantizeImage(
  pixelsRgba: Uint8ClampedArray | Uint8Array | number[],
  k = 5,
  maxIterations = 15
): QuantizedColor[] {
  if (wasmModule) {
    try {
      const bytes = pixelsRgba instanceof Uint8Array
        ? pixelsRgba
        : new Uint8Array(pixelsRgba as ArrayLike<number>);
      return wasmModule.quantize_image_wasm(bytes, k, maxIterations) as QuantizedColor[];
    } catch {
      return [];
    }
  }
  const len = pixelsRgba.length;
  if (len < 4 || k <= 0) return [];

  const points: { l: number; a: number; b: number; r: number; g: number; b_: number }[] = [];
  for (let i = 0; i < len; i += 4) {
    const alpha = pixelsRgba[i + 3];
    if (alpha >= 128) {
      const r = pixelsRgba[i];
      const g = pixelsRgba[i + 1];
      const b = pixelsRgba[i + 2];
      const rLin = srgbToLinear(r / 255.0);
      const gLin = srgbToLinear(g / 255.0);
      const bLin = srgbToLinear(b / 255.0);
      const l = 0.4122214708 * rLin + 0.5363325363 * gLin + 0.0514459929 * bLin;
      const m = 0.2119034982 * rLin + 0.6806995451 * gLin + 0.1073969566 * bLin;
      const s = 0.0883024619 * rLin + 0.2817188376 * gLin + 0.6299787005 * bLin;
      const l_ = cbrtSigned(l);
      const m_ = cbrtSigned(m);
      const s_ = cbrtSigned(s);
      const L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
      const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
      const b_ = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;
      points.push({ l: L, a, b: b_, r, g, b_: b });
    }
  }

  if (points.length === 0) return [];

  const requestedK = Math.min(k, points.length);
  const centroids: { l: number; a: number; b: number }[] = [];

  // Farthest-point seeding, matching core/src/quantization.rs. Sampling at a
  // fixed stride put every centroid inside the same colour whenever one colour
  // filled the start of the image, and the run then returned fewer colours
  // than were asked for.
  centroids.push({ l: points[0].l, a: points[0].a, b: points[0].b });
  while (centroids.length < requestedK) {
    let bestIndex = 0;
    let bestDist = -1;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      let nearest = Infinity;
      for (const c of centroids) {
        const dl = p.l - c.l;
        const da = p.a - c.a;
        const db = p.b - c.b;
        const d = dl * dl + da * da + db * db;
        if (d < nearest) nearest = d;
      }
      if (nearest > bestDist) {
        bestDist = nearest;
        bestIndex = i;
      }
    }
    if (bestDist <= 0) break;
    centroids.push({ l: points[bestIndex].l, a: points[bestIndex].a, b: points[bestIndex].b });
  }

  const targetK = centroids.length;

  const assignments = new Uint16Array(points.length);

  for (let iter = 0; iter < maxIterations; iter++) {
    let changed = false;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      let minDist = Infinity;
      let bestK = 0;
      for (let c = 0; c < targetK; c++) {
        const dl = p.l - centroids[c].l;
        const da = p.a - centroids[c].a;
        const db = p.b - centroids[c].b;
        const d = dl * dl + da * da + db * db;
        if (d < minDist) {
          minDist = d;
          bestK = c;
        }
      }
      if (assignments[i] !== bestK) {
        assignments[i] = bestK;
        changed = true;
      }
    }
    if (!changed) break;

    const sums = Array.from({ length: targetK }, () => ({ l: 0, a: 0, b: 0, count: 0 }));
    for (let i = 0; i < points.length; i++) {
      const kIdx = assignments[i];
      sums[kIdx].l += points[i].l;
      sums[kIdx].a += points[i].a;
      sums[kIdx].b += points[i].b;
      sums[kIdx].count++;
    }

    for (let c = 0; c < targetK; c++) {
      if (sums[c].count > 0) {
        centroids[c].l = sums[c].l / sums[c].count;
        centroids[c].a = sums[c].a / sums[c].count;
        centroids[c].b = sums[c].b / sums[c].count;
      }
    }
  }

  const counts = new Uint32Array(targetK);
  for (let i = 0; i < points.length; i++) {
    counts[assignments[i]]++;
  }

  const total = points.length;
  const results: QuantizedColor[] = [];

  for (let c = 0; c < targetK; c++) {
    if (counts[c] > 0) {
      const cent = centroids[c];
      const C = Math.sqrt(cent.a * cent.a + cent.b * cent.b);
      let H = (Math.atan2(cent.b, cent.a) * 180.0) / Math.PI;
      if (H < 0) H += 360.0;
      const hex = oklchToHex(cent.l, C, H);
      const rgb = parseHex(hex) || { r: 0, g: 0, b: 0 };
      results.push({
        rgb,
        oklch: { l: cent.l, c: C, h: H, alpha: 1.0 },
        pixel_count: counts[c],
        weight: counts[c] / total,
      });
    }
  }

  results.sort((x, y) => y.weight - x.weight);
  return results;
}



