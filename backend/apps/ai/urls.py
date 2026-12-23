from django.urls import path

from apps.ai.views import AIQuotaView, ExplainQuestionView

urlpatterns = [
    path("explain-question/", ExplainQuestionView.as_view(), name="ai-explain-question"),
    path("quota/", AIQuotaView.as_view(), name="ai-quota"),
]
