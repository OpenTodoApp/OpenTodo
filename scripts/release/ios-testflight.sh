#!/bin/bash
# The macOS half of the iOS TestFlight upload (OpenSpec change ios-distribution, D5): the steps
# that need Xcode. scripts/release/appstore.mjs does everything that talks to App Store Connect.
#
#   ios-testflight.sh xcode                                    select the newest stable Xcode
#   ios-testflight.sh archive <archive> <version> <build> [team]
#                                                              build, then adhoc (both below)
#   ios-testflight.sh build <archive> <version> <build>        archive unsigned (needs the iOS 27 SDK)
#   ios-testflight.sh adhoc <archive> <version> <build> [team] set the build number, sign ad hoc
#   ios-testflight.sh csr <dir>                                a new private key and its CSR
#   ios-testflight.sh keychain <dir>                           this run's keychain and profiles
#   ios-testflight.sh export <archive> <dir> <out>             sign for the App Store, write and check the .ipa
#   ios-testflight.sh upload <ipa> <app-id> <version> <build>  upload with the API key (altool)
#   ios-testflight.sh cleanup <dir>                            delete keychain, profiles and key
#
# Why the archive is unsigned: signing while building needs a development certificate and
# profile, which need a registered device and Xcode's own sign-in. So the archive is built with
# CODE_SIGNING_ALLOWED=NO and signed ad hoc with each target's entitlements, and the export signs
# it for the App Store with the certificate and profiles appstore.mjs made through the REST API.
# The same `archive` runs on every iOS pull request (with a placeholder team), so this path is
# checked long before a release needs it.
set -euo pipefail

# OPENTODO_ROOT: the checkout to build and sign, when this script is the workflow's own copy
# (TestFlight runs use it for an older tag too).
root=${OPENTODO_ROOT:-$(cd "$(dirname "$0")/../.." && pwd)}
ios="$root/mobile/ios"
openssl=/usr/bin/openssl # LibreSSL: its .p12 files are the ones `security import` reads
keychain_name=opentodo-testflight.keychain-db
profile_dirs=("$HOME/Library/MobileDevice/Provisioning Profiles" "$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles")

die() { echo "::error::$*"; exit 1; }

# Xcode's own record of an export (IDEDistribution*.log in the .xcdistributionlogs bundle it names
# in its output): the steps, the certificate it chose and the profiles. No key material.
distribution_logs() { # <file with xcodebuild's output>
  local logs f
  logs=$(grep -oE '/[^"]+\.xcdistributionlogs' "$1" | tail -1 || true)
  if [ -z "$logs" ] || [ ! -d "$logs" ]; then
    echo "Xcode named no distribution logs"
    return 0
  fi
  for f in "$logs"/*.log; do
    [ -f "$f" ] || continue
    echo "::group::$(basename "$f")"
    cat "$f"
    echo "::endgroup::"
  done
}

# What App Store Connect checks after the upload, checked before it: the app and each extension in
# the .ipa are signed by an Apple Distribution certificate of the team, chained to Apple's root,
# with their App Store profile and the App Group. Apple only answers by email, an hour later.
# Every signed bundle of the app, inside out: the watch app's extensions and the watch app
# (watch-companion-ios), the app's extensions, then the app.
bundles() { # <app>
  local w x
  for w in "$1"/Watch/*.app; do
    [ -d "$w" ] || continue
    for x in "$w"/PlugIns/*.appex; do [ -d "$x" ] && echo "$x"; done
    echo "$w"
  done
  for x in "$1"/PlugIns/*.appex; do [ -d "$x" ] && echo "$x"; done
  echo "$1"
}

verify_ipa() { # <ipa> <team>
  local ipa=$1 team=$2 tmp b name info ents push p bad=0 problems
  tmp=$(mktemp -d)
  ditto -x -k "$ipa" "$tmp"
  [ -d "$tmp/Payload/OpenTodo.app" ] || { echo "::error::the .ipa holds no Payload/OpenTodo.app"; rm -rf "$tmp"; return 1; }
  while IFS= read -r b; do
    [ -d "$b" ] || continue
    name=$(basename "$b")
    problems=()
    codesign --verify --deep --strict "$b" >"$tmp/verify.txt" 2>&1 || problems+=("codesign --verify --deep --strict: $(tr '\n' ' ' <"$tmp/verify.txt")")
    info=$(codesign -dvvv "$b" 2>&1 || true)
    grep -q '^Authority=Apple Distribution: ' <<<"$info" || problems+=("not signed by an Apple Distribution certificate")
    grep -qx 'Authority=Apple Worldwide Developer Relations Certification Authority' <<<"$info" || problems+=("no Apple Worldwide Developer Relations intermediate in the chain")
    grep -qx 'Authority=Apple Root CA' <<<"$info" || problems+=("no Apple Root CA in the chain")
    grep -qx "TeamIdentifier=$team" <<<"$info" || problems+=("TeamIdentifier is not the team")
    [ -f "$b/embedded.mobileprovision" ] || problems+=("no embedded.mobileprovision")
    ents=$(codesign -d --entitlements - --xml "$b" 2>/dev/null || true)
    grep -q '<string>group.app.open-todo</string>' <<<"$ents" || problems+=("no App Group group.app.open-todo in the entitlements")
    # A target that asks for push (ios-push-relay D9) must have Apple's production push, which the
    # export takes from the profile; with the development one no reminder would ever arrive.
    if grep -q '<key>aps-environment</key>' "$ios/${name%.*}/${name%.*}.entitlements" 2>/dev/null; then
      push=$(plutil -extract aps-environment raw -o - - <<<"$ents" 2>/dev/null || true)
      [ "$push" = production ] || problems+=("aps-environment is ${push:-missing}, not production")
    fi
    if grep -q '<key>get-task-allow</key><true/>' <<<"$ents"; then problems+=("get-task-allow is true (a development signature)"); fi
    echo "$name:"
    grep -E '^(Identifier|Authority|TeamIdentifier|Signature)=' <<<"$info" | sed 's/^/  /'
    echo "  entitlements: $(plutil -convert json -o - - <<<"$ents" 2>/dev/null || echo "$ents" | tr -d '\n\t')"
    if [ ${#problems[@]} -gt 0 ]; then
      bad=1
      for p in "${problems[@]}"; do echo "::error::$name: $p"; done
    fi
  done < <(bundles "$tmp/Payload/OpenTodo.app")
  rm -rf "$tmp"
  return $bad
}

cmd=${1:-}
shift || true
case "$cmd" in
xcode)
  # App Store Connect takes builds made with a current SDK only; the runner's default Xcode can be
  # older than the newest one it has installed. The SDK decides how much of an iPhone Duo's inner
  # screen the app may fill (letterboxed before the iOS 27 SDK). A name such as Xcode_27.3.app can be
  # a link to a beta or a release candidate: only a final release is taken.
  # (grep, not `case`: macOS's bash 3.2 cannot read a `case` pattern's `)` inside `$( )`.)
  newest=$(for x in $(ls -d /Applications/Xcode_*.app 2>/dev/null | grep -E '/Xcode_[0-9.]+\.app$'); do
    readlink -f "$x" | grep -qiE 'beta|release_candidate|_rc' || echo "$x"
  done | sort -V | tail -1 || true)
  [ -n "$newest" ] || die "no Xcode_<version>.app in /Applications"
  sudo xcode-select -s "$newest/Contents/Developer"
  xcodebuild -version
  ;;

build)
  # Unsigned and without the team, so it needs no secret: in TestFlight runs it is the job before the
  # `release` approval, and the signing job takes its archive (.github/workflows/ios-testflight.yml).
  archive=$1 version=$2 build=$3
  xcodebuild archive -quiet -project "$ios/OpenTodo.xcodeproj" -scheme OpenTodo -configuration Release \
    -destination 'generic/platform=iOS' -archivePath "$archive" -derivedDataPath "$ios/build/archive" \
    CODE_SIGNING_ALLOWED=NO OPENTODO_VERSION="$version" CURRENT_PROJECT_VERSION="$build"
  app="$archive/Products/Applications/OpenTodo.app"
  [ -d "$app" ] || die "no app in $archive"
  [ -d "$app/Watch/OpenTodoWatch.app" ] || die "the app holds no Watch/OpenTodoWatch.app"
  # ios-urgent-alarms D7: AlarmKit exists from iOS 26 only; linked strongly, the app would not
  # start on the older iOS versions the deployment target allows.
  strong=$(otool -l "$app/OpenTodo" | awk '$1 == "cmd" { cmd = $2 } $1 == "name" && cmd == "LC_LOAD_DYLIB" { print $2 }' | grep '/AlarmKit.framework/' || true)
  [ -z "$strong" ] || die "the app links $strong strongly; it must be weak-linked to start before iOS 26"
  if otool -l "$app/OpenTodo" | grep -q '/AlarmKit.framework/'; then echo "AlarmKit is weak-linked"; fi
  echo "built $app: version $version build $build, unsigned"
  ;;

adhoc)
  # The build number is only known once App Store Connect has been asked for the next free one, so
  # it is written into every bundle here, before anything is signed (the same number in the app,
  # its extensions and the watch app, as App Store Connect requires).
  archive=$1 version=$2 build=$3 team=${4:-XXXXXXXXXX}
  app="$archive/Products/Applications/OpenTodo.app"
  [ -d "$app" ] || die "no app in $archive"
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  while IFS= read -r b; do
    /usr/libexec/PlistBuddy -c "Set :CFBundleVersion $build" "$b/Info.plist"
  done < <(bundles "$app")
  /usr/libexec/PlistBuddy -c "Set :ApplicationProperties:CFBundleVersion $build" "$archive/Info.plist"
  for d in "$archive"/dSYMs/*.dSYM/Contents/Info.plist; do
    [ -f "$d" ] && /usr/libexec/PlistBuddy -c "Set :CFBundleVersion $build" "$d"
  done
  # What Xcode adds when it signs: the application identifier and the team.
  sign() { # <bundle> <entitlements>
    local id e
    id=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$1/Info.plist")
    e="$tmp/$(basename "$1").plist"
    cp "$2" "$e"
    /usr/libexec/PlistBuddy -c "Add :application-identifier string $team.$id" -c "Add :com.apple.developer.team-identifier string $team" "$e"
    codesign --force --sign - --timestamp=none --generate-entitlement-der --entitlements "$e" "$1"
  }
  # Inside out: the extensions, then the app that holds them; each target's entitlements are
  # mobile/ios/<target>/<target>.entitlements.
  while IFS= read -r b; do
    name=$(basename "$b"); name=${name%.*}
    sign "$b" "$ios/$name/$name.entitlements"
  done < <(bundles "$app")
  codesign --verify --deep --strict "$app"
  while IFS= read -r b; do
    codesign -d --entitlements - --xml "$b" 2>/dev/null | grep -q 'group.app.open-todo' || die "$(basename "$b") lost the App Group entitlement"
  done < <(bundles "$app")
  short=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Info.plist")
  [ "$short" = "$version" ] || die "the app carries version $short, expected $version"
  while IFS= read -r b; do
    bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$b/Info.plist")
    [ "$bundle" = "$build" ] || die "$(basename "$b") carries build $bundle, expected $build"
  done < <(bundles "$app")
  echo "signed $app ad hoc with its entitlements: version $version build $build"
  ;;

archive)
  "$0" build "$1" "$2" "$3"
  "$0" adhoc "$@"
  ;;

csr)
  dir=$1
  mkdir -p "$dir"
  chmod 700 "$dir"
  "$openssl" req -new -newkey rsa:2048 -nodes -keyout "$dir/key.pem" -out "$dir/csr.pem" -subj "/CN=OpenTodo CI/O=OpenTodo" 2>/dev/null
  chmod 600 "$dir/key.pem"
  ;;

keychain)
  dir=$1
  pass=$("$openssl" rand -hex 24)
  p12pass=$("$openssl" rand -hex 24)
  "$openssl" x509 -inform der -in "$dir/distribution.cer" -out "$dir/distribution.pem"
  "$openssl" pkcs12 -export -inkey "$dir/key.pem" -in "$dir/distribution.pem" -out "$dir/identity.p12" -passout "pass:$p12pass"
  kc="$HOME/Library/Keychains/$keychain_name"
  security delete-keychain "$kc" 2>/dev/null || true
  security create-keychain -p "$pass" "$kc"
  security set-keychain-settings -lut 3600 "$kc"
  security unlock-keychain -p "$pass" "$kc"
  security import "$dir/identity.p12" -k "$kc" -P "$p12pass" -T /usr/bin/codesign -T /usr/bin/security >/dev/null
  # The intermediate that issues Apple Distribution certificates, in case the image lacks it.
  if curl -fsSL --retry 3 -o "$dir/wwdr.cer" https://www.apple.com/certificateauthority/AppleWWDRCAG3.cer; then
    security import "$dir/wwdr.cer" -k "$kc" >/dev/null 2>&1 || true
  fi
  security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$pass" "$kc" >/dev/null
  # shellcheck disable=SC2046
  security list-keychains -d user -s "$kc" $(security list-keychains -d user | tr -d '"')
  rm -f "$dir/identity.p12" "$dir/key.pem"
  security find-identity -v -p codesigning "$kc" | tee "$dir/identities.txt"
  grep -q 'Apple Distribution' "$dir/identities.txt" || die "the new certificate is not a valid signing identity on this runner"
  for d in "${profile_dirs[@]}"; do
    mkdir -p "$d"
    cp "$dir"/profiles/*.mobileprovision "$d/"
  done
  ;;

export)
  archive=$1 dir=$2 out=$3
  team=$(/usr/libexec/PlistBuddy -c 'Print :teamID' "$dir/ExportOptions.plist")
  log=$(mktemp)
  if ! xcodebuild -exportArchive -archivePath "$archive" -exportPath "$out" -exportOptionsPlist "$dir/ExportOptions.plist" 2>&1 | tee "$log"; then
    distribution_logs "$log"
    die "the export failed; Xcode's distribution logs are above"
  fi
  ipa=$(ls "$out"/*.ipa 2>/dev/null | head -1)
  [ -n "$ipa" ] || { distribution_logs "$log"; die "the export wrote no .ipa"; }
  echo "exported $ipa ($(du -k "$ipa" | cut -f1) KB)"
  if ! verify_ipa "$ipa" "$team"; then
    distribution_logs "$log"
    die "the .ipa is not signed for the App Store; Xcode's distribution logs are above"
  fi
  ;;

upload)
  ipa=$1 app_id=$2 version=$3 build=$4
  [ -n "${ASC_KEY_ID:-}" ] && [ -n "${ASC_ISSUER_ID:-}" ] && [ -n "${ASC_KEY_FILE:-}" ] || die "ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_FILE must be set"
  keys=$(dirname "$ASC_KEY_FILE")
  [ "$(basename "$ASC_KEY_FILE")" = "AuthKey_$ASC_KEY_ID.p8" ] || die "altool finds the key only as AuthKey_<key id>.p8"
  log=$(mktemp)
  # altool's exit code is not reliable across Xcode versions; its own success line is.
  API_PRIVATE_KEYS_DIR="$keys" xcrun altool --upload-package "$ipa" -t ios --apple-id "$app_id" \
    --bundle-id app.open-todo.ios --bundle-short-version-string "$version" --bundle-version "$build" \
    --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID" 2>&1 | tee "$log" || true
  grep -qE 'UPLOAD SUCCEEDED|No errors uploading' "$log" || die "the upload of $version ($build) failed; altool's answer is above"
  ;;

cleanup)
  dir=$1
  security delete-keychain "$HOME/Library/Keychains/$keychain_name" 2>/dev/null || true
  if [ -d "$dir/profiles" ]; then
    for p in "$dir"/profiles/*.mobileprovision; do
      [ -e "$p" ] || continue
      for d in "${profile_dirs[@]}"; do rm -f "$d/$(basename "$p")"; done
    done
  fi
  rm -rf "$dir"
  ;;

*)
  echo "usage: $0 xcode|archive|build|adhoc|csr|keychain|export|upload|cleanup …" >&2
  exit 2
  ;;
esac
