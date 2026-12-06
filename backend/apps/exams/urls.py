from django.urls import path

from .views import (
    ExamDetailView,
    ExamLibraryListView,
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
    path("<uuid:pk>/related/", RelatedExamListView.as_view(), name="exam-related"),
]
