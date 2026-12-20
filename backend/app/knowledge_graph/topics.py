"""Topic extraction for the knowledge graph, memory and search.

The previous extractor kept any capitalized word ("Will" at the start of a
question became a graph node) and its fallback kept any word longer than three
letters ("much", "will"). This one splits the text on function words and keeps
the meaningful phrases between them, so "Will solid-state batteries reach cost
parity with lithium-ion by 2030?" yields solid-state batteries, cost parity,
lithium-ion. No external NLP dependency.
"""
from __future__ import annotations

import re
from typing import List

# Function words and generic question/verb words that never make a useful topic.
_STOP = set("""
a about above across after again against all almost also although always am among an and another any
anyone anything are around as at away back be became because become been before being below between
beyond both but by can cannot could did do does doing done down during each either else enough even
ever every few for from further get gets getting give given go goes going gone got had has have having
he her here hers herself him himself his how however i if in into is it its itself just least less
let like likely many may maybe me might more most much must my myself near need needs neither never
new next no nor not now of off often on once one only onto or other others our ours ourselves out over
own per perhaps rather really same shall she should since so some something soon still such than that
the their theirs them themselves then there these they this those though through thus to too toward
towards under until up upon us use used uses using very via was we were what whatever when where
whether which while who whom whose why will with within without would yes yet you your yours yourself
yourselves explain tell define describe compare versus vs best worst good bad better worse really
actually exactly real reach reaches reached happen happens cause causes caused make makes made affect
affects impact impacts work works way ways thing things lot lots kind kinds type types today currently
first second third pros cons future past present year years time times
two three four five six seven eight nine ten hundred thousand million billion
possible impossible true false correct fix important main major key big small
""".split())

_TOKEN = re.compile(r"[A-Za-z0-9][A-Za-z0-9\-'.]*[A-Za-z0-9]|[A-Za-z0-9]")


def _clean(word: str) -> str:
    return word.strip(".'-")


def _is_acronym(word: str) -> bool:
    return len(word) >= 2 and word.isupper() and word.isalpha()


def extract_topics(text: str, limit: int = 8) -> List[str]:
    """Meaningful topic phrases from a query or passage, most specific first."""
    phrases: list[list[tuple[str, bool]]] = []
    current: list[tuple[str, bool]] = []
    for i, raw in enumerate(_TOKEN.findall(text or "")):
        word = _clean(raw)
        # Capitalized mid-sentence = proper noun (Mars, Toyota): keep its case.
        proper = i > 0 and word[:1].isupper() and not word.isupper()
        low = word.lower()
        is_number = bool(re.fullmatch(r"[\d.,'-]+", word))
        if not word or is_number or low in _STOP or (len(word) < 3 and not _is_acronym(word)):
            if current:
                phrases.append(current)
                current = []
            continue
        current.append((word, proper))
        if len(current) == 4:          # cap phrase length
            phrases.append(current)
            current = []
    if current:
        phrases.append(current)

    out: list[str] = []
    seen: set[str] = set()
    for words in phrases:
        phrase = " ".join(w if (_is_acronym(w) or proper) else w.lower() for w, proper in words)
        key = phrase.lower()
        if key in seen or len(phrase) > 80:
            continue
        seen.add(key)
        out.append(phrase)
    # Multi-word and hyphenated phrases carry the most meaning: list them first.
    out.sort(key=lambda p: (" " not in p and "-" not in p))
    return out[:limit]
