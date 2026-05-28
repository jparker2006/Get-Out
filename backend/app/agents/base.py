from __future__ import annotations

import os
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any, TypeVar

from pydantic import BaseModel, ValidationError
from dotenv import load_dotenv

try:
    from anthropic import AsyncAnthropic
except ModuleNotFoundError:  # Allows non-agent tests before dependencies are installed.
    AsyncAnthropic = None  # type: ignore[assignment]


TModel = TypeVar("TModel", bound=BaseModel)
EmitCallback = Callable[[str, dict[str, Any]], Awaitable[None]]

APP_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = APP_DIR.parents[0]
PROMPT_DIR = APP_DIR / "prompts"
load_dotenv(BACKEND_DIR / ".env")

DEFAULT_MODEL = "claude-sonnet-4-6"
FALLBACK_MODELS = [
    "claude-sonnet-4-6",
    "claude-sonnet-4-5-20250929",
    "claude-sonnet-4-20250514",
    "claude-3-7-sonnet-latest",
    "claude-3-5-sonnet-latest",
]


@dataclass
class TokenUsage:
    input_tokens: int = 0
    output_tokens: int = 0

    def add_response_usage(self, usage: Any) -> None:
        self.input_tokens += int(getattr(usage, "input_tokens", 0) or 0)
        self.output_tokens += int(getattr(usage, "output_tokens", 0) or 0)


class BaseAgent:
    def __init__(
        self,
        *,
        name: str,
        prompt_name: str,
        model: str | None = None,
        emit: EmitCallback | None = None,
    ) -> None:
        if AsyncAnthropic is None:
            raise RuntimeError("The anthropic package is not installed. Install backend requirements first.")
        api_key = os.getenv("ANTHROPIC_API_KEY")
        if not api_key:
            raise RuntimeError("ANTHROPIC_API_KEY is required for agent calls.")

        self.name = name
        self.model = model or os.getenv("ANTHROPIC_MODEL") or DEFAULT_MODEL
        self.client = AsyncAnthropic(api_key=api_key)
        self.system_prompt = self._load_prompt(prompt_name)
        self.emit_callback = emit
        self.usage = TokenUsage()

    def _load_prompt(self, prompt_name: str) -> str:
        prompt_path = PROMPT_DIR / f"{prompt_name}.md"
        return prompt_path.read_text(encoding="utf-8")

    async def emit(self, event_type: str, payload: dict[str, Any]) -> None:
        if self.emit_callback:
            await self.emit_callback(event_type, {"agent": self.name, **payload})

    async def call(
        self,
        *,
        output_model: type[TModel],
        messages: list[dict[str, Any]],
        tool_name: str,
        tool_description: str,
        max_tokens: int = 4000,
    ) -> TModel:
        tools = [
            {
                "name": tool_name,
                "description": tool_description,
                "input_schema": output_model.model_json_schema(),
            }
        ]
        current_messages = list(messages)
        models_to_try = [self.model, *[item for item in FALLBACK_MODELS if item != self.model]]
        last_error: Exception | None = None

        for model in models_to_try:
            for attempt in range(1, 4):
                try:
                    response = await self.client.messages.create(
                        model=model,
                        max_tokens=max_tokens,
                        system=self.system_prompt,
                        messages=current_messages,
                        tools=tools,
                        tool_choice={"type": "tool", "name": tool_name},
                    )
                except Exception as exc:  # SDK exception classes vary across versions.
                    last_error = exc
                    if getattr(exc, "status_code", None) == 404:
                        break
                    raise

                self.model = model
                self.usage.add_response_usage(getattr(response, "usage", None))
                tool_input = self._extract_tool_input(response, tool_name)
                if tool_input is None:
                    current_messages.append(
                        {
                            "role": "user",
                            "content": f"No {tool_name} tool call was returned. Retry with only that tool call.",
                        }
                    )
                    continue

                try:
                    parsed = output_model.model_validate(tool_input)
                except ValidationError as exc:
                    last_error = exc
                    current_messages.append(
                        {
                            "role": "user",
                            "content": (
                                "The previous tool input failed schema validation. "
                                f"Attempt {attempt}/3 error:\n{exc}\n"
                                "Retry with corrected JSON for the same tool only."
                            ),
                        }
                    )
                    continue

                await self.emit(
                    "agent_thought" if self.name.startswith("player_") else "designer_message",
                    {
                        "tool": tool_name,
                        "tokens": {
                            "input": self.usage.input_tokens,
                            "output": self.usage.output_tokens,
                        },
                    },
                )
                return parsed

        if last_error:
            raise RuntimeError(f"{self.name} failed to produce valid {output_model.__name__}") from last_error
        raise RuntimeError(f"{self.name} failed before receiving a model response")

    def _extract_tool_input(self, response: Any, tool_name: str) -> dict[str, Any] | None:
        for block in getattr(response, "content", []):
            block_type = getattr(block, "type", None)
            block_name = getattr(block, "name", None)
            if block_type == "tool_use" and block_name == tool_name:
                tool_input = getattr(block, "input", None)
                return tool_input if isinstance(tool_input, dict) else None
        return None
