-- Texte et image de la page d'accueil, modifiables dans l'admin (Pages)
INSERT INTO pages (key, title, body_md) VALUES
('accueil', 'Accueil', 'Art contemporain à Belfort depuis 1989')
ON CONFLICT (key) DO NOTHING;
