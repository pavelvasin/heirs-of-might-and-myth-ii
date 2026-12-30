#!/bin/bash
# Usage: mac/build.sh [web-directory [output.app [icon.png]]]
# Requires macOS with Xcode Command Line Tools. No network or external packages.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd -P)"
web="${1:-$here/../docs}"
app="${2:-$here/../Heirs of Might & Myth II.app}"
icon="${3:-$web/art/icon.png}"
if [[ ! -s "$web/index.html" || "$app" != *.app || "$#" -gt 3 ]]; then
    printf 'Usage: %s [web-directory [output.app [icon.png]]]\n' "$0" >&2
    exit 2
fi
if [[ "$#" -eq 3 && ! -s "$icon" ]]; then
    printf 'Missing icon: %s\n' "$icon" >&2
    exit 2
fi
if [[ -L "$app" || -n "$(find "$web" -type l -print -quit)" ]]; then
    echo "Symlinks are not supported in the app or game data." >&2
    exit 1
fi
if [[ -e "$app" ]]; then
    current="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Contents/Info.plist" 2>/dev/null || true)"
    expected="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$here/Info.plist")"
    if [[ "$current" != "$expected" ]]; then
        echo "Refusing to replace a different app." >&2
        exit 1
    fi
fi

stage="$(mktemp -d "${TMPDIR:-/tmp}/HeirsII-build.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
cache="${AMBER_CACHE:-${TMPDIR:-/tmp}/HeirsIISwiftModules-$UID}"
bundle="$stage/Heirs of Might & Myth II.app"
contents="$bundle/Contents"
resources="$contents/Resources"
mkdir -p "$cache" "$contents/MacOS" "$resources/web" "$(dirname "$app")"
cp "$here/Info.plist" "$contents/Info.plist"
rsync -rt --exclude='.*' "$web/" "$resources/web/"

if [[ -s "$icon" ]]; then
    icons="$stage/HeirsII.iconset"
    mkdir -p "$icons"
    for side in 16 32 128 256 512; do
        sips -z "$side" "$side" "$icon" --out "$icons/icon_${side}x${side}.png" >/dev/null
        twice=$((side * 2))
        sips -z "$twice" "$twice" "$icon" --out "$icons/icon_${side}x${side}@2x.png" >/dev/null
    done
    iconutil -c icns "$icons" -o "$resources/HeirsII.icns"
    plutil -insert CFBundleIconFile -string HeirsII.icns "$contents/Info.plist"
fi
plutil -lint "$contents/Info.plist"

# Ship a Universal 2 binary when both SDK slices are installed.
sdk="$(xcrun --sdk macosx --show-sdk-path)"
arches=(arm64)
if [[ -f "$sdk/System/Library/Frameworks/WebKit.framework/Modules/WebKit.swiftmodule/x86_64-apple-macos.swiftinterface" ]]; then
    arches+=(x86_64)
fi
objects=()
for arch in "${arches[@]}"; do
    xcrun --sdk macosx swiftc -O -swift-version 6 -target "$arch-apple-macosx13.0" \
        -module-cache-path "$cache" "$here/main.swift" -o "$stage/HeirsII-$arch"
    objects+=("$stage/HeirsII-$arch")
done
lipo -create "${objects[@]}" -output "$contents/MacOS/HeirsII"
codesign --force --sign - --timestamp=none "$bundle"
codesign --verify --strict "$bundle"

# Replace only our own previous build, after both compilation and signing pass.
if [[ -e "$app" ]]; then mv "$app" "$stage/Previous.app"; fi
if ! mv "$bundle" "$app"; then
    if [[ -e "$stage/Previous.app" ]]; then mv "$stage/Previous.app" "$app"; fi
    exit 1
fi
printf 'Built %s (%s)\n' "$app" "${arches[*]}"
