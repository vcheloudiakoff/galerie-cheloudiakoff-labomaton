use std::collections::HashSet;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::{types::Json, FromRow};
use uuid::Uuid;
use validator::{Validate, ValidationError};

const MM_PER_INCH: f64 = 25.4;

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
#[validate(schema(function = "unique_ids"))]
pub struct Catalog {
    /// Boutique ouverte au public.
    pub open: bool,
    #[validate(nested)]
    pub settings: Settings,
    #[validate(nested)]
    pub formats: Vec<Format>,
    #[validate(nested)]
    pub papers: Vec<Paper>,
    #[validate(nested)]
    pub frames: Vec<Frame>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct Settings {
    #[validate(range(min = 0, max = 10_000_000))]
    pub print_fee_cents: i32,
    #[validate(range(min = 0, max = 10_000_000))]
    pub frame_fee_cents: i32,
    #[validate(range(min = 0, max = 300))]
    pub mat_mm: i32,
    #[validate(range(min = 0, max = 10_000_000))]
    pub mat_m2_cents: i32,
    #[validate(range(min = 0, max = 10_000_000))]
    pub shipping_print_cents: i32,
    #[validate(range(min = 0, max = 10_000_000))]
    pub shipping_framed_cents: i32,
    #[validate(range(min = 50, max = 300))]
    pub min_dpi: i32,
}

/// En portrait : largeur <= hauteur.
#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct Format {
    #[validate(length(min = 1, max = 60))]
    pub id: String,
    #[validate(range(min = 50, max = 3000))]
    pub width_mm: i32,
    #[validate(range(min = 50, max = 3000))]
    pub height_mm: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct Paper {
    #[validate(length(min = 1, max = 60))]
    pub id: String,
    #[validate(length(min = 1, max = 120))]
    pub name: String,
    pub description: String,
    pub finish: Finish,
    #[validate(range(min = 0, max = 10_000_000))]
    pub price_m2_cents: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Finish {
    Mat,
    Satin,
    Brillant,
}

#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct Frame {
    #[validate(length(min = 1, max = 60))]
    pub id: String,
    #[validate(length(min = 1, max = 120))]
    pub name: String,
    pub material: Material,
    #[validate(custom(function = "hex_color"))]
    pub color: String,
    #[validate(range(min = 1.0, max = 150.0))]
    pub width_mm: f64,
    #[validate(range(min = 0, max = 10_000_000))]
    pub price_m_cents: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Material {
    Metal,
    Wood,
}

fn hex_color(color: &str) -> Result<(), ValidationError> {
    let valid = color.len() == 7
        && color.starts_with('#')
        && color[1..].chars().all(|c| c.is_ascii_hexdigit());
    valid.then_some(()).ok_or_else(|| ValidationError::new("color"))
}

fn unique_ids(catalog: &Catalog) -> Result<(), ValidationError> {
    fn unique<'a>(ids: impl Iterator<Item = &'a String>) -> bool {
        let mut seen = HashSet::new();
        ids.into_iter().all(|id| seen.insert(id))
    }
    let valid = unique(catalog.formats.iter().map(|f| &f.id))
        && unique(catalog.papers.iter().map(|p| &p.id))
        && unique(catalog.frames.iter().map(|f| &f.id))
        && !(catalog.open && (catalog.formats.is_empty() || catalog.papers.is_empty()));
    valid.then_some(()).ok_or_else(|| ValidationError::new("catalog"))
}

impl Catalog {
    /// Prix d'un tirage, arrondi a l'euro. Meme calcul que `unitPrice` dans frontend/src/lib/lab.ts.
    pub fn unit_price(&self, format: &Format, paper: &Paper, frame: Option<&Frame>, mat: bool) -> i32 {
        let s = &self.settings;
        let (w, h) = (f64::from(format.width_mm), f64::from(format.height_mm));
        let mut cents =
            f64::from(s.print_fee_cents) + f64::from(paper.price_m2_cents) * w * h / 1e6;
        if let Some(frame) = frame {
            let margin = if mat { 2.0 * f64::from(s.mat_mm) } else { 0.0 };
            let (outer_w, outer_h) = (w + margin, h + margin);
            if mat {
                cents += f64::from(s.mat_m2_cents) * outer_w * outer_h / 1e6;
            }
            cents += f64::from(s.frame_fee_cents)
                + f64::from(frame.price_m_cents) * 2.0 * (outer_w + outer_h) / 1e3;
        }
        ((cents / 100.0).round() * 100.0) as i32
    }
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct LabPhoto {
    pub id: Uuid,
    pub filename: String,
    pub content_type: String,
    pub width: i32,
    pub height: i32,
    pub ordered: bool,
    pub created_at: DateTime<Utc>,
}

/// Partie de la photo imprimee, en fractions (0 a 1) de la photo affichee a l'endroit,
/// apres la rotation demandee par le client.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Crop {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

impl Crop {
    pub fn is_valid(&self) -> bool {
        const E: f64 = 1e-6;
        self.x >= -E && self.y >= -E && self.w > 0.0 && self.h > 0.0
            && self.x + self.w <= 1.0 + E && self.y + self.h <= 1.0 + E
    }

    /// Resolution d'impression. Ne depend pas de l'orientation EXIF de la photo.
    pub fn dpi(&self, photo: &LabPhoto, format: &Format) -> f64 {
        let pixels = self.w * self.h * f64::from(photo.width) * f64::from(photo.height);
        let square_inches = f64::from(format.width_mm) * f64::from(format.height_mm)
            / (MM_PER_INCH * MM_PER_INCH);
        (pixels / square_inches).sqrt()
    }
}

#[derive(Debug, Serialize, Deserialize)]
pub struct OrderItemRequest {
    pub photo_id: Uuid,
    pub format_id: String,
    pub landscape: bool,
    pub paper_id: String,
    pub frame_id: Option<String>,
    pub mat: bool,
    /// Degres, sens horaire : 0, 90, 180 ou 270.
    #[serde(default)]
    pub rotation: i32,
    pub crop: Crop,
    pub quantity: i32,
}

#[derive(Debug, Deserialize, Validate)]
pub struct CreateOrderRequest {
    #[validate(length(min = 1, max = 200))]
    pub name: String,
    #[validate(email)]
    pub email: String,
    #[validate(length(max = 40))]
    pub phone: Option<String>,
    pub delivery: String,
    #[validate(length(max = 400))]
    pub address: Option<String>,
    #[validate(length(max = 10))]
    pub postal_code: Option<String>,
    #[validate(length(max = 200))]
    pub city: Option<String>,
    #[validate(length(max = 2000))]
    pub note: Option<String>,
    #[validate(length(min = 1, max = 50))]
    pub items: Vec<OrderItemRequest>,
    /// Total vu par le client : refuse si les prix ont change entre-temps.
    pub total_cents: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrderItem {
    pub photo_id: Uuid,
    pub filename: String,
    /// Dimensions du tirage dans le sens choisi.
    pub width_mm: i32,
    pub height_mm: i32,
    pub paper: String,
    pub frame: Option<String>,
    /// Largeur du passe-partout, 0 sans.
    pub mat_mm: i32,
    #[serde(default)]
    pub rotation: i32,
    pub crop: Crop,
    pub dpi: i32,
    pub quantity: i32,
    pub unit_cents: i32,
}

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct LabOrder {
    pub id: Uuid,
    pub number: i32,
    pub token: Uuid,
    pub name: String,
    pub email: String,
    pub phone: Option<String>,
    pub delivery: String,
    pub address: Option<String>,
    pub postal_code: Option<String>,
    pub city: Option<String>,
    pub note: Option<String>,
    pub status: String,
    pub items: Json<Vec<OrderItem>>,
    pub items_cents: i32,
    pub shipping_cents: i32,
    pub total_cents: i32,
    pub created_at: DateTime<Utc>,
}

/// Ce que montre le lien de suivi : aucune coordonnee personnelle.
#[derive(Debug, FromRow, Serialize)]
pub struct PublicOrder {
    pub number: i32,
    pub token: Uuid,
    pub delivery: String,
    pub status: String,
    pub items: Json<Vec<OrderItem>>,
    pub items_cents: i32,
    pub shipping_cents: i32,
    pub total_cents: i32,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateOrderStatusRequest {
    pub status: String,
}
