"""Synthetic name lists.

Used both by the seed generator and by the PERSON_NAME dictionary detector.
These are common given/family names combined at random — no list of real people.
"""
from __future__ import annotations

FIRST_NAMES = (
    "Ahmed", "Mohammed", "Khalid", "Omar", "Yousef", "Hamad", "Nasser", "Saeed", "Tariq", "Faisal",
    "Abdullah", "Ibrahim", "Salem", "Rashid", "Majid", "Jassim", "Hassan", "Ali", "Mubarak", "Sultan",
    "Fatima", "Aisha", "Maryam", "Noora", "Layla", "Sara", "Hessa", "Noura", "Reem", "Dana",
    "Lulwa", "Amna", "Shaikha", "Hind", "Mona", "Rania", "Salma", "Zainab", "Huda", "Jawaher",
    "Arjun", "Priya", "Rahul", "Anita", "Vikram", "Deepa", "Sanjay", "Kavita", "Maria", "Jose",
    "Carlos", "Elena", "Miguel", "Sofia", "Daniel", "Laura", "James", "Emma", "Oliver", "Charlotte",
    "Liam", "Noah", "Chloe", "Mei", "Kenji", "Yuki", "Amara", "Kwame", "Zara", "Tunde",
)

LAST_NAMES = (
    "Al-Sayed", "Al-Mansoori", "Al-Kuwari", "Al-Marri", "Al-Naimi", "Al-Sulaiti", "Al-Mohannadi",
    "Al-Hajri", "Al-Dosari", "Al-Kaabi", "Al-Emadi", "Al-Obaidli", "Al-Jaber", "Al-Khater", "Al-Malki",
    "Al-Shammari", "Hassan", "Mahmoud", "Saleh", "Haddad", "Khoury", "Farouk", "Ibrahim", "Khan",
    "Sharma", "Patel", "Nair", "Menon", "Iyer", "Fernandes", "Santos", "Garcia", "Reyes", "Cruz",
    "Smith", "Jones", "Taylor", "Wilson", "Lewis", "Walker", "Okafor", "Mensah", "Tanaka", "Chen",
    "Wang", "Kim", "Park",
)

FIRST_SET = frozenset(FIRST_NAMES)
LAST_SET = frozenset(LAST_NAMES)
