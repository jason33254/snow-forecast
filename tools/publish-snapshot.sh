#!/usr/bin/env bash
# Run after the test gate. Never force push or resolve conflicting data by guessing.
set -euo pipefail
branch=${GITHUB_REF_NAME:?missing branch}
files=(snow_data.json index.html data/open_resorts.json data/windy_hourly.json data/lift-wind-snapshot.js)
git add -- "${files[@]}"
git diff --cached --quiet && exit 0
git commit -m "chore: refresh resort data ($(TZ=Asia/Tokyo date '+%Y-%m-%d %H:%M JST'))"
for attempt in 1 2 3; do
  git fetch --no-tags origin "refs/heads/$branch"
  tip=$(git rev-parse FETCH_HEAD)
  if ! git merge-base --is-ancestor "$tip" HEAD; then
    base=$(git rev-parse HEAD^)
    if ! git merge-base --is-ancestor "$base" "$tip"; then
      echo "::error::Branch history changed during refresh. Refusing to publish."
      exit 1
    fi
    for file in "${files[@]}"; do
      # index.html also contains UI code. Let Git merge non-overlapping edits.
      if [[ $file != index.html ]] && ! git diff --quiet "$base" HEAD -- "$file" && ! git diff --quiet "$base" "$tip" -- "$file"; then
        echo "::error::Concurrent change to $file. Rerun against the latest data."
        exit 1
      fi
    done
    if ! git rebase "$tip"; then
      git rebase --abort
      echo "::error::Snapshot conflict. Remote edits preserved."
      exit 1
    fi
    # The combination of new code and generated data has not passed the gate yet.
    npm ci --prefix tools --ignore-scripts --no-audit --no-fund
    npm ci --prefix server/push --ignore-scripts --no-audit --no-fund
    node --test tests/*.test.cjs server/push/worker.test.mjs
    python3 -m unittest discover -s tests
  fi
  if git push origin "HEAD:refs/heads/$branch"; then exit 0; fi
  echo "::warning::Snapshot push attempt $attempt failed."
done
echo "::error::Could not publish the tested snapshot after three attempts."
exit 1
