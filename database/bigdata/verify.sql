-- Each returned label indicates a failed business invariant. PostgreSQL checks keys during insertion.
WITH finals AS MATERIALIZED (
    SELECT n.tournament_id, m.winner_id FROM bracket_matches n JOIN matches m USING (match_id)
    WHERE n.round_index=4
), standings AS MATERIALIZED (
    SELECT tournament_id, count(*) AS teams, max(team_id) FILTER (WHERE final_rank=1) AS champion
    FROM tournament_standings GROUP BY tournament_id
)
SELECT 'registration_game_or_dates' AS failure WHERE EXISTS (
    SELECT 1 FROM tournament_registrations r JOIN tournaments t USING (tournament_id) JOIN teams e USING (team_id)
    WHERE e.game_id<>t.game_id OR r.submitted_at>t.roster_locked_at OR r.reviewed_at>t.roster_locked_at
)
UNION ALL
SELECT 'roster_not_approved_member' WHERE EXISTS (
    SELECT 1 FROM tournament_rosters s
    JOIN tournaments t USING (tournament_id)
    LEFT JOIN tournament_registrations r
      ON r.tournament_id=s.tournament_id AND r.team_id=s.team_id AND r.status='APPROVED'
    LEFT JOIN team_memberships m ON m.team_id=s.team_id AND m.user_id=s.user_id
      AND m.role_in_team='PLAYER' AND m.joined_date<=t.roster_locked_at::date
      AND (m.left_date IS NULL OR m.left_date>t.roster_locked_at::date)
    WHERE r.registration_id IS NULL OR m.membership_id IS NULL
)
UNION ALL
SELECT 'bracket_seed_or_advancement' WHERE EXISTS (
    SELECT 1 FROM bracket_matches n JOIN matches m USING (match_id)
    JOIN tournament_brackets b USING (bracket_id)
    LEFT JOIN bracket_matches nxt ON nxt.bracket_id=n.bracket_id
      AND nxt.round_index=n.next_round AND nxt.position=n.next_position
    LEFT JOIN matches destination ON destination.match_id=nxt.match_id
    WHERE (n.round_index=1 AND
           (m.team1_id IS DISTINCT FROM (b.team_order->>(2*n.position-2))::int OR
            m.team2_id IS DISTINCT FROM (b.team_order->>(2*n.position-1))::int))
       OR (n.next_slot IS NOT NULL AND m.winner_id IS DISTINCT FROM
           CASE WHEN n.next_slot=1 THEN destination.team1_id ELSE destination.team2_id END)
)
UNION ALL
SELECT 'match_dates_or_status' WHERE EXISTS (
    SELECT 1 FROM matches m JOIN tournaments t USING (tournament_id)
    WHERE m.scheduled_at::date NOT BETWEEN t.start_date AND t.end_date
       OR (m.status='COMPLETED' AND (t.status NOT IN ('ONGOING','COMPLETED') OR m.scheduled_at::date>%(as_of)s::date))
       OR (t.status='COMPLETED' AND m.status<>'COMPLETED')
)
UNION ALL
SELECT 'bo3_score_or_last_game' WHERE EXISTS (
    SELECT 1 FROM matches m LEFT JOIN match_games g USING (match_id)
    GROUP BY m.match_id
    HAVING count(g.game_no)<>m.score_team1+m.score_team2
        OR count(g.game_no) FILTER (WHERE g.winner_id=m.team1_id)<>m.score_team1
        OR count(g.game_no) FILTER (WHERE g.winner_id=m.team2_id)<>m.score_team2
        OR (m.status='COMPLETED' AND (
             greatest(m.score_team1,m.score_team2)<>2 OR least(m.score_team1,m.score_team2)>1
             OR max(g.winner_id) FILTER (WHERE g.game_no=m.score_team1+m.score_team2) IS DISTINCT FROM m.winner_id
             OR bool_or(g.winner_id IS DISTINCT FROM CASE WHEN g.score_team1>g.score_team2 THEN m.team1_id ELSE m.team2_id END)))
)
UNION ALL
-- Count mismatches to favor the full-scan join plan even when every standing is valid.
SELECT 'standings_champion_or_count' WHERE (
    SELECT count(*) FROM tournaments t LEFT JOIN finals f USING (tournament_id)
    LEFT JOIN standings s USING (tournament_id)
    WHERE f.tournament_id IS NULL
       OR coalesce(s.teams,0)<>CASE WHEN t.status='COMPLETED' THEN 16 ELSE 0 END
       OR (t.status='COMPLETED' AND s.champion IS DISTINCT FROM f.winner_id)
) > 0;
