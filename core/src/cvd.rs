use crate::contrast::{apca_contrast, wcag21_contrast, ApcaVerdict, WcagVerdict};
use crate::spaces::{linear_to_srgb, srgb_to_linear, Rgb};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CvdType {
    Protanopia,
    Deuteranopia,
    Tritanopia,
    Achromatopsia,
}

impl CvdType {
    pub fn from_str(s: &str) -> Option<Self> {
        match s.to_lowercase().as_str() {
            "protanopia" | "protan" => Some(Self::Protanopia),
            "deuteranopia" | "deutan" => Some(Self::Deuteranopia),
            "tritanopia" | "tritan" => Some(Self::Tritanopia),
            "achromatopsia" | "mono" | "grayscale" => Some(Self::Achromatopsia),
            _ => None,
        }
    }
}

type Matrix = [[f64; 3]; 3];

// Machado, Oliveira and Fernandes, "A Physiologically-based Model for
// Simulation of Color Vision Deficiency" (IEEE TVCG, 2009), table 1: one
// matrix per severity, from 0.0 to 1.0 in steps of 0.1. They act on linear
// RGB. A severity between two steps interpolates the two matrices, which is
// what the authors recommend.
// https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html
#[rustfmt::skip]
const MACHADO_PROTAN: [Matrix; 11] = [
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

#[rustfmt::skip]
const MACHADO_DEUTAN: [Matrix; 11] = [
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

// Machado's model is not meant for tritanopia, as its authors say, so tritan
// uses Brettel, Vienot and Mollon (1997): two half-planes in linear RGB, chosen
// by the side of a separation plane the colour falls on. Parameters as
// published by libDaltonLens (public domain).
// https://github.com/DaltonLens/libDaltonLens
#[rustfmt::skip]
const BRETTEL_TRITAN: [Matrix; 2] = [
    [[1.01277, 0.13548, -0.14826], [-0.01243, 0.86812, 0.14431], [0.07589, 0.80500, 0.11911]],
    [[0.93678, 0.18979, -0.12657], [0.06154, 0.81526, 0.12320], [-0.37562, 1.12767, 0.24796]],
];
const BRETTEL_TRITAN_PLANE: [f64; 3] = [0.03901, -0.02788, -0.01113];

fn dot(a: &[f64; 3], b: &[f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn apply(m: &Matrix, v: &[f64; 3]) -> [f64; 3] {
    [dot(&m[0], v), dot(&m[1], v), dot(&m[2], v)]
}

fn lerp(from: &[f64; 3], to: &[f64; 3], t: f64) -> [f64; 3] {
    std::array::from_fn(|i| (1.0 - t) * from[i] + t * to[i])
}

fn machado(table: &[Matrix; 11], v: &[f64; 3], severity: f64) -> [f64; 3] {
    let position = severity * 10.0;
    let step = (position.floor() as usize).min(9);
    // Interpolating the results equals interpolating the matrices.
    lerp(
        &apply(&table[step], v),
        &apply(&table[step + 1], v),
        position - step as f64,
    )
}

/// Simulates how a colour looks under a colour vision deficiency.
///
/// The maths runs in linear light. `severity` goes from 0.0 (normal vision) to
/// 1.0 (dichromacy, or full achromatopsia).
pub fn simulate_cvd(rgb: &Rgb, cvd: CvdType, severity: f64) -> Rgb {
    let sev = severity.clamp(0.0, 1.0);
    let lin = [rgb.r, rgb.g, rgb.b].map(|c| srgb_to_linear(c as f64 / 255.0));

    let sim = match cvd {
        CvdType::Protanopia => machado(&MACHADO_PROTAN, &lin, sev),
        CvdType::Deuteranopia => machado(&MACHADO_DEUTAN, &lin, sev),
        CvdType::Tritanopia => {
            let side = usize::from(dot(&BRETTEL_TRITAN_PLANE, &lin) < 0.0);
            lerp(&lin, &apply(&BRETTEL_TRITAN[side], &lin), sev)
        }
        CvdType::Achromatopsia => {
            let y = dot(&[0.2126, 0.7152, 0.0722], &lin);
            lerp(&lin, &[y, y, y], sev)
        }
    };

    let [r, g, b] = sim.map(|c| (linear_to_srgb(c.clamp(0.0, 1.0)) * 255.0).round() as u8);
    Rgb::new(r, g, b)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CvdAuditResult {
    pub cvd_type: CvdType,
    #[serde(serialize_with = "rgb_as_hex", deserialize_with = "rgb_from_hex")]
    pub simulated_fg: Rgb,
    #[serde(serialize_with = "rgb_as_hex", deserialize_with = "rgb_from_hex")]
    pub simulated_bg: Rgb,
    pub wcag: WcagVerdict,
    pub apca: ApcaVerdict,
}

fn rgb_as_hex<S: serde::Serializer>(rgb: &Rgb, serializer: S) -> Result<S::Ok, S::Error> {
    serializer.serialize_str(&rgb.to_hex())
}

fn rgb_from_hex<'de, D: serde::Deserializer<'de>>(deserializer: D) -> Result<Rgb, D::Error> {
    let hex = String::deserialize(deserializer)?;
    Rgb::from_hex(&hex).ok_or_else(|| serde::de::Error::custom("invalid hex colour"))
}

pub fn audit_cvd_contrast(fg: &Rgb, bg: &Rgb, cvd: CvdType, severity: f64) -> CvdAuditResult {
    let sim_fg = simulate_cvd(fg, cvd, severity);
    let sim_bg = simulate_cvd(bg, cvd, severity);
    let wcag = wcag21_contrast(&sim_fg, &sim_bg);
    let apca = apca_contrast(&sim_fg, &sim_bg);

    CvdAuditResult {
        cvd_type: cvd,
        simulated_fg: sim_fg,
        simulated_bg: sim_bg,
        wcag,
        apca,
    }
}
