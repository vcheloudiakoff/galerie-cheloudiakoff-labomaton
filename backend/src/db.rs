use sqlx::PgPool;

use crate::{
    auth::hash_password,
    config::Config,
    error::{AppError, AppResult},
};

pub async fn seed_admin(pool: &PgPool, config: &Config) -> AppResult<()> {
    let existing = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM users WHERE role = 'admin'")
        .fetch_one(pool)
        .await?;

    if existing > 0 {
        tracing::info!("Admin user already exists, skipping seed");
        return Ok(());
    }

    sqlx::query("INSERT INTO users (email, password_hash, role) VALUES ($1, $2, 'admin')")
        .bind(&config.admin_email)
        .bind(hash_password(&config.admin_password)?)
        .execute(pool)
        .await?;

    tracing::info!("Admin user created: {}", config.admin_email);
    Ok(())
}

/// Mot de passe oublie : remet celui de `.env` (ADMIN_EMAIL, ADMIN_PASSWORD).
pub async fn reset_admin_password(pool: &PgPool, config: &Config) -> AppResult<()> {
    let updated = sqlx::query("UPDATE users SET password_hash = $2 WHERE email = $1")
        .bind(&config.admin_email)
        .bind(hash_password(&config.admin_password)?)
        .execute(pool)
        .await?
        .rows_affected();
    if updated == 0 {
        return Err(AppError::NotFound(format!("No account for {}", config.admin_email)));
    }
    Ok(())
}
