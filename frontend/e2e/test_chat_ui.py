"""W49-03 Browser E2E: Floating Chatbot Widget UI with mocked chat API.

Validates:
1. Hidden cleanly when GET /api/v1/chat/status returns 503 or {"enabled": false},
   while the rest of the application keeps working normally.
2. Visible when enabled, operates anonymously (never sends Authorization header),
   shows loading indicator, prevents double-submit while in-flight, and reuses
   session_id across turns.
3. Answer links (#<tournament_id>) navigate directly to real tournament detail
   and bracket sections without false-positive linking on rank text ("hạng #1").
4. Error & retry states: 429 rate limit with Retry-After, 503 transient AI overload
   + retry recovery without duplicating user bubble, and mid-session 503 disabled
   ("Chatbot chưa được bật trên máy chủ.") hiding the chat widget.
5. Responsive 390x844 mobile viewport with chat open produces zero overflow.
"""
import json

from playwright.sync_api import Page, Route, expect

from helpers import wait_for_held_request
from test_bracket_create_ui import _setup_bracket_tournament
from test_bracket_view_ui import _create_bracket_via_api


def test_chat_widget_hidden_when_status_503_or_disabled(
    page: Page,
    app_base_url: str,
):
    # 1. GET /chat/status -> 503 keeps chat hidden & app usable
    def status_503(route: Route) -> None:
        route.fulfill(
            status=503,
            content_type="application/json",
            body=json.dumps({"detail": "Chatbot chưa được bật trên máy chủ."}),
        )

    page.route("**/api/v1/chat/status", status_503)
    try:
        page.goto(app_base_url)
        expect(page.locator("#tournaments")).to_be_visible()
        expect(page.locator('[data-testid="chat-widget"]')).to_have_count(0)
        expect(page.locator('[data-testid="chat-toggle-btn"]')).to_have_count(0)
    finally:
        page.unroute("**/api/v1/chat/status", status_503)

    # 2. GET /chat/status -> {"enabled": false} keeps chat hidden
    def status_false(route: Route) -> None:
        route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps({"enabled": False}),
        )

    page.route("**/api/v1/chat/status", status_false)
    try:
        page.reload()
        expect(page.locator("#tournaments")).to_be_visible()
        expect(page.locator('[data-testid="chat-widget"]')).to_have_count(0)
    finally:
        page.unroute("**/api/v1/chat/status", status_false)


def test_chat_widget_flow_links_dedup_retry_503_hide_and_390px(
    page: Page,
    app_base_url: str,
    api_base_url: str,
    demo_password: str,
):
    # Prepare a real tournament + bracket so answer links open real UI sections
    ctx = _setup_bracket_tournament(
        page,
        api_base_url,
        demo_password,
        team_count=4,
        stage_names=("Playoffs",),
        lock_roster=True,
    )
    tid = ctx["tournament_id"]
    tname = ctx["tournament_name"]
    token = ctx["organizer_token"]
    stage_id = ctx["stages"][0]["stage_id"]
    team_ids = [tm["team_id"] for tm in ctx["teams"]]
    _create_bracket_via_api(page, api_base_url, token, tid, stage_id, team_ids)

    # Logout to verify anonymous visitor usage with JWT absent
    page.get_by_role("button", name="Đăng xuất").click()
    expect(page.locator("[data-testid='sidebar-login']")).to_be_visible()
    close_btn = page.locator(".auth-modal-close")
    if close_btn.is_visible():
        close_btn.click()

    def status_enabled(route: Route) -> None:
        route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps({"enabled": True}),
        )

    page.route("**/api/v1/chat/status", status_enabled)
    try:
        page.reload()
        toggle_btn = page.locator('[data-testid="chat-toggle-btn"]')
        expect(toggle_btn).to_be_visible()
        toggle_btn.click()

        panel = page.locator('[data-testid="chat-panel"]')
        expect(panel).to_be_visible()
        expect(panel.locator('[data-testid="chat-empty-state"]')).to_be_visible()

        # 1. Blank question validation blocks API call cleanly
        panel.locator('[data-testid="chat-input"]').fill("   ")
        panel.locator('[data-testid="chat-send-btn"]').click()
        expect(panel.locator('[data-testid="chat-form-error"]')).to_be_visible()

        # 2. Loading + double-submit guard + session_id + tournament/bracket links
        held_chat_routes: list[Route] = []
        recorded_requests: list[dict] = []

        def hold_first_chat(route: Route) -> None:
            req = route.request
            assert "authorization" not in {k.lower() for k in req.headers}, (
                "Chat request must not leak Authorization header"
            )
            recorded_requests.append(json.loads(req.post_data or "{}"))
            held_chat_routes.append(route)

        page.route("**/api/v1/chat", hold_first_chat)
        try:
            panel.locator('[data-testid="chat-input"]').fill(
                "Giải đấu mới nhất có bracket chưa?"
            )
            panel.locator('[data-testid="chat-send-btn"]').click()

            wait_for_held_request(page, held_chat_routes, expected_count=1)
            expect(panel.locator('[data-testid="chat-loading"]')).to_be_visible()
            expect(panel.locator('[data-testid="chat-send-btn"]')).to_be_disabled()

            # Duplicate Enter while in-flight -> still strictly 1 HTTP call
            panel.locator('[data-testid="chat-input"]').press("Enter")
            page.wait_for_timeout(120)
            assert len(recorded_requests) == 1
            assert recorded_requests[0].get("session_id") is None

            answer_text = (
                f"Giải {tname} (#{tid}) đã tạo nhánh đấu "
                "(tạm tính hạng #1 chưa chốt)."
            )
            held_chat_routes[0].fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({
                    "session_id": "sess-w49-e2e-0001",
                    "answer": answer_text,
                    "tools_used": ["search_tournaments"],
                }),
            )
        finally:
            page.unroute("**/api/v1/chat", hold_first_chat)

        expect(panel.locator('[data-testid="chat-loading"]')).to_have_count(0)
        assistant_msg = panel.locator('[data-testid="chat-message-assistant-1"]')
        expect(assistant_msg).to_be_visible()
        expect(
            assistant_msg.locator('[data-testid="chat-tools-used"]')
        ).to_contain_text("search_tournaments")

        # Rank "#1" must NOT create a false-positive tournament #1 link
        if tid != 1:
            expect(
                assistant_msg.locator('[data-testid="chat-open-tournament-1"]')
            ).to_have_count(0)

        # Click "Xem bracket #{tid}" link and confirm real bracket opens
        bracket_link = assistant_msg.locator(f'[data-testid="chat-open-bracket-{tid}"]')
        expect(bracket_link).to_be_visible()
        bracket_link.click()
        expect(page.locator(".tournament-detail")).to_contain_text(tname)
        expect(
            page.get_by_test_id("tournament-bracket-section").get_by_role("heading", level=4)
        ).to_be_in_viewport()

        # 3. Subsequent question reuses session_id, retries 503 & 429 cleanly
        call_sequence = {"step": 0}
        sent_sessions: list[str | None] = []

        def chat_error_then_retry(route: Route) -> None:
            body = json.loads(route.request.post_data or "{}")
            sent_sessions.append(body.get("session_id"))
            call_sequence["step"] += 1
            step = call_sequence["step"]
            if step == 1:
                route.fulfill(
                    status=503,
                    headers={"Retry-After": "2"},
                    content_type="application/json",
                    body=json.dumps(
                        {"detail": "Dịch vụ AI đang quá tải, vui lòng thử lại."}
                    ),
                )
            elif step == 2:
                route.fulfill(
                    status=429,
                    headers={"Retry-After": "5"},
                    content_type="application/json",
                    body=json.dumps(
                        {"detail": "Bạn hỏi nhanh quá, đợi một chút rồi hỏi tiếp nhé."}
                    ),
                )
            else:
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    body=json.dumps({
                        "session_id": "sess-w49-e2e-0001",
                        "answer": f"Đã cập nhật kết quả giải #{tid}.",
                        "tools_used": [],
                    }),
                )

        page.route("**/api/v1/chat", chat_error_then_retry)
        try:
            panel.locator('[data-testid="chat-input"]').fill("Hỏi lại trạng thái giải")
            panel.locator('[data-testid="chat-send-btn"]').click()

            expect(panel.locator('[data-testid="chat-error-banner"]')).to_contain_text(
                "Dịch vụ AI đang quá tải"
            )
            expect(panel).to_be_visible()
            expect(panel.locator(".chat-bubble-row.is-user")).to_have_count(2)

            # Retry #1 -> hits 429 Retry-After without duplicating user bubble
            panel.locator('[data-testid="chat-retry-btn"]').click()
            expect(panel.locator('[data-testid="chat-error-banner"]')).to_contain_text(
                "Bạn hỏi nhanh quá"
            )
            expect(panel.locator(".chat-bubble-row.is-user")).to_have_count(2)

            # Retry #2 -> succeeds 200 and preserves session_id across retries
            panel.locator('[data-testid="chat-retry-btn"]').click()
            expect(panel.locator('[data-testid="chat-error-banner"]')).to_have_count(0)
            expect(
                panel.locator('[data-testid="chat-message-assistant-3"]')
            ).to_contain_text(f"Đã cập nhật kết quả giải #{tid}.")
            expect(panel.locator(".chat-bubble-row.is-user")).to_have_count(2)
            assert sent_sessions == ["sess-w49-e2e-0001"] * 3
        finally:
            page.unroute("**/api/v1/chat", chat_error_then_retry)

        # 4. Responsive 390x844 mobile viewport -> zero horizontal overflow
        page.set_viewport_size({"width": 390, "height": 844})
        expect(panel).to_be_visible()
        has_overflow = page.evaluate(
            "document.documentElement.scrollWidth > window.innerWidth"
        )
        assert not has_overflow, "Chat UI overflows horizontally at 390px viewport"

        # 5. Mid-session 503 disabled response hides widget cleanly
        def chat_disabled_503(route: Route) -> None:
            route.fulfill(
                status=503,
                content_type="application/json",
                body=json.dumps({"detail": "Chatbot chưa được bật trên máy chủ."}),
            )

        page.route("**/api/v1/chat", chat_disabled_503)
        try:
            panel.locator('[data-testid="chat-input"]').fill(
                "Thử khi máy chủ tắt chatbot"
            )
            panel.locator('[data-testid="chat-send-btn"]').click()
            expect(page.locator('[data-testid="chat-widget"]')).to_have_count(0)
            expect(page.locator("#tournaments")).to_be_visible()
        finally:
            page.unroute("**/api/v1/chat", chat_disabled_503)
    finally:
        page.unroute("**/api/v1/chat/status", status_enabled)
