"""Shared envelope validation for all LumenRTC websocket consumers.

Contract (docs/protocol-contract.md): every message, both directions, is
``{"type": "<string>", "payload": {}}``. The server rejects — and logs, but
never crashes the consumer over — any message that:
  - is not valid JSON,
  - has an unknown `type` for that route,
  - is missing `payload`,
  - exceeds 16KB.
"""

from __future__ import annotations

import json
import logging

from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.conf import settings

logger = logging.getLogger("lumenrtc.signaling")


class ValidatingJsonWebsocketConsumer(AsyncJsonWebsocketConsumer):
    """Base consumer enforcing the envelope contract before dispatch.

    Subclasses set ``allowed_client_types`` and implement
    ``dispatch_message(msg_type, payload)``.
    """

    allowed_client_types: frozenset[str] = frozenset()

    # Set by `reject()` in consumers.py: the socket was accepted only to
    # deliver a 44xx close code, so anything the client sends is dropped.
    rejected: bool = False

    async def receive(self, text_data=None, bytes_data=None, **kwargs) -> None:
        if self.rejected:
            return
        if bytes_data is not None:
            await self.send_error("UNSUPPORTED_FRAME", "Binary frames are not supported.")
            return
        if text_data is None:
            await self.send_error("INVALID_ENVELOPE", "Empty message.")
            return
        if len(text_data.encode("utf-8")) > settings.WS_MAX_MESSAGE_BYTES:
            await self.send_error("MESSAGE_TOO_LARGE", "Message exceeds the 16KB limit.")
            return
        try:
            content = json.loads(text_data)
        except (json.JSONDecodeError, TypeError, ValueError):
            await self.send_error("INVALID_JSON", "Message is not valid JSON.")
            return
        await self.receive_json(content, **kwargs)

    async def receive_json(self, content, **kwargs) -> None:
        if not isinstance(content, dict) or "type" not in content or "payload" not in content:
            await self.send_error(
                "INVALID_ENVELOPE", 'Message must be {"type": <string>, "payload": {}}.'
            )
            return
        msg_type = content["type"]
        payload = content["payload"]
        if not isinstance(msg_type, str) or msg_type not in self.allowed_client_types:
            logger.info("Rejecting unknown/disallowed ws message type=%r", msg_type)
            await self.send_error("UNKNOWN_TYPE", f"Unknown message type: {msg_type!r}")
            return
        try:
            await self.dispatch_message(msg_type, payload)
        except Exception:  # noqa: BLE001 - never let a bad message kill the socket
            logger.exception("Error handling ws message type=%s", msg_type)
            await self.send_error("INTERNAL_ERROR", "Failed to process message.")

    async def dispatch_message(self, msg_type: str, payload: dict) -> None:
        raise NotImplementedError

    async def send_error(self, code: str, message: str) -> None:
        await self.send_json({"type": "error", "payload": {"code": code, "message": message}})
