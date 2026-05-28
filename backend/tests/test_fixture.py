from __future__ import annotations

from app.designer.pipeline import load_fixture_puzzle


def test_fixture_validates() -> None:
    puzzle = load_fixture_puzzle()

    assert puzzle.metadata.title == "The Library Pass"
    assert len(puzzle.objects) == 5
    assert len(puzzle.locations) == 2
    assert [agent.agent_id for agent in puzzle.agents] == ["p1", "p2", "p3"]

