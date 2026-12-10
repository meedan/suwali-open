#!/bin/bash
set -e

check_env_consistency() {
  local sample_file="$1"
  local target_file="$2"

  if [ ! -f "$target_file" ]; then
    echo "Copying $sample_file to $target_file"
    cp "$sample_file" "$target_file"
    record_seen_defaults "$sample_file"
    return
  fi

  # Extract keys from sample and target files
  sample_keys=$(grep -v '^\s*#' "$sample_file" | grep '=' | cut -d= -f1 | sort | uniq)
  target_keys=$(grep -v '^\s*#' "$target_file" | grep '=' | cut -d= -f1 | sort | uniq)

  # Check for new keys in sample not in target
  new_keys=$(comm -23 <(echo "$sample_keys") <(echo "$target_keys"))

  if [ -n "$new_keys" ]; then
    echo "ERROR: $target_file is missing the following new variables from $sample_file:"
    echo "$new_keys"
    echo "Check the sample file $sample_file and update your file $target_file. Instructions in the README file."
    exit 1
  else
    echo "$target_file is up to date with $sample_file (no new variables found)"
  fi

  check_changed_defaults "$sample_file" "$target_file"
}

# KEY=value for each variable assigned in a .env file, the last assignment winning, with
# surrounding quotes and unquoted inline comments removed
normalized_env() {
  awk '
    /^[ \t]*#/ || !/=/ { next }
    {
      line = $0
      sub(/^[ \t]+/, "", line)
      i = index(line, "=")
      key = substr(line, 1, i - 1)
      value = substr(line, i + 1)
      if (match(value, /^"[^"]*"/) || match(value, /^'\''[^'\'']*'\''/)) {
        value = substr(value, 2, RLENGTH - 2)
      } else {
        sub(/[ \t]+#.*$/, "", value)
        sub(/[ \t]+$/, "", value)
      }
      if (!(key in values)) order[++count] = key
      values[key] = value
    }
    END { for (n = 1; n <= count; n++) print order[n] "=" values[order[n]] }
  ' "$1"
}

# Every default the sample has had while this developer used it, so switching back to an
# older branch doesn't count as a change
record_seen_defaults() {
  local seen_file="$1.seen"
  { [ -f "$seen_file" ] && cat "$seen_file"; normalized_env "$1"; } | LC_ALL=C sort -u > "$seen_file.tmp"
  mv "$seen_file.tmp" "$seen_file"
}

# Stops when the sample has a new default for a variable the developer left on an earlier default
check_changed_defaults() {
  local sample_file="$1"
  local target_file="$2"
  local seen_file="$sample_file.seen"

  if [ ! -f "$seen_file" ]; then
    record_seen_defaults "$sample_file"
    return
  fi

  local target_env changes
  target_env=$(mktemp)
  normalized_env "$target_file" > "$target_env"
  changes=$(normalized_env "$sample_file" | awk -v seen_file="$seen_file" -v target_env="$target_env" '
    function split_line(line) {
      i = index(line, "=")
      k = substr(line, 1, i - 1)
      v = substr(line, i + 1)
    }
    BEGIN {
      while ((getline line < seen_file) > 0) {
        split_line(line)
        seen[k "=" v] = 1
        seen_key[k] = 1
      }
      while ((getline line < target_env) > 0) {
        split_line(line)
        target[k] = v
        in_target[k] = 1
      }
    }
    {
      split_line($0)
      if ((k "=" v) in seen || !(k in seen_key) || !(k in in_target) || target[k] == v) next
      if ((k "=" target[k]) in seen) print "STALE\t" k "\t" target[k] "\t" v
      else print "CUSTOM\t" k
    }
  ')
  rm -f "$target_env"

  record_seen_defaults "$sample_file"

  if [ -n "$changes" ]; then
    echo "$changes" | awk -F '\t' '$1 == "CUSTOM" { print "Note: " $2 " has a new default in the sample; keeping your own value." }'
  fi

  local stale
  stale=$(echo "$changes" | awk -F '\t' '$1 == "STALE" { print "  " $2 ": " $3 " -> " $4 }')
  if [ -n "$stale" ]; then
    echo "ERROR: $sample_file has new defaults for variables $target_file still has on an earlier default:"
    echo "$stale"
    echo "Update them in $target_file, or run this script again to keep your current values."
    exit 1
  fi
}

env_value() {
  # Last assignment of $2 in $1, without surrounding quotes
  grep -E "^\s*$2=" "$1" | tail -n 1 | cut -d= -f2- | sed -E "s/^[\"'](.*)[\"']$/\1/"
}

# Knowledge reads its config from cms-api's Silo, so it needs the same root credentials
check_silo_credentials() {
  local cms_env="apps/cms-api/.env"
  local knowledge_env="apps/knowledge/.env"

  if [ -z "$(env_value "$knowledge_env" CONFIG_S3_BUCKET)" ]; then
    return
  fi

  for key in S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY; do
    if [ "$(env_value "$cms_env" "$key")" != "$(env_value "$knowledge_env" "$key")" ]; then
      echo "ERROR: $key differs between $cms_env and $knowledge_env."
      echo "CONFIG_S3_BUCKET is set, so the Knowledge Service loads its config from cms-api's Silo and needs the same credentials. Copy $key from $cms_env into $knowledge_env."
      exit 1
    fi
  done
}

check_env_consistency apps/cms-api/.env.sample apps/cms-api/.env
check_env_consistency apps/frontend/.env.sample apps/frontend/.env
check_env_consistency apps/knowledge/.env.sample apps/knowledge/.env
if [ -x scripts/fill-env-from-ssm.sh ]; then
  scripts/fill-env-from-ssm.sh || true
fi
check_silo_credentials

MODE="dev"
YAGO_FLAG=""

for arg in "$@"; do
  case $arg in
    --with-yago)
      YAGO_FLAG="--profile yago"
      ;;
    test|dev)
      MODE="$arg"
      ;;
  esac
done

if [ "$MODE" = "test" ]; then
  echo "Starting Suwali in TEST mode..."
  docker compose -p suwali -f docker-compose-development.yml -f docker-compose-development-sidekiq.override.yml -f docker-compose-test.yml $YAGO_FLAG up --build --abort-on-container-exit --remove-orphans
else
  echo "Starting Suwali in DEV mode..."
  docker compose -p suwali -f docker-compose-development.yml -f docker-compose-development-sidekiq.override.yml $YAGO_FLAG up --build --abort-on-container-exit --remove-orphans
fi
