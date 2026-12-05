import os
import re
import base64

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
STANDALONE_DIR = os.path.join(BASE_DIR, "standalone")


def read_text(rel_path: str) -> str:
    with open(os.path.join(FRONTEND_DIR, rel_path), "r", encoding="utf-8") as f:
        return f.read()


def read_data_uri(rel_path: str, mime: str) -> str:
    full_path = os.path.join(FRONTEND_DIR, rel_path)
    if not os.path.exists(full_path):
        return ""
    with open(full_path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("utf-8")
    return f"data:{mime};base64,{b64}"


html = read_text("index.html")

# Inline NightRaven tokens CSS + KORVUS styles CSS safely (no regex backslash expansion)
nr_css = read_text("css/nightraven.css")
styles_css = read_text("css/styles.css")
combined_css = f"<style>\n{nr_css}\n\n{styles_css}\n</style>"

html = html.replace('<link rel="stylesheet" href="css/nightraven.css">', "")
html = re.sub(
    r'<link rel="stylesheet" href="css/styles\.css">',
    lambda _: combined_css,
    html,
)

# Inline brand SVGs & icons as data URIs
replacements = {
    'href="assets/favicon.svg"': f'href="{read_data_uri("assets/favicon.svg", "image/svg+xml")}"',
    'src="assets/korvus-mark.svg"': f'src="{read_data_uri("assets/korvus-mark.svg", "image/svg+xml")}"',
    'src="assets/brand/nightraven-mark.svg"': f'src="{read_data_uri("assets/brand/nightraven-mark.svg", "image/svg+xml")}"',
    'src="assets/brand/logo.svg"': f'src="{read_data_uri("assets/brand/logo.svg", "image/svg+xml")}"',
    'href="assets/icon-192.png"': f'href="{read_data_uri("assets/icon-192.png", "image/png")}"',
    'href="assets/apple-touch-icon.png"': f'href="{read_data_uri("assets/apple-touch-icon.png", "image/png")}"',
    'href="assets/apple-touch-icon-precomposed.png"': f'href="{read_data_uri("assets/apple-touch-icon-precomposed.png", "image/png")}"',
    'href="assets/favicon.ico"': f'href="{read_data_uri("assets/icon-192.png", "image/png")}"',
}
for target, rep in replacements.items():
    if '""' not in rep:
        html = html.replace(target, rep)

# Inline modular JS scripts in exact load order
js_files = [
    "js/icons.js",
    "js/muscle_map.js",
    "js/exercises_data.js",
    "js/storage.js",
    "js/analytics.js",
    "js/share_card.js",
    "js/workout.js",
    "js/routines.js",
    "js/history.js",
    "js/guide.js",
    "js/app.js",
]

bundled_js_parts = [read_text(path) for path in js_files]
bundled_script_tag = "<script>\n" + "\n\n".join(bundled_js_parts) + "\n</script>"

script_block_pattern = (
    r'<script src="js/icons\.js"></script>\s*'
    r'<script src="js/muscle_map\.js"></script>\s*'
    r'<script src="js/exercises_data\.js"></script>\s*'
    r'<script src="js/storage\.js"></script>\s*'
    r'<script src="js/analytics\.js"></script>\s*'
    r'<script src="js/share_card\.js"></script>\s*'
    r'<script src="js/workout\.js"></script>\s*'
    r'<script src="js/routines\.js"></script>\s*'
    r'<script src="js/history\.js"></script>\s*'
    r'<script src="js/guide\.js"></script>\s*'
    r'<script src="js/app\.js"></script>'
)

if not re.search(script_block_pattern, html):
    raise RuntimeError("No se encontró el bloque de scripts esperado en frontend/index.html")

html = re.sub(script_block_pattern, lambda _: bundled_script_tag, html)

out_file = os.path.join(STANDALONE_DIR, "korvus_standalone.html")
with open(out_file, "w", encoding="utf-8") as f:
    f.write(html)

print(f"✅ Generado archivo portátil único: {out_file}")
