from rest_framework import generics
from rest_framework.permissions import IsAuthenticated

from apps.exams.models import Exam
from apps.exams.permissions import CanViewExam
from apps.exams.serializers import ExamDetailSerializer, ExamListSerializer


class MyExamListView(generics.ListAPIView):
    """GET /api/exams/mine/ — Danh sách đề thi do người dùng hiện tại tạo."""

    permission_classes = [IsAuthenticated]
    serializer_class = ExamListSerializer

    def get_queryset(self):
        return Exam.objects.filter(owner=self.request.user).select_related("owner")


class ExamDetailView(generics.RetrieveAPIView):
    """GET /api/exams/<id>/ — Chi tiết đề thi."""

    permission_classes = [CanViewExam]
    serializer_class = ExamDetailSerializer
    queryset = Exam.objects.select_related("owner")
