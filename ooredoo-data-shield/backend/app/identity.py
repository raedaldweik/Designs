"""Who is acting, and what that role may do.

Three identities, chosen by the client with the ``X-DS-User`` header:

* ``privacy``  - the Privacy Office (approver). Works on-prem; may do everything.
* ``engineer`` - Data Engineering. Works on-prem; prepares runs and edits a plan, cannot approve it,
  manage keys or decide a re-identification request.
* ``analyst``  - Analytics. Works on the protected copy only; never reaches a source, an original
  value, a key or a decision.

This is separation of roles, not authentication: the header is asserted by the client and trusted.
A deployment puts single sign-on in front and maps its groups onto these three roles. A request
without the header acts as the Privacy Office, which is what the engine did before roles existed.
"""
from __future__ import annotations

import re

from starlette.responses import JSONResponse

from . import config

HEADER = b"x-ds-user"
DEFAULT_USER = "privacy"

ROLES = {
    "privacy": {"role": "approver", "side": "on_prem"},
    "engineer": {"role": "engineer", "side": "on_prem"},
    "analyst": {"role": "analyst", "side": "cloud"},
}


def identities() -> list[dict]:
    return [
        {"id": "privacy", "name": config.approver_name(), "role": "approver", "role_label": config.approver_role(),
         "side": "on_prem", "can": "Prepares, approves, holds the keys and decides re-identification requests."},
        {"id": "engineer", "name": "Data Engineering", "role": "engineer", "role_label": "Engineer",
         "side": "on_prem", "can": "Connects sources, runs scans and edits a plan. Cannot approve it."},
        {"id": "analyst", "name": "Analytics", "role": "analyst", "role_label": "Analyst",
         "side": "cloud", "can": "Works on the protected copy only. Never sees a source, an original value or a key."},
    ]


def identity(user_id: str) -> dict:
    return next((i for i in identities() if i["id"] == user_id), identities()[0])


# ── what each role may not do ──
# The analyst is allow-listed (anything not named is refused), because the analyst sits outside
# the boundary: a new endpoint must be opened to them on purpose.
_ANALYST_ALLOW = [
    ("GET", r"/api/(health|overview|objectives|destinations|identity|settings)"),
    ("GET", r"/api/runs"),
    ("GET", r"/api/runs/[^/]+"),
    ("GET", r"/api/runs/[^/]+/(metadata|validation|risk|destination|events|events/list)"),
    ("GET", r"/api/(analytics|ml|insights|ask)(/.*)?"),
    ("GET", r"/api/graph"),
    ("GET", r"/api/reid/requests"),
    ("POST", r"/api/(ask|graph/ask|ml/train|reid/requests)"),
]
# The engineer is deny-listed: everything on-prem except the decisions.
_ENGINEER_DENY = [
    ("POST", r"/api/runs/[^/]+/(approve|reject)"),
    ("POST", r"/api/runs/[^/]+/standing-approval"),      # a standing approval is an approval
    ("POST", r"/api/documents/[^/]+/approve"),
    ("PATCH", r"/api/policy"),
    ("POST", r"/api/keys/.*"),
    ("POST", r"/api/reid/requests/[^/]+/(approve|reject)"),
    ("GET", r"/api/reid/requests/[^/]+/result.*"),
    ("POST", r"/api/(workspace|demo)/reset"),
]
_ANALYST_ALLOW = [(m, re.compile(p + r"/?\Z")) for m, p in _ANALYST_ALLOW]
_ENGINEER_DENY = [(m, re.compile(p + r"/?\Z")) for m, p in _ENGINEER_DENY]


def allowed(user_id: str, method: str, path: str, query: str = "") -> bool:
    role = ROLES.get(user_id, ROLES[DEFAULT_USER])["role"]
    if method in ("OPTIONS", "HEAD") or not path.startswith("/api/"):
        return True
    if role == "analyst":
        if "reveal=true" in query.lower() or "reveal=1" in query:
            return False
        return any(m == method and rx.match(path) for m, rx in _ANALYST_ALLOW)
    if role == "engineer":
        return not any(m == method and rx.match(path) for m, rx in _ENGINEER_DENY)
    return True


def refusal(user_id: str) -> dict:
    who = identity(user_id)
    if who["role"] == "analyst":
        message = "Analytics works on the protected copy only. This belongs to the on-prem side."
    else:
        message = f"This is a decision for {config.approver_name()}. {who['name']} can prepare it, not make it."
    return {"detail": {"code": "FORBIDDEN_ROLE", "message": message, "details": {"acting_as": who["id"], "role": who["role"]}}}


class IdentityMiddleware:
    """Pure ASGI (streaming responses untouched): resolve the acting identity, refuse what its role may not do."""

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.inner(scope, receive, send)
            return
        user_id = DEFAULT_USER
        for name, value in scope.get("headers", []):
            if name == HEADER:
                candidate = value.decode("latin-1").strip().lower()
                if candidate in ROLES:
                    user_id = candidate
        who = identity(user_id)
        token = config.set_acting(who["name"], who["role_label"])
        try:
            scope.setdefault("state", {})["ds_user"] = user_id
            if not allowed(user_id, scope["method"], scope["path"], scope.get("query_string", b"").decode("latin-1")):
                await JSONResponse(refusal(user_id), status_code=403)(scope, receive, send)
                return
            await self.inner(scope, receive, send)
        finally:
            config.reset_acting(token)


def acting_id(request) -> str:
    return getattr(request.state, "ds_user", None) or request.scope.get("state", {}).get("ds_user") or DEFAULT_USER


def acting(request) -> dict:
    return identity(acting_id(request))
