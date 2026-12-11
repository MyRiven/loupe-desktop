# Releasing Loupe desktop

## Once: accounts and secrets

| What | Where it goes |
|---|---|
| Apple Developer Program: team RIVEN SARL, account holder `admin@riven.ch` (not the personal Apple ID, whose teams are Inovae and LOUIFOURTEEN) | — |
| **Developer ID Application** certificate, exported as .p12 | secrets `MAC_CSC_LINK` (base64 of the .p12), `MAC_CSC_KEY_PASSWORD` |
| App Store Connect API key (role Developer), for notarization | secrets `APPLE_API_KEY_P8` (the .p8 text), `APPLE_API_KEY_ID`, `APPLE_API_ISSUER` |
| Windows code signing: **Azure Artifact Signing** (formerly Trusted Signing); Switzerland is eligible since 2026 | secrets `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`; variables `AZURE_TRUSTED_SIGNING_ENDPOINT`, `_ACCOUNT`, `_PROFILE` |
| ...otherwise an OV certificate as a .pfx | secrets `WIN_CSC_LINK` (base64 of the .pfx), `WIN_CSC_KEY_PASSWORD` |
| Rustrak project `loupe-desktop` (errors.riven.sh, id 20) | variable `LOUPE_DESKTOP_SENTRY_DSN`, set on 10 December 2026 |

`scripts/release-secrets.sh csr` makes the private key and the certificate request in
`~/LoupeSigning`; `scripts/release-secrets.sh mac` turns Apple's .cer into the .p12 and sets the
five macOS secrets with `gh`, so no value passes through anyone else. Keep the .p12 and its
password in a password manager: Apple never returns the private key.

A certificate held on a cloud HSM (SSL.com eSigner, DigiCert KeyLocker, Certum) cannot be a
.pfx: it needs a custom `win.signtoolOptions.sign` script in `electron-builder.config.cjs`.

The repository must be public: electron-updater reads the releases without a token.
It is: `MyRiven/loupe-desktop`, created on 10 December 2026.

## Each release

1. Bump `version` in `package.json` (`0.2.0`), commit, then tag it: `git tag v0.2.0`.
2. Push the commit and the tag (with Matthieu's go-ahead). `release.yml` first creates the
   tag's **draft** release (one job, so the two builds never make a draft each), then builds on
   macOS and Windows, signs, notarizes and uploads to it:
   `Loupe-mac.dmg`, `Loupe-mac.zip`, `Loupe-Setup.exe`, `latest-mac.yml`, `latest.yml`, blockmaps.
   Without Windows signing secrets the Windows job builds nothing (a warning, no unsigned
   installer), unless the repository variable `WINDOWS_ALLOW_UNSIGNED` is `true`: then it ships
   an unsigned installer, which SmartScreen warns about. Without the macOS secrets the macOS
   job fails. Once Azure signing is set up, delete `WINDOWS_ALLOW_UNSIGNED`.
3. Install the draft's files on a Mac and a Windows PC and check them (see `docs/test-plan.md`).
4. Publish the draft. From then on:
   - installed staff apps download it within 6 hours and offer to restart;
   - kiosks install it at their nightly restart;
   - `https://github.com/MyRiven/loupe-desktop/releases/latest/download/Loupe-mac.dmg` and
     `.../Loupe-Setup.exe` (linked from loupe.ch/desktop-app) serve it.

A bad release: publish a new version with the fix. Never delete a published release that apps
already downloaded; mark it as a pre-release only if no app has taken it yet.

## Local builds

```bash
corepack pnpm pack    # unsigned app folder in release/, quick check
corepack pnpm dist    # unsigned installers for this machine's platform
```

An unsigned Mac app opens only with a right-click › Open; an unsigned Windows installer shows
SmartScreen's warning.
