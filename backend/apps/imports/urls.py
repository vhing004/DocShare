from django.urls import path

from .views import (
    ImportSessionAnswerFileView,
    ImportSessionDetailView,
    ImportSessionListCreateView,
    ImportSessionPreviewHtmlView,
    ImportSessionPublishView,
    ImportSessionQuestionsView,
    ParsedQuestionDetailView,
    ParsedQuestionMergeNextView,
    ParsedQuestionReorderView,
)

urlpatterns = [
    path("", ImportSessionListCreateView.as_view(), name="import-list-create"),
    path("<uuid:pk>/", ImportSessionDetailView.as_view(), name="import-detail"),
    path(
        "<uuid:pk>/preview-html/",
        ImportSessionPreviewHtmlView.as_view(),
        name="import-preview-html",
    ),
    path("<uuid:pk>/publish/", ImportSessionPublishView.as_view(), name="import-publish"),
    path(
        "<uuid:pk>/answer-file/",
        ImportSessionAnswerFileView.as_view(),
        name="import-answer-file",
    ),
    path("<uuid:pk>/questions/", ImportSessionQuestionsView.as_view(), name="import-questions"),
    path(
        "<uuid:pk>/questions/reorder/",
        ParsedQuestionReorderView.as_view(),
        name="import-questions-reorder",
    ),
    path(
        "<uuid:pk>/questions/<int:qid>/",
        ParsedQuestionDetailView.as_view(),
        name="import-question-detail",
    ),
    path(
        "<uuid:pk>/questions/<int:qid>/merge-next/",
        ParsedQuestionMergeNextView.as_view(),
        name="import-question-merge-next",
    ),
]
