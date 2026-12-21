# Dar Vision

Site de Dar Vision, Construction Engineering, en français et en arabe, avec une visite 3D de la villa A-01.

En ligne : https://mahamatkher.github.io/dar-vision/

- `src/index.html` : page à modifier. Coordonnées : `SITE`, en haut du script. Équipe et avis : `TEAM` et `REVIEWS`.
- `src/villa.js` : scène 3D. Compiler : dans `tools/`, une fois `npm i three@0.170.0 esbuild`, puis `node tools/build-villa.mjs`.
- `site/` : site final. `python build.py` écrit `site/index.html`.
- `sh publish.sh` : met `site/` en ligne (branche `gh-pages`).
- La 3D demande un serveur web, par exemple `python -m http.server -d site`.
- Retirer `noindex` dans `src/index.html` quand le site doit apparaître dans Google.

© 2026 Dar Vision. Tous droits réservés. La 3D utilise three.js (licence MIT).
