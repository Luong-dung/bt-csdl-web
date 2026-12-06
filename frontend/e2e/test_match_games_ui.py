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
        node = page.get_by_test_id(f"bracket-node-{mid}")
        expect(node.get_by_text("Đang tải điểm từng ván…")).to_be_visible()
        reads[0].fulfill(status=503, json={"detail": "Tạm thời quá tải"})
        expect(node.get_by_role("alert")).to_contain_text("Không tải được điểm từng ván")
        node.get_by_role("button", name="Thử lại").click()
    else:
        # Same series score, different game scores: the saved result must win the race.
        scores = [(11, 5), (3, 11), (11, 7)]
        _api_request(page, "PUT", result_url, token=token, data={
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
