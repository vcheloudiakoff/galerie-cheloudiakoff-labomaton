#!/usr/bin/env python3
"""Importe le contenu de l'ancien site (cheloudiakoff.com, Squarespace) via l'API admin.

    python3 scripts/import_ancien_site.py

Le backend doit tourner. Relancable sans doublon : ce qui existe deja est laisse tel quel.
Identifiants lus dans backend/.env (ADMIN_EMAIL / ADMIN_PASSWORD) ou l'environnement.
Les images sont recadrees de leurs marges vides et converties en JPEG (2000 px max).
Dependance : Pillow.
"""
import html, io, json, os, pathlib, re, sys, unicodedata, urllib.error, urllib.parse, urllib.request, uuid
from PIL import Image, ImageChops, ImageOps

SITE = "https://www.cheloudiakoff.com"
API = os.environ.get("API_URL", "http://127.0.0.1:3000/api")
FOLDER = "ancien-site"

# Une oeuvre : (n° de l'image dans la page, titre, champs connus). Rien n'est invente :
# sans information sur l'ancien site, le titre est "Sans titre N".
def untitled(*numbers):
    return [(n, f"Sans titre {i}", {}) for i, n in enumerate(numbers, 1)]

VELIN = "Impression jet d'encre pigmentaire sur papier Vélin 310 g"
video = lambda label, vid: f"[{label}](https://www.youtube.com/watch?v={vid})"

# page, nom, portrait (n° d'image), bio, oeuvres
ARTISTS = [
    ("saype", "Saype", 1, video("Vidéo : Saype, graffeur des champs (ARTE)", "q7_9-XR27vI"), untitled(1, 2, 3, 4) + [
        (6, "Beyond Walls – Ouagadougou", {}),
        (7, "Beyond Walls – Ouagadougou 2", {}),
        (8, "Beyond Walls – Andorre", {}),
        (9, "Beyond Walls – Paris", {}),
    ]),
    ("franois-tourneur", "François Tourneur", 1, None, untitled(1, 2, 3)),
    ("nove", "Nove", 1, None, untitled(1, 2, 3)),
    ("jacques-verdier", "Jacques Verdier", 1, None, untitled(*range(1, 11))),
    ("poes", "Poes", 1, None, [
        (2, "Papillon", {"year": 2024, "dimensions": "75 x 120 cm"}),
        (3, "Fébrile", {"year": 2025, "dimensions": "150 x 100 cm"}),
        (4, "L'escargot", {"year": 2024, "dimensions": "150 x 100 cm"}),
        (6, "Œuf chapeau", {"year": 2024, "dimensions": "100 x 150 cm"}),
        (10, "La fuite", {"dimensions": "100 x 150 cm"}),
    ] + untitled(1, 5, 7, 8, 9)),
    ("sven", "Sven", 6, None, untitled(2, 3, 4, 5, 7, 8)),
    ("ibili", "Fernand", 1, None, untitled(1, 2, 3)),
    ("portraitistes-americains", "Jober", 1, None, [
        (1, "Ubara-Tutu, le roi bruyant", {"medium": "Acrylique sur toile de lin", "dimensions": "130 x 110 cm"}),
        (2, "Igigs", {"medium": "Acrylique sur toile de lin", "dimensions": "116 x 81 cm"}),
        (3, "Huluppu", {}),
    ]),
    ("emmanuelle-renard", "Emmanuelle Renard", 1,
     video("Vidéo : exposition 2019, « Humeur Vagabonde »", "mogxIhxM71U"),
     [(3, "Printemps dedans", {"year": 2020, "medium": "Huile sur toile", "dimensions": "150 x 150 cm"})]
     + untitled(1, 2, 4)),
    ("les-legumes-brine-1", "Christophe Bohème", 1, None, [
        (2, "Forêt 2015 (6)", {"year": 2015}), (3, "Forêt 2015 (9)", {"year": 2015}),
        (4, "Forêt 2016 (8)", {"year": 2016}), (5, "Forêt 2016 (7)", {"year": 2016}),
    ] + untitled(1)),
    ("death-by-xoko", "Kalie", 1, None, [
        (2, "Odyssée 04", {"dimensions": "Ø 100 cm"}), (3, "Odyssée 06", {"dimensions": "Ø 150 cm"}),
        (4, "Odyssée 11", {"dimensions": "Ø 40 cm"}), (5, "Odyssée 14", {"dimensions": "Ø 50 cm"}),
    ]),
    ("florent-wong", "Florent Wong", 1, None, untitled(1, 2, 3, 4)),
    ("joseph-bey", "Joseph Bey", 1, None, untitled(1, 2, 4, 5) + [(3, "Vue d'exposition", {})]),
    ("anne-bothuon", "Anne Bothuon", 3, video("Vidéo : Motus et bouche cousue", "GyJIrSmdNLc"),
     untitled(2, 3, 4, 5, 6, 7, 8)),
    ("quentin-guichard", "Quentin Guichard", 1, None, untitled(1) + [
        (2, "Vue d'exposition 1", {}), (3, "Vue d'exposition 2", {}), (4, "Vue d'exposition 3", {})]),
    ("nicolas-favre", "Nicolas Favre", 1, None, untitled(1)),
    ("sabine-maitre", "Sabine Maitre", 1, None, untitled(1, 2)),
]
CREDITS = {("joseph-bey", 3): "Alex Flores"}

ten, twenty = "10 ex. numérotés et signés", "20 ex. numérotés et signés"
UNIQUE = {"medium": "Impression jet d'encre pigmentaire", "dimensions": "100 x 70 cm",
          "edition_size": "Exemplaire unique, numéroté et signé"}
EDITIONS = [  # n° d'image, artiste, titre, champs
    (1, "FenX", "Édition FenX 1", UNIQUE),
    (2, "FenX", "Édition FenX 2", UNIQUE),
    (3, "Fernand", "Édition Fernand", {"medium": VELIN, "edition_size": ten}),
    (4, "Poes", "Édition Poes 1", {"medium": VELIN, "edition_size": twenty}),
    (5, "Poes", "Édition Poes 2", {"medium": VELIN, "edition_size": twenty}),
    (6, "Poes", "Édition Poes 3", {"medium": VELIN, "edition_size": twenty + " – épuisé"}),
    (7, "Jacques Verdier", "Édition Jacques Verdier 1", {"medium": VELIN, "edition_size": ten}),
    (8, "Jacques Verdier", "Édition Jacques Verdier 2", {"medium": VELIN, "edition_size": ten}),
    (9, "Sven", "Édition Sven", {"medium": VELIN, "edition_size": ten}),
    (10, "Emmanuelle Renard", "Édition Emmanuelle Renard", {"medium": VELIN, "edition_size": ten}),
    (11, "Jober", "Édition Jober 1", {"medium": VELIN, "edition_size": ten}),
    (12, "Jober", "Édition Jober 2", {"medium": VELIN, "edition_size": ten}),
]
# Cites sur l'accueil sans page ni image : crees en brouillon.
NAMES_ONLY = ["Pierre-Marie Brisson", "Phill Billen", "Agnès Descamps", "Eric Ullrich"]
# Images sans oeuvre associee, gardees dans la mediatheque : page, n°, alt
LIBRARY = [("la-galerie", 1, "La galerie"), ("a-propos", 1, "L'espace d'exposition"),
           ("home", 2, "La galerie, façade et exposition"),
           ("saype", 5, "Vignette vidéo Saype"), ("emmanuelle-renard", 5, "Vignette vidéo Emmanuelle Renard"),
           ("anne-bothuon", 1, "Vignette vidéo Anne Bothuon")]

FACADE = (0, 0, 830, 1050)


def env(key):
    if key in os.environ:
        return os.environ[key]
    text = (pathlib.Path(__file__).parent.parent / "backend/.env").read_text()
    return re.search(rf"^{key}=(.*)$", text, re.M)[1].strip().strip("\"'")


token = None
def api(method, path, body=None, content_type="application/json"):
    headers = {"Content-Type": content_type}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = body if isinstance(body, bytes) else json.dumps(body).encode() if body is not None else None
    request = urllib.request.Request(API + path, data, headers, method=method)
    try:
        return json.load(urllib.request.urlopen(request, timeout=60))
    except urllib.error.HTTPError as e:
        sys.exit(f"{method} {path} : {e.code} {e.read().decode()}")


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "import-galerie/1.0", "Accept": "image/png,image/jpeg,*/*"})
    return urllib.request.urlopen(request, timeout=60).read()


pages = {}
def image_url(page, number):
    if page not in pages:
        urls = []
        for tag in re.findall(r"<img[^>]*>", fetch(f"{SITE}/{page}").decode()):
            m = re.search(r'data-src="([^"]+)"', tag) or re.search(r'\ssrc="([^"]+)"', tag)
            if m and "/content/v1/" in m[1]:
                urls.append(html.unescape(m[1]).split("?")[0])
        pages[page] = list(dict.fromkeys(urls))
    return pages[page][number - 1]


def prepare(data, crop=None):
    image = ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert("RGBA")
    image = image.crop(crop) if crop else image
    box = image.getchannel("A").getbbox()  # marges transparentes
    image = image.crop(box) if box else image
    flat = Image.new("RGB", image.size, "white")
    flat.paste(image, mask=image.getchannel("A"))
    # Marges blanches unies ajoutees par l'ancien gabarit 2500x1667.
    diff = ImageChops.difference(flat, Image.new("RGB", flat.size, "white")).convert("L").point(lambda v: 255 * (v > 8))
    flat = flat.crop(diff.getbbox() or (0, 0, *flat.size))
    flat.thumbnail((2000, 2000))
    out = io.BytesIO()
    flat.save(out, "JPEG", quality=88, optimize=True, progressive=True)
    return out.getvalue()


uploaded = {}
def upload(page, number, alt, artist_id=None, crop=None):
    key = f"{page}-{number}" + ("-crop" if crop else "")
    if key in uploaded:
        return uploaded[key]
    boundary = uuid.uuid4().hex
    fields = {"alt": alt, "folder": FOLDER, "artist_id": artist_id, "credit": CREDITS.get((page, number))}
    body = b"".join(
        f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
        for k, v in fields.items() if v)
    body += (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{key}.jpg"\r\n'
             "Content-Type: image/jpeg\r\n\r\n").encode()
    body += prepare(fetch(image_url(page, number) + "?format=2500w"), crop) + f"\r\n--{boundary}--\r\n".encode()
    uploaded[key] = api("POST", "/admin/media", body, f"multipart/form-data; boundary={boundary}")["id"]
    return uploaded[key]


def norm(text):
    return unicodedata.normalize("NFC", text).casefold()


def main():
    global token
    token = api("POST", "/auth/login", {"email": env("ADMIN_EMAIL"), "password": env("ADMIN_PASSWORD")})["token"]
    everything = "?per_page=500"
    artists = {norm(a["name"]): a for a in api("GET", "/admin/artists" + everything)}
    existing = {kind: {(i["artist_id"], norm(i["title"])) for i in api("GET", f"/admin/{kind}{everything}")}
                for kind in ("artworks", "editions")}
    count = dict(artistes=0, oeuvres=0, editions=0)

    def artist(name, **fields):
        if norm(name) not in artists:
            artists[norm(name)] = api("POST", "/admin/artists", {"name": name, **fields})
            count["artistes"] += 1
        return artists[norm(name)]

    def item(kind, label, owner, title, page, number, fields):
        if (owner["id"], norm(title)) in existing[kind]:
            return
        media = upload(page, number, f"{owner['name']} – {title}", owner["id"])
        api("POST", f"/admin/{kind}", {"artist_id": owner["id"], "title": title, "media_ids": [media],
                                       "published": True, **fields})
        existing[kind].add((owner["id"], norm(title)))
        count[label] += 1

    # Ordre inverse : l'accueil met en avant les derniers publies, donc les premiers de l'ancien site.
    for page, name, portrait, bio, works in reversed(ARTISTS):
        owner = artist(name, bio_md=bio, published=True)
        for number, title, fields in works:
            item("artworks", "oeuvres", owner, title, page, number, fields)
        if not owner["portrait_media_id"]:
            media = upload(page, portrait, name, owner["id"])
            api("PUT", f"/admin/artists/{owner['id']}", {"portrait_media_id": media})
        print("✓", name)

    for number, name, title, fields in EDITIONS:
        owner = artist(name, published=True)
        item("editions", "editions", owner, title, "ditions-1", number, fields)
        if name == "FenX" and not owner["portrait_media_id"]:
            media = upload("ditions-1", number, name, owner["id"])
            api("PUT", f"/admin/artists/{owner['id']}", {"portrait_media_id": media})
            owner["portrait_media_id"] = media
    for name in NAMES_ONLY:
        artist(name, published=False)

    title = "Nove – Memento Mori"
    if not any(norm(e["title"]) == norm(title) for e in api("GET", "/admin/events" + everything)):
        nove = artists["nove"]
        api("POST", "/admin/events", {
            "title": title, "start_at": "2026-11-21T10:00:00+01:00", "end_at": "2026-12-18T18:00:00+01:00",
            "location": "Galerie Cheloudiakoff, 1 bis rue des Capucins, 90000 Belfort",
            "description_md": "Exposition du samedi 21 novembre au vendredi 18 décembre 2026.",
            "hero_media_id": upload("home", 1, title, nove["id"]), "artist_ids": [nove["id"]], "published": True})

    # Accueil : la facade de nuit, moitie gauche du montage de l'ancien accueil.
    if not api("GET", "/admin/pages/accueil")["hero_media_id"]:
        media = upload("home", 2, "La galerie de nuit", crop=FACADE)
        api("PUT", "/admin/pages/accueil", {"hero_media_id": media})

    known = {m["alt"] for m in api("GET", f"/admin/media?folder={FOLDER}&per_page=500")}
    for page, number, alt in LIBRARY:
        if alt not in known:
            upload(page, number, alt)
    print("Ajoutés :", count)


if __name__ == "__main__":
    main()
