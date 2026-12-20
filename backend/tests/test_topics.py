from app.knowledge_graph.topics import extract_topics


def test_question_words_never_become_topics():
    for q, bad in [
        ("Will solid-state batteries reach cost parity with lithium-ion by 2030?", {"will", "Will", "reach"}),
        ("How much electricity will AI data centers use by 2030?", {"much", "will", "data", "how"}),
    ]:
        topics = extract_topics(q)
        assert topics and not (set(topics) & bad), topics


def test_keeps_meaningful_phrases_acronyms_and_proper_nouns():
    assert extract_topics("Will solid-state batteries reach cost parity with lithium-ion?") == [
        "solid-state batteries", "cost parity", "lithium-ion"]
    assert "AI data centers" in extract_topics("How much electricity will AI data centers use?")
    assert "Mars" in " ".join(extract_topics("Should we colonize Mars first?"))


def test_empty_input():
    assert extract_topics("") == [] and extract_topics(None) == []
