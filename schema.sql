CREATE TABLE IF NOT EXISTS users (
 id SERIAL PRIMARY KEY, name VARCHAR(100) NOT NULL, email VARCHAR(150) UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'client' CHECK(role IN ('client','admin')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, position INT NOT NULL);
CREATE TABLE IF NOT EXISTS products (
 id SERIAL PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id), name VARCHAR(100) NOT NULL,
 description VARCHAR(600) NOT NULL DEFAULT '', price INT NOT NULL CHECK(price > 0 AND price <= 100000),
 image_url TEXT NOT NULL, customizable BOOLEAN NOT NULL DEFAULT true,
 sizes JSONB NOT NULL, seasonal BOOLEAN NOT NULL DEFAULT false, available BOOLEAN NOT NULL DEFAULT true,
 archived BOOLEAN NOT NULL DEFAULT false, revision INT NOT NULL DEFAULT 1,
 created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS options (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('milk','syrup')), name TEXT NOT NULL,
 extra INT NOT NULL CHECK(extra >= 0), position INT NOT NULL
);
CREATE TABLE IF NOT EXISTS favorites (
 user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 product_id INT NOT NULL REFERENCES products(id), PRIMARY KEY(user_id,product_id)
);
CREATE TABLE IF NOT EXISTS orders (
 id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id),
 status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','preparing','ready','done','cancelled')),
 total INT NOT NULL CHECK(total > 0), pickup_name VARCHAR(100) NOT NULL,
 comment VARCHAR(500) NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS order_items (
 id SERIAL PRIMARY KEY, order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
 product_id INT NOT NULL REFERENCES products(id), product_name TEXT NOT NULL, image_url TEXT NOT NULL,
 size_label TEXT NOT NULL, milk_id TEXT, milk_name TEXT, syrup_id TEXT, syrup_name TEXT,
 unit_price INT NOT NULL CHECK(unit_price>0), quantity INT NOT NULL CHECK(quantity BETWEEN 1 AND 20)
);
CREATE INDEX IF NOT EXISTS orders_user_idx ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS products_category_idx ON products(category_id);
INSERT INTO categories VALUES ('coffee','Кофе',1),('desserts','Десерты',2),('noncoffee','Не кофе',3) ON CONFLICT DO NOTHING;
INSERT INTO options VALUES
 ('regular','milk','Обычное',0,1),('oat','milk','Овсяное',50,2),('coconut','milk','Кокосовое',50,3),('lactosefree','milk','Безлактозное',40,4),
 ('none','syrup','Без сиропа',0,1),('vanilla','syrup','Ваниль',30,2),('caramel','syrup','Карамель',30,3),('hazelnut','syrup','Лесной орех',30,4)
 ON CONFLICT DO NOTHING;
