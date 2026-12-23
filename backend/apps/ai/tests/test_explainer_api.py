from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from django.core.cache import cache
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import User, UserRole
from apps.ai.models import AIExplanationCache, AIUsageLog, AIUsageStatus
from apps.ai.services.cache_key import build_question_content_hash
from apps.ai.services.quota import record_global_budget_usage, record_user_token_usage
from apps.attempts.models import Attempt, AttemptAnswer, AttemptMode, AttemptStatus
from apps.documents.models import DocumentVisibility
from apps.exams.models import Exam, ExamOption, ExamStatus, ExamVersion, Question


def _create_exam_with_question(
    owner: User, explanation: str = ""
) -> tuple[Exam, ExamVersion, Question]:
    exam = Exam.objects.create(
        owner=owner,
        title="Đề Toán kiểm thử AI",
        visibility=DocumentVisibility.PUBLIC,
        status=ExamStatus.PUBLISHED,
        question_count=1,
    )
    version = ExamVersion.objects.create(exam=exam, version_number=1)
    question = Question.objects.create(
        exam_version=version,
        order_index=1,
        content="1 + 1 bằng mấy?",
        correct_answer="B",
        explanation=explanation,
    )
    ExamOption.objects.create(
        question=question, label="A", content="1", is_correct=False, order_index=1
    )
    ExamOption.objects.create(
        question=question, label="B", content="2", is_correct=True, order_index=2
    )
    ExamOption.objects.create(
        question=question, label="C", content="3", is_correct=False, order_index=3
    )
    return exam, version, question


def _mock_litellm_response(text: str = "Vì 1 + 1 = 2 nên đáp án đúng là B."):
    return SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=text))],
        usage=SimpleNamespace(prompt_tokens=120, completion_tokens=80),
        model="gemini/gemini-1.5-flash",
    )


@pytest.mark.django_db
class TestExplainQuestionAPI:
    def setup_method(self):
        cache.clear()
        self.client = APIClient()
        self.owner = User.objects.create_user(
            email="owner_ai@example.com",
            password="Password123!",
            role=UserRole.CONTRIBUTOR,
            is_email_verified=True,
        )
        self.student = User.objects.create_user(
            email="student_ai@example.com",
            password="Password123!",
            role=UserRole.MEMBER,
            is_email_verified=True,
        )
        self.other_student = User.objects.create_user(
            email="other_ai@example.com",
            password="Password123!",
            role=UserRole.MEMBER,
            is_email_verified=True,
        )
        self.url = reverse("ai-explain-question")

    def test_requires_authentication(self):
        _, _, question = _create_exam_with_question(self.owner)
        res = self.client.post(self.url, {"question_id": question.id}, format="json")
        assert res.status_code == 401

    def test_blocks_in_progress_exam_attempt(self):
        exam, version, question = _create_exam_with_question(self.owner)
        attempt = Attempt.objects.create(
            user=self.student,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.EXAM,
            status=AttemptStatus.IN_PROGRESS,
        )
        self.client.force_authenticate(user=self.student)
        res = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt.id)},
            format="json",
        )
        assert res.status_code == 403
        assert res.data["code"] == "AI_FORBIDDEN"

    def test_blocks_unchecked_practice_question_and_allows_checked(self):
        exam, version, question = _create_exam_with_question(
            self.owner, explanation="Lời giải có sẵn."
        )
        attempt = Attempt.objects.create(
            user=self.student,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.PRACTICE,
            status=AttemptStatus.IN_PROGRESS,
        )
        self.client.force_authenticate(user=self.student)

        res_blocked = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt.id)},
            format="json",
        )
        assert res_blocked.status_code == 403

        AttemptAnswer.objects.create(
            attempt=attempt,
            question=question,
            selected_answer="B",
            is_correct=True,
        )
        res_ok = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt.id)},
            format="json",
        )
        assert res_ok.status_code == 200
        assert res_ok.data["source"] == "question_db"
        assert res_ok.data["explanation"] == "Lời giải có sẵn."

    @patch("apps.ai.services.gateway.litellm.completion")
    def test_tier_1_question_db_skips_llm(self, mock_completion, settings):
        settings.AI_API_KEY = "test-key"
        exam, version, question = _create_exam_with_question(
            self.owner, explanation="Đáp án B đúng vì 1+1=2."
        )
        attempt = Attempt.objects.create(
            user=self.student,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.EXAM,
            status=AttemptStatus.SUBMITTED,
        )
        self.client.force_authenticate(user=self.student)
        res = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt.id)},
            format="json",
        )
        assert res.status_code == 200
        assert res.data["source"] == "question_db"
        assert res.data["cache_hit"] is True
        assert mock_completion.call_count == 0

    @patch("apps.ai.services.gateway.litellm.completion")
    def test_tier_3_calls_llm_and_tier_2_serves_cache_to_other_user(
        self, mock_completion, settings
    ):
        settings.AI_API_KEY = "test-key"
        mock_completion.return_value = _mock_litellm_response()

        exam, version, question = _create_exam_with_question(self.owner)
        attempt1 = Attempt.objects.create(
            user=self.student,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.EXAM,
            status=AttemptStatus.SUBMITTED,
        )
        attempt2 = Attempt.objects.create(
            user=self.other_student,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.EXAM,
            status=AttemptStatus.SUBMITTED,
        )

        # Lần 1: gọi LLM và lưu cache
        self.client.force_authenticate(user=self.student)
        res1 = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt1.id)},
            format="json",
        )
        assert res1.status_code == 200
        assert res1.data["source"] == "ai"
        assert res1.data["cache_hit"] is False
        assert res1.data["quota"]["used_today"] == 200
        assert mock_completion.call_count == 1
        assert AIExplanationCache.objects.count() == 1

        # Lần 2 từ user khác: trúng Redis cache, không gọi LLM, không trừ quota user 2
        self.client.force_authenticate(user=self.other_student)
        res2 = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt2.id)},
            format="json",
        )
        assert res2.status_code == 200
        assert res2.data["source"] == "cache"
        assert res2.data["cache_hit"] is True
        assert res2.data["quota"]["used_today"] == 0
        assert mock_completion.call_count == 1

        # Xóa Redis -> fallback trúng PostgreSQL AIExplanationCache
        cache_obj = AIExplanationCache.objects.get(
            content_hash=build_question_content_hash(question)
        )
        assert cache_obj.hit_count == 1
        cache.clear()
        res3 = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt2.id)},
            format="json",
        )
        assert res3.status_code == 200
        assert res3.data["source"] == "cache"
        assert mock_completion.call_count == 1
        cache_obj.refresh_from_db()
        assert cache_obj.hit_count == 2

    def test_returns_503_when_api_key_missing(self, settings):
        settings.AI_API_KEY = ""
        exam, version, question = _create_exam_with_question(self.owner)
        attempt = Attempt.objects.create(
            user=self.student,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.EXAM,
            status=AttemptStatus.SUBMITTED,
        )
        self.client.force_authenticate(user=self.student)
        res = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt.id)},
            format="json",
        )
        assert res.status_code == 503
        assert res.data["code"] == "AI_NOT_CONFIGURED"

    def test_returns_429_when_user_quota_or_global_budget_exceeded(self, settings):
        settings.AI_API_KEY = "test-key"
        settings.LIMITS = {**settings.LIMITS, "AI_DAILY_TOKENS_MEMBER": 100}
        exam, version, question = _create_exam_with_question(self.owner)
        attempt = Attempt.objects.create(
            user=self.student,
            exam=exam,
            exam_version=version,
            mode=AttemptMode.EXAM,
            status=AttemptStatus.SUBMITTED,
        )
        self.client.force_authenticate(user=self.student)

        record_user_token_usage(self.student.id, 100)
        res_user = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt.id)},
            format="json",
        )
        assert res_user.status_code == 429
        assert res_user.data["code"] == "AI_QUOTA_EXCEEDED"
        assert AIUsageLog.objects.filter(status=AIUsageStatus.QUOTA_EXCEEDED).exists()

        # Reset quota user nhưng ép vượt global budget
        settings.LIMITS = {**settings.LIMITS, "AI_DAILY_TOKENS_MEMBER": 50_000}
        settings.AI_BUDGET_HARD_LIMIT_USD = 1.0
        record_global_budget_usage(Decimal("1.5"))
        res_budget = self.client.post(
            self.url,
            {"question_id": question.id, "attempt_id": str(attempt.id)},
            format="json",
        )
        assert res_budget.status_code == 429
        assert res_budget.data["code"] == "AI_BUDGET_EXCEEDED"
        assert AIUsageLog.objects.filter(status=AIUsageStatus.BUDGET_EXCEEDED).exists()

    def test_quota_endpoint(self):
        self.client.force_authenticate(user=self.student)
        res = self.client.get(reverse("ai-quota"))
        assert res.status_code == 200
        assert res.data["daily_limit"] == 50_000
        assert res.data["used_today"] == 0
        assert res.data["remaining"] == 50_000
