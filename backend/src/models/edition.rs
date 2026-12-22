use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::FromRow;
use uuid::Uuid;
use validator::Validate;

use super::Media;

#[derive(Debug, Clone, FromRow, Serialize)]
pub struct Edition {
    pub id: Uuid,
    pub artist_id: Uuid,
    pub title: String,
    pub slug: String,
    pub year: Option<i32>,
    pub medium: Option<String>,
    pub dimensions: Option<String>,
    pub edition_size: Option<String>,
    pub price_note: Option<String>,
    pub artsper_url: Option<String>,
    pub published: bool,
    pub published_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct EditionWithMedia {
    #[serde(flatten)]
    pub edition: Edition,
    pub media: Vec<Media>,
    pub artist_name: Option<String>,
    pub artist_slug: Option<String>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct CreateEditionRequest {
    pub artist_id: Uuid,
    #[validate(length(min = 1, message = "Title is required"))]
    pub title: String,
    pub year: Option<i32>,
    pub medium: Option<String>,
    pub dimensions: Option<String>,
    pub edition_size: Option<String>,
    pub price_note: Option<String>,
    #[validate(url(message = "Invalid Artsper URL"))]
    pub artsper_url: Option<String>,
    pub media_ids: Option<Vec<Uuid>>,
    pub published: Option<bool>,
}

#[derive(Debug, Deserialize, Validate)]
pub struct UpdateEditionRequest {
    pub artist_id: Option<Uuid>,
    #[validate(length(min = 1, message = "Title is required"))]
    pub title: Option<String>,
    #[serde(default, deserialize_with = "super::nullable")]
    pub year: Option<Option<i32>>,
    #[serde(default, deserialize_with = "super::nullable")]
    pub medium: Option<Option<String>>,
    #[serde(default, deserialize_with = "super::nullable")]
    pub dimensions: Option<Option<String>>,
    #[serde(default, deserialize_with = "super::nullable")]
    pub edition_size: Option<Option<String>>,
    #[serde(default, deserialize_with = "super::nullable")]
    pub price_note: Option<Option<String>>,
    #[validate(url(message = "Invalid Artsper URL"))]
    #[serde(default, deserialize_with = "super::nullable")]
    pub artsper_url: Option<Option<String>>,
    pub media_ids: Option<Vec<Uuid>>,
    pub published: Option<bool>,
}
