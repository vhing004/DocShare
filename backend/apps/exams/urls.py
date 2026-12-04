from django.urls import path

from .views import ExamDetailView, MyExamListView

urlpatterns = [
    path("mine/", MyExamListView.as_view(), name="exam-mine"),
    path("<uuid:pk>/", ExamDetailView.as_view(), name="exam-detail"),
]
