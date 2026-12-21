-- Each batch is atomic. Hand out disjoint IDs by tournament so results are independent of batch size.
CREATE TEMP TABLE sim_tournament ON COMMIT DROP AS
SELECT i AS tid, g.game_id, g.game_no,
       CASE WHEN mod(i,100)=0 THEN 'UPCOMING' WHEN mod(i,200)=1 THEN 'ONGOING'
            WHEN mod(i,200)=2 THEN 'CANCELLED' ELSE 'COMPLETED' END AS status,
       %(as_of)s::date + CASE WHEN mod(i,100)=0 THEN 14+mod(i,15) WHEN mod(i,200)=1 THEN -1
                              WHEN mod(i,200)=2 THEN -7 ELSE -5-mod(i,1825) END AS start_date,
       ((hashtextextended(i::text,%(seed)s) & 2147483647) %% %(teams_per_game)s)::int AS first_team
FROM generate_series(%(first)s,%(last)s) AS s(i)
JOIN (
    SELECT (row_number() OVER (ORDER BY slug) - 1)::int AS game_no, game_id
    FROM games WHERE slug IN ('league-of-legends','valorant','arena-of-valor','free-fire')
) g ON g.game_no=mod(i-1,4);

INSERT INTO tournaments (tournament_id, game_id, area_id, name, format, start_date, end_date,
                         status, description, created_by, roster_locked_at, roster_locked_by, created_at, data_source)
SELECT tid, game_id, area_id,
       'SIM ' || (ARRAY['Mua Sao','Song Xanh','May Bac','Gio Dem','Trang Non','Bien Xa'])[1+mod(tid,6)] || ' Cup ' || tid,
       'SINGLE_ELIM', start_date, start_date+3, status,
       (ARRAY['Giai tap huan theo nhanh loai truc tiep.','Su kien giao huu giua cac hoc vien gia lap.',
              'Cup theo mua danh cho cac doi tong hop.','Giai mo rong cua cum cong dong gia lap.'])[1+mod(tid/6,4)]
       || ' 16 doi, BO3. Du lieu tong hop W49-06.', 1,
       CASE WHEN status='UPCOMING' THEN %(as_of)s::date ELSE start_date-1 END, 1,
       LEAST(start_date-20,%(as_of)s::date-10), 'synthetic'
FROM sim_tournament
JOIN competition_areas ON code=(ARRAY['VN','GLOBAL','APAC','VN-HCM'])[1+mod(tid/4,4)];

CREATE TEMP TABLE sim_entry ON COMMIT DROP AS
SELECT tid, p, t.game_no*%(teams_per_game)s + 1 + mod(first_team+mod((p-1)*7,20),%(teams_per_game)s) AS team_id,
       CASE WHEN p<=16 THEN 'APPROVED' WHEN p<=18 THEN 'REJECTED'
            WHEN p=19 THEN 'CANCELLED' WHEN status='UPCOMING' THEN 'PENDING' ELSE 'REJECTED' END AS state,
       LEAST(start_date-8,%(as_of)s::date-4) AS submitted
FROM sim_tournament t CROSS JOIN generate_series(1,20) AS s(p);
CREATE UNIQUE INDEX ON sim_entry(tid,p);

INSERT INTO tournament_registrations
(tournament_id, team_id, status, submitted_by, submitted_at, reviewed_by, reviewed_at,
 rejection_reason, cancelled_by, cancelled_at)
SELECT tid, team_id, state, (team_id-1)*8+3, submitted,
       CASE WHEN state IN ('APPROVED','REJECTED') THEN 1 END,
       CASE WHEN state IN ('APPROVED','REJECTED') THEN submitted+1 END,
       CASE WHEN state='REJECTED' THEN 'Khong du tieu chi gia lap' END,
       CASE WHEN state='CANCELLED' THEN (team_id-1)*8+3 END,
       CASE WHEN state='CANCELLED' THEN submitted+2 END
FROM sim_entry;

INSERT INTO tournament_rosters (tournament_id, team_id, user_id, role_in_team, display_name)
SELECT entry.tid, entry.team_id, u.user_id, 'PLAYER', u.real_name
FROM sim_entry entry CROSS JOIN generate_series(1,5) AS s(player)
JOIN users u ON u.user_id=(entry.team_id-1)*8+3+player
WHERE entry.p<=16;

INSERT INTO stages (stage_id,tournament_id,name,sequence_order)
SELECT tid,tid,'Nhanh loai truc tiep',1 FROM sim_tournament;

INSERT INTO role_assignments (user_id,role_id,scope_type,scope_id,granted_by,granted_at)
SELECT 2,r.role_id,'TOURNAMENT',tid,1,LEAST(start_date-1,%(as_of)s::date)
FROM sim_tournament CROSS JOIN roles r WHERE r.role_name='REFEREE';

INSERT INTO tournament_brackets (bracket_id,tournament_id,stage_id,team_count,round_count,team_order,created_by,created_at)
SELECT e.tid,e.tid,e.tid,16,4,json_agg(e.team_id ORDER BY e.p),1,
       CASE WHEN t.status='UPCOMING' THEN %(as_of)s::date ELSE t.start_date-1 END
FROM sim_entry e JOIN sim_tournament t ON t.tid=e.tid
WHERE e.p<=16 GROUP BY e.tid,t.start_date,t.status;

CREATE TEMP TABLE sim_match (
    tid int, round_no int, position int, team1 int, team2 int, score1 int, score2 int, winner int,
    PRIMARY KEY(tid, round_no, position)
) ON COMMIT DROP;
-- Keep supplies to subsequent rounds in the same indexed work table.
SELECT set_config('sim.seed', %(seed)s::text, true);
DO $rounds$
DECLARE
    r int;
BEGIN
    FOR r IN 1..4 LOOP
        INSERT INTO sim_match
        SELECT s.tid, r, n.p, home, away,
               CASE WHEN selected_winner=home THEN 2 WHEN selected_winner=away THEN close_series ELSE 0 END,
               CASE WHEN selected_winner=away THEN 2 WHEN selected_winner=home THEN close_series ELSE 0 END,
               selected_winner
        FROM sim_tournament s CROSS JOIN generate_series(1,1 << (4-r)) AS n(p)
        LEFT JOIN sim_entry e1 ON r=1 AND e1.tid=s.tid AND e1.p=2*n.p-1
        LEFT JOIN sim_entry e2 ON r=1 AND e2.tid=s.tid AND e2.p=2*n.p
        LEFT JOIN sim_match m1 ON r>1 AND m1.tid=s.tid AND m1.round_no=r-1 AND m1.position=2*n.p-1
        LEFT JOIN sim_match m2 ON r>1 AND m2.tid=s.tid AND m2.round_no=r-1 AND m2.position=2*n.p
        CROSS JOIN LATERAL (SELECT coalesce(e1.team_id,m1.winner) AS home,
                                   coalesce(e2.team_id,m2.winner) AS away) pair
        CROSS JOIN LATERAL (
            SELECT mod(hashtextextended(concat_ws(':',s.tid,r,n.p),current_setting('sim.seed')::bigint)
                       & 2147483647,1000) AS draw,
                   mod(hashtextextended(home::text,current_setting('sim.seed')::bigint) & 2147483647,100)
                   -mod(hashtextextended(away::text,current_setting('sim.seed')::bigint) & 2147483647,100)
                   +mod(home+s.tid/100,31)-mod(away+s.tid/100,31) AS strength_delta
        ) sample
        CROSS JOIN LATERAL (
            SELECT CASE WHEN s.status='COMPLETED' OR (s.status='ONGOING' AND r=1)
                        THEN CASE WHEN draw<500+3*strength_delta THEN home ELSE away END END AS selected_winner,
                   mod(draw,2)::int AS close_series
        ) result;
    END LOOP;
END $rounds$;

CREATE TEMP TABLE sim_result ON COMMIT DROP AS
SELECT (m.tid-1)*15+(ARRAY[0,8,12,14])[round_no]+position AS mid, m.*,
       (t.start_date+round_no-1)::timestamp + interval '10 hours'
           + (position-1)*interval '30 minutes' AS scheduled
FROM sim_match m JOIN sim_tournament t ON t.tid=m.tid;

INSERT INTO matches (match_id,tournament_id,stage_id,round_no,team1_id,team2_id,
                     score_team1,score_team2,winner_id,status,scheduled_at)
SELECT mid,tid,tid,round_no,team1,team2,score1,score2,winner,
       CASE WHEN winner IS NOT NULL THEN 'COMPLETED' ELSE 'PENDING' END,scheduled
FROM sim_result ORDER BY mid;

INSERT INTO bracket_matches (match_id,bracket_id,tournament_id,stage_id,round_count,
                             round_index,position,next_round,next_position,next_slot)
SELECT mid,tid,tid,tid,4,round_no,position,
       CASE WHEN round_no<4 THEN round_no+1 END,
       CASE WHEN round_no<4 THEN (position+1)/2 END,
       CASE WHEN round_no<4 THEN 1+mod(position-1,2) END
FROM sim_result ORDER BY round_no DESC,mid;

INSERT INTO match_games (match_id,game_no,score_team1,score_team2,winner_id,created_at)
SELECT mid,n,CASE WHEN game_winner=team1 THEN 13 ELSE 7+mod(mid+n,5) END,
           CASE WHEN game_winner=team2 THEN 13 ELSE 7+mod(mid+n,5) END,game_winner,
           scheduled+n*interval '10 minutes'
FROM sim_result CROSS JOIN LATERAL generate_series(1,score1+score2) AS s(n)
CROSS JOIN LATERAL (
    SELECT CASE WHEN score1+score2=3 AND n=1+mod(mid,2)
                THEN CASE WHEN winner=team1 THEN team2 ELSE team1 END ELSE winner END AS game_winner
) g;

INSERT INTO tournament_standings (tournament_id,team_id,final_rank,matches_played,wins,losses,points,prize_money)
SELECT m.tid,team_id,
       coalesce(max((1 << (4-round_no))+1) FILTER (WHERE team_id<>winner),1),
       count(*),count(*) FILTER (WHERE team_id=winner),count(*) FILTER (WHERE team_id<>winner),
       count(*) FILTER (WHERE team_id=winner),0
FROM sim_result m JOIN sim_tournament s ON s.tid=m.tid AND s.status='COMPLETED'
CROSS JOIN LATERAL (VALUES (m.team1),(m.team2)) AS side(team_id)
GROUP BY m.tid,team_id;

INSERT INTO audit_logs (user_id,action,resource,details,created_at,tournament_id,resource_id)
SELECT 2,'MATCH_RESULT_SUBMITTED','match',
       json_build_object('synthetic',true,'tournament_id',tid,'match_id',mid,'bracket_id',tid,
           'before',json_build_object('status','ONGOING','score_team1',0,'score_team2',0,'winner_id',NULL),
           'after',json_build_object('status','COMPLETED','score_team1',score1,'score_team2',score2,'winner_id',winner)),
       scheduled+interval '1 hour',tid,mid
FROM sim_result WHERE winner IS NOT NULL;
