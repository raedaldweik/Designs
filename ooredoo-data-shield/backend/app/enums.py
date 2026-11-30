"""Shared vocabulary (mirrors src/lib/types.ts)."""
from __future__ import annotations

# HASH / MASK / ENCRYPT are the three protection methods offered to the analyst.
# RETAIN keeps a value as-is; REDACT (full removal) stays available through the API.
ACTIONS = ("HASH", "MASK", "ENCRYPT", "REDACT", "RETAIN")
METHODS = ("HASH", "MASK", "ENCRYPT")
CLASSIFICATIONS = ("C0", "C1", "C2", "C3", "C4")

SEVERITY_ORDER = {"CRITICAL": 4, "HIGH": 3, "MEDIUM": 2, "LOW": 1, "NONE": 0}

INFO_LABELS = {
    "PERSON_NAME": "Person name",
    "PHONE_NUMBER": "Phone number",
    "EMAIL_ADDRESS": "E-mail address",
    "CREDIT_CARD_NUMBER": "Credit card number",
    "DATE_OF_BIRTH": "Date of birth",
    "IP_ADDRESS": "IP address",
    "CUSTOM_QATAR_ID": "Qatar ID (custom, synthetic format)",
    "CUSTOM_SUBSCRIBER_ID": "Subscriber ID (custom)",
    "CUSTOM_IMEI": "IMEI (custom)",
    "CUSTOM_IMSI": "IMSI (custom)",
    "CUSTOM_PAYMENT_REFERENCE": "Payment reference (custom)",
    "LOCATION": "Location",
    "NON_SENSITIVE": "Non-sensitive",
    "UNKNOWN_REVIEW": "Unclassified — needs review",
    "FREE_TEXT": "Residual free text",
}

CUSTOM_TYPES = {
    "CUSTOM_QATAR_ID", "CUSTOM_SUBSCRIBER_ID", "CUSTOM_IMEI", "CUSTOM_IMSI", "CUSTOM_PAYMENT_REFERENCE",
}

NON_SENSITIVE_TYPES = {"NON_SENSITIVE", "FREE_TEXT"}

DEFAULT_SEVERITY = {
    "CUSTOM_QATAR_ID": "CRITICAL",
    "CREDIT_CARD_NUMBER": "CRITICAL",
    "PERSON_NAME": "HIGH",
    "PHONE_NUMBER": "HIGH",
    "EMAIL_ADDRESS": "HIGH",
    "DATE_OF_BIRTH": "HIGH",
    "CUSTOM_IMEI": "HIGH",
    "CUSTOM_IMSI": "HIGH",
    "LOCATION": "HIGH",
    "CUSTOM_SUBSCRIBER_ID": "MEDIUM",
    "CUSTOM_PAYMENT_REFERENCE": "MEDIUM",
    "IP_ADDRESS": "MEDIUM",
    "UNKNOWN_REVIEW": "MEDIUM",
    "NON_SENSITIVE": "NONE",
    "FREE_TEXT": "NONE",
}

STAGES = (
    ("source", "Source"),
    ("scan", "Scan & Classify"),
    ("recommend", "Recommend"),
    ("review", "Human Review"),
    ("transform", "Transform"),
    ("publish", "Publish"),
)

ACTIVE_STATES = {"SCANNING", "TRANSFORMING", "VALIDATING", "PUBLISHING"}

OBJECTIVES = {
    "churn_analytics": {
        "label": "Customer churn analytics",
        "description": "Understand why subscribers leave: plan, tenure, spend, network quality and support history, joined across tables on a pseudonymous subscriber key.",
        "rationale": "Churn analytics needs behavioural features and a stable way to link a subscriber across tables. It does not need names, contact details, government IDs, payment instruments or device identifiers, so those are masked and the subscriber ID is replaced by a keyed pseudonym.",
        "default_dataset": "churn_analytics",
        "highlights": [
            "Subscriber ID → keyed-hash pseudonym (joins preserved)",
            "Names, phone, national ID, cards, DOB → masked; e-mail → encrypted",
            "Plan, tenure, spend, usage and support metrics retained",
        ],
    },
    "network_optimization": {
        "label": "Network optimisation",
        "description": "Analyse usage, dropped calls and device mix per region to prioritise network investment.",
        "rationale": "Network optimisation benefits from stable device and session pseudonyms to follow quality over time, while customer identity and contact details are irrelevant and masked.",
        "default_dataset": "network_optimization",
        "highlights": [
            "IMEI / IMSI / IP → keyed-hash pseudonyms for device-level trends",
            "Customer identity and contact data → masked",
            "Usage, dropped calls, network type and coarse region retained",
        ],
    },
    "revenue_analytics": {
        "label": "Revenue analytics",
        "description": "Track billing amounts, payment methods and payment status by plan and region.",
        "rationale": "Revenue analytics works on amounts, dates, methods and statuses. A pseudonymous payment reference supports reconciliation and de-duplication; customer identity is not required.",
        "default_dataset": "revenue_analytics",
        "highlights": [
            "Payment reference → keyed-hash pseudonym for reconciliation",
            "Card test values and identity fields → masked",
            "Amounts, dates, methods and statuses retained",
        ],
    },
    "support_analytics": {
        "label": "Support analytics",
        "description": "Study ticket categories, resolution times and satisfaction while keeping safe ticket text usable.",
        "rationale": "Support analytics keeps issue categories, timings and the non-sensitive part of ticket notes. Sensitive spans inside free text are transformed in place so the remaining context stays useful.",
        "default_dataset": "support_analytics",
        "highlights": [
            "Sensitive spans inside ticket notes → masked in place",
            "Categories, resolution time and satisfaction retained",
            "Subscriber ID → keyed-hash pseudonym",
        ],
    },
    "custom": {
        "label": "Custom objective",
        "description": "Describe a bounded business purpose. The churn-analytics defaults apply and the hard policy gate cannot be loosened.",
        "rationale": "A custom objective is recorded for the audit trail only. It is never interpreted as instructions and cannot override the hard policy gate; the default plan applies until an analyst changes a method.",
        "default_dataset": "custom_objective",
        "highlights": [
            "Conservative default plan applies",
            "Hard policy limits stay in force",
            "Free-text purpose is stored, never executed",
        ],
    },
}

DESTINATION_LABELS = {
    "sqlite": "Protected SQLite (local demo)",
    "file": "Protected file export",
    "bigquery": "Google BigQuery",
}
