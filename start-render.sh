#!/bin/sh
set -eu

pin=${Game__AdminPin:-}
case "$pin" in
  ''|*[!0-9]*)
    printf >&2 '%s\n' 'Set Game__AdminPin to a 6–8 digit PIN in the service environment.'
    exit 1
    ;;
esac
if [ "${#pin}" -lt 6 ] || [ "${#pin}" -gt 8 ]; then
  printf >&2 '%s\n' 'Game__AdminPin must contain 6–8 digits.'
  exit 1
fi

exec dotnet /app/YearEndRanch.dll --urls "http://0.0.0.0:${PORT:-10000}"
