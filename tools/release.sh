#!/usr/bin/env bash
# Release Neon Work: check, build, tag and publish a version. (The plugin's name, id and manifest path come from
# tools/files.json and the manifest; patch / minor / major, current and retry came back from the threat-modelling
# plugin's copy of this script.)
#
#   tools/release.sh patch | minor | major | X.Y.Z [--dry-run] [--yes] [--no-push]
#   tools/release.sh current
#   tools/release.sh retry [X.Y.Z] [--dry-run] [--yes]
#
#   patch       the next version after the latest release tag: 0.3.5 → 0.3.6 (minor → 0.4.0, major → 1.0.0)
#   X.Y.Z       that version. Default: the version in the manifest. If it differs from the manifest, the manifest
#               and versions.json are set to it and committed ("Release X.Y.Z").
#   current     show the manifest version, the latest release and its state, commits since, and the next versions
#   retry       for a release whose GitHub side went wrong (a failed or stuck workflow run, or a release without its
#               files, which it deletes first): publishes the draft if
#               there is one, otherwise pushes the tag again (deleting it on GitHub first), which starts the
#               workflow afresh. Default: the latest release tag. Nothing is rebuilt or retagged.
#   --dry-run   run the checks and the build, then say what would happen; change nothing, push nothing
#   --yes       don't ask before changing the version, tagging or pushing
#   --no-push   stop after tagging (to push later, run it again without --no-push)
#
# Needs docs/release-notes/VERSION.md (its text becomes the GitHub release notes) and a GitHub remote "origin".
#   0. the sample vault's Obsidian settings, changed by testing in it, put back as committed (asked first)
#   1. checks: a clean working tree, the release notes, the unit tests, the build and tools/check.mjs
#   2. the version in the manifest and versions.json (only when VERSION differs)
#   3. the sample vault's copy of the plugin, committed if it is tracked and changed
#   4. main fast-forwarded to this branch (main must not have commits this branch lacks)
#   5. an annotated tag VERSION on this commit
#   6. push main, this branch and the tag to origin
#   7. the GitHub release: pushing the tag starts GitHub Actions (.github/workflows/release.yml), which builds, tests,
#      attests main.js, manifest.json and styles.css and drafts the release; this script then publishes that draft
#      with the GitHub CLI (gh) when it is installed and signed in, or says where to publish it on github.com
# Safe to run again with the same version: steps already done (version set, tag on this commit, release made) are
# skipped. If GitHub's side fails after the tag is pushed, use retry: running it again doesn't restart the workflow.
set -euo pipefail

cd "$(dirname "$0")/.."

DRY=0
YES=0
PUSH=1
VERSION=''
MODE=''
for a in "$@"; do
  case "$a" in
    --dry-run) DRY=1 ;;
    --yes | -y) YES=1 ;;
    --no-push) PUSH=0 ;;
    -h | --help) awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; exit 0 ;;
    -*) echo "Unknown option: $a (see --help)" >&2; exit 2 ;;
    current | retry) [ -z "$MODE" ] || { echo "Give one of current or retry (see --help)" >&2; exit 2; }; MODE="$a" ;;
    *) VERSION="$a" ;;
  esac
done

[ -d .git ] || { echo "Stopped: not a git repo" >&2; exit 1; }

say() { printf '\n== %s\n' "$*"; }
fail() { printf '\nStopped: %s\n' "$*" >&2; exit 1; }
# run a command that changes something (shown, or only described with --dry-run)
# (10 Dec 2026) a failing step stops the script with a line saying which one, rather than leaving the command's own
# message (an HTTP 500 from GitHub, say) as the last thing on screen
run() {
  if [ "$DRY" = 1 ]; then printf '   would run: %s\n' "$*"; else printf '   + %s\n' "$*"; "$@" || fail "this step failed: $* (its message is above)"; fi
}
ask() {
  [ "$YES" = 1 ] || [ "$DRY" = 1 ] && return 0
  local r
  read -r -p "   $1 [y/N] " r
  [[ "$r" =~ ^[Yy] ]] || fail "not confirmed"
}

MANIFEST=$(node -p "require('./tools/files.json').manifest")
ID=$(node -p "require('./$MANIFEST').id")
NAME=$(node -p "require('./$MANIFEST').name")
CURRENT=$(node -p "require('./$MANIFEST').version")
MINAPP=$(node -p "require('./$MANIFEST').minAppVersion")
DIST="dist/$ID"
SAMPLE="sample vault/.obsidian/plugins/$ID"
BRANCH=$(git rev-parse --abbrev-ref HEAD)
# log files: fresh ones from mktemp (a fixed name in the temp folder can belong to someone else: the script then
# stopped silently)
tmpfile() { mktemp "${TMPDIR:-/tmp}/$ID-release-$1.XXXXXX" || fail "can't make a temporary file for the $1 output"; }
REPO=$(git remote get-url origin 2>/dev/null | sed -E 's#(git@github.com:|https://github.com/)##; s#\.git$##' || true)

# the latest release tag (X.Y.Z, highest version), or nothing
latest_tag() { git tag -l | grep -E '^[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -1 || true; }
# the commit a tag points to on GitHub, nothing if it isn't there, or "?" if GitHub can't be reached
remote_tag() {
  local out
  out=$(git ls-remote --tags origin "refs/tags/$1" "refs/tags/$1^{}" 2>/dev/null) || { echo '?'; return 0; }
  { printf '%s\n' "$out" | grep '\^{}$' || printf '%s\n' "$out"; } | head -1 | cut -f1
}
have_gh() { command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; }
# the files a release must carry (what Obsidian and BRAT install)
RELEASE_FILES=(main.js manifest.json styles.css)
# the GitHub release for a tag: published, draft, incomplete (made, but without all of RELEASE_FILES: still being
# drafted, or the workflow failed while attaching them), none, or unknown (without a signed-in gh)
release_state() {
  have_gh || { echo unknown; return; }
  gh release view "$1" --json isDraft,assets --jq "if ([.assets[] | select(.state == \"uploaded\") | .name] | contains([$(printf '"%s",' "${RELEASE_FILES[@]}" | sed 's/,$//')]) | not) then \"incomplete\" elif .isDraft then \"draft\" else \"published\" end" 2>/dev/null || echo none
}
LAST=$(latest_tag)

# ---- current: where things stand, then stop
if [ "$MODE" = current ]; then
  say "$NAME"
  echo "   manifest:        $CURRENT (branch $BRANCH)"
  if [ -z "$LAST" ]; then
    echo "   latest release:  none tagged yet"
    exit 0
  fi
  echo "   latest release:  $LAST, tagged $(git log -1 --format=%cs "$LAST") on $(git log --oneline -1 "$LAST")"
  r=$(remote_tag "$LAST")
  if [ "$r" = '?' ]; then echo "   on GitHub:       can't tell: GitHub can't be reached"
  elif [ -z "$r" ]; then echo "   on GitHub:       the tag isn't there yet: finish with tools/release.sh retry"
  elif [ "$r" != "$(git rev-list -n 1 "$LAST")" ]; then echo "   on GitHub:       the tag is on a different commit there"
  else
    case "$(release_state "$LAST")" in
      published) echo "   on GitHub:       released" ;;
      draft) echo "   on GitHub:       a draft, not yet published: tools/release.sh retry" ;;
      none) echo "   on GitHub:       tagged, but no release: tools/release.sh retry" ;;
      *) echo "   on GitHub:       tagged (sign in with \"gh auth login\" to see the release itself)" ;;
    esac
  fi
  echo "   since then:      $(git rev-list --count "$LAST"..HEAD) commit(s) on $BRANCH"
  IFS=. read -r MA MI PA <<<"$LAST"
  echo "   next:            patch $MA.$MI.$((PA + 1)), minor $MA.$((MI + 1)).0, major $((MA + 1)).0.0"
  [ -f "docs/release-notes/$MA.$MI.$((PA + 1)).md" ] && echo "   release notes for $MA.$MI.$((PA + 1)) are written"
  exit 0
fi

# ---- patch, minor, major: the next version after the latest release tag
case "$VERSION" in
  patch | minor | major)
    [ -n "$LAST" ] || fail "no release tag yet: give the first version, e.g. tools/release.sh 0.1.0"
    r=$(remote_tag "$LAST")
    [ "$r" != '?' ] || fail "GitHub can't be reached, so the latest release can't be checked"
    [ -n "$r" ] || fail "$LAST is tagged here but not on GitHub: finish it first with tools/release.sh retry"
    IFS=. read -r MA MI PA <<<"$LAST"
    case "$VERSION" in
      patch) VERSION="$MA.$MI.$((PA + 1))" ;;
      minor) VERSION="$MA.$((MI + 1)).0" ;;
      major) VERSION="$((MA + 1)).0.0" ;;
    esac
    ;;
esac

# the GitHub release (step 7, and all that retry does after the tag): wait for the draft, then publish it
publish_release() {
  say "GitHub release"
  if have_gh; then
    echo "   waiting for GitHub Actions to draft the release with ${RELEASE_FILES[*]} (a few minutes)…"
    local state=''
    # the draft appears before its files are attached: wait until all of them are there (10 Dec 2026: an empty draft
    # was once published, when the workflow failed while attaching them)
    for _ in $(seq 1 60); do
      state=$(release_state "$VERSION")
      case "$state" in draft | published) break ;; esac
      [ "$DRY" = 1 ] && break
      sleep 10
    done
    case "$state" in
      published) echo "   already published, with its files" ;;
      draft)
        ask "Publish the draft release $NAME $VERSION?"
        if [ "$DRY" = 1 ]; then echo "   would run: gh release edit $VERSION --draft=false --latest"
        else
          # GitHub can answer an error and still publish (an HTTP 500, 10 Dec 2026): so whatever it answers, look at
          # the release afterwards and say how it stands
          printf '   + gh release edit %s --draft=false --latest\n' "$VERSION"
          gh release edit "$VERSION" --draft=false --latest || echo "   GitHub answered with an error (above); checking the release…"
          local now
          now=$(release_state "$VERSION")
          [ "$now" = published ] || fail "after publishing, GitHub says the release is \"$now\", not published with ${RELEASE_FILES[*]}: check https://github.com/$REPO/releases, then run tools/release.sh retry $VERSION"
          echo "   published, with ${RELEASE_FILES[*]}"
        fi ;;
      incomplete) echo "   the release is there but without all of ${RELEASE_FILES[*]}: not published. Check https://github.com/$REPO/actions,"
        echo "   then run tools/release.sh retry $VERSION (it deletes the incomplete release and starts the workflow again)" ;;
      *) if [ "$DRY" = 1 ]; then echo "   would publish the draft once GitHub Actions has made it, with its files"; else echo "   no draft yet: check https://github.com/$REPO/actions, then run tools/release.sh retry $VERSION"; fi ;;
    esac
  else
    cat <<EOF
   GitHub Actions is drafting the release now (see https://github.com/$REPO/actions): it builds, tests, attests
   main.js, manifest.json and styles.css, and drafts "$NAME $VERSION" with them and the release notes.
   When it has finished (a few minutes):
     1. open https://github.com/$REPO/releases
     2. edit the draft "$NAME $VERSION" (by github-actions)
     3. tick "Set as the latest release" and click Publish release
   If the run fails or stays queued: tools/release.sh retry $VERSION
   Don't make a release by hand as well: GitHub then has two for the same tag.
   (With the GitHub CLI installed and signed in, "gh auth login", this script publishes the draft itself.)
EOF
  fi
  say "Done: $NAME $VERSION"
}

# ---- retry: the GitHub side of a release that is already tagged
if [ "$MODE" = retry ]; then
  VERSION=${VERSION:-$LAST}
  [ -n "$VERSION" ] || fail "no release tag to retry"
  git rev-parse -q --verify "refs/tags/$VERSION" >/dev/null || fail "$VERSION isn't tagged here: release it with tools/release.sh $VERSION"
  say "Retry $NAME $VERSION$([ "$DRY" = 1 ] && echo ', dry run')"
  git remote get-url origin >/dev/null 2>&1 || fail "no GitHub remote"
  LOCAL=$(git rev-list -n 1 "$VERSION")
  REMOTE=$(remote_tag "$VERSION")
  [ "$REMOTE" != '?' ] || [ "$DRY" = 1 ] || fail "GitHub can't be reached"
  state=$(release_state "$VERSION")
  case "$state" in
    published) echo "   $NAME $VERSION is already published, with its files: nothing to retry"; exit 0 ;;
    draft) echo "   the draft is there, with its files"; publish_release; exit 0 ;;
    incomplete)
      # made, but without its files (the workflow failed while attaching them): delete it, then start afresh
      echo "   the release on GitHub has no ${RELEASE_FILES[*]} (or not all of them), so Obsidian can't install it"
      ask "Delete the incomplete release $VERSION on GitHub (the tag stays) and run the Release workflow again?"
      run gh release delete "$VERSION" --yes
      ;;
    unknown)
      echo "   Without a signed-in GitHub CLI this can't see the release. Check https://github.com/$REPO/releases first:"
      echo "   if a draft $VERSION is there, publish it there (or delete it if it is incomplete) instead of retrying."
      ;;
  esac
  # make sure main and the branch are up there, then push the tag afresh, which starts the workflow again
  REFS=(main)
  [ "$BRANCH" != main ] && REFS+=("$BRANCH")
  if [ -n "$REMOTE" ]; then
    [ "$REMOTE" = "$LOCAL" ] || echo "   note: GitHub's $VERSION is on another commit; it will move to $(git log --oneline -1 "$LOCAL")"
    ask "Delete tag $VERSION on GitHub and push it again, to start the Release workflow afresh?"
    run git push origin "${REFS[@]}"
    run git push origin ":refs/tags/$VERSION"
  else
    ask "Push ${REFS[*]} and tag $VERSION to GitHub?"
    run git push origin "${REFS[@]}"
  fi
  run git push origin "refs/tags/$VERSION"
  publish_release
  exit 0
fi

VERSION=${VERSION:-$CURRENT}
NOTES="docs/release-notes/$VERSION.md"

say "$NAME $VERSION (manifest: $CURRENT, branch: $BRANCH)$([ "$DRY" = 1 ] && echo ', dry run')"

# ---- 0. the sample vault, back as committed: testing in it changes its Obsidian settings (plugin data, workspace),
# which shouldn't go out with a release. Only tracked files under its .obsidian folder; notes are left alone.
SAMPLE_CFG="sample vault/.obsidian"
if [ -d "$SAMPLE_CFG" ] && [ -n "$(git status --porcelain -- "$SAMPLE_CFG" | grep -v '^??')" ]; then
  say "Sample vault settings changed by testing"
  git status --short -- "$SAMPLE_CFG" | grep -v '^??' | sed 's/^/   /'
  ask "Put them back as committed?"
  run git restore --staged --worktree -- "$SAMPLE_CFG"
fi

# ---- 1. checks
say "Checks"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "'$VERSION' isn't a release version (X.Y.Z; betas aren't released)"
[ "$BRANCH" != HEAD ] || fail "not on a branch"
# (a dry run hasn't put the sample vault's settings back, so they don't count here)
DIRTY=$(git status --porcelain | { if [ "$DRY" = 1 ]; then grep -v "^ *[MDA]  *\"\{0,1\}$SAMPLE_CFG" || true; else cat; fi; })
[ -z "$DIRTY" ] || { echo "$DIRTY" | sed 's/^/   /'; fail "the working tree has changes: commit or stash them first"; }
[ -f "$NOTES" ] || fail "no release notes for $VERSION: write $NOTES first"
git remote get-url origin >/dev/null 2>&1 || fail "no GitHub remote \"origin\""
if git rev-parse -q --verify "refs/tags/$VERSION" >/dev/null; then
  # a run that stopped after tagging can carry on; a tag on another commit means this version is out already
  TAGGED=$(git rev-list -n 1 "$VERSION")
  [ "$TAGGED" = "$(git rev-parse HEAD)" ] || fail "$VERSION is already tagged, on $(git log --oneline -1 "$TAGGED"): release the next one (tools/release.sh patch), or tools/release.sh retry if its GitHub side went wrong"
fi
# main must be able to move forward to this commit (checked now, before anything changes)
HAS_MAIN=0
git rev-parse -q --verify refs/heads/main >/dev/null && HAS_MAIN=1
if [ "$PUSH" = 1 ]; then git fetch -q origin || fail "can't reach origin (git fetch)"; fi
if git rev-parse -q --verify refs/remotes/origin/main >/dev/null; then
  git merge-base --is-ancestor origin/main HEAD || fail "origin/main has commits this branch lacks: merge them in first"
fi
if [ "$HAS_MAIN" = 1 ] && [ "$BRANCH" != main ]; then
  git merge-base --is-ancestor main HEAD || fail "main has commits this branch lacks: merge main into $BRANCH first"
fi
echo "   release notes: $NOTES"
echo "   unit tests…"
# the TAP reporter on every Node version (newer ones default to "spec", whose lines the greps below don't match)
TESTLOG=$(tmpfile tests)
if ! node --test --test-reporter=tap test/*.test.mjs >"$TESTLOG" 2>&1; then
  grep -E '^not ok|^# (pass|fail)' "$TESTLOG" || tail -20 "$TESTLOG"
  fail "unit tests failed (all output: $TESTLOG)"
fi
grep -E '^# (pass|fail)' "$TESTLOG" | sed 's/^/   /' || true

# ---- 2. the version
if [ "$CURRENT" != "$VERSION" ]; then
  say "Version $CURRENT → $VERSION"
  ask "Set the version to $VERSION and commit?"
  if [ "$DRY" = 1 ]; then
    echo "   would set $MANIFEST and versions.json to $VERSION (minAppVersion $MINAPP), build and commit \"Release $VERSION\""
  else
    node -e "
      const fs = require('fs');
      const m = JSON.parse(fs.readFileSync('$MANIFEST', 'utf8'));
      m.version = '$VERSION';
      fs.writeFileSync('$MANIFEST', JSON.stringify(m, null, 2) + '\n');
      const v = JSON.parse(fs.readFileSync('versions.json', 'utf8'));
      v['$VERSION'] = m.minAppVersion;
      fs.writeFileSync('versions.json', JSON.stringify(v, null, 2) + '\n');"
  fi
fi

say "Build"
node tools/build.mjs --release | tail -1 | sed 's/^/   /'
CHECKLOG=$(tmpfile check)
if ! node tools/check.mjs dist >"$CHECKLOG" 2>&1; then
  tail -20 "$CHECKLOG"
  fail "tools/check.mjs found problems (all output: $CHECKLOG)"
fi
grep -E '✓|failure' "$CHECKLOG" | tail -1 | sed 's/^/   /' || true
if [ "$DRY" = 0 ]; then
  BUILT=$(node -p "require('./$DIST/manifest.json').version")
  [ "$BUILT" = "$VERSION" ] || fail "the build says $BUILT, not $VERSION"
fi
if [ "$CURRENT" != "$VERSION" ] && [ "$DRY" = 0 ]; then
  node tools/map.mjs >/dev/null
  run git add "$MANIFEST" manifest.json versions.json MAP.md
  run git commit -q -m "Release $VERSION"
fi

# ---- 3. the sample vault
if [ -d "$SAMPLE" ]; then
  say "Sample vault"
  if git check-ignore -q "$SAMPLE/main.js"; then
    echo "   the build keeps its copy up to date (not tracked by git)"
  elif [ "$DRY" = 1 ]; then
    echo "   would copy main.js, styles.css and manifest.json from $DIST and commit them if they changed"
  else
    cp "$DIST/main.js" "$DIST/styles.css" "$DIST/manifest.json" "$SAMPLE/"
    if [ -n "$(git status --porcelain -- "$SAMPLE")" ]; then
      run git add -- "$SAMPLE"
      run git commit -q -m "Sample vault: plugin build $VERSION"
    else
      echo "   already up to date"
    fi
  fi
fi

# ---- 4. main
say "main"
if [ "$BRANCH" != main ] && [ "$HAS_MAIN" = 0 ]; then
  echo "   no local main yet: made here"
  run git branch main HEAD
elif [ "$BRANCH" != main ]; then
  if [ "$(git rev-parse main)" = "$(git rev-parse HEAD)" ]; then
    echo "   main is already here"
  else
    echo "   main moves forward from $(git log --oneline -1 main) to this commit ($(git rev-list --count main..HEAD) commits)"
    run git branch -f main HEAD
  fi
else
  echo "   on main"
fi

# ---- 5. the tag
say "Tag $VERSION"
if git rev-parse -q --verify "refs/tags/$VERSION" >/dev/null && [ "$(git rev-list -n 1 "$VERSION")" = "$(git rev-parse HEAD)" ]; then
  echo "   already on this commit"
else
  ask "Tag $(git log --oneline -1 HEAD) as $VERSION?"
  TITLE=$(head -1 "$NOTES" | sed -E 's/^# *//; s/ *[—-]+ *release notes$//I')
  run git tag -a "$VERSION" -m "${TITLE:-$NAME $VERSION}"
fi

# ---- 6. push
if [ "$PUSH" = 0 ]; then
  say "Not pushed (--no-push). To finish: tools/release.sh $VERSION"
  exit 0
fi
say "Push"
REFS=(main)
[ "$BRANCH" != main ] && REFS+=("$BRANCH")
ask "Push ${REFS[*]} and tag $VERSION to origin?"
run git push origin "${REFS[@]}"
run git push origin "refs/tags/$VERSION"

# ---- 7. the GitHub release
# Pushing the tag starts .github/workflows/release.yml: GitHub Actions builds, tests, attests the files and drafts the
# release "NAME VERSION" with them and the release notes. Only publishing the draft is left; never make a second
# release by hand (that is how 1.5.1 ended up with two).
publish_release
