from django.urls import path

from .views import (
    ExamDetailView,
    ExamEditorAnswerFileView,
    ExamEditorView,
    ExamLibraryListView,
    ExamQuestionCommentAuthorLikeView,
    ExamQuestionCommentsView,
    ExamSubmitReviewView,
    ExamSuggestionView,
    FeaturedExamListView,
    MyExamListView,
    RelatedExamListView,
)

urlpatterns = [
    path("", ExamLibraryListView.as_view(), name="exam-library"),
    path("featured/", FeaturedExamListView.as_view(), name="exam-featured"),
    path("suggestions/", ExamSuggestionView.as_view(), name="exam-suggestions"),
    path("mine/", MyExamListView.as_view(), name="exam-mine"),
    path("<uuid:pk>/", ExamDetailView.as_view(), name="exam-detail"),
    path("<uuid:pk>/editor/", ExamEditorView.as_view(), name="exam-editor"),
    path(
        "<uuid:pk>/editor/answer-file/",
        ExamEditorAnswerFileView.as_view(),
        name="exam-editor-answer-file",
    ),
    path("<uuid:pk>/comments/", ExamQuestionCommentsView.as_view(), name="exam-comments"),
    path(
        "<uuid:pk>/comments/<int:comment_id>/author-like/",
        ExamQuestionCommentAuthorLikeView.as_view(),
        name="exam-comment-author-like",
    ),
    path("<uuid:pk>/submit-review/", ExamSubmitReviewView.as_view(), name="exam-submit-review"),
    path("<uuid:pk>/related/", RelatedExamListView.as_view(), name="exam-related"),
]
