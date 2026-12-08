#!/usr/bin/env bash
# Reproducible network impairment scenarios for the LumenRTC network experiment
# lab (see docs/experiments.md). Linux-only (uses tc/netem), requires root.
#
# Usage:
#   sudo ./netem-scenarios.sh <interface> <scenario> [apply|clear]
#
# Example:
#   sudo ./netem-scenarios.sh eth0 C apply
#   sudo ./netem-scenarios.sh eth0 C clear
#
# Not required for normal app startup or CI — a manual tool for the
# experiment lab only.

set -euo pipefail

IFACE="${1:-}"
SCENARIO="${2:-}"
ACTION="${3:-apply}"

if [[ -z "$IFACE" || -z "$SCENARIO" ]]; then
  echo "Usage: $0 <interface> <A|B|C|D> [apply|clear]" >&2
  exit 1
fi

clear_qdisc() {
  tc qdisc del dev "$IFACE" root 2>/dev/null || true
}

if [[ "$ACTION" == "clear" ]]; then
  clear_qdisc
  echo "Cleared netem qdisc on $IFACE"
  exit 0
fi

clear_qdisc

case "$SCENARIO" in
  A)
    # Baseline healthy network: 50ms RTT (25ms each way), 0% loss
    tc qdisc add dev "$IFACE" root netem delay 25ms 5ms 0% loss 0%
    ;;
  B)
    # Mild congestion: 100ms RTT, 5% loss, moderate jitter
    tc qdisc add dev "$IFACE" root netem delay 50ms 15ms distribution normal loss 5%
    ;;
  C)
    # Sustained degradation: 150ms RTT, 10% loss, moderate jitter
    tc qdisc add dev "$IFACE" root netem delay 75ms 20ms distribution normal loss 10%
    ;;
  D)
    # Severe degradation: 200ms RTT, 15% loss, high jitter
    tc qdisc add dev "$IFACE" root netem delay 100ms 40ms distribution normal loss 15%
    ;;
  *)
    echo "Unknown scenario: $SCENARIO (expected A, B, C, or D)" >&2
    echo "Scenarios E (sudden bandwidth drop) and F (recovery) are time-varying" >&2
    echo "and are applied by re-running this script with a different scenario" >&2
    echo "mid-call rather than as a single static qdisc." >&2
    exit 1
    ;;
esac

echo "Applied scenario $SCENARIO to $IFACE"
tc qdisc show dev "$IFACE"
