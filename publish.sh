#!/bin/sh
# Met le dossier site/ en ligne sur la branche gh-pages
set -e
cd "$(dirname "$0")"
touch site/.nojekyll
git add site && (git diff --cached --quiet || git commit -qm "Update the site")
git push -q origin main
git push -q -f origin "$(git subtree split -q --prefix site main):refs/heads/gh-pages"
