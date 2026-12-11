#!/usr/bin/env bash
# Signing secrets for the release workflow, set from this Mac without the values passing
# through anyone else. Two steps:
#
#   scripts/release-secrets.sh csr      -> private key + certificate request to upload at Apple
#   scripts/release-secrets.sh mac      -> .p12 from Apple's .cer, then the five macOS secrets
#
# Files live in ~/LoupeSigning (mode 700). Keep developer-id.p12 and its password somewhere
# safe (password manager): Apple will not give the private key back.
set -euo pipefail

REPO="MyRiven/loupe-desktop"
DIR="$HOME/LoupeSigning"
OPENSSL=/usr/bin/openssl # LibreSSL: writes a .p12 that `security import` reads on the runner
mkdir -p "$DIR" && chmod 700 "$DIR"

case "${1:-}" in
  csr)
    if [[ -f "$DIR/developer-id.key" ]]; then
      echo "$DIR/developer-id.key already exists; not overwriting it." >&2
      exit 1
    fi
    (umask 077 && "$OPENSSL" genrsa -out "$DIR/developer-id.key" 2048 2>/dev/null)
    "$OPENSSL" req -new -key "$DIR/developer-id.key" -out "$DIR/developer-id.csr" \
      -subj "/emailAddress=admin@riven.ch/CN=Riven SARL/C=CH"
    echo "Certificate request: $DIR/developer-id.csr"
    echo "Upload it at developer.apple.com > Certificates > + > Developer ID Application (G2 Sub-CA),"
    echo "download the .cer, then run: scripts/release-secrets.sh mac"
    ;;

  mac)
    read -r -p "Path to the downloaded Developer ID .cer: " cer
    read -r -p "Path to the App Store Connect key AuthKey_XXXX.p8: " p8
    read -r -p "Key ID (10 characters, next to the key in App Store Connect): " key_id
    read -r -p "Issuer ID (UUID above the keys list): " issuer
    read -r -s -p "Choose a password for the .p12: " password && echo

    # Apple's .cer is DER; the chain needs the Developer ID G2 intermediate.
    "$OPENSSL" x509 -inform DER -in "$cer" -out "$DIR/developer-id.pem"
    curl -fsSL https://www.apple.com/certificateauthority/DeveloperIDG2CA.cer \
      | "$OPENSSL" x509 -inform DER -out "$DIR/developer-id-g2-ca.pem"
    (umask 077 && "$OPENSSL" pkcs12 -export \
      -inkey "$DIR/developer-id.key" -in "$DIR/developer-id.pem" \
      -certfile "$DIR/developer-id-g2-ca.pem" -name "Developer ID Application: Riven SARL" \
      -passout fd:3 -out "$DIR/developer-id.p12" 3<<<"$password")

    base64 -i "$DIR/developer-id.p12" | gh secret set MAC_CSC_LINK --repo "$REPO"
    printf '%s' "$password" | gh secret set MAC_CSC_KEY_PASSWORD --repo "$REPO"
    gh secret set APPLE_API_KEY_P8 --repo "$REPO" < "$p8"
    printf '%s' "$key_id" | gh secret set APPLE_API_KEY_ID --repo "$REPO"
    printf '%s' "$issuer" | gh secret set APPLE_API_ISSUER --repo "$REPO"
    unset password
    echo "Done. Secrets now set on $REPO:"
    gh secret list --repo "$REPO"
    ;;

  *)
    echo "usage: $0 csr | mac" >&2
    exit 2
    ;;
esac
