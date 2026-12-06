import pytest

from apps.attempts.services.grading import grade_question


@pytest.mark.parametrize(
    ("correct", "selected", "expected_ok", "expected_pts"),
    [
        ("A", "A", True, 1.0),
        ("B", " b ", True, 1.0),
        ("C", "D", False, 0.0),
        ("A", "", False, 0.0),
    ],
)
def test_grade_single_choice(correct, selected, expected_ok, expected_pts):
    res = grade_question(
        question_type="single_choice",
        correct_answer=correct,
        selected_answer=selected,
    )
    assert res.is_correct is expected_ok
    assert res.earned_points == expected_pts


def test_grade_multiple_choice_all_or_nothing():
    res_ok = grade_question(
        question_type="multiple_choice",
        correct_answer="A,C",
        selected_answer="c, a",
    )
    assert res_ok.is_correct is True
    assert res_ok.earned_points == 1.0

    res_partial = grade_question(
        question_type="multiple_choice",
        correct_answer="A,C",
        selected_answer="A",
        multiple_choice_mode="all_or_nothing",
    )
    assert res_partial.is_correct is False
    assert res_partial.earned_points == 0.0


def test_grade_multiple_choice_partial():
    res_half = grade_question(
        question_type="multiple_choice",
        correct_answer="A,C",
        selected_answer="A",
        multiple_choice_mode="partial",
    )
    assert res_half.is_correct is False
    assert res_half.earned_points == 0.5

    res_penalty_floor = grade_question(
        question_type="multiple_choice",
        correct_answer="A,C",
        selected_answer="B,D",
        multiple_choice_mode="partial",
    )
    assert res_penalty_floor.is_correct is False
    assert res_penalty_floor.earned_points == 0.0


@pytest.mark.parametrize(
    ("selected", "expected_ok", "expected_pts"),
    [
        ("T,F,T,F", True, 1.0),
        ("Đ,S,Đ,S", True, 1.0),
        ("T,F,T,T", False, 0.5),
        ("T,F,F,T", False, 0.25),
        ("T,T,F,T", False, 0.1),
        ("F,T,F,T", False, 0.0),
        ("", False, 0.0),
    ],
)
def test_grade_true_false_group(selected, expected_ok, expected_pts):
    res = grade_question(
        question_type="true_false_group",
        correct_answer="T,F,T,F",
        selected_answer=selected,
    )
    assert res.is_correct is expected_ok
    assert res.earned_points == expected_pts


@pytest.mark.parametrize(
    ("correct", "selected", "expected_ok"),
    [
        ("3.14|3,14", " 3,14 ", True),
        ("Hà Nội", "  hà   nội ", True),
        ("42", "42", True),
        ("42", "43", False),
        ("42", "", False),
    ],
)
def test_grade_fill_blank(correct, selected, expected_ok):
    res = grade_question(
        question_type="fill_blank",
        correct_answer=correct,
        selected_answer=selected,
    )
    assert res.is_correct is expected_ok
    assert res.earned_points == (1.0 if expected_ok else 0.0)
