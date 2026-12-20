import pytest
from playwright.sync_api import Page, expect

from database_support import assign_tournament_referee
from helpers import login, wait_for_held_request
from test_bracket_create_ui import _setup_bracket_tournament
from test_bracket_view_ui import _create_bracket_via_api
from test_matches_ui import _api_request, _register_and_login_api
from test_tournaments import open_tournament


@pytest.mark.parametrize("source", ["bracket", "match"])
def test_referee_game_scores_and_public_results_at_390px(
    page: Page, api_base_url: str, demo_password: str, source: str
):
    ctx = _setup_bracket_tournament(page, api_base_url, demo_password, team_count=2, stage_names=("Final",))
    tid, token = ctx["tournament_id"], ctx["organizer_token"]
    url = f"{api_base_url}/tournaments/{tid}"
    bracket = _create_bracket_via_api(
        page, api_base_url, token, tid, ctx["stages"][0]["stage_id"], [team["team_id"] for team in ctx["teams"]]
    )
    match = bracket["matches"][0]["match"]
    mid = match["match_id"]
    result_url = f"{url}/matches/{mid}/result"
    _api_request(page, "POST", f"{url}/status", token=token, data={"status": "ONGOING"})
    _api_request(page, "POST", f"{url}/matches/{mid}/status", token=token, data={"status": "ONGOING"})
    referee, _ = _register_and_login_api(page, api_base_url, "bo-ref", demo_password)
    assign_tournament_referee(page, api_base_url, token, referee["username"], tid)

    page.locator(".profile").get_by_role("button", name="Đăng xuất").click()
    login(page, referee["username"], demo_password)
    open_tournament(page, str(tid), ctx["tournament_name"])
    page.set_viewport_size({"width": 390, "height": 844})
    page.get_by_test_id(f"{source}-result-btn-{mid}").click()
    form = page.get_by_test_id(f"{source}-result-form-{mid}")
    form.locator('[name="score_team1"]').fill("2")
    form.locator('[name="score_team2"]').fill("1")
    form.get_by_label("Nhập điểm từng ván").check()
    series_first = form.locator('[name="score_team1"]')
    series_second = form.locator('[name="score_team2"]')
    series_first.fill("5")
    series_second.fill("0")
    expect(form.get_by_text("Điểm từng ván chỉ hỗ trợ tối đa BO7")).to_be_visible()
    for wins, losses in ((1, 0), (3, 2), (4, 3), (2, 1)):
        series_first.fill(str(wins))
        series_second.fill(str(losses))
        table = form.get_by_role("table", name=f"BO{2 * wins - 1} · {wins + losses} ván đã đấu")
        expect(table.get_by_role("rowheader")).to_have_count(wins + losses)
    save = form.get_by_role("button", name="Xác nhận & Lưu kết quả")
    scores = [(13, 9), (8, 13), (13, 11)]
    for i, (a, b) in enumerate(scores, 1):
        form.get_by_label(f"Ván {i}, {match['team1']['name']}", exact=True).fill(str(a))
        form.get_by_label(f"Ván {i}, {match['team2']['name']}", exact=True).fill(str(b))
    last = form.get_by_label(f"Ván 3, {match['team2']['name']}", exact=True)
    last.fill("13")
    save.click()
    expect(form.get_by_role("alert")).to_contain_text("Ván 3 không thể hòa")
    last.fill("14")
    save.click()
    expect(form.get_by_role("alert")).to_contain_text("Số ván thắng")
    second_game = form.get_by_label(f"Ván 2, {match['team1']['name']}", exact=True)
    second_game.fill("15")
    save.click()
    expect(form.get_by_role("alert")).to_contain_text("phải thắng ván cuối")
    second_game.fill("8")
    last.fill("11")
    assert form.evaluate("e => e.scrollWidth <= e.clientWidth + 1")
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")

    if source == "bracket":
        # Hold a request to check the pending state, then simulate a permission failure.
        held = []
        page.route(result_url, lambda route: held.append(route), times=1)
        save.click()
        wait_for_held_request(page, held)
        expect(form.get_by_role("button", name="Đang lưu...")).to_be_disabled()
        held[0].fulfill(status=403, json={"detail": "Quyền nhập điểm đã thay đổi"})
        expect(form.get_by_role("alert")).to_have_text("Quyền nhập điểm đã thay đổi")
        expect(last).to_have_value("11")
        # A failed score read can be retried independently after the real PUT succeeds.
        reads = []
        page.route(f"{url}/match-games", lambda route: reads.append(route), times=1)
        save.click()
        wait_for_held_request(page, reads)
        bracket_status = page.get_by_test_id("bracket-game-scores-status")
        expect(bracket_status).to_contain_text("Đang tải điểm từng ván…")
        reads[0].fulfill(status=503, json={"detail": "Tạm thời quá tải"})
        expect(bracket_status).to_contain_text("Không tải được điểm từng ván")
        expect(page.locator('[role="alert"]').filter(has_text="Không tải được điểm từng ván")).to_have_count(1)
        bracket_status.get_by_role("button", name="Thử lại").click()
    else:
        # Same series score, different game scores: the saved result must win the race.
        scores = [(11, 5), (3, 11), (11, 7)]
        organizer_session = _api_request(
            page, "POST", f"{api_base_url}/auth/login",
            data={"username": "demo_organizer", "password": demo_password},
        )["access_token"]
        _api_request(page, "PUT", result_url, token=organizer_session, data={
            "score_team1": 2, "score_team2": 1, "games": [
                {"score_team1": a, "score_team2": b} for a, b in scores
            ],
        })
        with page.expect_response(lambda response: response.url == result_url and response.status == 409):
            save.click()
        expect(form.get_by_role("alert")).to_contain_text("không thể ghi đè")
        expect(last).to_have_value("11")
        form.get_by_role("button", name="Hủy").click()

    def check_both_views():
        for card in (page.get_by_test_id(f"match-card-{mid}"), page.get_by_test_id(f"bracket-node-{mid}")):
            card.get_by_text("Điểm từng ván (3)", exact=True).click()
            table = card.get_by_role("table", name=f"Điểm từng ván trận {mid}")
            expect(table.get_by_role("columnheader")).to_have_text(["Ván", match["team1"]["name"], match["team2"]["name"]])
            expect(table.get_by_role("cell")).to_have_text([str(n) for pair in scores for n in pair])
            assert table.evaluate("e => e.scrollWidth <= e.clientWidth + 1")

    check_both_views()
    page.reload()
    page.locator(".profile").get_by_role("button", name="Đăng xuất").click()
    page.locator(".auth-modal-close").click()
    open_tournament(page, str(tid), ctx["tournament_name"])
    check_both_views()
    expect(page.get_by_test_id(f"{source}-result-btn-{mid}")).to_have_count(0)


def test_bracket_game_scores_stay_open_when_filtering_or_paginating_matches(
    page: Page, api_base_url: str, demo_password: str
):
    ctx = _setup_bracket_tournament(
        page, api_base_url, demo_password, team_count=4, stage_names=("Group", "Playoffs")
    )
    tid, token = ctx["tournament_id"], ctx["organizer_token"]
    url = f"{api_base_url}/tournaments/{tid}"
    group_stage_id = ctx["stages"][0]["stage_id"]
    playoff_stage_id = ctx["stages"][1]["stage_id"]
    bracket = _create_bracket_via_api(
        page, api_base_url, token, tid, playoff_stage_id, [team["team_id"] for team in ctx["teams"]]
    )
    first_match = next(item["match"] for item in bracket["matches"] if item["round_index"] == 1)
    mid = first_match["match_id"]
    for i in range(8):
        _api_request(
            page,
            "POST",
            f"{url}/matches",
            token=token,
            data={
                "stage_id": group_stage_id,
                "round_no": i + 1,
                "team1_id": ctx["teams"][0]["team_id"],
                "team2_id": ctx["teams"][1]["team_id"],
            },
        )
    _api_request(page, "POST", f"{url}/status", token=token, data={"status": "ONGOING"})
    _api_request(page, "POST", f"{url}/matches/{mid}/status", token=token, data={"status": "ONGOING"})
    scores = [(13, 8), (7, 13), (13, 10)]
    _api_request(
        page,
        "PUT",
        f"{url}/matches/{mid}/result",
        token=token,
        data={
            "score_team1": 2,
            "score_team2": 1,
            "games": [{"score_team1": a, "score_team2": b} for a, b in scores],
        },
    )

    match_games_requests: list[str] = []
    page.on(
        "request",
        lambda req: match_games_requests.append(req.url) if req.url.endswith(f"/tournaments/{tid}/match-games") else None,
    )

    open_tournament(page, str(tid), ctx["tournament_name"])
    bracket_node = page.get_by_test_id(f"bracket-node-{mid}")
    bracket_details = bracket_node.locator("details.game-score-details")
    bracket_details.get_by_text("Điểm từng ván (3)", exact=True).click()
    expect(bracket_details).to_have_attribute("open", "")
    expect(bracket_node.get_by_role("table", name=f"Điểm từng ván trận {mid}")).to_be_visible()
    assert len(match_games_requests) == 1

    # Filtering the match list must keep bracket game details open without flashing "Đang tải..." or re-fetching.
    page.get_by_label("Lọc theo trạng thái trận").select_option("PENDING")
    expect(page.get_by_test_id(f"match-card-{mid}")).to_have_count(0)
    expect(page.get_by_text("Đang tải điểm từng ván…")).to_have_count(0)
    expect(bracket_details).to_have_attribute("open", "")
    expect(bracket_node.get_by_role("table", name=f"Điểm từng ván trận {mid}")).to_be_visible()
    assert len(match_games_requests) == 1

    # Clearing filter and switching to page 2 of matches must also keep bracket details open without loading flash.
    page.get_by_test_id("matches-filters").get_by_role("button", name="Xóa bộ lọc").click()
    pagination = page.get_by_test_id("matches-pagination")
    expect(pagination).to_be_visible()
    pagination.get_by_role("button").nth(1).click()
    expect(pagination).to_contain_text("Trang 2 / 2")
    expect(page.get_by_text("Đang tải điểm từng ván…")).to_have_count(0)
    expect(bracket_details).to_have_attribute("open", "")
    expect(bracket_node.get_by_role("table", name=f"Điểm từng ván trận {mid}")).to_be_visible()
    assert len(match_games_requests) == 1
