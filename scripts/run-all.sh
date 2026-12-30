#!/usr/bin/env bash
# Prepares every sample file through the running app's own API, one agent step at a time.
for id in "$@"; do
  for s in read gaps appetite brief; do
    a=$(date +%s)
    r=$(curl -s --max-time 400 -X POST -H "content-type: application/json" -d "{\"step\":\"$s\"}" "${BASE:-http://localhost:3210}/api/submissions/$id/run" | cut -c1-300)
    echo "$id $s $(( $(date +%s)-a ))s $r"
    case "$r" in *error*) sleep 5; r=$(curl -s --max-time 400 -X POST -H "content-type: application/json" -d "{\"step\":\"$s\"}" "${BASE:-http://localhost:3210}/api/submissions/$id/run" | cut -c1-300); echo "$id $s retry $r";; esac
  done
done
echo ALLDONE
