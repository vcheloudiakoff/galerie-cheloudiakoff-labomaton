-- Labomaton : catalogue (un seul document, edite dans l'admin), photos des clients, commandes.
-- Prix en centimes. PRIX DE TEST, a valider avant ouverture ("open": false = boutique fermee).
CREATE TABLE lab_catalog (
    id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO lab_catalog (data) VALUES ('{
  "open": false,
  "settings": {
    "print_fee_cents": 800,
    "frame_fee_cents": 1500,
    "mat_mm": 50,
    "mat_m2_cents": 4000,
    "shipping_print_cents": 1200,
    "shipping_framed_cents": 3900,
    "min_dpi": 100
  },
  "formats": [
    {"id": "20x30", "width_mm": 200, "height_mm": 300},
    {"id": "30x30", "width_mm": 300, "height_mm": 300},
    {"id": "30x40", "width_mm": 300, "height_mm": 400},
    {"id": "40x50", "width_mm": 400, "height_mm": 500},
    {"id": "40x60", "width_mm": 400, "height_mm": 600},
    {"id": "50x50", "width_mm": 500, "height_mm": 500},
    {"id": "50x70", "width_mm": 500, "height_mm": 700},
    {"id": "60x80", "width_mm": 600, "height_mm": 800},
    {"id": "60x90", "width_mm": 600, "height_mm": 900},
    {"id": "70x100", "width_mm": 700, "height_mm": 1000},
    {"id": "80x120", "width_mm": 800, "height_mm": 1200},
    {"id": "100x100", "width_mm": 1000, "height_mm": 1000},
    {"id": "100x150", "width_mm": 1000, "height_mm": 1500}
  ],
  "papers": [
    {"id": "satin", "name": "Photo satiné 260 g", "description": "Le papier photo classique, couleurs vives.", "finish": "satin", "price_m2_cents": 6000},
    {"id": "photo-rag", "name": "Hahnemühle Photo Rag 308 g", "description": "Coton mat et velouté, sans reflet. Idéal pour le noir et blanc et les tons doux.", "finish": "mat", "price_m2_cents": 12000},
    {"id": "platine", "name": "Canson Platine Fibre Rag 310 g", "description": "Coton satiné, dans l''esprit des tirages argentiques.", "finish": "satin", "price_m2_cents": 13000},
    {"id": "baryta", "name": "Hahnemühle Photo Rag Baryta 315 g", "description": "Coton brillant, noirs profonds et fort contraste.", "finish": "brillant", "price_m2_cents": 14000}
  ],
  "frames": [
    {"id": "accent-noir", "name": "Nielsen Accent, alu noir", "material": "metal", "color": "#1b1b1d", "width_mm": 7.8, "price_m_cents": 1800},
    {"id": "accent-argent", "name": "Nielsen Accent, alu argent mat", "material": "metal", "color": "#b9babc", "width_mm": 7.8, "price_m_cents": 1800},
    {"id": "c2-noir", "name": "Nielsen C2, alu noir mat", "material": "metal", "color": "#222224", "width_mm": 10, "price_m_cents": 2200},
    {"id": "scandic-chene", "name": "Nielsen Scandic, chêne", "material": "wood", "color": "#c19a6b", "width_mm": 15, "price_m_cents": 2600},
    {"id": "apollon-naturel", "name": "Nielsen Apollon, bois naturel", "material": "wood", "color": "#dcbf94", "width_mm": 20, "price_m_cents": 2400},
    {"id": "apollon-blanc", "name": "Nielsen Apollon, bois blanc", "material": "wood", "color": "#f1efea", "width_mm": 20, "price_m_cents": 2400},
    {"id": "apollon-noir", "name": "Nielsen Apollon, bois noir", "material": "wood", "color": "#262321", "width_mm": 20, "price_m_cents": 2400}
  ]
}');

CREATE TABLE lab_photos (
    id UUID PRIMARY KEY,
    filename TEXT NOT NULL,
    content_type TEXT NOT NULL,
    width INT NOT NULL,
    height INT NOT NULL,
    -- Les photos jamais commandees sont effacees au bout de 7 jours.
    ordered BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE lab_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    number SERIAL UNIQUE,
    -- Lien de suivi du client, impossible a deviner.
    token UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT,
    delivery TEXT NOT NULL CHECK (delivery IN ('pickup', 'shipping')),
    address TEXT,
    postal_code TEXT,
    city TEXT,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'new'
        CHECK (status IN ('new', 'confirmed', 'production', 'ready', 'done', 'cancelled')),
    -- Noms et prix figes au moment de la commande.
    items JSONB NOT NULL,
    items_cents INT NOT NULL,
    shipping_cents INT NOT NULL,
    total_cents INT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
