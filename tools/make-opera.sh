#!/usr/bin/env bash
#
# This script assumes a linux environment

set -e

echo "*** uBlock0.opera: Creating web store package"

DES=dist/build/uBlock0.opera
rm -rf $DES
mkdir -p $DES

echo "*** uBlock0.opera: Copying common files"
bash ./tools/copy-common-files.sh $DES

# Chromium-specific
echo "*** uBlock0.opera: Copying chromium-specific files"
cp platform/chromium/*.js   $DES/js/
cp platform/chromium/*.html $DES/

# Opera-specific
echo "*** uBlock0.opera: Copying opera-specific files"
cp platform/opera/manifest.json $DES/

rm -r $DES/_locales/az
rm -r $DES/_locales/be
rm -r $DES/_locales/cv
rm -r $DES/_locales/gu
rm -r $DES/_locales/hi
rm -r $DES/_locales/hy
rm -r $DES/_locales/ka
rm -r $DES/_locales/kk
rm -r $DES/_locales/mr
rm -r $DES/_locales/si
rm -r $DES/_locales/so
rm -r $DES/_locales/th

echo "*** uBlock0.opera: Generating meta..."
python3 tools/make-opera-meta.py $DES/

echo "*** uBlock0.opera: Package done."
