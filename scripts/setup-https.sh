#!/usr/bin/env bash
# Generate locally-trusted TLS certificates for https://localhost:3000.
#
# Uses mkcert (https://github.com/FiloSottile/mkcert). mkcert creates a local
# CA, installs it into the system trust store, and signs a leaf cert for
# localhost. The certs land in .cert/ which is git-ignored.
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v mkcert >/dev/null 2>&1; then
  echo "mkcert is not installed." >&2
  echo "Arch/Omarchy:    sudo pacman -S mkcert" >&2
  echo "Fedora/Bazzite:  sudo dnf install mkcert   (or: sudo rpm-ostree install mkcert)" >&2
  echo "Debian/Ubuntu:   sudo apt install mkcert" >&2
  echo "macOS:           brew install mkcert" >&2
  exit 1
fi

mkdir -p .cert
mkcert -install
mkcert -key-file .cert/localhost-key.pem -cert-file .cert/localhost.pem localhost 127.0.0.1 ::1

echo
echo "Certificates written to .cert/:"
ls -l .cert
echo
echo "Now run:  npm run dev    (then open https://localhost:3000)"
