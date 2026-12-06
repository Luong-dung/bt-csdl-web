-- These synthetic questions remain within the public chatbot contract.
INSERT INTO chat_messages (session_id,question,answer,status,tools_used,model,latency_ms,created_at)
SELECT 'synthetic-' || lpad((1+(i-1)/5)::text,8,'0'),
       'Giai #' || tournament_id || CASE WHEN mod(i,2)=0 THEN ' co bao nhieu doi da duyet?'
                                        ELSE ' nhu the nao?' END,
       CASE WHEN mod(i,2)=0 THEN 'Giai #' || tournament_id || ' co 16 doi da duyet.'
            ELSE 'Giai #' || tournament_id || ' thi dau loai truc tiep.' END,
       'ANSWERED','["get_tournament"]'::json,'synthetic-w49-06',120+mod(i,420),
       %(as_of)s::date - mod(i,90) + mod(i,86400)*interval '1 second'
FROM generate_series(1,%(chats)s) AS s(i)
JOIN tournaments ON tournament_id=1+mod(i-1,(SELECT max(tournament_id) FROM tournaments));

-- Explicit IDs are used for stable references; advance their owned sequences.
SELECT setval(pg_get_serial_sequence('users','user_id'),(SELECT max(user_id) FROM users));
SELECT setval(pg_get_serial_sequence('organizations','organization_id'),(SELECT max(organization_id) FROM organizations));
SELECT setval(pg_get_serial_sequence('teams','team_id'),(SELECT max(team_id) FROM teams));
SELECT setval(pg_get_serial_sequence('team_memberships','membership_id'),(SELECT max(membership_id) FROM team_memberships));
SELECT setval(pg_get_serial_sequence('tournaments','tournament_id'),(SELECT max(tournament_id) FROM tournaments));
SELECT setval(pg_get_serial_sequence('stages','stage_id'),(SELECT max(stage_id) FROM stages));
SELECT setval(pg_get_serial_sequence('tournament_brackets','bracket_id'),(SELECT max(bracket_id) FROM tournament_brackets));
SELECT setval(pg_get_serial_sequence('matches','match_id'),(SELECT max(match_id) FROM matches));
ANALYZE;
