use axum::{extract::State, Json};
use sqlx::types::Json as SqlJson;

use crate::{error::AppResult, extract::ValidatedJson, models::GallerySettings, AppState};

pub async fn get_settings(State(state): State<AppState>) -> AppResult<Json<GallerySettings>> {
    let SqlJson(settings) = sqlx::query_scalar::<_, SqlJson<GallerySettings>>("SELECT data FROM gallery_settings")
        .fetch_one(&state.db)
        .await?;
    Ok(Json(settings))
}

pub async fn update_settings(
    State(state): State<AppState>,
    ValidatedJson(settings): ValidatedJson<GallerySettings>,
) -> AppResult<Json<GallerySettings>> {
    sqlx::query("UPDATE gallery_settings SET data = $1, updated_at = NOW()")
        .bind(SqlJson(&settings))
        .execute(&state.db)
        .await?;
    Ok(Json(settings))
}
