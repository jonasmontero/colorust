use colorust_core::ciede2000;
use colorust_core::cvd::{audit_cvd_contrast, simulate_cvd, CvdType};
use colorust_core::spaces::Rgb;

// Expected values computed outside this crate from the published tables:
// Machado, Oliveira and Fernandes (2009) for protan and deutan, Brettel, Vienot
// and Mollon (1997) for tritan, and linear-light luminance for achromatopsia.
// The 0.55 rows fall between two of Machado's published severities, so they
// also cover the interpolation.
#[rustfmt::skip]
const REFERENCE: &[(&str, CvdType, f64, &str)] = &[
    ("#FF0000", CvdType::Protanopia, 1.0, "#6D5F00"),
    ("#00FF00", CvdType::Protanopia, 1.0, "#FFE500"),
    ("#0000FF", CvdType::Protanopia, 1.0, "#0059FF"),
    ("#C2410C", CvdType::Protanopia, 1.0, "#685B00"),
    ("#0B7A75", CvdType::Protanopia, 1.0, "#727375"),
    ("#FFFFFF", CvdType::Protanopia, 1.0, "#FFFFFF"),
    ("#FF0000", CvdType::Protanopia, 0.55, "#AE5800"),
    ("#00FF00", CvdType::Protanopia, 0.55, "#DDEC00"),
    ("#0000FF", CvdType::Protanopia, 0.55, "#0048FF"),
    ("#C2410C", CvdType::Protanopia, 0.55, "#8D5800"),
    ("#0B7A75", CvdType::Protanopia, 0.55, "#607475"),
    ("#FFFFFF", CvdType::Protanopia, 0.55, "#FFFFFF"),
    ("#FF0000", CvdType::Deuteranopia, 1.0, "#A39000"),
    ("#00FF00", CvdType::Deuteranopia, 1.0, "#EFD63A"),
    ("#0000FF", CvdType::Deuteranopia, 1.0, "#003DFB"),
    ("#C2410C", CvdType::Deuteranopia, 1.0, "#877800"),
    ("#0B7A75", CvdType::Deuteranopia, 1.0, "#646976"),
    ("#FFFFFF", CvdType::Deuteranopia, 1.0, "#FFFFFF"),
    ("#FF0000", CvdType::Deuteranopia, 0.55, "#BF7A00"),
    ("#00FF00", CvdType::Deuteranopia, 0.55, "#D2E330"),
    ("#0000FF", CvdType::Deuteranopia, 0.55, "#0037FD"),
    ("#C2410C", CvdType::Deuteranopia, 0.55, "#986A00"),
    ("#0B7A75", CvdType::Deuteranopia, 0.55, "#586E76"),
    ("#FFFFFF", CvdType::Deuteranopia, 0.55, "#FFFFFF"),
    ("#FF0000", CvdType::Tritanopia, 1.0, "#FF004E"),
    ("#00FF00", CvdType::Tritanopia, 1.0, "#79E9FF"),
    ("#0000FF", CvdType::Tritanopia, 1.0, "#006288"),
    ("#C2410C", CvdType::Tritanopia, 1.0, "#C43852"),
    ("#0B7A75", CvdType::Tritanopia, 1.0, "#24768C"),
    ("#FFFFFF", CvdType::Tritanopia, 1.0, "#FFFFFF"),
    ("#FF0000", CvdType::Tritanopia, 0.55, "#FF003A"),
    ("#00FF00", CvdType::Tritanopia, 0.55, "#5BF3CE"),
    ("#0000FF", CvdType::Tritanopia, 0.55, "#004AC9"),
    ("#C2410C", CvdType::Tritanopia, 0.55, "#C33C3E"),
    ("#0B7A75", CvdType::Tritanopia, 0.55, "#1B7882"),
    ("#FFFFFF", CvdType::Tritanopia, 0.55, "#FFFFFF"),
    ("#FF0000", CvdType::Achromatopsia, 1.0, "#7F7F7F"),
    ("#00FF00", CvdType::Achromatopsia, 1.0, "#DCDCDC"),
    ("#0000FF", CvdType::Achromatopsia, 1.0, "#4C4C4C"),
    ("#C2410C", CvdType::Achromatopsia, 1.0, "#6D6D6D"),
    ("#0B7A75", CvdType::Achromatopsia, 1.0, "#6D6D6D"),
    ("#FFFFFF", CvdType::Achromatopsia, 1.0, "#FFFFFF"),
    ("#FF0000", CvdType::Achromatopsia, 0.55, "#C66060"),
    ("#00FF00", CvdType::Achromatopsia, 0.55, "#A8EDA8"),
    ("#0000FF", CvdType::Achromatopsia, 0.55, "#3838BA"),
    ("#C2410C", CvdType::Achromatopsia, 0.55, "#9B5C53"),
    ("#0B7A75", CvdType::Achromatopsia, 0.55, "#537371"),
    ("#FFFFFF", CvdType::Achromatopsia, 0.55, "#FFFFFF"),
];

#[test]
fn test_simulation_matches_the_published_models() {
    for (hex, cvd, severity, expected) in REFERENCE {
        let rgb = Rgb::from_hex(hex).unwrap();
        assert_eq!(
            simulate_cvd(&rgb, *cvd, *severity).to_hex(),
            *expected,
            "{hex} {cvd:?} at {severity}"
        );
    }
}

#[test]
fn test_neutrals_and_zero_severity_are_left_alone() {
    let all = [
        CvdType::Protanopia,
        CvdType::Deuteranopia,
        CvdType::Tritanopia,
        CvdType::Achromatopsia,
    ];
    for cvd in all {
        for v in [0u8, 1, 64, 128, 200, 255] {
            let grey = Rgb::new(v, v, v);
            for severity in [0.3, 1.0] {
                let sim = simulate_cvd(&grey, cvd, severity);
                for channel in [sim.r, sim.g, sim.b] {
                    assert!(channel.abs_diff(v) <= 1, "{cvd:?} moved grey {v} to {sim:?}");
                }
            }
        }
        let colour = Rgb::new(194, 65, 12);
        assert_eq!(simulate_cvd(&colour, cvd, 0.0).to_hex(), "#C2410C");
    }
}

#[test]
fn test_red_and_green_are_confused_but_red_and_blue_are_not() {
    let distance = |a: &str, b: &str, cvd| {
        let a = simulate_cvd(&Rgb::from_hex(a).unwrap(), cvd, 1.0);
        let b = simulate_cvd(&Rgb::from_hex(b).unwrap(), cvd, 1.0);
        ciede2000(&a.to_cielab(), &b.to_cielab())
    };
    for cvd in [CvdType::Protanopia, CvdType::Deuteranopia] {
        assert!(distance("#B3261E", "#0B57D0", cvd) > 30.0);
    }
    // A brown and an olive that normal vision separates easily.
    assert!(distance("#A05000", "#5E7300", CvdType::Deuteranopia) < 10.0);
}

#[test]
fn test_achromatopsia_simulation() {
    let rgb = Rgb::new(200, 100, 50);
    let sim = simulate_cvd(&rgb, CvdType::Achromatopsia, 1.0);

    assert_eq!(sim.r, sim.g);
    assert_eq!(sim.g, sim.b);
}

#[test]
fn test_cvd_contrast_audit() {
    let fg = Rgb::new(255, 0, 0);
    let bg = Rgb::new(0, 255, 0);
    let audit = audit_cvd_contrast(&fg, &bg, CvdType::Deuteranopia, 1.0);

    assert_eq!(audit.cvd_type, CvdType::Deuteranopia);
    assert!(audit.wcag.ratio < 4.5);
}
