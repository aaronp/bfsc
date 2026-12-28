#!/usr/bin/env bash
# Installs the bfsc command:  curl -fsSL https://aaronp.github.io/bfsc/install.sh | bash
#   BFSC_VERSION=0.1.0     that version instead of the latest
#   BFSC_INSTALL_DIR=dir   there instead of ~/.local/bin
# It downloads one archive from the GitHub release, checks its checksum, and writes one file. No sudo, and it changes no
# other file. To uninstall, delete that file.
set -euo pipefail

main() {
  local target work base dir url
  case "$(uname -s) $(uname -m)" in
    'Darwin arm64') target=darwin-arm64 ;;
    'Darwin x86_64') target=darwin-x64 ;;
    'Linux x86_64') target=linux-x64 ;;
    'Linux aarch64' | 'Linux arm64') target=linux-arm64 ;;
    *) fail "there is no bfsc for $(uname -s) $(uname -m). With Node: npx @pritzlaff/bfsc" ;;
  esac
  # an Intel shell on an Apple Silicon Mac
  if [ $target = darwin-x64 ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || true)" = 1 ]; then target=darwin-arm64; fi
  url=${BFSC_RELEASES:-https://github.com/aaronp/bfsc/releases}
  if [ -n "${BFSC_VERSION:-}" ]; then base=$url/download/v${BFSC_VERSION#v}; else base=$url/latest/download; fi
  dir=${BFSC_INSTALL_DIR:-$HOME/.local/bin}
  work=$(mktemp -d "${TMPDIR:-/tmp}/bfsc.XXXXXX")
  # shellcheck disable=SC2064
  trap "rm -r '$work'" EXIT

  curl -fsSL --retry 3 -o "$work/bfsc.tar.gz" "$base/bfsc-$target.tar.gz" || fail "couldn't download $base/bfsc-$target.tar.gz"
  curl -fsSL --retry 3 -o "$work/SHA256SUMS" "$base/SHA256SUMS" || fail "couldn't download $base/SHA256SUMS"
  local want have
  want=$(awk -v f="bfsc-$target.tar.gz" '$2 == f { print $1 }' "$work/SHA256SUMS")
  have=$(if command -v sha256sum >/dev/null; then sha256sum "$work/bfsc.tar.gz"; else shasum -a 256 "$work/bfsc.tar.gz"; fi | cut -d' ' -f1)
  [ -n "$want" ] && [ "$want" = "$have" ] || fail "the download's checksum is wrong: nothing was installed"

  tar -xzf "$work/bfsc.tar.gz" -C "$work" bfsc
  "$work/bfsc" --version >/dev/null || fail "bfsc doesn't run on this system (it needs macOS 15, or Linux with glibc 2.35). With Node: npx @pritzlaff/bfsc"
  mkdir -p "$dir"
  # beside it first, then into place: never half a file, and safe while an old one runs
  cp "$work/bfsc" "$dir/.bfsc.$$" && chmod 755 "$dir/.bfsc.$$" && mv -f "$dir/.bfsc.$$" "$dir/bfsc"
  echo "installed $("$dir/bfsc" --version) at $dir/bfsc"
  case ":$PATH:" in *":$dir:"*) ;; *) echo "$dir isn't on your PATH. Add this to your shell's profile:"; echo "  export PATH=\"$dir:\$PATH\"" ;; esac
}
fail() { echo "bfsc: $*" >&2; exit 1; }

# last, so that a download cut short does nothing
main
