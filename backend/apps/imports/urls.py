from django.urls import path

from .views import (
    ImportSessionDetailView,
    ImportSessionListCreateView,
    ImportSessionQuestionsView,
)

urlpatterns = [
    path("", ImportSessionListCreateView.as_view(), name="import-list-create"),
    path("<uuid:pk>/", ImportSessionDetailView.as_view(), name="import-detail"),
    path("<uuid:pk>/questions/", ImportSessionQuestionsView.as_view(), name="import-questions"),
]
