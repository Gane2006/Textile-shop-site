-- SQLite FTS5 full-text search over the product catalog, kept in sync with
-- the Product table via triggers. Queried through Prisma's $queryRaw with
-- bound parameters (never string-interpolated).

CREATE VIRTUAL TABLE products_fts USING fts5(
  product_id UNINDEXED,
  name,
  brand,
  description,
  tags,
  subcategory
);

INSERT INTO products_fts (product_id, name, brand, description, tags, subcategory)
SELECT id, name, brand, description, COALESCE(tags, ''), COALESCE(subcategory, '')
FROM Product;

CREATE TRIGGER products_fts_after_insert AFTER INSERT ON Product BEGIN
  INSERT INTO products_fts (product_id, name, brand, description, tags, subcategory)
  VALUES (new.id, new.name, new.brand, new.description, COALESCE(new.tags, ''), COALESCE(new.subcategory, ''));
END;

CREATE TRIGGER products_fts_after_update AFTER UPDATE ON Product BEGIN
  DELETE FROM products_fts WHERE product_id = old.id;
  INSERT INTO products_fts (product_id, name, brand, description, tags, subcategory)
  VALUES (new.id, new.name, new.brand, new.description, COALESCE(new.tags, ''), COALESCE(new.subcategory, ''));
END;

CREATE TRIGGER products_fts_after_delete AFTER DELETE ON Product BEGIN
  DELETE FROM products_fts WHERE product_id = old.id;
END;
