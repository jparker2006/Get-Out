from __future__ import annotations

from app.runtime.referee import Referee
from app.schemas.puzzle import Action, PuzzleSpec, ValidationReport


class Adversary:
    """Deterministic validation agent that tests the puzzle through the Referee."""

    def validate(self, puzzle: PuzzleSpec) -> ValidationReport:
        diagnostics: list[str] = []
        static_issues = self._check_combine_products(puzzle)
        static_issues.extend(self._check_hidden_leaks(puzzle))
        diagnostics.extend(static_issues)

        full_referee = Referee(puzzle)
        for step_index, action in enumerate(puzzle.solution_path):
            result = full_referee.apply(action)
            if not result.success:
                targets = ", ".join(action.targets) if action.targets else "(none)"
                args_str = ", ".join(f"{k}={v}" for k, v in action.args.items())
                detail = f"step #{step_index}: {action.actor} {action.verb} [{targets}]"
                if args_str:
                    detail += f" ({args_str})"
                diagnostics.append(f"Canonical action failed at {detail}: {result.message}")
                break

        solvable = full_referee.world.solved
        if not solvable:
            diagnostics.append("Canonical solution path did not satisfy the win condition.")

        solo_solvers: list[str] = []
        for view in puzzle.agents:
            solo_referee = Referee(puzzle)
            for original in puzzle.solution_path:
                solo_action = Action(
                    actor=view.agent_id,
                    verb=original.verb,
                    targets=original.targets,
                    args=original.args,
                )
                result = solo_referee.apply(solo_action)
                if not result.success:
                    break
            if solo_referee.world.solved:
                solo_solvers.append(view.agent_id)

        requires_cooperation = not solo_solvers
        if solo_solvers:
            diagnostics.append(f"Puzzle can be solved solo by: {', '.join(solo_solvers)}")

        return ValidationReport(
            verdict="pass" if solvable and requires_cooperation and not static_issues else "fail",
            solvable=solvable,
            requires_cooperation=requires_cooperation,
            diagnostics=diagnostics,
            solo_solvers=solo_solvers,
        )

    @staticmethod
    def _check_hidden_leaks(puzzle: PuzzleSpec) -> list[str]:
        issues: list[str] = []
        hidden_ids = {obj.id for obj in puzzle.objects if obj.properties.get("hidden") is True}
        for view in puzzle.agents:
            leaked = sorted(set(view.visible_object_ids) & hidden_ids)
            for object_id in leaked:
                issues.append(
                    f"hidden object '{object_id}' must not appear in {view.agent_id}'s visible_object_ids "
                    f"— it leaks the object before any reveal mechanism (combine/unlock/use) fires"
                )
        return issues

    @staticmethod
    def _check_combine_products(puzzle: PuzzleSpec) -> list[str]:
        issues: list[str] = []
        objects_by_id = {obj.id: obj for obj in puzzle.objects}
        combine_input_targets = {
            target
            for action in puzzle.solution_path
            if action.verb == "combine"
            for target in action.targets
        }
        product_ids: set[str] = set()
        for action in puzzle.solution_path:
            if action.verb != "combine":
                continue
            creates = action.args.get("creates")
            if isinstance(creates, str):
                product_ids.add(creates)
            else:
                for target_id in action.targets:
                    candidate = objects_by_id.get(target_id)
                    if candidate is None:
                        continue
                    inherited = candidate.properties.get("creates")
                    if isinstance(inherited, str):
                        product_ids.add(inherited)
        for product_id in product_ids:
            product = objects_by_id.get(product_id)
            if product is None:
                issues.append(
                    f"combine product '{product_id}' is not declared in PuzzleSpec.objects"
                )
                continue
            if product_id in combine_input_targets:
                issues.append(
                    f"combine product '{product_id}' cannot also appear as an input target of the same combine action"
                )
            if product.properties.get("hidden") is not True:
                issues.append(
                    f"combine product '{product_id}' must start with properties.hidden=true so it cannot be used before the combine action"
                )
        return issues

