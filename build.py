"""src/index.html -> site/index.html. Usage : python build.py"""
import pathlib, re
R = pathlib.Path(__file__).parent
s = (R / "src/index.html").read_text("utf-8")
(R / "site/index.html").write_text(s, "utf-8", newline="\n")
# Aperçu privé, seulement si le dossier local archive/ existe
head, old = R / "archive/preview-head.html", R / "archive/index-v1.html"
if head.exists() and old.exists():
    hot = re.search(r'<script type="module">.*?</script>', old.read_text("utf-8"), re.S)[0]
    (R / "preview").mkdir(exist_ok=True)
    s = s.replace("</title>\n", "</title>\n" + head.read_text("utf-8"), 1).replace("</body>", hot + "\n</body>")
    (R / "preview/index.html").write_text(s, "utf-8", newline="\n")
