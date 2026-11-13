#!/bin/bash
# Auto-bump package.json version (yyyy.mmdd.x) on every commit.
# Install: cp scripts/bump-version.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit

TODAY_YEAR=$(date +%Y)
TODAY_MMDD=$(date +%m%d)

CURRENT=$(node -p "require('./package.json').version")
CUR_YEAR=$(echo "$CURRENT" | cut -d'.' -f1)
CUR_MMDD=$(echo "$CURRENT" | cut -d'.' -f2)
CUR_SEQ=$(echo "$CURRENT"  | cut -d'.' -f3)

if [ "$CUR_YEAR" = "$TODAY_YEAR" ] && [ "$CUR_MMDD" = "$TODAY_MMDD" ]; then
  NEW_SEQ=$((CUR_SEQ + 1))
else
  NEW_SEQ=1
fi

NEW_VERSION="$TODAY_YEAR.$TODAY_MMDD.$NEW_SEQ"

node -e "
const fs = require('fs');
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.version = '$NEW_VERSION';
fs.writeFileSync('package.json', JSON.stringify(pkg, null, '\t') + '\n');
"

git add package.json
echo "Version bumped: $CURRENT -> $NEW_VERSION"
