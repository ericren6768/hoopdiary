#!/bin/bash
# Auto-bump package.json version (yyyy.mmdd.N) on every commit.
# N is a running commit number: it never resets when the date changes.
# Install: cp scripts/bump-version.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit

TODAY_YEAR=$(date +%Y)
TODAY_MMDD=$(date +%m%d)

CURRENT=$(node -p "require('./package.json').version")
CUR_SEQ=$(echo "$CURRENT" | cut -d'.' -f3)

NEW_SEQ=$((CUR_SEQ + 1))

NEW_VERSION="$TODAY_YEAR.$TODAY_MMDD.$NEW_SEQ"

node -e "
const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.version = '$NEW_VERSION';
fs.writeFileSync('package.json', JSON.stringify(pkg, null, '\t') + '\n');
"

git add package.json
echo "Version bumped: $CURRENT -> $NEW_VERSION"
