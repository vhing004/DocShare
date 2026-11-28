import pytest
from django.urls import reverse
from rest_framework.test import APIClient


@pytest.mark.django_db
def test_health_check_endpoint():
    """Kiểm tra endpoint /api/health/ phản hồi hợp lệ."""
    client = APIClient()
    url = reverse("health-check")
    response = client.get(url)
    assert response.status_code in (200, 503)
    data = response.json()
    assert "status" in data
    assert "db" in data
    assert "redis" in data
    assert "celery" in data
