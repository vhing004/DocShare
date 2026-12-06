from django.contrib.postgres.operations import TrigramExtension, UnaccentExtension
from django.db import migrations


class Migration(migrations.Migration):
    """Kích hoạt pg_trgm, unaccent và tạo GIN trigram index phục vụ tìm kiếm tiếng Việt."""

    dependencies = [
        ("exams", "0001_initial"),
        ("documents", "0001_initial"),
    ]

    operations = [
        TrigramExtension(),
        UnaccentExtension(),
        migrations.RunSQL(
            sql="""
            CREATE OR REPLACE FUNCTION immutable_unaccent(text)
            RETURNS text
            LANGUAGE sql
            IMMUTABLE
            PARALLEL SAFE
            STRICT
            AS $$
                SELECT public.unaccent('public.unaccent', $1);
            $$;

            CREATE INDEX IF NOT EXISTS idx_exams_title_unaccent_trgm
                ON exams USING gin (immutable_unaccent(title) gin_trgm_ops);

            CREATE INDEX IF NOT EXISTS idx_exams_desc_unaccent_trgm
                ON exams USING gin (immutable_unaccent(description) gin_trgm_ops);

            CREATE INDEX IF NOT EXISTS idx_questions_content_unaccent_trgm
                ON exam_questions USING gin (immutable_unaccent(content) gin_trgm_ops);

            CREATE INDEX IF NOT EXISTS idx_documents_title_unaccent_trgm
                ON documents_document USING gin (immutable_unaccent(title) gin_trgm_ops);
            """,
            reverse_sql="""
            DROP INDEX IF EXISTS idx_documents_title_unaccent_trgm;
            DROP INDEX IF EXISTS idx_questions_content_unaccent_trgm;
            DROP INDEX IF EXISTS idx_exams_desc_unaccent_trgm;
            DROP INDEX IF EXISTS idx_exams_title_unaccent_trgm;
            DROP FUNCTION IF EXISTS immutable_unaccent(text);
            """,
        ),
    ]
