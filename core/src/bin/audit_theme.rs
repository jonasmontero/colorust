use colorust_core::{apca_contrast, audit_cvd_contrast, wcag21_contrast, CvdType, Rgb};

struct ColorPair<'a> {
    theme: &'a str,
    element: &'a str,
    fg_name: &'a str,
    fg_hex: &'a str,
    bg_name: &'a str,
    bg_hex: &'a str,
}

fn main() {
    let pairs = vec![
        // Dark Theme Pairs
        ColorPair { theme: "Dark", element: "Main Heading & Titles", fg_name: "--text-primary", fg_hex: "#F3F4F6", bg_name: "--bg-app", bg_hex: "#0A0D14" },
        ColorPair { theme: "Dark", element: "Panel Text Primary", fg_name: "--text-primary", fg_hex: "#F3F4F6", bg_name: "--bg-surface", bg_hex: "#121722" },
        ColorPair { theme: "Dark", element: "Elevated Card Text", fg_name: "--text-primary", fg_hex: "#F3F4F6", bg_name: "--bg-surface-elevated", bg_hex: "#1A2234" },
        ColorPair { theme: "Dark", element: "Body / Paragraphs", fg_name: "--text-secondary", fg_hex: "#9CA3AF", bg_name: "--bg-app", bg_hex: "#0A0D14" },
        ColorPair { theme: "Dark", element: "Panel Secondary Text", fg_name: "--text-secondary", fg_hex: "#9CA3AF", bg_name: "--bg-surface", bg_hex: "#121722" },
        ColorPair { theme: "Dark", element: "Elevated Secondary Text", fg_name: "--text-secondary", fg_hex: "#9CA3AF", bg_name: "--bg-surface-elevated", bg_hex: "#1A2234" },
        ColorPair { theme: "Dark", element: "Muted Hints & Captions", fg_name: "--text-muted", fg_hex: "#6B7280", bg_name: "--bg-app", bg_hex: "#0A0D14" },
        ColorPair { theme: "Dark", element: "Brand Accent Links", fg_name: "--brand-light", fg_hex: "#60A5FA", bg_name: "--bg-app", bg_hex: "#0A0D14" },
        ColorPair { theme: "Dark", element: "Brand Active Nav Tab", fg_name: "--brand-light", fg_hex: "#60A5FA", bg_name: "--bg-surface-elevated", bg_hex: "#1A2234" },
        ColorPair { theme: "Dark", element: "Primary Button Text", fg_name: "--text-on-accent", fg_hex: "#FFFFFF", bg_name: "--brand-primary", bg_hex: "#3B82F6" },
        ColorPair { theme: "Dark", element: "Success Status Pill", fg_name: "--color-success", fg_hex: "#10B981", bg_name: "--bg-app", bg_hex: "#0A0D14" },
        ColorPair { theme: "Dark", element: "Warning Status Pill", fg_name: "--color-warning", fg_hex: "#F59E0B", bg_name: "--bg-app", bg_hex: "#0A0D14" },
        ColorPair { theme: "Dark", element: "Danger Status Pill", fg_name: "--color-danger", fg_hex: "#EF4444", bg_name: "--bg-app", bg_hex: "#0A0D14" },

        // Light Theme Pairs
        ColorPair { theme: "Light", element: "Main Heading & Titles", fg_name: "--text-primary", fg_hex: "#0F172A", bg_name: "--bg-app", bg_hex: "#F8FAFC" },
        ColorPair { theme: "Light", element: "Panel Text Primary", fg_name: "--text-primary", fg_hex: "#0F172A", bg_name: "--bg-surface", bg_hex: "#FFFFFF" },
        ColorPair { theme: "Light", element: "Elevated Card Text", fg_name: "--text-primary", fg_hex: "#0F172A", bg_name: "--bg-surface-elevated", bg_hex: "#F1F5F9" },
        ColorPair { theme: "Light", element: "Body / Paragraphs", fg_name: "--text-secondary", fg_hex: "#475569", bg_name: "--bg-app", bg_hex: "#F8FAFC" },
        ColorPair { theme: "Light", element: "Panel Secondary Text", fg_name: "--text-secondary", fg_hex: "#475569", bg_name: "--bg-surface", bg_hex: "#FFFFFF" },
        ColorPair { theme: "Light", element: "Elevated Secondary Text", fg_name: "--text-secondary", fg_hex: "#475569", bg_name: "--bg-surface-elevated", bg_hex: "#F1F5F9" },
        ColorPair { theme: "Light", element: "Muted Hints & Captions", fg_name: "--text-muted", fg_hex: "#64748B", bg_name: "--bg-app", bg_hex: "#F8FAFC" },
        ColorPair { theme: "Light", element: "Brand Accent Links", fg_name: "--brand-primary", fg_hex: "#2563EB", bg_name: "--bg-app", bg_hex: "#F8FAFC" },
        ColorPair { theme: "Light", element: "Brand Active Nav Tab", fg_name: "--brand-light", fg_hex: "#1D4ED8", bg_name: "--bg-surface-elevated", bg_hex: "#F1F5F9" },
        ColorPair { theme: "Light", element: "Primary Button Text", fg_name: "--text-on-accent", fg_hex: "#FFFFFF", bg_name: "--brand-primary", bg_hex: "#2563EB" },
        ColorPair { theme: "Light", element: "Success Status Pill", fg_name: "--color-success", fg_hex: "#059669", bg_name: "--bg-surface", bg_hex: "#FFFFFF" },
        ColorPair { theme: "Light", element: "Warning Status Pill", fg_name: "--color-warning", fg_hex: "#D97706", bg_name: "--bg-surface", bg_hex: "#FFFFFF" },
        ColorPair { theme: "Light", element: "Danger Status Pill", fg_name: "--color-danger", fg_hex: "#DC2626", bg_name: "--bg-surface", bg_hex: "#FFFFFF" },
    ];

    println!("# Colorust Web Interface Color Contrast & Readability Validation Report\n");
    println!("Validated using the **Colorust Perceptual Core Engine** (OKLCH, WCAG 2.1 relative luminance, and WCAG 3.0 APCA $L_c$).\n");

    println!("| Theme | Element / Usage | Foreground | Background | WCAG 2.1 Ratio | WCAG AA | WCAG AAA | APCA $L_c$ | APCA Body | CVD Protanopia | CVD Deuteranopia |");
    println!("|:------|:----------------|:-----------|:-----------|:---------------|:-------:|:--------:|:-----------|:----------|:---------------|:-----------------|");

    for p in pairs {
        let fg = Rgb::from_hex(p.fg_hex).unwrap();
        let bg = Rgb::from_hex(p.bg_hex).unwrap();

        let wcag = wcag21_contrast(&fg, &bg);
        let apca = apca_contrast(&fg, &bg);

        let protan = audit_cvd_contrast(&fg, &bg, CvdType::Protanopia, 1.0);
        let deutan = audit_cvd_contrast(&fg, &bg, CvdType::Deuteranopia, 1.0);

        let wcag_aa_str = if wcag.normal_aa { "PASS" } else if wcag.large_aa { "LARGE" } else { "FAIL" };
        let wcag_aaa_str = if wcag.normal_aaa { "PASS" } else if wcag.large_aaa { "LARGE" } else { "FAIL" };
        let apca_body_str = if apca.body_text { "PASS" } else if apca.large_text { "LARGE" } else { "FAIL" };

        let protan_str = format!("{:.1}:1 ({})", protan.wcag.ratio, if protan.wcag.normal_aa { "PASS" } else { "FAIL" });
        let deutan_str = format!("{:.1}:1 ({})", deutan.wcag.ratio, if deutan.wcag.normal_aa { "PASS" } else { "FAIL" });

        println!(
            "| **{}** | {} | `{}` ({}) | `{}` ({}) | **{:.2}:1** | {} | {} | **{:+.1}** | {} | {} | {} |",
            p.theme,
            p.element,
            p.fg_hex,
            p.fg_name,
            p.bg_hex,
            p.bg_name,
            wcag.ratio,
            wcag_aa_str,
            wcag_aaa_str,
            apca.lc,
            apca_body_str,
            protan_str,
            deutan_str,
        );
    }
}
