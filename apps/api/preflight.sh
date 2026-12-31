#!/usr/bin/env bash
set +x
set -eu
cd "$(dirname "$0")"
unset LLM_API_KEY OPENAI_API_KEY PQC_PREFLIGHT_KEY PQC_PREFLIGHT_ONCE
case "${1-}" in
  "") exec go test -count=1 -v -run '^TestSyntheticSchedule$' ./internal/httpapi ;;
  --paid-once) ;;
  *) echo "Usage: bash preflight.sh [--paid-once]" >&2; exit 2 ;;
esac
if [[ -n ${CI-} || ! -t 0 || $# != 1 ]]; then
  echo "Paid mode requires an interactive local terminal outside CI." >&2
  exit 2
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
go test -c -tags providercheck -o "$tmp/check" ./internal/httpapi
"$tmp/check" -test.run '^TestSyntheticSchedule$' -test.count=1
echo 'One billable GPT-5.4 mini request with two synthetic findings. No automatic retry.'
read -r -s -p 'Dedicated test project API key (blank to abort): ' key
echo
[[ -n $key ]] || exit 2
PQC_PREFLIGHT_ONCE=yes PQC_PREFLIGHT_KEY="$key" "$tmp/check" -test.run '^TestOpenAIPreflight$' -test.count=1 -test.timeout=20s -test.v
