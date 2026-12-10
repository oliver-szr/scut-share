from collections import Counter
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

UsageFrequency = Literal["never", "one_or_two", "three_to_five", "six_plus"]
Willingness = Literal["yes", "depends", "no"]
PreferredScope = Literal["class", "dorm", "campus"]
Category = Literal["tools", "books", "sports", "electronics", "daily", "event"]
Channel = Literal["group_chat", "friends", "secondhand", "buy_new", "none"]
PainPoint = Literal["slow_response", "no_nearby", "no_tracking", "trust", "cost"]
Concern = Literal["damage", "overdue", "identity", "privacy", "handover"]
Feature = Literal["nearby", "status", "reminder", "double_confirm", "report", "history"]


class SurveyInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    usage_frequency: UsageFrequency
    common_categories: list[Category] = Field(min_length=1, max_length=6)
    current_channels: list[Channel] = Field(min_length=1, max_length=5)
    pain_points: list[PainPoint] = Field(min_length=1, max_length=5)
    willingness: Willingness
    concerns: list[Concern] = Field(min_length=1, max_length=5)
    preferred_scope: PreferredScope
    desired_features: list[Feature] = Field(min_length=1, max_length=6)
    open_comment: str | None = Field(default=None, max_length=500)
    consent: bool

    @field_validator("common_categories", "current_channels", "pain_points", "concerns", "desired_features")
    @classmethod
    def unique_choices(cls, value):
        if len(value) != len(set(value)):
            raise ValueError("同一选项不能重复提交")
        return value

    @field_validator("open_comment")
    @classmethod
    def clean_comment(cls, value):
        return value.strip() or None if value is not None else None

    @model_validator(mode="after")
    def require_consent(self):
        if not self.consent:
            raise ValueError("提交问卷前需要同意用于课程研究")
        return self


class SurveyResponse(BaseModel):
    id: int
    usage_frequency: UsageFrequency
    common_categories: list[Category]
    current_channels: list[Channel]
    pain_points: list[PainPoint]
    willingness: Willingness
    concerns: list[Concern]
    preferred_scope: PreferredScope
    desired_features: list[Feature]
    open_comment: str | None
    created_at: datetime
    updated_at: datetime

    @field_validator("created_at", "updated_at")
    @classmethod
    def utc_timestamp(cls, value):
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)


class CountItem(BaseModel):
    key: str
    count: int


class BorrowFunnel(BaseModel):
    total_requests: int
    approved_or_beyond: int
    borrowed_or_beyond: int
    completed: int
    canceled_or_rejected: int
    on_time_completed: int


class ResearchOverview(BaseModel):
    registered_users: int
    survey_responses: int
    usage_frequency: list[CountItem]
    willingness: list[CountItem]
    top_categories: list[CountItem]
    top_concerns: list[CountItem]
    borrow_funnel: BorrowFunnel
    borrow_event_count: int


def ranked_counts(values) -> list[CountItem]:
    return [CountItem(key=key, count=count) for key, count in Counter(values).most_common()]
