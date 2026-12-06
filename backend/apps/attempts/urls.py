from django.urls import path

from .views import (
    AttemptAnswersSyncView,
    AttemptCheckQuestionView,
    AttemptDetailView,
    AttemptResultView,
    AttemptSubmitView,
    MyAttemptListView,
    StartAttemptView,
)

urlpatterns = [
    path("", StartAttemptView.as_view(), name="attempt-start"),
    path("mine/", MyAttemptListView.as_view(), name="attempt-mine"),
    path("<uuid:pk>/", AttemptDetailView.as_view(), name="attempt-detail"),
    path("<uuid:pk>/answers/", AttemptAnswersSyncView.as_view(), name="attempt-answers-sync"),
    path("<uuid:pk>/check-question/", AttemptCheckQuestionView.as_view(), name="attempt-check"),
    path("<uuid:pk>/submit/", AttemptSubmitView.as_view(), name="attempt-submit"),
    path("<uuid:pk>/result/", AttemptResultView.as_view(), name="attempt-result"),
]
