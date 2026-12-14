#!/bin/sh
set -eu
compliance_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec python3 "$compliance_dir/release_gate.py" check --app 'KaiWriter' --repo "$compliance_dir/.." --manifest "$compliance_dir/policy.json" "$@"
