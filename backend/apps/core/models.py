from django.db import models
from django.utils import timezone


class TimeStampedModel(models.Model):
    """Base model: tự động thêm created_at và updated_at cho mọi model kế thừa."""

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class SoftDeleteQuerySet(models.QuerySet):
    """QuerySet hỗ trợ xóa mềm."""

    def alive(self):
        """Chỉ lấy bản ghi chưa bị xóa."""
        return self.filter(is_deleted=False)

    def deleted(self):
        """Chỉ lấy bản ghi đã bị xóa."""
        return self.filter(is_deleted=True)

    def delete(self):
        """Override: xóa mềm thay vì xóa thật khi gọi .delete() trên queryset."""
        return self.update(is_deleted=True, deleted_at=timezone.now())

    def hard_delete(self):
        """Xóa thật khỏi DB — chỉ dùng trong admin khi thật sự cần."""
        return super().delete()


class SoftDeleteManager(models.Manager):
    """Manager mặc định: lọc bỏ bản ghi đã xóa mềm."""

    def get_queryset(self):
        return SoftDeleteQuerySet(self.model, using=self._db).alive()

    def with_deleted(self):
        """Lấy tất cả kể cả đã xóa — dùng trong admin."""
        return SoftDeleteQuerySet(self.model, using=self._db)

    def only_deleted(self):
        """Chỉ lấy bản ghi đã xóa."""
        return SoftDeleteQuerySet(self.model, using=self._db).deleted()


class SoftDeleteModel(TimeStampedModel):
    """
    Base model với xóa mềm.

    Dùng cho nội dung công khai: đề thi, tài liệu — để phục vụ
    khiếu nại bản quyền, kiểm duyệt và khôi phục khi cần.
    """

    is_deleted = models.BooleanField(default=False, db_index=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = SoftDeleteManager()

    class Meta:
        abstract = True

    def delete(self, using=None, keep_parents=False):
        """Xóa mềm: đánh dấu thay vì xóa khỏi DB."""
        self.is_deleted = True
        self.deleted_at = timezone.now()
        self.save(update_fields=["is_deleted", "deleted_at"])

    def hard_delete(self):
        """Xóa thật — chỉ dùng trong trường hợp đặc biệt (vi phạm nặng)."""
        super().delete()

    def restore(self):
        """Khôi phục bản ghi đã xóa mềm."""
        self.is_deleted = False
        self.deleted_at = None
        self.save(update_fields=["is_deleted", "deleted_at"])
