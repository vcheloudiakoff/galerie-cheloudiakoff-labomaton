use serde::{Deserialize, Serialize};
use validator::{Validate, ValidationError};

/// Coordonnees et horaires affiches sur le site. Un champ vide n'est pas affiche.
#[derive(Debug, Clone, Serialize, Deserialize, Validate)]
pub struct GallerySettings {
    #[validate(length(min = 1, max = 200))]
    pub street: String,
    #[validate(length(min = 1, max = 200))]
    pub city: String,
    #[validate(email)]
    pub email: String,
    #[validate(length(max = 40))]
    pub phone: String,
    #[validate(length(max = 200))]
    pub days: String,
    #[validate(length(max = 200))]
    pub hours: String,
    #[validate(length(max = 200))]
    pub appointment: String,
    #[validate(length(max = 500), custom(function = "web_link"))]
    pub instagram: String,
    #[validate(length(max = 500), custom(function = "web_link"))]
    pub facebook: String,
}

/// Ces liens sont cliquables sur le site : on refuse tout ce qui n'est pas une adresse web.
fn web_link(link: &str) -> Result<(), ValidationError> {
    let valid = link.is_empty() || link.starts_with("https://") || link.starts_with("http://");
    valid.then_some(()).ok_or_else(|| ValidationError::new("link"))
}
