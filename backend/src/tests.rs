//! Tests d'integration de l'API.
//!
//! `#[sqlx::test]` cree une base Postgres temporaire par test et y applique les
//! migrations. Les images vont dans un bucket MinIO dedie (`galerie-test`).
//! A lancer avec `scripts/test.sh backend`.

use std::sync::{Arc, Once};

use axum::{
    body::{to_bytes, Body},
    http::{header, HeaderMap, Method, Request, StatusCode},
    Router,
};
use chrono::{Duration, Utc};
use serde_json::{json, Value};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;

use crate::{auth, build_app, config::Config, db, handlers, routes::MAX_UPLOAD_BYTES, s3_client, AppState};

const SECRET: &str = "secret-de-test";
const EMAIL: &str = "admin@example.com";
const PASSWORD: &str = "motdepasse-test";
const BUCKET: &str = "galerie-test";
const NO_ID: &str = "00000000-0000-0000-0000-000000000000";

/// Toutes les routes declarees dans routes/mod.rs.
const PUBLIC_ROUTES: &[(&str, &str)] = &[
    ("GET", "/api/public/home"),
    ("GET", "/api/public/artists"),
    ("GET", "/api/public/artists/:slug"),
    ("GET", "/api/public/editions"),
    ("GET", "/api/public/events"),
    ("GET", "/api/public/events/:slug"),
    ("GET", "/api/public/posts"),
    ("GET", "/api/public/posts/:slug"),
    ("GET", "/api/public/pages/:key"),
    ("GET", "/api/public/gallery"),
    ("POST", "/api/public/contact"),
    ("POST", "/api/public/waitlist"),
    ("GET", "/api/public/lab/catalog"),
    ("POST", "/api/public/lab/photos"),
    ("POST", "/api/public/lab/orders"),
    ("GET", "/api/public/lab/orders/:token"),
    ("POST", "/api/auth/login"),
];

const PROTECTED_ROUTES: &[(&str, &str)] = &[
    ("GET", "/api/auth/me"),
    ("PUT", "/api/auth/password"),
    ("GET", "/api/admin/media"),
    ("GET", "/api/admin/media/folders"),
    ("POST", "/api/admin/media"),
    ("PUT", "/api/admin/media/:id"),
    ("DELETE", "/api/admin/media/:id"),
    ("GET", "/api/admin/artists"),
    ("POST", "/api/admin/artists"),
    ("GET", "/api/admin/artists/:id"),
    ("PUT", "/api/admin/artists/:id"),
    ("DELETE", "/api/admin/artists/:id"),
    ("POST", "/api/admin/artists/:id/publish"),
    ("GET", "/api/admin/artworks"),
    ("POST", "/api/admin/artworks"),
    ("GET", "/api/admin/artworks/:id"),
    ("PUT", "/api/admin/artworks/:id"),
    ("DELETE", "/api/admin/artworks/:id"),
    ("POST", "/api/admin/artworks/:id/publish"),
    ("GET", "/api/admin/events"),
    ("POST", "/api/admin/events"),
    ("GET", "/api/admin/events/:id"),
    ("PUT", "/api/admin/events/:id"),
    ("DELETE", "/api/admin/events/:id"),
    ("POST", "/api/admin/events/:id/publish"),
    ("GET", "/api/admin/posts"),
    ("POST", "/api/admin/posts"),
    ("GET", "/api/admin/posts/:id"),
    ("PUT", "/api/admin/posts/:id"),
    ("DELETE", "/api/admin/posts/:id"),
    ("POST", "/api/admin/posts/:id/publish"),
    ("GET", "/api/admin/editions"),
    ("POST", "/api/admin/editions"),
    ("GET", "/api/admin/editions/:id"),
    ("PUT", "/api/admin/editions/:id"),
    ("DELETE", "/api/admin/editions/:id"),
    ("POST", "/api/admin/editions/:id/publish"),
    ("GET", "/api/admin/pages"),
    ("GET", "/api/admin/pages/:key"),
    ("PUT", "/api/admin/pages/:key"),
    ("PUT", "/api/admin/gallery"),
    ("GET", "/api/admin/messages"),
    ("PUT", "/api/admin/messages/:id/status"),
    ("PUT", "/api/admin/lab/catalog"),
    ("GET", "/api/admin/lab/orders"),
    ("PUT", "/api/admin/lab/orders/:id/status"),
    ("GET", "/api/admin/lab/photos/:id"),
    ("GET", "/api/admin/waitlist"),
    ("GET", "/api/admin/waitlist/export"),
];

// ============ OUTILS ============

struct Api {
    app: Router,
    state: AppState,
    token: String,
}

struct Reply {
    status: StatusCode,
    headers: HeaderMap,
    bytes: Vec<u8>,
}

impl Reply {
    fn json(&self) -> Value {
        serde_json::from_slice(&self.bytes)
            .unwrap_or_else(|_| panic!("pas du JSON: {}", String::from_utf8_lossy(&self.bytes)))
    }

    #[track_caller]
    fn expect(self, status: StatusCode) -> Value {
        assert_eq!(
            self.status,
            status,
            "reponse: {}",
            String::from_utf8_lossy(&self.bytes)
        );
        self.json()
    }

    #[track_caller]
    fn ok(self) -> Value {
        self.expect(StatusCode::OK)
    }
}

impl Api {
    async fn new(pool: PgPool) -> Self {
        // Le middleware lit JWT_SECRET dans l'environnement.
        static ENV: Once = Once::new();
        ENV.call_once(|| std::env::set_var("JWT_SECRET", SECRET));

        let endpoint = std::env::var("TEST_S3_ENDPOINT")
            .unwrap_or_else(|_| "http://localhost:9000".to_string());
        let config = Config {
            database_url: String::new(),
            jwt_secret: SECRET.into(),
            s3_public_url: format!("{endpoint}/{BUCKET}"),
            s3_endpoint: endpoint,
            s3_region: "us-east-1".into(),
            s3_bucket: BUCKET.into(),
            s3_access_key: "minioadmin".into(),
            s3_secret_key: "minioadmin".into(),
            host: "127.0.0.1".into(),
            port: 0,
            admin_email: EMAIL.into(),
            admin_password: PASSWORD.into(),
        };
        db::seed_admin(&pool, &config).await.unwrap();

        let state = AppState {
            db: pool,
            s3_client: s3_client(&config),
            config: Arc::new(config),
        };
        let app = build_app(state.clone());
        let token = auth::create_token(Uuid::new_v4(), EMAIL, "admin", SECRET).unwrap();
        Self { app, state, token }
    }

    async fn send(&self, request: Request<Body>) -> Reply {
        let response = self.app.clone().oneshot(request).await.unwrap();
        let (parts, body) = response.into_parts();
        Reply {
            status: parts.status,
            headers: parts.headers,
            bytes: to_bytes(body, usize::MAX).await.unwrap().to_vec(),
        }
    }

    async fn call(&self, method: &str, uri: &str, token: Option<&str>, body: Option<Value>) -> Reply {
        let mut request = Request::builder().method(method).uri(uri);
        if let Some(token) = token {
            request = request.header(header::AUTHORIZATION, format!("Bearer {token}"));
        }
        let body = match body {
            Some(value) => {
                request = request.header(header::CONTENT_TYPE, "application/json");
                Body::from(value.to_string())
            }
            None => Body::empty(),
        };
        self.send(request.body(body).unwrap()).await
    }

    /// Appel public, sans jeton.
    async fn public(&self, method: &str, uri: &str, body: Option<Value>) -> Reply {
        self.call(method, &format!("/api{uri}"), None, body).await
    }

    /// Appel admin, avec jeton.
    async fn admin(&self, method: &str, uri: &str, body: Option<Value>) -> Reply {
        self.call(method, &format!("/api/admin{uri}"), Some(&self.token), body)
            .await
    }

    async fn upload(&self, filename: Option<&str>, data: &[u8], fields: &[(&str, &str)]) -> Reply {
        self.upload_to("/api/admin/media", filename, data, fields).await
    }

    async fn upload_to(&self, uri: &str, filename: Option<&str>, data: &[u8], fields: &[(&str, &str)]) -> Reply {
        let mut body = Vec::new();
        for (name, value) in fields {
            body.extend(
                format!("--XX\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n")
                    .bytes(),
            );
        }
        if let Some(filename) = filename {
            body.extend(
                format!("--XX\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\nContent-Type: image/png\r\n\r\n")
                    .bytes(),
            );
            body.extend(data);
            body.extend(b"\r\n");
        }
        body.extend(b"--XX--\r\n");

        self.send(
            Request::builder()
                .method(Method::POST)
                .uri(uri)
                .header(header::AUTHORIZATION, format!("Bearer {}", self.token))
                .header(header::CONTENT_TYPE, "multipart/form-data; boundary=XX")
                .body(Body::from(body))
                .unwrap(),
        )
        .await
    }

    async fn create_bucket(&self) {
        // Echoue si le bucket existe deja, ce qui convient.
        let _ = self.state.s3_client.create_bucket().bucket(BUCKET).send().await;
    }

    async fn object_exists(&self, key: &str) -> bool {
        self.state
            .s3_client
            .head_object()
            .bucket(BUCKET)
            .key(key)
            .send()
            .await
            .is_ok()
    }

    /// Media en base seulement, pour les tests qui n'ont pas besoin du fichier.
    async fn media(&self, name: &str) -> String {
        sqlx::query_scalar::<_, Uuid>(
            "INSERT INTO media (filename, url) VALUES ($1, $1) RETURNING id",
        )
        .bind(name)
        .fetch_one(&self.state.db)
        .await
        .unwrap()
        .to_string()
    }

    async fn artist(&self, name: &str, published: bool) -> Value {
        self.admin("POST", "/artists", Some(json!({ "name": name, "published": published })))
            .await
            .ok()
    }
}

fn id(value: &Value) -> &str {
    value["id"].as_str().expect("id manquant")
}

fn contains(list: &Value, value: &Value) -> bool {
    list.as_array()
        .expect("liste attendue")
        .iter()
        .any(|item| item["id"] == value["id"])
}

fn fill(path: &str) -> String {
    path.replace(":id", NO_ID)
        .replace(":token", NO_ID)
        .replace(":slug", "inconnu")
        .replace(":key", "inconnu")
}

// ============ COUVERTURE DES ROUTES ============

/// Echoue si une route est ajoutee sans figurer dans les listes ci-dessus.
#[test]
fn every_declared_route_is_listed() {
    let source: String = include_str!("routes/mod.rs").split_whitespace().collect();
    let mut declared = Vec::new();
    let mut prefix = "";
    for chunk in source.split(".route(\"").enumerate() {
        let (index, chunk) = chunk;
        if index > 0 {
            let (path, rest) = chunk.split_once('"').unwrap();
            let method = rest.trim_start_matches(',').split('(').next().unwrap();
            declared.push(format!("{} {prefix}{path}", method.to_uppercase()));
        }
        for (marker, value) in [
            ("fnauth_routes()", "/api/auth"),
            ("fnpublic_routes()", "/api/public"),
            ("fnadmin_routes()", "/api/admin"),
        ] {
            if chunk.contains(marker) {
                prefix = value;
            }
        }
    }
    let mut listed: Vec<String> = PUBLIC_ROUTES
        .iter()
        .chain(PROTECTED_ROUTES)
        .map(|(method, path)| format!("{method} {path}"))
        .collect();
    declared.sort();
    listed.sort();
    assert_eq!(declared, listed);
}

#[sqlx::test]
async fn protected_routes_refuse_missing_or_bad_tokens(pool: PgPool) {
    let api = Api::new(pool).await;
    let forged = auth::create_token(Uuid::new_v4(), EMAIL, "admin", "autre-secret").unwrap();
    for (method, path) in PROTECTED_ROUTES {
        let uri = fill(path);
        for token in [None, Some("nimporte.quoi"), Some(forged.as_str())] {
            let reply = api.call(method, &uri, token, None).await;
            assert_eq!(reply.status, StatusCode::UNAUTHORIZED, "{method} {path} {token:?}");
        }
    }
}

#[sqlx::test]
async fn no_route_crashes_on_unknown_target_or_empty_body(pool: PgPool) {
    let api = Api::new(pool).await;
    for (method, path) in PUBLIC_ROUTES.iter().chain(PROTECTED_ROUTES) {
        let body = (*method != "GET").then(|| json!({}));
        let reply = api.call(method, &fill(path), Some(&api.token), body).await;
        assert!(!reply.status.is_server_error(), "{method} {path}: {}", reply.status);
        assert_ne!(reply.status, StatusCode::METHOD_NOT_ALLOWED, "{method} {path}");
        assert!(!reply.bytes.is_empty(), "{method} {path}: route absente ?");
    }
}

#[sqlx::test]
async fn unknown_targets_return_404(pool: PgPool) {
    let api = Api::new(pool).await;
    for (method, path) in PUBLIC_ROUTES.iter().chain(PROTECTED_ROUTES) {
        // DELETE est idempotent (sauf media) : supprimer un absent renvoie 200.
        let deletes = *method == "DELETE" && !path.contains("/media/");
        if !path.contains(':') || deletes {
            continue;
        }
        let body = (*method == "PUT").then(|| json!({ "status": "read" }));
        api.call(method, &fill(path), Some(&api.token), body)
            .await
            .expect(StatusCode::NOT_FOUND);
    }
}

#[sqlx::test]
async fn pagination_handles_extreme_values(pool: PgPool) {
    let api = Api::new(pool).await;
    for (method, path) in PUBLIC_ROUTES.iter().chain(PROTECTED_ROUTES) {
        if *method != "GET" || path.contains(':') {
            continue;
        }
        for query in ["page=0&per_page=0", "page=4294967295&per_page=4294967295"] {
            let reply = api
                .call("GET", &format!("{path}?{query}"), Some(&api.token), None)
                .await;
            assert_eq!(reply.status, StatusCode::OK, "{path}?{query}");
        }
    }
}

// ============ AUTHENTIFICATION ============

#[sqlx::test]
async fn login_then_me(pool: PgPool) {
    let api = Api::new(pool).await;
    let login = api
        .public("POST", "/auth/login", Some(json!({ "email": EMAIL, "password": PASSWORD })))
        .await
        .ok();
    assert_eq!(login["user"]["email"], EMAIL);
    assert!(login["user"].get("password_hash").is_none());

    let me = api
        .call("GET", "/api/auth/me", login["token"].as_str(), None)
        .await
        .ok();
    assert_eq!(me, login["user"]);
}

#[sqlx::test]
async fn change_then_reset_password(pool: PgPool) {
    let api = Api::new(pool).await;
    let login = |password: &'static str| api.public("POST", "/auth/login", Some(json!({ "email": EMAIL, "password": password })));
    let token = login(PASSWORD).await.ok()["token"].as_str().unwrap().to_string();
    let change = |current: &'static str, new: &'static str| {
        api.call("PUT", "/api/auth/password", Some(&token), Some(json!({ "current": current, "new": new })))
    };

    assert_eq!(change("mauvais", "nouveau-secret").await.status, StatusCode::FORBIDDEN);
    assert_eq!(change(PASSWORD, "court").await.status, StatusCode::UNPROCESSABLE_ENTITY);
    login(PASSWORD).await.ok();

    change(PASSWORD, "nouveau-secret").await.ok();
    assert_eq!(login(PASSWORD).await.status, StatusCode::UNAUTHORIZED);
    login("nouveau-secret").await.ok();

    // Redemarrer le serveur ne touche pas au mot de passe choisi.
    db::seed_admin(&api.state.db, &api.state.config).await.unwrap();
    login("nouveau-secret").await.ok();

    db::reset_admin_password(&api.state.db, &api.state.config).await.unwrap();
    login(PASSWORD).await.ok();
}

#[sqlx::test]
async fn gallery_settings(pool: PgPool) {
    let api = Api::new(pool).await;
    let mut settings = api.public("GET", "/public/gallery", None).await.ok();
    assert_eq!(settings["city"], "90000 Belfort");

    settings["hours"] = json!("9h – 17h");
    settings["facebook"] = json!("");
    api.admin("PUT", "/gallery", Some(settings.clone())).await.ok();
    assert_eq!(api.public("GET", "/public/gallery", None).await.ok(), settings);

    for (key, value) in [("email", "pas-un-email"), ("street", ""), ("instagram", "javascript:alert(1)")] {
        let mut bad = settings.clone();
        bad[key] = json!(value);
        assert_eq!(api.admin("PUT", "/gallery", Some(bad)).await.status, StatusCode::UNPROCESSABLE_ENTITY, "{key}");
    }
    assert_eq!(api.public("GET", "/public/gallery", None).await.ok(), settings);
}

#[sqlx::test]
async fn login_failures_do_not_reveal_which_field_is_wrong(pool: PgPool) {
    let api = Api::new(pool).await;
    let mut errors = Vec::new();
    for (email, password) in [(EMAIL, "mauvais-mdp"), ("inconnu@example.com", PASSWORD)] {
        errors.push(
            api.public("POST", "/auth/login", Some(json!({ "email": email, "password": password })))
                .await
                .expect(StatusCode::UNAUTHORIZED),
        );
    }
    assert_eq!(errors[0], errors[1]);
}

#[sqlx::test]
async fn expired_token_is_refused(pool: PgPool) {
    let api = Api::new(pool).await;
    let past = Utc::now() - Duration::hours(2);
    let token = jsonwebtoken::encode(
        &jsonwebtoken::Header::default(),
        &json!({ "sub": Uuid::new_v4(), "email": EMAIL, "role": "admin",
                 "iat": past.timestamp(), "exp": past.timestamp() }),
        &jsonwebtoken::EncodingKey::from_secret(SECRET.as_bytes()),
    )
    .unwrap();
    api.call("GET", "/api/auth/me", Some(&token), None)
        .await
        .expect(StatusCode::UNAUTHORIZED);
}

#[sqlx::test]
async fn admin_seed_runs_once(pool: PgPool) {
    let api = Api::new(pool).await;
    db::seed_admin(&api.state.db, &api.state.config).await.unwrap();
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM users")
        .fetch_one(&api.state.db)
        .await
        .unwrap();
    assert_eq!(count, 1);
}

// ============ CONTENUS : CYCLE COMPLET ============

/// Creer, lire, chercher, modifier, publier, depublier, supprimer.
async fn check_lifecycle(api: &Api, kind: &str, title_key: &str, mut body: Value) {
    body[title_key] = json!("Été à Belfort");
    let created = api.admin("POST", &format!("/{kind}"), Some(body.clone())).await.ok();
    assert_eq!(created["slug"], "ete-a-belfort", "{kind}");
    assert_eq!(created["published"], false, "{kind}: brouillon par defaut");
    for (key, value) in body.as_object().unwrap() {
        // Les listes d'ids sont verifiees dans les tests de relations.
        if !key.ends_with("_ids") && !key.ends_with("_at") {
            assert_eq!(&created[key], value, "{kind}.{key}");
        }
    }

    let uri = format!("/{kind}/{}", id(&created));
    let public_list = format!("/public/{kind}");
    assert_eq!(api.admin("GET", &uri, None).await.ok()["id"], created["id"]);

    let found = api.admin("GET", &format!("/{kind}?q=BELFORT"), None).await.ok();
    assert!(contains(&found, &created), "{kind}: recherche");
    let missed = api.admin("GET", &format!("/{kind}?q=introuvable"), None).await.ok();
    assert_eq!(missed, json!([]), "{kind}: recherche vide");

    // Une modification partielle ne touche pas aux autres champs.
    let updated = api
        .admin("PUT", &uri, Some(json!({ title_key: "Hiver" })))
        .await
        .ok();
    assert_eq!(updated["slug"], "hiver");
    for key in body.as_object().unwrap().keys().filter(|k| *k != title_key) {
        assert_eq!(updated[key], created[key], "{kind}.{key} modifie par erreur");
    }

    // Un champ facultatif envoye a null est efface, sans toucher aux autres.
    let optional: Vec<&String> = body
        .as_object()
        .unwrap()
        .keys()
        .filter(|k| ![title_key, "artist_id", "start_at"].contains(&k.as_str()))
        .collect();
    for (index, key) in optional.iter().enumerate() {
        let cleared = api.admin("PUT", &uri, Some(json!({ key.as_str(): null }))).await.ok();
        assert!(cleared[key.as_str()].is_null(), "{kind}.{key} pas efface");
        for other in &optional[index + 1..] {
            assert_eq!(cleared[other.as_str()], created[other.as_str()], "{kind}.{other}");
        }
    }

    // Les oeuvres n'ont pas de liste publique propre : elles passent par l'artiste.
    let has_public_list = kind != "artworks";
    let publish = format!("{uri}/publish");

    if has_public_list {
        assert!(!contains(&api.public("GET", &public_list, None).await.ok(), &created));
    }
    let on = api.admin("POST", &publish, None).await.ok();
    assert_eq!(on["published"], true);
    assert!(on["published_at"].is_string());
    if has_public_list {
        assert!(contains(&api.public("GET", &public_list, None).await.ok(), &created));
    }
    let off = api.admin("POST", &publish, None).await.ok();
    assert_eq!(off["published"], false);
    assert!(off["published_at"].is_null());
    if has_public_list {
        assert!(!contains(&api.public("GET", &public_list, None).await.ok(), &created));
    }

    // Publier depuis le formulaire renseigne aussi la date.
    let on = api.admin("PUT", &uri, Some(json!({ "published": true }))).await.ok();
    assert!(on["published_at"].is_string());

    // Doublon de slug, puis titre vide.
    let mut same = body.clone();
    same[title_key] = json!("Hiver");
    let duplicate = api.admin("POST", &format!("/{kind}"), Some(same)).await;
    if ["artworks", "editions"].contains(&kind) {
        // Plusieurs "Sans titre" chez un artiste : adresses distinctes et stables.
        let duplicate = duplicate.ok();
        assert_eq!(duplicate["slug"], "hiver-2");
        let uri = format!("/{kind}/{}", id(&duplicate));
        let saved = api.admin("PUT", &uri, Some(json!({ "title": "Hiver" }))).await.ok();
        assert_eq!(saved["slug"], "hiver-2");
    } else {
        duplicate.expect(StatusCode::CONFLICT);
    }
    let mut empty = body.clone();
    empty[title_key] = json!("");
    api.admin("POST", &format!("/{kind}"), Some(empty))
        .await
        .expect(StatusCode::UNPROCESSABLE_ENTITY);

    api.admin("DELETE", &uri, None).await.ok();
    api.admin("GET", &uri, None).await.expect(StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn artists_lifecycle(pool: PgPool) {
    let api = Api::new(pool).await;
    let body = json!({
        "bio_md": "**Bio**",
        "portrait_media_id": api.media("p.png").await,
        "artsper_url": "https://www.artsper.com/a",
        "website_url": "https://example.com",
        "instagram_url": "https://instagram.com/a",
    });
    check_lifecycle(&api, "artists", "name", body).await;
}

#[sqlx::test]
async fn artworks_lifecycle(pool: PgPool) {
    let api = Api::new(pool).await;
    let artist = api.artist("Artiste", true).await;
    let body = json!({
        "artist_id": id(&artist), "year": 2024, "medium": "Huile", "dimensions": "10 x 10 cm",
        "price_note": "Sur demande", "artsper_url": "https://www.artsper.com/o",
    });
    check_lifecycle(&api, "artworks", "title", body).await;
}

#[sqlx::test]
async fn editions_lifecycle(pool: PgPool) {
    let api = Api::new(pool).await;
    let artist = api.artist("Artiste", true).await;
    let body = json!({
        "artist_id": id(&artist), "year": 2024, "medium": "Velin", "dimensions": "10 x 10 cm",
        "edition_size": "10 ex.", "price_note": "100", "artsper_url": "https://www.artsper.com/e",
    });
    check_lifecycle(&api, "editions", "title", body).await;
}

#[sqlx::test]
async fn events_lifecycle(pool: PgPool) {
    let api = Api::new(pool).await;
    let body = json!({
        "start_at": "2026-11-21T10:00:00Z", "end_at": "2026-12-18T18:00:00Z",
        "location": "Galerie", "description_md": "Texte",
        "hero_media_id": api.media("h.png").await,
    });
    check_lifecycle(&api, "events", "title", body).await;
}

#[sqlx::test]
async fn posts_lifecycle(pool: PgPool) {
    let api = Api::new(pool).await;
    let body = json!({ "body_md": "Texte", "hero_media_id": api.media("h.png").await });
    check_lifecycle(&api, "posts", "title", body).await;
}

#[sqlx::test]
async fn invalid_urls_are_refused(pool: PgPool) {
    let api = Api::new(pool).await;
    let artist = api.artist("Artiste", true).await;
    for (kind, body) in [
        ("artists", json!({ "name": "X", "artsper_url": "pas une url" })),
        ("artists", json!({ "name": "X", "website_url": "pas une url" })),
        ("artists", json!({ "name": "X", "instagram_url": "pas une url" })),
        ("artworks", json!({ "title": "X", "artist_id": id(&artist), "artsper_url": "non" })),
        ("editions", json!({ "title": "X", "artist_id": id(&artist), "artsper_url": "non" })),
    ] {
        api.admin("POST", &format!("/{kind}"), Some(body))
            .await
            .expect(StatusCode::UNPROCESSABLE_ENTITY);
    }
}

#[sqlx::test]
async fn unknown_references_are_client_errors(pool: PgPool) {
    let api = Api::new(pool).await;
    for (kind, body) in [
        ("artists", json!({ "name": "X", "portrait_media_id": NO_ID })),
        ("artworks", json!({ "title": "X", "artist_id": NO_ID })),
        ("editions", json!({ "title": "X", "artist_id": NO_ID })),
        ("posts", json!({ "title": "X", "hero_media_id": NO_ID })),
    ] {
        api.admin("POST", &format!("/{kind}"), Some(body))
            .await
            .expect(StatusCode::BAD_REQUEST);
    }
}

// ============ RELATIONS ET SITE PUBLIC ============

#[sqlx::test]
async fn media_order_is_kept_and_replaced(pool: PgPool) {
    let api = Api::new(pool).await;
    let artist = api.artist("Artiste", true).await;
    let (a, b) = (api.media("a.png").await, api.media("b.png").await);
    for kind in ["artworks", "editions"] {
        let item = api
            .admin(
                "POST",
                &format!("/{kind}"),
                Some(json!({ "artist_id": id(&artist), "title": "T", "media_ids": [b, a] })),
            )
            .await
            .ok();
        let uri = format!("/{kind}/{}", id(&item));
        let read = api.admin("GET", &uri, None).await.ok();
        assert_eq!(read["media"][0]["id"], json!(b));
        assert_eq!(read["media"][1]["id"], json!(a));
        assert_eq!(read["artist_slug"], "artiste");

        api.admin("PUT", &uri, Some(json!({ "media_ids": [a] }))).await.ok();
        let read = api.admin("GET", &uri, None).await.ok();
        assert_eq!(read["media"].as_array().unwrap().len(), 1);
        assert_eq!(read["media"][0]["id"], json!(a));
    }
}

#[sqlx::test]
async fn public_artist_page_only_shows_published_content(pool: PgPool) {
    let api = Api::new(pool).await;
    let artist = api.artist("Artiste Test", true).await;
    for kind in ["artworks", "editions"] {
        for (title, published) in [("Visible", true), ("Brouillon", false)] {
            api.admin(
                "POST",
                &format!("/{kind}"),
                Some(json!({ "artist_id": id(&artist), "title": title, "published": published })),
            )
            .await
            .ok();
        }
    }
    let page = api.public("GET", "/public/artists/artiste-test", None).await.ok();
    for kind in ["artworks", "editions"] {
        assert_eq!(page[kind].as_array().unwrap().len(), 1, "{kind}");
        assert_eq!(page[kind][0]["title"], "Visible");
    }

    // Depublier l'artiste masque sa page et ses editions.
    api.admin("POST", &format!("/artists/{}/publish", id(&artist)), None).await.ok();
    api.public("GET", "/public/artists/artiste-test", None)
        .await
        .expect(StatusCode::NOT_FOUND);
    let editions = api.public("GET", "/public/editions", None).await.ok();
    assert!(!editions.to_string().contains("artiste-test"));
}

#[sqlx::test]
async fn deleting_an_artist_removes_its_works(pool: PgPool) {
    let api = Api::new(pool).await;
    let artist = api.artist("Artiste", true).await;
    let mut uris = Vec::new();
    for kind in ["artworks", "editions"] {
        let item = api
            .admin("POST", &format!("/{kind}"), Some(json!({ "artist_id": id(&artist), "title": "T" })))
            .await
            .ok();
        uris.push(format!("/{kind}/{}", id(&item)));
    }
    api.admin("DELETE", &format!("/artists/{}", id(&artist)), None).await.ok();
    for uri in uris {
        api.admin("GET", &uri, None).await.expect(StatusCode::NOT_FOUND);
    }
}

#[sqlx::test]
async fn event_artists_can_be_set_and_replaced(pool: PgPool) {
    let api = Api::new(pool).await;
    let (a, b) = (api.artist("Alice", true).await, api.artist("Bruno", true).await);
    let event = api
        .admin(
            "POST",
            "/events",
            Some(json!({ "title": "Expo", "start_at": Utc::now(), "published": true,
                         "artist_ids": [id(&a), id(&b)] })),
        )
        .await
        .ok();
    let page = api.public("GET", "/public/events/expo", None).await.ok();
    assert_eq!(page["artists"][0]["name"], "Alice");
    assert_eq!(page["artists"][1]["name"], "Bruno");

    let uri = format!("/events/{}", id(&event));
    api.admin("PUT", &uri, Some(json!({ "artist_ids": [id(&b)] }))).await.ok();
    let read = api.admin("GET", &uri, None).await.ok();
    assert_eq!(read["artists"].as_array().unwrap().len(), 1);
    assert_eq!(read["artists"][0]["name"], "Bruno");
}

#[sqlx::test]
async fn drafts_are_hidden_from_public_detail_pages(pool: PgPool) {
    let api = Api::new(pool).await;
    for (kind, body) in [
        ("events", json!({ "title": "Secret", "start_at": Utc::now() })),
        ("posts", json!({ "title": "Secret" })),
    ] {
        let item = api.admin("POST", &format!("/{kind}"), Some(body)).await.ok();
        let public = format!("/public/{kind}/secret");
        api.public("GET", &public, None).await.expect(StatusCode::NOT_FOUND);
        api.admin("POST", &format!("/{kind}/{}/publish", id(&item)), None).await.ok();
        assert_eq!(api.public("GET", &public, None).await.ok()["title"], "Secret");
    }
}

#[sqlx::test]
async fn home_sorts_events_between_current_and_upcoming(pool: PgPool) {
    // On repart d'une base sans les evenements de demo.
    sqlx::query("DELETE FROM events").execute(&pool).await.unwrap();
    let api = Api::new(pool).await;
    let now = Utc::now();
    for (title, start, end, published) in [
        ("Passee", -20, -10, true),
        ("En cours", -5, 5, true),
        ("A venir", 5, 10, true),
        ("Brouillon", 6, 10, false),
    ] {
        api.admin(
            "POST",
            "/events",
            Some(json!({ "title": title, "published": published,
                         "start_at": now + Duration::days(start), "end_at": now + Duration::days(end) })),
        )
        .await
        .ok();
    }
    let home = api.public("GET", "/public/home", None).await.ok();
    assert_eq!(home["current_event"]["title"], "En cours");
    assert_eq!(home["upcoming_events"].as_array().unwrap().len(), 1);
    assert_eq!(home["upcoming_events"][0]["title"], "A venir");
    assert!(home["featured_artists"].as_array().unwrap().len() <= 8);
    assert!(home["latest_posts"].as_array().unwrap().len() <= 3);
}

#[sqlx::test]
async fn pages_can_be_read_and_edited(pool: PgPool) {
    let api = Api::new(pool).await;
    assert_eq!(api.admin("GET", "/pages", None).await.ok().as_array().unwrap().len(), 3);
    api.admin("PUT", "/pages/galerie", Some(json!({ "body_md": "Nouveau" }))).await.ok();
    for page in [
        api.public("GET", "/public/pages/galerie", None).await.ok(),
        api.admin("GET", "/pages/galerie", None).await.ok(),
    ] {
        assert_eq!(page["body_md"], "Nouveau");
        assert_eq!(page["title"], "La Galerie");
    }
}

// ============ MEDIAS ============

#[sqlx::test]
async fn media_upload_update_filter_delete(pool: PgPool) {
    let api = Api::new(pool).await;
    api.create_bucket().await;
    let artist = api.artist("Artiste", true).await;

    let media = api
        .upload(
            Some("photo.png"),
            b"contenu",
            &[("alt", "Texte"), ("credit", "Moi"), ("folder", "expo"), ("artist_id", id(&artist))],
        )
        .await
        .ok();
    let filename = media["filename"].as_str().unwrap().to_string();
    assert!(filename.ends_with(".png"));
    assert_eq!(media["alt"], "Texte");
    assert!(api.object_exists(&filename).await);

    for (query, expected) in [
        (String::new(), true),
        ("?folder=expo".into(), true),
        ("?folder=autre".into(), false),
        (format!("?artist_id={}", id(&artist)), true),
        (format!("?artist_id={NO_ID}"), false),
        (format!("?folder=expo&artist_id={}", id(&artist)), true),
    ] {
        let list = api.admin("GET", &format!("/media{query}"), None).await.ok();
        assert_eq!(contains(&list, &media), expected, "{query}");
    }
    assert_eq!(api.admin("GET", "/media/folders", None).await.ok(), json!(["expo"]));

    let uri = format!("/media/{}", id(&media));
    let updated = api.admin("PUT", &uri, Some(json!({ "alt": "Autre" }))).await.ok();
    assert_eq!(updated["alt"], "Autre");
    assert_eq!(updated["credit"], "Moi");

    api.admin("DELETE", &uri, None).await.ok();
    assert!(!api.object_exists(&filename).await, "fichier reste dans le stockage");
    api.admin("DELETE", &uri, None).await.expect(StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn upload_limits(pool: PgPool) {
    let api = Api::new(pool).await;
    api.create_bucket().await;

    // Une photo de 5 Mo doit passer (limite par defaut d'Axum : 2 Mo).
    let media = api.upload(Some("grande.png"), &vec![0; 5 * 1024 * 1024], &[]).await.ok();
    api.admin("DELETE", &format!("/media/{}", id(&media)), None).await.ok();

    let too_big = api.upload(Some("enorme.png"), &vec![0; MAX_UPLOAD_BYTES + 1], &[]).await;
    assert!(too_big.status.is_client_error(), "{}", too_big.status);
    api.upload(None, b"", &[("alt", "x")]).await.expect(StatusCode::BAD_REQUEST);
    api.upload(Some("a.png"), b"x", &[("artist_id", "pas-un-uuid")])
        .await
        .expect(StatusCode::BAD_REQUEST);
}

#[sqlx::test]
async fn deleting_a_media_keeps_the_content_using_it(pool: PgPool) {
    let api = Api::new(pool).await;
    api.create_bucket().await;
    let media = api.upload(Some("p.png"), b"x", &[]).await.ok();
    let artist = api
        .admin("POST", "/artists", Some(json!({ "name": "A", "portrait_media_id": id(&media) })))
        .await
        .ok();
    api.admin("DELETE", &format!("/media/{}", id(&media)), None).await.ok();
    let read = api.admin("GET", &format!("/artists/{}", id(&artist)), None).await.ok();
    assert!(read["portrait"].is_null());
}

// ============ CONTACT ET WAITLIST ============

#[sqlx::test]
async fn contact_message_reaches_admin(pool: PgPool) {
    let api = Api::new(pool).await;
    let good = json!({ "name": "Ana", "email": "ana@example.com", "message": "Bonjour la galerie" });
    let message = api.public("POST", "/public/contact", Some(good.clone())).await.ok();
    assert_eq!(message["status"], "new");
    assert!(contains(&api.admin("GET", "/messages", None).await.ok(), &message));

    let uri = format!("/messages/{}/status", id(&message));
    for status in ["read", "archived", "new"] {
        let updated = api.admin("PUT", &uri, Some(json!({ "status": status }))).await.ok();
        assert_eq!(updated["status"], status);
    }
    api.admin("PUT", &uri, Some(json!({ "status": "nimporte" })))
        .await
        .expect(StatusCode::UNPROCESSABLE_ENTITY);

    for (key, value) in [("name", ""), ("email", "pas-un-email"), ("message", "court")] {
        let mut bad = good.clone();
        bad[key] = json!(value);
        api.public("POST", "/public/contact", Some(bad))
            .await
            .expect(StatusCode::UNPROCESSABLE_ENTITY);
    }
}

#[sqlx::test]
async fn waitlist_signup_and_export(pool: PgPool) {
    let api = Api::new(pool).await;
    let body = json!({ "email": "ana@example.com", "source": "site" });
    for _ in 0..2 {
        api.public("POST", "/public/waitlist", Some(body.clone())).await.ok();
    }
    api.public("POST", "/public/waitlist", Some(json!({ "email": "pas-un-email" })))
        .await
        .expect(StatusCode::UNPROCESSABLE_ENTITY);

    let list = api.admin("GET", "/waitlist", None).await.ok();
    assert_eq!(list.as_array().unwrap().len(), 1, "un doublon ne cree pas d'entree");

    let export = api.admin("GET", "/waitlist/export", None).await;
    assert_eq!(export.status, StatusCode::OK);
    assert_eq!(export.headers[header::CONTENT_TYPE], "text/csv");
    let csv = String::from_utf8(export.bytes).unwrap();
    assert!(csv.starts_with("email,source,created_at\nana@example.com,site,"), "{csv}");
}

// ============ LABOMATON ============

/// En-tete PNG : suffit pour lire les dimensions.
fn png(width: u32, height: u32) -> Vec<u8> {
    let mut data = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
    data.extend(width.to_be_bytes());
    data.extend(height.to_be_bytes());
    data.extend([8, 2, 0, 0, 0, 0, 0, 0, 0]);
    data
}

async fn open_lab(api: &Api) -> Value {
    handlers::lab::ensure_private_bucket(&api.state).await;
    let mut catalog = api.public("GET", "/public/lab/catalog", None).await.ok();
    assert_eq!(catalog["open"], false, "ferme par defaut");
    catalog["open"] = json!(true);
    api.admin("PUT", "/lab/catalog", Some(catalog)).await.ok()
}

async fn photo(api: &Api, width: u32, height: u32) -> Value {
    api.upload_to("/api/public/lab/photos", Some("vacances.png"), &png(width, height), &[])
        .await
        .ok()
}

fn order(photo: &Value) -> Value {
    json!({
        "name": "Zoé", "email": "zoe@example.com", "delivery": "pickup",
        "items": [
            { "photo_id": photo["id"], "format_id": "30x40", "landscape": true, "paper_id": "satin",
              "frame_id": null, "mat": false, "crop": { "x": 0, "y": 0, "w": 1, "h": 1 }, "quantity": 2 },
            { "photo_id": photo["id"], "format_id": "50x70", "landscape": false, "paper_id": "photo-rag",
              "frame_id": "accent-noir", "mat": true, "rotation": 90, "crop": { "x": 0.1, "y": 0, "w": 0.5, "h": 1 }, "quantity": 1 }
        ],
        // 2 x 15 + (8 + 42 + 40 x 0,48 + 15 + 18 x 2,8 = 134,6 -> 135)
        "total_cents": 16500
    })
}

#[sqlx::test]
async fn lab_order_from_photo_to_admin(pool: PgPool) {
    let api = Api::new(pool).await;
    open_lab(&api).await;
    let photo = photo(&api, 4000, 3000).await;
    assert_eq!((&photo["width"], &photo["height"]), (&json!(4000), &json!(3000)));

    let created = api.public("POST", "/public/lab/orders", Some(order(&photo))).await.ok();
    assert_eq!(created["total_cents"], 16500);
    assert_eq!(created["items"][0]["width_mm"], 400);
    assert_eq!(created["items"][1]["mat_mm"], 50);
    assert_eq!(created["items"][0]["rotation"], 0);
    assert_eq!(created["items"][1]["rotation"], 90);

    let tracking = format!("/public/lab/orders/{}", created["token"].as_str().unwrap());
    let tracked = api.public("GET", &tracking, None).await.ok();
    assert_eq!(tracked, created);
    for private in ["name", "email", "address", "phone", "id"] {
        assert!(tracked.get(private).is_none(), "{private} visible dans le suivi");
    }

    let listed = &api.admin("GET", "/lab/orders", None).await.ok()[0];
    assert_eq!(listed["email"], "zoe@example.com");
    let status = format!("/lab/orders/{}/status", id(listed));
    api.admin("PUT", &status, Some(json!({ "status": "inconnu" })))
        .await
        .expect(StatusCode::UNPROCESSABLE_ENTITY);
    api.admin("PUT", &status, Some(json!({ "status": "production" }))).await.ok();
    assert_eq!(api.public("GET", &tracking, None).await.ok()["status"], "production");

    let file = api.admin("GET", &format!("/lab/photos/{}", id(&photo)), None).await;
    assert_eq!(file.bytes, png(4000, 3000));
    assert_eq!(file.headers[header::CONTENT_TYPE], "image/png");
}

#[sqlx::test]
async fn lab_refuses_invalid_orders(pool: PgPool) {
    let api = Api::new(pool).await;
    open_lab(&api).await;
    let valid = order(&photo(&api, 4000, 3000).await);
    let small = photo(&api, 600, 400).await;
    let cases = [
        ("/total_cents", json!(1), StatusCode::CONFLICT),
        ("/items/0/format_id", json!("inconnu"), StatusCode::CONFLICT),
        ("/items/1/frame_id", json!("inconnu"), StatusCode::CONFLICT),
        ("/items/0/photo_id", json!(NO_ID), StatusCode::NOT_FOUND),
        ("/items/0/photo_id", small["id"].clone(), StatusCode::UNPROCESSABLE_ENTITY),
        ("/items/0/quantity", json!(0), StatusCode::UNPROCESSABLE_ENTITY),
        ("/items/0/quantity", json!(-3), StatusCode::UNPROCESSABLE_ENTITY),
        ("/items/1/rotation", json!(45), StatusCode::UNPROCESSABLE_ENTITY),
        ("/items/0/crop/w", json!(3), StatusCode::UNPROCESSABLE_ENTITY),
        ("/items", json!([]), StatusCode::UNPROCESSABLE_ENTITY),
        ("/email", json!("non"), StatusCode::UNPROCESSABLE_ENTITY),
        // Livraison sans adresse.
        ("/delivery", json!("shipping"), StatusCode::UNPROCESSABLE_ENTITY),
        ("/delivery", json!("drone"), StatusCode::UNPROCESSABLE_ENTITY),
    ];
    for (path, value, status) in cases {
        let mut body = valid.clone();
        *body.pointer_mut(path).unwrap() = value;
        let reply = api.public("POST", "/public/lab/orders", Some(body)).await;
        assert_eq!(reply.status, status, "{path}");
    }
    assert_eq!(api.admin("GET", "/lab/orders", None).await.ok(), json!([]));

    let mut shipped = valid;
    shipped["delivery"] = json!("shipping");
    shipped["address"] = json!("1 rue du Test");
    shipped["postal_code"] = json!("90000");
    shipped["city"] = json!("Belfort");
    shipped["total_cents"] = json!(16500 + 3900);
    api.public("POST", "/public/lab/orders", Some(shipped)).await.ok();
}

#[sqlx::test]
async fn lab_closed_or_bad_files_are_refused(pool: PgPool) {
    let api = Api::new(pool).await;
    let upload = |data: Vec<u8>| {
        let api = &api;
        async move { api.upload_to("/api/public/lab/photos", Some("a.png"), &data, &[]).await.status }
    };
    assert_eq!(upload(png(100, 100)).await, StatusCode::FORBIDDEN);
    let photo = json!({ "id": NO_ID });
    api.public("POST", "/public/lab/orders", Some(order(&photo)))
        .await
        .expect(StatusCode::FORBIDDEN);

    let mut catalog = open_lab(&api).await;
    assert_eq!(upload(b"<script>pas une image</script>".to_vec()).await, StatusCode::UNPROCESSABLE_ENTITY);

    let twin = catalog["papers"][0].clone();
    catalog["papers"].as_array_mut().unwrap().push(twin);
    api.admin("PUT", "/lab/catalog", Some(catalog))
        .await
        .expect(StatusCode::UNPROCESSABLE_ENTITY);
}

#[sqlx::test]
async fn lab_photos_are_private_and_cleaned_up(pool: PgPool) {
    let api = Api::new(pool).await;
    open_lab(&api).await;
    let ordered = photo(&api, 4000, 3000).await;
    let forgotten = photo(&api, 4000, 3000).await;
    api.public("POST", "/public/lab/orders", Some(order(&ordered))).await.ok();
    sqlx::query("UPDATE lab_photos SET created_at = NOW() - INTERVAL '8 days'")
        .execute(&api.state.db)
        .await
        .unwrap();
    let recent = photo(&api, 4000, 3000).await;

    assert_eq!(handlers::lab::delete_stale_photos(&api.state).await.unwrap(), 1);
    for (photo, status) in [
        (&ordered, StatusCode::OK),
        (&recent, StatusCode::OK),
        (&forgotten, StatusCode::NOT_FOUND),
    ] {
        let reply = api.admin("GET", &format!("/lab/photos/{}", id(photo)), None).await;
        assert_eq!(reply.status, status);
    }
}
