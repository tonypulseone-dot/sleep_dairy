#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -d /Applications/Xcode.app/Contents/Developer && -z "${DEVELOPER_DIR:-}" ]]; then
  export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
fi
if ! xcodebuild -version >/dev/null 2>&1; then
  echo 'Установите Xcode, откройте его и установите поддержку iOS. Сейчас Xcode недоступен.' >&2
  exit 2
fi
if [[ -f ../node_modules/esbuild/package.json ]] && command -v node >/dev/null; then node scripts/prepare.mjs; fi
for f in index.html app.js app.css; do
  test -s "Stillup/Resources/Web/$f" || { echo 'Сначала выполните node ios/scripts/prepare.mjs из корня репозитория.'; exit 2; }
done
params=(-project Stillup.xcodeproj -scheme Stillup -derivedDataPath "$PWD/build/DerivedData")
case "${1:-simulator}" in
  simulator) xcodebuild "${params[@]}" -configuration Debug -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build ;;
  device)
    : "${TEAM_ID:?Укажите TEAM_ID}" "${DEVICE_ID:?Укажите DEVICE_ID}"
    xcodebuild "${params[@]}" -configuration Debug -destination "id=$DEVICE_ID" -allowProvisioningUpdates -allowProvisioningDeviceRegistration DEVELOPMENT_TEAM="$TEAM_ID" PRODUCT_BUNDLE_IDENTIFIER="${BUNDLE_ID:-app.stillup.diary.localtest}" build
    xcrun devicectl device install app --device "$DEVICE_ID" "$PWD/build/DerivedData/Build/Products/Debug-iphoneos/Stillup.app"
    xcrun devicectl device process launch --device "$DEVICE_ID" "${BUNDLE_ID:-app.stillup.diary.localtest}" ;;
  archive)
    if ! grep -qx published Stillup/Resources/Web/catalog-mode.txt; then
      echo 'В архиве тестовые анкеты. Перед публичным выпуском замените их согласно README.md.' >&2
    fi
    : "${TEAM_ID:?Укажите TEAM_ID}" "${BUNDLE_ID:?Укажите зарегистрированный BUNDLE_ID}" "${BUILD_NUMBER:?Укажите номер сборки}"
    [[ "$BUNDLE_ID" != *.localtest && "$BUILD_NUMBER" =~ ^[1-9][0-9]*$ ]] || exit 2
    xcodebuild "${params[@]}" -configuration Release -destination 'generic/platform=iOS' -archivePath "$PWD/build/Stillup-$BUILD_NUMBER.xcarchive" -allowProvisioningUpdates DEVELOPMENT_TEAM="$TEAM_ID" PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID" CURRENT_PROJECT_VERSION="$BUILD_NUMBER" archive ;;
  *) echo 'build.sh simulator | device | archive'; exit 2 ;;
esac
