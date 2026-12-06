from django.contrib import admin
from django.urls import include, path

from apps.accounts.urls import auth_urlpatterns, user_urlpatterns

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("apps.core.urls")),
    path("api/auth/", include(auth_urlpatterns)),
    path("api/users/", include(user_urlpatterns)),
    path("api/documents/", include("apps.documents.urls")),
    path("api/imports/", include("apps.imports.urls")),
    path("api/exams/", include("apps.exams.urls")),
    path("api/attempts/", include("apps.attempts.urls")),
]
