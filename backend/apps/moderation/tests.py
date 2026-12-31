from django.contrib.admin.sites import AdminSite
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import User, UserRole
from apps.documents.models import Document, DocumentVisibility
from apps.exams.models import Exam, ExamStatus, ExamVersion, Question
from apps.imports.models import QuestionType
from apps.moderation.admin import AdminLogAdmin
from apps.moderation.models import AdminLog, Report, ReportReason, ReportStatus, WarningSeverity


class ModerationFlowTests(APITestCase):
    """Kiểm thử luồng báo cáo vi phạm, tự ẩn, khôi phục và xử phạt."""

    def setUp(self):
        self.owner = User.objects.create_user(
            email="owner@example.com",
            password="Password123!",
            is_email_verified=True,
            role=UserRole.MEMBER,
        )
        self.moderator = User.objects.create_user(
            email="mod@example.com",
            password="Password123!",
            is_email_verified=True,
            role=UserRole.MODERATOR,
        )
        self.reporters = [
            User.objects.create_user(
                email=f"reporter{i}@example.com",
                password="Password123!",
                is_email_verified=True,
                role=UserRole.MEMBER,
            )
            for i in range(1, 6)
        ]

        self.document = Document.objects.create(
            owner=self.owner,
            title="Tài liệu ôn thi Toán 12",
            visibility=DocumentVisibility.PUBLIC,
            file_path="1/sample.pdf",
            original_filename="sample.pdf",
            file_size=1024,
            mime_type="application/pdf",
            sha256_hash="a" * 64,
        )
        self.exam = Exam.objects.create(
            owner=self.owner,
            title="Đề thi thử THPT Quốc gia",
            visibility=DocumentVisibility.PUBLIC,
            status=ExamStatus.PUBLISHED,
            question_count=1,
        )
        self.exam_version = ExamVersion.objects.create(
            exam=self.exam,
            version_number=1,
        )
        self.exam.current_version = 1
        self.exam.save(update_fields=["current_version"])
        self.question = Question.objects.create(
            exam_version=self.exam_version,
            order_index=1,
            question_type=QuestionType.SINGLE_CHOICE,
            content="2 + 2 bằng mấy?",
            correct_answer="B",
        )

    def test_create_report_and_prevent_self_or_duplicate(self):
        url = reverse("report-create")

        # Chặn tự báo cáo
        self.client.force_authenticate(user=self.owner)
        res_self = self.client.post(
            url,
            {
                "target_type": "exam",
                "target_id": str(self.exam.pk),
                "reason": ReportReason.SPAM,
            },
            format="json",
        )
        self.assertEqual(res_self.status_code, status.HTTP_400_BAD_REQUEST)

        # Báo cáo hợp lệ
        self.client.force_authenticate(user=self.reporters[0])
        res_ok = self.client.post(
            url,
            {
                "target_type": "question",
                "target_id": str(self.question.pk),
                "reason": ReportReason.MISLEADING,
                "description": "Đáp án bị nhầm",
            },
            format="json",
        )
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)
        self.assertFalse(res_ok.data["auto_hidden"])

        # Chặn báo cáo trùng khi đang pending
        res_dup = self.client.post(
            url,
            {
                "target_type": "question",
                "target_id": str(self.question.pk),
                "reason": ReportReason.MISLEADING,
            },
            format="json",
        )
        self.assertEqual(res_dup.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(
        LIMITS={
            "AUTO_HIDE_REPORT_COUNT": 3,
        }
    )
    def test_auto_hide_exam_and_dismiss_restore(self):
        url = reverse("report-create")
        last_report_id = None

        for idx in range(3):
            self.client.force_authenticate(user=self.reporters[idx])
            res = self.client.post(
                url,
                {
                    "target_type": "exam",
                    "target_id": str(self.exam.pk),
                    "reason": ReportReason.COPYRIGHT,
                },
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)
            last_report_id = res.data["report"]["id"]
            if idx < 2:
                self.assertFalse(res.data["auto_hidden"])
            else:
                self.assertTrue(res.data["auto_hidden"])

        self.exam.refresh_from_db()
        self.assertEqual(self.exam.visibility, DocumentVisibility.PRIVATE)
        self.assertTrue(AdminLog.objects.filter(action="report.auto_hide").exists())

        # Moderator bác bỏ -> khôi phục visibility ban đầu và đóng tất cả báo cáo cùng đối tượng
        self.client.force_authenticate(user=self.moderator)
        process_url = reverse("moderation-report-process", kwargs={"pk": last_report_id})
        res_dismiss = self.client.post(
            process_url,
            {"decision": "dismiss", "resolution_note": "Đề tự soạn hợp lệ."},
            format="json",
        )
        self.assertEqual(res_dismiss.status_code, status.HTTP_200_OK)
        self.assertTrue(res_dismiss.data["restored"])
        self.assertEqual(res_dismiss.data["closed_count"], 3)

        self.exam.refresh_from_db()
        self.assertEqual(self.exam.visibility, DocumentVisibility.PUBLIC)
        self.assertEqual(
            Report.objects.filter(
                object_id=str(self.exam.pk), status=ReportStatus.DISMISSED
            ).count(),
            3,
        )

    def test_resolve_with_warning_restrict_publish_and_ban(self):
        self.client.force_authenticate(user=self.reporters[0])
        res = self.client.post(
            reverse("report-create"),
            {
                "target_type": "document",
                "target_id": str(self.document.pk),
                "reason": ReportReason.COPYRIGHT,
            },
            format="json",
        )
        report_id = res.data["report"]["id"]

        # Moderator xác nhận vi phạm + hạn chế đăng công khai
        self.client.force_authenticate(user=self.moderator)
        res_resolve = self.client.post(
            reverse("moderation-report-process", kwargs={"pk": report_id}),
            {
                "decision": "resolve",
                "resolution_note": "Vi phạm bản quyền sách.",
                "warning_severity": WarningSeverity.RESTRICT_PUBLISH,
                "warning_days": 7,
            },
            format="json",
        )
        self.assertEqual(res_resolve.status_code, status.HTTP_200_OK)
        self.assertTrue(res_resolve.data["hidden"])
        self.assertTrue(res_resolve.data["warning_issued"])

        self.document.refresh_from_db()
        self.assertEqual(self.document.visibility, DocumentVisibility.PRIVATE)

        # Kiểm tra owner bị chặn đăng tài liệu public
        from apps.moderation.services import has_active_publish_restriction

        self.assertTrue(has_active_publish_restriction(self.owner))

        # Báo cáo user & ban tạm thời
        self.client.force_authenticate(user=self.reporters[1])
        res_user_rep = self.client.post(
            reverse("report-create"),
            {
                "target_type": "user",
                "target_id": str(self.owner.pk),
                "reason": ReportReason.SPAM,
            },
            format="json",
        )
        user_rep_id = res_user_rep.data["report"]["id"]

        self.client.force_authenticate(user=self.moderator)
        res_ban = self.client.post(
            reverse("moderation-report-process", kwargs={"pk": user_rep_id}),
            {
                "decision": "resolve",
                "resolution_note": "Spam liên tục.",
                "warning_severity": WarningSeverity.TEMP_BAN,
                "warning_days": 3,
            },
            format="json",
        )
        self.assertEqual(res_ban.status_code, status.HTTP_200_OK)
        self.owner.refresh_from_db()
        self.assertFalse(self.owner.is_active)

    def test_moderation_permissions_and_stats_and_admin_log_immutable(self):
        # Member thường bị 403
        self.client.force_authenticate(user=self.reporters[0])
        self.assertEqual(
            self.client.get(reverse("moderation-report-queue")).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get(reverse("moderation-stats")).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Moderator được phép 200
        self.client.force_authenticate(user=self.moderator)
        res_stats = self.client.get(reverse("moderation-stats"))
        self.assertEqual(res_stats.status_code, status.HTTP_200_OK)
        self.assertIn("pending_reports", res_stats.data)
        self.assertIn("public_exams", res_stats.data)

        # AdminLogAdmin phải read-only
        log_admin = AdminLogAdmin(AdminLog, AdminSite())
        self.assertFalse(log_admin.has_add_permission(None))
        self.assertFalse(log_admin.has_change_permission(None))
        self.assertFalse(log_admin.has_delete_permission(None))

    def test_strict_admin_only_user_management_and_logs(self):
        admin_user = User.objects.create_user(
            email="admin@example.com",
            password="Password123!",
            is_email_verified=True,
            role=UserRole.ADMIN,
        )

        users_url = reverse("admin-user-list")
        logs_url = reverse("moderation-logs")
        role_url = reverse("admin-user-role", kwargs={"pk": self.owner.pk})
        status_url = reverse("admin-user-status", kwargs={"pk": self.owner.pk})

        # Moderator bị chặn 403 khỏi các endpoint chỉ dành cho Admin
        self.client.force_authenticate(user=self.moderator)
        self.assertEqual(self.client.get(users_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get(logs_url).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.patch(role_url, {"role": UserRole.CONTRIBUTOR}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.patch(status_url, {"is_active": False}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Admin thao tác thành công
        self.client.force_authenticate(user=admin_user)
        self.assertEqual(self.client.get(users_url).status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(logs_url).status_code, status.HTTP_200_OK)

        res_role = self.client.patch(role_url, {"role": UserRole.CONTRIBUTOR}, format="json")
        self.assertEqual(res_role.status_code, status.HTTP_200_OK)
        self.owner.refresh_from_db()
        self.assertEqual(self.owner.role, UserRole.CONTRIBUTOR)

        res_ban = self.client.patch(
            status_url,
            {"is_active": False, "reason": "Khóa kiểm thử"},
            format="json",
        )
        self.assertEqual(res_ban.status_code, status.HTTP_200_OK)
        self.owner.refresh_from_db()
        self.assertFalse(self.owner.is_active)

        # Chặn admin tự đổi role hoặc tự khóa chính mình
        self_role_url = reverse("admin-user-role", kwargs={"pk": admin_user.pk})
        self_status_url = reverse("admin-user-status", kwargs={"pk": admin_user.pk})
        self.assertEqual(
            self.client.patch(self_role_url, {"role": UserRole.MEMBER}, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.patch(self_status_url, {"is_active": False}, format="json").status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertTrue(AdminLog.objects.filter(action="user.role_change").exists())
        self.assertTrue(AdminLog.objects.filter(action="user.ban").exists())

    def test_open_report_count_matches_dashboard_filter(self):
        for reporter, state in zip(self.reporters, ReportStatus.values, strict=False):
            self.client.force_authenticate(reporter)
            result = self.client.post(
                reverse("report-create"),
                {
                    "target_type": "exam",
                    "target_id": str(self.exam.pk),
                    "reason": ReportReason.SPAM,
                },
                format="json",
            )
            self.assertEqual(result.status_code, 201)
            Report.objects.filter(reporter=reporter).update(status=state)
        self.client.force_authenticate(self.moderator)
        stats = self.client.get(reverse("moderation-stats")).data
        reports = self.client.get(reverse("moderation-report-queue"), {"status": "active"}).data
        self.assertEqual(stats["pending_reports"], 2)
        self.assertEqual(reports["count"], stats["pending_reports"])
        self.assertEqual({r["status"] for r in reports["results"]}, {"pending", "reviewing"})
        self.assertIsNotNone(stats["oldest_report_at"])

    def test_dashboard_permissions_follow_current_role_with_same_access_token(self):
        from rest_framework_simplejwt.tokens import AccessToken

        token = AccessToken.for_user(self.moderator)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        for role, shared, admin_only in (
            (UserRole.ADMIN, 200, 200),
            (UserRole.MODERATOR, 200, 403),
            (UserRole.MEMBER, 403, 403),
        ):
            User.objects.filter(pk=self.moderator.pk).update(role=role)
            for name, expected in (
                ("moderation-stats", shared),
                ("moderation-report-queue", shared),
                ("moderation-exam-queue", shared),
                ("moderation-logs", admin_only),
                ("admin-user-list", admin_only),
            ):
                with self.subTest(role=role, endpoint=name):
                    self.assertEqual(self.client.get(reverse(name)).status_code, expected)

    def test_dashboard_counts_all_pending_exams_and_enforces_access(self):
        from apps.attempts.models import Attempt, AttemptStatus
        from apps.exams.models import ExamReviewStatus

        self.client.force_authenticate(self.owner)
        self.assertEqual(self.client.get("/api/moderation/stats/").status_code, 403)
        self.client.force_authenticate(self.moderator)
        for total in (0, 1, 20, 21, 43):
            count = Exam.objects.filter(review_status=ExamReviewStatus.PENDING_REVIEW).count()
            Exam.objects.bulk_create(
                [
                    Exam(
                        owner=self.owner,
                        title=f"Chờ {i}",
                        review_status=ExamReviewStatus.PENDING_REVIEW,
                    )
                    for i in range(count, total)
                ]
            )
            stats = self.client.get("/api/moderation/stats/").data
            self.assertEqual(stats["pending_exams"], total)
            first = self.client.get("/api/moderation/exams/").data
            self.assertEqual(first["count"], total)
            self.assertEqual(len(first["results"]), min(20, total))
        last = self.client.get("/api/moderation/exams/?page=3").data["results"]
        self.assertEqual(len(last), 3)
        url = f"/api/moderation/exams/{last[0]['id']}/review/"
        self.assertEqual(self.client.post(url, {"decision": "approve"}).status_code, 200)
        self.assertEqual(len(self.client.get("/api/moderation/exams/?page=3").data["results"]), 2)
        for state in AttemptStatus.values:
            Attempt.objects.create(
                user=self.owner, exam=self.exam, exam_version=self.exam_version, status=state
            )
        stats = self.client.get("/api/moderation/stats/").data
        self.assertEqual(stats["pending_exams"], 42)
        self.assertEqual(stats["total_attempts"], 3)
        self.assertEqual(stats["finished_attempts"], 2)
        self.assertEqual(stats["in_progress_attempts"], 1)
