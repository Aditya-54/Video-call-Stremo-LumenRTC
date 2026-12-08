# Experiment results

This directory holds machine-readable output from the network experiment
lab (`experiments/network/`, methodology in `docs/experiments.md`).

Files are named `<scenario>_<baseline|lumenrtc>_<timestamp>.json` (raw
sampled telemetry, same shape as the telemetry schema in
`docs/protocol-contract.md`) plus a `summary.csv` per run with aggregate
metrics (avg/p95 FPS, avg bitrate, dropped-frame rate, freeze duration,
QoE score, recovery time, adaptation count).

Nothing is committed here yet — this directory is populated by actually
running experiments locally, which is a manual process (see
`docs/experiments.md`), not part of CI or normal app usage.
