-- Schema and queries for a small blog
CREATE TABLE IF NOT EXISTS users (
    id         SERIAL PRIMARY KEY,
    email      VARCHAR(255) NOT NULL UNIQUE,
    name       TEXT DEFAULT 'anonymous',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE posts (
    id        SERIAL PRIMARY KEY,
    author_id INTEGER REFERENCES users (id) ON DELETE CASCADE,
    title     VARCHAR(200) NOT NULL,
    views     INT DEFAULT 0,
    score     NUMERIC(5, 2)
);

CREATE INDEX idx_posts_author ON posts (author_id);

INSERT INTO users (email, name) VALUES
    ('ada@example.com', 'Ada'),
    ('linus@example.com', 'O''Brien');

/* Top authors by total views */
WITH totals AS (
    SELECT author_id, SUM(views) AS total_views, COUNT(*) AS n
    FROM posts
    WHERE title LIKE '%SQL%' AND score IS NOT NULL
    GROUP BY author_id
)
SELECT u.name, t.total_views, ROUND(t.total_views / t.n, 1) AS avg_views
FROM totals AS t
INNER JOIN users u ON u.id = t.author_id
WHERE t.total_views > 100
ORDER BY t.total_views DESC
LIMIT 10;

UPDATE posts SET views = views + 1 WHERE id = 1;
DELETE FROM posts WHERE views = 0 AND created < NOW() - INTERVAL '30 days';
