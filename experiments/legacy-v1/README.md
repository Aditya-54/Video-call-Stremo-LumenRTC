# LumenRTC v1 (archived prototype)

This directory preserves the original LumenRTC prototype: a Node.js/Express/
Socket.io signaling relay (`signaling/`) plus a Python client (`python_src/`,
built on `aiortc` + OpenCV + `onnxruntime`) that was distributed as a
PyInstaller `.exe` (`build_exe.py`, `zip_package.*`, `run_lumenrtc.bat`,
`README_FRIEND.txt`) requiring local installation on the end user's machine.

It is kept for reference and git history — it is **not** a runtime dependency
of the current product. See [`docs/architecture-evolution.md`](../../docs/architecture-evolution.md)
for why this design was replaced.

Nothing in this directory is maintained, tested, or deployed going forward.
