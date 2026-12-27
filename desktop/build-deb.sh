#!/bin/sh
# Builds dist/starkstudy_<version>_all.deb from the web build in dist/web.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
[ -f dist/web/index.html ] || npx expo export -p web --output-dir dist/web

root=$(mktemp -d)
trap 'rm -rf "$root"' EXIT
chmod 755 "$root"
install -Dm755 desktop/starkstudy.py "$root/usr/bin/starkstudy"
install -Dm644 desktop/starkstudy-lock@.service -t "$root/usr/lib/systemd/system"
install -Dm644 desktop/starkstudy-lock.pam "$root/etc/pam.d/starkstudy-lock"
install -Dm644 desktop/50-starkstudy.rules -t "$root/usr/share/polkit-1/rules.d"
install -Dm644 desktop/starkstudy.desktop -t "$root/usr/share/applications"
install -Dm644 assets/images/icon.png "$root/usr/share/pixmaps/starkstudy.png"
mkdir -p "$root/usr/share/starkstudy" "$root/DEBIAN"
cp -r dist/web "$root/usr/share/starkstudy/web"
chmod -R u=rwX,go=rX "$root/usr/share/starkstudy"

cat > "$root/DEBIAN/control" <<EOF
Package: starkstudy
Version: $version
Architecture: all
Maintainer: StarkStudy <noreply@github.com>
Depends: cage, kbd, python3-gi, gir1.2-gtk-3.0, gir1.2-webkit2-4.1, polkitd, libpam-systemd
Section: education
Priority: optional
Description: Flashcards with a locked study session
 Spaced-repetition flashcards, and a timed mode that locks the computer to them.
EOF
echo /etc/pam.d/starkstudy-lock > "$root/DEBIAN/conffiles"
printf '#!/bin/sh\nset -e\nsystemctl daemon-reload || true\n' > "$root/DEBIAN/postinst"
cp "$root/DEBIAN/postinst" "$root/DEBIAN/postrm"
chmod 755 "$root/DEBIAN/postinst" "$root/DEBIAN/postrm"
dpkg-deb --build --root-owner-group "$root" "dist/starkstudy_${version}_all.deb"
