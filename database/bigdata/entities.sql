-- W49-06 synthetic identities and game-specific teams. Catalog IDs come from the normal seed.
CREATE TEMP TABLE sim_games ON COMMIT PRESERVE ROWS AS
SELECT (row_number() OVER (ORDER BY slug) - 1)::int AS game_no, game_id
FROM games WHERE slug IN ('league-of-legends', 'valorant', 'arena-of-valor', 'free-fire');

INSERT INTO users (user_id, role_id, username, email, password_hash, real_name, created_at)
SELECT i, r.role_id, 'sim_user_' || lpad(i::text, 7, '0'),
       'sim_user_' || lpad(i::text, 7, '0') || '@example.com', %(password_hash)s,
       (ARRAY['An','Binh','Chi','Dao','Giang','Ha','Khanh','Lam','Minh','Nam','Nhi','Son','Trang','Yen'])
         [1+mod(i+%(seed)s::bigint,14)::int] || ' ' ||
       (ARRAY['May','Song','Gio','Nang','Mua','Sao','Truc','Vy','Sen','Mai','Cuc'])
         [1+mod(i/14+%(seed)s::bigint,11)::int] || ' (SIM ' || i || ')',
       %(as_of)s::date - 3650
FROM generate_series(1, %(users)s) AS s(i)
JOIN roles r ON r.role_name = CASE
    WHEN i=1 THEN 'ADMIN' WHEN i=2 THEN 'REFEREE'
    WHEN i<=8*%(teams)s+2 AND mod(i-3,8)=0 THEN 'TEAM_MANAGER' ELSE 'PLAYER' END;

INSERT INTO organizations (organization_id, name)
SELECT i, 'SIM ' ||
       (ARRAY['Aurora','Beacon','Cinder','Delta','Ember','Frost','Harbor','Ivory','Jade','Kestrel','Lumen','Mist'])
         [1+mod(i+%(seed)s::bigint,12)::int] || ' ' ||
       (ARRAY['Collective','Academy','Circuit','Studio','Guild','Works','Alliance','League','Labs','Club','Society'])
         [1+mod(i/12,11)] || ' ' || i
FROM generate_series(1, %(organizations)s) AS s(i);

INSERT INTO teams (team_id, organization_id, game_id, name, tag, created_at, data_source)
SELECT i, 1+mod(i-1,%(organizations)s), g.game_id,
       'SIM ' ||
       (ARRAY['Azure','Copper','Crimson','Glass','Indigo','Iron','Lunar','Moss','Neon','Quartz','Silver','Umber'])
         [1+mod(i+%(seed)s::bigint,12)::int] || ' ' ||
       (ARRAY['Badgers','Comets','Drakes','Egrets','Foxes','Herons','Kites','Mantas','Owls','Ravens','Sparks','Wolves'])
         [1+mod(i/12,12)] || ' ' || i,
       'SIM' || lpad(i::text,6,'0'), %(as_of)s::date - 3400, 'synthetic'
FROM generate_series(1, %(teams)s) AS s(i)
JOIN sim_games g ON g.game_no=(i-1)/%(teams_per_game)s;

INSERT INTO team_memberships (membership_id, team_id, user_id, role_in_team, joined_date, left_date, status)
SELECT i, CASE WHEN i<=8*%(teams)s THEN (i-1)/8+1 ELSE 1+mod(i-1,%(teams)s) END,
       CASE WHEN i<=%(users)s-2 THEN i+2 ELSE i-%(users)s+4 END,
       CASE WHEN i<=8*%(teams)s AND mod(i-1,8)=0 THEN 'MANAGER' ELSE 'PLAYER' END,
       %(as_of)s::date - CASE WHEN i<=8*%(teams)s THEN 3200 ELSE 3300 END,
       CASE WHEN i>8*%(teams)s THEN %(as_of)s::date-3250 END,
       CASE WHEN i<=8*%(teams)s THEN 'ACTIVE' ELSE 'ENDED' END
FROM generate_series(1, %(users)s) AS s(i);
