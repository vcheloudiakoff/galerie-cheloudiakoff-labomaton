//! Labomaton : catalogue, photos des clients et commandes.

use aws_sdk_s3::primitives::ByteStream;
use axum::{
    body::Body,
    extract::{Multipart, Path, Query, State},
    http::header,
    response::IntoResponse,
    Json,
};
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    extract::ValidatedJson,
    handlers::public::PaginationQuery,
    models::*,
    AppState,
};

fn bad(message: &str) -> AppError {
    AppError::Validation(message.to_string())
}

async fn catalog(state: &AppState) -> AppResult<Catalog> {
    let sqlx::types::Json(catalog) =
        sqlx::query_scalar::<_, sqlx::types::Json<Catalog>>("SELECT data FROM lab_catalog")
            .fetch_one(&state.db)
            .await?;
    Ok(catalog)
}

async fn open_catalog(state: &AppState) -> AppResult<Catalog> {
    let catalog = catalog(state).await?;
    if !catalog.open {
        return Err(AppError::Forbidden("Labomaton is closed".to_string()));
    }
    Ok(catalog)
}

/// Cree le bucket prive s'il manque. Contrairement a celui du site, il n'est pas lisible en ligne.
pub async fn ensure_private_bucket(state: &AppState) {
    let bucket = state.config.private_bucket();
    if state.s3_client.head_bucket().bucket(&bucket).send().await.is_ok() {
        return;
    }
    if let Err(e) = state.s3_client.create_bucket().bucket(&bucket).send().await {
        tracing::error!("Private bucket unavailable: {:?}", e);
    }
}

/// Efface les photos envoyees depuis plus de 7 jours et jamais commandees.
pub async fn delete_stale_photos(state: &AppState) -> AppResult<usize> {
    let stale = sqlx::query_scalar::<_, Uuid>(
        "DELETE FROM lab_photos WHERE NOT ordered AND created_at < NOW() - INTERVAL '7 days' RETURNING id",
    )
    .fetch_all(&state.db)
    .await?;
    for id in &stale {
        state
            .s3_client
            .delete_object()
            .bucket(state.config.private_bucket())
            .key(id.to_string())
            .send()
            .await?;
    }
    Ok(stale.len())
}

// ============ PUBLIC ============

pub async fn get_catalog(State(state): State<AppState>) -> AppResult<Json<Catalog>> {
    Ok(Json(catalog(&state).await?))
}

pub async fn upload_photo(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> AppResult<Json<LabPhoto>> {
    open_catalog(&state).await?;

    let field = multipart
        .next_field()
        .await
        .map_err(|e| AppError::BadRequest(e.to_string()))?
        .ok_or_else(|| AppError::BadRequest("No file provided".to_string()))?;
    let filename: String = field.file_name().unwrap_or("photo").chars().take(200).collect();
    let data = field.bytes().await.map_err(|e| AppError::BadRequest(e.to_string()))?;

    // Le type vient du contenu, pas de ce qu'annonce le navigateur.
    let content_type = match imagesize::image_type(&data) {
        Ok(imagesize::ImageType::Jpeg) => "image/jpeg",
        Ok(imagesize::ImageType::Png) => "image/png",
        Ok(imagesize::ImageType::Webp) => "image/webp",
        _ => return Err(bad("Photo must be JPEG, PNG or WebP")),
    };
    let size = imagesize::blob_size(&data).map_err(|_| bad("Unreadable photo"))?;

    let id = Uuid::new_v4();
    state
        .s3_client
        .put_object()
        .bucket(state.config.private_bucket())
        .key(id.to_string())
        .body(ByteStream::from(data))
        .content_type(content_type)
        .send()
        .await?;

    let photo = sqlx::query_as::<_, LabPhoto>(
        r#"
        INSERT INTO lab_photos (id, filename, content_type, width, height)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING *
        "#,
    )
    .bind(id)
    .bind(&filename)
    .bind(content_type)
    .bind(size.width as i32)
    .bind(size.height as i32)
    .fetch_one(&state.db)
    .await?;

    Ok(Json(photo))
}

pub async fn create_order(
    State(state): State<AppState>,
    ValidatedJson(payload): ValidatedJson<CreateOrderRequest>,
) -> AppResult<Json<PublicOrder>> {
    let catalog = open_catalog(&state).await?;

    let filled = |value: &Option<String>| value.as_deref().is_some_and(|v| !v.trim().is_empty());
    let shipping = match payload.delivery.as_str() {
        "pickup" => false,
        "shipping" => {
            let postal = payload.postal_code.as_deref().unwrap_or("").trim();
            if !filled(&payload.address)
                || !filled(&payload.city)
                || postal.len() != 5
                || !postal.chars().all(|c| c.is_ascii_digit())
            {
                return Err(bad("A complete French address is required"));
            }
            true
        }
        _ => return Err(bad("Invalid delivery")),
    };

    let mut tx = state.db.begin().await?;
    let mut items = Vec::with_capacity(payload.items.len());
    for item in payload.items {
        if !(1..=100).contains(&item.quantity) || !item.crop.is_valid()
            || ![0, 90, 180, 270].contains(&item.rotation)
        {
            return Err(bad("Invalid item"));
        }
        let format = catalog.formats.iter().find(|f| f.id == item.format_id);
        let paper = catalog.papers.iter().find(|p| p.id == item.paper_id);
        let (Some(format), Some(paper)) = (format, paper) else {
            return Err(AppError::Conflict("Product no longer available".to_string()));
        };
        let frame = match &item.frame_id {
            None => None,
            Some(id) => Some(catalog.frames.iter().find(|f| &f.id == id).ok_or_else(|| {
                AppError::Conflict("Product no longer available".to_string())
            })?),
        };
        // La photo est gardee des qu'elle est commandee.
        let photo = sqlx::query_as::<_, LabPhoto>(
            "UPDATE lab_photos SET ordered = TRUE WHERE id = $1 RETURNING *",
        )
        .bind(item.photo_id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::NotFound("Photo not found".to_string()))?;

        let dpi = item.crop.dpi(&photo, format);
        if dpi < f64::from(catalog.settings.min_dpi) * 0.98 {
            return Err(bad("Photo too small for this format"));
        }

        let mat = item.mat && frame.is_some();
        let (width_mm, height_mm) = if item.landscape {
            (format.height_mm, format.width_mm)
        } else {
            (format.width_mm, format.height_mm)
        };
        items.push(OrderItem {
            photo_id: photo.id,
            filename: photo.filename,
            width_mm,
            height_mm,
            paper: paper.name.clone(),
            frame: frame.map(|f| f.name.clone()),
            mat_mm: if mat { catalog.settings.mat_mm } else { 0 },
            rotation: item.rotation,
            crop: item.crop,
            dpi: dpi.round() as i32,
            quantity: item.quantity,
            unit_cents: catalog.unit_price(format, paper, frame, mat),
        });
    }

    let items_total: i64 = items
        .iter()
        .map(|i| i64::from(i.unit_cents) * i64::from(i.quantity))
        .sum();
    let items_cents = i32::try_from(items_total).map_err(|_| bad("Order too large"))?;
    let shipping_cents = match (shipping, items.iter().any(|i| i.frame.is_some())) {
        (false, _) => 0,
        (true, false) => catalog.settings.shipping_print_cents,
        (true, true) => catalog.settings.shipping_framed_cents,
    };
    let total_cents = items_cents
        .checked_add(shipping_cents)
        .ok_or_else(|| bad("Order too large"))?;
    if total_cents != payload.total_cents {
        return Err(AppError::Conflict("Prices have changed".to_string()));
    }

    let order = sqlx::query_as::<_, PublicOrder>(
        r#"
        INSERT INTO lab_orders (name, email, phone, delivery, address, postal_code, city, note,
                                items, items_cents, shipping_cents, total_cents)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING *
        "#,
    )
    .bind(&payload.name)
    .bind(&payload.email)
    .bind(&payload.phone)
    .bind(&payload.delivery)
    .bind(payload.address.filter(|_| shipping))
    .bind(payload.postal_code.filter(|_| shipping))
    .bind(payload.city.filter(|_| shipping))
    .bind(&payload.note)
    .bind(sqlx::types::Json(items))
    .bind(items_cents)
    .bind(shipping_cents)
    .bind(total_cents)
    .fetch_one(&mut *tx)
    .await?;
    tx.commit().await?;

    Ok(Json(order))
}

pub async fn track_order(
    State(state): State<AppState>,
    Path(token): Path<Uuid>,
) -> AppResult<Json<PublicOrder>> {
    sqlx::query_as::<_, PublicOrder>("SELECT * FROM lab_orders WHERE token = $1")
        .bind(token)
        .fetch_optional(&state.db)
        .await?
        .map(Json)
        .ok_or_else(|| AppError::NotFound("Order not found".to_string()))
}

// ============ ADMIN ============

pub async fn update_catalog(
    State(state): State<AppState>,
    ValidatedJson(catalog): ValidatedJson<Catalog>,
) -> AppResult<Json<Catalog>> {
    sqlx::query("UPDATE lab_catalog SET data = $1, updated_at = NOW()")
        .bind(sqlx::types::Json(&catalog))
        .execute(&state.db)
        .await?;
    Ok(Json(catalog))
}

pub async fn list_orders(
    State(state): State<AppState>,
    Query(query): Query<PaginationQuery>,
) -> AppResult<Json<Vec<LabOrder>>> {
    let per_page = i64::from(query.per_page.unwrap_or(100).clamp(1, 500));
    let offset = (i64::from(query.page.unwrap_or(1).max(1)) - 1) * per_page;
    let orders = sqlx::query_as::<_, LabOrder>(
        "SELECT * FROM lab_orders ORDER BY number DESC LIMIT $1 OFFSET $2",
    )
    .bind(per_page)
    .bind(offset)
    .fetch_all(&state.db)
    .await?;
    Ok(Json(orders))
}

pub async fn update_order_status(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateOrderStatusRequest>,
) -> AppResult<Json<LabOrder>> {
    sqlx::query_scalar::<_, Uuid>("SELECT id FROM lab_orders WHERE id = $1")
        .bind(id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Order not found".to_string()))?;
    let known = ["new", "confirmed", "production", "ready", "done", "cancelled"];
    if !known.contains(&payload.status.as_str()) {
        return Err(bad("Invalid status"));
    }
    let order = sqlx::query_as::<_, LabOrder>(
        "UPDATE lab_orders SET status = $2 WHERE id = $1 RETURNING *",
    )
    .bind(id)
    .bind(&payload.status)
    .fetch_one(&state.db)
    .await?;
    Ok(Json(order))
}

pub async fn get_photo(
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> AppResult<impl IntoResponse> {
    let photo = sqlx::query_as::<_, LabPhoto>("SELECT * FROM lab_photos WHERE id = $1")
        .bind(id)
        .fetch_optional(&state.db)
        .await?
        .ok_or_else(|| AppError::NotFound("Photo not found".to_string()))?;
    let object = state
        .s3_client
        .get_object()
        .bucket(state.config.private_bucket())
        .key(id.to_string())
        .send()
        .await
        .map_err(|e| {
            tracing::error!("S3 read error: {:?}", e);
            AppError::Internal("Failed to read file".to_string())
        })?;
    let bytes = object
        .body
        .collect()
        .await
        .map_err(|_| AppError::Internal("Failed to read file".to_string()))?
        .into_bytes();
    Ok(([(header::CONTENT_TYPE, photo.content_type)], Body::from(bytes)))
}
