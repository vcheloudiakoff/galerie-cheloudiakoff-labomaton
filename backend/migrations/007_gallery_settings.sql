-- Coordonnees et horaires affiches sur le site (un seul document, edite dans Admin > Reglages).
CREATE TABLE gallery_settings (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO gallery_settings (data) VALUES ('{
  "street": "1 bis rue des Capucins",
  "city": "90000 Belfort",
  "email": "cheloudiakoff@gmail.com",
  "phone": "+33 (0)3 84 22 64 16",
  "days": "Jeudi, vendredi, samedi",
  "hours": "10h – 12h et 14h – 18h",
  "appointment": "et sur rendez-vous",
  "instagram": "https://www.instagram.com/cheloudiakoff/",
  "facebook": "https://www.facebook.com/Galerie-Cheloudiakoff-198761606835402"
}');
