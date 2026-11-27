"""Uniform API error: every error body is {"detail": {"code", "message", "extra"?}}."""
from __future__ import annotations


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, extra: dict | None = None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.extra = extra

    def body(self) -> dict:
        detail: dict = {"code": self.code, "message": self.message}
        if self.extra:
            detail["extra"] = self.extra
        return {"detail": detail}


def not_found(what: str) -> ApiError:
    return ApiError(404, "NOT_FOUND", f"{what} was not found.")


def invalid_state(message: str, state: str | None = None) -> ApiError:
    return ApiError(409, "INVALID_STATE", message, {"state": state} if state else None)
